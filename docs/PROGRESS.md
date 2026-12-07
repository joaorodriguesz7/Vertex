# VERTEX — Progress Log
Atualizado em 07/12/2026 — **Fase 6 — Release concluída e validada (`SENTINEL: READY` · `ORBIT: RELEASE READY`):** Todos os 6 fluxos P0 auditados e endurecidos (PDF até 200 págs com streaming real > 4,5 MB na Vercel + cache de documento e salto de página no leitor PDF, retorno à conversa no Intelligence + criação de nota em FTS, erros explícitos sem falhas silenciosas), vulnerabilidade HIGH em `zod < 4.6.6` eliminada (`pnpm audit --prod`: `0` vulnerabilidades), 8/8 achados do gate independente `SENTINEL` (incluindo LGPD `H-01`, cotas de upload/IA `M-01..M-04` e defesa em profundidade `L-01..L-03`) e 5/5 achados operacionais do `ORBIT` corrigidos e reverificados, `README.md` reproduzível + `.env.example` + CI atualizados, Lighthouse 13.7.0 oficial (`100` Desktop `/` e `/entrar`, `99` Mobile `/entrar`, `100` Acessibilidade/SEO em todas as páginas), `40/40` testes unitários/integração, `14/14` E2E ativos, `5/5` benchmarks 3D (`59,4 FPS` @ `1.000` nós, estresse 10× `0` vazamentos) e Neon PostgreSQL real verificado (`27` tabelas, `4` migrations). Aguardando autorização explícita do proprietário para commit/push final no Git e smoke test pós-deploy na Vercel.

| Entrega | Status |
|---|---|
| Marca, slogan e direção visual | aprovados; wordmark provisório `VERTEX` em uso (SVG final Logo 02 pendente) |
| Escopo v1.1 (seis módulos) | **todos os 6 módulos implementados, ativos e refinados** (`Sources`, `Intelligence`, `Graph`, `Notes`, `Documents`, `Canvas`) |
| Arquitetura e Design System | especificados; **ADRs 0001–0005 aceitos** |
| Creative Engineering Blueprint (Graph 3D Nível 3) | **implementado, otimizado (idle GPU zero) e verificado em hardware real + Neon PostgreSQL real** |
| **Fase 0 — Blueprint & Validation** | **Concluída** (05/12/2026) |
| **Fase 1 — Foundation (Auth & Workspaces)** | **Concluída e validada no Neon PostgreSQL real** (auth, sessões, `401` estrito, workspaces, limpeza e anti-IDOR 100% verdes) |
| **Fase 2 — Knowledge Core (Sources & Intelligence)** | **Validada no Neon PostgreSQL real + Vercel Blob Private em produção** (upload privado até 25 MB / 200 págs + FTS + `unpdf` + consentimento LGPD + citações/cotas; Gemini Free opcional) |
| **Fase 3 — Spatial Intelligence (Graph 3D)** | **Concluída e validada no Neon PostgreSQL real + hardware Apple M1 Metal (59,4 FPS @ 1000 nós)** |
| **Fase 4 — Content Studio (Notes, Documents, Canvas) & Performance** | **Concluída e enviada ao GitHub (`f186882`)** (migration `0003` aplicada no Neon real, PDF OSS real verificado via `unpdf`, Graph 3D sincronizado, 9 achados SENTINEL corrigidos) |
| **Fase 5 — Refinement & Visual Excellence (Award-Level Creative Engineering)** | **Concluída e enviada ao GitHub (`936efe9`)** (Design System reengenheirado, Landing 3D R3F+GLSL+GSAP, Graph 3D elevado, 7 interfaces refinadas, 0 violações WCAG 2.2 AA, 0 overflow `320`–`1920` + zoom `200%`, auditoria Antes/Depois em Light/Dark) |
| **Fase 6 — Release (Segurança, Performance, Custos R$ 0, Documentação & Readiness)** | **Concluída e validada localmente (`SENTINEL: READY` · `ORBIT: RELEASE READY`)** — aguardando autorização para commit/push e smoke test pós-deploy na Vercel |

---

## Registro da Fase 6 — Release (07/12/2026)

- **Data, fase, base:** 07/12/2026 | Fase 6 — Release (Finalização, Segurança, Performance, FinOps R$ 0, Setup Reproduzível & Release Readiness) | Base Git: `afb92c3` (`main`). Zero novas dependências pagas/externas (apenas override `zod >= 4.6.7` em `pnpm-workspace.yaml` eliminando CVE HIGH).
- **Especialistas independentes acionados:**
  - **`SENTINEL` (Release Security & Privacy Gate):** auditoria inicial apontou `1 HIGH` (`H-01`), `4 MEDIUM` (`M-01..M-04`) e `3 LOW` (`L-01..L-03`) → **todos os 8 achados corrigidos, cobertos por testes de regressão e reverificados pelo `SENTINEL` com veredito final `READY` (`0 CRITICAL`, `0 HIGH`)**.
  - **`ORBIT` (Infra, FinOps R$ 0, CI/CD & Release Readiness):** auditoria inicial apontou `5` ajustes operacionais para Vercel Hobby + Neon Free → **todos os 5 deltas implementados, validados no build e reverificados pelo `ORBIT` com veredito final `RELEASE READY`**.
