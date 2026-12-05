# VERTEX — Progress Log
Atualizado em 05/12/2026 — **Fase 3 (Spatial Intelligence — Vertex Graph 3D nativo Nível 3) concluída**; aguardando revisão e autorização para commit/push e Fase 4.

| Entrega | Status |
|---|---|
| Marca, slogan e direção visual | aprovados; wordmark provisório `VERTEX` em uso (SVG final Logo 02 pendente) |
| Escopo v1.1 (seis módulos) | aprovado e preservado integralmente |
| Arquitetura e Design System | especificados; ADRs 0001–0004 aceitos; ADR 0005 pronto |
| Creative Engineering Blueprint (Graph 3D Nível 3) | **implementado e verificado em hardware real na Fase 3 (ADR-0004 aceito)** |
| **Fase 0 — Blueprint & Validation** | **concluída em 05/12/2026** |
| **Fase 1 — Foundation** | **concluída em 05/12/2026 (commit `b5453c3` enviado ao GitHub)** |
| **Fase 2 — Knowledge Core** | **concluída em 05/12/2026 (todos os gates verdes)** |
| **Fase 3 — Spatial Intelligence** | **concluída em 05/12/2026 (todos os gates e benchmarks WebGL2 verdes)** |
| Fases 4–6 | pendentes (aguardando autorização explícita) |

---

## Registro da Fase 3 — Spatial Intelligence (Vertex Graph 3D Nível 3)

- **Data, fase, commit/base:** 05/12/2026 | Fase 3 — Spatial Intelligence | Base: `main` (alterações locais da Fase 3 prontas para revisão e autorização de commit).
- **Dependências adicionadas (estritamente Fase 3, licenças verificadas):** `three@0.187.0` (MIT), `@types/three@0.187.0`, `@react-three/fiber@9.8.2` (MIT), `@react-three/drei@10.7.9` (MIT), `@react-three/postprocessing@3.2.2` (MIT), `postprocessing@6.39.6` (Zlib), `d3-force-3d@3.0.8` (MIT), `gsap@3.15.1` (Webflow Standard No-Charge License).
- **Arquivos e contratos modificados/criados:**
  - **Banco & Migration:** tabela `concepts` (unique composta `(workspace_id, id)` + unique `(workspace_id, normalized_label)`) e índice único em `knowledge_edges` em `src/server/db/schema.ts`; migration `db/migrations/0002_bitter_morlocks.sql` gerada (20 tabelas).
  - **Domínio & APIs do Graph (`src/modules/graph/` + `src/app/api/workspaces/[workspaceId]/graph/**`):**
    - Contratos `GraphSnapshot { workspaceId, revision, nodes, edges, clusters, evidenceById, stats }` (`domain/types.ts`).
    - Algoritmos puros (`domain/algorithms.ts`): `findShortestPathBFS` (arestas confirmadas por padrão com ausência explícita de caminho), `getNodeNeighborhood`, e `extractLexicalConceptsFromChunks` (descoberta lexical determinística 100% local ancorada em `source_chunks` reais).
    - Fixtures determinísticas 100/500/1000 (`domain/benchmark-fixtures.ts`) usadas exclusivamente em testes e harness local bloqueado por env (`VERTEX_ENABLE_BENCHMARK_HARNESS=1`, retorna HTTP `404` por padrão).
    - Casos de uso com isolamento anti-IDOR (`application/graph-service.ts`) e rotas API `GET /graph`, `POST /graph/concepts`, `POST /graph/edges`, `PATCH|DELETE /graph/edges/[edgeId]`, `POST /graph/discover`.
  - **Motor Espacial 3D (`src/engines/spatial-3d/` + `src/workers/graph-layout.worker.ts`):**
    - Layout 3D determinístico (`d3-force-3d` + esfera de Fibonacci para clusters + warm-start incremental) executando em Web Worker dedicado (`graph-layout.worker.ts`) com transferência `Float32Array` zero-copy e cancelamento de jobs obsoletos.
    - **Shaders GLSL autorais (`shaders/`):** Fresnel rim + refração aproximada de núcleo (`fresnel-node.glsl.ts`), domo/cone volumétrico procedural Steel-Aurora com orçamento por perfil (`volumetric-cone.glsl.ts`), arestas sólidas/tracejadas/manuais com pulso animado apenas em foco/caminho (`edge-flow.glsl.ts`) e partículas GPU com parallax sutil (`ambient-particles.glsl.ts`).
    - **Cena, Câmera & Efeitos (`scene/`, `camera/`, `effects/`, `lod/`, `quality/`, `interaction/`, `telemetry/`):** 5 morfologias 3D instanciadas (`InstancedMesh` + Hero PBR `MeshPhysicalMaterial` no nó focado), `BufferGeometry` em lote para todas as arestas, GSAP como proprietário único de voo (780ms cancelável por drag/scroll/toque/Esc) com compensação de Inspector e persistência de pose (`sessionStorage`, limpa no logout) ao abrir Source Reader, zoom semântico com histerese (`universe ↔ mid ↔ focus`), labels DOM fora do pós-processamento com culling de colisão 2D, Selective HDR Bloom + focus DOF (Ultra/High) + ACES Filmic ToneMapping, governador adaptativo (`Balanced` inicial, warmup 2s, downgrade >22ms/3s, upgrade <14ms/10s, cooldown 10s), precedência absoluta de `prefers-reduced-motion`, pausa com aba oculta e `dispose()` completo.
  - **UI & Integrações (`src/modules/graph/ui/`, `src/app/w/[workspaceId]/graph/page.tsx`, `app-shell.tsx`, `source-reader-view.tsx`, `workspace-settings-view.tsx`, `w/[workspaceId]/page.tsx`):** viewport full-bleed Midnight `#0F172A`, modos `Universo`, `Clusters`, `Foco` e `Caminho` (BFS), HUD editorial com busca/filtros/qualidade/telemetria/legenda, Inspector com evidências reais + aprovar/rejeitar sugestões + abrir no leitor preservando pose, botão "Voltar ao Graph 3D" no Source Reader, preferência de qualidade 3D em Configurações e **Lista acessível** completa em fallback WebGL2/context loss (jamais grafo 2D falso).
