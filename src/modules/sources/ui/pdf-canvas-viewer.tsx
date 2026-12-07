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

interface PdfPageHandle {
  getViewport(opts: { scale: number }): { width: number; height: number };
  render(opts: {
    canvasContext: CanvasRenderingContext2D;
    viewport: { width: number; height: number };
    canvas: HTMLCanvasElement;
  }): { promise: Promise<void>; cancel?: () => void };
}

interface PdfDocHandle {
  numPages: number;
  getPage(pageNumber: number): Promise<PdfPageHandle>;
  cleanup(): Promise<void>;
  destroy(): Promise<void>;
}

/**
 * Leitor PDF client-side via pdfjs-dist v6 carregado sob demanda (sem execução de scripts do PDF).
 * Mantém o documento carregado em memória por `contentUrl` para troca instantânea de página e zoom.
 */
export function PdfCanvasViewer({ contentUrl, page, onPageChange }: PdfCanvasViewerProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const pdfDocRef = React.useRef<PdfDocHandle | null>(null);
  const [docReadyVersion, setDocReadyVersion] = React.useState(0);
  const [numPages, setNumPages] = React.useState<number | null>(null);
  const [scale, setScale] = React.useState(1.15);
  const [loadingDoc, setLoadingDoc] = React.useState(true);
  const [renderingPage, setRenderingPage] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [draftPageInput, setDraftPageInput] = React.useState<string | null>(null);

  const safeRequestedPage = Math.max(1, page);
  const displayedPageInput = draftPageInput ?? String(safeRequestedPage);

  // 1. Carrega o documento PDF uma única vez por contentUrl (evita re-download a cada página/zoom)
  React.useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy(): Promise<void>; promise: Promise<unknown> } | null = null;

    async function loadPdfDocument() {
      setLoadingDoc(true);
      setError(null);
      pdfDocRef.current = null;
      setNumPages(null);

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
          disableRange: true,
        });
        loadingTask = task;

        const pdf = (await task.promise) as unknown as PdfDocHandle;
        if (cancelled) {
          await task.destroy();
          return;
        }

        pdfDocRef.current = pdf;
        setNumPages(pdf.numPages);
        setDocReadyVersion((v) => v + 1);
      } catch {
        if (!cancelled) {
          setError(
            "Não foi possível renderizar a visualização visual deste PDF. Utilize a aba de trechos extraídos.",
          );
        }
      } finally {
        if (!cancelled) setLoadingDoc(false);
      }
    }

    void loadPdfDocument();
    return () => {
      cancelled = true;
      const doc = pdfDocRef.current;
      pdfDocRef.current = null;
      if (loadingTask) {
        void loadingTask.destroy().catch(() => {});
      } else if (doc) {
        void doc.destroy().catch(() => {});
      }
    };
  }, [contentUrl]);

  // 2. Renderiza somente a página ativa no zoom selecionado, cancelando renders sobrepostos
  React.useEffect(() => {
    const pdf = pdfDocRef.current;
    if (!pdf || docReadyVersion === 0) return;

    let cancelled = false;
    let activeRenderTask: { promise: Promise<void>; cancel?: () => void } | null = null;

    async function renderPage() {
      if (!pdf) return;
      setRenderingPage(true);

      try {
        const boundedPage = Math.max(1, Math.min(safeRequestedPage, pdf.numPages));
        const pdfPage = await pdf.getPage(boundedPage);
        if (cancelled) return;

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

            const renderTask = pdfPage.render({ canvasContext: ctx, viewport, canvas });
            activeRenderTask = renderTask;
            await renderTask.promise;
          }
        }
      } catch (err) {
        const name = err && typeof err === "object" && "name" in err ? String(err.name) : "";
        if (!cancelled && name !== "RenderingCancelledException") {
          setError(
            "Não foi possível renderizar esta página do PDF. Utilize a aba de trechos extraídos.",
          );
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    }

    void renderPage();
    return () => {
      cancelled = true;
      try {
        activeRenderTask?.cancel?.();
      } catch {
        // ignora cancelamento já encerrado
      }
    };
  }, [docReadyVersion, safeRequestedPage, scale]);

  const goToPage = (next: number) => {
    const bounded = Math.max(1, Math.min(next, numPages ?? next));
    setDraftPageInput(null);
    onPageChange(bounded);
  };

  const handlePageJumpSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = Number.parseInt(displayedPageInput, 10);
    setDraftPageInput(null);
    if (Number.isFinite(parsed) && parsed >= 1) {
      goToPage(parsed);
    }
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
          <form onSubmit={handlePageJumpSubmit} className="flex items-center gap-1.5 px-1">
            <label htmlFor="pdf-page-jump" className="font-mono text-xs text-fg-secondary">
              Página
            </label>
            <input
              id="pdf-page-jump"
              type="number"
              min={1}
              max={numPages ?? undefined}
              value={displayedPageInput}
              onChange={(e) => setDraftPageInput(e.target.value)}
              onBlur={handlePageJumpSubmit}
              aria-label="Ir para página do PDF"
              className="h-7 w-14 rounded-[var(--radius-control)] border border-border-subtle bg-surface px-1.5 text-center font-mono text-xs text-fg focus-visible:outline-2 focus-visible:outline-focus"
            />
            {numPages ? (
              <span className="font-mono text-xs text-fg-muted">de {numPages}</span>
            ) : null}
          </form>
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

      <div className="relative flex min-h-[420px] items-start justify-center overflow-x-auto rounded-[var(--radius-panel)] border border-border-subtle bg-surface-muted/50 p-4">
        {loadingDoc ? <Skeleton className="h-[520px] w-[400px]" /> : null}
        <canvas
          ref={canvasRef}
          className={
            loadingDoc
              ? "hidden"
              : `max-w-full rounded border border-border-subtle bg-white transition-opacity duration-150 ${renderingPage ? "opacity-70" : "opacity-100"}`
          }
        />
      </div>
    </div>
  );
}
