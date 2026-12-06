"use client";

import * as React from "react";
import Link from "next/link";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
  type OnEdgesChange,
  type OnNodesChange,
  type Viewport,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  AlertTriangle,
  BookOpen,
  BoxSelect,
  Check,
  Clock,
  ExternalLink,
  FileText,
  Layers,
  Map as MapIcon,
  Orbit,
  Plus,
  Redo2,
  RefreshCw,
  Save,
  Search,
  StickyNote,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Input, Textarea } from "@/design-system/primitives/input";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Badge, ErrorBanner } from "@/design-system/primitives/states";
import type { CanvasResourceKind } from "@/server/db/schema";
import type { LinkableWorkspaceResourcesDTO } from "@/modules/content-studio/application/content-sync";
import {
  canRedoCanvas,
  canUndoCanvas,
  createCanvasHistory,
  pushCanvasHistory,
  redoCanvasHistory,
  undoCanvasHistory,
  type CanvasHistoryStack,
} from "../domain/canvas-history";
import type { CanvasDetailDTO, CanvasEdgeDTO, CanvasElementDTO } from "../domain/types";

interface CanvasFlowSurfaceProps {
  workspaceId: string;
  canvas: CanvasDetailDTO;
  canWrite: boolean;
  resources: LinkableWorkspaceResourcesDTO | undefined;
  resourcesLoading: boolean;
  onRequestResources: () => void;
  onSaved: (updated: CanvasDetailDTO) => void;
  onReloadFromServer: () => void;
}

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "conflict" | "error";

interface ResourceNodeData extends Record<string, unknown> {
  label: string;
  body: string | null;
  resourceKind: CanvasResourceKind | null;
  resourceId: string | null;
  resourceDeleted: boolean;
  resourceHref: string | null;
}

interface GroupNodeData extends Record<string, unknown> {
  label: string;
}

interface TextCardNodeData extends Record<string, unknown> {
  label: string;
  body: string | null;
}

const RESOURCE_KIND_LABELS: Record<CanvasResourceKind, string> = {
  source: "Fonte",
  note: "Nota",
  document: "Documento",
  concept: "Conceito",
};

