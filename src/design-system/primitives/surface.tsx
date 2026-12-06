import * as React from "react";
import { cn } from "@/lib/cn";

type SurfaceVariant = "default" | "elevated" | "interactive" | "recessed" | "midnight";

export interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: SurfaceVariant;
}

const surfaceVariantClasses: Record<SurfaceVariant, string> = {
  default: "vertex-card rounded-[var(--radius-panel)]",
  elevated:
    "rounded-[var(--radius-panel)] border border-border-subtle bg-surface-elevated shadow-[var(--shadow-panel)]",
  interactive: "vertex-card vertex-card-interactive rounded-[var(--radius-panel)]",
  recessed:
    "rounded-[var(--radius-panel)] border border-border-subtle bg-surface-recessed/70 shadow-[var(--shadow-recessed)]",
  midnight:
    "rounded-[var(--radius-panel)] border border-[#26364D] bg-[#0F172A] text-[#F5F5F7] shadow-[0_12px_36px_rgba(2,6,23,0.48)]",
};

export const Surface = React.forwardRef<HTMLDivElement, SurfaceProps>(
  ({ className, variant = "default", ...props }, ref) => {
    return <div ref={ref} className={cn(surfaceVariantClasses[variant], className)} {...props} />;
  },
);

Surface.displayName = "Surface";

export function Kbd({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <kbd
      className={cn(
        "inline-flex min-w-[20px] items-center justify-center rounded-[5px] border border-border-subtle bg-surface-muted/90 px-1.5 py-0.5 font-mono text-[10.5px] font-medium leading-none text-fg-secondary",
        "shadow-[0_1px_0_var(--border-subtle),inset_0_1px_0_var(--border-specular)]",
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function SectionLabel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-fg-muted",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function PanelHeader({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-3.5",
        className,
      )}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="text-sm font-semibold tracking-[-0.01em] text-fg">{title}</div>
        {subtitle ? <div className="text-xs text-fg-secondary">{subtitle}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
