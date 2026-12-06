"use client";

import * as React from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/design-system/primitives/button";

/**
 * Monitora conectividade real do navegador (online/offline) e informa de forma honesta
 * sem bloquear a leitura ou edição local em andamento.
 */
export function OfflineBanner() {
  const [offline, setOffline] = React.useState(false);

  React.useEffect(() => {
    const sync = () => setOffline(typeof navigator !== "undefined" && !navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="vertex-offline-banner"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/40 bg-warning/10 px-4 py-2 text-xs text-fg"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
        <span>
          <strong>Sem conexão com a rede.</strong> Alterações em Notas e Documentos ficam salvas em
          rascunho local até a reconexão.
        </span>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => setOffline(typeof navigator !== "undefined" && !navigator.onLine)}
        className="h-7 px-2.5 text-xs"
      >
        <RefreshCw className="h-3 w-3" aria-hidden="true" />
        Verificar conexão
      </Button>
    </div>
  );
}