function ResourceCardNode({ data, selected }: NodeProps<Node<ResourceNodeData>>) {
  const kind = data.resourceKind;
  const KindIcon =
    kind === "source"
      ? BookOpen
      : kind === "note"
        ? StickyNote
        : kind === "document"
          ? FileText
          : Orbit;

  const kindTopAccent =
    kind === "source"
      ? "bg-[#0066CC] dark:bg-[#8EB7FF]"
      : kind === "note"
        ? "bg-[#176B46] dark:bg-[#80D6AA]"
        : kind === "document"
          ? "bg-[#526B8D] dark:bg-[#F3E4EC]"
          : "bg-[#6D5CE7] dark:bg-[#C7C3F7]";

  return (
    <div
      className={`vertex-card relative w-[256px] overflow-hidden rounded-[var(--radius-panel)] p-3.5 pt-4 transition-all duration-[var(--duration-quick)] ${
        data.resourceDeleted
          ? "border-danger/60"
          : selected
            ? "border-action ring-2 ring-action/25 shadow-[var(--shadow-card-hover)]"
            : ""
      }`}
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-[3px] ${kindTopAccent}`} />
      <Handle
        type="target"
        position={Position.Left}
        className="!h-3 !w-3 !border-2 !border-surface !bg-action !shadow-xs"
      />
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-fg-muted">
          <KindIcon className="h-3 w-3 text-action" aria-hidden="true" />
          {kind ? RESOURCE_KIND_LABELS[kind] : "Recurso"}
        </span>
        {data.resourceDeleted ? (
          <Badge tone="danger">Removido</Badge>
        ) : data.resourceHref ? (
          <Link
            href={data.resourceHref}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-mono text-[10px] text-action hover:underline"
          >
            Abrir
            <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      <p className="line-clamp-2 text-xs font-semibold leading-snug text-fg">{data.label}</p>
      {data.resourceDeleted ? (
        <p className="mt-1.5 text-[11px] text-danger">
          O recurso vinculado foi removido do workspace.
        </p>
      ) : data.body ? (
        <p className="mt-1.5 line-clamp-3 text-[11px] leading-relaxed text-fg-secondary">
          {data.body}
        </p>
      ) : null}
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-surface !bg-action"
      />
    </div>
  );
}

function GroupContainerNode({ data, selected }: NodeProps<Node<GroupNodeData>>) {
  return (
    <div
      className={`h-full w-full rounded-[var(--radius-dialog)] border-2 border-dashed bg-action/[0.04] p-3 transition-colors ${
        selected ? "border-action" : "border-border-control/60"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2 !w-2 !border !border-surface !bg-fg-muted"
      />
      <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border border-border-subtle bg-surface/95 px-2.5 py-1 text-xs font-semibold text-fg">
        <Layers className="h-3.5 w-3.5 text-action" aria-hidden="true" />
        <span>{data.label}</span>
      </div>
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2 !w-2 !border !border-surface !bg-fg-muted"
      />
    </div>
  );
}

function TextCardNode({ data, selected }: NodeProps<Node<TextCardNodeData>>) {
  return (
    <div
      className={`w-[230px] rounded-[var(--radius-panel)] border bg-surface-muted/95 p-3 shadow-[var(--shadow-subtle)] transition-colors ${
        selected ? "border-action ring-2 ring-action/25" : "border-border-subtle"
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-surface !bg-fg-secondary"
      />
      <span className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-fg-muted">
        Anotação
      </span>
      <p className="text-xs font-semibold text-fg">{data.label}</p>
      {data.body ? (
        <p className="mt-1 whitespace-pre-wrap text-[11px] leading-relaxed text-fg-secondary">
          {data.body}
        </p>
      ) : null}
      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-surface !bg-fg-secondary"
      />
    </div>
  );
}

const NODE_TYPES = {
  resource_card: ResourceCardNode,
  group: GroupContainerNode,
  text_card: TextCardNode,
};

function elementsToFlowNodes(elements: CanvasElementDTO[]): Node[] {
  // Grupos precisam vir antes de filhos no array do React Flow
  const sorted = [...elements].sort((a, b) => {
    if (a.type === "group" && b.type !== "group") return -1;
    if (a.type !== "group" && b.type === "group") return 1;
    return a.zIndex - b.zIndex;
  });

  return sorted.map((el) => ({
    id: el.elementKey,
    type: el.type,
    position: { x: el.positionX, y: el.positionY },
    parentId: el.parentElementKey ?? undefined,
    extent: el.parentElementKey ? ("parent" as const) : undefined,
    zIndex: el.zIndex,
    style:
      el.type === "group"
        ? { width: el.width ?? 420, height: el.height ?? 280 }
        : el.width && el.height
          ? { width: el.width, height: el.height }
          : undefined,
    data: {
      label: el.label,
      body: el.body,
      resourceKind: el.resourceKind,
      resourceId: el.resourceId,
      resourceDeleted: el.resourceDeleted,
      resourceHref: el.resourceHref,
    },
  }));
}

function edgesToFlowEdges(edges: CanvasEdgeDTO[]): Edge[] {
  return edges.map((ed) => ({
    id: ed.edgeKey,
    source: ed.sourceElementKey,
    target: ed.targetElementKey,
    label: ed.label ?? undefined,
    type: "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
    style: { stroke: "var(--action)", strokeWidth: 1.75 },
    data: { relationKind: ed.relationKind },
  }));
}

function flowNodesToElements(nodes: Node[]): CanvasElementDTO[] {
  return nodes.map((node) => {
    const d = (node.data ?? {}) as Partial<ResourceNodeData>;
    const type =
      node.type === "group" || node.type === "text_card" ? node.type : "resource_card";
    const widthVal =
      typeof node.style?.width === "number"
        ? node.style.width
        : typeof node.measured?.width === "number"
          ? node.measured.width
          : type === "group"
            ? 420
            : null;
    const heightVal =
      typeof node.style?.height === "number"
        ? node.style.height
        : typeof node.measured?.height === "number"
          ? node.measured.height
          : type === "group"
            ? 280
            : null;

    return {
      elementKey: node.id,
      type,
      resourceKind: type === "resource_card" ? (d.resourceKind ?? null) : null,
      resourceId: type === "resource_card" ? (d.resourceId ?? null) : null,
      resourceDeleted: Boolean(d.resourceDeleted),
      resourceHref: d.resourceHref ?? null,
      parentElementKey: node.parentId ?? null,
      label: typeof d.label === "string" && d.label.trim() ? d.label.trim() : "Elemento",
      body: typeof d.body === "string" ? d.body : null,
      positionX: Number(node.position.x.toFixed(2)),
      positionY: Number(node.position.y.toFixed(2)),
      width: widthVal ? Number(widthVal.toFixed(2)) : null,
      height: heightVal ? Number(heightVal.toFixed(2)) : null,
      zIndex: typeof node.zIndex === "number" ? node.zIndex : type === "group" ? 0 : 10,
      styleJson: null,
    };
  });
}

function flowEdgesToEdges(edges: Edge[]): CanvasEdgeDTO[] {
  return edges.map((ed) => ({
    edgeKey: ed.id,
    sourceElementKey: ed.source,
    targetElementKey: ed.target,
    label: typeof ed.label === "string" ? ed.label : null,
    relationKind:
      typeof (ed.data as { relationKind?: string } | undefined)?.relationKind === "string"
        ? (ed.data as { relationKind: string }).relationKind
        : "related_to",
  }));
}

function generateKey(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function CanvasFlowSurfaceInner({
  workspaceId,
  canvas,
  canWrite,
  resources,
  resourcesLoading,
  onRequestResources,
  onSaved,
  onReloadFromServer,
}: CanvasFlowSurfaceProps) {
  const [nodes, setNodes] = React.useState<Node[]>(() => elementsToFlowNodes(canvas.elements));
  const [edges, setEdges] = React.useState<Edge[]>(() => edgesToFlowEdges(canvas.edges));
  const [viewport, setViewport] = React.useState<Viewport>(canvas.viewport);
  const [revision, setRevision] = React.useState(canvas.revision);
  const [title, setTitle] = React.useState(canvas.title);

  const [history, setHistory] = React.useState<CanvasHistoryStack>(() =>
    createCanvasHistory({ elements: canvas.elements, edges: canvas.edges }),
  );
  const [saveStatus, setSaveStatus] = React.useState<SaveStatus>("idle");
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [conflictServerRev, setConflictServerRev] = React.useState<number | null>(null);
  const [showMiniMap, setShowMiniMap] = React.useState(false);

  // Modais de criação
  const [resourcePickerOpen, setResourcePickerOpen] = React.useState(false);
  const [resourceSearch, setResourceSearch] = React.useState("");
  const [textCardModalOpen, setTextCardModalOpen] = React.useState(false);
  const [textCardTitle, setTextCardTitle] = React.useState("");
  const [textCardBody, setTextCardBody] = React.useState("");

  const saveTimerRef = React.useRef<number | null>(null);
  const latestRef = React.useRef({ nodes, edges, viewport, revision, title });

  React.useEffect(() => {
    latestRef.current = { nodes, edges, viewport, revision, title };
  }, [nodes, edges, viewport, revision, title]);

  const persistBatch = React.useCallback(
    async (overrideRevision?: number) => {
      if (!canWrite) return;
      const snap = latestRef.current;
      const expectedRevision = overrideRevision ?? snap.revision;

      setSaveStatus("saving");
      setSaveError(null);

      try {
        const payload = {
          title: snap.title.trim() || "Canvas sem título",
          viewport: {
            x: Number(snap.viewport.x.toFixed(2)),
            y: Number(snap.viewport.y.toFixed(2)),
            zoom: Number(Math.max(0.1, Math.min(4, snap.viewport.zoom)).toFixed(3)),
          },
          elements: flowNodesToElements(snap.nodes).map((el) => ({
            elementKey: el.elementKey,
            type: el.type,
            resourceKind: el.resourceKind,
            resourceId: el.resourceId,
            parentElementKey: el.parentElementKey,
            label: el.label,
            body: el.body,
            positionX: el.positionX,
            positionY: el.positionY,
            width: el.width,
            height: el.height,
            zIndex: el.zIndex,
            styleJson: el.styleJson,
          })),
          edges: flowEdgesToEdges(snap.edges),
          expectedRevision,
        };

        const res = await fetch(`/api/workspaces/${workspaceId}/canvases/${canvas.id}`, {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        });

        const json = (await res.json()) as {
          data?: CanvasDetailDTO;
          error?: { message?: string; meta?: { currentRevision?: number } };
        };

        if (res.status === 409) {
          setSaveStatus("conflict");
          setConflictServerRev(json.error?.meta?.currentRevision ?? expectedRevision + 1);
          setSaveError(json.error?.message ?? "Conflito de revisão no Canvas.");
          return;
        }

        if (!res.ok || !json.data) {
          throw new Error(json.error?.message ?? "Falha ao salvar o Canvas.");
        }

        setRevision(json.data.revision);
        setConflictServerRev(null);
        setSaveStatus("saved");
        onSaved(json.data);
      } catch (err) {
        setSaveStatus("error");
        setSaveError(err instanceof Error ? err.message : "Erro ao salvar o Canvas.");
      }
    },
    [canWrite, workspaceId, canvas.id, onSaved],
  );

  const scheduleAutoSave = React.useCallback(() => {
    if (!canWrite) return;
    setSaveStatus("dirty");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      void persistBatch();
    }, 1100);
  }, [canWrite, persistBatch]);

  React.useEffect(() => {
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, []);

  const commitHistory = React.useCallback(
    (nextNodes: Node[], nextEdges: Edge[]) => {
      setHistory((prev) =>
        pushCanvasHistory(prev, {
          elements: flowNodesToElements(nextNodes),
          edges: flowEdgesToEdges(nextEdges),
        }),
      );
      scheduleAutoSave();
    },
    [scheduleAutoSave],
  );

  const handleUndo = React.useCallback(() => {
    setHistory((prev) => {
      if (!canUndoCanvas(prev)) return prev;
      const next = undoCanvasHistory(prev);
      setNodes(elementsToFlowNodes(next.present.elements));
      setEdges(edgesToFlowEdges(next.present.edges));
      scheduleAutoSave();
      return next;
    });
  }, [scheduleAutoSave]);

  const handleRedo = React.useCallback(() => {
    setHistory((prev) => {
      if (!canRedoCanvas(prev)) return prev;
      const next = redoCanvasHistory(prev);
      setNodes(elementsToFlowNodes(next.present.elements));
      setEdges(edgesToFlowEdges(next.present.edges));
      scheduleAutoSave();
      return next;
    });
  }, [scheduleAutoSave]);

  // Atalhos Cmd/Ctrl+Z e Cmd/Ctrl+Shift+Z para Undo/Redo
  React.useEffect(() => {
    if (!canWrite) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [canWrite, handleUndo, handleRedo]);

  const onNodesChange = React.useCallback<OnNodesChange>((changes) => {
    setNodes((nds) => changes.applyTo(nds));
  }, []);

  const onEdgesChange = React.useCallback<OnEdgesChange>((changes) => {
    setEdges((eds) => changes.applyTo(eds));
  }, []);

  const onNodeDragStop = React.useCallback(() => {
    if (!canWrite) return;
    commitHistory(latestRef.current.nodes, latestRef.current.edges);
  }, [canWrite, commitHistory]);

  const onConnect = React.useCallback(
    (connection: Connection) => {
      if (!canWrite || !connection.source || !connection.target) return;
      if (connection.source === connection.target) return;
      const newEdge: Edge = {
        id: generateKey("edge"),
        source: connection.source,
        target: connection.target,
        type: "smoothstep",
        markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
        style: { stroke: "var(--action)", strokeWidth: 1.75 },
        data: { relationKind: "related_to" },
      };
      const nextEdges = [...latestRef.current.edges, newEdge];
      setEdges(nextEdges);
      commitHistory(latestRef.current.nodes, nextEdges);
    },
    [canWrite, commitHistory],
  );

  const addResourceCard = (item: {
    kind: CanvasResourceKind;
    id: string;
    label: string;
    href: string;
  }) => {
    const offset = (latestRef.current.nodes.length % 6) * 42;
    const newNode: Node = {
      id: generateKey("res"),
      type: "resource_card",
      position: { x: 100 + offset, y: 90 + offset },
      zIndex: 10,
      data: {
        label: item.label,
        body: null,
        resourceKind: item.kind,
        resourceId: item.id,
        resourceDeleted: false,
        resourceHref: item.href,
      },
    };
    const nextNodes = [...latestRef.current.nodes, newNode];
    setNodes(nextNodes);
    commitHistory(nextNodes, latestRef.current.edges);
    setResourcePickerOpen(false);
  };

  const addGroupOrWrapSelection = () => {
    const selectedNodes = latestRef.current.nodes.filter(
      (n) => n.selected && n.type !== "group" && !n.parentId,
    );
    const groupId = generateKey("grp");

    if (selectedNodes.length >= 2) {
      const minX = Math.min(...selectedNodes.map((n) => n.position.x)) - 28;
      const minY = Math.min(...selectedNodes.map((n) => n.position.y)) - 52;
      const maxX = Math.max(...selectedNodes.map((n) => n.position.x + 260)) + 28;
      const maxY = Math.max(...selectedNodes.map((n) => n.position.y + 130)) + 28;

      const groupNode: Node = {
        id: groupId,
        type: "group",
        position: { x: minX, y: minY },
        zIndex: 0,
        style: { width: Math.max(360, maxX - minX), height: Math.max(240, maxY - minY) },
        data: { label: "Agrupamento de pesquisa" },
      };

      const selectedIds = new Set(selectedNodes.map((n) => n.id));
      const updatedNodes = latestRef.current.nodes.map((n) => {
        if (!selectedIds.has(n.id)) return n;
        return {
          ...n,
          parentId: groupId,
          extent: "parent" as const,
          position: {
            x: n.position.x - minX,
            y: n.position.y - minY,
          },
          selected: false,
        };
      });

      const nextNodes = [groupNode, ...updatedNodes];
      setNodes(nextNodes);
      commitHistory(nextNodes, latestRef.current.edges);
      return;
    }

    const offset = (latestRef.current.nodes.length % 5) * 36;
    const groupNode: Node = {
      id: groupId,
      type: "group",
      position: { x: 60 + offset, y: 60 + offset },
      zIndex: 0,
      style: { width: 420, height: 280 },
      data: { label: "Novo agrupamento" },
    };
    const nextNodes = [groupNode, ...latestRef.current.nodes];
    setNodes(nextNodes);
    commitHistory(nextNodes, latestRef.current.edges);
  };

  const addTextCard = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = textCardTitle.trim();
    if (!cleanTitle) return;
    const offset = (latestRef.current.nodes.length % 6) * 38;
    const newNode: Node = {
      id: generateKey("txt"),
      type: "text_card",
      position: { x: 140 + offset, y: 120 + offset },
      zIndex: 10,
      data: {
        label: cleanTitle,
        body: textCardBody.trim() || null,
      },
    };
    const nextNodes = [...latestRef.current.nodes, newNode];
    setNodes(nextNodes);
    commitHistory(nextNodes, latestRef.current.edges);
    setTextCardTitle("");
    setTextCardBody("");
    setTextCardModalOpen(false);
  };

  const removeSelected = () => {
    const selectedNodeIds = new Set(
      latestRef.current.nodes.filter((n) => n.selected).map((n) => n.id),
    );
    const selectedEdgeIds = new Set(
      latestRef.current.edges.filter((e) => e.selected).map((e) => e.id),
    );
    if (selectedNodeIds.size === 0 && selectedEdgeIds.size === 0) return;

    const nextNodes = latestRef.current.nodes
      .filter((n) => !selectedNodeIds.has(n.id))
      .map((n) =>
        n.parentId && selectedNodeIds.has(n.parentId)
          ? { ...n, parentId: undefined, extent: undefined }
          : n,
      );
    const nextEdges = latestRef.current.edges.filter(
      (e) =>
        !selectedEdgeIds.has(e.id) &&
        !selectedNodeIds.has(e.source) &&
        !selectedNodeIds.has(e.target),
    );
    setNodes(nextNodes);
    setEdges(nextEdges);
    commitHistory(nextNodes, nextEdges);
  };

  const pickerItems = React.useMemo(() => {
    const q = resourceSearch.trim().toLowerCase();
    const list: Array<{
      kind: CanvasResourceKind;
      id: string;
      label: string;
      href: string;
    }> = [];

    for (const s of resources?.sources ?? []) {
      list.push({
        kind: "source",
        id: s.id,
        label: s.title,
        href: `/w/${workspaceId}/sources/${s.id}`,
      });
    }
    for (const n of resources?.notes ?? []) {
      list.push({
        kind: "note",
        id: n.id,
        label: n.title,
        href: `/w/${workspaceId}/notes?noteId=${n.id}`,
      });
    }
    for (const d of resources?.documents ?? []) {
      list.push({
        kind: "document",
        id: d.id,
        label: d.title,
        href: `/w/${workspaceId}/documents?documentId=${d.id}`,
      });
    }
    for (const c of resources?.concepts ?? []) {
      list.push({
        kind: "concept",
        id: c.id,
        label: c.label,
        href: `/w/${workspaceId}/graph`,
      });
    }

    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        RESOURCE_KIND_LABELS[item.kind].toLowerCase().includes(q),
    );
  }, [resources, resourceSearch, workspaceId]);

  const hasSelection = nodes.some((n) => n.selected) || edges.some((e) => e.selected);

  return (
    <div className="relative flex h-full w-full flex-col">
      {/* Barra superior do Canvas */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface/92 px-3.5 py-2 backdrop-blur-md">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:flex-initial">
          <Input
            value={title}
            disabled={!canWrite}
            onChange={(e) => {
              setTitle(e.target.value);
              scheduleAutoSave();
            }}
            aria-label="Título do canvas"
            className="h-8 w-full min-w-0 text-xs font-semibold sm:w-64"
          />
          <CanvasStatusBadge status={saveStatus} revision={revision} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canWrite ? (
            <>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  onRequestResources();
                  setResourcePickerOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Recurso
              </Button>
              <Button variant="secondary" size="sm" onClick={addGroupOrWrapSelection}>
                <BoxSelect className="h-3.5 w-3.5" aria-hidden="true" />
                Agrupar
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setTextCardModalOpen(true)}
              >
                <Type className="h-3.5 w-3.5" aria-hidden="true" />
                Card
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Desfazer (Cmd+Z)"
                title="Desfazer"
                disabled={!canUndoCanvas(history)}
                onClick={handleUndo}
                className="h-8 w-8 min-h-8 min-w-8"
              >
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Refazer (Cmd+Shift+Z)"
                title="Refazer"
                disabled={!canRedoCanvas(history)}
                onClick={handleRedo}
                className="h-8 w-8 min-h-8 min-w-8"
              >
                <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              {hasSelection ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={removeSelected}
                  className="text-danger hover:bg-danger/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Remover
                </Button>
              ) : null}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void persistBatch()}
                disabled={saveStatus === "saving"}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                Salvar
              </Button>
            </>
          ) : null}

          <Button
            variant="ghost"
            size="icon"
            aria-label="Alternar minimapa"
            title="Alternar minimapa"
            onClick={() => setShowMiniMap((v) => !v)}
            className="h-8 w-8 min-h-8 min-w-8"
          >
            <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {/* Banner de conflito 409 ou erro */}
      {saveStatus === "conflict" ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 border-b border-danger/50 bg-danger/10 px-4 py-2 text-xs text-fg"
        >
          <span className="flex items-center gap-1.5 font-medium text-danger">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            Conflito de revisão (HTTP 409) — servidor na rev. {conflictServerRev}.
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" onClick={onReloadFromServer}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Recarregar
            </Button>
            {conflictServerRev ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void persistBatch(conflictServerRev)}
              >
                Aplicar minha versão
              </Button>
            ) : null}
          </div>
        </div>
      ) : saveError ? (
        <div className="p-2">
          <ErrorBanner title="Erro no Canvas" message={saveError} />
        </div>
      ) : null}

      {/* Superfície infinita React Flow OSS */}
      <div className="relative min-h-0 flex-1 bg-bg" data-testid="vertex-canvas-surface">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          defaultViewport={canvas.viewport}
          nodesDraggable={canWrite}
          nodesConnectable={canWrite}
          elementsSelectable
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={onNodeDragStop}
          onConnect={onConnect}
          onMoveEnd={(_, nextViewport) => {
            setViewport(nextViewport);
            scheduleAutoSave();
          }}
          fitView={nodes.length > 0 && canvas.viewport.x === 0 && canvas.viewport.y === 0 && canvas.viewport.zoom === 1}
          proOptions={{ hideAttribution: false }}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.2} />
          <Controls showInteractive={false} />
          {showMiniMap ? <MiniMap pannable zoomable /> : null}
        </ReactFlow>

        {nodes.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="pointer-events-auto max-w-md space-y-3 rounded-[var(--radius-panel)] border border-border-subtle bg-surface/95 p-6 text-center shadow-[var(--shadow-panel)]">
              <h2 className="text-sm font-semibold text-fg">Espaço infinito pronto</h2>
              <p className="text-xs leading-relaxed text-fg-secondary">
                Adicione fontes, notas, documentos e conceitos reais deste workspace, arraste
                conectores entre cards e organize agrupamentos. Tudo persiste no PostgreSQL e
                sincroniza com o Vertex Graph 3D.
              </p>
              {canWrite ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onRequestResources();
                    setResourcePickerOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Adicionar recurso ao Canvas
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {/* Modal: Adicionar recurso real do workspace */}
      <Dialog open={resourcePickerOpen} onOpenChange={setResourcePickerOpen}>
        <DialogContent
          title="Adicionar recurso real ao Canvas"
          description="Selecione uma fonte, nota, documento ou conceito deste workspace."
          className="max-w-xl"
        >
          <div className="space-y-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-muted"
                aria-hidden="true"
              />
              <Input
                value={resourceSearch}
                onChange={(e) => setResourceSearch(e.target.value)}
                placeholder="Filtrar recursos do workspace..."
                aria-label="Filtrar recursos para o Canvas"
                className="pl-9"
              />
            </div>

            {resourcesLoading ? (
              <p className="py-6 text-center text-xs text-fg-muted">Carregando recursos...</p>
            ) : pickerItems.length === 0 ? (
              <p className="py-6 text-center text-xs text-fg-muted">
                Nenhum recurso disponível neste workspace ainda.
              </p>
            ) : (
              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {pickerItems.map((item) => (
                  <button
                    key={`${item.kind}:${item.id}`}
                    type="button"
                    onClick={() => addResourceCard(item)}
                    className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-bg/60 px-3 py-2 text-left text-xs transition-colors hover:border-action hover:bg-surface-muted/70"
                  >
                    <span className="truncate font-medium text-fg">{item.label}</span>
                    <Badge>{RESOURCE_KIND_LABELS[item.kind]}</Badge>
                  </button>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal: Criar card de texto livre */}
      <Dialog open={textCardModalOpen} onOpenChange={setTextCardModalOpen}>
        <DialogContent
          title="Novo card de anotação"
          description="Adicione uma hipótese, pergunta orientadora ou síntese curta diretamente no Canvas."
        >
          <form onSubmit={addTextCard} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="canvas-card-title" className="block text-xs font-medium text-fg">
                Título
              </label>
              <Input
                id="canvas-card-title"
                required
                maxLength={140}
                value={textCardTitle}
                onChange={(e) => setTextCardTitle(e.target.value)}
                placeholder="Ex.: Hipótese central da revisão"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="canvas-card-body" className="block text-xs font-medium text-fg">
                Conteúdo (opcional)
              </label>
              <Textarea
                id="canvas-card-body"
                rows={3}
                maxLength={800}
                value={textCardBody}
                onChange={(e) => setTextCardBody(e.target.value)}
                placeholder="Notas breves para conectar aos recursos..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setTextCardModalOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Adicionar card
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CanvasFlowSurface(props: CanvasFlowSurfaceProps) {
  return (
    <ReactFlowProvider>
      <CanvasFlowSurfaceInner {...props} />
    </ReactFlowProvider>
  );
}

function CanvasStatusBadge({ status, revision }: { status: SaveStatus; revision: number }) {
  if (status === "saving") {
    return (
      <Badge tone="action">
        <Clock className="mr-1 h-3 w-3" aria-hidden="true" />
        Salvando…
      </Badge>
    );
  }
  if (status === "saved") {
    return (
      <Badge tone="success">
        <Check className="mr-1 h-3 w-3" aria-hidden="true" />
        Salvo · rev. {revision}
      </Badge>
    );
  }
  if (status === "dirty") return <Badge tone="warning">Alterações pendentes · rev. {revision}</Badge>;
  if (status === "conflict") return <Badge tone="danger">Conflito 409</Badge>;
  if (status === "error") return <Badge tone="danger">Erro ao salvar</Badge>;
  return <Badge>rev. {revision}</Badge>;
}
