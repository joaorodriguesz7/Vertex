"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  BookOpen,
  FileText,
  FolderKanban,
  Home,
  LayoutGrid,
  Moon,
  Orbit,
  Search,
  Settings,
  Sparkles,
  StickyNote,
  Sun,
} from "lucide-react";
import { Dialog, DialogContent } from "@/design-system/primitives/dialog";
import { Input } from "@/design-system/primitives/input";
import type { LinkableWorkspaceResourcesDTO } from "@/modules/content-studio/application/content-sync";
import { useShellStore } from "./shell-store";

interface CommandItem {
  id: string;
  label: string;
  subtitle?: string;
  group: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

async function fetchPaletteResources(workspaceId: string): Promise<LinkableWorkspaceResourcesDTO> {
  const res = await fetch(`/api/workspaces/${workspaceId}/resources`, { cache: "no-store" });
  if (!res.ok) {
    throw new Error("Não foi possível carregar recursos do workspace.");
  }
  const json = (await res.json()) as { data?: LinkableWorkspaceResourcesDTO };
  return (
    json.data ?? {
      sources: [],
      notes: [],
      documents: [],
      concepts: [],
      canvases: [],
    }
  );
}

export function CommandPalette({ workspaceId }: { workspaceId?: string }) {
  const router = useRouter();
  const open = useShellStore((s) => s.commandPaletteOpen);
  const setOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const theme = useShellStore((s) => s.theme);
  const toggleTheme = useShellStore((s) => s.toggleTheme);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const listRef = React.useRef<HTMLUListElement | null>(null);

  const resourcesQuery = useQuery({
    queryKey: ["command-palette-resources", workspaceId],
    queryFn: () => fetchPaletteResources(workspaceId!),
    enabled: open && Boolean(workspaceId),
    staleTime: 30_000,
  });

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, setOpen]);

  const navigate = React.useCallback(
    (href: string) => {
      setOpen(false);
      setQuery("");
      setActiveIndex(0);
      router.push(href);
    },
    [router, setOpen],
  );

  const items = React.useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: "workspaces",
        label: "Ir para Workspaces",
        group: "Navegação",
        keywords: "ambientes projetos lista",
        icon: <FolderKanban className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate("/workspaces"),
      },
      {
        id: "theme",
        label: theme === "light" ? "Mudar para tema escuro" : "Mudar para tema claro",
        group: "Preferências",
        keywords: "tema dark light aparencia",
        icon:
          theme === "light" ? (
            <Moon className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Sun className="h-4 w-4" aria-hidden="true" />
          ),
        run: () => {
          toggleTheme();
          setOpen(false);
        },
      },
    ];

    if (!workspaceId) {
      return base;
    }

    const moduleItems: CommandItem[] = [
      {
        id: "overview",
        label: "Visão geral do workspace",
        group: "Módulos",
        keywords: "inicio resumo home",
        icon: <Home className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}`),
      },
      {
        id: "sources",
        label: "Vertex Sources — Fontes",
        group: "Módulos",
        keywords: "pdf documentos biblioteca upload fontes",
        icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/sources`),
      },
      {
        id: "intelligence",
        label: "Vertex Intelligence — Pesquisa",
        group: "Módulos",
        keywords: "ia rag perguntas citacoes sintese fts",
        icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/intelligence`),
      },
      {
        id: "graph",
        label: "Vertex Graph — Universo 3D",
        group: "Módulos",
        keywords: "grafo 3d conexoes relacoes espacial webgl",
        icon: <Orbit className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/graph`),
      },
      {
        id: "notes",
        label: "Vertex Notes — Notas",
        group: "Módulos",
        keywords: "notas blocos escrita",
        icon: <StickyNote className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/notes`),
      },
      {
        id: "documents",
        label: "Vertex Documents — Documentos",
        group: "Módulos",
        keywords: "documentos producao exportar pdf",
        icon: <FileText className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/documents`),
      },
      {
        id: "canvas",
        label: "Vertex Canvas — Espaço infinito",
        group: "Módulos",
        keywords: "canvas quadro diagrama conectores",
        icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/canvas`),
      },
      {
        id: "settings",
        label: "Configurações do workspace",
        group: "Módulos",
        keywords: "ajustes privacidade tema excluir",
        icon: <Settings className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/settings`),
      },
    ];

    const resourceItems: CommandItem[] = [];
    const res = resourcesQuery.data;
    if (res) {
      for (const s of res.sources.slice(0, 20)) {
        resourceItems.push({
          id: `src-${s.id}`,
          label: s.title,
          subtitle: s.type.toUpperCase(),
          group: "Fontes",
          keywords: `fonte source ${s.type} ${s.title}`,
          icon: <BookOpen className="h-4 w-4 text-action" aria-hidden="true" />,
          run: () => navigate(`/w/${workspaceId}/sources/${s.id}`),
        });
      }
      for (const n of res.notes.slice(0, 20)) {
        resourceItems.push({
          id: `note-${n.id}`,
          label: n.title,
          group: "Notas",
          keywords: `nota note ${n.title}`,
          icon: <StickyNote className="h-4 w-4 text-action" aria-hidden="true" />,
          run: () => navigate(`/w/${workspaceId}/notes?noteId=${n.id}`),
        });
      }
      for (const d of res.documents.slice(0, 20)) {
        resourceItems.push({
          id: `doc-${d.id}`,
          label: d.title,
          group: "Documentos",
          keywords: `documento doc pdf ${d.title}`,
          icon: <FileText className="h-4 w-4 text-action" aria-hidden="true" />,
          run: () => navigate(`/w/${workspaceId}/documents?documentId=${d.id}`),
        });
      }
      for (const cv of res.canvases.slice(0, 15)) {
        resourceItems.push({
          id: `canvas-${cv.id}`,
          label: cv.title,
          group: "Canvas",
          keywords: `canvas quadro mapa ${cv.title}`,
          icon: <LayoutGrid className="h-4 w-4 text-action" aria-hidden="true" />,
          run: () => navigate(`/w/${workspaceId}/canvas?canvasId=${cv.id}`),
        });
      }
      for (const c of res.concepts.slice(0, 15)) {
        resourceItems.push({
          id: `concept-${c.id}`,
          label: c.label,
          group: "Conceitos",
          keywords: `conceito graph ${c.label}`,
          icon: <Orbit className="h-4 w-4 text-action" aria-hidden="true" />,
          run: () => navigate(`/w/${workspaceId}/graph`),
        });
      }
    }

    return [...moduleItems, ...resourceItems, ...base];
  }, [workspaceId, resourcesQuery.data, navigate, theme, toggleTheme, setOpen]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 18);
    return items
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q) ||
          item.group.toLowerCase().includes(q),
      )
      .slice(0, 30);
  }, [items, query]);

  const safeActiveIndex =
    filtered.length === 0 ? -1 : Math.min(Math.max(0, activeIndex), filtered.length - 1);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = (safeActiveIndex + 1) % filtered.length;
      setActiveIndex(next);
      const optionEl = listRef.current?.children[next] as HTMLElement | undefined;
      optionEl?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = (safeActiveIndex - 1 + filtered.length) % filtered.length;
      setActiveIndex(next);
      const optionEl = listRef.current?.children[next] as HTMLElement | undefined;
      optionEl?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      const target = filtered[safeActiveIndex];
      if (target) target.run();
    }
  };

  const activeOptionId =
    safeActiveIndex >= 0 && filtered[safeActiveIndex]
      ? `cmd-opt-${filtered[safeActiveIndex]!.id}`
      : undefined;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setQuery("");
          setActiveIndex(0);
        }
      }}
    >
      <DialogContent
        title="Paleta de comandos e busca global"
        description="Use as setas ↑↓ e Enter para abrir módulos ou recursos reais do workspace."
        className="max-w-xl p-4"
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
              aria-hidden="true"
            />
            <Input
              autoFocus
              role="combobox"
              aria-expanded="true"
              aria-controls="vertex-command-listbox"
              aria-activedescendant={activeOptionId}
              aria-autocomplete="list"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Buscar módulo, fonte, nota, documento ou canvas..."
              aria-label="Buscar comando ou recurso do workspace"
              className="pl-9"
            />
          </div>

          <div className="max-h-72 overflow-y-auto rounded-[var(--radius-control)] border border-border-subtle">
            {filtered.length === 0 ? (
              <p className="p-4 text-sm text-fg-muted">
                Nenhum comando ou recurso encontrado para &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <ul
                ref={listRef}
                id="vertex-command-listbox"
                role="listbox"
                aria-label="Comandos e recursos disponíveis"
                className="divide-y divide-border-subtle"
              >
                {filtered.map((item, idx) => {
                  const isActive = idx === safeActiveIndex;
                  return (
                    <li
                      key={item.id}
                      id={`cmd-opt-${item.id}`}
                      role="option"
                      aria-selected={isActive}
                    >
                      <button
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.run}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors ${
                          isActive
                            ? "bg-surface-muted font-medium text-fg"
                            : "text-fg hover:bg-surface-muted/70"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="shrink-0 text-fg-muted">{item.icon}</span>
                          <span className="truncate">{item.label}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[11px] text-fg-muted">
                          {item.group}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10.5px] text-fg-muted">
            <span>↑↓ navegar · Enter abrir · Esc fechar</span>
            {resourcesQuery.isFetching ? <span>Atualizando recursos…</span> : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