- **Correções e entregas da Fase 6 (32 arquivos modificados/criados):**
  1. **Fluxos P0 & UX de Produção:**
     - `src/modules/sources/ui/pdf-canvas-viewer.tsx`: cache do `PDFDocumentProxy` por `contentUrl` (sem re-download em cada troca de página/zoom), cancelamento de render sobreposto, `disableRange: true` (elimina amplificação de banda) e campo direto de salto de página (`Ir para página`) para PDFs de até 200 páginas.
     - `src/app/w/[workspaceId]/sources/[sourceId]/page.tsx`, `src/modules/sources/ui/source-reader-view.tsx`, `src/app/w/[workspaceId]/intelligence/page.tsx`, `src/modules/intelligence/ui/intelligence-view.tsx`: preservação real da conversa do Intelligence ao abrir citações no leitor (`?from=intelligence&conversationId=<uuid>` + botão `Voltar à conversa` com validação UUID), botão `Criar nota` também na aba `Busca FTS (sem IA)` e exibição explícita de erros em vez de falhas silenciosas (incluindo `sources-view.tsx`).
     - `src/components/landing/hero-spatial-stage.tsx`: probe WebGL2 (`failIfMajorPerformanceCaveat: true`) movido para pós-`requestIdleCallback`, evitando congelamento em dispositivos sem GPU acelerada e derrubando o `TBT` da Landing Desktop de `7.645 ms` para **`2 ms`**.
  2. **Segurança & Privacidade (`SENTINEL` 8/8 resolvidos):**
     - `H-01`: `intelligence-service.ts` cancela jobs `index_embeddings` em `queued`/`running` na mesma transação ao revogar consentimento/embeddings; `sources-service.ts` revalida consentimento LGPD no início e antes de cada batch de `embedBatch` (`0` envios após revogação).
     - `M-01`: `upload-token/route.ts` limita `maximumSizeInBytes` ao `sizeBytes` reservado (TTL `5 min`, `cache-control: no-store`), `upload/route.ts` valida `content-length` e limite reservado, `sources-service.ts` impõe teto de `5` `pending_upload` simultâneos/usuário.
     - `M-02`: streaming real (`getPrivateStream`) em `private-blob.ts` + `content/route.ts`, `disableRange: true` no leitor PDF, `fs.open`/`read` no adaptador local e remoção de `headPrivate` duplicado.
     - `M-03`: `pdf-extractor.ts` usa `getDocumentProxy` para validar `numPages <= 200` ANTES de extrair texto, sob timeout de `25 s` com cleanup no `finally`, e `sources-service.ts` remove blob + zera `sizeBytes` em rejeição `4xx` durante `extract`.
     - `M-04`: cota diária IA (`ai_questions`) e embeddings (`ai_embedding_chunks`) agregada por `userId` entre todos os workspaces sob lock transacional `FOR UPDATE` + teto global diário (`200` perguntas/dia) + variável opcional `VERTEX_SIGNUP_ENABLED="false"` em `src/server/auth/auth.ts`.
     - `L-01..L-03`: guarda `409` em `confirmUploadedFileSource`, `deletePrivate` propaga erro de rede como `503` ignorando apenas `BlobNotFoundError`/404, `origin-guard.ts` valida scheme HTTPS + fail-closed, HSTS em `next.config.ts` (produção HTTPS/Vercel), UUID em `conversationId` e aviso de retenção de backups no modal de exclusão (`workspace-settings-view.tsx`).
  3. **Supply Chain, Runtime Vercel/Neon, CI & Documentação Reproduzível (`ORBIT` 5/5 resolvidos):**
     - `pnpm-workspace.yaml` (`overrides: { zod: ">=4.6.7" }`) + `pnpm-lock.yaml`: elimina CVE HIGH `GHSA-mrhx-c7xc-m3w5` (`pnpm audit --prod`: `0` vulnerabilidades).
     - `package.json`: `"packageManager": "pnpm@12.26.0"`.
     - `next.config.ts` + `src/modules/documents/infrastructure/pdf-renderer.ts`: `outputFileTracingIncludes` enxuto apenas nos `.ttf` Geist + resolução compatível com `.pnpm/geist@*` em bundles standalone na Vercel.
     - `src/server/db/client.ts`: `idleTimeoutMillis: 15_000` e `keepAlive: false` na Vercel + `statement_timeout: 25_000` (conserva compute-hours no Neon Free).
     - `src/app/api/health/route.ts` (readiness real de DB `200`/`503` sem vazar env), `export/route.ts` (`maxDuration = 30` + `logServerEvent` em erro), `intelligence/chat/route.ts` (`maxDuration = 60` + `logServerEvent` em erro de stream), `.github/workflows/ci.yml` (`timeout-minutes: 15`, `pnpm audit --prod --audit-level=high`, `pnpm bundle:report`), `.env.example` limpo e `README.md` completo com setup reproduzível e plano de rollback.
- **Métricas reais de Performance & Bundle (build final):**
  - **Lighthouse 13.7.0 oficial (`next start` · Chromium headless · perfil lab documentado):**

