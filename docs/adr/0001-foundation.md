# ADR-0001: Fundação Arquitetural, Versões Estáveis, Licenças e Quotas

- **Status:** Aceito (validado na Fase 1 em 05/12/2026; dependências das Fases 2–4 seguem pendentes de instalação incremental)
- **Data:** 2026-12-05
- **Escopo:** Fundação do monólito modular VERTEX, toolchain, compatibilidade de dependências, licenciamento e limites operacionais (R$ 0 alvo).

> **Atualização Fase 1 (05/12/2026):** Versões travadas no `pnpm-lock.yaml` (`pnpm@12.26.0`): `next@16.5.0`, `react@19.3.1`, `typescript@5.9.3`, `tailwindcss@4.3.5`, `drizzle-orm@0.45.4`, `drizzle-kit@0.31.11`, `better-auth@1.7.29`, `@neondatabase/serverless@1.2.2`, `pg@8.23.1`, `geist@1.9.2`, `motion@12.43.0`, `zustand@5.1.0`, `@tanstack/react-query@5.108.4`, `zod@4.6.7`, `vitest@3.2.7`, `@playwright/test@1.65.2`, `@axe-core/playwright@4.14.1` e `@electric-sql/pglite@0.3.16` (exclusivamente em `devDependencies` para testes de integração PostgreSQL descartáveis em memória, sem Docker). Kits promovidos para a raiz do workspace e Git inicializado (sem commit).

---

## 1. Contexto

O VERTEX é um workspace pessoal, solo e não comercial de pesquisa e produção intelectual com seis módulos integrados (`Sources`, `Intelligence`, `Graph`, `Notes`, `Documents`, `Canvas`), identidade *Editorial Precision* e requisito obrigatório de *Creative Engineering Nível 3* (Graph 3D nativo). O orçamento operacional alvo é **R$ 0/mês**, sem serviços pagos, fallback pago ou dependências comerciais ocultas.

Durante a auditoria da Fase 0 no workspace `/Users/joaopaulo/Projetos Faculdade/Vertex`, constatou-se:
- **Estrutura atual:** Os documentos do kit residem na subpasta `VERTEX_Kit_Antigravity/` (ainda não promovidos para a raiz do workspace). Não há `.git`, `package.json` ou scaffold inicial.
- **Ambiente local auditado:** macOS 27.2.1, **Apple M1 (8 GB RAM)**, `git 2.54.0`, `node v26.13.0` (via NVM), `npm 11.20.0`.
- **Lacunas locais detectadas:** `pnpm`, `docker` e `psql` não estão disponíveis no `PATH` atual.

---

## 2. Decisão Arquitetural

### 2.1 Estilo e Fronteiras
Adotar **monólito modular** em Next.js App Router + TypeScript `strict`, respeitando rigorosamente o isolamento por módulo em `src/modules/{sources,intelligence,graph,notes,documents,canvas}/{domain,application,infrastructure,ui}`, motor 3D isolado em `src/engines/spatial-3d/`, infraestrutura server-only em `src/server/{auth,db,storage,jobs,ai,security}` e design system em `src/design-system/`.
- UI **nunca** importa DB, clientes de storage, segredos ou SDK de IA diretamente.
- Route Handlers e casos de uso exigem autenticação, validação de vínculo do usuário ao `workspace_id`, validação Zod e retorno de DTO mínimo.
- PostgreSQL (Neon + Drizzle + `pgvector`) é a fonte única da verdade, com FKs compostas `(workspace_id, id)` para impedir vazamento entre workspaces (IDOR).

### 2.2 Matriz de Versões Estáveis Propostas e Peer Dependencies
Todas as versões abaixo refletem trilhas estáveis verificadas em documentação/registro em 05/12/2026. A resolução exata do lockfile (`pnpm-lock.yaml`) será confirmada e travada apenas na Fase 1 (instalação incremental por fase, não tudo de uma vez):

