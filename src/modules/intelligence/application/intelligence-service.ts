import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { VertexDatabase } from "@/server/db/client";
import {
  aiResponseCache,
  auditLogs,
  conversations,
  messages,
  processingJobs,
  usageMetrics,
  workspaceAiSettings,
  type VerifiedCitationRecord,
} from "@/server/db/schema";
import {
  getAiRuntimeStatus,
  type AiRuntimeStatus,
  type EmbeddingProvider,
  type TextGenerationProvider,
} from "@/server/ai/provider";
import { AppError } from "@/server/security/errors";
import {
  AI_LIMITS,
  buildEvidencePrompt,
  verifyAndSanitizeCitations,
  type IntelligenceTaskMode,
} from "../domain/evidence";
import { searchWorkspaceChunks } from "./retrieval";

export const updateAiSettingsSchema = z.object({
  consentGranted: z.boolean(),
  embeddingsEnabled: z.boolean().optional(),
});

export const chatRequestSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Digite uma pergunta com pelo menos 3 caracteres.")
    .max(2000, "A pergunta excede o limite de 2.000 caracteres."),
  selectedSourceIds: z.array(z.string().uuid()).max(25).optional(),
  conversationId: z.string().uuid().optional(),
  mode: z.enum(["qa", "synthesis", "comparison"]).optional(),
});

export interface WorkspaceAiSettingsDTO {
  workspaceId: string;
  consentGranted: boolean;
  consentGrantedAt: string | null;
  consentVersion: string | null;
  embeddingsEnabled: boolean;
  dailyQuestionsUsed: number;
  dailyQuestionsLimit: number;
  runtime: AiRuntimeStatus;
}

export interface ConversationDTO {
  id: string;
  title: string;
  selectedSourceIds: string[];
  updatedAt: string;
}

export interface MessageDTO {
  id: string;
  role: "user" | "assistant";
  content: string;
  status: "streaming" | "completed" | "aborted" | "error" | "insufficient_evidence";
  citations: VerifiedCitationRecord[];
  modelMetadata: Record<string, string | number | boolean | null> | null;
  createdAt: string;
}

function getTodayBucketUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function getWorkspaceAiSettingsDTO(
  db: VertexDatabase,
  params: { workspaceId: string; userId: string },
): Promise<WorkspaceAiSettingsDTO> {
  const [row] = await db
    .select()
    .from(workspaceAiSettings)
    .where(eq(workspaceAiSettings.workspaceId, params.workspaceId))
    .limit(1);

  const today = getTodayBucketUtc();
  const [usage] = await db
    .select({ total: sql<number>`COALESCE(SUM(${usageMetrics.count}), 0)::int` })
    .from(usageMetrics)
    .where(
      and(
        eq(usageMetrics.userId, params.userId),
        eq(usageMetrics.bucketDate, today),
        eq(usageMetrics.metric, "ai_questions"),
      ),
    );

  return {
    workspaceId: params.workspaceId,
    consentGranted: row?.consentGranted ?? false,
    consentGrantedAt: row?.consentGrantedAt ? row.consentGrantedAt.toISOString() : null,
    consentVersion: row?.consentVersion ?? null,
    embeddingsEnabled: row?.consentGranted ? (row.embeddingsEnabled ?? false) : false,
    dailyQuestionsUsed: Number(usage?.total ?? 0),
    dailyQuestionsLimit: AI_LIMITS.maxQuestionsPerUserPerDay,
    runtime: getAiRuntimeStatus(),
  };
}

