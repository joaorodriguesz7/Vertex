"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileText,
  FolderKanban,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  MoreHorizontal,
  Orbit,
  Search,
  Settings,
  Sparkles,
  StickyNote,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { signOut } from "@/lib/auth-client";
import { VertexWordmark } from "@/design-system/primitives/wordmark";
import { Button } from "@/design-system/primitives/button";
import { ThemeToggle } from "./theme-toggle";
import { CommandPalette } from "./command-palette";
import { OfflineBanner } from "./offline-banner";
import { useShellStore } from "./shell-store";
import { clearAllGraphReturnPoses } from "@/engines/spatial-3d/camera/pose-storage";
import { clearAllLocalDrafts } from "@/lib/local-drafts";

export interface ShellNavWorkspace {
  id: string;
  name: string;
  role: string;
}

interface AppShellProps {
  workspace: ShellNavWorkspace;
  userName: string;
  children: React.ReactNode;
}

interface NavItem {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  mobilePrimary?: boolean;
}

export function AppShell({ workspace, userName, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const sidebarCollapsed = useShellStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const mobileDrawerOpen = useShellStore((s) => s.mobileDrawerOpen);
  const setMobileDrawerOpen = useShellStore((s) => s.setMobileDrawerOpen);
  const setCommandPaletteOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const [signingOut, setSigningOut] = React.useState(false);

  const base = `/w/${workspace.id}`;
  const navItems: NavItem[] = [
    { key: "overview", label: "Visão geral", href: base, icon: Home, mobilePrimary: true },
    { key: "sources", label: "Fontes", href: `${base}/sources`, icon: BookOpen, mobilePrimary: true },
    { key: "intelligence", label: "Intelligence", href: `${base}/intelligence`, icon: Sparkles },
    { key: "graph", label: "Graph", href: `${base}/graph`, icon: Orbit, mobilePrimary: true },
    { key: "notes", label: "Notas", href: `${base}/notes`, icon: StickyNote, mobilePrimary: true },
    { key: "documents", label: "Documentos", href: `${base}/documents`, icon: FileText },
    { key: "canvas", label: "Canvas", href: `${base}/canvas`, icon: LayoutGrid },
  ];

  const isActive = (href: string) => {
    if (href === base) {
      return pathname === base;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const currentSectionLabel =
    navItems.find((item) => isActive(item.href))?.label ??
    (pathname.startsWith(`${base}/settings`) ? "Configurações" : "Workspace");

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

  const isFullBleedWorkspace =
    pathname === `${base}/graph` ||
    pathname.startsWith(`${base}/graph/`) ||
    pathname === `${base}/canvas` ||
    pathname.startsWith(`${base}/canvas/`);

  return (
    <div className="flex min-h-dvh w-full bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>

      <CommandPalette workspaceId={workspace.id} />

      {/* Desktop sidebar */}
      <aside
        aria-label="Navegação principal do workspace"
        className={cn(
          "hidden shrink-0 flex-col border-r border-border-subtle bg-surface transition-[width] duration-200 lg:flex",
          sidebarCollapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-border-subtle px-3">
          {!sidebarCollapsed ? (
            <Link
              href="/workspaces"
              className="flex items-center gap-2 rounded-[var(--radius-control)] px-1.5 py-1 hover:bg-surface-muted"
            >
              <VertexWordmark compact />
            </Link>
          ) : (
            <Link
              href="/workspaces"
              aria-label="VERTEX — Workspaces"
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] font-semibold text-fg hover:bg-surface-muted"
            >
              V
            </Link>
          )}
          {!sidebarCollapsed ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label="Recolher barra lateral"
              className="h-8 w-8 min-h-8 min-w-8"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>

        {/* Seletor de workspace */}
        <div className="border-b border-border-subtle p-2">
          <Link
            href="/workspaces"
            title="Trocar workspace"
            className={cn(
              "flex items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-sm font-medium text-fg transition-colors hover:bg-surface-muted",
              sidebarCollapsed && "justify-center px-0",
            )}
          >
            <FolderKanban className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            {!sidebarCollapsed ? (
              <span className="truncate">{workspace.name}</span>
            ) : null}
          </Link>
        </div>

        {/* Módulos */}
        <nav className="flex-1 space-y-1 p-2" aria-label="Módulos VERTEX">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.key}
                href={item.href}
                title={sidebarCollapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-sm transition-colors",
                  active
                    ? "bg-surface-muted font-medium text-fg"
                    : "text-fg-secondary hover:bg-surface-muted/70 hover:text-fg",
                  sidebarCollapsed && "justify-center px-0",
                )}
              >
                <Icon
                  className={cn("h-4 w-4 shrink-0", active ? "text-action" : "text-fg-muted")}
                  aria-hidden="true"
                />
                {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
              </Link>
            );
          })}
        </nav>

        {/* Rodapé sidebar */}
        <div className="space-y-1 border-t border-border-subtle p-2">
          <Link
            href={`${base}/settings`}
            title={sidebarCollapsed ? "Configurações" : undefined}
            aria-current={pathname.startsWith(`${base}/settings`) ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-sm transition-colors",
              pathname.startsWith(`${base}/settings`)
                ? "bg-surface-muted font-medium text-fg"
                : "text-fg-secondary hover:bg-surface-muted/70 hover:text-fg",
              sidebarCollapsed && "justify-center px-0",
            )}
          >
            <Settings className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            {!sidebarCollapsed ? <span>Configurações</span> : null}
          </Link>

          {sidebarCollapsed ? (
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebar}
              aria-label="Expandir barra lateral"
              className="mx-auto flex h-9 w-9 min-h-9 min-w-9"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          ) : (
            <div className="flex items-center justify-between gap-2 px-2.5 pt-1">
              <span className="truncate font-mono text-[11px] text-fg-muted">{userName}</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                disabled={signingOut}
                aria-label="Sair da conta"
                className="h-7 px-2 text-xs"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sair
              </Button>
            </div>
          )}
        </div>
      </aside>

      {/* Drawer Tablet/Mobile (Mais + Navegação completa) */}
      {mobileDrawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu do workspace"
        >
          <div
            className="fixed inset-0 bg-[#111318]/45"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border-subtle bg-surface shadow-[var(--shadow-panel)]">
            <div className="flex h-14 items-center justify-between border-b border-border-subtle px-4">
              <VertexWordmark compact />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Fechar menu"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="border-b border-border-subtle p-3">
              <Link
                href="/workspaces"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex min-h-[44px] items-center gap-2 rounded-[var(--radius-control)] px-2.5 text-sm font-medium text-fg hover:bg-surface-muted"
              >
                <FolderKanban className="h-4 w-4 text-fg-muted" aria-hidden="true" />
                <span className="truncate">{workspace.name}</span>
              </Link>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Todos os módulos">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-[44px] items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm",
                      active
                        ? "bg-surface-muted font-medium text-fg"
                        : "text-fg-secondary hover:bg-surface-muted/70 hover:text-fg",
                    )}
                  >
                    <Icon
                      className={cn("h-4 w-4", active ? "text-action" : "text-fg-muted")}
                      aria-hidden="true"
                    />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              <Link
                href={`${base}/settings`}
                onClick={() => setMobileDrawerOpen(false)}
                className="flex min-h-[44px] items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm text-fg-secondary hover:bg-surface-muted/70 hover:text-fg"
              >
                <Settings className="h-4 w-4 text-fg-muted" aria-hidden="true" />
                <span>Configurações</span>
              </Link>
            </nav>

            <div className="flex items-center justify-between border-t border-border-subtle p-3">
              <span className="truncate font-mono text-[11px] text-fg-muted">{userName}</span>
              <Button variant="ghost" size="sm" onClick={handleSignOut} disabled={signingOut}>
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sair
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Coluna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border-subtle bg-surface/95 px-4 backdrop-blur-sm">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Abrir navegação"
              className="lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </Button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
              <Link
                href="/workspaces"
                className="hidden truncate text-fg-muted hover:text-fg sm:inline"
              >
                Workspaces
              </Link>
              <span className="hidden text-fg-muted sm:inline" aria-hidden="true">
                /
              </span>
              <Link href={base} className="truncate font-medium text-fg hover:underline">
                {workspace.name}
              </Link>
              <span className="text-fg-muted" aria-hidden="true">
                /
              </span>
              <span className="truncate text-fg-secondary">{currentSectionLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Abrir busca e comandos (Cmd+K)"
              className="gap-2 text-fg-secondary"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Comandos</span>
              <kbd className="hidden rounded border border-border-subtle bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-fg-muted sm:inline">
                ⌘K
              </kbd>
            </Button>
            <ThemeToggle compact />
          </div>
        </header>

        <OfflineBanner />

        <main
          id="main-content"
          tabIndex={-1}
          className={
            isFullBleedWorkspace
              ? "relative flex-1 overflow-hidden p-0 pb-16 focus:outline-none sm:pb-0"
              : "flex-1 px-4 py-6 pb-24 focus:outline-none sm:px-6 md:pb-8 lg:px-8"
          }
        >
          {children}
        </main>
      </div>

      {/* Bottom navigation mobile (<640px) — acesso aos 6 módulos (Início, Fontes, Graph, Notas, Mais) */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border-subtle bg-surface/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm sm:hidden"
      >
        {navItems
          .filter((item) => item.mobilePrimary)
          .map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px]",
                  active ? "font-medium text-action" : "text-fg-secondary",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.key === "overview" ? "Início" : item.label}</span>
              </Link>
            );
          })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Mais módulos (Intelligence, Documentos, Canvas)"
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] text-fg-secondary"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}
