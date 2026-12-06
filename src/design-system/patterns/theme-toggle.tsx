"use client";

import { AnimatePresence, motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { useShellStore } from "./shell-store";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useShellStore((s) => s.theme);
  const toggleTheme = useShellStore((s) => s.toggleTheme);

  const label = theme === "light" ? "Alternar para tema escuro" : "Alternar para tema claro";

  const button = (
    <Button
      variant={compact ? "ghost" : "secondary"}
      size={compact ? "icon" : "sm"}
      onClick={toggleTheme}
      aria-label={label}
      className={compact ? "h-8.5 w-8.5 min-h-[34px] min-w-[34px] text-fg-secondary hover:text-fg" : ""}
    >
      <span className="relative inline-flex h-4 w-4 items-center justify-center">
        <AnimatePresence mode="wait" initial={false}>
          {theme === "light" ? (
            <motion.span
              key="moon"
              initial={{ opacity: 0, rotate: -35, scale: 0.78 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 35, scale: 0.78 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center justify-center"
            >
              <Moon className="h-4 w-4" aria-hidden="true" />
            </motion.span>
          ) : (
            <motion.span
              key="sun"
              initial={{ opacity: 0, rotate: 35, scale: 0.78 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: -35, scale: 0.78 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center justify-center"
            >
              <Sun className="h-4 w-4" aria-hidden="true" />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {!compact ? <span>{theme === "light" ? "Tema escuro" : "Tema claro"}</span> : null}
    </Button>
  );

  if (!compact) return button;
  return (
    <Tooltip content={label} side="bottom">
      {button}
    </Tooltip>
  );
}
