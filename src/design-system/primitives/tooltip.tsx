"use client";

import * as React from "react";
import * as RadixTooltip from "@radix-ui/react-tooltip";
import { cn } from "@/lib/cn";

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return (
    <RadixTooltip.Provider delayDuration={180} skipDelayDuration={80}>
      {children}
    </RadixTooltip.Provider>
  );
}

export function Tooltip({
  content,
  shortcut,
  side = "top",
  children,
}: {
  content: string;
  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  children: React.ReactNode;
}) {
  return (
    <RadixTooltip.Root>
      <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
      <RadixTooltip.Portal>
        <RadixTooltip.Content
          side={side}
          sideOffset={6}
          className={cn(
            "vertex-popover-content z-50 inline-flex items-center gap-2 rounded-[var(--radius-control)] border border-[#2C3A4F] bg-[#141D2B] px-2.5 py-1.5 text-[11.5px] font-medium text-[#F5F5F7] shadow-[0_8px_24px_rgba(0,0,0,0.34)]",
          )}
        >
          <span>{content}</span>
          {shortcut ? (
            <kbd className="rounded border border-[#3D4E68] bg-[#1D2A3F] px-1 py-0.5 font-mono text-[10px] leading-none text-[#A8B9D3]">
              {shortcut}
            </kbd>
          ) : null}
        </RadixTooltip.Content>
      </RadixTooltip.Portal>
    </RadixTooltip.Root>
  );
}
