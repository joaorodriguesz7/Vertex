import { cn } from "@/lib/cn";
import { VERTEX_BRAND } from "@/design-system/tokens";

interface WordmarkProps {
  className?: string;
  compact?: boolean;
  showSlogan?: boolean;
  inverted?: boolean;
}

/**
 * Lockup provisório Swiss-Tech (ápice geométrico aberto conceitual + wordmark VERTEX).
 * Status de pendência do vetor oficial da Logo 02 mantido exclusivamente na documentação
 * (docs/DESIGN_SYSTEM.md e docs/PROGRESS.md), nunca exposto na interface pública.
 */
export function VertexApexMark({
  className,
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn("h-5 w-5 shrink-0", className)}
    >
      <path
        d="M4.2 19.2L10.35 5.4"
        stroke={inverted ? "#F5F5F7" : "currentColor"}
        strokeWidth="2.1"
        strokeLinecap="square"
      />
      <path
        d="M19.8 19.2L13.65 5.4"
        stroke={inverted ? "#8EB7FF" : "var(--action)"}
        strokeWidth="2.1"
        strokeLinecap="square"
      />
      <path
        d="M9.1 15.2L12 10.6L14.9 15.2"
        stroke={inverted ? "#C7C3F7" : "currentColor"}
        strokeOpacity={inverted ? "0.85" : "0.35"}
        strokeWidth="1.35"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function VertexWordmark({
  className,
  compact = false,
  showSlogan = false,
  inverted = false,
}: WordmarkProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <VertexApexMark
        inverted={inverted}
        className={compact ? "h-[18px] w-[18px]" : "h-5 w-5"}
      />
      <span className="inline-flex items-baseline gap-2.5">
        <span
          className={cn(
            "font-semibold tracking-[0.18em] uppercase",
            inverted ? "text-[#F5F5F7]" : "text-fg",
            compact ? "text-[13px]" : "text-[14px]",
          )}
          aria-label={VERTEX_BRAND.name}
        >
          {VERTEX_BRAND.name}
        </span>
        {showSlogan ? (
          <span
            className={cn(
              "text-xs font-normal tracking-normal",
              inverted ? "text-[#A8B9D3]" : "text-fg-muted",
            )}
          >
            {VERTEX_BRAND.slogan}
          </span>
        ) : null}
      </span>
    </span>
  );
}
