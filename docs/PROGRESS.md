# VERTEX — Progress Log
Atualizado em 05/12/2026 — **Fase 2 (Knowledge Core) concluída**; aguardando autorização para commit/push e Fase 3.

| Entrega | Status |
|---|---|
| Marca, slogan e direção visual | aprovados; wordmark provisório `VERTEX` em uso (SVG final Logo 02 pendente) |
| Escopo v1.1 (seis módulos) | aprovado e preservado integralmente |
| Arquitetura e Design System | especificados; ADRs 0001, 0002 e 0003 aceitos; ADRs 0004–0005 prontos |
| Creative Engineering Blueprint (Graph 3D Nível 3) | especificado + ADR-0004 validado; implementação na Fase 3 |
| **Fase 0 — Blueprint & Validation** | **concluída em 05/12/2026** |
| **Fase 1 — Foundation** | **concluída em 05/12/2026 (commit `b5453c3` enviado ao GitHub)** |
| **Fase 2 — Knowledge Core** | **concluída em 05/12/2026 (todos os gates verdes)** |
| Fases 3–6 | pendentes (aguardando autorização explícita) |

---

## Registro da Fase 2 — Knowledge Core

- **Data, fase, commit/base:** 05/12/2026 | Fase 2 — Knowledge Core | Base: `b5453c3` (`main`); alterações locais prontas aguardando autorização de commit em português simples.
- **Dependências adicionadas (estritamente Fase 2):** `@vercel/blob@2.9.0`, `unpdf@2.2.3`, `pdfjs-dist@6.5.438`, `ai@7.1.0`, `@ai-sdk/google@4.0.132`.
- **Arquivos e contratos modificados/criados:**
  - Banco & Migration: `src/server/db/schema.ts` expandido (19 tabelas com FKs compostas `(workspace_id, id)`, `source_chunks` com índice GIN FTS `portuguese`, `chunk_embeddings` com `vector(768)` `pgvector`, `processing_jobs`, `workspace_ai_settings`, `conversations`, `messages`, `usage_metrics`, `ai_response_cache`, `knowledge_nodes`, `knowledge_edges`); migration gerada em `db/migrations/0001_fresh_arachne.sql` (com `CREATE EXTENSION IF NOT EXISTS vector`).
  - Storage privado & Segurança: `src/server/storage/private-blob.ts` (`VercelBlobPrivateStorage` com `access: 'private'`, `LocalFilesystemPrivateStorage` restrito a dev local, `MemoryPrivateBlobStorage` para testes), `src/server/security/workspace-guard.ts`.
  - Módulo **Vertex Sources** (`src/modules/sources/`): validação de arquivos/magic bytes/quarentena (`domain/file-validation.ts`), limites configuráveis (`domain/limits.ts`), chunker determinístico pt-BR (`domain/chunker.ts`), extrator PDF `unpdf` com detecção `needs_ocr` e limite de 100 páginas (`infrastructure/pdf-extractor.ts`), pipeline de jobs persistentes com lease/retomada/retry idempotente/exclusão completa (`application/sources-service.ts`), UI biblioteca (`ui/sources-view.tsx`) e Source Reader com `pdfjs-dist` v6 lazy-loaded + âncoras (`ui/pdf-canvas-viewer.tsx`, `ui/source-reader-view.tsx`).
  - Módulo **Vertex Intelligence** (`src/modules/intelligence/` + `src/server/ai/provider.ts`): adaptador desacoplado Gemini via AI SDK v7 (`createGoogleGenerativeAI` sem modelos hardcoded), busca híbrida FTS `portuguese` + `pgvector` + RRF (`application/retrieval.ts`, `domain/evidence.ts`), prompt anti-injection + validação server-side anti-citação-forjada, consentimento explícito/revogável, cota diária atômica (`20/dia`), cache privado escopado e streaming cancelável (`application/intelligence-service.ts`), UI completa (`ui/intelligence-view.tsx`).
  - Rotas API & Páginas: `/api/workspaces/[workspaceId]/sources/**` (lista, texto colado, `upload-token`, `upload`, `confirm`, `process`, `content` com `HTTP Range` privado, `DELETE`), `/api/workspaces/[workspaceId]/search`, `/api/workspaces/[workspaceId]/ai-settings`, `/api/workspaces/[workspaceId]/intelligence/chat`; páginas `/w/[workspaceId]/sources`, `/w/[workspaceId]/sources/[sourceId]`, `/w/[workspaceId]/intelligence`, além de atualização de `/w/[workspaceId]` (Overview) e `/w/[workspaceId]/settings` (privacidade e consentimento IA reais).
  - Testes: `tests/unit/sources-and-evidence.test.ts`, `tests/integration/knowledge-core.test.ts`, atualização de `tests/integration/migrations.test.ts` (com `pgvector`), `tests/integration/workspace-isolation.test.ts` e `tests/e2e/foundation.spec.ts`.
