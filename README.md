# VERTEX — Onde tudo converge.

Workspace pessoal de pesquisa e produção intelectual em português brasileiro, com direção visual **Editorial Precision — Swiss Tech + Ambient Precision**, foco em evidência verificável, universo espacial 3D nativo e arquitetura de custo operacional alvo **R\$ 0** (uso pessoal não comercial).

---

## Módulos (Escopo V1.1 completo)

1. **Vertex Sources** — Importação privada de PDFs textuais (até **25 MB** e **200 páginas**), Markdown, TXT e texto colado; quarentena com validação de assinatura binária (*magic bytes*), pipeline persistente e retomável (`validate → extract → chunk → index_fts → embed`), leitor PDF via `pdfjs-dist` (sem execução de scripts/XFA) e navegação por trechos ancorados.
2. **Vertex Intelligence** — Busca textual FTS em português (sempre operacional, sem depender de chave de IA), busca híbrida opcional com `pgvector`, streaming com citações verificadas pelo servidor, consentimento explícito/revogável para Google Gemini Free Tier, recusa explícita sem evidência e criação direta de notas vinculadas.
3. **Vertex Graph (3D WebGL2)** — Universo de conhecimento tridimensional nativo com Three.js + React Three Fiber + Drei + GSAP + Web Worker (`d3-force-3d`), shaders GLSL autorais (Fresnel dual-lobe, pacotes luminosos em arestas, membranas de clusters, atmosfera Midnight-Steel-Aurora), foco cinematográfico cancelável, zoom semântico com histerese, modos *Universo / Clusters / Foco / Caminho (BFS)*, governador adaptativo de qualidade e lista acessível completa sem GPU.
4. **Vertex Notes** — Editor em blocos (Tiptap v3 OSS), slash menu `/`, links internos tipados, citações versionadas com detecção de fonte desatualizada/removida, autosave com concorrência otimista (`expectedRevision` / HTTP `409`) e checkpoints restauráveis.
5. **Vertex Documents** — Escrita editorial contínua com tabelas, sumário automático navegável, painel de referências vivas, sugestões de revisão IA em diff Aceitar/Rejeitar e exportação **PDF real 100% OSS** (`@react-pdf/renderer` + fontes Geist).
6. **Vertex Canvas** — Superfície espacial infinita (`@xyflow/react` OSS) com cards vinculados a recursos reais do workspace, conectores, agrupamentos com proteção anti-ciclo, Undo/Redo, persistência em lote no PostgreSQL e sincronização com o Graph 3D.

---

## Stack & Custos (R\$ 0 alvo)

- **Aplicação:** Next.js 16 (App Router / Turbopack), React 19, TypeScript strict, Tailwind CSS v4, Geist / Geist Mono, Radix UI, Motion, GSAP.
- **Banco de Dados:** PostgreSQL com `pgvector` (Neon Free Tier) + Drizzle ORM + migrations versionadas em `db/migrations/`.
- **Autenticação:** Better Auth (sessões reais em PostgreSQL, cookies `HttpOnly` / `SameSite=Lax` / `Secure` em produção, proteção CSRF por `Origin` e isolamento estrito por `workspace_id`).
- **Armazenamento Privado:** Vercel Blob (**Private Store**) em produção (`BLOB_READ_WRITE_TOKEN` até 25 MB via client upload ou `BLOB_STORE_ID` OIDC até 4 MB); adaptador privado local `.local-blobs` em `localhost`.
- **IA (opcional):** Google Gemini Free Tier via AI SDK (`@ai-sdk/google`). Sem chaves configuradas, todos os demais fluxos (Sources, FTS, Graph 3D, Notes, Documents/PDF e Canvas) permanecem 100% funcionais.
- **Quotas conservadoras de produto** (`src/modules/sources/domain/limits.ts`): `25 MB` / fonte, `200` páginas / PDF, `100 MB` / usuário, `3` jobs concorrentes / workspace, `20` perguntas IA / dia / usuário, `500` chunks de embedding / dia / workspace.

---

## Setup Local Reproduzível

### Pré-requisitos
- Node.js `>= 22` (CI em Node `26`) e `pnpm` (`>= 10` / CI `12`).
- Banco PostgreSQL acessível com extensão `pgvector` (ex.: Neon Free Tier).

### 1. Instalar dependências
```bash
pnpm install --frozen-lockfile
```

### 2. Configurar variáveis de ambiente
Copie `.env.example` para `.env.local` e preencha os valores reais (**nunca commite `.env.local`**):

