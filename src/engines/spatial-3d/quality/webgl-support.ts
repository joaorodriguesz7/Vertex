export interface WebGL2CapabilityResult {
  supported: boolean;
  renderer: string | null;
  reason?: string;
}

export function detectWebGL2Support(): WebGL2CapabilityResult {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { supported: true, renderer: null };
  }

  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", {
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });

    if (!gl) {
      return {
        supported: false,
        renderer: null,
        reason:
          "WebGL2 não está disponível neste navegador ou dispositivo. A lista acessível abaixo mantém acesso completo às fontes e relações.",
      };
    }

    let renderer: string | null = null;
    try {
      const debugExt = gl.getExtension("WEBGL_debug_renderer_info");
      if (debugExt) {
        renderer = String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL));
      } else {
        renderer = String(gl.getParameter(gl.RENDERER));
      }
    } catch {
      renderer = null;
    }

    // Libera imediatamente o contexto de sondagem para não desperdiçar slots WebGL
    const loseExt = gl.getExtension("WEBGL_lose_context");
    if (loseExt) {
      loseExt.loseContext();
    }

    return { supported: true, renderer };
  } catch {
    return {
      supported: false,
      renderer: null,
      reason: "Não foi possível inicializar o contexto gráfico WebGL2.",
    };
  }
}
