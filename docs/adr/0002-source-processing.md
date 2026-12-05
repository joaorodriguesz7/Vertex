# ADR-0002: Ingestão Privada de Fontes, Parsing de PDF e Jobs Persistentes Retomáveis

- **Status:** Aceito (implementado e validado na Fase 2 em 05/12/2026)
- **Data:** 2026-12-05
- **Escopo:** Upload privado no Vercel Blob, limites de transporte serverless, extração de texto/páginas/offsets de PDF/TXT/MD e pipeline de jobs idempotentes sem daemon.

> **Atualização Fase 2 (05/12/2026):** Versões instaladas e verificadas: `@vercel/blob@2.9.0`, `unpdf@2.2.3` (`extractText(..., { mergePages: false })`), `pdfjs-dist@6.5.438` (leitor client-side lazy-loaded). Fluxo de upload privado + quarentena + extração `unpdf` + detecção `needs_ocr` + exclusão com limpeza validados em testes de integração reais (`tests/integration/knowledge-core.test.ts`).

---

## 1. Contexto

O módulo **Vertex Sources** (V1) deve suportar **PDF com texto**, **TXT/Markdown** e **texto colado**, com:
- armazenamento **estritamente privado** (nunca URL pública);
- rastreabilidade de páginas/seções/offsets para citações verificáveis e âncoras no leitor;
- processamento resiliente e retomável em ambiente serverless (Vercel Hobby), **sem pressupor daemons contínuos** nem `setTimeout` em background;
- respeito ao limite de **4.5 MB** de request body das Vercel Functions, ao limite de **250 MB** de bundle Node.js, e ao orçamento **R$ 0** (Vercel Blob Hobby ~1 GB storage / ~10 GB transfer/mês).

---

## 2. Decisão Arquitetural

### 2.1 Upload Privado Direto (`@vercel/blob/client`)
Para suportar arquivos maiores que **4.5 MB** (meta do produto até **25 MB/fonte**, configurável) sem trafegar binários pesados pela Vercel Function:
1. O cliente solicita reserva transacional de `source` + `source_version` (status `pending_upload`) via endpoint autenticado, validando:
   - vínculo do usuário ao `workspace_id`;
   - quota atômica do usuário (100 MB totais, configurável) e tamanho declarado (≤ 25 MB);
   - MIME permitido (`application/pdf`, `text/plain`, `text/markdown`).
2. O cliente usa `upload(pathname, file, { access: 'private', handleUploadUrl })` de `@vercel/blob/client`.
3. O handler `handleUpload` autentica a sessão em `onBeforeGenerateToken`, restringe `allowedContentTypes`, `maximumSizeInBytes`, prefixo de path scoped (`workspaces/<workspaceId>/sources/<sourceId>/<versionId>/...`) e token de curta duração.
4. Após conclusão do upload, o callback (`onUploadCompleted`) ou confirmação autenticada do cliente move a versão para **quarentena lógica** (`uploaded_unverified`). Antes de aceitar o arquivo para extração:
   - o servidor lê o cabeçalho do blob privado, valida **tamanho real**, **SHA-256** (deduplicação/detecção no escopo do workspace) e **magic bytes** (`%PDF-` para PDF; UTF-8 válido sem bytes nulos para TXT/MD);
   - nomes de arquivo são sanitizados; executáveis, PDFs corrompidos ou criptografados são rejeitados explicitamente com exclusão do blob.
   - **Transparência de segurança:** Não há antivírus server-side no tier gratuito — essa limitação será explicitada na documentação/UI, nunca alegando varredura antivírus.
5. **Fallback para desenvolvimento local (sem `BLOB_READ_WRITE_TOKEN`):** Um adaptador `LocalFilesystemStorageAdapter` (restrito a `NODE_ENV !== 'production'` em diretório temporário fora de `public/`) implementa a mesma interface `PrivateBlobStorage`, garantindo testes e desenvolvimento local sem credenciais externas. Em produção, a ausência de `BLOB_READ_WRITE_TOKEN` desabilita upload claramente com estado de indisponibilidade explícito.

### 2.2 Entrega Privada Autenticada e Mitigação de Transferência Dupla
No Vercel Blob Private Storage, leituras passam por uma Function autenticada (`/api/workspaces/:workspaceId/sources/:sourceId/content`), gerando **double transfer leg** (Store→Function + Function→Browser) em cache miss. Para proteger a cota de ~10 GB/mês do Hobby:
- Nunca usar URL pública nem cache compartilhado (`Cache-Control: private, max-age=300, no-transform` ou `no-store` para conteúdo sensível).
- Suportar `HTTP Range` (bytes) na rota autenticada para que o leitor PDF.js no cliente carregue sob demanda em vez de baixar arquivos inteiros repetidamente.
- No leitor de texto/chunks, servir texto extraído diretamente do PostgreSQL quando o usuário apenas navega trechos/citações, reservando o stream binário do PDF apenas quando o leitor visual PDF está aberto.

### 2.3 Separação de Engines de PDF: `unpdf` (Server) + `pdfjs-dist` (Browser Reader)
- **Extração no Servidor (Vercel Serverless):** Adotar **`unpdf`** (MIT, baseado em build serverless otimizado de PDF.js sem dependências nativas nem `canvas`/`DOMMatrix`). Usando `getDocumentProxy()`, iteramos página a página (`pdf.getPage(i)` → `page.getTextContent()`), preservando:
  - número da página (`pageNumber`);
  - texto normalizado Unicode (NFC) com offsets de caractere por página;
  - metadados geométricos básicos (bounding/transform) quando viáveis, para futura ancoragem visual no leitor.
  - **Detecção de PDF escaneado / sem camada de texto:** Se a densidade de caracteres extraídos for inferior ao limiar mínimo (ex.: `< 20` chars válidos em páginas não vazias), marcar a versão como **`needs_ocr`** (sem inventar conteúdo nem cobrar OCR pago).
  - **Limite inicial de páginas:** 100 páginas/PDF (configurável em env/constante de produto) e timeout estrito por etapa.
