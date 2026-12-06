"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Check,
  Compass,
  ExternalLink,
  Link2,
  Route,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  EDGE_STATUS_LABELS,
  NODE_KIND_LABELS,
  RELATION_KIND_LABELS,
  type GraphEdgeDTO,
  type GraphNodeDTO,
  type GraphSnapshot,
} from "../domain/types";
import {
  NODE_KIND_COLORS,
  NODE_KIND_SHAPES_DESCRIPTION,
} from "@/engines/spatial-3d/materials/node-materials";

interface GraphInspectorProps {
  workspaceId: string;
  snapshot: GraphSnapshot;
  node: GraphNodeDTO;
  canEdit: boolean;
  mutatingEdgeId: string | null;
  onClose: () => void;
  onFlyToNode: (nodeId: string) => void;
  onFocusNeighborhood: (nodeId: string) => void;
  onStartPathFrom: (nodeId: string) => void;
  onOpenConnectDialog: (fromNodeId: string) => void;
  onUpdateEdgeStatus: (edgeId: string, status: "confirmed" | "rejected") => void;
  onDeleteEdge: (edgeId: string) => void;
  onBeforeNavigateToSource: () => void;
}

function formatInspectorLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (key === "pasted_text" || key === "pasted text") return "Textos colados";
  if (key === "pdf") return "Documentos PDF";
  if (key === "md" || key === "markdown") return "Markdown";
  if (key === "txt") return "Arquivos TXT";
  return raw;
}

function formatInspectorSummary(raw: string): string {
  return raw
    .replace(/\bPASTED_TEXT\b/g, "Texto colado")
    .replace(/(\d+)\s+trecho\(s\)\s+indexado\(s\)/gi, (_, n: string) =>
      n === "1" ? "1 trecho indexado" : `${n} trechos indexados`,
    );
}

