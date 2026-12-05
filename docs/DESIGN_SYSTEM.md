# VERTEX — Design System & UI/UX Blueprint v1.0
## Direção artística
Editorial Precision / Swiss Tech + Ambient Precision. Geist (UI/editorial) e Geist Mono (metadados técnicos). Referências: Vercel/Geist para estrutura, Steel Sky para superfícies, Apple para respiro e composição, Aurora Blend para atmosfera. Logo escolhida: opção 02, ápice angular aberto; wordmark VERTEX; slogan exato “Onde tudo converge.” O SVG final da marca ainda precisa ser validado pelo proprietário; não trocar símbolo, redesenhar como decisão definitiva ou inventar arquivo aprovado. Usar wordmark tipográfico provisório caso o asset não esteja disponível, sinalizado no PROGRESS. Criar lockups horizontal, vertical, monocromático e ícone somente a partir do asset validado. Evitar visual gamer, neon excessivo, glass em todos os cards, gradiente em texto funcional, bento genérico, excesso de pills e sombras.

## Tokens semânticos
Valores iniciais para CSS custom properties e Tailwind; testar contraste de pares reais (WCAG 2.2 AA), não presumir conformidade. Usar tokens em vez de hex em componentes. Light como tema inicial de trabalho; dark disponível e Graph Midnight independente do tema.
| Token | Light | Dark |
|---|---|---|
| bg | #F5F5F7 | #111318 |
| surface | #FFFFFF | #19212E |
| surface-muted | #EDEFF3 | #202B3B |
| fg | #111318 | #F5F5F7 |
| fg-secondary | #3D4E68 | #C8D0DB |
| fg-muted | #526B8D | #A8B9D3 |
| border-subtle | #D9DEE7 | #3D4E68 |
| border-control | #76859A | #76859A |
| action | #0066CC | #8EB7FF |
| action-fg | #FFFFFF | #111318 |
| focus | #0066CC | #8EB7FF |
| success | #176B46 | #80D6AA |
| warning | #8A4B00 | #F1C27A |
| danger | #B42318 | #FFB4AB |
| graph-bg | #0F172A | #0F172A |

Steel: #A8B9D3, #8EA6C7, #6F89AF, #526B8D, #3D4E68, #26364D, #14233A. Aurora signature: #F3E4EC → #C7C3F7 → #8EB7FF. Steel depth: #F1F5F9 → #94A3B8 → #0F172A. Gradients exclusivamente em hero, luz espacial e detalhes de marca. Cores semânticas adicionais são escolhas de engenharia, não alterações de branding. Não comunicar estado somente por cor.

## Tipografia, grid e medidas
- Escala UI 12/13/14/16/18/22/28/36; texto corrido 16/26, notas/editor 16–18/1.65; H1 de marketing clamp(40px, 6vw, 88px) com tracking negativo moderado; peso 400–650, sem fontes externas bloqueantes; Geist Mono 11–12 apenas metadados.
- Unidade 4px; spacing 4,8,12,16,20,24,32,40,48,64,96. Radius 6 controles, 10 painéis, 14 diálogos; bordas 1px; sombras sutis. Ícones Lucide 16/20 com rótulos acessíveis; não usar emoji como ícone de produto.
- Landing 12 colunas e max-width 1440px; conteúdo de leitura ~72 caracteres por linha; app full width, sem max-width artificial no Graph. Sidebar inicial 240px (rail 64), inspector 320–380px, resize com limites e persistência local. Áreas clicáveis mobile alvo 44×44px. Respeitar safe-area e teclado virtual.
- Breakpoints por necessidade de conteúdo: <640 mobile; 640–1023 tablet; 1024–1279 desktop compacto; ≥1280 desktop amplo. Evitar scroll horizontal da página. Testar 320, 390, 768, 1024, 1440 e 1920; zoom 200%; Safari iOS e macOS, Chromium e Firefox.