export async function updateWorkspaceAiSettings(
  db: VertexDatabase,
  params: {
    workspaceId: string;
    userId: string;
    input: unknown;
    requestId: string;
  },
): Promise<WorkspaceAiSettingsDTO> {
  const parsed = updateAiSettingsSchema.parse(params.input);
  const now = new Date();
  const embeddingsEnabled = parsed.consentGranted ? Boolean(parsed.embeddingsEnabled) : false;

  await db.transaction(async (tx) => {
    await tx
      .insert(workspaceAiSettings)
      .values({
        workspaceId: params.workspaceId,
        consentGranted: parsed.consentGranted,
        consentGrantedAt: parsed.consentGranted ? now : null,
        consentVersion: parsed.consentGranted ? AI_LIMITS.consentVersion : null,
        embeddingsEnabled,
        updatedBy: params.userId,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: workspaceAiSettings.workspaceId,
        set: {
          consentGranted: parsed.consentGranted,
          consentGrantedAt: parsed.consentGranted ? now : null,
          consentVersion: parsed.consentGranted ? AI_LIMITS.consentVersion : null,
          embeddingsEnabled,
          updatedBy: params.userId,
          updatedAt: now,
        },
      });

    // Ao revogar consentimento ou desabilitar embeddings, invalida cache privado e cancela jobs pendentes de embedding
    if (!parsed.consentGranted) {
      await tx
        .delete(aiResponseCache)
        .where(eq(aiResponseCache.workspaceId, params.workspaceId));
    }
    if (!parsed.consentGranted || !embeddingsEnabled) {
      await tx
        .update(processingJobs)
        .set({
          status: "cancelled",
          leaseUntil: null,
          sanitizedError: "Envio externo de embeddings interrompido por revogação de consentimento.",
          updatedAt: now,
        })
        .where(
          and(
            eq(processingJobs.workspaceId, params.workspaceId),
            eq(processingJobs.stage, "index_embeddings"),
            inArray(processingJobs.status, ["queued", "running"]),
          ),
        );
    }

    await tx.insert(auditLogs).values({
      workspaceId: params.workspaceId,
      actorUserId: params.userId,
      action: parsed.consentGranted ? "ai.consent_granted" : "ai.consent_revoked",
      resourceType: "workspace_ai_settings",
      resourceId: params.workspaceId,
      requestId: params.requestId,
      metadata: {
        consentVersion: AI_LIMITS.consentVersion,
        embeddingsEnabled,
      },
    });
  });

  return getWorkspaceAiSettingsDTO(db, {
    workspaceId: params.workspaceId,
    userId: params.userId,
  });
}

/**
 * Controle de cota diária atômico em PostgreSQL agregado por usuário em todos os workspaces
 * (impede multiplicação criando novos workspaces) + teto global diário de proteção de cota gratuita.
 */
const GLOBAL_DAILY_AI_QUESTIONS_CAP = 200;