export function GraphInspector({
  workspaceId,
  snapshot,
  node,
  canEdit,
  mutatingEdgeId,
  onClose,
  onFlyToNode,
  onFocusNeighborhood,
  onStartPathFrom,
  onOpenConnectDialog,
  onUpdateEdgeStatus,
  onDeleteEdge,
  onBeforeNavigateToSource,
}: GraphInspectorProps) {
  const nodeMap = React.useMemo(
    () => new Map(snapshot.nodes.map((n) => [n.id, n])),
    [snapshot.nodes],
  );

  const connectedEdges = React.useMemo(() => {
    const confirmed: Array<{ edge: GraphEdgeDTO; peer: GraphNodeDTO }> = [];
    const proposed: Array<{ edge: GraphEdgeDTO; peer: GraphNodeDTO }> = [];

    for (const edge of snapshot.edges) {
      if (edge.status === "rejected") continue;
      if (edge.fromNodeId !== node.id && edge.toNodeId !== node.id) continue;
      const peerId = edge.fromNodeId === node.id ? edge.toNodeId : edge.fromNodeId;
      const peer = nodeMap.get(peerId);
      if (!peer) continue;
      if (edge.status === "proposed") {
        proposed.push({ edge, peer });
      } else {
        confirmed.push({ edge, peer });
      }
    }

    return { confirmed, proposed };
  }, [snapshot.edges, node.id, nodeMap]);

  const shapeColor = NODE_KIND_COLORS[node.kind];

  return (
    <aside
      aria-label={`Inspector do nó ${node.label}`}
      data-testid="vertex-graph-inspector"
      className="pointer-events-auto relative flex max-h-[58dvh] w-full flex-col overflow-hidden rounded-t-[var(--radius-dialog)] border border-[#344968]/90 bg-[#0B1325]/94 text-[#F5F5F7] shadow-[0_18px_48px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-md lg:max-h-full lg:h-full lg:w-[368px] lg:rounded-[var(--radius-panel)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(142,183,255,0.6) 50%, transparent 100%)",
        }}
      />
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-3 border-b border-[#26364D] px-4 py-3.5">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] px-2 py-0.5 font-mono text-[10.5px] text-[#DCE8FF]"
              title={NODE_KIND_SHAPES_DESCRIPTION[node.kind]}
            >
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: shapeColor }}
                aria-hidden="true"
              />
              {NODE_KIND_LABELS[node.kind]}
            </span>
            <span className="rounded-[var(--radius-control)] border border-[#26364D] bg-[#111827]/80 px-2 py-0.5 font-mono text-[10.5px] text-[#A8B9D3]">
              {formatInspectorLabel(node.clusterLabel)}
            </span>
          </div>
          <h2 className="break-words text-base font-semibold leading-snug text-[#F5F5F7]">
            {node.label}
          </h2>
          {node.summary ? (
            <p className="text-xs leading-relaxed text-[#A8B9D3]">
              {formatInspectorSummary(node.summary)}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fechar inspector"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-[#A8B9D3] transition-colors hover:bg-[#192841] hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Métricas estruturais + ações primárias */}
      <div className="space-y-3 border-b border-[#26364D] px-4 py-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[var(--radius-control)] border border-[#26364D] bg-[#14233A]/65 px-2.5 py-2">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A8B9D3]">
              Conexões
            </span>
            <span className="text-sm font-semibold text-[#F5F5F7]">{node.degree}</span>
          </div>
          <div className="rounded-[var(--radius-control)] border border-[#26364D] bg-[#14233A]/65 px-2.5 py-2">
            <span className="block font-mono text-[10px] uppercase tracking-wider text-[#A8B9D3]">
              Conectividade
            </span>
            <span className="text-sm font-semibold text-[#F5F5F7]">
              {Math.round(node.centrality * 100)}%
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {node.href ? (
            <Link
              href={
                node.kind === "source"
                  ? `${node.href}?from=graph&nodeId=${encodeURIComponent(node.id)}`
                  : `${node.href}&from=graph&nodeId=${encodeURIComponent(node.id)}`
              }
              onClick={onBeforeNavigateToSource}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-control)] bg-[#8EB7FF] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#A8C8FF]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              {node.kind === "source"
                ? "Abrir no leitor"
                : node.kind === "note"
                  ? "Abrir nota"
                  : node.kind === "document"
                    ? "Abrir documento"
                    : "Abrir canvas"}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          ) : null}

          <button
            type="button"
            onClick={() => onFocusNeighborhood(node.id)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] px-2.5 py-1.5 text-xs font-medium text-[#DCE8FF] transition-colors hover:border-[#6F89AF] hover:bg-[#1C304E]"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Modo foco
          </button>

          <button
            type="button"
            onClick={() => onStartPathFrom(node.id)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] px-2.5 py-1.5 text-xs font-medium text-[#DCE8FF] transition-colors hover:border-[#6F89AF] hover:bg-[#1C304E]"
          >
            <Route className="h-3.5 w-3.5" aria-hidden="true" />
            Traçar caminho
          </button>

          {canEdit ? (
            <button
              type="button"
              onClick={() => onOpenConnectDialog(node.id)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#14233A] px-2.5 py-1.5 text-xs font-medium text-[#DCE8FF] transition-colors hover:border-[#6F89AF] hover:bg-[#1C304E]"
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Conectar
            </button>
          ) : null}
        </div>
      </div>

      {/* Lista rolável de conexões e evidências verificáveis */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-3.5">
        {/* Sugestões pendentes de revisão humana */}
        {connectedEdges.proposed.length > 0 ? (
          <section className="space-y-2.5" aria-label="Relações sugeridas para revisão">
            <div className="flex items-center justify-between">
              <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#C7C3F7]">
                Sugestões ({connectedEdges.proposed.length})
              </h3>
              <span className="font-mono text-[10px] text-[#A8B9D3]">Requer revisão humana</span>
            </div>

            <div className="space-y-2.5">
              {connectedEdges.proposed.map(({ edge, peer }) => (
                <EdgeEvidenceCard
                  key={edge.id}
                  workspaceId={workspaceId}
                  edge={edge}
                  peer={peer}
                  snapshot={snapshot}
                  canEdit={canEdit}
                  busy={mutatingEdgeId === edge.id}
                  onFlyToPeer={() => onFlyToNode(peer.id)}
                  onApprove={() => onUpdateEdgeStatus(edge.id, "confirmed")}
                  onReject={() => onUpdateEdgeStatus(edge.id, "rejected")}
                  onDelete={() => onDeleteEdge(edge.id)}
                  onBeforeNavigateToSource={onBeforeNavigateToSource}
                />
              ))}
            </div>
          </section>
        ) : null}

        {/* Relações confirmadas */}
        <section className="space-y-2.5" aria-label="Relações confirmadas">
          <div className="flex items-center justify-between">
            <h3 className="font-mono text-[11px] uppercase tracking-wider text-[#A8B9D3]">
              Confirmadas ({connectedEdges.confirmed.length})
            </h3>
          </div>

          {connectedEdges.confirmed.length === 0 ? (
            <p className="rounded-[var(--radius-control)] border border-dashed border-[#26364D] px-3 py-3 text-xs text-[#A8B9D3]">
              Nenhuma relação confirmada ligada a este nó ainda.
            </p>
          ) : (
            <div className="space-y-2.5">
              {connectedEdges.confirmed.map(({ edge, peer }) => (
                <EdgeEvidenceCard
                  key={edge.id}
                  workspaceId={workspaceId}
                  edge={edge}
                  peer={peer}
                  snapshot={snapshot}
                  canEdit={canEdit}
                  busy={mutatingEdgeId === edge.id}
                  onFlyToPeer={() => onFlyToNode(peer.id)}
                  onDelete={() => onDeleteEdge(edge.id)}
                  onBeforeNavigateToSource={onBeforeNavigateToSource}
                />
              ))}
            </div>
          )}
        </section>
      </div>
    </aside>
  );
}

interface EdgeEvidenceCardProps {
  workspaceId: string;
  edge: GraphEdgeDTO;
  peer: GraphNodeDTO;
  snapshot: GraphSnapshot;
  canEdit: boolean;
  busy: boolean;
  onFlyToPeer: () => void;
  onApprove?: () => void;
  onReject?: () => void;
  onDelete: () => void;
  onBeforeNavigateToSource: () => void;
}

function EdgeEvidenceCard({
  workspaceId,
  edge,
  peer,
  snapshot,
  canEdit,
  busy,
  onFlyToPeer,
  onApprove,
  onReject,
  onDelete,
  onBeforeNavigateToSource,
}: EdgeEvidenceCardProps) {
  const evidences = edge.evidenceIds
    .map((id) => snapshot.evidenceById[id])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <article className="space-y-2 rounded-[var(--radius-control)] border border-[#26364D] bg-[#14233A]/75 p-3">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onFlyToPeer}
          className="group min-w-0 text-left"
        >
          <span className="flex items-center gap-1.5 text-xs font-medium text-[#F5F5F7] group-hover:text-[#8EB7FF]">
            <span className="truncate">{peer.label}</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-[#8EB7FF]" aria-hidden="true" />
          </span>
          <span className="mt-0.5 block font-mono text-[10px] text-[#A8B9D3]">
            {RELATION_KIND_LABELS[edge.relationKind] ?? edge.relationKind} ·{" "}
            {EDGE_STATUS_LABELS[edge.status]}
            {edge.origin === "manual" ? " · Manual" : ""}
          </span>
        </button>

        {canEdit && edge.status === "confirmed" ? (
          <button
            type="button"
            disabled={busy}
            onClick={onDelete}
            aria-label={`Remover vínculo com ${peer.label}`}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-[#A8B9D3] hover:bg-[#26364D] hover:text-[#FFB4AB] disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {/* Evidências reais (trechos verificáveis de source_chunks) */}
      {evidences.length > 0 ? (
        <div className="space-y-1.5">
          {evidences.slice(0, 2).map((ev) => (
            <div
              key={ev.chunkId}
              className="rounded border border-[#26364D] bg-[#0F172A]/85 p-2 text-[11px] leading-relaxed text-[#C8D0DB]"
            >
              <p className="line-clamp-3">&ldquo;{ev.excerpt}&rdquo;</p>
              <div className="mt-1 flex items-center justify-between gap-2 font-mono text-[10px] text-[#8EB7FF]">
                <span className="truncate">
                  {ev.sourceTitle} · p. {ev.pageStart}
                </span>
                <Link
                  href={`/w/${workspaceId}/sources/${ev.sourceId}?chunk=${ev.chunkId}&page=${ev.pageStart}&from=graph`}
                  onClick={onBeforeNavigateToSource}
                  className="shrink-0 underline-offset-2 hover:underline"
                >
                  Ver trecho
                </Link>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="font-mono text-[10px] text-[#A8B9D3]">
          {edge.origin === "manual"
            ? "Vínculo editorial manual sem trecho anexado."
            : "Sem trecho de evidência vinculado."}
        </p>
      )}

      {canEdit && edge.status === "proposed" && onApprove && onReject ? (
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onApprove}
            className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-[var(--radius-control)] bg-[#176B46] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#1E8255] disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Aprovar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onReject}
            className="inline-flex min-h-[30px] flex-1 items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[#3D4E68] bg-[#19212E] px-2.5 text-xs font-medium text-[#FFB4AB] transition-colors hover:bg-[#26364D] disabled:opacity-50"
          >
            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Rejeitar
          </button>
        </div>
      ) : null}
    </article>
  );
}
