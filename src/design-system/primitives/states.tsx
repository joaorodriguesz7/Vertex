import * as React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-[var(--radius-control)] bg-surface-muted",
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
        "flex flex-col items-start justify-center gap-3 rounded-[var(--radius-panel)] border border-border-subtle bg-surface p-8",
        className,
      )}
    >
      {icon ? <div className="text-fg-muted">{icon}</div> : null}
      <div className="space-y-1">
        <h2 className="text-base font-medium text-fg">{title}</h2>
        <p className="max-w-prose text-sm leading-relaxed text-fg-secondary">{description}</p>
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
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
        "flex flex-col gap-3 rounded-[var(--radius-panel)] border border-danger/40 bg-surface p-4 sm:flex-row sm:items-center sm:justify-between",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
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
  className,
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "action";
  className?: string;
}) {
  const toneClasses: Record<typeof tone, string> = {
    neutral: "border-border-subtle bg-surface-muted text-fg-secondary",
    success: "border-success/30 bg-surface text-success",
    warning: "border-warning/30 bg-surface text-warning",
    danger: "border-danger/30 bg-surface text-danger",
    action: "border-action/30 bg-surface text-action",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[var(--radius-control)] border px-2 py-0.5 font-mono text-[11px] font-medium",
        toneClasses[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