```bash
cp .env.example .env.local
```

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | Sim | Connection string PostgreSQL (pooled no Neon) |
| `DATABASE_URL_UNPOOLED` | Recomendada | Connection string direta para `pnpm db:migrate` no Neon |
| `BETTER_AUTH_SECRET` | Sim | Segredo aleatório `>= 32` caracteres (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | Sim | URL canônica (`http://localhost:3000` local; URL pública na Vercel) |
| `VERTEX_SIGNUP_ENABLED` | Opcional | Defina `"false"` após criar sua conta pessoal em produção para fechar novos cadastros |
| `BLOB_READ_WRITE_TOKEN` | Produção (PDFs) | Token do **Vercel Blob Private Store** (libera upload direto até 25 MB; em `localhost` usa `.local-blobs` automaticamente) |
| `BLOB_STORE_ID` | Alternativa OIDC | Injetado pela Vercel em lojas Blob OIDC (upload servidor até 4 MB) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Opcional | Chave Google AI Studio (Free Tier) para Vertex Intelligence |
| `AI_GENERATION_MODEL` | Opcional | ID do modelo de geração validado na conta Gemini Free |
| `AI_EMBEDDING_MODEL` | Opcional | ID do modelo de embeddings (dimensão `768`) |
| `AI_EMBEDDING_DIMENSIONS` | Opcional | Padrão `768` (deve corresponder ao `vector(768)` do schema) |

### 3. Aplicar migrations (não destrutivas e idempotentes)
```bash
pnpm db:migrate
```

### 4. Iniciar em desenvolvimento ou produção local
```bash
# Desenvolvimento (Turbopack)
pnpm dev

# Produção local
pnpm build && pnpm start
```

---

## Scripts e Validação

| Comando | Finalidade |
|---|---|
| `pnpm lint` | ESLint (zero warnings) |
| `pnpm typecheck` | TypeScript strict (`tsc --noEmit`) |
| `pnpm test` | Testes unitários + integração em PostgreSQL real descartável (PGlite + `pgvector`) |
| `pnpm build` | Build de produção Next.js |
| `pnpm bundle:report` | Relatório de isolamento de bundles por rota (garante 3D/Tiptap/Canvas isolados) |
| `pnpm test:e2e` | Suíte Playwright E2E contra `next start` + PostgreSQL TCP de testes |
| `PLAYWRIGHT_GPU_METAL=1 VERTEX_ENABLE_BENCHMARK_HARNESS=1 pnpm test:e2e tests/e2e/graph-benchmark.spec.ts --workers=1` | Benchmarks determinísticos 100/500/1000 nós + aceitação 3D + estresse 10× |
| `pnpm audit --prod --audit-level=high` | Auditoria de vulnerabilidades em dependências de produção |

---

## Deploy na Vercel & Rollback

### Checklist de Deploy (Vercel Hobby)
1. Conectar o repositório Git na Vercel e configurar em **Settings → Environment Variables** (`Production` e `Preview`): `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`.
2. Criar em **Storage → Create Database → Blob** uma loja com acesso **Private** e conectá-la ao projeto (verificando `BLOB_READ_WRITE_TOKEN`).
3. Executar `pnpm db:migrate` contra o banco Neon de destino antes de promover o deploy (as migrations em `db/migrations/` são aditivas e idempotentes).
4. Validar `GET /api/health` (`200 OK`, `{ status: "ok", databaseReachable: true }`), cadastro/login, criação de workspace, upload de PDF e Graph 3D.

### Plano de Rollback Seguro
- **Aplicação (Vercel):** em **Deployments**, selecionar o deployment anterior estável e acionar **Instant Rollback** (reverte código imediatamente sem perder dados do usuário).
- **Banco de Dados (Neon):** nunca executar `DROP`/`TRUNCATE` em produção; todas as migrations `0000`–`0003` são puramente aditivas e retrocompatíveis. Em incidente grave de dados, restaurar via **Neon Point-in-Time Restore (branch recovery)** antes de alterar o branch principal.
- **IA externa:** revogar o consentimento nas Configurações do workspace ou remover `GOOGLE_GENERATIVE_AI_API_KEY` na Vercel interrompe imediatamente novas chamadas mantendo FTS, leitura, edição, Canvas e Graph operacionais.

---

## Limitações Conhecidas & Pendências Registradas

- **Asset vetorial definitivo da Logo 02:** pendente de fornecimento/validação pelo proprietário; lockup geométrico aberto provisório mantido e documentado em `docs/DESIGN_SYSTEM.md` e `docs/PROGRESS.md`.
- **PDFs escaneados (sem camada de texto):** detectados honestamente como `needs_ocr` (OCR não incluído na V1).
- **Antivírus em servidor:** não incluído no plano gratuito R\$ 0; mitigado por quarentena lógica, verificação de *magic bytes*, bloqueio de executáveis, `pdfjs-dist` com `enableXfa: false`, CSP restritiva e aviso explícito na tela de importação.
- **Testes manuais em dispositivos físicos:** automação completa executada em Chromium Desktop/Mobile com Apple M1 Metal e `@axe-core/playwright`; verificação manual em Safari iOS/macOS, Firefox e VoiceOver permanece registrada no relatório de release (`docs/PROGRESS.md`).
