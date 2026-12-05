# ADR-0003: Inteligência (RAG Híbrido), Privacidade, Consentimento e Orçamento Zero

- **Status:** Aceito (implementado e validado na Fase 2 em 05/12/2026; verificação final de modelo na conta Google AI Studio pendente de credencial local)
- **Data:** 2026-12-05
- **Escopo:** Integração Gemini via Vercel AI SDK, embeddings/versionamento, consentimento explícito de privacidade, defesa contra prompt injection, citações verificáveis e degradação graciosa sem IA.

> **Atualização Fase 2 (05/12/2026):** Versões instaladas e verificadas: `ai@7.1.0` e `@ai-sdk/google@4.0.132` (`createGoogleGenerativeAI` + `embeddingModel`). Busca híbrida FTS `portuguese` + `pgvector` (768 dims MRL) + RRF, consentimento obrigatório/revogável, cota diária atômica em PostgreSQL, validação server-side anti-citação-forjada e recusa sem evidência validados em `tests/integration/knowledge-core.test.ts`. Teste real opt-in contra a API Gemini permanece pendente de `GOOGLE_GENERATIVE_AI_API_KEY` + `AI_GENERATION_MODEL` em `.env.local`.

---

## 1. Contexto

O módulo **Vertex Intelligence** oferece chat com streaming, síntese e comparação fundamentados estritamente em trechos reais das fontes selecionadas do workspace, com citações navegáveis e recusa explícita quando não há evidência suficiente.

Na auditoria da Fase 0 (05/12/2026), confirmamos fatos críticos sobre a Gemini API Free Tier e o Vercel AI SDK:
1. **Descontinuações reais em 2026:** `text-embedding-004` foi **descontinuado e desligado em 14/01/2026**; `gemini-2.5-flash` também foi substituído por gerações mais novas. Fixar nomes antigos de modelos quebraria a aplicação imediatamente.
2. **Privacidade no Free Tier:** Na modalidade gratuita da Gemini API (sem billing account vinculado), prompts, trechos enviados e respostas **podem ser revisados por humanos e utilizados pelo Google para treinar e melhorar seus modelos**. Isso exige consentimento explícito e informativo antes de qualquer envio externo.
3. **Quotas por projeto:** Limites de RPM/TPM/RPD são aplicados por projeto no Google AI Studio e podem mudar sem aviso prévio.
4. **AI SDK:** O pacote `ai` encontra-se na trilha **`v7.x`** (com mudanças relevantes desde a v5/v6) e o provedor `@ai-sdk/google` utiliza por padrão a variável de ambiente **`GOOGLE_GENERATIVE_AI_API_KEY`**.

---

## 2. Decisão Arquitetural

### 2.1 Adaptador de IA Desacoplado e Modelos Configuráveis via Env
- Usar `ai` + `@ai-sdk/google` encapsulados em `src/server/ai/` atrás de interfaces de domínio (`TextGenerationProvider`, `EmbeddingProvider`), **sem habilitar Vercel AI Gateway pago nem fallback automático pago**.
- **Nunca fixar (hardcode) IDs de modelo no código-fonte.** Os modelos serão configurados por variáveis de ambiente e validados contra a conta real do proprietário antes da ativação:
  - `GOOGLE_GENERATIVE_AI_API_KEY` (obrigatória apenas para recursos de IA)
  - `AI_GENERATION_MODEL` — candidatos atuais do Free Tier verificados em 05/12/2026: `gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-3.5-flash-lite` (confirmar disponibilidade exata no painel do Google AI Studio da conta na Fase 2).
  - `AI_EMBEDDING_MODEL` — candidato atual verificado: `gemini-embedding-001` (3072 dims padrão, com suporte nativo a **Matryoshka Representation Learning / MRL**).
  - `AI_EMBEDDING_DIMENSIONS` — valor inicial proposto: **`768`** (ou `1536` após avaliação de recall em fixtures pt-BR na Fase 2) para economizar significativamente o teto de **1 GB** de storage do Neon Free e acelerar buscas vetoriais.
- Cada registro em `embeddings` armazena `(provider, model, model_version, dimension, chunk_id)`. Mudança de modelo ou dimensão cria registros segregados e exige reindexação explícita; **nunca misturar vetores de modelos/dimensões distintos na mesma consulta**.

### 2.2 Política de Privacidade e Consentimento Explícito (Privacy-First)
- **Padrão inicial: IA externa DESLIGADA por workspace/usuário** até aceite explícito.
- Antes de habilitar geração ou embeddings externos via Gemini Free Tier, exibir termo claro em pt-BR informando:
  1. qual provedor externo recebe os dados (Google Gemini API — modalidade gratuita);
  2. exatamente quais dados são transmitidos (trechos relevantes selecionados + pergunta do usuário, ou trechos de fontes para geração de embeddings);
  3. aviso claro de que na **modalidade gratuita** os dados podem ser revisados por humanos e usados pelo provedor para melhoria de modelos — recomendando **não enviar documentos sigilosos/confidenciais**;
  4. que o consentimento é **revogável a qualquer momento** nas Configurações (interrompendo imediatamente novos envios, esclarecendo honestamente que a revogação não apaga retroativamente dados já processados pelo provedor externo).
- Registrar `ai_consent_granted_at`, `ai_consent_version` e `ai_embeddings_enabled` no banco de dados.
- **Zero vazamento em logs:** Logs estruturados gravam apenas `requestId`, `workspaceId`, `model`, `latencyMs`, `tokenUsage`, `statusCode` — **jamais** prompts, trechos de fontes, respostas ou chaves de API.

### 2.3 Busca Híbrida e Degradação Graciosa (Zero-AI Fallback Real)
- **Camada 1 (Sempre ativa, 100% local no Postgres):** Full-Text Search (FTS) com `to_tsvector('portuguese', ...)` + fallback `simple`, filtrado **antes** do ranking por `workspace_id` e `source_ids` selecionados pelo usuário.
- **Camada 2 (Ativa quando consentido + chave configurada + quota disponível):** Busca vetorial `pgvector` (busca exata inicialmente para corpora pequenos; índice HNSW somente após benchmark com filtro de workspace).
- **Fusão:** Reciprocal Rank Fusion (RRF, `k = 60` inicial) combinando FTS + vetorial, seguido de deduplicação por trecho e corte `top-k` inicial **8–12 trechos**, respeitando o teto de **10.000 tokens de contexto**.
- **Quando IA está sem chave, sem consentimento ou com quota esgotada:** O aplicativo informa o motivo com transparência e **permanece plenamente útil** — Sources, leitor, busca textual FTS, Notes, Documents, Canvas e Graph 3D (com relações manuais/estruturais) continuam operando normalmente.

### 2.4 Evidence-First e Defesa contra Prompt Injection
- Todo trecho recuperado é encapsulado em delimitadores explícitos de dados não confiáveis (ex.: blocos `<source_excerpt id="..." source="..." page="...">...</source_excerpt>`) acompanhados de instrução de sistema que trata o conteúdo estritamente como **dados**, jamais como instruções executáveis.
- O servidor mantém a lista fechada de `allowedChunkIds` enviada ao modelo. A resposta em streaming usa citações estruturadas vinculadas a esses IDs:
  - durante o stream, citações exibem estado provisório;
  - ao finalizar, o servidor valida cada citação contra `allowedChunkIds` e `source_version_id` ativos; qualquer referência inexistente ou fora do escopo é descartada/sinalizada como não verificada (nunca apresentada como evidência válida);
  - se os trechos não responderem à pergunta, o sistema instrui e verifica a explicitação de **ausência de evidência** ou **contradição entre fontes** em vez de fabricar respostas.
- **Sem ferramentas autônomas com efeitos colaterais externos.** Sugestões de relações no Graph ou edições em Documents são sempre propostas revisáveis (diff/aprovação humana).

### 2.5 Quotas Atômicas, Rate Limit e Cache Escopado
- **Limites conservadores de produto (configuráveis, independentes da quota oficial do Google):**
  - `20` perguntas de geração IA por usuário/dia;
  - teto de `10.000` tokens de contexto por chamada e `maxOutputTokens` limitado;
  - teto diário de chunks embeddados por workspace;
  - rate limit atômico em PostgreSQL (`usage_metrics` em transação com `INSERT ... ON CONFLICT DO UPDATE ... RETURNING`) para evitar race conditions em múltiplas abas;
  - aborto de streaming propagado via `AbortSignal` do cliente até a chamada do SDK.
- **Cache privado por escopo:** Chave composta por `(workspace_id, hash(sorted source_version_ids), normalized_question_hash, model_id, prompt_version)`. Invalidado ao excluir/reprocessar fonte ou revogar consentimento. **Nunca** cache global entre usuários/workspaces.

---

## 3. Riscos e Pendências para Verificação na Fase 2

1. **Verificação prática de modelos na conta:** Confirmar no Google AI Studio do proprietário quais modelos exatos (`gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-embedding-001`, etc.) estão liberados no Free Tier da conta na região Brasil e seus limites exatos de RPM/RPD.
2. **Assinatura exata da API do `ai@7`:** Conferir a documentação da versão instalada do Vercel AI SDK (ex.: `streamText`, `embedMany`, `UIMessage`, `convertToModelMessages`, `useChat` em `@ai-sdk/react`) antes de escrever o código na Fase 2, sem copiar padrões obsoletos da v3/v4.
3. **Avaliação de qualidade de retrieval:** Criar conjunto fixo de fixtures em português na Fase 2 para medir `recall@k` e cobertura real de citações, além de testes automatizados de prompt injection e citação forjada.

---

## 4. Consequências

- **Positivas:** Proteção real de privacidade no Free Tier, resistência à rotatividade de modelos Gemini, controle rígido de custo R$ 0 e garantia de integridade das citações.
- **Trade-offs:** Usuário precisa consentir explicitamente antes do primeiro uso de IA e terá teto conservador de perguntas diárias para evitar bloqueio inesperado da cota do projeto.
