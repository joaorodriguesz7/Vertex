"use client";

import * as React from "react";
import { create } from "zustand";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "@/lib/cn";

export type ToastTone = "info" | "success" | "error";

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: ToastTone;
  durationMs: number;
}

interface ToastStore {
  items: ToastItem[];
  push: (item: Omit<ToastItem, "id" | "durationMs"> & { durationMs?: number }) => string;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastStore>((set) => ({
  items: [],
  push: (item) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const durationMs = item.durationMs ?? (item.tone === "error" ? 5000 : 3200);
    set((state) => ({
      items: [...state.items.slice(-3), { ...item, id, durationMs }],
    }));
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        set((state) => ({ items: state.items.filter((t) => t.id !== id) }));
      }, durationMs);
    }
    return id;
  },
  dismiss: (id) =>
    set((state) => ({ items: state.items.filter((t) => t.id !== id) })),
}));

export const toast = {
  info: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, tone: "info" }),
  success: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, tone: "success" }),
  error: (title: string, description?: string) =>
    useToastStore.getState().push({ title, description, tone: "error" }),
};

export function ToastViewport() {
  const items = useToastStore((s) => s.items);
  const dismiss = useToastStore((s) => s.dismiss);

  return (
    <section
      aria-live="polite"
      aria-label="Notificações"
      className="pointer-events-none fixed right-4 bottom-20 z-[60] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2 sm:bottom-5"
    >
      <AnimatePresence initial={false}>
        {items.map((item) => {
          const Icon =
            item.tone === "success"
              ? CheckCircle2
              : item.tone === "error"
                ? AlertCircle
                : Info;
          return (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              role={item.tone === "error" ? "alert" : "status"}
              className={cn(
                "pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-[var(--radius-panel)] border bg-surface-elevated p-3.5 shadow-[var(--shadow-panel)]",
                item.tone === "error"
                  ? "border-danger/40"
                  : item.tone === "success"
                    ? "border-success/35"
                    : "border-border-subtle",
              )}
            >
              <Icon
                className={cn(
                  "mt-0.5 h-4 w-4 shrink-0",
                  item.tone === "success"
                    ? "text-success"
                    : item.tone === "error"
                      ? "text-danger"
                      : "text-action",
                )}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-xs font-semibold text-fg">{item.title}</p>
                {item.description ? (
                  <p className="text-xs leading-relaxed text-fg-secondary">{item.description}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dispensar notificação"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </section>
  );
}
