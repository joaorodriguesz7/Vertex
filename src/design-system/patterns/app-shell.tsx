"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  FileText,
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
import { VertexApexMark, VertexWordmark } from "@/design-system/primitives/wordmark";
import { Button } from "@/design-system/primitives/button";
import { Kbd } from "@/design-system/primitives/surface";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { ThemeToggle } from "./theme-toggle";
import { CommandPalette } from "./command-palette";
import { OfflineBanner } from "./offline-banner";
import { useShellStore } from "./shell-store";
import { VERTEX_EASE, VERTEX_SPRING } from "./motion";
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

function getInitials(label: string): string {
  const parts = label.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "V";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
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

  const wsInitials = getInitials(workspace.name);
  const userInitials = getInitials(userName);

  return (
    <div className="flex min-h-dvh w-full bg-bg text-fg">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:bg-action focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-action-fg focus:shadow-[var(--shadow-panel)]"
      >
        Pular para o conteúdo principal
      </a>

      <CommandPalette workspaceId={workspace.id} />

      {/* Desktop Editorial Sidebar */}
      <aside
        aria-label="Navegação principal do workspace"
        className={cn(
          "hidden shrink-0 flex-col border-r border-border-subtle bg-surface/95 transition-[width] duration-[var(--duration-fast)] ease-[var(--ease-smooth-out)] lg:flex",
          sidebarCollapsed ? "w-[64px]" : "w-[248px]",
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-border-subtle px-3">
          {!sidebarCollapsed ? (
            <Link
              href="/workspaces"
              className="flex items-center gap-2 rounded-[var(--radius-control)] px-1.5 py-1 transition-colors hover:bg-surface-muted/80"
            >
              <VertexWordmark compact />
            </Link>
          ) : (
            <Tooltip content="VERTEX — Workspaces" side="right">
              <Link
                href="/workspaces"
                aria-label="VERTEX — Workspaces"
                className="mx-auto flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] text-fg transition-colors hover:bg-surface-muted"
              >
                <VertexApexMark className="h-[18px] w-[18px]" />
              </Link>
            </Tooltip>
          )}
          {!sidebarCollapsed ? (
            <Tooltip content="Recolher barra lateral" side="right">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleSidebar}
                aria-label="Recolher barra lateral"
                className="h-7.5 w-7.5 min-h-[30px] min-w-[30px] text-fg-muted hover:text-fg"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Tooltip>
          ) : null}
        </div>

        {/* Workspace Switcher Chip */}
        <div className="p-2.5">
          <Link
            href="/workspaces"
            title="Trocar workspace"
            className={cn(
              "group flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface-muted/55 px-2.5 py-2 text-sm font-medium text-fg shadow-[var(--shadow-subtle)] transition-[border-color,background-color,box-shadow] duration-[var(--duration-quick)] hover:border-border-control/50 hover:bg-surface-muted",
              sidebarCollapsed && "justify-center px-0",
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-border-subtle bg-surface font-mono text-[10.5px] font-semibold text-fg shadow-[var(--shadow-subtle)]"
              >
                {wsInitials}
              </span>
              {!sidebarCollapsed ? (
                <span className="truncate text-[13px] font-semibold tracking-[-0.01em]">
                  {workspace.name}
                </span>
              ) : null}
            </span>
            {!sidebarCollapsed ? (
              <ChevronsUpDown
                className="h-3.5 w-3.5 shrink-0 text-fg-muted transition-colors group-hover:text-fg"
                aria-hidden="true"
              />
            ) : null}
          </Link>
        </div>

        {/* Módulos com shared layout active indicator */}
        <nav className="flex-1 space-y-0.5 px-2.5 py-1" aria-label="Módulos VERTEX">
          {!sidebarCollapsed ? (
            <p className="px-2.5 pt-1 pb-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-fg-muted">
              Módulos
            </p>
          ) : null}
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            const linkEl = (
              <Link
                key={item.key}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-[13.5px] transition-colors duration-[var(--duration-quick)]",
                  active
                    ? "font-medium text-fg"
                    : "text-fg-secondary hover:bg-surface-muted/65 hover:text-fg",
                  sidebarCollapsed && "justify-center px-0",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="vertex-sidebar-active"
                    transition={VERTEX_SPRING}
                    className="absolute inset-0 rounded-[var(--radius-control)] border border-border-subtle bg-surface-elevated shadow-[var(--shadow-control)]"
                  />
                ) : null}
                {active && !sidebarCollapsed ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 bottom-2 left-0.5 z-10 w-[2.5px] rounded-full bg-action"
                  />
                ) : null}
                <Icon
                  className={cn(
                    "relative z-10 h-4 w-4 shrink-0 transition-colors",
                    active ? "text-action" : "text-fg-muted group-hover:text-fg-secondary",
                  )}
                  aria-hidden="true"
                />
                {!sidebarCollapsed ? (
                  <span className="relative z-10 truncate">{item.label}</span>
                ) : null}
              </Link>
            );

            if (sidebarCollapsed) {
              return (
                <Tooltip key={item.key} content={item.label} side="right">
                  {linkEl}
                </Tooltip>
              );
            }
            return linkEl;
          })}
        </nav>

        {/* Rodapé sidebar */}
        <div className="space-y-1.5 border-t border-border-subtle p-2.5">
          <Link
            href={`${base}/settings`}
            title={sidebarCollapsed ? "Configurações" : undefined}
            aria-current={pathname.startsWith(`${base}/settings`) ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-2.5 rounded-[var(--radius-control)] px-2.5 py-2 text-[13.5px] transition-colors",
              pathname.startsWith(`${base}/settings`)
                ? "border border-border-subtle bg-surface-elevated font-medium text-fg shadow-[var(--shadow-control)]"
                : "text-fg-secondary hover:bg-surface-muted/65 hover:text-fg",
              sidebarCollapsed && "justify-center px-0",
            )}
          >
            <Settings
              className={cn(
                "h-4 w-4 shrink-0",
                pathname.startsWith(`${base}/settings`) ? "text-action" : "text-fg-muted",
              )}
              aria-hidden="true"
            />
            {!sidebarCollapsed ? <span>Configurações</span> : null}
          </Link>

          {sidebarCollapsed ? (
            <Tooltip content="Expandir barra lateral" side="right">
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleSidebar}
                aria-label="Expandir barra lateral"
                className="mx-auto flex h-9 w-9 min-h-9 min-w-9 text-fg-muted hover:text-fg"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Tooltip>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-surface-muted/50 px-2.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border-subtle bg-surface font-mono text-[10px] font-semibold text-fg-secondary"
                >
                  {userInitials}
                </span>
                <span className="truncate text-xs font-medium text-fg-secondary">{userName}</span>
              </div>
              <Tooltip content="Sair da conta" side="top">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleSignOut}
                  disabled={signingOut}
                  aria-label="Sair da conta"
                  className="h-7 shrink-0 px-2 text-xs text-fg-muted hover:text-fg"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  Sair
                </Button>
              </Tooltip>
            </div>
          )}
        </div>
      </aside>

      {/* Drawer Tablet/Mobile animado */}
      <AnimatePresence>
        {mobileDrawerOpen ? (
          <div
            className="fixed inset-0 z-50 flex lg:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="Menu do workspace"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: VERTEX_EASE }}
              className="fixed inset-0 bg-[#0B1120]/50 backdrop-blur-[3px]"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.26, ease: VERTEX_EASE }}
              className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border-subtle bg-surface-elevated shadow-[var(--shadow-panel)]"
            >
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
                  className="flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface-muted/50 px-3 text-sm font-medium text-fg"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border border-border-subtle bg-surface font-mono text-[10.5px] font-semibold text-fg"
                    >
                      {wsInitials}
                    </span>
                    <span className="truncate">{workspace.name}</span>
                  </span>
                  <ChevronsUpDown className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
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
                        "flex min-h-[44px] items-center gap-3 rounded-[var(--radius-control)] px-3 text-sm transition-colors",
                        active
                          ? "border border-border-subtle bg-surface font-medium text-fg shadow-[var(--shadow-control)]"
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
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      {/* Coluna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border-subtle bg-surface/88 px-4 backdrop-blur-md">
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

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
              <Link
                href="/workspaces"
                className="hidden truncate text-fg-muted transition-colors hover:text-fg sm:inline"
              >
                Workspaces
              </Link>
              <span className="hidden text-border-control/70 sm:inline" aria-hidden="true">
                /
              </span>
              <Link
                href={base}
                className="truncate font-medium text-fg-secondary transition-colors hover:text-fg"
              >
                {workspace.name}
              </Link>
              <span className="text-border-control/70" aria-hidden="true">
                /
              </span>
              <span className="truncate font-semibold text-fg">{currentSectionLabel}</span>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label="Abrir busca e comandos (Cmd+K)"
              className="h-8.5 gap-2.5 pr-2 pl-2.5 text-xs text-fg-secondary hover:text-fg"
            >
              <Search className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
              <span className="hidden sm:inline">Buscar ou executar...</span>
              <Kbd className="hidden sm:inline-flex">⌘K</Kbd>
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
              : "flex-1 px-4 py-6 pb-24 focus:outline-none sm:px-6 md:pb-10 lg:px-8"
          }
        >
          {children}
        </main>
      </div>

      {/* Bottom navigation mobile (<640px) — acesso completo aos 6 módulos */}
      <nav
        aria-label="Navegação inferior"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border-subtle bg-surface/94 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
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
                  "relative flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] transition-colors active:scale-95",
                  active ? "font-semibold text-action" : "text-fg-secondary",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 h-[2px] w-8 rounded-b-full bg-action"
                  />
                ) : null}
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.key === "overview" ? "Início" : item.label}</span>
              </Link>
            );
          })}
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          aria-label="Mais módulos (Intelligence, Documentos, Canvas)"
          className="flex min-h-[44px] flex-col items-center justify-center gap-1 text-[11px] text-fg-secondary transition-colors active:scale-95"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}