- **Critérios atendidos e evidência:**
  - Fluxo completo PDF real → upload privado → quarentena/magic bytes → extração `unpdf` → chunking determinístico → FTS `portuguese` → `knowledge_nodes` → reprocessamento idempotente → exclusão com limpeza de blob/chunks/cache testado em PostgreSQL + `pgvector` reais.
  - Detecção explícita de PDF escaneado (`needs_ocr`) e bloqueio/remoção imediata de executável `MZ` disfarçado em quarentena verificados.
  - Isolamento multi-workspace no retrieval, consentimento obrigatório (`403`), busca híbrida `pgvector` (`modeUsed: "hybrid"`), citação verificada + remoção de citação forjada (`droppedInvalidCitations: 1`), cache privado, cota diária atômica (`429`) e recusa sem evidência (`insufficient_evidence`) verificados.
  - Fallback sem IA: busca FTS local e leitura/organização operam 100% sem chave Gemini.
- **Comandos executados + resultado real:**
  - `pnpm db:generate` → **OK** (`db/migrations/0001_fresh_arachne.sql` gerada, 19 tabelas).
  - `pnpm lint` → **OK** (0 erros, 0 warnings).
  - `pnpm typecheck` → **OK** (`tsc --noEmit` — 0 erros).
  - `pnpm test` → **OK** (**6/6 arquivos, 21/21 testes passando** — 14 unit + 7 integration em PostgreSQL + `pgvector` reais via PGlite).
  - `pnpm build` → **OK** (Next.js 16.5.0 Turbopack — **27 rotas compiladas, 0 warnings**).
  - `pnpm test:e2e` → **OK** (**8/8 testes Playwright passando** em Desktop 1440×900 e Mobile 390×844, incluindo `@axe-core/playwright` 0 violações e bloqueio de rotas scoped sem sessão).
- **Limitações/pendências e decisões (ADRs):**
  - ADRs `0002` e `0003` atualizados para `Aceito`.
  - **Teste real opt-in contra Google Gemini API e Vercel Blob:** pendente de configuração local de `.env.local` pelo proprietário (`DATABASE_URL`, `BETTER_AUTH_SECRET`, e opcionalmente `BLOB_READ_WRITE_TOKEN`, `GOOGLE_GENERATIVE_AI_API_KEY`, `AI_GENERATION_MODEL`, `AI_EMBEDDING_MODEL`).
  - Sem antivírus server-side no tier gratuito — limitação exibida explicitamente na UI de upload.
  - Logo 02 (asset vetorial oficial) segue pendente (wordmark provisório em uso).

---

## Histórico anterior resumido

- **Fase 0 — Blueprint & Validation (05/12/2026):** Concluída. Auditoria de ambiente/versões/licenças/quotas, ADRs `0001`–`0005` e revisão do `ROADMAP.md`.
- **Fase 1 — Foundation (05/12/2026):** Concluída e enviada ao GitHub (`b5453c3`). Scaffold Next.js 16 + React 19 + TS strict + Tailwind v4, Design System Editorial Precision, Better Auth, CRUD de Workspaces com isolamento anti-IDOR, App Shell responsivo, CI e gates verdes.

---

## Próxima ação autorizada
**Fase 2 encerrada.** Aguardando revisão do proprietário, autorização para commit/push em português simples (ex.: `Fase 2: adiciona fontes privadas, leitor PDF e pesquisa com citacoes`) e autorização explícita para iniciar a **Fase 3 — Spatial Intelligence (Vertex Graph 3D nativo Nível 3)**.

---

## Template de atualização por fase
- Data, fase, commit/base (se houver):
- Arquivos e contratos modificados:
- Critérios atendidos e evidência:
- Comandos executados + resultado real:
- Limitações/pendências e decisões (ADR):
- Próxima ação autorizada:
