"use client";

import * as React from "react";
import { WifiOff } from "lucide-react";

/**
 * Monitora o estado real de conectividade do navegador (online/offline).
 * Exibe aviso discreto e acessível quando sem conexão, sem bloquear leitura local ou rascunhos.
 */
export function OfflineBanner() {
  const [offline, setOffline] = React.useState(false);

  React.useEffect(() => {
    const sync = () => {
      setOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);
    };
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
      className="flex flex-wrap items-center justify-center gap-2 border-b border-warning/35 bg-warning/[0.08] px-4 py-2 text-xs text-fg"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
      <span>
        <strong>Sem conexão no momento.</strong> Alterações em Notas e Documentos continuam
        protegidas em rascunho local até a reconexão.
      </span>
    </div>
  );
}