## Sistema de interação
App shell: sidebar com seletor de workspace, visão geral, Fontes, Intelligence, Graph, Notas, Documentos, Canvas; busca global e configurações. Header breadcrumb, ação primária contextual, status de salvamento. Inspector não ocupa tela se irrelevante. Desktop: painel lateral; tablet: drawer; mobile: bottom sheet ou tela dedicada, barra inferior com Início, Fontes, Graph, Notas, Mais (Intelligence, Docs, Canvas). Acesso completo sem esconder módulos. Command palette Cmd/Ctrl+K; Esc fecha sobreposições/cancela voo; ações destrutivas confirmadas; atalhos não interferem no editor.

Estados obrigatórios por componente: default, hover, focus-visible, pressed, disabled, loading, empty, error, offline/retry quando aplicável. Skeleton com tamanho estável, sem spinner infinito. Toast discreto para feedback transitório; erro persistente próximo à origem; status acessível. Editor: salvando/salvo/conflito/sem conexão; permitir recuperação e cópia local, sem afirmar sync antes de confirmação. Sem notificações repetitivas.

## Blueprint de telas
| Tela | Composição | Interações-chave |
|---|---|---|
| Landing | hero editorial com arte 3D autoral lazy, slogan, narrativa do fluxo fonte→conexão→criação, CTA iniciar; sem contadores/depoimentos falsos | entrada sem bloqueio pela animação; fallback estático de marca |
| Auth | layout contido, contraste claro, fluxo curto | entrada/saída segura, validação de campos, recuperação conforme provedor configurado |
| Workspaces | lista de ambientes, recentes e ação criar | busca, renomear, exclusão confirmada, empty state útil |
| Overview | retomar última atividade, fontes recentes, notas/documentos e mini resumo de vínculos | abrir recurso, importar; sem dashboard inflado |
| Sources | lista/tabela alternável, filtros e estados de processamento | drag/drop + seletor acessível, progresso real, leitor, seleção de texto, excluir/retry |
| Source Reader | leitor com sumário/páginas e inspector contextual | âncoras de citação, zoom de leitura, copiar trecho, criar nota, voltar ao contexto |
| Intelligence | thread legível, seletor de fontes, composer e inspector de evidências | streaming cancelável, citações clicáveis, resposta sem evidência explícita, retry |
| Graph | viewport 3D full-bleed, HUD pequeno, busca, filtros, inspector sob demanda | orbitar, pan, zoom, clicar nó, voo cancelável, voltar, tela cheia, qualidade gráfica |
| Notes | árvore/lista leve e editor em blocos com toolbar contextual | slash menu, drag reorder acessível, links, seleção, autosave/versionamento |
| Documents | página contínua editorial, barra de ferramentas, outline e painel de referências | formatação, inserir citação, sugestões IA em diff aceitar/rejeitar, exportar |
| Canvas | superfície espacial com toolbar e minimap opcionais | pan/zoom, multitoque, drag, conectar, agrupar, undo/redo, persistir viewport |
| Settings | seções tema, gráficos, privacidade, fontes e consumo | limites, consentimento IA, exclusão e informações claras |

No mobile: uma tarefa principal por tela. Graph 3D preservado, gestos de um dedo para órbita e pinça para zoom, painel inferior não bloqueia toda cena; alternativa de busca/lista com abrir fonte. Canvas com pan/pinch e ações de teclado/toque equivalentes. Notes/Docs toolbar rolável ou menu, sem campos minúsculos.

## Motion e acessibilidade
Motion para UI (120–180ms microinterações, 180–260ms painéis, 240–360ms transições); GSAP reservado para coreografia de câmera e experiências criativas. Easing suave, sem bounce gratuito; animações interrompíveis. `prefers-reduced-motion` desliga partículas/movimento contínuo e substitui voo por foco imediato/curto, mantendo 3D. Foco lógico, aria-label, regiões live para progresso, escape, navegação por teclado, contraste ≥4.5:1 texto normal e ≥3:1 componentes relevantes, sem flashes. Oferecer lista acessível de nós e conexões, não só canvas. Teste manual com VoiceOver e teclado, além de axe.

## Definition of visual done
Capturas reais nos breakpoints, sem overflow, contrastes revisados, layout consistente, ícones/rótulos claros, fluxo principal sem dead ends, elementos de marca aprovados ou provisórios identificados. Comparar com a identidade (não copiar screenshots de terceiros). Layout de leitura prioriza foco; Graph concentra efeitos; não sacrificar desempenho por ornamentação.
