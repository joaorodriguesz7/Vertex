import { embed, embedMany, streamText } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { formatUserSafeMessage } from "@/server/security/diagnostics";
import { AppError } from "@/server/security/errors";

/** Dimensão fixa correspondente à coluna `chunk_embeddings.embedding vector(768)` no PostgreSQL. */
export const EMBEDDING_VECTOR_DIMENSIONS = 768;

export interface StreamGenerationInput {
  system: string;
  prompt: string;
  maxOutputTokens?: number;
  abortSignal?: AbortSignal;
}

export interface StreamGenerationResult {
  modelId: string;
  textStream: AsyncIterable<string>;
}

export interface TextGenerationProvider {
  readonly providerName: string;
  readonly modelId: string;
  streamAnswer(input: StreamGenerationInput): Promise<StreamGenerationResult>;
}

export interface EmbeddingProvider {
  readonly providerName: string;
  readonly modelId: string;
  readonly modelVersion: string;
  readonly dimensions: number;
  embedQuery(text: string): Promise<number[]>;
  embedBatch(texts: string[]): Promise<number[][]>;
}

export interface AiRuntimeStatus {
  apiKeyConfigured: boolean;
  generationModel: string | null;
  embeddingModel: string | null;
  embeddingDimensions: number;
  generationAvailable: boolean;
  embeddingsAvailable: boolean;
}

export function getAiRuntimeStatus(): AiRuntimeStatus {
  const apiKeyConfigured = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim());
  const generationModel = process.env.AI_GENERATION_MODEL?.trim() || null;
  const embeddingModel = process.env.AI_EMBEDDING_MODEL?.trim() || null;
  const rawDim = Number.parseInt(
    process.env.AI_EMBEDDING_DIMENSIONS ?? String(EMBEDDING_VECTOR_DIMENSIONS),
    10,
  );
  // Garante aderência estrita à coluna vector(768) do schema atual para evitar erro SQL em runtime
  const embeddingDimensions =
    rawDim === EMBEDDING_VECTOR_DIMENSIONS ? rawDim : EMBEDDING_VECTOR_DIMENSIONS;

  return {
    apiKeyConfigured,
    generationModel,
    embeddingModel,
    embeddingDimensions,
    generationAvailable: apiKeyConfigured && Boolean(generationModel),
    embeddingsAvailable: apiKeyConfigured && Boolean(embeddingModel),
  };
}

export class GeminiTextGenerationProvider implements TextGenerationProvider {
  readonly providerName = "google-gemini";
  readonly modelId: string;
  private readonly apiKey: string;

  constructor(params: { apiKey: string; modelId: string }) {
    this.apiKey = params.apiKey;
    this.modelId = params.modelId;
  }

  async streamAnswer(input: StreamGenerationInput): Promise<StreamGenerationResult> {
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const result = streamText({
      model: google(this.modelId),
      system: input.system,
      prompt: input.prompt,
      maxOutputTokens: input.maxOutputTokens ?? 1200,
      abortSignal: input.abortSignal,
    });

    return {
      modelId: this.modelId,
      textStream: result.textStream,
    };
  }
}

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly providerName = "google-gemini";
  readonly modelId: string;
  readonly modelVersion = "v1";
  readonly dimensions: number;
  private readonly apiKey: string;

  constructor(params: { apiKey: string; modelId: string; dimensions: number }) {
    this.apiKey = params.apiKey;
    this.modelId = params.modelId;
    this.dimensions = params.dimensions;
  }

  async embedQuery(text: string): Promise<number[]> {
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const { embedding } = await embed({
      model: google.embeddingModel(this.modelId),
      value: text,
      providerOptions: {
        google: {
          outputDimensionality: this.dimensions,
        },
      },
    });
    return embedding;
  }

  async embedBatch(texts: string[]): Promise<number[][]> {
    if (texts.length === 0) return [];
    const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
    const { embeddings } = await embedMany({
      model: google.embeddingModel(this.modelId),
      values: texts,
      providerOptions: {
        google: {
          outputDimensionality: this.dimensions,
        },
      },
    });
    return embeddings;
  }
}

export function createConfiguredTextProvider(): TextGenerationProvider {
  const status = getAiRuntimeStatus();
  if (!status.apiKeyConfigured) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      formatUserSafeMessage(
        "A geração por IA está temporariamente indisponível neste ambiente. A busca textual (FTS), leitura e organização continuam disponíveis.",
        "defina GOOGLE_GENERATIVE_AI_API_KEY em .env.local",
      ),
    );
  }
  if (!status.generationModel) {
    throw new AppError(
      503,
      "SERVICE_UNAVAILABLE",
      formatUserSafeMessage(
        "A geração por IA está temporariamente indisponível neste ambiente. A busca textual (FTS), leitura e organização continuam disponíveis.",
        "defina AI_GENERATION_MODEL com um modelo gratuito válido do Google AI Studio em .env.local",
      ),
    );
  }
  return new GeminiTextGenerationProvider({
    apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY!.trim(),
    modelId: status.generationModel,
  });
}

export function createOptionalEmbeddingProvider(): EmbeddingProvider | null {
  const status = getAiRuntimeStatus();
  if (!status.embeddingsAvailable || !status.embeddingModel) {
    return null;
  }
  return new GeminiEmbeddingProvider({
    apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY!.trim(),
    modelId: status.embeddingModel,
    dimensions: status.embeddingDimensions,
  });
}
