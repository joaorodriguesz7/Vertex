"use client";

import * as React from "react";
import dynamic from "next/dynamic";

const HeroCanvas3D = dynamic(
  () => import("./hero-canvas-3d").then((m) => m.HeroCanvas3D),
  { ssr: false },
);

/**
 * Palco espacial autoral da Landing do VERTEX:
 * - Renderiza imediatamente no SSR/first-paint a composição SVG Editorial Precision (zero bloqueio LCP/FCP).
 * - Após idle no navegador (e somente quando prefers-reduced-motion não está ativo), carrega sob demanda
 *   a escultura 3D WebGL2 em crossfade suave.
 */
export function HeroSpatialStage() {
  const [shouldLoad3D, setShouldLoad3D] = React.useState(false);
  const [is3DReady, setIs3DReady] = React.useState(false);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const [fallbackForced, setFallbackForced] = React.useState(false);

  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => {
      const reduced = mq.matches;
      setReducedMotion(reduced);
      if (reduced) {
        setShouldLoad3D(false);
        setIs3DReady(false);
      }
    };
    syncPreference();
    mq.addEventListener("change", syncPreference);

    if (mq.matches) {
      return () => mq.removeEventListener("change", syncPreference);
    }

    // Atrasa carga do chunk WebGL2 para após o primeiro paint/idle (protege LCP e FCP)
    let idleId: number | null = null;
    let timerId: number | null = null;

    const trigger = () => setShouldLoad3D(true);
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(trigger, { timeout: 450 });
    } else {
      timerId = window.setTimeout(trigger, 220);
    }

    return () => {
      mq.removeEventListener("change", syncPreference);
      if (idleId !== null && typeof win.cancelIdleCallback === "function") {
        win.cancelIdleCallback(idleId);
      }
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  const handleReady = React.useCallback(() => setIs3DReady(true), []);
  const handleFallback = React.useCallback(() => {
    setFallbackForced(true);
    setShouldLoad3D(false);
    setIs3DReady(false);
  }, []);

  const statusLabel = reducedMotion
    ? "ESTÁTICO · MOVIMENTO REDUZIDO"
    : is3DReady
      ? "WEBGL2 · TEMPO REAL"
      : "SPATIAL PREVIEW";

  return (
    <div
      data-testid="landing-spatial-stage"
      data-3d-active={is3DReady ? "true" : "false"}
      className="relative overflow-hidden rounded-[var(--radius-panel)] border border-[#26364D] bg-graph-bg p-5 text-[#F5F5F7] shadow-[var(--shadow-panel)] sm:p-6"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-[#A8B9D3]">
        <span>SPATIAL INTELLIGENCE</span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              is3DReady ? "bg-[#80D6AA]" : "bg-[#8EB7FF]"
            }`}
          />
          {statusLabel}
        </span>
      </div>

      {/* Viewport fixo (aspect 420/260) garantindo CLS = 0 */}
      <div className="relative aspect-[420/260] w-full overflow-hidden rounded-[var(--radius-control)] border border-[#1E2E45] bg-[#0B1222]">
        {/* Fallback SVG editorial imediato no SSR (LCP/FCP instantâneo e fallback honesto) */}
        <svg
          viewBox="0 0 420 260"
          className={`h-full w-full transition-opacity duration-300 ${
            is3DReady ? "opacity-15" : "opacity-100"
          }`}
          role="img"
          aria-label="Composição espacial minimalista representando conexões entre fontes, conceitos, notas, documentos e canvas no espaço VERTEX"
        >
          <defs>
            <linearGradient id="vertex-aurora-line" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F3E4EC" stopOpacity="0.88" />
              <stop offset="50%" stopColor="#C7C3F7" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#8EB7FF" stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <g stroke="#26364D" strokeWidth="1" opacity="0.55">
            <line x1="20" y1="65" x2="400" y2="65" />
            <line x1="20" y1="130" x2="400" y2="130" />
            <line x1="20" y1="195" x2="400" y2="195" />
            <line x1="105" y1="20" x2="105" y2="240" />
            <line x1="210" y1="20" x2="210" y2="240" />
            <line x1="315" y1="20" x2="315" y2="240" />
          </g>
          <g stroke="url(#vertex-aurora-line)" strokeWidth="1.5" fill="none">
            <line x1="92" y1="84" x2="210" y2="128" />
            <line x1="210" y1="128" x2="328" y2="76" />
            <line x1="210" y1="128" x2="292" y2="196" />
            <line x1="118" y1="188" x2="210" y2="128" strokeDasharray="4 4" opacity="0.7" />
          </g>
          <polygon
            points="210,104 232,128 210,152 188,128"
            fill="#8EB7FF"
            fillOpacity="0.22"
            stroke="#8EB7FF"
            strokeWidth="1.75"
          />
          <circle cx="92" cy="84" r="10" fill="#C7C3F7" fillOpacity="0.2" stroke="#C7C3F7" strokeWidth="1.5" />
          <rect x="314" y="66" width="28" height="20" rx="4" fill="#F3E4EC" fillOpacity="0.16" stroke="#F3E4EC" strokeWidth="1.5" />
          <rect x="278" y="184" width="28" height="24" rx="2" fill="#8EA6C7" fillOpacity="0.2" stroke="#A8B9D3" strokeWidth="1.5" />
          <circle cx="118" cy="188" r="8" fill="#526B8D" fillOpacity="0.35" stroke="#A8B9D3" strokeWidth="1.25" />
          <g fill="#C8D0DB" fontSize="10" fontFamily="monospace">
            <text x="238" y="132">FONTE</text>
            <text x="58" y="64">CONCEITO</text>
            <text x="308" y="56">NOTA</text>
            <text x="262" y="224">DOCUMENTO</text>
          </g>
        </svg>

        {/* Arte 3D WebGL2 carregada lazy pós-idle com crossfade suave */}
        {shouldLoad3D && !reducedMotion && !fallbackForced ? (
          <div
            className={`absolute inset-0 transition-opacity duration-350 ease-[var(--ease-smooth-out)] ${
              is3DReady ? "opacity-100" : "opacity-0"
            }`}
          >
            <HeroCanvas3D onReady={handleReady} onFallback={handleFallback} />
          </div>
        ) : null}

        {/* Legenda discreta no canto inferior */}
        <div className="pointer-events-none absolute right-2.5 bottom-2 flex items-center gap-2 rounded bg-[#0F172A]/80 px-2 py-0.5 font-mono text-[10px] text-[#C8D0DB]">
          <span>FONTES</span>
          <span aria-hidden="true">·</span>
          <span>NOTAS</span>
          <span aria-hidden="true">·</span>
          <span>DOCS</span>
          <span aria-hidden="true">·</span>
          <span>CANVAS</span>
        </div>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-[#C8D0DB]">
        Arquitetura orientada a evidências: toda conexão no universo 3D deriva de fontes, trechos
        citados, notas, documentos e quadros reais do seu workspace.
      </p>
    </div>
  );
}
