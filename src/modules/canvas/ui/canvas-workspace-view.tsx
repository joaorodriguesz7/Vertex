"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, Plus, Trash2 } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { EmptyState, ErrorBanner, Skeleton } from "@/design-system/primitives/states";
import type { LinkableWorkspaceResourcesDTO } from "@/modules/content-studio/application/content-sync";
import type { CanvasDetailDTO, CanvasListItemDTO } from "../domain/types";

const CanvasFlowSurface = dynamic(
  () => import("./canvas-flow-surface").then((m) => m.CanvasFlowSurface),
  {
    ssr: false,
    loading: () => <Skeleton className="h-full w-full rounded-none" />,
  },
);

interface CanvasWorkspaceViewProps {
  workspaceId: string;
  canWrite: boolean;
  initialCanvases: CanvasListItemDTO[];
  initialActiveCanvas: CanvasDetailDTO | null;
}

async function fetchCanvases(workspaceId: string): Promise<CanvasListItemDTO[]> {
  const res = await fetch(`/api/workspaces/${workspaceId}/canvases`, { cache: "no-store" });
  const json = (await res.json()) as { data?: CanvasListItemDTO[]; error?: { message: string } };
  if (!res.ok) throw new Error(json.error?.message ?? "Não foi possível carregar os canvases.");
  return json.data ?? [];
}

async function fetchCanvasDetail(workspaceId: string, canvasId: string): Promise<CanvasDetailDTO> {
  const res = await fetch(`/api/workspaces/${workspaceId}/canvases/${canvasId}`, {
    cache: "no-store",
  });
  const json = (await res.json()) as { data?: CanvasDetailDTO; error?: { message: string } };
  if (!res.ok || !json.data) {
    throw new Error(json.error?.message ?? "Não foi possível abrir o canvas.");
  }
  return json.data;
}

async function fetchWorkspaceResources(
  workspaceId: string,
): Promise<LinkableWorkspaceResourcesDTO> {
  const res = await fetch(`/api/workspaces/${workspaceId}/resources`, { cache: "no-store" });
  const json = (await res.json()) as {
    data?: LinkableWorkspaceResourcesDTO;
    error?: { message: string };
  };
  if (!res.ok || !json.data) {
    throw new Error(json.error?.message ?? "Não foi possível carregar recursos do workspace.");
  }
  return json.data;
}

