"use client";

import * as React from "react";
import * as RadixDropdown from "@radix-ui/react-dropdown-menu";
import { cn } from "@/lib/cn";

export const DropdownMenu = RadixDropdown.Root;
export const DropdownMenuTrigger = RadixDropdown.Trigger;
export const DropdownMenuGroup = RadixDropdown.Group;

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: RadixDropdown.DropdownMenuContentProps) {
  return (
    <RadixDropdown.Portal>
      <RadixDropdown.Content
        sideOffset={sideOffset}
        className={cn(
          "vertex-popover-content z-50 min-w-[180px] overflow-hidden rounded-[var(--radius-panel)] border border-border-subtle bg-surface-elevated p-1.5 text-fg shadow-[var(--shadow-panel)]",
          "focus:outline-none",
          className,
        )}
        {...props}
      />
    </RadixDropdown.Portal>
  );
}

export function DropdownMenuItem({
  className,
  destructive = false,
  ...props
}: RadixDropdown.DropdownMenuItemProps & { destructive?: boolean }) {
  return (
    <RadixDropdown.Item
      className={cn(
        "relative flex cursor-pointer select-none items-center gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-xs font-medium outline-none transition-colors duration-[var(--duration-quick)]",
        destructive
          ? "text-danger focus:bg-danger/10"
          : "text-fg-secondary focus:bg-surface-muted focus:text-fg",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-45",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: RadixDropdown.DropdownMenuSeparatorProps) {
  return (
    <RadixDropdown.Separator
      className={cn("my-1 h-px bg-border-subtle", className)}
      {...props}
    />
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: RadixDropdown.DropdownMenuLabelProps) {
  return (
    <RadixDropdown.Label
      className={cn(
        "px-2.5 py-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-fg-muted",
        className,
      )}
      {...props}
    />
  );
}
