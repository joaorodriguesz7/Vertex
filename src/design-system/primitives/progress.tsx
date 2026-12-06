import * as React from "react";
import { cn } from "@/lib/cn";

interface ProgressBarProps {
  value?: number;
  indeterminate?: boolean;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

export function ProgressBar({
  value = 0,
  indeterminate = false,
  label,
  size = "sm",
  className,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label ?? "Progresso"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(clamped)}
      className={cn(
        "relative w-full overflow-hidden rounded-full bg-surface-recessed shadow-[var(--shadow-recessed)]",
        size === "sm" ? "h-1.5" : "h-2",
        className,
      )}
    >
      {indeterminate ? (
        <div
          className="vertex-progress-indeterminate h-full w-1/3 rounded-full"
          style={{
            background: "linear-gradient(90deg, transparent, var(--action), #C7C3F7, transparent)",
          }}
        />
      ) : (
        <div
          className="h-full rounded-full transition-[width] duration-[var(--duration-medium)] ease-[var(--ease-smooth-out)]"
          style={{
            width: `${clamped}%`,
            background: "linear-gradient(90deg, var(--action) 0%, #8EB7FF 100%)",
          }}
        />
      )}
    </div>
  );
}