| Rota / Perfil | Performance | Accessibility | Best Practices | SEO | FCP | LCP | TBT | CLS | Speed Index |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `/` Landing — Desktop (`1350×940`) | **100** | **100** | **96** | **100** | 255 ms | **255 ms** | **2 ms** | **0,0001** | 661 ms |
| `/entrar` Auth — Desktop (`1350×940`) | **100** | **100** | **96** | **100** | 250 ms | **250 ms** | **0 ms** | **0** | 250 ms |
| `/entrar` Auth — Mobile (`412×823`, 4× CPU) | **99** | **100** | **96** | **100** | 909 ms | **909 ms** | 127 ms | **0** | 909 ms |
| `/` Landing — Mobile (`412×823`, 4× CPU) | **85** | **100** | **96** | **100** | 912 ms | **912 ms** | 611 ms | **0,0002** | 2.124 ms |

  - **Graph 3D em hardware real (Apple M1 · Chromium ANGLE Metal · `Auto (Balanced)`):** Desktop 100/500/1.000 nós = **`58,3 / 59,9 / 59,4 FPS`** (`p50 = 16,6 ms`, `p95 = 17,4 / 17,5 / 21,4 ms`, layout worker `97,6 / 342,8 / 519,9 ms`); Mobile emulado 100/500 = **`58,5 / 60,0 FPS`** (`p50 = 16,6 ms`, `p95 = 17,6 ms`); Estresse 10× mount/unmount = `geometries: 10 → 10`, `textures: 17 → 17`, `0` erros.
  - **Bundle Report (`pnpm bundle:report`):** `59` chunks client, **`0` falhas de isolamento** (`/` `156,9 KB gzip` `[core]`, `/w/[id]/graph` `295 KB gzip` `[threeCore]` isolado).
- **Validações executadas (diferenciadas — Quality Gate permanente):**
  - **Executados com sucesso:**
    - `pnpm audit --prod --audit-level=high` → **PASS** (`No known vulnerabilities found`).
    - `pnpm typecheck` → **PASS** (`0` erros).
    - `pnpm lint` → **PASS** (`0` erros, `0` warnings).
    - `pnpm test` → **PASS** (**11/11 arquivos, 40/40 testes** — incluindo regressões `H-01`, `M-04`, `L-01`, `L-03` e guards de storage).
    - `pnpm build` → **PASS** (**44 rotas**, `0` erros, `0` warnings).
    - `pnpm bundle:report` → **PASS** (`0` falhas de isolamento).
    - `PLAYWRIGHT_GPU_METAL=1 pnpm test:e2e --workers=1` → **PASS** (**14/14 testes ativos** em Desktop e Mobile, 8 opt-in/project-scoped skipped).
    - `PLAYWRIGHT_GPU_METAL=1 VERTEX_ENABLE_BENCHMARK_HARNESS=1 pnpm test:e2e tests/e2e/graph-benchmark.spec.ts --workers=1` → **PASS** (**5/5 testes ativos**, 1 stress desktop-only skipped em mobile).
    - **Neon PostgreSQL real (read-only check):** **CONNECTED** (`27` tabelas em `public`, `4` migrations aplicadas em `drizzle.__drizzle_migrations`).
    - **Lighthouse 13.7.0 oficial:** `4/4` perfis executados e registrados acima.
  - **Falhas:** nenhuma.
  - **Não executados / pendentes externos (registrados honestamente):**
    - Smoke test pós-deploy diretamente na URL pública da **Vercel** após o push final (aguarda autorização do proprietário para commit/push).
    - Testes manuais em **Safari iOS físico**, **Safari macOS**, **Firefox** e leitor de tela **VoiceOver** real.
    - Asset vetorial definitivo da **Logo 02** (pendente de envio/validação pelo proprietário).
    - Credenciais opcionais **Google Gemini Free Tier** (`GOOGLE_GENERATIVE_AI_API_KEY`, `AI_GENERATION_MODEL`, `AI_EMBEDDING_MODEL`) caso o proprietário deseje ativar geração IA na produção (FTS, leitura, Graph 3D, Notes, Documents/PDF e Canvas já operam 100% sem IA), e definição opcional de `VERTEX_SIGNUP_ENABLED="false"` na Vercel para fechar cadastros após criar a conta pessoal.

---

## Registro da Fase 5 — Visual Excellence & Award-Level Creative Engineering (06/12/2026)

