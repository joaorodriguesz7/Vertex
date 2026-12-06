"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, BookOpen, Check, Orbit, RefreshCw, Search, X, XCircle } from "lucide-react";
import {
  EDGE_STATUS_LABELS,
  NODE_KIND_LABELS,
  RELATION_KIND_LABELS,
  type GraphSnapshot,
} from "../domain/types";
import { NODE_KIND_COLORS } from "@/engines/spatial-3d/materials/node-materials";

interface AccessibleGraphListProps {
  workspaceId: string;
  snapshot: GraphSnapshot;
  selectedNodeId: string | null;
  canEdit: boolean;
  mutatingEdgeId: string | null;
  webglUnavailableReason: string | null;
  onRetryWebGL?: () => void;
  onCloseDrawer?: () => void;
  onSelectNode: (nodeId: string) => void;
  onUpdateEdgeStatus: (edgeId: string, status: "confirmed" | "rejected") => void;
  onBeforeNavigateToSource: () => void;
}

/**
 * Lista pesquisável e 100% acessível por teclado/VoiceOver de nós, clusters e conexões.
 * Serve simultaneamente como:
 * 1) alternativa acessível paralela ao canvas 3D;
 * 2) fallback honesto quando WebGL2 está indisponível ou ocorre context loss (NUNCA grafo 2D falso).
 */