- **Benchmark real em hardware (Apple M1 · 8 GB memória unificada · macOS 27.2.1 · Chromium ANGLE Metal Renderer · perfil inicial `Auto (Balanced)`):**

| Cenário | Resolução / DPR | Perfil ativo | Nós / Arestas | Layout Worker | p50 frame | p95 frame | FPS médio |
|---|---|---|---:|---:|---:|---:|---:|
| Desktop 100 | 1440×900 / 1.0 | Balanced | 100 / 164 | 104.9 ms | **16.6 ms** | **17.6 ms** | **58.6 FPS** |
| Desktop 500 | 1440×900 / 1.0 | Balanced | 500 / 855 | 343.5 ms | **16.6 ms** | **17.7 ms** | **59.9 FPS** |
| Desktop 1.000 | 1440×900 / 1.0 | Balanced | 1.000 / 1.706 | 487.8 ms | **16.6 ms** | **17.5 ms** | **59.7 FPS** |
| Mobile emulado 100 | 390×844 / 1.25 | Balanced | 100 / 164 | 97.3 ms | **16.6 ms** | **19.5 ms** | **59.0 FPS** |
| Mobile emulado 500 | 390×844 / 1.25 | Balanced | 500 / 855 | 342.8 ms | **16.6 ms** | **18.6 ms** | **59.6 FPS** |

  - **Estresse 10x mount/unmount:** `geometries: 9 → 9`, `textures: 17 → 17`, `0` erros de página (zero vazamento perceptível).
  - **Software WebGL (SwiftShader CPU sem GPU):** 100 nós `p50 = 29.7 ms / p95 = 35.0 ms` com rebaixamento automático confirmado para `Performance`.
- **Comandos executados + resultado real:**
  - `pnpm db:generate` → **OK** (`db/migrations/0002_bitter_morlocks.sql`, 20 tabelas).
  - `pnpm typecheck` → **OK** (`tsc --noEmit` — 0 erros).
  - `pnpm lint` → **OK** (`eslint .` — 0 erros, 0 warnings).
  - `pnpm test` → **OK** (**8/8 arquivos, 29/29 testes passando** — incluindo FSM, semantic zoom, governador adaptativo, BFS, determinismo 100/500/1000, migrations `0000`+`0001`+`0002`, descoberta/aprovação de relações e anti-IDOR em PostgreSQL real via PGlite).
  - `pnpm build` → **OK** (Next.js 16.5.0 Turbopack — **33 rotas compiladas, 0 warnings**).
  - `pnpm test:e2e` → **OK** (**8/8 testes Playwright passando** em Desktop e Mobile, confirmando bloqueio de `/api/workspaces/[id]/graph` sem sessão e HTTP `404` em `/internal/graph-benchmark` sem flag).
  - `PLAYWRIGHT_GPU_METAL=1 VERTEX_ENABLE_BENCHMARK_HARNESS=1 pnpm test:e2e tests/e2e/graph-benchmark.spec.ts --workers=1` → **OK** (**5/5 testes passando** em Desktop 1440×900 e Mobile 390×844: benchmarks 100/500/1000, voo GSAP real, inspector com evidências, 0 violações `@axe-core/playwright` WCAG 2.2 AA, cancelamento mid-flight, retorno de pose, modos Clusters/Caminho, `WEBGL_lose_context` + recuperação, `prefers-reduced-motion` e estresse 10x mount/unmount).
- **Limitações/pendências e decisões (ADRs):**
  - `docs/adr/0004-graph-engine.md` atualizado para **Aceito**.
  - Medições mobile foram executadas em emulação Chromium 390×844 sobre Apple M1; validação em Safari iOS físico e Firefox/Safari macOS permanece registrada para a janela de refinamento (Fase 5).
  - Logo 02 (asset vetorial oficial) permanece pendente (wordmark provisório em uso).

---

## Histórico anterior resumido

- **Fase 0 — Blueprint & Validation (05/12/2026):** Concluída. Auditoria de ambiente/versões/licenças/quotas, ADRs `0001`–`0005` e revisão do `ROADMAP.md`.
- **Fase 1 — Foundation (05/12/2026):** Concluída e enviada ao GitHub (`b5453c3`). Scaffold Next.js 16 + React 19 + TS strict + Tailwind v4, Design System Editorial Precision, Better Auth, CRUD de Workspaces com isolamento anti-IDOR, App Shell responsivo, CI e gates verdes.
- **Fase 2 — Knowledge Core (05/12/2026):** Concluída. Upload privado, extração PDF `unpdf`, jobs persistentes, leitor `pdfjs-dist`, busca híbrida FTS + `pgvector`, RAG com citações verificadas, consentimento e cota atômica.

---

## Próxima ação autorizada
**Fase 3 encerrada.** Aguardando revisão do proprietário, autorização para commit/push em português simples (ex.: `Fase 3: adiciona Vertex Graph 3D nativo com shaders autorais, worker e benchmarks`) e autorização explícita para iniciar a **Fase 4 — Content Studio (Notes, Documents e Canvas)**.

---

## Template de atualização por fase
- Data, fase, commit/base (se houver):
- Arquivos e contratos modificados:
- Critérios atendidos e evidência:
- Comandos executados + resultado real:
- Limitações/pendências e decisões (ADR):
- Próxima ação autorizada:
