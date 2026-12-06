"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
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
import { Kbd } from "@/design-system/primitives/surface";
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
          subtitle: s.type === "pasted_text" ? "Texto colado" : s.type.toUpperCase(),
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
      const optionEl = listRef.current?.querySelectorAll('[role="option"]')[next] as
        | HTMLElement
        | undefined;
      optionEl?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = (safeActiveIndex - 1 + filtered.length) % filtered.length;
      setActiveIndex(next);
      const optionEl = listRef.current?.querySelectorAll('[role="option"]')[next] as
        | HTMLElement
        | undefined;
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
        title="Paleta de comandos"
        description="Navegue por módulos ou abra fontes, notas, documentos e quadros do workspace."
        flush
        className="max-w-xl"
      >
        <div className="border-t border-border-subtle">
          <div className="relative flex items-center border-b border-border-subtle bg-surface-recessed/45 px-4">
            <Search className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <input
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
              className="h-12 w-full bg-transparent px-3 text-sm text-fg placeholder:text-fg-muted focus:outline-none"
            />
            {resourcesQuery.isFetching ? (
              <span className="shrink-0 font-mono text-[10.5px] text-fg-muted">Sincronizando…</span>
            ) : null}
          </div>

          <div className="max-h-80 overflow-y-auto p-2">
            {filtered.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-fg-muted">
                Nenhum comando ou recurso encontrado para &ldquo;{query}&rdquo;.
              </p>
            ) : (
              <ul
                ref={listRef}
                id="vertex-command-listbox"
                role="listbox"
                aria-label="Comandos e recursos disponíveis"
                className="space-y-0.5"
              >
                {filtered.map((item, idx) => {
                  const isActive = idx === safeActiveIndex;
                  const showGroupHeader = idx === 0 || filtered[idx - 1]?.group !== item.group;
                  return (
                    <React.Fragment key={item.id}>
                      {showGroupHeader ? (
                        <li
                          role="presentation"
                          className="px-2.5 pt-2.5 pb-1 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-fg-muted first:pt-1"
                        >
                          {item.group}
                        </li>
                      ) : null}
                      <li
                        id={`cmd-opt-${item.id}`}
                        role="option"
                        aria-selected={isActive}
                      >
                        <button
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={item.run}
                          className={`relative flex w-full items-center justify-between gap-3 rounded-[var(--radius-control)] px-3 py-2 text-left text-sm transition-colors duration-[var(--duration-quick)] ${
                            isActive
                              ? "bg-surface-muted font-medium text-fg shadow-[inset_0_1px_0_var(--border-specular)]"
                              : "text-fg-secondary hover:bg-surface-muted/60 hover:text-fg"
                          }`}
                        >
                          {isActive ? (
                            <span
                              aria-hidden="true"
                              className="absolute top-1.5 bottom-1.5 left-0.5 w-[2.5px] rounded-full bg-action"
                            />
                          ) : null}
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span className={isActive ? "shrink-0 text-action" : "shrink-0 text-fg-muted"}>
                              {item.icon}
                            </span>
                            <span className="truncate">{item.label}</span>
                            {item.subtitle ? (
                              <span className="shrink-0 rounded bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg-muted">
                                {item.subtitle}
                              </span>
                            ) : null}
                          </span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-[10.5px] text-fg-muted">{item.group}</span>
                            {isActive ? (
                              <ArrowRight className="h-3.5 w-3.5 text-action" aria-hidden="true" />
                            ) : null}
                          </span>
                        </button>
                      </li>
                    </React.Fragment>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-recessed/50 px-4 py-2.5 text-[11px] text-fg-muted">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                <span>navegar</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>↵</Kbd>
                <span>abrir</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <Kbd>Esc</Kbd>
                <span>fechar</span>
              </span>
            </div>
            <span className="font-mono text-[10.5px]">VERTEX · Busca global</span>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
