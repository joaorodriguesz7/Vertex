import { ModulePhaseNotice } from "@/modules/workspaces/ui/module-phase-notice";

export default async function NotesModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return (
    <ModulePhaseNotice
      workspaceId={workspaceId}
      moduleName="Vertex Notes"
      phaseLabel="Fase 4 — Content Studio"
      summary="O editor em blocos com links internos, citações vinculadas a fontes e controle otimista de concorrência será entregue na Fase 4."
      deliverables={[
        "Editor Tiptap v3 estritamente OSS (MIT) com slash menu, blocos de código, listas e links internos tipados.",
        "Autosave com expectedRevision e resolução explícita de conflitos HTTP 409 (nunca sobrescrita silenciosa).",
        "Histórico de versões por checkpoints e integração direta de vínculos no Vertex Graph.",
      ]}
    />
  );
}