- **Data, fase, base:** 06/12/2026 | Fase 5 (Etapa Visual Excellence & Creative Engineering Nível 3) | Base Git: `0d0f487` (`main`). Zero novas dependências instaladas (100% R$ 0) e zero alterações em `src/server/`, `src/app/api/`, `db/migrations/` ou contratos de domínio/segurança.
- **Governança atualizada:** `AGENTS.md` e `docs/ROADMAP.md` atualizados com o **Visual Quality Gate permanente** (exigindo inspeção visual real Antes/Depois em `390`, `768`, `1024`, `1440` px nos temas Light e Dark, zero overflow, WCAG 2.2 AA, `prefers-reduced-motion`, medição real do Graph 3D e proibição de expor avisos de ativos provisórios como Logo 02 na interface pública).
- **Entregas por frente (40 arquivos modificados, 9 criados, 1 legado removido `src/components/landing/hero-canvas-3d.tsx`):**
  1. **Reengenharia do Design System & Motion Engineering (`src/app/globals.css`, `src/design-system/primitives/`, `src/design-system/patterns/`):**
     - Correção estrutural da cascata CSS v4 envolvendo resets em `@layer base` (resolvendo sobrescrita indevida de bordas em superfícies Midnight e controles ghost), sombras multicamadas Apple/Linear/Vercel, scrollbars customizadas, botões táteis com sheen direcional e estados `loading`/`success` (`button.tsx`), `Input`/`Textarea`/`Select` com chevron customizado (`input.tsx`), novos primitives `Surface`/`Kbd`/`SectionLabel`/`PanelHeader` (`surface.tsx`), `DropdownMenu` (`dropdown.tsx`), `Tooltip` (`tooltip.tsx`), `SegmentedControl` com Motion `layoutId` spring (`tabs.tsx`), `ToastViewport` (`<section aria-live="polite">`) + store Zustand (`toast.tsx`), `ProgressBar` determinado/indeterminado (`progress.tsx`), `Skeleton` com shimmer direcional, `EmptyState` em dot-grid, `ErrorBanner` com barra lateral e `Badge` com micro-dot (`states.tsx`), lockup geométrico aberto provisório (`wordmark.tsx`, sem avisos internos na UI pública), e `motion.tsx` (`EditorialReveal` / `StaggerGroup` com `opacity: 1` imediato para contraste WCAG desde o frame 0).
     - `AppShell`, `CommandPalette`, `ThemeToggle`, `OfflineBanner` e `Providers` elevados com monograma de alto contraste, indicador lateral animado (`layoutId`), tooltips na rail colapsada, header fosco com `<Kbd>⌘K</Kbd>` e lista de comandos agrupada.
  2. **Landing Page — Creative Engineering Nível 3 (`src/components/landing/hero-r3f-canvas.tsx`, `hero-spatial-stage.tsx`, `landing-storytelling.tsx`, `src/app/page.tsx`):**
     - Escultura 3D procedural autoral em React Three Fiber + Three.js carregada lazy (`ssr: false`, pós-idle) com lâminas gêmeas do ápice aberto em shader GLSL Fresnel/Aurora iridescente, octaedro cristalino translúcido no ápice, anéis giroscópicos metálicos, 5 morfologias 3D de artefatos (`Fonte`, `Conceito`, `Nota`, `Documento`, `Canvas`), filamentos Bézier 3D com pacotes luminosos GLSL, paralaxe suave de cursor, 4 perspectivas clicáveis (`Convergência`, `Fonte`, `Conexão`, `Criação`), pausa automática fora do viewport/`document.hidden`, `dispose()` completo e fallback estático honesto para `prefers-reduced-motion` (`ESTÁTICO · MOVIMENTO REDUZIDO`).
     - Narrativa editorial com GSAP + `ScrollTrigger` (`gsap.matchMedia()`, sem `opacity: 0` abaixo da dobra) apresentando o fluxo `Fonte → Conexão → Criação` e estúdio interativo dos 6 módulos claramente identificado como `Demonstração interativa · dados ilustrativos`.
  3. **Vertex Graph 3D — Spatial Intelligence (`src/engines/spatial-3d/`, `src/modules/graph/ui/`):**
     - Shaders GLSL elevados: Fresnel dual-lobe + dispersão cromática Aurora mantendo luminância em repouso `< 0,92` para selective bloom cirúrgico (`fresnel-node.glsl.ts`), pacotes luminosos bidirecionais em arestas focadas/caminho (`edge-flow.glsl.ts`), atmosfera Midnight-Steel-Aurora (`volumetric-cone.glsl.ts`).
     - Montagem de foco cinematográfico em `NodeField.tsx` (prisma `MeshPhysicalMaterial` + núcleo cristalino contra-rotativo + dois anéis orbitais giroscópicos), membranas translúcidas GLSL Fresnel para clusters (`ClusterShells.tsx`), compasso espacial equatorial (`AtmosphereRig.tsx`), respiração de FOV coordenada por GSAP (`50° → 44°` no foco com restauração exata e flush imediato de telemetria em `CameraRig.tsx` + `KnowledgeUniverseScene.tsx`), HUD de observatório em linha única, legenda recolhível compacta, rótulos hairline e termos humanizados (`Textos colados`, `Texto colado`).
  4. **Refinamento coeso das 7 interfaces:** Auth em composição editorial split com painel Midnight e alternância acessível de senha (`auth-form.tsx`); Workspaces e Overview com monogramas, telemetria real e pluralização natural sem rótulos técnicos (`workspaces-view.tsx`, `w/[workspaceId]/page.tsx`); Sources e Reader com `<Select>`, `ProgressBar` e `SegmentedControl` (`sources-view.tsx`, `source-reader-view.tsx`); Intelligence com `SegmentedControl`, consentimento destacado em barra lateral e empty state limpo (`intelligence-view.tsx`); Notes, Documents e `VertexRichEditor` sem badges de desenvolvedor (`Tiptap OSS`/`PDF OSS`) e rail segmentada `Sumário | Ref. | Versões`; Canvas com barra superior fosca e cards com faixa superior por tipo (`canvas-flow-surface.tsx`, `canvas-workspace-view.tsx`); Settings com `.vertex-card` e `<Select>` (`workspace-settings-view.tsx`).
- **Métricas reais de performance e bundle pós-elevação:**
  - **Graph 3D em hardware real (Apple M1 · Chromium ANGLE Metal · `Auto (Balanced)`):**

| Cenário | Resolução / DPR | Nós / Arestas | Layout Worker | p50 frame | p95 frame | FPS médio |
|---|---|---:|---:|---:|---:|---:|
| Desktop 100 | 1440×900 / 1.0 | 100 / 164 | 108,4 ms | **16,6 ms** | **17,5 ms** | **57,9 FPS** |
| Desktop 500 | 1440×900 / 1.0 | 500 / 855 | 358,7 ms | **16,6 ms** | **17,4 ms** | **59,9 FPS** |
| Desktop 1.000 | 1440×900 / 1.0 | 1.000 / 1.706 | 493,8 ms | **16,6 ms** | **21,2 ms** | **59,4 FPS** |
| Mobile emulado 100 | 390×844 / 1.25 | 100 / 164 | 98,5 ms | **16,6 ms** | **17,6 ms** | **58,4 FPS** |
| Mobile emulado 500 | 390×844 / 1.25 | 500 / 855 | 350,1 ms | **16,6 ms** | **17,5 ms** | **59,5 FPS** |

  - **Estresse 10× mount/unmount no Graph 3D:** `geometries: 10 → 10`, `textures: 17 → 17`, `pageErrorsCount: 0` (zero vazamento).
  - **Bundle Report por rota (`pnpm bundle:report` — 59 chunks client, `0` falhas de isolamento):** `/` (`156,8 KB gzip`, `[core]` com R3F Hero 3D lazy-loaded pós-idle), `/entrar` e `/criar-conta` (`119,3 KB gzip`), `/workspaces` (`129,4 KB gzip`), `/w/[id]` (`133,1 KB gzip`), `/w/[id]/notes` (`143,4 KB gzip`), `/w/[id]/documents` (`183,7 KB gzip`), `/w/[id]/canvas` (`138,2 KB gzip`), `/w/[id]/graph` (`295,0 KB gzip`, `[threeCore]` isolado exclusivamente em `/graph`).
