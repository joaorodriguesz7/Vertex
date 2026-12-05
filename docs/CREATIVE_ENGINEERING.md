# VERTEX — Creative Engineering Blueprint v1.0
## Nível 3 obrigatório: Spatial Intelligence / Knowledge Universe
O Graph é a assinatura do produto. Cena 3D real com câmera perspectiva, objetos e coordenadas XYZ, interação por raycasting e relações fundamentadas em dados reais; sem grafo 2D como alternativa visual. O resultado deve ser elegante, não gamer. Prêmios são aspiração, não alegação. Landing pode reutilizar linguagem gráfica, mas jamais bloquear acesso. Notes/Docs têm motion discreto.

## Direção visual e gramática
Fundo Midnight #0F172A, leve névoa procedural, luz Steel/Aurora, tipografia Geist. Fontes = corpos facetados com núcleo translúcido; conceitos = esferas menores; notas = cápsulas/placas; docs = sólidos retangulares; canvas = marcador espacial distinto se exibido. Diferenças de forma e legenda além da cor. Escala representa relevância/centralidade com legenda e limites; nenhuma interpretação científica indevida. Relação confirmada linha sólida, sugerida tracejada, manual com indicador; intensidade denota seleção, não certeza. Labels em níveis de detalhe, legíveis e limitados; nomes e tipo acessíveis por lista. Elementos de fundo decorativos não interativos.

## Implementação modular
- `engines/spatial-3d/{scene,camera,layout,materials,shaders,effects,interaction,lod,quality,telemetry}`; componentes React do shell não conhecem uniforms nem geometria.
- Three.js + React Three Fiber + Drei; GSAP controla câmera (um proprietário por transição); d3-force-3d em Web Worker para posições determinísticas por seed; Zustand somente estado de interação discreto; buffers/refs para estado por frame. Postprocessing seletivo. WebGL2, sem dependência obrigatória de WebGPU ou serviço pago.
- Contrato `GraphSnapshot { nodes, edges, revision }`; node tem id estável, tipo, label, resourceId, clusterId; edge tem from/to, kind, status, evidenceIds e origem. Buscar apenas workspace autorizado. Layout normalizado, persistir preferências/posições quando necessário, sem armazenar cada frame. Atualizações incrementais não reorganizam toda cena; cancelar worker obsoleto. Limitar número de nós visíveis e expandir cluster sob demanda, manter ligação com dados reais.
- InstancedMesh por tipo/material e buffers para arestas; rótulos via overlay/atlas conforme profiling, limitar DOM. Picking com instanceId; seleção por busca/teclado sincronizada. Cache de geometria, culling, LOD, render sob demanda quando estático, pausa quando tab oculta, dispose de texturas/materiais/workers/listeners/targets. Não usar setState em loop de render.

## Efeitos autorais
1. GLSL Fresnel/edge rim e refração aproximada controlada; material PBR no foco, instâncias simplificadas ao longe. Nada de textura pesada por nó.
2. Volumetric lighting: cones/névoa procedural ou raymarch em resolução reduzida, sample budget limitado; fallback de halo aditivo. Iluminação dinâmica em seleção. Sem sombras dinâmicas por nó.
3. Selective bloom com máscara de objetos relevantes; tone mapping consistente e sem clipping de labels; depth of field durante foco, não comprometer texto (DOM overlay fora do pós-processamento).
4. Partículas GPU com densidade baixa, parallax, sem efeito aleatório intrusivo; edge flow animado apenas em relações relevantes, não sugerir fluxo causal inexistente.
5. Camera flight com posição e target interpolados, easing, controle de distância e near/far, enquadramento compensado pelo inspector. HUD, seleção e luz coreografados; GSAP timeline cancelada ao interagir ou navegar.
6. Semantic zoom com histerese: universo mostra clusters; média distância mostra nós/labels prioritários; foco revela tipo/título/conexões/ações e abre inspector com evidências reais. Não multiplicar conteúdo ilegível em 3D.

## Máquina de estados de interação
`overview → selecting → flying → focused → inspecting → returning → overview`; orbit/pan/zoom cancelam voo e assumem controle; Esc cancela/volta; novo alvo cancela timeline anterior; salvar pose/target e contexto antes de voar; retorno restaura pose; botão visão geral independente. Voo alvo 600–1000ms, início imediato e cancelável, sem zoom artificial via CSS. A fonte real abre no leitor preservando pose. No reduced motion, foco direto e sem efeitos contínuos. Toque: arrastar órbita, pinça zoom, dois dedos pan; distinguir tap de drag; hit targets tolerantes; não capturar scroll fora da viewport.

## Modos de exploração
Universe (geral), Cluster (afinidade/agrupamentos com expansão), Focus (vizinhanca do nó), Path (caminho verificável entre dois nós, algoritmo BFS em arestas confirmadas por padrão; ausência de caminho explicitada). Mesma cena e dados; modos não exigem rotas separadas. Priorizar Universe/Focus/Cluster e implementar Path após base testada. Sugestões de relação exibem evidência e podem ser aprovadas/rejeitadas; nunca vender similaridade como fato.

## Perfis gráficos
| Perfil | DPR cap inicial | Bloom | DOF | Volume | Partículas |
|---|---:|---|---|---|---|
| Ultra | 1.75 | seletivo | foco | reduzida res. | 1.0x |
| High | 1.5 | seletivo | foco limitado | aproximado | 0.65x |
| Balanced (padrão inicial) | 1.25 | leve | desligado ou foco | halo | 0.35x |
| Performance | 1.0 | mínimo/off | off | halo/off | off |
DPR é teto, ajustar ao dispositivo. Auto começa Balanced, usa média móvel do frame time após warmup; se >22ms sustentados por ~3s, baixar um nível; se <14ms sustentados por ~10s, testar subir; cooldown 10s, evitar oscilação. Números iniciais são hipóteses calibráveis. Manual persiste; alertar qualidade incompatível, permitir voltar auto. Sem WebGL2/context loss: explicar, oferecer retry e lista de fontes/conexões; não fabricar grafo 2D. Reduced motion tem precedência sobre presets.

## Critérios mensuráveis
- Fixtures determinísticas 100/500/1000 nós e relações em densidade controlada; benchmark em desktop M1 e GPU dedicada se disponíveis, mobile Safari e Chromium real quando possível. Meta desktop 60 FPS (p95 frame ≤~20ms em navegação típica 100–500 nós no perfil adequado), mobile 30 FPS sustentados como piso-alvo no perfil adaptado; relatório hardware, resolução, nós/arestas, perfil, p50/p95 frame time, memória e limitações. Não prometer FPS sem medição.
- Graph lazy carregado apenas na rota; não bloquear shell/edição. Nenhum loop contínuo em tela oculta ou idle sem animação necessária. Testar montar/desmontar 10 vezes, context loss/restoration, cancelamento de voo, seleção precisa, troca de workspace, ausência de vazamentos perceptíveis.
- Aceitação: selecionar nó por clique/toque, câmera desloca realmente no espaço, arestas/inspector respondem aos dados, voltar recupera pose, teclado e busca alcançam a mesma fonte, relações reais e não aleatórias. Capturar vídeo e screenshots reais se ferramentas disponíveis, senão registrar testes pendentes. Nunca declarar award-level apenas porque existe bloom.
