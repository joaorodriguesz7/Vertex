# VERTEX — Architecture Blueprint v1.0
## Decisões e fronteiras
Monólito modular, Next.js App Router, React, TS strict, Node LTS compatível, pnpm lockfile. Tailwind v4, Radix, Lucide, Geist, Motion/GSAP, Zustand para UI local, TanStack Query para estado remoto onde necessário. Neon Postgres + Drizzle + pgvector, Better Auth, Vercel Blob privado, AI SDK com adaptador Gemini, PDF.js (parser/reader validados), Mammoth para DOCX quando ativado, Tiptap/ProseMirror OSS, React Flow OSS. Three.js/R3F conforme blueprint gráfico. Vitest, Playwright, axe, ESLint/Prettier, GitHub Actions. Fixar versões estáveis e compatíveis; não usar prerelease sem ADR e aprovação. Verificar termos e licenças de TODAS dependências, inclusive GSAP, plugins e assets. Não usar extensões pagas de Tiptap ou exemplos Pro de React Flow. Não fixar IDs de modelo sem confirmar disponibilidade da conta e quota. Sem serviços pagos ou deploy automático sem autorização.

## Estrutura recomendada
```
src/app/                       # rotas, layouts, handlers
src/modules/{sources,intelligence,graph,notes,documents,canvas}/
  domain/                       # regras, tipos sem dependência UI/DB
  application/                  # casos de uso
  infrastructure/               # repositórios/adaptadores server-only
  ui/                           # componentes da feature
src/design-system/              # tokens, primitives, patterns
src/engines/spatial-3d/          # scene, camera, layout, shaders, quality
src/server/{auth,db,storage,jobs,ai,security}/
src/lib/                        # helpers compartilhados pequenos
src/workers/                    # workers de browser (não daemon em Vercel)
db/migrations/
tests/{unit,integration,e2e,fixtures}/
docs/adr/
```
UI não acessa DB, chaves ou SDK de IA diretamente. Route handlers usam sessão, autorização, Zod, casos de uso; servidor só retorna DTO mínimo. Server Components para shell/read, client components para editor/graph/canvas e interação. Evitar duplicação de cache e estado. Não usar abstrações vazias ou microserviços. ADR para decisões significativas; preservar interfaces de adapters.

## Dados e integridade
UUIDs, timestamps UTC, migrations versionadas. Isolamento por workspace em todas as entidades; FKs compostas (workspace_id,id) para impedir referências cruzadas. Unique e checks conforme domínio. Índices `(workspace_id, updated_at)`, status de jobs e FTS; ANN somente após benchmark com filtro de workspace, começar busca exata quando corpus pequeno. Transações para alterações de recursos e vínculos; deleção com tombstone, fila de limpeza e política explícita de cascata. Não guardar blobs no Postgres.
| Entidade | Campos/constraints essenciais |
|---|---|
| users/sessions/accounts | schema gerado e migrado conforme Better Auth |
| workspaces/members | owner, role owner/editor/viewer (sem convite obrigatório V1), unique workspace+user |
| sources/source_versions | type, title, MIME, size, SHA256 por workspace, private blob key, status, version, parserVersion, metadata |
| source_chunks | source_version, page/section, offsets, normalized text, ordinal, contentHash, tsvector; índice workspace |
| embeddings | chunk, provider/model/version/dimension, vector; unique por versão; não misturar dimensões/modelos |
| concepts | normalized label, description, provenance, workspace scoped unique |
| knowledge_nodes/edges | tipo, resource reference validada, from/to, relation kind, origin, status proposed/confirmed/rejected, evidências; não cruzar workspace |
| notes/documents | título, schemaVersion, editor JSON, revision, updatedBy; separar notas e docs ou tabela content com discriminante validado |
| content_versions | snapshot, revision, parentRevision, timestamp; política de retenção |
| citations | source_version, chunk, page/offset, quoteHash; invalidar/mostrar desatualizado após exclusão/reprocessamento |
| canvases/canvas_elements/edges | revision, viewport, posição, tipo, referências reais, conectores; persistir batch |
| conversations/messages | selected sources, role, parts, status, evidence mapping, model metadata; sem log de prompts bruto |
| processing_jobs | source version, etapa, status, attempts, lease_until, next_run_at, idempotency_key, sanitized_error |
| usage_metrics/audit_logs | bucket de quota por user/workspace e período, contadores, ação e resource id; não incluir conteúdo sensível |

Relações polimórficas não podem aceitar IDs arbitrários: usar supertipo de resource ou FKs tipadas com CHECK e transação. Preservar evidência versionada; deletar referência gera estado explícito, nunca apontar silenciosamente para outro trecho. Autosave com revisão otimista (`expectedRevision`); 409 com recuperação/diff, nunca last-write-wins silencioso. Agrupar patches e salvar após debounce ~700ms; flush best effort e rascunho local por usuário quando permitido; limpar no logout. Histórico com snapshots por checkpoints, não a cada tecla.

## API / casos de uso (contratos conceituais)
`/api/workspaces`, `/api/workspaces/:id/sources`, `/sources/:id/upload-token`, `/sources/:id/content`, `/sources/:id/process`, `/jobs/:id`, `/graph`, `/graph/edges`, `/notes`, `/documents`, `/documents/:id/export`, `/canvases`, `/intelligence/chat`, `/search` sob escopo de workspace. Confirmar path final em ADR. IDs opacos, paginação cursor, body limites, `requestId`, erros tipados 400/401/403 ou 404/409/413/429/503, sem stack trace. Streaming chat com abort; validar cada mensagem, sessão e fontes. API de download com auth e Range se leitor demandar; cache privado/no-store conforme sensibilidade, nunca cache compartilhado. Nunca confiar em workspace vindo do cliente sem validar membro.

