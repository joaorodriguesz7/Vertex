"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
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
import { useShellStore } from "./shell-store";

interface CommandItem {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette({ workspaceId }: { workspaceId?: string }) {
  const router = useRouter();
  const open = useShellStore((s) => s.commandPaletteOpen);
  const setOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const theme = useShellStore((s) => s.theme);
  const toggleTheme = useShellStore((s) => s.toggleTheme);
  const [query, setQuery] = React.useState("");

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
        group: "Workspace atual",
        keywords: "inicio resumo home",
        icon: <Home className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}`),
      },
      {
        id: "sources",
        label: "Vertex Sources — Fontes",
        group: "Workspace atual",
        keywords: "pdf documentos biblioteca upload fontes",
        icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/sources`),
      },
      {
        id: "intelligence",
        label: "Vertex Intelligence — Pesquisa",
        group: "Workspace atual",
        keywords: "ia rag perguntas citacoes sintese",
        icon: <Sparkles className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/intelligence`),
      },
      {
        id: "graph",
        label: "Vertex Graph — Universo 3D",
        group: "Workspace atual",
        keywords: "grafo 3d conexoes relacoes espacial",
        icon: <Orbit className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/graph`),
      },
      {
        id: "notes",
        label: "Vertex Notes — Notas",
        group: "Workspace atual",
        keywords: "notas blocos escrita",
        icon: <StickyNote className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/notes`),
      },
      {
        id: "documents",
        label: "Vertex Documents — Documentos",
        group: "Workspace atual",
        keywords: "documentos producao exportar pdf",
        icon: <FileText className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/documents`),
      },
      {
        id: "canvas",
        label: "Vertex Canvas — Espaço infinito",
        group: "Workspace atual",
        keywords: "canvas quadro diagrama conectores",
        icon: <LayoutGrid className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/canvas`),
      },
      {
        id: "settings",
        label: "Configurações do workspace",
        group: "Workspace atual",
        keywords: "ajustes privacidade tema excluir",
        icon: <Settings className="h-4 w-4" aria-hidden="true" />,
        run: () => navigate(`/w/${workspaceId}/settings`),
      },
    ];

    return [...moduleItems, ...base];
  }, [workspaceId, navigate, theme, toggleTheme, setOpen]);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q),
    );
  }, [items, query]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        title="Paleta de comandos"
        description="Navegue entre os módulos do workspace ou execute ações rápidas pelo teclado."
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
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar módulo ou ação..."
              aria-label="Buscar comando"
              className="pl-9"
            />
          </div>

          <div className="max-h-72 overflow-y-auto rounded-[var(--radius-control)] border border-border-subtle">
            {filtered.length === 0 ? (
              <p className="p-4 text-sm text-fg-muted">Nenhum comando encontrado.</p>
            ) : (
              <ul role="listbox" aria-label="Comandos disponíveis" className="divide-y divide-border-subtle">
                {filtered.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={item.run}
                      className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm text-fg transition-colors hover:bg-surface-muted focus-visible:bg-surface-muted"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="text-fg-muted">{item.icon}</span>
                        <span>{item.label}</span>
                      </span>
                      <span className="font-mono text-[11px] text-fg-muted">{item.group}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
