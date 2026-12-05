import { ModulePhaseNotice } from "@/modules/workspaces/ui/module-phase-notice";

export default async function SourcesModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return (
    <ModulePhaseNotice
      workspaceId={workspaceId}
      moduleName="Vertex Sources"
      phaseLabel="Fase 2 — Knowledge Core"
      summary="A ingestão privada de fontes, extração rastreável e o leitor ancorado entram na Fase 2, sobre o isolamento de workspace já estabelecido na Fundação."
      deliverables={[
        "Upload privado de PDF textual, TXT, Markdown e texto colado via token seguro e quarentena com validação de magic bytes.",
        "Jobs persistentes, idempotentes e retomáveis em PostgreSQL (sem dependência de daemon).",
        "Leitor PDF/texto com localização por página/trecho, detecção explícita de needs_ocr e exclusão com limpeza completa.",
      ]}
    />
  );
}
