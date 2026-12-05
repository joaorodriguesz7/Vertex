"use client";

import * as React from "react";
import { NODE_KIND_LABELS, type GraphNodeDTO } from "@/modules/graph/domain/types";
import type { SemanticZoomTier } from "../types";

export interface OverlayLabelItem {
  id: string;
  text: string;
  subtitle?: string;
  kind: "cluster" | GraphNodeDTO["kind"];
  isSelected: boolean;
  isPath: boolean;
  priority: number;
}

interface SpatialLabelsOverlayProps {
  items: OverlayLabelItem[];
  zoomTier: SemanticZoomTier;
  elementsRef: React.MutableRefObject<Map<string, HTMLButtonElement | HTMLDivElement>>;
  onSelectLabel: (item: OverlayLabelItem) => void;
}

/**
 * Camada DOM de rótulos espaciais fora do pós-processamento WebGL.
 * Posicionada por transformações imperativas em useFrame (zero setState por frame).
 */
export function SpatialLabelsOverlay({
  items,
  zoomTier,
  elementsRef,
  onSelectLabel,
}: SpatialLabelsOverlayProps) {
  return (
    <div
      aria-hidden="false"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
      data-zoom-tier={zoomTier}
    >
      {items.map((item) => {
        const isCluster = item.kind === "cluster";
        return (
          <button
            key={item.id}
            type="button"
            ref={(el) => {
              if (el) {
                elementsRef.current.set(item.id, el);
              } else {
                elementsRef.current.delete(item.id);
              }
            }}
            onClick={() => onSelectLabel(item)}
            style={{ opacity: 0, willChange: "transform, opacity" }}
            className={
              isCluster
                ? "absolute top-0 left-0 rounded-[var(--radius-control)] border border-[#6F89AF]/55 bg-[#0F172A]/85 px-2.5 py-1 text-left text-[11px] font-medium tracking-wide text-[#F1F5F9] shadow-sm backdrop-blur-xs transition-colors hover:border-[#8EB7FF] hover:text-white focus-visible:opacity-100"
                : item.isSelected || item.isPath
                  ? "absolute top-0 left-0 max-w-[220px] rounded-[var(--radius-control)] border border-[#8EB7FF]/85 bg-[#14233A]/92 px-2.5 py-1 text-left text-xs font-medium text-[#F5F5F7] shadow-md backdrop-blur-xs focus-visible:opacity-100"
                  : "absolute top-0 left-0 max-w-[180px] rounded-[var(--radius-control)] border border-[#3D4E68]/75 bg-[#0F172A]/80 px-2 py-0.5 text-left text-[11px] text-[#C8D0DB] backdrop-blur-xs transition-colors hover:border-[#8EB7FF]/75 hover:text-white focus-visible:opacity-100"
            }
          >
            <span className="block truncate">{item.text}</span>
            {item.subtitle ? (
              <span className="block truncate font-mono text-[9.5px] text-[#A8B9D3]">
                {item.subtitle}
              </span>
            ) : item.kind !== "cluster" && item.isSelected ? (
              <span className="block font-mono text-[9.5px] text-[#8EB7FF]">
                {NODE_KIND_LABELS[item.kind]}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
