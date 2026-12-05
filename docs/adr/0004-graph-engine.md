# ADR-0004: Motor 3D Nativo do Vertex Graph (Creative Engineering Nível 3)

- **Status:** Proposto (Fase 0 — protótipo e benchmark real na Fase 3)
- **Data:** 2026-12-05
- **Escopo:** Stack WebGL2/R3F/GSAP/Worker, compatibilidade React 19, arquitetura modular do motor espacial, perfis adaptativos, acessibilidade e plano de benchmarks em hardware real.

---

## 1. Contexto

O **Vertex Graph** é a assinatura autoral do produto e tem **requisito obrigatório de Creative Engineering Nível 3** (`docs/CREATIVE_ENGINEERING.md`):
- universo de conhecimento **nativamente 3D** em WebGL2 com câmera perspectiva, coordenadas XYZ reais, raycasting direto, câmera cinematográfica, zoom semântico com histerese, shaders GLSL autorais, iluminação volumétrica/atmosférica com orçamento de GPU, selective bloom e DOF controlados;
- **nunca** substituir o grafo 3D por grafo 2D nem simular 3D via CSS;
- manter o shell da aplicação rápido (lazy loading estrito na rota do Graph) e acessível (teclado, busca, `prefers-reduced-motion`, lista acessível de nós e relações em caso de ausência de GPU ou context loss).

Hardware real disponível para medição local (auditado na Fase 0): **Apple M1 com 8 GB de memória unificada** (macOS 27.2.1), excelente representante de notebook integrado moderno e exigente quanto a orçamento de VRAM/memória.

---

## 2. Decisão Arquitetural

### 2.1 Stack 3D Compatível com React 19 e Next.js 16
Para evitar incompatibilidades de reconciler (`ReactCurrentOwner` / `__r3f`) entre React 19 e versões antigas do ecossistema Poimandres:
- **`three`** (versão exata travada no lockfile; `@types/three` pareado)
- **`@react-three/fiber@^9`** (obrigatório para React 19; v8 é incompatível)
- **`@react-three/drei@^10`** (pareado com R3F v9)
- **`@react-three/postprocessing@^3`** + **`postprocessing`** (verificar compatibilidade exata com `three` e R3F v9 ao instalar na Fase 3; se houver incompatibilidade de peer dep em qualquer efeito específico, isolar pipeline nativo `EffectComposer` da biblioteca `postprocessing` sem regredir qualidade visual)
- **`d3-force-3d@^3.0.6`** executando **exclusivamente em Web Worker** (`src/workers/graph-layout.worker.ts`) com seed determinística para não bloquear a main thread
- **`gsap`** (Webflow Standard No-Charge License) exclusivamente como **único proprietário** das transições de câmera (posição + target), cancelável instantaneamente ao primeiro input do usuário (`orbit`, `pan`, `zoom`, `Esc`, novo clique)

### 2.2 Fronteira Modular (`src/engines/spatial-3d/`)
O motor 3D fica encapsulado em:
```text
src/engines/spatial-3d/
├── scene/        # composição da cena, fundo Midnight #0F172A, iluminação Steel/Aurora
├── camera/       # rig de câmera, GSAP flights, histórico de poses, compensação de inspector
├── layout/       # contrato do Web Worker d3-force-3d, normalização XYZ, atualizações incrementais
├── materials/    # materiais PBR (foco) e instanciados leves (distância)
├── shaders/      # GLSL Fresnel/edge rim, refração controlada, névoa/cone volumétrico procedural, partículas GPU
├── effects/      # selective bloom, DOF em foco, edge flow seletivo
├── interaction/  # raycasting por instanceId, máquina de estados, toque/gestos, teclado
├── lod/          # semantic zoom com histerese (Universe → Mid → Focus), atlas/overlay limitado de labels
├── quality/      # detector de frame time, perfis Ultra/High/Balanced/Performance, context loss handler
└── telemetry/    # coletor de p50/p95 frame time, draw calls, geometrias/texturas em memória (dev/benchmark)
```
- **Regra de ouro de performance:** Nenhum `setState` React dentro de `useFrame`. Todo estado por frame vive em `Float32Array`, buffers GPU e `refs`. Zustand guarda apenas estado discreto de UI (`selectedNodeId`, `mode`, `cameraState`, `qualityProfile`).
- **Isolamento de bundle:** Todo o motor `src/engines/spatial-3d/` é carregado via `next/dynamic(..., { ssr: false })` somente na rota do Graph (e arte leve/independente e lazy na Landing, sem bloquear FCP/LCP).

