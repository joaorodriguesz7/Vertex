import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/design-system/primitives/states";
import { Button } from "@/design-system/primitives/button";
import { cn } from "@/lib/cn";

interface ModulePhaseNoticeProps {
  workspaceId: string;
  moduleName: string;
  phaseLabel: string;
  summary: string;
  deliverables: string[];
  midnight?: boolean;
}

export function ModulePhaseNotice({
  workspaceId,
  moduleName,
  phaseLabel,
  summary,
  deliverables,
  midnight = false,
}: ModulePhaseNoticeProps) {
  return (
    <div
      className={cn(
        "mx-auto max-w-3xl rounded-[var(--radius-panel)] border p-6 sm:p-8",
        midnight
          ? "border-[#26364D] bg-graph-bg text-[#F5F5F7]"
          : "border-border-subtle bg-surface text-fg",
      )}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="action">{phaseLabel}</Badge>
          <span
            className={cn(
              "font-mono text-[11px]",
              midnight ? "text-[#A8B9D3]" : "text-fg-muted",
            )}
          >
            DISPONIBILIDADE TRANSPARENTE · SEM SIMULAÇÃO
          </span>
        </div>

        <h1 className="text-2xl font-semibold tracking-tight">{moduleName}</h1>
        <p
          className={cn(
            "text-sm leading-relaxed",
            midnight ? "text-[#C8D0DB]" : "text-fg-secondary",
          )}
        >
          {summary}
        </p>

        <div
          className={cn(
            "space-y-2 rounded-[var(--radius-control)] border p-4",
            midnight ? "border-[#3D4E68] bg-[#14233A]/60" : "border-border-subtle bg-surface-muted/60",
          )}
        >
          <p className="font-mono text-[11px] uppercase tracking-wider opacity-80">
            Escopo real previsto para esta etapa
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
            {deliverables.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="pt-2">
          <Button variant="secondary" size="sm" asChild>
            <Link href={`/w/${workspaceId}`}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar à visão geral
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
