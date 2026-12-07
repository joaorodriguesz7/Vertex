"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import type { HeroStageFocus } from "./hero-r3f-canvas";

const HeroR3FCanvas = dynamic(
  () => import("./hero-r3f-canvas").then((m) => m.HeroR3FCanvas),
  { ssr: false },
);

const STAGE_FOCUSES: ReadonlyArray<{ id: HeroStageFocus; label: string; meta: string }> = [
  { id: "converge", label: "Convergência", meta: "Ápice espacial" },
  { id: "source", label: "Fonte", meta: "Âncoras primárias" },
  { id: "connection", label: "Conexão", meta: "Grafo semântico" },
  { id: "creation", label: "Criação", meta: "Notas & Documentos" },
];

/**
 * Palco espacial autoral da Landing do VERTEX (Creative Engineering Nível 3):
 * - Renderiza imediatamente no SSR a composição arquitetural estática (zero bloqueio LCP/FCP, CLS = 0).
 * - Após idle do navegador (e respeitando prefers-reduced-motion), monta sob demanda a escultura 3D em
 *   React Three Fiber + Three.js + GLSL e faz crossfade limpo (sem sobreposição fantasma do SVG).
 */
export function HeroSpatialStage() {
  const [shouldLoad3D, setShouldLoad3D] = React.useState(false);
  const [is3DReady, setIs3DReady] = React.useState(false);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const [fallbackForced, setFallbackForced] = React.useState(false);
  const [focus, setFocus] = React.useState<HeroStageFocus>("converge");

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

    let idleId: number | null = null;
    let timerId: number | null = null;
    const trigger = () => {
      // Adia o probe WebGL2 para após o idle inicial (evita bloquear hidratação/TBT com inicialização do contexto GPU).
      // Em rasterizador por software (sem GPU acelerada), preserva a composição SVG sem travar a thread principal.
      const probeCanvas = document.createElement("canvas");
      const hwGl = probeCanvas.getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      if (!hwGl) {
        return;
      }
      const loseExt = hwGl.getExtension("WEBGL_lose_context");
      loseExt?.loseContext();
      setShouldLoad3D(true);
    };
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    if (typeof win.requestIdleCallback === "function") {
      idleId = win.requestIdleCallback(trigger, { timeout: 1500 });
    } else {
      timerId = window.setTimeout(trigger, 1200);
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

  const activeFocusMeta = STAGE_FOCUSES.find((item) => item.id === focus) ?? STAGE_FOCUSES[0]!;

  return (
    <div
      data-testid="landing-spatial-stage"
      data-3d-active={is3DReady ? "true" : "false"}
      className="relative"
    >
      {/* Halo atmosférico Aurora Blend controlado atrás do palco 3D */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-[28px] opacity-35 blur-2xl dark:opacity-25"
        style={{ background: "var(--aurora-gradient)" }}
      />

      <div className="relative overflow-hidden rounded-[var(--radius-dialog)] border border-[#2B3D58] bg-[#0A1122] text-[#F5F5F7] shadow-[0_24px_64px_-16px_rgba(8,14,28,0.62),inset_0_1px_0_rgba(255,255,255,0.12)]">
        {/* Hairline Aurora specular na borda superior */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 z-20 h-px"
          style={{
            background:
              "linear-gradient(90deg, transparent 0%, rgba(243,228,236,0.45) 28%, rgba(199,195,247,0.75) 50%, rgba(142,183,255,0.55) 72%, transparent 100%)",
          }}
        />

        {/* Barra superior minimalista de telemetria */}
        <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#1E2E47] bg-[#0B1325]/90 px-4 py-2.5 font-mono text-[10.5px] text-[#A8B9D3]">
          <span className="flex items-center gap-2 tracking-[0.14em] uppercase">
            <span className="text-[#8EB7FF]">◆</span>
            SPATIAL INTELLIGENCE · {activeFocusMeta.meta}
          </span>
          <span className="inline-flex items-center gap-1.5 tracking-[0.06em]">
            <span
              aria-hidden="true"
              className={`inline-block h-1.5 w-1.5 rounded-full ${
                is3DReady ? "bg-[#80D6AA] shadow-[0_0_8px_#80D6AA]" : "bg-[#8EB7FF]"
              }`}
            />
            {statusLabel}
          </span>
        </div>

        {/* Viewport 3D principal com razão fixa (CLS = 0) */}
        <div className="relative aspect-[16/11] w-full overflow-hidden bg-[#0A1122] sm:aspect-[16/10]">
          {/* Composição arquitetural SVG imediata no SSR; desaparece 100% quando o R3F 3D assume */}
          <svg
            viewBox="0 0 640 400"
            className={`h-full w-full transition-opacity duration-500 ease-[var(--ease-smooth-out)] ${
              is3DReady ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
            role="img"
            aria-label="Composição arquitetural do ápice aberto VERTEX conectando fontes, conceitos, notas, documentos e canvas em profundidade espacial"
          >
            <defs>
              <radialGradient id="vertex-stage-glow" cx="50%" cy="42%" r="55%">
                <stop offset="0%" stopColor="#8EB7FF" stopOpacity="0.22" />
                <stop offset="52%" stopColor="#C7C3F7" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#0A1122" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="vertex-blade-grad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#1D2E49" />
                <stop offset="65%" stopColor="#526B8D" />
                <stop offset="100%" stopColor="#C7C3F7" />
              </linearGradient>
              <linearGradient id="vertex-filament" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#8EB7FF" stopOpacity="0.85" />
                <stop offset="55%" stopColor="#C7C3F7" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#F3E4EC" stopOpacity="0.92" />
              </linearGradient>
            </defs>
            <rect width="640" height="400" fill="#0A1122" />
            <rect width="640" height="400" fill="url(#vertex-stage-glow)" />

            <ellipse
              cx="320"
              cy="208"
              rx="208"
              ry="74"
              fill="none"
              stroke="#6F89AF"
              strokeOpacity="0.26"
              strokeWidth="1"
            />
            <ellipse
              cx="320"
              cy="208"
              rx="145"
              ry="52"
              fill="none"
              stroke="#C7C3F7"
              strokeOpacity="0.22"
              strokeWidth="1"
              transform="rotate(-14 320 208)"
            />

            {/* Filamentos convergentes */}
            <g stroke="url(#vertex-filament)" strokeWidth="1.25" fill="none" opacity="0.72">
              <path d="M134 156 Q224 128 320 120" />
              <path d="M206 276 Q262 212 320 120" strokeDasharray="4 4" />
              <path d="M506 148 Q418 118 320 120" />
              <path d="M446 272 Q382 210 320 120" />
            </g>

            {/* Ápice geométrico aberto (monólitos convergentes) */}
            <polygon
              points="210,300 288,118 308,124 236,300"
              fill="url(#vertex-blade-grad)"
              stroke="#8EB7FF"
              strokeOpacity="0.55"
              strokeWidth="1"
            />
            <polygon
              points="430,300 352,118 332,124 404,300"
              fill="url(#vertex-blade-grad)"
              stroke="#C7C3F7"
              strokeOpacity="0.55"
              strokeWidth="1"
            />

            {/* Núcleo cristalino suspenso no ápice */}
            <polygon
              points="320,96 338,118 320,140 302,118"
              fill="#DCE8FF"
              fillOpacity="0.32"
              stroke="#F3E4EC"
              strokeWidth="1.5"
            />

            {/* Artefatos orbitais */}
            <polygon
              points="134,142 148,156 134,170 120,156"
              fill="#8EB7FF"
              fillOpacity="0.35"
              stroke="#93C5FD"
              strokeWidth="1.4"
            />
            <circle cx="206" cy="276" r="10" fill="#C7C3F7" fillOpacity="0.32" stroke="#C7C3F7" strokeWidth="1.3" />
            <rect x="492" y="138" width="28" height="18" rx="9" fill="#80D6AA" fillOpacity="0.28" stroke="#80D6AA" strokeWidth="1.3" />
            <rect x="434" y="258" width="24" height="28" rx="3" fill="#F3E4EC" fillOpacity="0.25" stroke="#F3E4EC" strokeWidth="1.3" />
          </svg>

          {/* Motor 3D React Three Fiber + GLSL montado lazy pós-idle */}
          {shouldLoad3D && !reducedMotion && !fallbackForced ? (
            <div
              className={`absolute inset-0 transition-opacity duration-500 ease-[var(--ease-smooth-out)] ${
                is3DReady ? "opacity-100" : "opacity-0"
              }`}
            >
              <HeroR3FCanvas focus={focus} onReady={handleReady} onFallback={handleFallback} />
            </div>
          ) : null}

          {/* Vinheta sutil nas bordas para profundidade cinematográfica */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              boxShadow: "inset 0 0 64px rgba(5, 9, 20, 0.58)",
            }}
          />
        </div>

        {/* Controles interativos de perspectiva 3D da demonstração do Hero */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E2E47] bg-[#0B1325]/92 px-3.5 py-2.5">
          <div
            role="group"
            aria-label="Perspectivas interativas da cena 3D"
            className="flex flex-wrap items-center gap-1"
          >
            {STAGE_FOCUSES.map((item) => {
              const active = focus === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFocus(item.id)}
                  aria-pressed={active}
                  className={`rounded-[6px] px-2.5 py-1 font-mono text-[10.5px] transition-all duration-[var(--duration-quick)] ${
                    active
                      ? "border border-[#4B6B9B] bg-[#182944] text-[#F5F5F7] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                      : "border border-transparent text-[#A8B9D3] hover:bg-[#132038] hover:text-[#F5F5F7]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[10px] text-[#8EA6C7]">
            Arraste o cursor para paralaxe espacial
          </span>
        </div>
      </div>
    </div>
  );
}
