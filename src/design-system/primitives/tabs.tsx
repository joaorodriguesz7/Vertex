"use client";

import * as React from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string | number;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  layoutId?: string;
  size?: "sm" | "md";
  tone?: "surface" | "midnight";
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  layoutId = "vertex-segmented-pill",
  size = "sm",
  tone = "surface",
  className,
}: SegmentedControlProps<T>) {
  const isMidnight = tone === "midnight";

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "relative inline-flex items-center gap-0.5 rounded-[var(--radius-control)] border p-0.5",
        isMidnight
          ? "border-[#2D3E57] bg-[#0B1222]/90 shadow-[inset_0_1px_2px_rgba(0,0,0,0.4)]"
          : "border-border-subtle bg-surface-recessed/90 shadow-[var(--shadow-recessed)]",
        className,
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative z-10 inline-flex items-center justify-center gap-1.5 rounded-[5px] font-medium transition-colors duration-[var(--duration-quick)]",
              size === "sm" ? "h-7.5 px-2.5 text-xs" : "h-9 px-3.5 text-xs",
              isMidnight
                ? active
                  ? "text-[#F5F5F7]"
                  : "text-[#A8B9D3] hover:text-[#F5F5F7]"
                : active
                  ? "text-fg"
                  : "text-fg-secondary hover:text-fg",
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 520, damping: 38, mass: 0.7 }}
                className={cn(
                  "absolute inset-0 -z-10 rounded-[5px]",
                  isMidnight
                    ? "border border-[#3D5270] bg-[#1A2B45] shadow-[0_1px_4px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.1)]"
                    : "border border-border-subtle bg-surface-elevated shadow-[var(--shadow-control)]",
                )}
              />
            ) : null}
            {opt.icon ? <span className="shrink-0">{opt.icon}</span> : null}
            <span>{opt.label}</span>
            {opt.badge !== undefined ? (
              <span
                className={cn(
                  "rounded px-1 font-mono text-[10px] tabular-nums",
                  isMidnight
                    ? "bg-[#0F172A]/80 text-[#A8B9D3]"
                    : "bg-surface-muted text-fg-muted",
                )}
              >
                {opt.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