- **Validações executadas (diferenciadas — Quality Gate permanente):**
  - **Executados com sucesso:**
    - `pnpm typecheck` → **PASS** (`0` erros).
    - `pnpm lint` → **PASS** (`0` erros, `0` warnings).
    - `pnpm test` → **PASS** (**11/11 arquivos, 38/38 testes** unitários e integração PostgreSQL).
    - `pnpm build` → **PASS** (**44 rotas**, `0` warnings).
    - `pnpm bundle:report` → **PASS** (`59` chunks client, `0` falhas de isolamento).
    - `PLAYWRIGHT_GPU_METAL=1 VERTEX_ENABLE_BENCHMARK_HARNESS=1 pnpm test:e2e tests/e2e/graph-benchmark.spec.ts --workers=1` → **PASS** (**5/5 testes ativos**, 1 teste stress desktop-only skipped em mobile): benchmarks 100/500/1000, aceitação 3D completa (voo, FOV, retorno de pose exato, cancelamento mid-flight, Clusters/Caminho, `reduced-motion`, `WEBGL_lose_context` + recuperação, `0` violações `axe`) e estresse 10×.
    - `PLAYWRIGHT_GPU_METAL=1 pnpm test:e2e --workers=1` → **PASS** (**14/14 testes ativos** contra `next start` + PostgreSQL real, 8 opt-in/project-scoped skipped): Auth real, `401` estrito, anti-IDOR, Sources, Intelligence, Notes, Documents/PDF `unpdf`, Canvas Undo/Redo, Graph 3D, Command Palette `⌘K`, `OfflineBanner`, Hero 3D lazy + `prefers-reduced-motion`, matriz `320`/`390`/`768`/`1024`/`1440`/`1920` + zoom `200%` (`0` overflow) e WCAG 2.2 AA (`0` violações em Light e Dark).
    - **Auditoria visual real Antes vs. Depois:** 21 capturas baseline (`before`) e 22 capturas finais (`after`) inspecionadas diretamente (`390`, `768`, `1024`, `1440` px; Light e Dark; todos os 6 módulos + Landing + Auth + Workspaces + Graph focado; `overflow=no` em todas as capturas).
  - **Falhas:** nenhuma. (Durante a validação foram detectados e corrigidos antes da entrega: cascata Tailwind v4 `@layer base`, `react-hooks/immutability` em R3F/CameraRig, conflito de rótulo acessível no botão de senha, contraste do monograma da sidebar, `aria-label` em `<div>` do toast, `opacity: 0` em animações de entrada sob `axe-core` e atraso de flush da telemetria de retorno de pose no Graph 3D.)
  - **Não executados / pendências externas registradas honestamente:**
    - Asset vetorial oficial da **Logo 02** ainda não fornecido pelo proprietário (mantido lockup geométrico aberto provisório sinalizado exclusivamente na documentação técnica).
    - Validação manual em **Safari iOS físico**, **Safari macOS**, **Firefox** e leitor de tela **VoiceOver** real permanece pendente de execução externa (Playwright local executou Chromium + Apple M1 Metal + `@axe-core/playwright`).
    - Credenciais opcionais de produção (`GOOGLE_GENERATIVE_AI_API_KEY`, `AI_GENERATION_MODEL`, `AI_EMBEDDING_MODEL`, `BLOB_READ_WRITE_TOKEN` e variáveis/deploy na Vercel) continuam dependentes de configuração manual do proprietário para a Fase 6.

---

## Registro da Fase 5 — Refinement (06/12/2026)

