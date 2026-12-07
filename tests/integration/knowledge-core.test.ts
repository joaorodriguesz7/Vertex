import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import * as schema from "@/server/db/schema";
import { MemoryPrivateBlobStorage } from "@/server/storage/private-blob";
import type { EmbeddingProvider, TextGenerationProvider } from "@/server/ai/provider";
import { DrizzleWorkspaceRepository } from "@/modules/workspaces/infrastructure/drizzle-workspace-repository";
import { createWorkspaceUseCase } from "@/modules/workspaces/application/use-cases";
import {
  confirmUploadedFileSource,
  createPastedTextSource,
  deleteWorkspaceSource,
  getWorkspaceSourceDetail,
  reprocessSource,
  reserveFileSourceUpload,
  runAllSourceStepsUntilPause,
  runSourceProcessingStep,
} from "@/modules/sources/application/sources-service";
import { searchWorkspaceChunks } from "@/modules/intelligence/application/retrieval";
import {
  runEvidenceChatStream,
  updateWorkspaceAiSettings,
} from "@/modules/intelligence/application/intelligence-service";
import { FIXTURE_USERS } from "../fixtures/users-and-workspaces";

const MIGRATIONS_DIR = path.resolve(process.cwd(), "db/migrations");

/**
 * Gera um PDF 1.4 válido mínimo em memória com ou sem texto (para testar extração unpdf e needs_ocr).
 */
function buildMinimalPdf(pageText?: string): Uint8Array {
  const escaped = (pageText ?? "").replace(/([()\\])/g, "\\$1");
  const streamContent = pageText ? `BT /F1 12 Tf 40 720 Td (${escaped}) Tj ET` : "";

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new TextEncoder().encode(pdf);
}

function createDeterministicEmbeddingProvider(): EmbeddingProvider {
  const makeVec = (text: string): number[] => {
    const vec = new Array<number>(768).fill(0);
    const lower = text.toLowerCase();
    vec[0] = lower.includes("raft") || lower.includes("consenso") ? 0.9 : 0.1;
    vec[1] = lower.includes("grafo") || lower.includes("espacial") ? 0.9 : 0.1;
    vec[2] = 0.25;
    return vec;
  };
  return {
    providerName: "test-mock",
    modelId: "gemini-embedding-test",
    modelVersion: "v1",
    dimensions: 768,
    async embedQuery(text) {
      return makeVec(text);
    },
    async embedBatch(texts) {
      return texts.map(makeVec);
    },
  };
}

