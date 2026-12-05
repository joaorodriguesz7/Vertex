# VERTEX — Security, Privacy & Quality Gates
## Ameaças e controles obrigatórios
- Acesso indevido: autenticar e autorizar cada caso de uso, inclusive export/download/stream e jobs; consultas scoped por workspace; testar usuário A contra recursos de B e IDs forjados. Cookies HttpOnly/Secure/SameSite apropriados; CSRF/origin checks em mutações, sessões expiradas. Nunca expor secret por NEXT_PUBLIC.
- Uploads: quotas atômicas, validação MIME e magic bytes, nomes sanitizados, ZIP bombs/limites de descompressão para Office, parsing com timeout, rejeição de arquivos não suportados; sem executar conteúdo ativo. PDF viewer sem scripts/ações externas; CSP compatível com worker e WebGL, sem relaxar desnecessariamente. Se não houver antivírus real, declarar limitação; não afirmar que arquivo foi escaneado.
- XSS/links: sanitizar HTML, validar schema de blocos e URLs, renderização segura de markdown da IA, não usar HTML bruto; CSP, no open redirects, headers de segurança. URL ingestion só com SSRF guard e testes (IP privado/IPv6, DNS e redirects).
- AI prompt injection: trechos são dados não confiáveis; sem ferramentas destrutivas/credenciais; validar saída estruturada e citações, limites e permissões no servidor; não confiar em instruções recuperadas.
- Privacidade: conteúdo privado por padrão. Antes de embeddings/geração externa, informar provedor, dados enviados e possível uso para melhoria em modalidade gratuita; consentimento explícito e revogável. Sem materiais confidenciais na modalidade gratuita se termos não forem adequados. Revogar interrompe novos envios; explicar que revogação não apaga automaticamente dados do provedor. Excluir workspace/source com limpeza dos blobs, vetores, cache e jobs; informar retenção de backups conforme serviço. Minimizar logs (IDs, latência, códigos, sem conteúdo/keys).
- Custos: rate limit e quotas por usuário e globais, timeouts, retry limitado, sem cobrança automática, sem loop de IA sem teto. Não armazenar API keys de usuário em localStorage. Nunca commitar .env, material pessoal, tokens ou DB dump.
- Supply chain: lockfile, revisão de licença, auditoria de dependências, atualizações justificadas; GitHub Actions com permissões mínimas. Não executar scripts remotos não verificados. Não expor preview com dados reais sem controle de acesso.

## Gates por fase
`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` (scripts definidos na Foundation). `pnpm test:e2e` nas fases de fluxo e release; integração com Postgres descartável local/branch de teste isolada, jamais produção; fixtures determinísticas, AI mock apenas nos testes, teste real opt-in com quota. Migrations testadas em banco vazio e upgrade. Não desativar testes/lint para passar. Registrar resultados efetivamente executados e motivos de skip.

## Matriz mínima
| Área | Cenários |
|---|---|
| Auth/workspace | criação, login/logout, expiração, IDOR, mutação não autorizada |
| Sources/jobs | arquivo inválido/duplicado/grande, cancelamento, falha parcial, retry idempotente, lease concorrente, exclusão |
| Retrieval/AI | isolamento, pergunta sem evidência, citação falsa, prompt injection, modelo indisponível, quota, abort |
| Notes/Docs | autosave, recarga, conflito de revisão, link quebrado, export real PDF, sanitização |
| Canvas | pan/zoom/drag, undo/redo, persistência, recursos removidos, toque |
| Graph | seleção direta, voo, cancelamento, retorno, filtros, layout determinístico, context loss, memória, reduced motion |
| UI | teclado, foco, axe, contraste, mobile/tablet/desktop, empty/error/loading, Safari real quando disponível |

## Performance / release
Metas: LCP ≤2.5s, INP ≤200ms, CLS ≤0.1 no p75 real quando houver dados; Lighthouse lab ≥90 em páginas convencionais (perfil documentado), não confundir com métricas de campo. Graph medido separadamente. Bundle report por rota, evitar carregar editor/graph/canvas fora de sua rota; fontes locais; imagens responsivas. Testar latência DB, streaming e concorrência leve sem exceder quotas. Release só com fluxos P0 reais, migrations, setup reproduzível e riscos listados. Sem alegação de conformidade legal/acessibilidade, segurança absoluta ou testes em hardware não utilizado.
