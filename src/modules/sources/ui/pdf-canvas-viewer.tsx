"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/design-system/primitives/button";
import { ErrorBanner, Skeleton } from "@/design-system/primitives/states";

interface PdfCanvasViewerProps {
  contentUrl: string;
  page: number;
  onPageChange: (page: number) => void;
}

/**
 * Leitor PDF client-side via pdfjs-dist v6 carregado sob demanda (sem execução de scripts do PDF).
 */
export function PdfCanvasViewer({ contentUrl, page, onPageChange }: PdfCanvasViewerProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [numPages, setNumPages] = React.useState<number | null>(null);
  const [scale, setScale] = React.useState(1.15);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const safeRequestedPage = Math.max(1, page);

  React.useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy(): Promise<void>; promise: Promise<unknown> } | null = null;

    async function renderPdfPage() {
      setLoading(true);
      setError(null);

      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL(
          "pdfjs-dist/build/pdf.worker.min.mjs",
          import.meta.url,
        ).toString();

        const task = pdfjs.getDocument({
          url: contentUrl,
          withCredentials: true,
          useSystemFonts: true,
          enableXfa: false,
        });
        loadingTask = task;

        const pdf = await task.promise;
        if (cancelled) {
          await task.destroy();
          return;
        }

        setNumPages(pdf.numPages);
        const boundedPage = Math.max(1, Math.min(safeRequestedPage, pdf.numPages));
        const pdfPage = await pdf.getPage(boundedPage);
        const viewport = pdfPage.getViewport({ scale });

        const canvas = canvasRef.current;
        if (canvas && !cancelled) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.floor(viewport.width * dpr);
            canvas.height = Math.floor(viewport.height * dpr);
            canvas.style.width = `${Math.floor(viewport.width)}px`;
            canvas.style.height = `${Math.floor(viewport.height)}px`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            await pdfPage.render({ canvasContext: ctx, viewport, canvas }).promise;
          }
        }
        await pdf.cleanup();
      } catch {
        if (!cancelled) {
          setError(
            "Não foi possível renderizar a visualização visual deste PDF. Utilize a aba de trechos extraídos.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void renderPdfPage();
    return () => {
      cancelled = true;
      if (loadingTask) {
        void loadingTask.destroy().catch(() => {});
      }
    };
  }, [contentUrl, safeRequestedPage, scale]);

  const goToPage = (next: number) => {
    const bounded = Math.max(1, Math.min(next, numPages ?? next));
    onPageChange(bounded);
  };

  if (error) {
    return <ErrorBanner title="Visualização PDF indisponível" message={error} />;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-border-subtle bg-surface-muted px-3 py-2">
        <div className="flex items-center gap-1.5">
          <Button
            variant="secondary"
            size="sm"
            disabled={safeRequestedPage <= 1}
            onClick={() => goToPage(safeRequestedPage - 1)}
            aria-label="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="px-2 font-mono text-xs text-fg">
            Página {safeRequestedPage} {numPages ? `de ${numPages}` : ""}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={numPages !== null && safeRequestedPage >= numPages}
            onClick={() => goToPage(safeRequestedPage + 1)}
            aria-label="Próxima página"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Reduzir zoom"
            onClick={() => setScale((s) => Math.max(0.75, Number((s - 0.15).toFixed(2))))}
            className="h-8 w-8 min-h-8 min-w-8"
          >
            <ZoomOut className="h-4 w-4" aria-hidden="true" />
          </Button>
          <span className="font-mono text-xs text-fg-secondary">{Math.round(scale * 100)}%</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Aumentar zoom"
            onClick={() => setScale((s) => Math.min(1.75, Number((s + 0.15).toFixed(2))))}
            className="h-8 w-8 min-h-8 min-w-8"
          >
            <ZoomIn className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex min-h-[420px] items-start justify-center overflow-x-auto rounded-[var(--radius-panel)] border border-border-subtle bg-surface-muted/50 p-4">
        {loading ? <Skeleton className="h-[520px] w-[400px]" /> : null}
        <canvas
          ref={canvasRef}
          className={loading ? "hidden" : "max-w-full rounded border border-border-subtle bg-white"}
        />
      </div>
    </div>
  );
}