- **Data, fase, base:** 06/12/2026 | Fase 5 — Refinement | Base Git: `f186882` (`main`). Zero novas dependências instaladas (100% R$ 0).
- **Entregas e arquivos criados/modificados:**
  - **Landing editorial com arte 3D autoral lazy sem bloqueio LCP/FCP:** `src/components/landing/hero-spatial-stage.tsx` (renderização SSR imediata com SVG Editorial Precision + `aspect-[420/260]` para CLS 0, carga dinâmica via `requestIdleCallback` pós-paint, respeito absoluto a `prefers-reduced-motion` com rótulo honesto `ESTÁTICO · MOVIMENTO REDUZIDO`) e `src/components/landing/hero-canvas-3d.tsx` (escultura espacial WebGL2 autoral em `three` puro com vértice convergente VERTEX, nós tipados, filamentos Aurora, parallax contido, pausa automática fora do viewport via `IntersectionObserver` e `document.hidden`, `dispose()` integral e recuperação de `webglcontextlost`). Refinamento tipográfico/editorial e Skip Link em `src/app/page.tsx`.
  - **Command Palette real (`⌘K`) + Teclado & Acessibilidade WCAG 2.2 AA:** `src/design-system/patterns/command-palette.tsx` evoluído com busca em recursos reais do workspace (`GET /api/workspaces/[workspaceId]/resources` sob demanda com `staleTime: 30s` — Fontes, Notas, Documentos, Canvas e Conceitos), navegação completa por setas `↑↓`/`Enter`/`Esc`, `role="combobox"` + `aria-activedescendant`. Skip Links (`Pular para o conteúdo principal` → `#main-content`) adicionados em `src/app/page.tsx`, `src/design-system/patterns/app-shell.tsx`, `src/modules/workspaces/ui/workspaces-view.tsx` e `src/modules/workspaces/ui/auth-form.tsx`. Metadados `<title>` específicos por módulo/página em `workspaces`, `sources`, `intelligence`, `graph`, `notes`, `documents`, `canvas` e `settings`.
  - **Estados resilientes (`error`, `offline`, `retry`) & Overview refinado:** `src/app/error.tsx` (boundary global seguro sem detalhes técnicos internos), `src/app/w/[workspaceId]/error.tsx` (boundary contextual do workspace), `src/design-system/patterns/offline-banner.tsx` (detecção real `online`/`offline` do browser no `AppShell` com botão `Verificar conexão`), e `src/app/w/[workspaceId]/page.tsx` enriquecido com seção `Retomar produção` (notas e documentos recentes em paralelo leve).
  - **Motion tokens, microinterações & folha `@media print`:** escala `transitions-polish` em `src/app/globals.css` (`--duration-quick: 150ms`, `--duration-fast: 250ms`, `--ease-smooth-out`), abertura/fechamento assimétricos (`250ms`→`150ms`) + `max-h-[calc(100dvh-2rem)] overflow-y-auto` em `src/design-system/primitives/dialog.tsx`, feedback tátil sutil em `src/design-system/primitives/button.tsx`, folha `@media print` editorial complementar, e ajustes responsivos para `320px`/zoom `200%` em `canvas-flow-surface.tsx`, `vertex-rich-editor.tsx` e tabelas ProseMirror.
  - **Auditoria automatizada de bundle e refinamento:** `scripts/bundle-report.mjs` (`pnpm bundle:report`) e `tests/e2e/refinement-audit.spec.ts`.
- **Bundle Report real por rota (`pnpm bundle:report` — 50 chunks client, 0 falhas de isolamento):**
  - `/` (Landing): **39,5 KB gzip** (7 chunks — zero Three.js, Tiptap, React Flow ou R3F no bundle inicial).
  - `/entrar` e `/criar-conta`: **51,9 KB gzip** | `/workspaces`: **69,0 KB gzip** | `/w/[id]` (Overview): **71,7 KB gzip**.
  - `/w/[id]/notes`: **81,2 KB gzip** | `/w/[id]/documents`: **121,0 KB gzip** (Tiptap lazy-loaded).
  - `/w/[id]/canvas`: **76,3 KB gzip** (`@xyflow/react` lazy-loaded).
  - `/w/[id]/graph`: **232,4 KB gzip** (isolado exclusivamente em `/graph`).
- **Validações executadas (diferenciadas — Quality Gate permanente):**
  - **Executados com sucesso:**
    - `pnpm typecheck` (`tsc --noEmit`) → **PASS** (0 erros).
    - `pnpm lint` (`eslint .`) → **PASS** (0 erros, 0 warnings).
    - `pnpm test` (`vitest run`) → **PASS** (**11/11 arquivos, 38/38 testes**).
    - `pnpm build` (`next build`) → **PASS** (**44 rotas**, 0 warnings).
    - `pnpm bundle:report` → **PASS** (**0 falhas de isolamento**).
    - `PLAYWRIGHT_GPU_METAL=1 pnpm test:e2e --workers=1` → **PASS** (**14/14 testes ativos** em Desktop e Mobile contra `next start` + PostgreSQL real, incluindo `refinement-audit.spec.ts`: Hero 3D lazy + `prefers-reduced-motion`, Skip Link por teclado, Light + Dark WCAG 2.2 AA `0` violações, matriz `320`/`390`/`768`/`1024`/`1440`/`1920` + zoom `200%` com `0` overflow horizontal em todas as telas, Command Palette `⌘K` buscando nota real e navegando por teclado, e `OfflineBanner` real).
  - **Falhas:** nenhuma.
  - **Não executados / limitações externas registradas honestamente:**
    - Testes manuais em **Safari iOS físico**, **Safari macOS** e **Firefox** com **VoiceOver** real permanecem pendentes de verificação manual pelo proprietário (auditoria automatizada executada em Chromium Desktop/Mobile com `@axe-core/playwright`).
    - Asset vetorial definitivo da **Logo 02** ainda pendente de validação pelo proprietário (wordmark tipográfico provisório sinalizado mantido).

---

## Registro da Fase 4 — Content Studio & Otimizações de Performance (06/12/2026)

