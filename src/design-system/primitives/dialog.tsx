"use client";

import * as React from "react";
import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export function DialogContent({
  className,
  children,
  title,
  description,
  flush = false,
  ...props
}: RadixDialog.DialogContentProps & {
  title: string;
  description?: string;
  flush?: boolean;
}) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="vertex-dialog-overlay fixed inset-0 z-50 bg-[#0B1120]/55 backdrop-blur-[5px]" />
      <RadixDialog.Content
        className={cn(
          "vertex-dialog-content fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto",
          "rounded-[var(--radius-dialog)] border border-border-subtle bg-surface-elevated shadow-[var(--shadow-panel)] sm:w-[calc(100%-2rem)]",
          flush ? "p-0 overflow-hidden" : "p-5 sm:p-6",
          "focus:outline-none",
          className,
        )}
        {...props}
      >
        {/* Subtle specular accent hairline along modal top edge */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px opacity-75"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, var(--border-specular) 35%, color-mix(in srgb, var(--action) 40%, var(--border-specular)) 50%, var(--border-specular) 65%, transparent 100%)",
          }}
        />
        <div
          className={cn(
            "flex items-start justify-between gap-4",
            flush ? "px-5 pt-4 pb-3" : "mb-5",
          )}
        >
          <div className="space-y-1">
            <RadixDialog.Title className="text-[16px] font-semibold tracking-[-0.015em] text-fg">
              {title}
            </RadixDialog.Title>
            {description ? (
              <RadixDialog.Description className="text-sm leading-relaxed text-fg-secondary">
                {description}
              </RadixDialog.Description>
            ) : null}
          </div>
          <RadixDialog.Close
            aria-label="Fechar diálogo"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-transparent text-fg-muted transition-[background-color,color,border-color] duration-[var(--duration-quick)] hover:border-border-subtle hover:bg-surface-muted hover:text-fg"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </RadixDialog.Close>
        </div>
        {children}
      </RadixDialog.Content>
    </RadixDialog.Portal>
  );
}
