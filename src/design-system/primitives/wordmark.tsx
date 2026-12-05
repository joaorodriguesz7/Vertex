import { cn } from "@/lib/cn";
import { VERTEX_BRAND } from "@/design-system/tokens";

interface WordmarkProps {
  className?: string;
  compact?: boolean;
  showSlogan?: boolean;
}

/**
 * Wordmark tipográfico provisório.
 * Conforme docs/DESIGN_SYSTEM.md e docs/PROGRESS.md, o vetor oficial da Logo 02
 * (ápice angular aberto) ainda aguarda validação final do proprietário.
 */
export function VertexWordmark({ className, compact = false, showSlogan = false }: WordmarkProps) {
  return (
    <span className={cn("inline-flex items-baseline gap-2 select-none", className)}>
      <span
        className={cn(
          "font-semibold tracking-[0.14em] text-fg uppercase",
          compact ? "text-sm" : "text-[15px]",
        )}
        aria-label={VERTEX_BRAND.name}
      >
        {VERTEX_BRAND.name}
      </span>
      {showSlogan ? (
        <span className="text-xs font-normal tracking-normal text-fg-muted">
          {VERTEX_BRAND.slogan}
        </span>
      ) : null}
    </span>
  );
}
