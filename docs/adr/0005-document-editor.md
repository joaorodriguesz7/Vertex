# ADR-0005: Editores (Notes e Documents), Versionamento e Exportação PDF 100% OSS

- **Status:** Aceito (implementado e validado na Fase 4 — 06/12/2026)
- **Data:** 2026-12-05 (aceito em 2026-12-06)
- **Escopo:** Tiptap v3 OSS (MIT), modelo de documento versionado, autosave com concorrência otimista, citações rastreáveis, sugestões IA em diff e exportação PDF real sem plugins pagos nem Chromium serverless.

---

## 1. Contexto

Os módulos **Vertex Notes** e **Vertex Documents** compartilham fundação editorial rica (blocos, formatação, listas, tabelas em Documents, links internos, citações vinculadas a trechos versionados de fontes, autosave, histórico de versões e sugestões IA revisáveis), sendo que **Documents** exige **exportação PDF real testada** já na V1.

Restrições obrigatórias:
- **Zero extensões pagas do Tiptap** (Tiptap Pro / Cloud / Export PDF pago estão descartados).
- **Orçamento R$ 0 e Vercel Hobby:** Limite de **250 MB** unzipped por Serverless Function inviabiliza empacotar Playwright/Puppeteer + binário Chromium completo para renderizar PDF no servidor em produção sem serviços externos pagos.
- **Integridade de dados:** Nunca usar *last-write-wins* silencioso no autosave nem inventar/quebrar silenciosamente citações quando uma fonte é removida ou reprocessada.

---

## 2. Decisão Arquitetural

### 2.1 Núcleo Editorial: Tiptap v3 estritamente OSS (MIT)
Adotar **`@tiptap/react@^3`**, **`@tiptap/pm@^3`** e **`@tiptap/starter-kit@^3`** combinados exclusivamente com extensões MIT auditadas:
- **Extensões OSS permitidas:** `Placeholder`, `Link` (com validação estrita de esquema `http/https` + `rel="noopener noreferrer"`), `TaskList`/`TaskItem`, `Table`/`TableRow`/`TableHeader`/`TableCell`, `CodeBlockLowlight` (ou `CodeBlock`), `Highlight`, `Typography`, `Underline`, `CharacterCount`, `SlashCommand` customizado sobre `@tiptap/suggestion` (MIT).
- **Extensões autorais do VERTEX (ProseMirror custom nodes/marks):**
  - `vertexCitation`: nó inline/atômico contendo `{ citationId, sourceId, sourceVersionId, chunkId, pageNumber, quoteHash, label }`, renderizado como marcador editorial discreto, clicável para abrir o Source Reader na página/trecho exato, e sinalizado visualmente caso a fonte/versão tenha sido excluída ou desatualizada.
  - `vertexInternalLink`: referência tipada para outra nota, documento, fonte ou conceito do mesmo workspace (validada no servidor e refletida em `knowledge_edges`).
  - `vertexAiSuggestion`: bloco/marca transitória de diff (aceitar/rejeitar por trecho) — a IA **nunca** sobrescreve texto do usuário diretamente sem aprovação explícita.
- **Pacotes estritamente proibidos:** qualquer `@tiptap-pro/*`, `@tiptap-cloud/*`, Hocuspocus gerenciado ou plugin comercial de exportação.

### 2.2 Persistência, Schema Versionado e Controle de Concorrência
- Conteúdo persistido em PostgreSQL como **JSON canônico ProseMirror/Tiptap** acompanhado de `schema_version` (iniciando em `1`) e `revision` (inteiro monotônico).
- Validação estrutural no servidor via schema Zod/ProseMirror permitido — **nunca** aceitar nem renderizar HTML bruto não sanitizado.
- **Autosave com revisão otimista:**
  - Debounce de `~700 ms` agrupando alterações;
  - Envio inclui `expectedRevision`;
  - Servidor executa `UPDATE ... SET content = $1, revision = revision + 1 WHERE id = $2 AND workspace_id = $3 AND revision = $4 RETURNING revision`;
  - Se `0` linhas atualizadas → retorna **HTTP `409 Conflict`** com a revisão atual do servidor para fluxo explícito de recuperação/comparação (nunca sobrescrita silenciosa).
  - Rascunho local de contingência (IndexedDB/localStorage particionado por `userId + workspaceId + docId`) quando offline, com **limpeza obrigatória no logout** e indicador claro de estado (`Salvando…`, `Salvo`, `Sem conexão — rascunho local`, `Conflito de revisão`).
- **Histórico de versões (`content_versions`):** Snapshots criados em checkpoints (ex.: abertura de sessão de edição, intervalo de tempo/volume relevante, antes de restaurar versão ou exportar PDF, e checkpoint manual pelo usuário) — não a cada tecla, preservando o limite de 1 GB do Neon Free.

### 2.3 Exportação PDF Real 100% OSS (Sem Plugins Pagos e Sem Chromium)
Avaliamos três alternativas gratuitas:
1. *Playwright/Chromium headless na Vercel:* Rejeitada — excede ou pressiona criticamente o limite de **250 MB** de bundle Node.js do Vercel Hobby, consome alta memória/cold start e exige binários externos.
2. *`pdf-lib` puro:* Rejeitada como motor principal — biblioteca imperativa de coordenadas $(x, y)$, inadequada para quebra automática de texto multi-página, listas, tabelas e blocos editoriais ricos.
3. **`@react-pdf/renderer@^4.1` (MIT) em Route Handler server-side (`/api/workspaces/:id/documents/:docId/export?format=pdf`):** **ESCOLHIDA.**

