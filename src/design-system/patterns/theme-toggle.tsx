"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { useShellStore } from "./shell-store";

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const theme = useShellStore((s) => s.theme);
  const toggleTheme = useShellStore((s) => s.toggleTheme);

  const label = theme === "light" ? "Alternar para tema escuro" : "Alternar para tema claro";

  return (
    <Button
      variant="ghost"
      size={compact ? "icon" : "sm"}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
    >
      {theme === "light" ? (
        <Moon className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4" aria-hidden="true" />
      )}
      {!compact ? <span>{theme === "light" ? "Escuro" : "Claro"}</span> : null}
    </Button>
  );
}
