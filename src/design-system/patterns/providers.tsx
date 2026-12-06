"use client";

import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { TooltipProvider } from "@/design-system/primitives/tooltip";
import { ToastViewport } from "@/design-system/primitives/toast";
import { useShellStore, type ThemeMode } from "./shell-store";

export function VertexProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            gcTime: 5 * 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  const setTheme = useShellStore((s) => s.setTheme);

  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem("vertex-theme");
      if (stored === "light" || stored === "dark") {
        setTheme(stored);
        return;
      }
      const attr = document.documentElement.getAttribute("data-theme");
      if (attr === "light" || attr === "dark") {
        setTheme(attr as ThemeMode);
      }
    } catch {
      // mantém tema inicial light
    }
  }, [setTheme]);

  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <TooltipProvider>
          {children}
          <ToastViewport />
        </TooltipProvider>
      </MotionConfig>
    </QueryClientProvider>
  );
}
