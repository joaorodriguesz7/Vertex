"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  FolderKanban,
  LogOut,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { signOut } from "@/lib/auth-client";
import { clearAllGraphReturnPoses } from "@/engines/spatial-3d/camera/pose-storage";
import { clearAllLocalDrafts } from "@/lib/local-drafts";
import type { WorkspaceDTO } from "@/modules/workspaces/domain/types";
import { Button } from "@/design-system/primitives/button";
import { Input, Textarea } from "@/design-system/primitives/input";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Badge, EmptyState, ErrorBanner, Skeleton } from "@/design-system/primitives/states";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { ThemeToggle } from "@/design-system/patterns/theme-toggle";

interface WorkspacesViewProps {
  userId: string;
  userName: string;
  initialWorkspaces: WorkspaceDTO[];
}

async function fetchWorkspaces(query: string): Promise<WorkspaceDTO[]> {
  const url = query.trim()
    ? `/api/workspaces?q=${encodeURIComponent(query.trim())}`
    : "/api/workspaces";
  const res = await fetch(url, { cache: "no-store" });
  const json = (await res.json()) as { data?: WorkspaceDTO[]; error?: { message: string } };
  if (!res.ok) {
    throw new Error(json.error?.message ?? "Não foi possível carregar os workspaces.");
  }
  return json.data ?? [];
}

