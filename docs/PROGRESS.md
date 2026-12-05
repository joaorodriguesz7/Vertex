# VERTEX — Progress Log
Atualizado em 05/12/2026 — **Neon PostgreSQL real conectado, migrado (`vector@0.8.7`, 20 tabelas) e validado ponta a ponta em E2E (5/5 PASS); Fases 0–3 validadas contra o Neon real.** Aguardando confirmação da configuração equivalente na Vercel (se aplicável), autorização para commit/push e autorização expressa para iniciar a Fase 4.

| Entrega | Status |
|---|---|
| Marca, slogan e direção visual | aprovados; wordmark provisório `VERTEX` em uso (SVG final Logo 02 pendente) |
| Escopo v1.1 (seis módulos) | aprovado e preservado integralmente |
| Arquitetura e Design System | especificados; ADRs 0001–0004 aceitos; ADR 0005 pronto |
| Creative Engineering Blueprint (Graph 3D Nível 3) | **implementado e verificado em hardware real + Neon PostgreSQL real** |
| **Fase 0 — Blueprint & Validation** | **Concluída** (05/12/2026) |
| **Fase 1 — Foundation (Auth & Workspaces)** | **Concluída e validada no Neon PostgreSQL real** (auth, sessões, `401` estrito, workspaces, limpeza e anti-IDOR 100% verdes contra o Neon; confirmar variáveis + redeploy na Vercel se houver deploy ativo) |
| **Fase 2 — Knowledge Core (Sources & Intelligence)** | **Validada no Neon PostgreSQL real (core + FTS + PDF `unpdf` + consentimento + citações/cota) · Credenciais opcionais pendentes** (`BLOB_READ_WRITE_TOKEN` para upload binário em produção Vercel e `GOOGLE_GENERATIVE_AI_API_KEY` + modelos para geração/embeddings Gemini reais) |
| **Fase 3 — Spatial Intelligence (Graph 3D)** | **Concluída e validada no Neon PostgreSQL real + hardware Apple M1 Metal** |
| **Fase 4 — Content Studio** | **Aguardando autorização explícita** (após confirmação de env vars/redeploy na Vercel e revisão/commit desta auditoria) |

---

## Desbloqueio Neon PostgreSQL Real — Evidências (05/12/2026)

- **Conexão real verificada (`.env.local`, sem expor segredos):**
  - `DATABASE_URL` (pooled, `sa-east-1`, `PostgreSQL 18.7`) → **CONNECTED** (`436ms`).
  - `DATABASE_URL_UNPOOLED` (direta, `sa-east-1`, `PostgreSQL 18.7`) → **CONNECTED** (`267ms`).
- **Migrations não destrutivas no Neon real:**
  - `pnpm db:migrate` (2x consecutivas — banco vazio + idempotência) → **PASS** (`vector@0.8.7`, **20 tabelas** em `public`, **3 migrations** em `drizzle.__drizzle_migrations`).
- **E2E completo direto contra o Neon PostgreSQL real (`E2E_DATABASE_URL` + `pnpm start` + Playwright Chromium Metal):**
  - `tests/e2e/foundation.spec.ts` + `tests/e2e/real-journey.spec.ts` → **PASS (5/5 em 26.2s)**: `/api/health` (`databaseReachable: true`, `authReady: true`), rotas privadas com `401` estrito, cadastro real → reload/persistência → logout/revogação → e-mail duplicado → credenciais inválidas → login → Workspace CRUD → importação PDF real + texto colado → leitor → busca FTS → consentimento IA → Vertex Graph 3D WebGL2 com dados reais do Neon + descoberta/aprovação → isolamento anti-IDOR Usuário B (`404`) + validação `400` → exclusão de workspace com limpeza.
  - Limpeza pós-verificação executada apenas nos usuários efêmeros `@vertex.test` (`removedTestUsers: 2`, `remainingCounts: { users: 0, workspaces: 0, sources: 0 }`).