export function AccessibleGraphList({
  workspaceId,
  snapshot,
  selectedNodeId,
  canEdit,
  mutatingEdgeId,
  webglUnavailableReason,
  onRetryWebGL,
  onCloseDrawer,
  onSelectNode,
  onUpdateEdgeStatus,
  onBeforeNavigateToSource,
}: AccessibleGraphListProps) {
  const [query, setQuery] = React.useState("");
  const [activeCluster, setActiveCluster] = React.useState<string>("all");

  const nodeMap = React.useMemo(
    () => new Map(snapshot.nodes.map((n) => [n.id, n])),
    [snapshot.nodes],
  );

  const filteredNodes = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return snapshot.nodes.filter((n) => {
      if (activeCluster !== "all" && n.clusterId !== activeCluster) return false;
      if (!q) return true;
      return (
        n.label.toLowerCase().includes(q) ||
        n.clusterLabel.toLowerCase().includes(q) ||
        NODE_KIND_LABELS[n.kind].toLowerCase().includes(q)
      );
    });
  }, [snapshot.nodes, query, activeCluster]);

  const activeNode = selectedNodeId ? nodeMap.get(selectedNodeId) ?? null : null;

  const activeEdges = React.useMemo(() => {
    if (!activeNode) return [];
    return snapshot.edges.filter(
      (e) => e.status !== "rejected" && (e.fromNodeId === activeNode.id || e.toNodeId === activeNode.id),
    );
  }, [snapshot.edges, activeNode]);

  return (
    <section
      aria-label="Lista acessível de nós e relações do Graph"
      data-testid="vertex-graph-accessible-list"
      className="flex h-full w-full flex-col overflow-hidden bg-[#0F172A] text-[#F5F5F7]"
    >
      {/* Banner explícito em caso de ausência de GPU / WebGL2 context loss */}
      {webglUnavailableReason ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 border-b border-[#8A4B00]/70 bg-[#1F1A12] px-4 py-3 text-sm text-[#F1C27A]"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-medium text-[#F5F5F7]">
                Renderização 3D WebGL2 temporariamente indisponível
              </p>
              <p className="text-xs text-[#F1C27A]">{webglUnavailableReason}</p>
            </div>
          </div>
          {onRetryWebGL ? (
            <button
              type="button"
              onClick={onRetryWebGL}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-control)] bg-[#8EB7FF] px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#A8C8FF]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Tentar restaurar cena 3D
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Cabeçalho da lista */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26364D] px-4 py-3">
        <div className="space-y-0.5">
          <h2 className="text-sm font-semibold text-[#F5F5F7]">
            Índice acessível do conhecimento ({filteredNodes.length}/{snapshot.nodes.length})
          </h2>
          <p className="text-xs text-[#A8B9D3]">
            Navegue por teclado por todos os nós, agrupamentos e evidências reais do workspace.
          </p>
        </div>
        {onCloseDrawer ? (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Voltar à cena 3D"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] px-3 py-1.5 text-xs font-medium text-[#DCE8FF] hover:bg-[#1C304E]"
          >
            <Orbit className="h-3.5 w-3.5" aria-hidden="true" />
            Cena 3D
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Busca e filtro por cluster */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#26364D] px-4 py-2.5">
        <label className="relative flex-1 min-w-[200px]">
          <span className="sr-only">Buscar nós por nome, tipo ou cluster</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B9D3]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar nós, tipos ou clusters..."
            className="h-9 w-full rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] pr-3 pl-8 text-xs text-[#F5F5F7] placeholder:text-[#8EA6C7] focus-visible:outline-2 focus-visible:outline-[#8EB7FF]"
          />
        </label>

        <select
          aria-label="Filtrar por agrupamento"
          value={activeCluster}
          onChange={(e) => setActiveCluster(e.target.value)}
          className="h-9 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] px-2.5 text-xs text-[#F5F5F7]"
        >
          <option value="all">Todos os clusters ({snapshot.clusters.length})</option>
          {snapshot.clusters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({c.count})
            </option>
          ))}
        </select>
      </div>

      {/* Conteúdo em 2 colunas responsivas */}
      <div className="grid min-h-0 flex-1 grid-cols-1 divide-y divide-[#26364D] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
        <div className="overflow-y-auto p-3 lg:col-span-6">
          {filteredNodes.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#A8B9D3]">
              Nenhum nó encontrado para os filtros aplicados.
            </p>
          ) : (
            <ul className="space-y-1.5" role="list">
              {filteredNodes.map((node) => {
                const isSelected = node.id === selectedNodeId;
                return (
                  <li key={node.id}>
                    <div
                      className={`flex items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2.5 transition-colors ${
                        isSelected
                          ? "border-[#8EB7FF] bg-[#192C48]"
                          : "border-[#26364D] bg-[#14233A]/60 hover:border-[#3D4E68]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectNode(node.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: NODE_KIND_COLORS[node.kind] }}
                            aria-hidden="true"
                          />
                          <span className="truncate text-sm font-medium text-[#F5F5F7]">
                            {node.label}
                          </span>
                        </div>
                        <span className="mt-0.5 block font-mono text-[10.5px] text-[#A8B9D3]">
                          {NODE_KIND_LABELS[node.kind]} · {node.clusterLabel} · {node.degree} conexão(ões)
                        </span>
                      </button>

                      {node.href ? (
                        <Link
                          href={
                            node.kind === "source"
                              ? `${node.href}?from=graph&nodeId=${encodeURIComponent(node.id)}`
                              : `${node.href}&from=graph&nodeId=${encodeURIComponent(node.id)}`
                          }
                          onClick={onBeforeNavigateToSource}
                          aria-label={`Abrir ${node.label}`}
                          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#0F172A] px-2.5 text-xs text-[#8EB7FF] hover:border-[#8EB7FF]"
                        >
                          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                          {node.kind === "source" ? "Ler" : "Abrir"}
                        </Link>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Detalhes e relações do nó selecionado na lista */}
        <div className="overflow-y-auto p-4 lg:col-span-6">
          {!activeNode ? (
            <div className="flex h-full items-center justify-center text-center text-xs text-[#A8B9D3]">
              Selecione um nó na lista para inspecionar suas conexões, aprovar sugestões ou abrir a fonte original.
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-1 border-b border-[#26364D] pb-3">
                <span className="font-mono text-[11px] text-[#8EB7FF]">
                  {NODE_KIND_LABELS[activeNode.kind]} · {activeNode.clusterLabel}
                </span>
                <h3 className="text-base font-semibold text-[#F5F5F7]">{activeNode.label}</h3>
                {activeNode.summary ? (
                  <p className="text-xs text-[#A8B9D3]">{activeNode.summary}</p>
                ) : null}
              </div>

              <div className="space-y-2.5">
                <h4 className="font-mono text-[11px] uppercase tracking-wider text-[#A8B9D3]">
                  Relações ({activeEdges.length})
                </h4>
                {activeEdges.length === 0 ? (
                  <p className="text-xs text-[#A8B9D3]">Sem relações registradas para este nó.</p>
                ) : (
                  activeEdges.map((edge) => {
                    const peerId =
                      edge.fromNodeId === activeNode.id ? edge.toNodeId : edge.fromNodeId;
                    const peer = nodeMap.get(peerId);
                    if (!peer) return null;
                    const ev = edge.evidenceIds
                      .map((id) => snapshot.evidenceById[id])
                      .find(Boolean);

                    return (
                      <div
                        key={edge.id}
                        className="space-y-2 rounded-[var(--radius-control)] border border-[#26364D] bg-[#14233A]/75 p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onSelectNode(peer.id)}
                            className="text-left text-xs font-medium text-[#F5F5F7] hover:text-[#8EB7FF]"
                          >
                            {peer.label}
                          </button>
                          <span className="font-mono text-[10px] text-[#A8B9D3]">
                            {RELATION_KIND_LABELS[edge.relationKind] ?? edge.relationKind} ·{" "}
                            {EDGE_STATUS_LABELS[edge.status]}
                          </span>
                        </div>

                        {ev ? (
                          <p className="rounded border border-[#26364D] bg-[#0F172A]/85 p-2 text-[11px] text-[#C8D0DB]">
                            &ldquo;{ev.excerpt}&rdquo; —{" "}
                            <Link
                              href={`/w/${workspaceId}/sources/${ev.sourceId}?chunk=${ev.chunkId}&page=${ev.pageStart}&from=graph`}
                              onClick={onBeforeNavigateToSource}
                              className="text-[#8EB7FF] underline"
                            >
                              {ev.sourceTitle} (p. {ev.pageStart})
                            </Link>
                          </p>
                        ) : null}

                        {canEdit && edge.status === "proposed" ? (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={mutatingEdgeId === edge.id}
                              onClick={() => onUpdateEdgeStatus(edge.id, "confirmed")}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-[var(--radius-control)] bg-[#176B46] px-2.5 text-xs font-medium text-white hover:bg-[#1E8255]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Aprovar
                            </button>
                            <button
                              type="button"
                              disabled={mutatingEdgeId === edge.id}
                              onClick={() => onUpdateEdgeStatus(edge.id, "rejected")}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-[var(--radius-control)] border border-[#3D4E68] px-2.5 text-xs text-[#FFB4AB] hover:bg-[#26364D]"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Rejeitar
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
