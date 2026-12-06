import * as React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "vertex-skeleton rounded-[var(--radius-control)]",
        className,
      )}
    />
  );
}

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "vertex-card relative overflow-hidden rounded-[var(--radius-panel)] p-8 sm:p-10",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="vertex-dot-grid pointer-events-none absolute inset-0 opacity-45 [mask-image:radial-gradient(ellipse_at_top_left,black_0%,transparent_72%)]"
      />
      <div className="relative flex flex-col items-start justify-center gap-4">
        {icon ? (
          <div className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-border-subtle bg-surface-muted/80 text-action shadow-[var(--shadow-control)]">
            {icon}
          </div>
        ) : null}
        <div className="space-y-1.5">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-fg">{title}</h2>
          <p className="max-w-prose text-sm leading-relaxed text-fg-secondary">{description}</p>
        </div>
        {action ? <div className="pt-1">{action}</div> : null}
      </div>
    </div>
  );
}

interface ErrorBannerProps {
  title: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export function ErrorBanner({ title, message, onRetry, className }: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        "relative flex flex-col gap-3 overflow-hidden rounded-[var(--radius-panel)] border border-danger/35 bg-surface p-4 pl-5 shadow-[var(--shadow-subtle)] sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1 bg-danger/85"
      />
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-danger/10 text-danger">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        </div>
        <div className="space-y-0.5">
          <p className="text-sm font-medium text-fg">{title}</p>
          <p className="text-xs leading-relaxed text-fg-secondary">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="shrink-0">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Tentar novamente
        </Button>
      ) : null}
    </div>
  );
}

export function Badge({
  children,
  tone = "neutral",
  dot = false,
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "action";
  dot?: boolean;
  className?: string;
}) {
  const toneClasses: Record<typeof tone, string> = {
    neutral: "border-border-subtle bg-surface-muted/85 text-fg-secondary",
    success: "border-success/28 bg-success/[0.07] text-success",
    warning: "border-warning/28 bg-warning/[0.07] text-warning",
    danger: "border-danger/28 bg-danger/[0.07] text-danger",
    action: "border-action/28 bg-action/[0.07] text-action",
  };

  const dotColors: Record<typeof tone, string> = {
    neutral: "bg-fg-muted",
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
    action: "bg-action",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 font-mono text-[11px] font-medium leading-tight tabular-nums",
        toneClasses[tone],
        className,
      )}
    >
      {dot ? (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotColors[tone])}
        />
      ) : null}
      {children}
    </span>
  );
}
