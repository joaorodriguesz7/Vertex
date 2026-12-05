import { ModulePhaseNotice } from "@/modules/workspaces/ui/module-phase-notice";

export default async function GraphModulePage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;
  return (
    <ModulePhaseNotice
      workspaceId={workspaceId}
      moduleName="Vertex Graph — Spatial Intelligence (3D)"
      phaseLabel="Fase 3 — Spatial Intelligence"
      midnight
      summary="O universo de conhecimento nativamente tridimensional (Creative Engineering Nível 3) será entregue na Fase 3, alimentado exclusivamente por fontes e vínculos reais do workspace. Nunca será substituído por grafo 2D."
      deliverables={[
        "Cena WebGL2 real (Three.js + R3F v9 + Drei v10) com layout d3-force-3d em Web Worker determinístico.",
        "Raycasting direto, voo cinematográfico de câmera com GSAP cancelável, zoom semântico com histerese e retorno à pose anterior.",
        "Shaders GLSL autorais, perfis adaptativos (Balanced/High/Ultra/Performance), suporte a reduced motion e lista acessível sem GPU.",
      ]}
    />
  );
}
