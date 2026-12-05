import { ModulePhaseNotice } from "@/modules/workspaces/ui/module-phase-notice";

export default async function CanvasModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return (
    <ModulePhaseNotice
      workspaceId={workspaceId}
      moduleName="Vertex Canvas"
      phaseLabel="Fase 4 — Content Studio"
      summary="O espaço infinito para organização visual de fontes, notas e documentos reais entra na Fase 4."
      deliverables={[
        "Canvas infinito em @xyflow/react OSS (MIT) com pan/zoom fluido e gestos de toque.",
        "Cards vinculados a recursos reais do workspace, conectores tipados e agrupamento.",
        "Persistência em lote no PostgreSQL e histórico completo de desfazer/refazer (undo/redo).",
      ]}
    />
  );
}