- **Data, fase, base:** 06/12/2026 | Fase 4 — Content Studio + Diagnóstico e Otimização de Fluidez | Base Git: `fe6a742` (`main`).
- **Dependências adicionadas (100% MIT, zero pacotes Pro/pagos):** `@tiptap/react@3.35.1`, `@tiptap/pm@3.35.1`, `@tiptap/starter-kit@3.35.1`, `@tiptap/extensions@3.35.1`, `@tiptap/extension-list@3.35.1`, `@tiptap/extension-table@3.35.1`, `@tiptap/extension-highlight@3.35.1`, `@react-pdf/renderer@4.9.2`, `@xyflow/react@13.0.3`.
- **Otimizações de performance e fluidez (causa raiz da lentidão relatada):**
  1. **Deduplicação RSC por requisição (`src/server/auth/request-context.ts`):** `getCachedSession()` e `getCachedWorkspace(workspaceId)` com `React.cache` + `import "server-only"` eliminam chamadas duplicadas de sessão e workspace entre `layout.tsx` e páginas filhas (reduzindo pela metade os round-trips sequenciais ao Neon por clique, mantendo revogação imediata de sessão).
  2. **Pool PostgreSQL aquecido (`src/server/db/client.ts`):** `idleTimeoutMillis` elevado de `10s` para `60s`, `keepAlive: true` (`10s`), `max` padrão `8` e handler `pool.on("error", ...)` evitando reconexões TLS+SCRAM a cada pausa de leitura.
  3. **Feedback imediato na navegação (`src/app/workspaces/loading.tsx`, `src/app/w/[workspaceId]/loading.tsx`):** esqueletos Editorial Precision eliminam a sensação de congelamento durante queries RSC.
  4. **Overview leve (`src/app/w/[workspaceId]/page.tsx`):** substituído snapshot completo do Graph por `COUNT(*)` paralelos para todos os 6 módulos.
  5. **Graph 3D ocioso com GPU zerada (`src/engines/spatial-3d/scene/KnowledgeUniverseScene.tsx`):** encerrado loop contínuo incondicional de 60 FPS quando em `overview` ocioso (mantendo 60 FPS reais em voos, órbita, hover, foco, caminho e warmup, e deriva suave ~5.5 FPS em `high`/`ultra` sem distorcer telemetria nem o governador adaptativo).
  6. **Carregamento sob demanda e cache de cliente:** `VertexRichEditor` (Tiptap) e `CanvasFlowSurface` (`@xyflow/react`) carregados estritamente via `next/dynamic(..., { ssr: false })`; `optimizePackageImports: ["lucide-react"]` e `serverExternalPackages: ["@react-pdf/renderer"]` em `next.config.ts`; React Query `staleTime: 30_000` com `queryClient.clear()` garantido no logout e troca de conta.
- **Arquivos e contratos criados/modificados (Fase 4):**
  - **Banco & Migration:** 7 novas tabelas em `src/server/db/schema.ts` (`notes`, `documents`, `content_versions`, `citations`, `canvases`, `canvas_elements`, `canvas_edges`) + 4 enums + FKs compostas por `workspace_id`; migration `db/migrations/0003_solid_scrambler.sql` gerada e aplicada 2× (idempotente) no Neon real (**27 tabelas** em `public`).
  - **Núcleo compartilhado (`src/modules/content-studio/`, `src/lib/local-drafts.ts`, `/api/workspaces/[workspaceId]/resources`):** sanitizador estrito ProseMirror (`prosemirror.ts`, allowlist fechada, bloqueio XSS `javascript:`/`data:`, cap `colspan`/`rowspan` `1..50`, deduplicação de marcas), sincronização de citações com integridade `valid`/`outdated`/`source_deleted` e sincronização direta de nós/arestas no Graph 3D (`content-sync.ts`), rascunhos locais particionados limpos no logout (`local-drafts.ts`), editor Tiptap v3 OSS com extensões `vertexCitation` e `vertexInternalLink`, slash menu acessível `/`, reordenação de blocos e seletores reais (`vertex-rich-editor.tsx`, `citation-link-dialogs.tsx`).
  - **Vertex Notes (`src/modules/notes/`, `/api/workspaces/[workspaceId]/notes/**`, `/w/[workspaceId]/notes`):** CRUD completo, autosave com concorrência otimista (`expectedRevision` → HTTP `409 Conflict` com UI de recuperação), checkpoints e restauração com backup automático, e ação "Criar nota" vinculada diretamente do Source Reader (`source-reader-view.tsx`) e Intelligence (`intelligence-view.tsx`).
  - **Vertex Documents (`src/modules/documents/`, `/api/workspaces/[workspaceId]/documents/**`, `/w/[workspaceId]/documents`):** editor contínuo com tabelas, outline navegável, painel de referências vivas, checkpoints, sugestões IA revisáveis em diff Aceitar/Rejeitar (`POST .../ai-suggest` com consentimento obrigatório, cota atômica, escape de prompt injection e inserção plain-text), e **exportação PDF real 100% OSS** (`tiptap-to-pdf-ast.ts`, `pdf-renderer.ts` com fontes Geist TTF + `GET .../export?format=pdf` estritamente somente leitura).
  - **Vertex Canvas (`src/modules/canvas/`, `/api/workspaces/[workspaceId]/canvases/**`, `/w/[workspaceId]/canvas`):** superfície infinita em `@xyflow/react` v13 (`changes.applyTo`), cards tipados vinculados a recursos reais do workspace (com indicador explícito quando um recurso foi removido), conectores, agrupamentos com validação anti-ciclo, persistência em lote no PostgreSQL (`expectedRevision` + `409`), viewport salvo, Undo/Redo completo (`canvas-history.ts` + `Cmd/Ctrl+Z`) e sincronização com o Graph 3D.
  - **Integridade cruzada:** `sources-service.ts` marca citações como `outdated` ao reprocessar e `source_deleted` ao excluir fonte; `graph-service.ts`, `graph-inspector.tsx` e `accessible-graph-list.tsx` resolvem e navegam nós de `note`, `document` e `canvas`; `drizzle-workspace-repository.ts` limpa integralmente todas as tabelas da Fase 4 ao excluir o workspace; Overview e Landing atualizados com os 6 módulos ativos.