export function CanvasWorkspaceView({
  workspaceId,
  canWrite,
  initialCanvases,
  initialActiveCanvas,
}: CanvasWorkspaceViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialActiveCanvas?.id ?? initialCanvases[0]?.id ?? null,
  );
  const [activeCanvas, setActiveCanvas] = React.useState<CanvasDetailDTO | null>(
    initialActiveCanvas,
  );
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [resourcesRequested, setResourcesRequested] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<CanvasListItemDTO | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [surfaceResetKey, setSurfaceResetKey] = React.useState(0);

  const canvasesQuery = useQuery({
    queryKey: ["workspace-canvases", workspaceId],
    queryFn: () => fetchCanvases(workspaceId),
    initialData: initialCanvases,
  });

  const resourcesQuery = useQuery({
    queryKey: ["workspace-linkable-resources", workspaceId],
    queryFn: () => fetchWorkspaceResources(workspaceId),
    enabled: resourcesRequested,
  });

  const selectCanvas = React.useCallback(
    async (canvasId: string) => {
      setSelectedId(canvasId);
      setLoadingDetail(true);
      setErrorMsg(null);
      try {
        const detail = await fetchCanvasDetail(workspaceId, canvasId);
        setActiveCanvas(detail);
        setSurfaceResetKey((n) => n + 1);
        router.replace(`/w/${workspaceId}/canvas?canvasId=${canvasId}`, { scroll: false });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Erro ao carregar canvas.");
      } finally {
        setLoadingDetail(false);
      }
    },
    [workspaceId, router],
  );

  const handleCreateCanvas = async () => {
    if (!canWrite) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/canvases`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: `Mapa de pesquisa ${(canvasesQuery.data?.length ?? 0) + 1}`,
        }),
      });
      const json = (await res.json()) as { data?: CanvasDetailDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível criar o canvas.");
      }
      setSelectedId(json.data.id);
      setActiveCanvas(json.data);
      await queryClient.invalidateQueries({ queryKey: ["workspace-canvases", workspaceId] });
      router.replace(`/w/${workspaceId}/canvas?canvasId=${json.data.id}`, { scroll: false });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao criar canvas.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCanvas = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/canvases/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = (await res.json()) as { error?: { message: string } };
        throw new Error(json.error?.message ?? "Não foi possível excluir o canvas.");
      }
      const remaining = (canvasesQuery.data ?? []).filter((c) => c.id !== deleteTarget.id);
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ["workspace-canvases", workspaceId] });
      if (selectedId === deleteTarget.id) {
        const next = remaining[0];
        if (next) void selectCanvas(next.id);
        else {
          setSelectedId(null);
          setActiveCanvas(null);
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao excluir canvas.");
    } finally {
      setBusy(false);
    }
  };

  const list = canvasesQuery.data ?? [];

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] w-full flex-col lg:flex-row">
      {/* Barra lateral de seleção de quadros Canvas */}
      <aside
        aria-label="Quadros do Vertex Canvas"
        className="flex shrink-0 flex-col border-b border-border-subtle bg-surface lg:w-60 lg:border-r lg:border-b-0"
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <LayoutGrid className="h-4 w-4 text-action" aria-hidden="true" />
            <h1 className="text-sm font-semibold text-fg">Vertex Canvas</h1>
          </div>
          {canWrite ? (
            <Button
              variant="primary"
              size="sm"
              disabled={busy}
              onClick={() => void handleCreateCanvas()}
              className="h-7 px-2 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Novo
            </Button>
          ) : null}
        </div>

        <div className="flex gap-1.5 overflow-x-auto p-2 lg:flex-1 lg:flex-col lg:overflow-y-auto">
          {list.length === 0 ? (
            <p className="px-2 py-4 text-xs text-fg-muted">
              Nenhum quadro criado ainda.
            </p>
          ) : (
            list.map((item) => {
              const active = item.id === selectedId;
              return (
                <div
                  key={item.id}
                  className={`relative flex shrink-0 items-center justify-between gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-2 text-xs transition-all duration-[var(--duration-quick)] ${
                    active
                      ? "border-action/40 bg-surface-muted/90 font-medium text-fg shadow-[var(--shadow-subtle)]"
                      : "border-transparent text-fg-secondary hover:border-border-subtle hover:bg-surface-muted/50"
                  }`}
                >
                  {active ? (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 bottom-2 left-0 w-[2.5px] rounded-r-full bg-action"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void selectCanvas(item.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate">{item.title}</span>
                    <span className="block font-mono text-[10px] text-fg-muted">
                      {item.elementCount} {item.elementCount === 1 ? "card" : "cards"} ·{" "}
                      {item.edgeCount} {item.edgeCount === 1 ? "conexão" : "conexões"}
                    </span>
                  </button>
                  {canWrite ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Excluir canvas ${item.title}`}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-muted hover:bg-danger/10 hover:text-danger"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Área principal do Canvas */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {errorMsg ? (
          <div className="p-3">
            <ErrorBanner title="Erro no Vertex Canvas" message={errorMsg} />
          </div>
        ) : null}

        {loadingDetail ? (
          <div className="flex-1 p-4">
            <Skeleton className="h-full w-full" />
          </div>
        ) : !activeCanvas ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<LayoutGrid className="h-6 w-6" aria-hidden="true" />}
              title="Crie seu primeiro Vertex Canvas"
              description="Organize visualmente fontes, notas, documentos e conceitos em um espaço infinito com conectores, agrupamentos e undo/redo."
              action={
                canWrite ? (
                  <Button variant="primary" onClick={() => void handleCreateCanvas()} disabled={busy}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    Criar canvas
                  </Button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <CanvasFlowSurface
            key={`${activeCanvas.id}:${surfaceResetKey}`}
            workspaceId={workspaceId}
            canvas={activeCanvas}
            canWrite={canWrite}
            resources={resourcesQuery.data}
            resourcesLoading={resourcesQuery.isLoading}
            onRequestResources={() => setResourcesRequested(true)}
            onSaved={(updated) => {
              setActiveCanvas(updated);
              void queryClient.invalidateQueries({ queryKey: ["workspace-canvases", workspaceId] });
            }}
            onReloadFromServer={() => void selectCanvas(activeCanvas.id)}
          />
        )}
      </div>

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent
          title="Excluir canvas"
          description={
            deleteTarget
              ? `Tem certeza que deseja excluir "${deleteTarget.title}"? Os recursos originais (fontes, notas, documentos) permanecem intactos.`
              : undefined
          }
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Cancelar
            </Button>
            <Button variant="danger" disabled={busy} onClick={() => void handleDeleteCanvas()}>
              {busy ? "Excluindo..." : "Confirmar exclusão"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