- **Pendências externas remanescentes (não bloqueiam uso local nem FTS/texto colado):**
  - Confirmar variáveis (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`) e redeploy na **Vercel** caso haja ambiente publicado.
  - Configurar `BLOB_READ_WRITE_TOKEN` (Vercel Blob privado) se for usar upload de PDF/TXT/MD em produção na Vercel, e `GOOGLE_GENERATIVE_AI_API_KEY` + `AI_GENERATION_MODEL` + `AI_EMBEDDING_MODEL` quando desejar ativar geração/embeddings Gemini reais.

---

## Registro da Auditoria Corretiva Obrigatória — Fases 0 a 3 (05/12/2026)

- **Data, escopo, base:** 05/12/2026 | Auditoria corretiva Fases 0–3 + Novo Quality Gate permanente | Base Git: `bbee3ed` (`main`). Fase 4 explicitamente suspensa.
- **Revisão independente acionada:** `SENTINEL` (auditoria focada de segurança/privacidade sobre todas as alterações). Os 4 achados apontados (1 High + 2 Medium + 1 Low + ajuste de trailing slash CSP3) foram corrigidos e validados.
- **Problemas críticos e causas raiz identificados:**
  1. **Conexão real com Neon PostgreSQL bloqueada (`28P01`):** `DATABASE_URL` e `DATABASE_URL_UNPOOLED` em `.env.local` falharam com `28P01 password authentication failed for user 'neondb_owner'` tanto via `pg.Pool` quanto `@neondatabase/serverless` HTTP — impedindo `pnpm db:migrate` no Neon remoto até o proprietário atualizar a connection string a partir do console Neon.
  2. **Ambiente Vercel sem configuração confirmada + sintoma na tela de cadastro:** sem `.vercel`/CLI local nem variáveis configuradas no painel Vercel (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, etc.), o deploy sobe sem banco configurado e `/criar-conta` exibiu o aviso de banco não configurado expondo variáveis internas (`DATABASE_URL`, `BETTER_AUTH_SECRET`, `.env.local`, `pnpm db:migrate`) diretamente ao usuário final.
  3. **Cookie `Secure` incompatível com `next start` local sobre HTTP e `trustedOrigins` incompleto:** `src/server/auth/auth.ts` forçava `useSecureCookies: NODE_ENV === "production"` mesmo em `http://localhost`/`http://127.0.0.1` e não resolvia `VERCEL_PROJECT_PRODUCTION_URL`/`VERCEL_URL`.
  4. **Ausência de testes reais de autenticação e E2E com banco real:** `tests/e2e/foundation.spec.ts` aceitava `[401, 503]` (passando com banco desligado) e nenhum teste exercitava cadastro/login/logout/sessão real do Better Auth nem `/w/[id]/graph` com dados reais.
  5. **Falhas funcionais e de segurança nas Fases 1–3:** CSP `connect-src 'self'` bloquearia `@vercel/blob/client`; bypass potencial de cota de storage e token arbitrário em `upload-token`/`upload`/`confirm`; exclusão de workspace não limpava blobs, `rawText`, `conversations`/`messages`, `source_chunks`/`chunk_embeddings`, `jobs`, `ai_response_cache` e `knowledge_nodes`/`edges`; `/content` não bloqueava fontes em quarentena; `pasted_text` falhava em produção sem `BLOB_READ_WRITE_TOKEN`; UUIDs malformados em `/search`, `/intelligence/chat` e `/sources/[id]/process` e JSON inválido em `/graph/**` retornavam `500` em vez de `400`; `AI_EMBEDDING_DIMENSIONS` permitia valor incompatível com `vector(768)`; filtro "Em processamento" em `SourcesView` só filtrava `queued`; `CreateEdgeDialog` travava ao trocar origem para o nó de destino; erros de mutação no Graph eram silenciados; botão `Descobrir vínculos` no Graph mobile não possuía `aria-label`.
- **Correções implementadas:**
  - **Infraestrutura, Auth & Segurança:** `src/server/security/diagnostics.ts` (separa mensagens de usuário final de diagnósticos dev + guardas `isLocalTestModeAllowed()` e `isSafeLocalBlobDir()`), `src/server/auth/auth.ts` (resolução automática de `baseURL`/`trustedOrigins`, piso `Secure=true` na Vercel e suporte HTTP em loopback local, `createAuthForDatabase`), `src/server/db/client.ts` & `src/server/db/migrate.ts` (normalização `sslmode=verify-full` no Neon + `checkDatabaseConnectivity()`), `src/app/api/health/route.ts` (enxuto em produção; capabilities apenas em ambiente local/testes), `next.config.ts` (`connect-src` com `https://vercel.com/api/blob/` e `*.blob.vercel-storage.com`), `src/server/storage/private-blob.ts` (`getOptionalPrivateBlobStorage()`, bloqueio de flags locais na Vercel/prod), `src/server/ai/provider.ts` (alinhamento estrito a `768` dims + mensagens seguras) e `src/app/internal/graph-benchmark/page.tsx` (guarda `isLocalTestModeAllowed()`).
  - **Domínio & APIs Fases 1–3:** limpeza completa na exclusão de workspace (`src/modules/workspaces/infrastructure/drizzle-workspace-repository.ts`, `src/app/api/workspaces/[workspaceId]/route.ts`) e de fonte (`sources-service.ts`), validação estrita de reserva `pending_upload` e cota real em `upload-token`, `upload` e `confirm`, bloqueio `409` em `/content` durante quarentena, validação `416` de `Range`, cota diária de `ai_embedding_chunks`, suporte a `pasted_text` sem Blob em produção, validação UUID/JSON retornando `400` em `/search`, `/intelligence/chat`, `/sources/[id]/process` e `/graph/**`.
  - **UI & Acessibilidade:** tradução pt-BR e validação completa no `AuthForm`, restrição de detalhes técnicos a dev em `AuthForm`, `WorkspacesPage`, `IntelligenceView` e `WorkspaceSettingsView`, correção de `CreateEdgeDialog`, exibição de erros de mutação e `aria-label` mobile em `VertexGraphWorkspace`, filtro `processing` em `SourcesView`, `enableXfa: false` em `PdfCanvasViewer`, limpeza de pose no logout em `WorkspacesView` e atualização de status dos módulos na Landing (`src/app/page.tsx`).
  - **Testes reais adicionados:** `tests/integration/auth-flow.test.ts` (Better Auth real + isolamento + limpeza de workspace), `tests/e2e/helpers/start-e2e-stack.mjs` (servidor PostgreSQL TCP real via PGlite 17 + `pgvector` + `pnpm db:migrate` + `pnpm start`), `tests/e2e/real-journey.spec.ts` (jornada completa Fases 0–3 em Desktop e Mobile com dados reais e anti-IDOR) e endurecimento de `tests/e2e/foundation.spec.ts` (`401` estrito).
  - **Governança:** Novo Quality Gate permanente registrado em `AGENTS.md` e `docs/ROADMAP.md`.
- **Validações executadas (diferenciadas):**
  - **Executados com sucesso:**
    - `pnpm typecheck` (`tsc --noEmit`) → **PASS** (0 erros).
    - `pnpm lint` (`eslint .`) → **PASS** (0 erros, 0 warnings).
    - `pnpm test` (`vitest run`) → **PASS** (**9/9 arquivos, 31/31 testes** — unitários + integração em PostgreSQL PGlite incluindo Better Auth real, migrations `0000`–`0002`, Sources/PDF/FTS/`pgvector`/RAG, Graph e anti-IDOR).
    - `pnpm build` (`next build`) → **PASS** (33 rotas, 0 warnings).
    - `PLAYWRIGHT_GPU_METAL=1 pnpm test:e2e --workers=1` → **PASS** (**10/10 testes executados** em Desktop `1440×900` e Mobile `390×844` contra servidor Next.js real + PostgreSQL TCP de testes com `pnpm db:migrate`; 6 testes do harness de benchmark são opt-in por flag).
    - `PLAYWRIGHT_GPU_METAL=1 VERTEX_ENABLE_BENCHMARK_HARNESS=1 pnpm test:e2e tests/e2e/graph-benchmark.spec.ts --workers=1` → **PASS** (**5/5 testes WebGL2** em Apple M1 Metal: 100/500/1000 nós `p50=16.6ms`, `58.6–60.1 FPS`, voo/cancelamento/retorno, `WEBGL_lose_context`, `prefers-reduced-motion`, 0 violações axe, estresse 10x `geometries 9→9`, `textures 17→17`).
  - **Falhas em ambiente real / Bloqueados por dependências externas:**
    - **Neon PostgreSQL remoto (`DATABASE_URL` / `DATABASE_URL_UNPOOLED`):** **BLOQUEADO (`28P01 password authentication failed for user 'neondb_owner'`)** → `pnpm db:migrate` no Neon remoto não pôde ser concluído.
    - **Vercel (Preview / Produção):** **BLOQUEADO** (sem CLI/link local e sem variáveis de ambiente configuradas pelo proprietário no painel Vercel).
    - **Vercel Blob remoto (`BLOB_READ_WRITE_TOKEN`):** **BLOQUEADO** (token ausente em `.env.local` e Vercel; validado via adaptador local privado no E2E e `MemoryPrivateBlobStorage` na integração).
    - **Google Gemini API real (`GOOGLE_GENERATIVE_AI_API_KEY`, `AI_GENERATION_MODEL`, `AI_EMBEDDING_MODEL`):** **BLOQUEADO** (credenciais/modelos ausentes em `.env.local` e Vercel; pipeline híbrido FTS + `pgvector` + citações + cota validado com provedor determinístico na integração e degradação FTS validada no E2E).
- **Próxima ação autorizada:** Aguardar atualização manual das credenciais Neon (`.env.local` e Vercel), variáveis obrigatórias na Vercel e execução de `pnpm db:migrate` contra o Neon remoto; **não iniciar Fase 4** até confirmação do desbloqueio e autorização expressa do proprietário.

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
**Neon PostgreSQL real validado e pronto para uso (`pnpm dev`).** Aguardando confirmação do proprietário quanto à configuração equivalente das variáveis na Vercel (se houver deploy ativo), autorização para commit/push das correções da auditoria e autorização explícita para iniciar a **Fase 4 — Content Studio (Notes, Documents e Canvas)**.

---

## Template de atualização por fase
- Data, fase, commit/base (se houver):
- Arquivos e contratos modificados:
- Critérios atendidos e evidência:
- Comandos executados + resultado real:
- Limitações/pendências e decisões (ADR):
- Próxima ação autorizada:
