import { ModulePhaseNotice } from "@/modules/workspaces/ui/module-phase-notice";

export default async function IntelligenceModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return (
    <ModulePhaseNotice
      workspaceId={workspaceId}
      moduleName="Vertex Intelligence"
      phaseLabel="Fase 2 — Knowledge Core"
      summary="Pesquisa fundamentada em evidências com streaming, citações verificáveis e proteção contra respostas fabricadas será entregue na Fase 2."
      deliverables={[
        "Busca híbrida FTS em português + pgvector (com fallback 100% funcional via FTS quando IA estiver ausente ou sem consentimento).",
        "Consentimento explícito e revogável antes de qualquer envio ao provedor externo gratuito.",
        "Streaming cancelável com validação server-side de trechos permitidos e recusa explícita na ausência de evidências.",
      ]}
    />
  );
}