export function WorkspacesView({ userId, userName, initialWorkspaces }: WorkspacesViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<WorkspaceDTO | null>(null);
  const [deleting, setDeleting] = React.useState<WorkspaceDTO | null>(null);

  const [formName, setFormName] = React.useState("");
  const [formDescription, setFormDescription] = React.useState("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [signingOut, setSigningOut] = React.useState(false);

  const workspacesQuery = useQuery({
    queryKey: ["workspaces", userId, search],
    queryFn: () => fetchWorkspaces(search),
    initialData: search.trim() === "" ? initialWorkspaces : undefined,
  });

  const createMutation = useMutation({
    mutationFn: async (payload: { name: string; description: string }) => {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { data?: WorkspaceDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível criar o workspace.");
      }
      return json.data;
    },
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setCreateOpen(false);
      setFormName("");
      setFormDescription("");
      setFormError(null);
      router.push(`/w/${created.id}`);
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (payload: { id: string; name: string; description: string }) => {
      const res = await fetch(`/api/workspaces/${payload.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: payload.name,
          description: payload.description.trim() ? payload.description.trim() : null,
        }),
      });
      const json = (await res.json()) as { data?: WorkspaceDTO; error?: { message: string } };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message ?? "Não foi possível atualizar o workspace.");
      }
      return json.data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setEditing(null);
      setFormError(null);
    },
    onError: (err: Error) => {
      setFormError(err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (workspaceId: string) => {
      const res = await fetch(`/api/workspaces/${workspaceId}`, { method: "DELETE" });
      const json = (await res.json()) as { deleted?: boolean; error?: { message: string } };
      if (!res.ok) {
        throw new Error(json.error?.message ?? "Não foi possível excluir o workspace.");
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["workspaces"] });
      setDeleting(null);
    },
  });

  const openCreateDialog = () => {
    setFormName("");
    setFormDescription("");
    setFormError(null);
    setCreateOpen(true);
  };

  const openEditDialog = (ws: WorkspaceDTO) => {
    setFormName(ws.name);
    setFormDescription(ws.description ?? "");
    setFormError(null);
    setEditing(ws);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      clearAllGraphReturnPoses();
      clearAllLocalDrafts();
      queryClient.clear();
      await signOut();
      clearAllLocalDrafts();
      queryClient.clear();
      router.push("/entrar");
      router.refresh();
    } finally {
      clearAllLocalDrafts();
      queryClient.clear();
      setSigningOut(false);
    }
  };

  const workspaces = workspacesQuery.data ?? [];

  return (
    <div className="min-h-dvh bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>
      <header className="sticky top-0 z-30 border-b border-border-subtle bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Link href="/">
            <VertexWordmark />
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden font-mono text-xs text-fg-muted sm:inline">{userName}</span>
            <ThemeToggle compact />
            <Button variant="ghost" size="sm" onClick={handleSignOut} disabled={signingOut}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {signingOut ? "Saindo..." : "Sair"}
            </Button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl space-y-6 px-4 py-8 focus:outline-none sm:px-6"
      >
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-fg">Seus workspaces</h1>
            <p className="text-sm text-fg-secondary">
              Cada workspace isola suas fontes, evidências, grafo, notas, documentos e canvas.
            </p>
          </div>

          <Button variant="primary" size="md" onClick={openCreateDialog}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Novo workspace
          </Button>
        </div>

        <div className="relative max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar workspaces por nome ou descrição..."
            aria-label="Filtrar workspaces"
            className="pl-9"
          />
        </div>

        {workspacesQuery.isError ? (
          <ErrorBanner
            title="Falha ao carregar workspaces"
            message={workspacesQuery.error.message}
            onRetry={() => void workspacesQuery.refetch()}
          />
        ) : workspacesQuery.isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        ) : workspaces.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="h-6 w-6" aria-hidden="true" />}
            title={search.trim() ? "Nenhum workspace encontrado" : "Crie seu primeiro workspace"}
            description={
              search.trim()
                ? "Ajuste o termo de busca ou limpe o filtro para ver todos os seus ambientes."
                : "Organize uma linha de pesquisa, disciplina ou projeto intelectual em um ambiente privado."
            }
            action={
              search.trim() ? (
                <Button variant="secondary" onClick={() => setSearch("")}>
                  Limpar busca
                </Button>
              ) : (
                <Button variant="primary" onClick={openCreateDialog}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Criar workspace
                </Button>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {workspaces.map((ws) => (
              <article
                key={ws.id}
                className="flex flex-col justify-between gap-4 rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-5 transition-colors hover:border-border-control"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <Link
                      href={`/w/${ws.id}`}
                      className="text-base font-semibold text-fg hover:text-action hover:underline"
                    >
                      {ws.name}
                    </Link>
                    <Badge>{ws.role}</Badge>
                  </div>
                  <p className="line-clamp-2 text-sm text-fg-secondary">
                    {ws.description ?? "Sem descrição cadastrada."}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                  <span className="font-mono text-[11px] text-fg-muted">
                    Atualizado em {new Date(ws.updatedAt).toLocaleDateString("pt-BR")}
                  </span>
                  <div className="flex items-center gap-1">
                    {ws.role === "owner" || ws.role === "editor" ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditDialog(ws)}
                        aria-label={`Renomear ${ws.name}`}
                        className="h-8 w-8 min-h-8 min-w-8"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                    {ws.role === "owner" ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleting(ws)}
                        aria-label={`Excluir ${ws.name}`}
                        className="h-8 w-8 min-h-8 min-w-8 text-danger hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                    <Button variant="secondary" size="sm" asChild>
                      <Link href={`/w/${ws.id}`}>
                        Abrir
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Criar workspace */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent
          title="Novo workspace"
          description="Defina um nome claro para agrupar suas fontes, notas e documentos."
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate({ name: formName, description: formDescription });
            }}
          >
            {formError ? <p className="text-xs text-danger">{formError}</p> : null}
            <div className="space-y-1.5">
              <label htmlFor="ws-create-name" className="block text-sm font-medium text-fg">
                Nome
              </label>
              <Input
                id="ws-create-name"
                required
                minLength={2}
                maxLength={80}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Ex.: Dissertação — Sistemas Distribuídos"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ws-create-desc" className="block text-sm font-medium text-fg">
                Descrição (opcional)
              </label>
              <Textarea
                id="ws-create-desc"
                maxLength={280}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="Escopo resumido deste ambiente de pesquisa."
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setCreateOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={createMutation.isPending}>
                {createMutation.isPending ? "Criando..." : "Criar workspace"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Renomear / editar workspace */}
      <Dialog open={Boolean(editing)} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent
          title="Editar workspace"
          description="Atualize o nome ou a descrição deste workspace."
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!editing) return;
              updateMutation.mutate({
                id: editing.id,
                name: formName,
                description: formDescription,
              });
            }}
          >
            {formError ? <p className="text-xs text-danger">{formError}</p> : null}
            <div className="space-y-1.5">
              <label htmlFor="ws-edit-name" className="block text-sm font-medium text-fg">
                Nome
              </label>
              <Input
                id="ws-edit-name"
                required
                minLength={2}
                maxLength={80}
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="ws-edit-desc" className="block text-sm font-medium text-fg">
                Descrição
              </label>
              <Textarea
                id="ws-edit-desc"
                maxLength={280}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="primary" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Salvando..." : "Salvar alterações"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent
          title="Excluir workspace"
          description={
            deleting
              ? `Tem certeza que deseja excluir "${deleting.name}"? O workspace será marcado como removido e não ficará mais acessível.`
              : undefined
          }
        >
          {deleteMutation.isError ? (
            <p className="mb-3 text-xs text-danger">{deleteMutation.error.message}</p>
          ) : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting.id)}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Confirmar exclusão"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