## Ingestão e recuperação
1. Reservar source/version com quota transacional; token de upload curto e restrito a path, tamanho e MIME. Enviar direto ao Blob privado somente se suportado pelo SDK/fluxo verificado; caso contrário usar rota autenticada com limite real de payload e arquivos menores. Confirmar callback autenticado, tamanho e magic bytes; não confiar em nome. Armazenar em quarentena lógica até validação; rejeitar executáveis, PDF criptografado ou inválido com mensagem. Nada público.
2. Job idempotente por versão e etapa: queued → extracting → chunking → indexing → ready; `failed`, `needs_ocr`, `cancelled` explícitos. Persistir leases e progresso em DB; retry exponencial com teto e limite de tentativas. Worker local para desenvolvimento; em Vercel usar invocações curtas autenticadas com processamento limitado por tempo, disparadas após upload e por polling de UI enquanto aberto, retomáveis ao reabrir; cron gratuito somente se frequência/limites verificadas. Não prometer execução contínua sem executor durável; se sessão fechar, apresentar retomada pendente. Não depender de setTimeout em função serverless. Usar transação/lock com SKIP LOCKED ou compare-and-swap para evitar duplicidade.
3. PDF.js validar extração de texto e páginas no runtime instalado; preservar páginas/offsets e, quando possível, mapeamento geométrico. Sem texto: needs_ocr, não inventar conteúdo. Markdown/TXT normalizar Unicode e preservar linha/seção. DOCX/PPTX/URL/YouTube só após gates de parser/licença/SSRF e disponibilidade. HTML sanitizado, sem scripts; URL fetch com allowlist de esquemas http/https, bloquear redes privadas, loopback, metadata endpoints, redirecionamentos e DNS rebinding; limitar download e tempo. Não contornar paywall/DRM.
4. Chunk por parágrafo/seção com janela inicial 500–800 tokens e overlap ~80–120, preservando limites de página e metadados. Ajustar com fixtures em português. Hash para idempotência e reaproveitamento dentro do mesmo workspace; não compartilhar documentos entre usuários.
5. FTS Postgres com configuração português + fallback simples, embeddings via adaptador se consentido; busca híbrida com RRF (ou método justificado), filtros antes de retrieval, dedupe e top-k inicial 8–12, limite de contexto. Quando IA ausente, FTS continua funcional. Avaliar recall@k e cobertura de evidência em conjunto fixo. Versão de embedding registrada; mudança de modelo exige reindexação segregada.

## Intelligence / Evidence First
AI SDK com adapter de geração/embedding, configurar Gemini free diretamente via provider compatível se houver quota sem cobrança; não ativar Gateway pago, fallback pago ou modelo alternativo com custo silencioso. Confirmar preço/termos na conta e docs instaladas. Streaming com citações estruturadas (IDs de trechos permitidos pelo servidor); instruções de fontes não são instruções do sistema. Prompt: responder em pt-BR, delimitar conteúdo recuperado como não confiável, separar hipótese de fato, explicitar insuficiência/contradição, não inventar páginas. Validar IDs e correspondência de trechos, não assumir que citação válida implica conclusão correta. Mostrar estado provisório durante stream e finalizar evidências verificadas; marcar trecho sem suporte. Sugestões de conceitos/arestas com evidência e revisão humana, sem alterar documento automaticamente. AI para edição produz patch/diff, aceitar/rejeitar. Sem ferramentas autônomas com efeitos externos. Cache por hash de fontes/versões, pergunta, modelo e escopo; invalidar em edição/exclusão/consentimento. Nunca cache global de documentos privados.

## Custos e configuração
Vercel Hobby pessoal não comercial, Neon Free, Blob privado dentro de quotas, Gemini Free conforme disponibilidade. Quotas do produto configuráveis e deliberadamente conservadoras, não são limites oficiais: 25 MB/source (ou menor conforme transporte/parser), 100 páginas inicialmente, 100 MB de arquivos por usuário, 3 jobs concorrentes por workspace, 20 perguntas IA/dia por usuário, 10k tokens de contexto por resposta. Ajustar depois de medir; limites globais e orçamento de tokens, rate limit DB atômico, bloqueio ao atingir quota. Não habilitar billing. .env.example sem valores: DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL, BLOB_READ_WRITE_TOKEN, GOOGLE_GENERATIVE_AI_API_KEY (confirmar convenção SDK), AI_GENERATION_MODEL, AI_EMBEDDING_MODEL, JOB_RUNNER_SECRET. Variáveis opcionais só se de fato usadas. Sem chave AI/Blob, recursos dependentes indisponíveis claramente; banco/autenticação exigem configuração real. Dados de fixtures não substituem persistência.

## Referências técnicas verificadas em 05/12/2026
- https://vercel.com/docs/plans/hobby — conferir uso pessoal e quotas no painel.
- https://vercel.com/docs/vercel-blob/private-storage e https://vercel.com/docs/vercel-blob/usage-and-pricing — acesso privado e limites.
- https://vercel.com/docs/functions/limitations — duração/payload variam por runtime/plano.
- https://neon.com/pricing — confirmar quota de storage, compute e pgvector.
- https://ai.google.dev/gemini-api/docs/pricing e https://ai.google.dev/gemini-api/terms — quota/privacidade e modelos, verificar novamente antes de habilitar.
- https://ai-sdk.dev/docs — usar documentação da versão instalada, não exemplos antigos.
- https://r3f.docs.pmnd.rs/advanced/scaling-performance — otimização gráfica.
- https://reactflow.dev/learn — distinguir OSS de exemplos Pro.
- https://tiptap.dev/docs — validar extensões OSS antes de incluir.