| Camada | Pacote | Trilha Estável Proposta | Licença | Fase de Instalação | Observações de Compatibilidade |
|---|---|---|---|---|---|
| Runtime | Node.js | `26.x` (padrão GA na Vercel; `24.x`/`22.x` também suportadas) | MIT | Fase 1 | Máquina local já está em `v26.13.0`; declarar `"engines": { "node": "26.x" }` no `package.json`. |
| Gerenciador | `pnpm` | `10.x` (estável) | MIT | Pré-Fase 1 | **Pendente instalação local** pelo proprietário antes da Fase 1. |
| Framework | `next` + `react` + `react-dom` | `next@^16.5` + `react@^19` | MIT | Fase 1 | Next.js 16 + React 19 exige ecossistema R3F v9 / Drei v10 / `@react-pdf/renderer` v4.1+. |
| Linguagem | `typescript` | `^5.x` (estável) | Apache-2.0 | Fase 1 | `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes` conforme ergonomia. |
| Estilização | `tailwindcss` + `@tailwindcss/postcss` | `^4.3` | MIT | Fase 1 | Configuração CSS-first via `@import "tailwindcss";` e tokens semânticos em CSS custom properties. |
| UI / Fontes | Radix UI (`radix-ui` / `@radix-ui/*`), `lucide-react`, `geist` | estável | MIT / ISC / SIL OFL | Fase 1 | Fontes Geist e Geist Mono empacotadas localmente (sem dependência bloqueante de CDN externa). |
| Estado / Validação | `zustand`, `@tanstack/react-query`, `zod` | estável | MIT | Fase 1 | Zustand apenas para estado discreto de UI; TanStack Query para cache/sincronização remota. |
| Banco / ORM | `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless` (ou `pg` local) | `drizzle-orm@^0.45` (estável; evitar 1.0 RC) | Apache-2.0 / MIT | Fase 1 | Evitar prereleases (`1.0 RC`) sem ADR dedicada. |
| Autenticação | `better-auth` | `^1.7` | MIT | Fase 1 | Adaptador Drizzle para PostgreSQL (`provider: "pg"`), cookies `HttpOnly/Secure/SameSite`. |
| Storage Privado | `@vercel/blob` | estável (suporte `access: 'private'`) | Apache-2.0 | Fase 2 | Detalhado na [ADR-0002](0002-source-processing.md). |
| PDF Parser / Reader | `unpdf` (server) + `pdfjs-dist` (client reader) | estável | MIT / Apache-2.0 | Fase 2 | Detalhado na [ADR-0002](0002-source-processing.md). |
| IA / RAG | `ai`, `@ai-sdk/google` | `ai@^7.1` + `@ai-sdk/google` compatível | Apache-2.0 | Fase 2 | Validar breaking changes da v7 na documentação oficial instalada; ver [ADR-0003](0003-ai-privacy-and-budget.md). |
| Motion UI / 3D | `motion`, `gsap` | estável | MIT (`motion`) / Standard No-Charge (`gsap`) | Fase 1 (`motion`) / Fase 3 (`gsap`) | **Atenção à licença GSAP** (ver seção 2.3). |
| Motor 3D | `three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`, `d3-force-3d` | R3F `^9`, Drei `^10`, Postprocessing `^3`, `d3-force-3d@^3.0.6` | MIT | Fase 3 | Travar versão exata de `three` para evitar drift com `postprocessing`; ver [ADR-0004](0004-graph-engine.md). |
| Editores / PDF Export | `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@react-pdf/renderer` | Tiptap `^3.x`, `@react-pdf/renderer@^4.1` | MIT | Fase 4 | Zero extensões Tiptap Pro/Cloud; ver [ADR-0005](0005-document-editor.md). |
| Canvas | `@xyflow/react` | `^12.x` ou `^13.x` (validar peer deps com React 19 na Fase 4) | MIT | Fase 4 | Estreitamente OSS (MIT); zero exemplos/código Pro. |
| Qualidade | `vitest`, `@playwright/test`, `@axe-core/playwright`, `eslint`, `prettier` | `vitest@^5.1`, estáveis | MIT / Apache-2.0 / MPL-2.0 | Fase 1 | Gate obrigatório `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` + `pnpm test:e2e`. |

### 2.3 Auditoria de Licenças Críticas
- **GSAP (Webflow Standard "No Charge" License):** Desde a aquisição pela Webflow, o core do GSAP e seus plugins anteriormente pagos são gratuitos (inclusive para uso comercial). **Não é licença MIT/OSI:** proíbe explicitamente usar o GSAP para construir um editor/ferramenta visual no-code concorrente do Webflow para criação de animações. O VERTEX utiliza GSAP exclusivamente para coreografia de câmera 3D e transições autorais — uso totalmente compatível com a licença.
- **Tiptap OSS:** Apenas pacotes sob licença MIT (`@tiptap/*` open source). Nenhuma extensão comercial/Pro ou serviço Tiptap Cloud será instalado ou referenciado.
- **React Flow (`@xyflow/react`):** Biblioteca core sob licença MIT. Nenhum exemplo ou pacote Pro será utilizado.

### 2.4 Quotas Oficiais de Plataforma vs. Limites Conservadores de Produto
Para evitar surpresas de bloqueio ou cobrança, separamos explicitamente **quotas oficiais dos provedores** (verificadas em 05/12/2026 — sujeitas a revisão no painel da conta do proprietário antes do deploy) dos **limites de produto** configurados no VERTEX:

| Provedor / Recurso | Quota Oficial Free / Hobby (verificada em 05/12/2026) | Risco Operacional | Limite Conservador do Produto VERTEX (configurável) |
|---|---|---|---|
| **Vercel Hobby** (pessoal, não comercial) | Uso estritamente pessoal/não comercial; Function max duration **300s**; Request body limit **4.5 MB**; Bundle unzipped **250 MB** (Node.js); Cron legado **1x/dia** (Schedules beta min **15 min** com jitter); sem overage pago (hard stop). | Estouro de 4.5 MB em upload direto para API; estouro de 250 MB se incluir Chromium/Puppeteer; timeouts em PDFs gigantes. | Upload via client token direto para Blob privado; sem Chromium em serverless; jobs em etapas curtas e retomáveis (ver ADR-0002). |
| **Vercel Blob (Hobby)** | **~1 GB** storage, **~10 GB/mês** data transfer, hard stop/suspensão ao exceder; Private Storage cobra **double transfer leg** (Store→Function + Function→Browser) em cache miss. | Esgotamento rápido de transferência se PDFs pesados forem baixados integralmente a cada abertura. | **100 MB** total por usuário; **25 MB** por fonte (ajustável após teste); streaming parcial/Range e headers privados no leitor. |
| **Neon Free** | **$0/mês**, sem cartão, hard cap sem overage; **1 GB** storage por projeto (20 GB conta), **100 CU-hours/mês** (autoscale até 2 CU), **scale-to-zero após 5 min**, **10 branches/projeto**, **5 GB** egress/mês, `pgvector` incluso sem custo extra. | Cold start após 5 min de inatividade; crescimento de storage com vetores de 3072 dims ou snapshots excessivos. | Embeddings em **768 ou 1536 dims** (MRL); retenção controlada de `content_versions`; timeout tolerante a cold start; branch de teste isolada ou Postgres local descartável. |
| **Gemini API Free Tier** | Sem cartão; RPM/TPM/RPD fixos por projeto (variáveis por modelo; confirmar em Google AI Studio); **dados podem ser revisados por humanos e usados para treinar modelos**; modelos Pro/flagship são pagos. | Privacidade em documentos sensíveis; descontinuação rápida de modelos (`text-embedding-004` e `gemini-2.5-flash` já descontinuados). | **20 perguntas IA/dia** por usuário; **10k tokens** de contexto; consentimento explícito e revogável; IDs via env vars; FTS sempre funcional sem IA (ver ADR-0003). |

---

## 3. Riscos, Pendências e Decisões Abertas para Pré-Fase 1

1. **Posição dos arquivos no repositório:** Os arquivos do kit estão em `VERTEX_Kit_Antigravity/`. Recomenda-se confirmar antes da Fase 1 se a raiz do projeto será `/Users/joaopaulo/Projetos Faculdade/Vertex` (promovendo o conteúdo do kit para a raiz e inicializando Git) ou outro diretório.
2. **Toolchain local ausente:** Instalar `pnpm` antes da Fase 1. Para testes de integração de banco na Fase 1+, decidir entre instalar PostgreSQL/Docker localmente ou usar uma **branch de teste descartável do Neon Free** (nunca produção).
3. **Asset vetorial da marca (Logo 02):** Ainda pendente de validação pelo proprietário. Até o fornecimento do SVG aprovado, a Fase 1 usará wordmark tipográfico provisório `VERTEX` claramente sinalizado no `PROGRESS.md`.
4. **Conferência real de peer dependencies:** A compatibilidade exata entre `next@16`, `react@19`, `@react-three/fiber@9`, `@react-three/drei@10`, `@react-three/postprocessing@3`, `@tiptap/react@3`, `@xyflow/react@12/13` e `@react-pdf/renderer@4.1+` será confirmada no lockfile em cada fase correspondente (instalação incremental, sem pacotes prematuros).

---

## 4. Consequências

- **Positivas:** Base moderna e 100% aderente ao orçamento R$ 0, sem lock-in em extensões pagas, com Node 26 já alinhado entre local e Vercel.
- **Trade-offs:** Necessidade de disciplina rigorosa com limites de transferência privada do Blob, cold starts do Neon Free e política de privacidade do Gemini Free Tier.