- **Leitor no Browser:** Usar **`pdfjs-dist`** carregado exclusivamente via *dynamic import* na rota do Source Reader, com worker local empacotado, **JavaScript de PDF desabilitado** (`isEvalSupported: false`, sem execução de ações/links externos automáticos) e CSP compatível.
- **TXT / Markdown / Texto colado:** Normalização Unicode, preservação de números de linha e hierarquia de headings (`#`, `##`, `###`) como metadados de seção nos `source_chunks`.

### 2.4 Pipeline de Jobs Persistentes, Idempotentes e Retomáveis
Máquina de estados persistida na tabela `processing_jobs` (PostgreSQL):
`queued` → `validating` → `extracting` → `chunking` → `indexing_fts` → `indexing_embeddings` (opcional se consentido) → `ready`
Estados terminais/exceção: `needs_ocr`, `failed`, `cancelled`.

**Regras de execução em ambiente serverless (sem daemon):**
- **Concorrência segura:** Aquisição de job via transação PostgreSQL com `SELECT ... FOR UPDATE SKIP LOCKED` (ou `UPDATE ... WHERE status = 'queued' AND (lease_until IS NULL OR lease_until < NOW())`), gravando `lease_until = NOW() + interval '90 seconds'`.
- **Idempotência:** `idempotency_key = sha256(source_version_id + stage + parser_version)`. Reprocessamentos não duplicam `source_chunks` nem `embeddings` (upsert/transação por `source_version_id`).
- **Orçamento de tempo por invocação:** Cada chamada a `/api/workspaces/:id/sources/:sourceId/process` (ou `/api/jobs/:jobId/tick`) executa **uma etapa ou fatia limitada de trabalho** (orçamento alvo ≤ 25s por tick, bem abaixo dos 300s do Hobby), persiste checkpoint/progresso no DB e retorna o estado atualizado.
- **Disparo e Retomada:**
  - Disparado imediatamente após confirmação de upload e avançado por polling controlado da UI (com backoff) enquanto o usuário acompanha o progresso;
  - Se o usuário fechar a aba, o job permanece em estado pendente/retomável no DB; ao reabrir o workspace/Sources, a UI exibe o estado real ("Processamento pausado — Retomar") e retoma automaticamente ou sob ação do usuário;
  - **Cron/Schedules:** Não depender de Cron legado (1x/dia no Hobby) para UX interativa. Um job agendado diário opcional (apenas na Fase 6, se necessário) servirá exclusivamente para limpeza de blobs órfãos/tombstones, nunca para fluxo principal de ingestão.
  - Em desenvolvimento local, o mesmo runner de etapa pode rodar via HTTP tick ou script CLI local.
- **Retry e Limites:** Backoff exponencial com teto e máximo de `3` tentativas por etapa; erros sanitizados (sem stack trace nem conteúdo do documento); limite de **3 jobs concorrentes por workspace**.

### 2.5 Chunking Determinístico
- Divisão consciente de parágrafos/seções e fronteiras de página, janela inicial alvo **500–800 tokens** (~2.000–3.200 caracteres em português) com overlap de **~80–120 tokens**, calibrável com fixtures reais em português na Fase 2.
- Cada chunk recebe `ordinal`, `pageStart`, `pageEnd`, `charStart`, `charEnd`, `sectionPath`, `contentHash` e coluna `tsvector` gerada em configuração `portuguese` + fallback `simple`.

---

## 3. Riscos e Pendências para Verificação na Fase 2

1. **Callback `onUploadCompleted` em desenvolvimento local:** O webhook do Vercel Blob exige URL pública alcançável pela Vercel; localmente, o fluxo precisa suportar confirmação autenticada explícita do cliente (`POST /sources/:id/confirm-upload`) que valida existência e metadados do blob via SDK server-side (`head()`), funcionando tanto local quanto em produção.
2. **Qualidade de extração em PDFs multi-coluna/acadêmicos em português:** Testar `unpdf` com fixtures reais (PDF simples, 2 colunas, acentuação pt-BR, tabela, PDF escaneado sem texto, PDF corrompido, PDF com senha) na Fase 2.
3. **Expansão futura (fora da V1):** DOCX (`mammoth` com proteção contra ZIP bomb), URL (com SSRF guard completo bloqueando IPs privados/IPv6/metadata/redirects/DNS rebinding), PPTX, transcrições do YouTube e OCR só entram após gates específicos de segurança e escopo.

---

## 4. Consequências

- **Positivas:** Suporta arquivos até 25 MB em Vercel Hobby sem violar o teto de 4.5 MB, mantém 100% de privacidade nos blobs, elimina falhas de `DOMMatrix`/`pdf.worker` no serverless e oferece retomada determinística sem custos de filas/daemons pagos.
- **Trade-offs:** Sem executor background contínuo pago, PDFs grandes só concluem o processamento enquanto há sessão ativa ou ao retomar na próxima visita — comportamento honesto, explícito na UI e compatível com `ARCHITECTURE.md`.