export async function consumeDailyAiQuestionQuota(
  db: VertexDatabase,
  params: { workspaceId: string; userId: string; limit?: number },
): Promise<{ used: number; limit: number }> {
  const limit = params.limit ?? AI_LIMITS.maxQuestionsPerUserPerDay;
  const today = getTodayBucketUtc();

  return db.transaction(async (tx) => {
    // Serializa chamadas simultâneas do mesmo usuário em múltiplas abas/workspaces
    await tx.execute(sql`SELECT id FROM "user" WHERE id = ${params.userId} FOR UPDATE`);

    const [userTotalRow] = await tx
      .select({ total: sql<number>`COALESCE(SUM(${usageMetrics.count}), 0)::int` })
      .from(usageMetrics)
      .where(
        and(
          eq(usageMetrics.userId, params.userId),
          eq(usageMetrics.bucketDate, today),
          eq(usageMetrics.metric, "ai_questions"),
        ),
      );

    const userTotal = Number(userTotalRow?.total ?? 0);
    if (userTotal >= limit) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Cota diária de perguntas IA atingida (${limit}/${limit} hoje). A busca textual (FTS), leitura, notas e organização continuam disponíveis.`,
      );
    }

    const [globalTotalRow] = await tx
      .select({ total: sql<number>`COALESCE(SUM(${usageMetrics.count}), 0)::int` })
      .from(usageMetrics)
      .where(
        and(eq(usageMetrics.bucketDate, today), eq(usageMetrics.metric, "ai_questions")),
      );

    if (Number(globalTotalRow?.total ?? 0) >= GLOBAL_DAILY_AI_QUESTIONS_CAP) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        "Limite global diário de consultas IA atingido neste ambiente gratuito. Utilize a busca textual (FTS) local.",
      );
    }

    await tx
      .insert(usageMetrics)
      .values({
        workspaceId: params.workspaceId,
        userId: params.userId,
        bucketDate: today,
        metric: "ai_questions",
        count: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [
          usageMetrics.workspaceId,
          usageMetrics.userId,
          usageMetrics.bucketDate,
          usageMetrics.metric,
        ],
        set: {
          count: sql`${usageMetrics.count} + 1`,
          updatedAt: new Date(),
        },
      });

    return { used: userTotal + 1, limit };
  });
}

export async function listWorkspaceConversations(
  db: VertexDatabase,
  params: { workspaceId: string; userId: string },
): Promise<ConversationDTO[]> {
  const rows = await db
    .select()
    .from(conversations)
    .where(
      and(
        eq(conversations.workspaceId, params.workspaceId),
        eq(conversations.userId, params.userId),
      ),
    )
    .orderBy(desc(conversations.updatedAt))
    .limit(30);

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    selectedSourceIds: r.selectedSourceIds,
    updatedAt: r.updatedAt.toISOString(),
  }));
}

export async function getConversationMessages(
  db: VertexDatabase,
  params: { workspaceId: string; userId: string; conversationId: string },
): Promise<MessageDTO[]> {
  const [conv] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.workspaceId, params.workspaceId),
        eq(conversations.userId, params.userId),
        eq(conversations.id, params.conversationId),
      ),
    )
    .limit(1);

  if (!conv) {
    throw new AppError(404, "NOT_FOUND", "Conversa não encontrada.");
  }

  const rows = await db
    .select()
    .from(messages)
    .where(
      and(
        eq(messages.workspaceId, params.workspaceId),
        eq(messages.conversationId, conv.id),
      ),
    )
    .orderBy(asc(messages.createdAt));

  return rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    status: r.status,
    citations: r.citations,
    modelMetadata: r.modelMetadata,
    createdAt: r.createdAt.toISOString(),
  }));
}

export type ChatStreamEvent =
  | { type: "meta"; conversationId: string; retrievedCount: number; retrievalMode: "fts_only" | "hybrid" }
  | { type: "delta"; text: string }
  | {
      type: "final";
      conversationId: string;
      messageId: string;
      content: string;
      status: "completed" | "insufficient_evidence" | "aborted";
      citations: VerifiedCitationRecord[];
      droppedInvalidCitations: number;
      cached: boolean;
      modelId: string;
    }
  | { type: "error"; code: string; message: string };

export async function runEvidenceChatStream(
  db: VertexDatabase,
  textProvider: TextGenerationProvider,
  embeddingProvider: EmbeddingProvider | null,
  params: {
    workspaceId: string;
    userId: string;
    input: unknown;
    requestId: string;
    abortSignal?: AbortSignal;
    onEvent: (event: ChatStreamEvent) => void;
    quotaLimitOverride?: number;
  },
): Promise<{
  conversationId: string;
  messageId: string;
  content: string;
  status: "completed" | "insufficient_evidence" | "aborted";
  citations: VerifiedCitationRecord[];
  droppedInvalidCitations: number;
  cached: boolean;
}> {
  const parsed = chatRequestSchema.parse(params.input);

  // 1. Verifica consentimento explícito para IA externa
  const [settings] = await db
    .select()
    .from(workspaceAiSettings)
    .where(eq(workspaceAiSettings.workspaceId, params.workspaceId))
    .limit(1);

  if (!settings?.consentGranted) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "Consentimento de IA externa não concedido. Revise os termos de privacidade do Gemini Free Tier nas configurações ou no painel do Intelligence antes de enviar perguntas.",
    );
  }

  // 2. Cria ou valida conversa dentro do workspace + usuário
  let conversationId = parsed.conversationId;
  if (conversationId) {
    const [existingConv] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.workspaceId, params.workspaceId),
          eq(conversations.userId, params.userId),
          eq(conversations.id, conversationId),
        ),
      )
      .limit(1);
    if (!existingConv) {
      throw new AppError(404, "NOT_FOUND", "Conversa não encontrada.");
    }
  } else {
    const [createdConv] = await db
      .insert(conversations)
      .values({
        workspaceId: params.workspaceId,
        userId: params.userId,
        title: parsed.question.slice(0, 90),
        selectedSourceIds: parsed.selectedSourceIds ?? [],
      })
      .returning();
    if (!createdConv) throw new Error("Falha ao criar conversa.");
    conversationId = createdConv.id;
  }

  // Persiste pergunta do usuário
  await db.insert(messages).values({
    workspaceId: params.workspaceId,
    conversationId,
    role: "user",
    content: parsed.question,
    status: "completed",
    citations: [],
  });

  // 3. Retrieval híbrido escopado estritamente ao workspace e fontes selecionadas
  const retrieval = await searchWorkspaceChunks(db, embeddingProvider, {
    workspaceId: params.workspaceId,
    query: parsed.question,
    sourceIds: parsed.selectedSourceIds,
  });

  params.onEvent({
    type: "meta",
    conversationId,
    retrievedCount: retrieval.chunks.length,
    retrievalMode: retrieval.modeUsed,
  });

  // 4. Sem evidência recuperada -> recusa explícita e honesta (sem gastar cota de IA)
  if (retrieval.chunks.length === 0) {
    const refusalText =
      "Não encontrei evidências nas fontes selecionadas deste workspace para responder à sua pergunta. Verifique se as fontes já concluíram o processamento ou amplie a seleção de fontes.";

    const [savedMsg] = await db
      .insert(messages)
      .values({
        workspaceId: params.workspaceId,
        conversationId,
        role: "assistant",
        content: refusalText,
        status: "insufficient_evidence",
        citations: [],
        modelMetadata: { retrievalMode: retrieval.modeUsed, retrievedChunks: 0 },
      })
      .returning();

    const messageId = savedMsg?.id ?? "msg-no-evidence";
    params.onEvent({
      type: "final",
      conversationId,
      messageId,
      content: refusalText,
      status: "insufficient_evidence",
      citations: [],
      droppedInvalidCitations: 0,
      cached: false,
      modelId: "none",
    });

    return {
      conversationId,
      messageId,
      content: refusalText,
      status: "insufficient_evidence",
      citations: [],
      droppedInvalidCitations: 0,
      cached: false,
    };
  }

  // 5. Cache privado por workspace + versões de fontes + pergunta normalizada + modelo
  const versionIdsSorted = Array.from(
    new Set(retrieval.chunks.map((c) => c.sourceVersionId)),
  ).sort();
  const mode: IntelligenceTaskMode = parsed.mode ?? "qa";
  const cacheKey = createHash("sha256")
    .update(
      JSON.stringify({
        workspaceId: params.workspaceId,
        versions: versionIdsSorted,
        question: parsed.question.toLowerCase().replace(/\s+/g, " "),
        mode,
        modelId: textProvider.modelId,
        promptVersion: AI_LIMITS.promptVersion,
      }),
    )
    .digest("hex");

  const [cachedEntry] = await db
    .select()
    .from(aiResponseCache)
    .where(
      and(
        eq(aiResponseCache.workspaceId, params.workspaceId),
        eq(aiResponseCache.cacheKey, cacheKey),
      ),
    )
    .limit(1);

  if (cachedEntry) {
    const [savedMsg] = await db
      .insert(messages)
      .values({
        workspaceId: params.workspaceId,
        conversationId,
        role: "assistant",
        content: cachedEntry.answer,
        status: cachedEntry.status,
        citations: cachedEntry.citations,
        modelMetadata: {
          modelId: cachedEntry.modelId,
          cached: true,
          retrievalMode: retrieval.modeUsed,
        },
      })
      .returning();

    const finalStatus =
      cachedEntry.status === "insufficient_evidence" ? "insufficient_evidence" : "completed";
    const messageId = savedMsg?.id ?? "msg-cached";
    params.onEvent({
      type: "final",
      conversationId,
      messageId,
      content: cachedEntry.answer,
      status: finalStatus,
      citations: cachedEntry.citations,
      droppedInvalidCitations: 0,
      cached: true,
      modelId: cachedEntry.modelId,
    });

    return {
      conversationId,
      messageId,
      content: cachedEntry.answer,
      status: finalStatus,
      citations: cachedEntry.citations,
      droppedInvalidCitations: 0,
      cached: true,
    };
  }

  // 6. Cota diária atômica (20 perguntas/dia por usuário)
  await consumeDailyAiQuestionQuota(db, {
    workspaceId: params.workspaceId,
    userId: params.userId,
    limit: params.quotaLimitOverride,
  });

  // 7. Streaming com defesa contra prompt injection + validação final de citações
  const { system, prompt } = buildEvidencePrompt({
    question: parsed.question,
    chunks: retrieval.chunks,
    mode,
  });

  let rawAccumulated = "";
  let aborted = false;

  const streamResult = await textProvider.streamAnswer({
    system,
    prompt,
    maxOutputTokens: 1200,
    abortSignal: params.abortSignal,
  });

  try {
    for await (const delta of streamResult.textStream) {
      if (params.abortSignal?.aborted) {
        aborted = true;
        break;
      }
      rawAccumulated += delta;
      params.onEvent({ type: "delta", text: delta });
    }
  } catch (err) {
    if (params.abortSignal?.aborted || (err instanceof Error && err.name === "AbortError")) {
      aborted = true;
    } else {
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "O modelo de IA retornou erro ou indisponibilidade temporária. Tente novamente ou utilize a busca textual (FTS).",
      );
    }
  }

  const verified = verifyAndSanitizeCitations(rawAccumulated, retrieval.chunks);
  const finalStatus: "completed" | "insufficient_evidence" | "aborted" = aborted
    ? "aborted"
    : verified.insufficientEvidence
      ? "insufficient_evidence"
      : "completed";

  const finalContent =
    verified.cleanAnswer.length > 0
      ? verified.cleanAnswer
      : aborted
        ? "Resposta interrompida pelo usuário."
        : "Não houve evidência suficiente para formular uma resposta verificável.";

  const [savedAssistantMsg] = await db
    .insert(messages)
    .values({
      workspaceId: params.workspaceId,
      conversationId,
      role: "assistant",
      content: finalContent,
      status: finalStatus,
      citations: verified.verifiedCitations,
      modelMetadata: {
        modelId: streamResult.modelId,
        retrievalMode: retrieval.modeUsed,
        retrievedChunks: retrieval.chunks.length,
        droppedInvalidCitations: verified.droppedInvalidCitationIds.length,
        cached: false,
      },
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, conversationId));

  // Salva no cache privado somente respostas completas (não abortadas)
  if (!aborted) {
    await db
      .insert(aiResponseCache)
      .values({
        workspaceId: params.workspaceId,
        cacheKey,
        answer: finalContent,
        citations: verified.verifiedCitations,
        status: finalStatus,
        modelId: streamResult.modelId,
      })
      .onConflictDoNothing();
  }

  const messageId = savedAssistantMsg?.id ?? "msg-assistant";
  params.onEvent({
    type: "final",
    conversationId,
    messageId,
    content: finalContent,
    status: finalStatus,
    citations: verified.verifiedCitations,
    droppedInvalidCitations: verified.droppedInvalidCitationIds.length,
    cached: false,
    modelId: streamResult.modelId,
  });

  return {
    conversationId,
    messageId,
    content: finalContent,
    status: finalStatus,
    citations: verified.verifiedCitations,
    droppedInvalidCitations: verified.droppedInvalidCitationIds.length,
    cached: false,
  };
}