- **Auditoria independente de segurança (`SENTINEL`):**
  - Revisão read-only independente sobre toda a Fase 4 identificou 3 achados ALTOS (`A-01` mutação em `GET /export`, `A-02` limpeza de `QueryClient` no logout/login + `userId` na `queryKey`, `A-03` cota diária atômica em `ai-suggest`), 3 MÉDIOS (`M-01` delimitador prompt injection + `tr.insertText` plain-text, `M-02` caps de `colspan`/`rowspan` e `styleJson`/lote, `M-03` bloqueio de `saveLocalDraft` em `401`/`403` + wipe no `finally`) e 3 BAIXOS (`B-01` limpeza/guarda de `content_versions` após delete, `B-02` não persistir `chunkId`/`sourceVersionId` não verificados, `B-03` `parseJsonBody` `400`, detecção de ciclo em grupos, `isNull(deletedAt)` + `meta` em `409`, RFC 5987/C0 em `Content-Disposition`, `server-only`, `force-dynamic`, `pool.on("error")`, `encodeURIComponent`).
  - **Todos os 9 achados foram corrigidos** e cobertos por testes de regressão automatizados. Nota de transparência: a revalidação de delta pelo subagente `SENTINEL` foi interrompida por limite temporário da API (`429 RESOURCE_EXHAUSTED`); a verificação final dos deltas foi executada diretamente pelo PRIME com evidência em testes.
- **Validações executadas (diferenciadas — Quality Gate permanente):**
  - **Executados com sucesso:**
    - `pnpm typecheck` (`tsc --noEmit`) → **PASS** (0 erros).
    - `pnpm lint` (`eslint .`) → **PASS** (0 erros, 0 warnings).
    - `pnpm test` (`vitest run`) → **PASS** (**11/11 arquivos, 38/38 testes** — incluindo sanitização ProseMirror/anti-DoS, PDF AST + RFC 5987, Canvas Undo/Redo, migrations `0000`–`0003`, conflito `409`, checkpoints/restore, invalidação explícita de citações, PDF real via `unpdf` com acentos pt-BR e `Referências`, `GET /export` somente leitura, cota atômica + anti-prompt-injection em `ai-suggest`, anti-ciclo no Canvas, Graph 3D sync, anti-IDOR e limpeza de workspace).
    - `pnpm build` (`next build`) → **PASS** (**44 rotas compiladas, 0 erros, 0 warnings**).
    - `PLAYWRIGHT_GPU_METAL=1 pnpm test:e2e --workers=1` → **PASS** (**12/12 testes executados** em Desktop `1440×900` e Mobile `390×844` contra PostgreSQL real + `next start`: `foundation.spec.ts`, `real-journey.spec.ts` e `content-studio.spec.ts` — incluindo `401` estrito nas rotas da Fase 4, criação de nota a partir do Source Reader, autosave/checkpoint/reload, 0 violações WCAG 2.2 AA via `axe-core`, exportação PDF real verificada com `unpdf`, Canvas Undo/Redo + reload e sincronização real no Graph 3D; 6 testes do harness de benchmark são opt-in por flag).
    - `PLAYWRIGHT_GPU_METAL=1 VERTEX_ENABLE_BENCHMARK_HARNESS=1 pnpm test:e2e tests/e2e/graph-benchmark.spec.ts --workers=1` → **PASS** (**5/5 testes WebGL2** em Apple M1 Metal confirmando zero regressão após otimização de GPU em repouso: Desktop 100/500/1000 nós `59.1 / 59.8 / 59.7 FPS` com `p50=16.6ms`, Mobile 100/500 `59.4 / 60.1 FPS`, estresse 10x `geometries 9→9`, `textures 17→17`).
    - `pnpm db:migrate` (2× consecutivas) no **Neon PostgreSQL real** → **PASS** (`265ms`, **27 tabelas** verificadas incluindo todas as 7 tabelas da Fase 4).
  - **Falhas:** nenhuma nos testes do projeto.
  - **Bloqueados por dependências/credenciais externas:**
    - **Google Gemini API real (`GOOGLE_GENERATIVE_AI_API_KEY`, `AI_GENERATION_MODEL`, `AI_EMBEDDING_MODEL`):** ausentes em `.env.local` (pipeline de diff IA validado integralmente na integração com provedor determinístico + degradação graciosa na UI).
    - **Vercel Blob remoto (`BLOB_READ_WRITE_TOKEN`) e Deploy/Env Vars Vercel:** não configurados localmente; upload binário validado no adaptador local privado.
    - **Revalidação de delta pelo subagente `SENTINEL`:** bloqueada por cota temporária da API (`429 RESOURCE_EXHAUSTED`), com todas as correções validadas via revisão direta e testes de regressão automatizados.
- **Decisões (ADR):** `docs/adr/0005-document-editor.md` atualizado para **Aceito**.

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
**Fase 6 — Release concluída e validada (`SENTINEL: READY` · `ORBIT: RELEASE READY`).** Parar aqui conforme governança do projeto: aguardando autorização expressa do proprietário para `git commit`/`git push` das entregas da Fase 6 (disparando o deploy final na Vercel) e, após o deploy, execução do smoke test em produção (incluindo reprocessar o PDF de 101 páginas já enviado e opcionalmente definir `VERTEX_SIGNUP_ENABLED="false"`).

---

## Template de atualização por fase
- Data, fase, commit/base (se houver):
- Arquivos e contratos modificados:
- Critérios atendidos e evidência:
- Comandos executados + resultado real:
- Limitações/pendências e decisões (ADR):
- Próxima ação autorizada:
