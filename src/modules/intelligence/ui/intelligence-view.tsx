"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  ExternalLink,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  StickyNote,
} from "lucide-react";
import type { SourceDTO } from "@/modules/sources/domain/types";
import type {
  ChatStreamEvent,
  ConversationDTO,
  MessageDTO,
  WorkspaceAiSettingsDTO,
} from "@/modules/intelligence/application/intelligence-service";
import type { IntelligenceTaskMode, RetrievedChunk } from "@/modules/intelligence/domain/evidence";
import { Button } from "@/design-system/primitives/button";
import { Input, Textarea } from "@/design-system/primitives/input";
import { Badge, EmptyState, ErrorBanner } from "@/design-system/primitives/states";
import { SegmentedControl } from "@/design-system/primitives/tabs";
import { ProgressBar } from "@/design-system/primitives/progress";

interface IntelligenceViewProps {
  workspaceId: string;
  canWrite: boolean;
  readySources: SourceDTO[];
  initialSelectedSourceIds: string[];
  initialAiSettings: WorkspaceAiSettingsDTO;
  initialConversations: ConversationDTO[];
  initialConversationId?: string;
  initialMessages?: MessageDTO[];
  showDevDiagnostics?: boolean;
}

export function IntelligenceView({
  workspaceId,
  canWrite,
  readySources,
  initialSelectedSourceIds,
  initialAiSettings,
  initialConversations,
  initialConversationId,
  initialMessages = [],
  showDevDiagnostics = false,
}: IntelligenceViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = React.useState<"chat" | "search">("chat");
  const [creatingNoteForChunkId, setCreatingNoteForChunkId] = React.useState<string | null>(null);

  const handleCreateLinkedNote = async (cit: {
    sourceId: string;
    sourceVersionId?: string | null;
    chunkId: string;
    sourceTitle: string;
    pageStart: number;
    pageEnd: number;
    excerpt: string;
    quoteHash: string;
  }) => {
    if (!canWrite) return;
    setCreatingNoteForChunkId(cit.chunkId);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/notes`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: `Síntese — ${cit.sourceTitle} (p. ${cit.pageStart})`.slice(0, 170),
          initialCitation: {
            sourceId: cit.sourceId,
            sourceVersionId: cit.sourceVersionId ?? null,
            chunkId: cit.chunkId,
            sourceTitle: cit.sourceTitle,
            pageStart: cit.pageStart,
            pageEnd: cit.pageEnd,
            excerpt: cit.excerpt.slice(0, 500),
            quoteHash: cit.quoteHash,
          },
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { id: string };
        error?: { message: string };
      };
      if (res.ok && json.data?.id) {
        router.push(`/w/${workspaceId}/notes?noteId=${json.data.id}`);
      } else {
        setChatError(json.error?.message ?? "Não foi possível criar a nota vinculada.");
      }
    } catch {
      setChatError("Falha de conexão ao criar a nota vinculada.");
    } finally {
      setCreatingNoteForChunkId(null);
    }
  };
  const [selectedSourceIds, setSelectedSourceIds] = React.useState<string[]>(
    initialSelectedSourceIds,
  );
  const [aiSettings, setAiSettings] = React.useState<WorkspaceAiSettingsDTO>(initialAiSettings);
  const [embeddingsOptIn, setEmbeddingsOptIn] = React.useState<boolean>(
    initialAiSettings.embeddingsEnabled,
  );

  // Estado da conversa com streaming
  const [conversations, setConversations] = React.useState<ConversationDTO[]>(initialConversations);
  const [activeConversationId, setActiveConversationId] = React.useState<string | undefined>(
    initialConversationId,
  );
  const [messages, setMessages] = React.useState<MessageDTO[]>(initialMessages);
  const [question, setQuestion] = React.useState("");
  const [mode, setMode] = React.useState<IntelligenceTaskMode>("qa");
  const [streaming, setStreaming] = React.useState(false);
  const [streamingDraft, setStreamingDraft] = React.useState("");
  const [chatError, setChatError] = React.useState<string | null>(null);
  const abortRef = React.useRef<AbortController | null>(null);
  const localMsgSeqRef = React.useRef(0);

  // Estado da busca textual (FTS / híbrida — sempre disponível sem IA)
  const [searchTerm, setSearchTerm] = React.useState("");
  const [submittedSearch, setSubmittedSearch] = React.useState("");

  const searchQuery = useQuery({
    queryKey: ["workspace-search", workspaceId, submittedSearch, selectedSourceIds],
    enabled: submittedSearch.trim().length > 0,
    queryFn: async (): Promise<{ chunks: RetrievedChunk[]; modeUsed: "fts_only" | "hybrid" }> => {
      const qs = new URLSearchParams({ q: submittedSearch });
      if (selectedSourceIds.length > 0) qs.set("sourceIds", selectedSourceIds.join(","));
      const res = await fetch(`/api/workspaces/${workspaceId}/search?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        data?: { chunks: RetrievedChunk[]; modeUsed: "fts_only" | "hybrid" };
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Falha ao executar busca.");
      }
      return json.data;
    },
  });

  const consentMutation = useMutation({
    mutationFn: async (payload: { consentGranted: boolean; embeddingsEnabled: boolean }) => {
      const res = await fetch(`/api/workspaces/${workspaceId}/ai-settings`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        data?: WorkspaceAiSettingsDTO;
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Falha ao atualizar consentimento.");
      }
      return json.data;
    },
    onSuccess: (updated) => {
      setAiSettings(updated);
      setEmbeddingsOptIn(updated.embeddingsEnabled);
      setChatError(null);
    },
  });

  const toggleSource = (id: string) => {
    setSelectedSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const loadConversation = async (convId: string) => {
    setActiveConversationId(convId);
    setChatError(null);
    try {
      const res = await fetch(
        `/api/workspaces/${workspaceId}/intelligence/chat?conversationId=${encodeURIComponent(convId)}`,
        { cache: "no-store" },
      );
      const json = (await res.json()) as {
        data?: { messages: MessageDTO[] };
        error?: { message: string };
      };
      if (!res.ok || !json.data) {
        setChatError(json.error?.message ?? "Não foi possível carregar o histórico da conversa.");
        return;
      }
      setMessages(json.data.messages);
    } catch {
      setChatError("Falha de conexão ao carregar o histórico da conversa.");
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
  };

  const handleSendQuestion = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = question.trim();
    if (!clean || streaming) return;

    setChatError(null);
    setStreaming(true);
    setStreamingDraft("");

    localMsgSeqRef.current += 1;
    const optimisticUser: MessageDTO = {
      id: `local-user-${localMsgSeqRef.current}`,
      role: "user",
      content: clean,
      status: "completed",
      citations: [],
      modelMetadata: null,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setQuestion("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/intelligence/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          question: clean,
          selectedSourceIds: selectedSourceIds.length > 0 ? selectedSourceIds : undefined,
          conversationId: activeConversationId,
          mode,
        }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: { message: string } };
        throw new Error(errJson.error?.message ?? "Não foi possível consultar o Vertex Intelligence.");
      }

      if (!res.body) {
        throw new Error("Resposta em streaming indisponível.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const evt = JSON.parse(trimmed) as ChatStreamEvent;

          if (evt.type === "meta") {
            setActiveConversationId(evt.conversationId);
          } else if (evt.type === "delta") {
            setStreamingDraft((prev) => prev + evt.text);
          } else if (evt.type === "final") {
            setActiveConversationId(evt.conversationId);
            setStreamingDraft("");
            setMessages((prev) => [
              ...prev,
              {
                id: evt.messageId,
                role: "assistant",
                content: evt.content,
                status: evt.status,
                citations: evt.citations,
                modelMetadata: {
                  modelId: evt.modelId,
                  cached: evt.cached,
                  droppedInvalidCitations: evt.droppedInvalidCitations,
                },
                createdAt: new Date().toISOString(),
              },
            ]);
            if (!evt.cached && evt.modelId !== "none") {
              setAiSettings((prev) => ({
                ...prev,
                dailyQuestionsUsed: prev.dailyQuestionsUsed + 1,
              }));
            }
            setConversations((prev) => {
              if (prev.some((c) => c.id === evt.conversationId)) return prev;
              return [
                {
                  id: evt.conversationId,
                  title: clean.slice(0, 90),
                  selectedSourceIds,
                  updatedAt: new Date().toISOString(),
                },
                ...prev,
              ];
            });
          } else if (evt.type === "error") {
            setChatError(evt.message);
          }
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        setStreamingDraft("");
        setChatError("Geração interrompida.");
      } else {
        setChatError(err instanceof Error ? err.message : "Erro ao processar consulta.");
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border-subtle pb-6 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-action">
            Pesquisa fundamentada
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-[-0.025em] text-fg sm:text-[28px]">
              Vertex Intelligence
            </h1>
            <Badge tone={aiSettings.consentGranted ? "success" : "warning"} dot>
              {aiSettings.consentGranted ? "Consentimento ativo" : "IA externa desligada"}
            </Badge>
            <Badge>
              Cota hoje: {aiSettings.dailyQuestionsUsed}/{aiSettings.dailyQuestionsLimit}
            </Badge>
          </div>
          <p className="text-sm text-fg-secondary">
            Respostas ancoradas em citações verificáveis com busca textual (FTS) sempre operacional.
          </p>
        </div>

        <SegmentedControl
          ariaLabel="Modo de pesquisa"
          layoutId="intelligence-mode-tabs"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            {
              value: "chat",
              label: "Pesquisa IA",
              icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
            },
            {
              value: "search",
              label: "Busca FTS (sem IA)",
              icon: <Search className="h-3.5 w-3.5" aria-hidden="true" />,
            },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Coluna esquerda: seletor de fontes + histórico */}
        <aside className="space-y-4 lg:col-span-4">
          <section className="vertex-card space-y-3 rounded-[var(--radius-panel)] p-4">
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-fg-muted">
                Fontes no escopo ({readySources.length}{" "}
                {readySources.length === 1 ? "pronta" : "prontas"})
              </h2>
              {selectedSourceIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedSourceIds([])}
                  className="text-xs font-medium text-action hover:underline"
                >
                  Usar todas
                </button>
              ) : null}
            </div>

            {readySources.length === 0 ? (
              <div className="space-y-2.5 text-xs text-fg-secondary">
                <p>Nenhuma fonte indexada ainda neste workspace.</p>
                <Button variant="secondary" size="sm" asChild>
                  <Link href={`/w/${workspaceId}/sources`}>
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    Importar fontes
                  </Link>
                </Button>
              </div>
            ) : (
              <ul className="max-h-60 space-y-1 overflow-y-auto">
                {readySources.map((src) => {
                  const checked = selectedSourceIds.includes(src.id);
                  return (
                    <li key={src.id}>
                      <label
                        className={`flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border px-2.5 py-2 text-xs transition-colors ${
                          checked
                            ? "border-action/35 bg-action/[0.06] font-medium text-fg"
                            : "border-transparent text-fg-secondary hover:bg-surface-muted/75 hover:text-fg"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSource(src.id)}
                          className="h-3.5 w-3.5 rounded accent-action"
                        />
                        <span className="min-w-0 flex-1 truncate">{src.title}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="border-t border-border-subtle pt-2.5 font-mono text-[10.5px] text-fg-muted">
              {selectedSourceIds.length === 0
                ? "Todas as fontes prontas serão consultadas."
                : `${selectedSourceIds.length} ${selectedSourceIds.length === 1 ? "fonte selecionada" : "fontes selecionadas"}.`}
            </p>
          </section>

          {conversations.length > 0 ? (
            <section className="vertex-card space-y-2.5 rounded-[var(--radius-panel)] p-4">
              <div className="flex items-center justify-between">
                <h2 className="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-fg-muted">
                  Conversas recentes
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setActiveConversationId(undefined);
                    setMessages([]);
                  }}
                  className="text-xs font-medium text-action hover:underline"
                >
                  Nova
                </button>
              </div>
              <ul className="max-h-48 space-y-1 overflow-y-auto">
                {conversations.map((conv) => (
                  <li key={conv.id}>
                    <button
                      type="button"
                      onClick={() => void loadConversation(conv.id)}
                      className={`w-full truncate rounded-[var(--radius-control)] px-2.5 py-2 text-left text-xs transition-colors ${
                        activeConversationId === conv.id
                          ? "border border-border-subtle bg-surface-muted font-medium text-fg"
                          : "text-fg-secondary hover:bg-surface-muted/65 hover:text-fg"
                      }`}
                    >
                      {conv.title}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>

        {/* Coluna principal: Chat RAG ou Busca Textual FTS */}
        <section className="space-y-4 lg:col-span-8">
          {activeTab === "search" ? (
            <div className="space-y-4 rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-fg">
                  Busca textual em português (FTS / Híbrida)
                </h2>
                <p className="text-xs text-fg-secondary">
                  Funciona localmente no PostgreSQL mesmo sem chave de IA ou consentimento externo.
                </p>
              </div>

              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmittedSearch(searchTerm.trim());
                }}
              >
                <Input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Digite termos-chave das suas fontes..."
                  aria-label="Buscar nos trechos das fontes"
                />
                <Button type="submit" variant="primary" size="md">
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Buscar
                </Button>
              </form>

              {searchQuery.isError ? (
                <ErrorBanner title="Erro na busca" message={searchQuery.error.message} />
              ) : searchQuery.isFetching ? (
                <p className="text-xs text-fg-muted">Pesquisando trechos...</p>
              ) : searchQuery.data ? (
                searchQuery.data.chunks.length === 0 ? (
                  <EmptyState
                    title="Nenhum trecho correspondente encontrado"
                    description="Tente outros termos ou confirme se suas fontes já estão com status 'Pronta'."
                  />
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between font-mono text-[11px] text-fg-muted">
                      <span>{searchQuery.data.chunks.length} trecho(s) encontrado(s)</span>
                      <span>
                        Modo: {searchQuery.data.modeUsed === "hybrid" ? "Híbrido (FTS + Vetorial)" : "FTS PostgreSQL"}
                      </span>
                    </div>
                    {searchQuery.data.chunks.map((chunk) => (
                      <article
                        key={chunk.chunkId}
                        className="space-y-2 rounded-[var(--radius-control)] border border-border-subtle bg-bg p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-medium text-fg">
                            <span>{chunk.sourceTitle}</span>
                            <Badge>
                              p. {chunk.pageStart}
                              {chunk.pageEnd !== chunk.pageStart ? `–${chunk.pageEnd}` : ""}
                            </Badge>
                            <Badge tone="neutral">{chunk.matchOrigin.toUpperCase()}</Badge>
                          </div>
                          <div className="flex items-center gap-3">
                            {canWrite ? (
                              <button
                                type="button"
                                disabled={creatingNoteForChunkId === chunk.chunkId}
                                onClick={() =>
                                  void handleCreateLinkedNote({
                                    sourceId: chunk.sourceId,
                                    sourceVersionId: chunk.sourceVersionId,
                                    chunkId: chunk.chunkId,
                                    sourceTitle: chunk.sourceTitle,
                                    pageStart: chunk.pageStart,
                                    pageEnd: chunk.pageEnd,
                                    excerpt: chunk.text,
                                    quoteHash: "",
                                  })
                                }
                                className="inline-flex items-center gap-1 text-xs font-medium text-fg-secondary hover:text-action"
                              >
                                <StickyNote className="h-3 w-3" aria-hidden="true" />
                                {creatingNoteForChunkId === chunk.chunkId
                                  ? "Criando..."
                                  : "Criar nota"}
                              </button>
                            ) : null}
                            <Link
                              href={`/w/${workspaceId}/sources/${chunk.sourceId}?chunk=${chunk.chunkId}&page=${chunk.pageStart}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-action hover:underline"
                            >
                              Abrir no leitor
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                        <p className="text-sm leading-relaxed text-fg-secondary">
                          {chunk.text.slice(0, 420)}
                          {chunk.text.length > 420 ? "…" : ""}
                        </p>
                      </article>
                    ))}
                  </div>
                )
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Consentimento explícito de privacidade (ADR-0003) */}
              {!aiSettings.consentGranted ? (
                <div className="vertex-card relative space-y-4 overflow-hidden rounded-[var(--radius-panel)] p-5 pl-6">
                  <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-warning/80" />
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-warning/10 text-warning">
                      <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="space-y-2 text-sm text-fg-secondary">
                      <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-fg">
                        Consentimento explícito para IA externa (Google Gemini Free Tier)
                      </h2>
                      <p className="text-xs leading-relaxed">
                        Por padrão, nenhum trecho das suas fontes é enviado a provedores externos.
                        Ao ativar o Vertex Intelligence, trechos relevantes selecionados e suas
                        perguntas são enviados à API gratuita do Google Gemini.
                      </p>
                      <p className="text-xs font-medium leading-relaxed text-fg">
                        Aviso importante de privacidade: na modalidade gratuita da Gemini API, os
                        dados enviados podem ser revisados por humanos e utilizados pelo Google para
                        melhorar seus modelos. Não envie documentos confidenciais ou sigilosos.
                      </p>
                      <p className="text-xs leading-relaxed text-fg-muted">
                        Você pode revogar este consentimento a qualquer momento nas Configurações
                        (interrompendo imediatamente novos envios; a revogação não apaga
                        retroativamente dados já processados pelo provedor externo).
                      </p>
                    </div>
                  </div>

                  {canWrite ? (
                    <div className="space-y-3 border-t border-border-subtle pt-3">
                      <label className="flex items-center gap-2 text-xs text-fg">
                        <input
                          type="checkbox"
                          checked={embeddingsOptIn}
                          onChange={(e) => setEmbeddingsOptIn(e.target.checked)}
                          className="accent-action"
                        />
                        <span>
                          Habilitar também geração de embeddings vetoriais (busca híbrida) para
                          novas fontes
                        </span>
                      </label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={consentMutation.isPending}
                          onClick={() =>
                            consentMutation.mutate({
                              consentGranted: true,
                              embeddingsEnabled: embeddingsOptIn,
                            })
                          }
                        >
                          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                          {consentMutation.isPending
                            ? "Salvando..."
                            : "Compreendo e autorizo envio ao Gemini Free"}
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTab("search")}
                        >
                          Continuar apenas com Busca FTS local
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-fg-muted">
                      Apenas proprietários ou editores do workspace podem conceder consentimento IA.
                    </p>
                  )}
                </div>
              ) : null}

              {/* Aviso honesto caso credencial/modelo Gemini não estejam configurados */}
              {aiSettings.consentGranted && !aiSettings.runtime.generationAvailable ? (
                <ErrorBanner
                  title="Geração por IA temporariamente indisponível"
                  message={
                    showDevDiagnostics
                      ? "Defina GOOGLE_GENERATIVE_AI_API_KEY e AI_GENERATION_MODEL em .env.local (validados no Google AI Studio Free Tier). Enquanto isso, utilize a aba 'Busca FTS (sem IA)'."
                      : "A geração assistida por IA não está ativa neste ambiente no momento. Utilize a aba 'Busca FTS (sem IA)' para pesquisar diretamente nas suas fontes."
                  }
                />
              ) : null}

              {chatError ? <ErrorBanner title="Aviso" message={chatError} /> : null}

              {/* Thread de mensagens */}
              <div className="vertex-card min-h-[260px] space-y-4 rounded-[var(--radius-panel)] p-5">
                {messages.length === 0 && !streamingDraft ? (
                  <EmptyState
                    icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
                    title="Pesquise com base nas suas fontes"
                    description="Faça uma pergunta, peça uma síntese ou compare argumentos entre fontes selecionadas. Toda afirmação factual retorna com citações verificáveis."
                    className="border-0 bg-transparent p-3 shadow-none"
                  />
                ) : (
                  <div className="space-y-4">
                    {messages.map((msg) => (
                      <article
                        key={msg.id}
                        className={`rounded-[var(--radius-control)] border p-4 ${
                          msg.role === "user"
                            ? "border-border-subtle bg-surface-muted/70"
                            : "border-border-subtle bg-bg"
                        }`}
                      >
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-fg-muted">
                          <span>{msg.role === "user" ? "Você" : "Vertex Intelligence"}</span>
                          <div className="flex items-center gap-1.5">
                            {msg.status === "insufficient_evidence" ? (
                              <Badge tone="warning">
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                Sem evidência suficiente
                              </Badge>
                            ) : null}
                            {msg.modelMetadata?.cached ? <Badge>Cache privado</Badge> : null}
                          </div>
                        </div>

                        <p className="whitespace-pre-wrap text-sm leading-[1.68] text-fg">
                          {msg.content}
                        </p>

                        {msg.citations.length > 0 ? (
                          <div className="mt-4 space-y-2 border-t border-border-subtle pt-3">
                            <p className="font-mono text-[11px] uppercase tracking-wider text-fg-muted">
                              Evidências verificadas ({msg.citations.length})
                            </p>
                            <ol className="space-y-2">
                              {msg.citations.map((cit, idx) => (
                                <li
                                  key={cit.chunkId}
                                  className="rounded-[var(--radius-control)] border border-border-subtle bg-surface p-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium text-fg">
                                      [{idx + 1}] {cit.sourceTitle} (p. {cit.pageStart}
                                      {cit.pageEnd !== cit.pageStart ? `–${cit.pageEnd}` : ""})
                                    </span>
                                    <div className="flex items-center gap-3">
                                      {canWrite ? (
                                        <button
                                          type="button"
                                          disabled={creatingNoteForChunkId === cit.chunkId}
                                          onClick={() => void handleCreateLinkedNote(cit)}
                                          className="inline-flex items-center gap-1 font-medium text-fg-secondary hover:text-action"
                                        >
                                          <StickyNote className="h-3 w-3" aria-hidden="true" />
                                          {creatingNoteForChunkId === cit.chunkId
                                            ? "Criando..."
                                            : "Criar nota"}
                                        </button>
                                      ) : null}
                                      <Link
                                        href={`/w/${workspaceId}/sources/${cit.sourceId}?chunk=${cit.chunkId}&page=${cit.pageStart}${activeConversationId ? `&from=intelligence&conversationId=${encodeURIComponent(activeConversationId)}` : ""}`}
                                        className="inline-flex items-center gap-1 font-medium text-action hover:underline"
                                      >
                                        Abrir fonte
                                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                      </Link>
                                    </div>
                                  </div>
                                  <p className="mt-1 line-clamp-2 text-fg-secondary">
                                    “{cit.excerpt}”
                                  </p>
                                </li>
                              ))}
                            </ol>
                          </div>
                        ) : null}
                      </article>
                    ))}

                    {streaming ? (
                      <article
                        aria-live="polite"
                        className="space-y-2.5 rounded-[var(--radius-control)] border border-action/35 bg-action/[0.04] p-4"
                      >
                        <div className="flex items-center justify-between font-mono text-[11px] text-action">
                          <span>Gerando resposta (citações provisórias em verificação)...</span>
                        </div>
                        <ProgressBar indeterminate label="Gerando resposta com citações" />
                        <p className="whitespace-pre-wrap text-sm leading-[1.68] text-fg">
                          {streamingDraft || "Recuperando trechos relevantes..."}
                        </p>
                      </article>
                    ) : null}
                  </div>
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={(e) => void handleSendQuestion(e)}
                className="vertex-card space-y-3 rounded-[var(--radius-panel)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <SegmentedControl
                    ariaLabel="Modo da pergunta"
                    layoutId="intelligence-task-mode"
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: "qa", label: "Pergunta" },
                      { value: "synthesis", label: "Síntese" },
                      { value: "comparison", label: "Comparação" },
                    ]}
                  />
                  <span className="font-mono text-[11px] text-fg-muted">
                    {aiSettings.runtime.generationModel ?? "modelo não configurado"}
                  </span>
                </div>

                <Textarea
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  rows={3}
                  disabled={
                    streaming ||
                    !aiSettings.consentGranted ||
                    !aiSettings.runtime.generationAvailable
                  }
                  placeholder={
                    !aiSettings.consentGranted
                      ? "Conceda o consentimento de privacidade acima ou use a aba 'Busca FTS (sem IA)'."
                      : "Pergunte algo sobre as fontes selecionadas..."
                  }
                  aria-label="Pergunta ao Vertex Intelligence"
                />

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-fg-muted">
                    Sem evidência nas fontes, o sistema recusará em vez de inventar.
                  </span>

                  {streaming ? (
                    <Button variant="danger" size="sm" onClick={handleStopStream}>
                      <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      Parar geração
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={
                        !question.trim() ||
                        !aiSettings.consentGranted ||
                        !aiSettings.runtime.generationAvailable
                      }
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Enviar
                    </Button>
                  )}
                </div>
              </form>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
