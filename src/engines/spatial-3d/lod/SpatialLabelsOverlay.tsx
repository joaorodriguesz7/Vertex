"use client";

import * as React from "react";
import { NODE_KIND_LABELS, type GraphNodeDTO } from "@/modules/graph/domain/types";
import { NODE_KIND_COLORS } from "../materials/node-materials";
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
        const dotColor =
          item.kind === "cluster" ? "#8EB7FF" : NODE_KIND_COLORS[item.kind];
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
                ? "absolute top-0 left-0 rounded-full border border-[#4D6485]/60 bg-[#0B1325]/78 px-3 py-1 text-left text-[11px] font-medium tracking-[0.01em] text-[#EEF4FF] shadow-[0_6px_18px_rgba(2,6,23,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-colors hover:border-[#8EB7FF] hover:text-white focus-visible:opacity-100"
                : item.isSelected || item.isPath
                  ? "absolute top-0 left-0 max-w-[230px] rounded-[8px] border border-[#8EB7FF]/85 bg-[#12213B]/92 px-2.5 py-1 text-left text-xs font-medium text-[#F5F5F7] shadow-[0_8px_24px_rgba(2,6,23,0.6),inset_0_1px_0_rgba(255,255,255,0.14)] backdrop-blur-md focus-visible:opacity-100"
                  : "absolute top-0 left-0 max-w-[186px] rounded-[7px] border border-[#324562]/70 bg-[#0B1325]/76 px-2.5 py-0.5 text-left text-[11px] text-[#D7E1EE] shadow-[0_4px_14px_rgba(2,6,23,0.4)] backdrop-blur-sm transition-colors hover:border-[#8EB7FF]/75 hover:text-white focus-visible:opacity-100"
            }
          >
            <span className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: dotColor }}
              />
              <span className="truncate">{item.text}</span>
              {isCluster && item.subtitle ? (
                <span className="shrink-0 font-mono text-[9.5px] text-[#9BB0CE]">
                  · {item.subtitle}
                </span>
              ) : null}
            </span>
            {item.kind !== "cluster" && item.isSelected ? (
              <span className="mt-0.5 block pl-3 font-mono text-[9.5px] text-[#8EB7FF]">
                {NODE_KIND_LABELS[item.kind]}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