### 2.3 Gramática Visual, Interação e Modos
- **Contrato de dados real:** `GraphSnapshot { nodes, edges, revision }` alimentado exclusivamente por entidades autorizadas do workspace (`sources`, `concepts`, `notes`, `documents`, `canvases` e `knowledge_edges` com `status: confirmed | proposed | rejected` e `evidenceIds`).
- **Diferenciação morfológica (forma + legenda, não só cor):**
  - Fontes: poliedro/corpo facetado com núcleo translúcido (`InstancedMesh` + shader Fresnel/refração leve);
  - Conceitos: esferas menores;
  - Notas: cápsulas/placas;
  - Documentos: sólidos retangulares;
  - Canvas: marcador espacial distinto (quando exibido).
- **Arestas:** `BufferGeometry` em lote — sólidas (confirmadas), tracejadas (sugeridas), indicador próprio (manuais); `edge flow` animado somente em conexões do nó focado/selecionado.
- **Máquina de estados de câmera:** `overview → selecting → flying → focused → inspecting → returning → overview`. Voo de 600–1000ms com compensação de enquadramento quando o Inspector lateral/bottom sheet está aberto; abrir a fonte no Source Reader preserva a pose para retorno.
- **Ordem de entrega na Fase 3:** `Universe`, `Focus` e `Cluster` completos como P0; `Path` (BFS em arestas confirmadas, explicitando ausência de caminho) entregue após base validada.

### 2.4 Perfis Gráficos Adaptativos e Degradação Honesta
- **Auto inicia em `Balanced`** (DPR cap `1.25`, bloom leve, DOF off ou só foco, volume halo, partículas `0.35x`).
- Após warmup (~2s), avalia média móvel de frame time:
  - `> 22 ms` sustentados por `~3 s` → desce um nível (`Balanced → Performance`);
  - `< 14 ms` sustentados por `~10 s` → testa subir (`Balanced → High → Ultra`), com cooldown de `10 s` para impedir oscilação.
- **`prefers-reduced-motion` tem precedência absoluta:** desliga partículas/movimento contínuo e troca voo de câmera por transição imediata/curta mantendo o espaço 3D real.
- **Render sob demanda & ciclo de vida:** Pausa automática quando `document.hidden === true`; render sob demanda quando a cena está estática; `dispose()` completo de geometrias, materiais, render targets, workers e event listeners ao desmontar.
- **Sem WebGL2 ou em `webglcontextlost`:** Exibe explicação clara, botão de retry/recuperação e **lista pesquisável e acessível de nós, clusters e conexões** (com navegação direta para cada fonte/nota/documento) — **jamais** cai para um grafo 2D falso.

### 2.5 Plano de Benchmark Mensurável (Fase 3)
Executar suíte determinística de fixtures com **100**, **500** e **1.000 nós** (densidades controladas) registrando no `docs/PROGRESS.md`:
- hardware/SO/browser exatos (ex.: Apple M1 8 GB — Chromium, Safari macOS, Firefox; mobile Safari/Chromium quando disponível);
- resolução/DPR efetivo, perfil gráfico ativo, contagem de nós/arestas e draw calls;
- **p50 e p95 frame time (ms)** — meta orientativa desktop ≤ 20 ms p95 (~60 FPS) em 100–500 nós no perfil adequado; mobile ≥ 30 FPS sustentados como piso-alvo no perfil adaptado;
- teste de estresse: montar/desmontar rota do Graph **10 vezes seguidas** verificando estabilidade de memória JS/WebGL (sem vazamento perceptível), simulação de `WEBGL_lose_context`, cancelamento de voo mid-flight e troca de workspace.

---

## 3. Riscos e Pendências para Verificação na Fase 3

1. **Compatibilidade exata de `@react-three/postprocessing` + `three` em React 19:** Validar no momento da instalação na Fase 3; caso `@react-three/postprocessing` apresente regressão com a versão corrente do `three`, usar wrapper próprio sobre `postprocessing` (MIT) integrado ao `useFrame` do R3F v9.
2. **Estabilidade de memória em Apple M1 8 GB + mobile Safari iOS:** Limitar render targets de pós-processamento (half-float quando suportado, resolução reduzida para volume/bloom) e manter labels DOM estritamente limitados (máx. ~20–30 rótulos prioritários visíveis simultaneamente via culling/LOD).
3. **Teste em hardware mobile real:** Dependerá de dispositivo físico disponível ao proprietário ou simulador (registrando exatamente em qual hardware foi medido, sem extrapolar promessas).

---

## 4. Consequências

- **Positivas:** Garante Graph 3D Nível 3 genuíno, fluido, acessível e desacoplado do restante da aplicação, sem poluir o bundle das demais rotas.
- **Trade-offs:** Maior disciplina de engenharia em gerenciamento de memória WebGL e shaders GLSL, compensada por fronteira modular clara e telemetria real desde o primeiro protótipo.