describe("Phase 2 — Knowledge Core Integration (Sources, Jobs, FTS, pgvector, RAG & Security)", () => {
  let client: PGlite;
  let db: PgliteDatabase<typeof schema>;
  let storage: MemoryPrivateBlobStorage;
  let aliceWorkspaceId: string;
  let bobWorkspaceId: string;

  beforeEach(async () => {
    client = new PGlite({ extensions: { vector } });
    db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
    storage = new MemoryPrivateBlobStorage();

    await db.insert(schema.user).values([
      {
        id: FIXTURE_USERS.alice.id,
        name: FIXTURE_USERS.alice.name,
        email: FIXTURE_USERS.alice.email,
      },
      {
        id: FIXTURE_USERS.bob.id,
        name: FIXTURE_USERS.bob.name,
        email: FIXTURE_USERS.bob.email,
      },
    ]);

    const wsRepo = new DrizzleWorkspaceRepository(db);
    const aliceWs = await createWorkspaceUseCase(wsRepo, {
      userId: FIXTURE_USERS.alice.id,
      input: { name: "Pesquisa Alice" },
      requestId: "req-ws-alice",
    });
    const bobWs = await createWorkspaceUseCase(wsRepo, {
      userId: FIXTURE_USERS.bob.id,
      input: { name: "Pesquisa Bob" },
      requestId: "req-ws-bob",
    });
    aliceWorkspaceId = aliceWs.id;
    bobWorkspaceId = bobWs.id;
  });

  afterEach(async () => {
    await client.close();
  });

  it("processa PDF real com texto (upload privado -> quarentena -> unpdf -> chunks -> FTS -> knowledge_node) e limpa tudo ao excluir", async () => {
    const pdfBytes = buildMinimalPdf(
      "O algoritmo Raft organiza o consenso distribuido por meio de eleicao de lider e replicacao de log.",
    );

    const reserved = await reserveFileSourceUpload(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: {
        filename: "artigo-raft.pdf",
        mimeType: "application/pdf",
        sizeBytes: pdfBytes.byteLength,
      },
      requestId: "req-pdf-reserve",
    });

    await storage.putPrivate(reserved.blobKey, pdfBytes, "application/pdf");

    await confirmUploadedFileSource(db, storage, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-pdf-confirm",
    });

    const processed = await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      requestId: "req-pdf-process",
    });

    expect(processed.status).toBe("ready");
    expect(processed.pageCount).toBe(1);

    const detail = await getWorkspaceSourceDetail(db, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
    });
    expect(detail.chunks.length).toBeGreaterThanOrEqual(1);
    expect(detail.chunks[0]?.text).toContain("Raft");
    expect(detail.chunks[0]?.pageStart).toBe(1);

    // Nó real criado no knowledge_nodes pronto para a Fase 3 (Graph 3D)
    const nodes = await db
      .select()
      .from(schema.knowledgeNodes)
      .where(eq(schema.knowledgeNodes.workspaceId, aliceWorkspaceId));
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.resourceId).toBe(reserved.source.id);

    // Reprocessamento é idempotente (não duplica chunks)
    await reprocessSource(db, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-pdf-reprocess",
    });
    const reprocessed = await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      requestId: "req-pdf-reprocess-run",
    });
    expect(reprocessed.status).toBe("ready");
    const detailAfter = await getWorkspaceSourceDetail(db, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
    });
    expect(detailAfter.chunks).toHaveLength(detail.chunks.length);

    // Exclusão limpa blob privado, chunks e knowledge_node
    await deleteWorkspaceSource(db, storage, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-pdf-delete",
    });
    expect(await storage.headPrivate(reserved.blobKey)).toBeNull();
    const remainingChunks = await db
      .select()
      .from(schema.sourceChunks)
      .where(eq(schema.sourceChunks.sourceId, reserved.source.id));
    expect(remainingChunks).toHaveLength(0);
  });

  it("detecta PDF escaneado sem texto como needs_ocr e rejeita executável disfarçado em quarentena", async () => {
    // 1. PDF sem texto -> needs_ocr
    const scanPdf = buildMinimalPdf();
    const scanReserved = await reserveFileSourceUpload(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: {
        filename: "livro-escaneado.pdf",
        mimeType: "application/pdf",
        sizeBytes: scanPdf.byteLength,
      },
      requestId: "req-scan-reserve",
    });
    await storage.putPrivate(scanReserved.blobKey, scanPdf, "application/pdf");
    await confirmUploadedFileSource(db, storage, {
      workspaceId: aliceWorkspaceId,
      sourceId: scanReserved.source.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-scan-confirm",
    });
    const scanResult = await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: aliceWorkspaceId,
      sourceId: scanReserved.source.id,
      requestId: "req-scan-run",
    });
    expect(scanResult.status).toBe("needs_ocr");

    // 2. Executável MZ fingindo ser PDF -> rejeitado e removido do storage privado
    const fakeExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
    const exeReserved = await reserveFileSourceUpload(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: {
        filename: "disfarcado.pdf",
        mimeType: "application/pdf",
        sizeBytes: fakeExe.byteLength,
      },
      requestId: "req-exe-reserve",
    });
    await storage.putPrivate(exeReserved.blobKey, fakeExe, "application/pdf");
    await confirmUploadedFileSource(db, storage, {
      workspaceId: aliceWorkspaceId,
      sourceId: exeReserved.source.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-exe-confirm",
    });
    const exeResult = await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: aliceWorkspaceId,
      sourceId: exeReserved.source.id,
      requestId: "req-exe-run",
    });
    expect(exeResult.status).toBe("failed");
    expect(await storage.headPrivate(exeReserved.blobKey)).toBeNull();
  });

  it("garante isolamento de retrieval entre workspaces, consentimento obrigatório, busca híbrida pgvector, citações verificadas e cota atômica", async () => {
    const embeddingProvider = createDeterministicEmbeddingProvider();

    // Habilita consentimento + embeddings apenas no workspace da Alice
    await updateWorkspaceAiSettings(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { consentGranted: true, embeddingsEnabled: true },
      requestId: "req-ai-consent",
    });

    // Cria e indexa fonte de Alice (incluindo embeddings reais no pgvector)
    const pasted = await createPastedTextSource(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: {
        title: "Notas sobre Consenso Raft",
        content:
          "No algoritmo Raft, cada servidor pode estar em um de três estados: líder, seguidor ou candidato. Apenas o líder aceita entradas de log dos clientes.",
      },
      requestId: "req-paste-alice",
    });
    const finalSource = await runAllSourceStepsUntilPause(db, storage, embeddingProvider, {
      workspaceId: aliceWorkspaceId,
      sourceId: pasted.source.id,
      requestId: "req-paste-run",
    });
    expect(finalSource.status).toBe("ready");

    const detail = await getWorkspaceSourceDetail(db, {
      workspaceId: aliceWorkspaceId,
      sourceId: pasted.source.id,
    });
    const realChunkId = detail.chunks[0]!.id;

    // 1. Isolamento: busca no workspace de Bob NÃO vê fontes da Alice
    const bobSearch = await searchWorkspaceChunks(db, embeddingProvider, {
      workspaceId: bobWorkspaceId,
      query: "algoritmo Raft líder",
    });
    expect(bobSearch.chunks).toHaveLength(0);

    // 2. Busca híbrida (FTS + pgvector) no workspace da Alice encontra o trecho
    const aliceSearch = await searchWorkspaceChunks(db, embeddingProvider, {
      workspaceId: aliceWorkspaceId,
      query: "algoritmo Raft líder",
    });
    expect(aliceSearch.chunks.length).toBeGreaterThanOrEqual(1);
    expect(aliceSearch.modeUsed).toBe("hybrid");

    // 3. Consentimento obrigatório: Bob sem consentimento recebe 403
    const mockTextProvider: TextGenerationProvider = {
      providerName: "test-mock",
      modelId: "gemini-test-flash",
      async streamAnswer() {
        return {
          modelId: "gemini-test-flash",
          textStream: (async function* () {
            yield `Apenas o líder aceita entradas de log [cite:${realChunkId}]. `;
            yield "Citação inventada [cite:fake-chunk-9999].";
          })(),
        };
      },
    };

    await expect(
      runEvidenceChatStream(db, mockTextProvider, embeddingProvider, {
        workspaceId: bobWorkspaceId,
        userId: FIXTURE_USERS.bob.id,
        input: { question: "Quem aceita entradas de log no Raft?" },
        requestId: "req-chat-bob-no-consent",
        onEvent: () => {},
      }),
    ).rejects.toMatchObject({ status: 403, code: "FORBIDDEN" });

    // 4. Chat da Alice: valida citação real, descarta citação inventada e persiste cache
    const firstChat = await runEvidenceChatStream(db, mockTextProvider, embeddingProvider, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { question: "Quem aceita entradas de log no Raft?" },
      requestId: "req-chat-alice-1",
      quotaLimitOverride: 1,
      onEvent: () => {},
    });
    expect(firstChat.status).toBe("completed");
    expect(firstChat.citations).toHaveLength(1);
    expect(firstChat.citations[0]?.chunkId).toBe(realChunkId);
    expect(firstChat.droppedInvalidCitations).toBe(1);
    expect(firstChat.content).toContain("[1]");
    expect(firstChat.content).not.toContain("fake-chunk-9999");

    // 5. Mesma pergunta usa cache privado (não estoura cota 1/1)
    const cachedChat = await runEvidenceChatStream(db, mockTextProvider, embeddingProvider, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { question: "Quem aceita entradas de log no Raft?" },
      requestId: "req-chat-alice-cache",
      quotaLimitOverride: 1,
      onEvent: () => {},
    });
    expect(cachedChat.cached).toBe(true);

    // 6. Pergunta nova diferente com cota 1/1 já usada -> bloqueada com 429 RATE_LIMITED
    await expect(
      runEvidenceChatStream(db, mockTextProvider, embeddingProvider, {
        workspaceId: aliceWorkspaceId,
        userId: FIXTURE_USERS.alice.id,
        input: { question: "Quais são os três estados de um servidor no Raft?" },
        requestId: "req-chat-alice-quota",
        quotaLimitOverride: 1,
        onEvent: () => {},
      }),
    ).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });

    // 7. Pergunta sem evidência nas fontes -> recusa explícita sem gastar cota
    const noEvidenceChat = await runEvidenceChatStream(db, mockTextProvider, null, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { question: "Qual a receita tradicional de pão de queijo mineiro?" },
      requestId: "req-chat-alice-no-evidence",
      quotaLimitOverride: 1,
      onEvent: () => {},
    });
    expect(noEvidenceChat.status).toBe("insufficient_evidence");
    expect(noEvidenceChat.citations).toHaveLength(0);
  });

  it("bloqueia envio de embeddings após revogação LGPD (H-01), agrega cota IA entre workspaces (M-04) e impede /confirm em fonte pronta (L-01)", async () => {
    // 1. H-01: Revogação de consentimento cancela job index_embeddings pendente e garante 0 chamadas externas
    await updateWorkspaceAiSettings(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { consentGranted: true, embeddingsEnabled: true },
      requestId: "req-h01-grant",
    });

    let embedCalls = 0;
    const spyEmbeddingProvider: EmbeddingProvider = {
      providerName: "spy-embed",
      modelId: "spy-embed-001",
      modelVersion: "v1",
      dimensions: 768,
      async embedBatch(texts: string[]) {
        embedCalls += 1;
        return texts.map(() => new Array<number>(768).fill(0.01));
      },
      async embedQuery() {
        return new Array<number>(768).fill(0.01);
      },
    };

    const src = await createPastedTextSource(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: {
        title: "Documento confidencial revogado",
        content:
          "Trecho privado sensível sobre arquitetura de segurança e revogação imediata de consentimento LGPD.",
      },
      requestId: "req-h01-create",
    });

    // Executa chunk + index_fts (que enfileira index_embeddings)
    await runSourceProcessingStep(db, storage, spyEmbeddingProvider, {
      workspaceId: aliceWorkspaceId,
      sourceId: src.source.id,
      requestId: "req-h01-step1",
    });
    const afterFts = await runSourceProcessingStep(db, storage, spyEmbeddingProvider, {
      workspaceId: aliceWorkspaceId,
      sourceId: src.source.id,
      requestId: "req-h01-step2",
    });
    expect(afterFts.finished).toBe(false);
    expect(embedCalls).toBe(0);

    // Revoga consentimento ANTES do estágio index_embeddings executar
    await updateWorkspaceAiSettings(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { consentGranted: false, embeddingsEnabled: false },
      requestId: "req-h01-revoke",
    });

    // Tenta executar próximo passo (e mesmo se re-enfileirado manualmente, a guarda interna bloqueia)
    await runSourceProcessingStep(db, storage, spyEmbeddingProvider, {
      workspaceId: aliceWorkspaceId,
      sourceId: src.source.id,
      requestId: "req-h01-step3",
    });
    expect(embedCalls).toBe(0);

    // 2. L-01: Chamar confirmUploadedFileSource em fonte já ready retorna 409 CONFLICT
    const pdfBytes = buildMinimalPdf("Conteudo valido de arquitetura editorial do Vertex.");
    const reserved = await reserveFileSourceUpload(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { filename: "relatorio.pdf", mimeType: "application/pdf", sizeBytes: pdfBytes.byteLength },
      requestId: "req-l01-reserve",
    });
    await storage.putPrivate(reserved.blobKey, pdfBytes, "application/pdf");
    await confirmUploadedFileSource(db, storage, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      userId: FIXTURE_USERS.alice.id,
      requestId: "req-l01-confirm",
    });
    const readyPdf = await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: aliceWorkspaceId,
      sourceId: reserved.source.id,
      requestId: "req-l01-process",
    });
    expect(readyPdf.status).toBe("ready");

    await expect(
      confirmUploadedFileSource(db, storage, {
        workspaceId: aliceWorkspaceId,
        sourceId: reserved.source.id,
        userId: FIXTURE_USERS.alice.id,
        requestId: "req-l01-reconfirm-attack",
      }),
    ).rejects.toMatchObject({ status: 409, code: "CONFLICT" });

    // 3. M-04: Cota diária de perguntas IA é agregada por usuário entre múltiplos workspaces
    const repo = new DrizzleWorkspaceRepository(db);
    const aliceSecondWs = await createWorkspaceUseCase(repo, {
      userId: FIXTURE_USERS.alice.id,
      input: { name: "Segundo Workspace Alice" },
      requestId: "req-m04-ws2",
    });
    await updateWorkspaceAiSettings(db, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { consentGranted: true, embeddingsEnabled: false },
      requestId: "req-m04-grant-1",
    });
    await updateWorkspaceAiSettings(db, {
      workspaceId: aliceSecondWs.id,
      userId: FIXTURE_USERS.alice.id,
      input: { consentGranted: true, embeddingsEnabled: false },
      requestId: "req-m04-grant-2",
    });
    const ws2Source = await createPastedTextSource(db, {
      workspaceId: aliceSecondWs.id,
      userId: FIXTURE_USERS.alice.id,
      input: {
        title: "Fonte WS2",
        content: "Arquitetura distribuída com isolamento multi-workspace e controle global de cotas.",
      },
      requestId: "req-m04-src2",
    });
    await runAllSourceStepsUntilPause(db, storage, null, {
      workspaceId: aliceSecondWs.id,
      sourceId: ws2Source.source.id,
      requestId: "req-m04-run2",
    });

    const mockTextProvider: TextGenerationProvider = {
      providerName: "test-mock",
      modelId: "gemini-test-flash",
      async streamAnswer() {
        return {
          modelId: "gemini-test-flash",
          textStream: (async function* () {
            yield "Resposta sintética.";
          })(),
        };
      },
    };

    // Consome 1/1 no primeiro workspace (termos presentes na fonte de Alice)
    await runEvidenceChatStream(db, mockTextProvider, null, {
      workspaceId: aliceWorkspaceId,
      userId: FIXTURE_USERS.alice.id,
      input: { question: "revogação consentimento LGPD" },
      requestId: "req-m04-q1",
      quotaLimitOverride: 1,
      onEvent: () => {},
    });

    // Tentar consumir outra pergunta no SEGUNDO workspace deve estourar a cota diária do usuário (429)
    await expect(
      runEvidenceChatStream(db, mockTextProvider, null, {
        workspaceId: aliceSecondWs.id,
        userId: FIXTURE_USERS.alice.id,
        input: { question: "arquitetura distribuída isolamento cotas" },
        requestId: "req-m04-q2",
        quotaLimitOverride: 1,
        onEvent: () => {},
      }),
    ).rejects.toMatchObject({ status: 429, code: "RATE_LIMITED" });
  });
});