**Como funcionará o pipeline de exportação PDF:**
- Um conversor puro e testável em `src/modules/documents/domain/tiptap-to-pdf-ast.ts` traduz o JSON canônico do Tiptap (títulos H1–H3, parágrafos, negrito/itálico/código, listas ordenadas/não ordenadas/tarefas, citações em bloco, tabelas simples e `vertexCitation`) para uma árvore intermediária limpa.
- O endpoint autenticado resolve no PostgreSQL os metadados atuais de todas as citações vinculadas (`source.title`, `pageNumber`, trecho/status), monta o documento com `@react-pdf/renderer` registrando **fontes locais Geist / Geist Mono** (para suportar integralmente acentuação pt-BR), gera seção automática de **Referências** no final do PDF com as fontes efetivamente citadas e retorna `application/pdf` com `Content-Disposition: attachment; filename="..."` sanitizado e `Cache-Control: private, no-store`.
- **Verificação automatizada na Fase 4:** Teste de integração valida que o buffer retornado inicia com `%PDF-`, tem tamanho válido e, ao ser lido de volta pelo `unpdf`, contém texto legível em português (incluindo acentos) e as referências reais do documento.
- **Fallback secundário complementar (opcional):** Folha `@media print` editorial limpa no browser para impressão rápida pelo usuário, nunca substituindo a exportação PDF real testada do servidor.

---

## 3. Riscos e Pendências para Verificação na Fase 4

1. **Compatibilidade runtime de `@react-pdf/renderer@^4.1` com React 19 + Next.js 16 Route Handlers:** A versão `4.1+` adicionou suporte a React 19, porém requer cuidado com `serverExternalPackages: ['@react-pdf/renderer']` no `next.config.ts` e versão única de React no `node_modules` para evitar erro de reconciler. Caso ocorra regressão irreconciliável no runtime Next 16 + React 19, o plano B aprovado (a ser registrado em adendo de ADR na Fase 4) é geração declarativa server-side via `pdfmake` (MIT, zero dependência de React reconciler) consumindo exatamente o mesmo `tiptap-to-pdf-ast.ts`.
2. **Estilização de tabelas longas e paginação fina:** Na V1, o editor é contínuo e o PDF tem quebras de página limpas e cabeçalho/rodapé simples (número de página + título); paginação visual fiel estilo Google Docs, sumário automático, cabeçalho/rodapé customizável, DOCX fiel e ABNT permanecem no backlog aprovado de evolução (P1).
3. **Carregamento sob demanda:** Tiptap e `@xyflow/react` devem ser carregados apenas nas rotas de Notes/Documents e Canvas respectivamente, sem inflar o bundle do shell ou da Landing.

---

## 4. Consequências

- **Positivas:** Custo zero, 100% MIT, exportação PDF real com texto selecionável e referências verificadas dentro do limite de bundle da Vercel Hobby, além de proteção real contra perda de dados e conflitos de edição.
- **Trade-offs:** Conversor Tiptap JSON → PDF AST exige testes unitários cuidadosos para cada tipo de bloco suportado, mas mantém desacoplamento total caso o renderizador PDF precise ser trocado no futuro.

---

## 5. Registro de Validação na Fase 4 (06/12/2026)

- **Pacotes efetivamente instalados e verificados (100% MIT, zero Pro/Cloud):**
  - `@tiptap/react@3.35.1`, `@tiptap/pm@3.35.1`, `@tiptap/starter-kit@3.35.1`, `@tiptap/extensions@3.35.1`, `@tiptap/extension-list@3.35.1`, `@tiptap/extension-table@3.35.1`, `@tiptap/extension-highlight@3.35.1`
  - `@react-pdf/renderer@4.9.2` (compatibilidade nativa com React 19 + Next.js 16 confirmada via `serverExternalPackages: ["@react-pdf/renderer"]` e `outputFileTracingIncludes` em `next.config.ts`)
  - `@xyflow/react@13.0.3` (Vertex Canvas)
- **Refinamentos de engenharia e segurança consolidados:**
  - Registro de fontes TTF locais `Geist` e `Geist Mono` (`node_modules/geist/dist/fonts/`) com `Font.registerHyphenationCallback((word) => [word])` para evitar hifenização inglesa em português e fallback seguro para `Helvetica`/`Courier`.
  - `GET /api/workspaces/[workspaceId]/documents/[documentId]/export?format=pdf` mantido estritamente somente leitura (seguro para papel `viewer` e imune a CSRF); checkpoint pré-exportação acionado explicitamente via `POST .../versions` apenas quando o usuário possui permissão de escrita.
  - Sugestões IA em diff (`POST .../ai-suggest`) utilizam cota diária atômica (`consumeDailyAiQuestionQuota`) antes do streaming, neutralizam delimitadores de prompt injection e aplicam texto aceito via `tr.insertText(...)` (texto plano estrito, zero parsing HTML).
  - Validação automatizada de PDF real (`%PDF-`, acentuação pt-BR e seção `Referências`) comprovada via `unpdf` tanto em testes de integração quanto em E2E com PostgreSQL real.
