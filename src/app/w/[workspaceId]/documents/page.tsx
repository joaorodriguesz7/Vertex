import { ModulePhaseNotice } from "@/modules/workspaces/ui/module-phase-notice";

export default async function DocumentsModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return (
    <ModulePhaseNotice
      workspaceId={workspaceId}
      moduleName="Vertex Documents"
      phaseLabel="Fase 4 — Content Studio"
      summary="A produção documental contínua com referências verificadas, sugestões IA revisáveis em diff e exportação PDF real entra na Fase 4."
      deliverables={[
        "Editor editorial contínuo Tiptap v3 OSS (MIT) com tabelas, outline e painel de referências.",
        "Sugestões IA apresentadas em diff aceitar/rejeitar (sem edição automática não aprovada).",
        "Exportação PDF real 100% OSS via @react-pdf/renderer com texto selecionável em português e referências reais.",
      ]}
    />
  );
}
