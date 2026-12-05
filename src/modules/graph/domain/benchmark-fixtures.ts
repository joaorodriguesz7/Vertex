import type {
  GraphClusterDTO,
  GraphEdgeDTO,
  GraphEdgeOrigin,
  GraphEdgeStatus,
  GraphEvidenceDTO,
  GraphNodeDTO,
  GraphNodeKind,
  GraphSnapshot,
} from "./types";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CLUSTER_THEMES = [
  { id: "arquitetura", label: "Arquitetura & Sistemas" },
  { id: "epistemologia", label: "Epistemologia & Evidência" },
  { id: "cognicao", label: "Cognição Espacial" },
  { id: "computacao-grafica", label: "Computação Gráfica" },
  { id: "pesquisa-empirica", label: "Pesquisa Empírica" },
  { id: "sintese-editorial", label: "Síntese Editorial" },
  { id: "recuperacao-semantica", label: "Recuperação Semântica" },
  { id: "governanca-dados", label: "Governança & Privacidade" },
];

const TOPIC_PREFIXES: Record<GraphNodeKind, string[]> = {
  source: ["Artigo", "Relatório", "Monografia", "Estudo", "Referência"],
  concept: ["Conceito", "Princípio", "Modelo", "Teorema", "Critério"],
  note: ["Nota", "Anotação", "Hipótese", "Síntese"],
  document: ["Documento", "Ensaio", "Rascunho", "Memorial"],
  canvas: ["Mapa", "Quadro", "Diagrama"],
};

function makeDeterministicUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, "0");
  return `${prefix}-0000-4000-8000-${hex}`;
}

/**
 * Gera fixtures determinísticas (100, 500, 1000 nós) em densidade controlada
 * exclusivamente para testes automatizados e suíte de benchmarks de hardware.
 * NUNCA utilizar como dado fictício em workspaces de produção.
 */
export function generateDeterministicGraphFixture(
  nodeCount: number,
  seed = 20261205,
): GraphSnapshot {
  const rng = mulberry32(seed + nodeCount * 31);
  const workspaceId = "00000000-0000-4000-8000-000000000300";
  const clusterCount = Math.min(CLUSTER_THEMES.length, Math.max(3, Math.round(Math.sqrt(nodeCount) / 2.2)));
  const activeClusters = CLUSTER_THEMES.slice(0, clusterCount);

  const nodes: GraphNodeDTO[] = [];
  const evidenceById: Record<string, GraphEvidenceDTO> = {};
  const clusterNodesMap = new Map<string, string[]>();

  const kindsWeighted: GraphNodeKind[] = [
    "source",
    "source",
    "source",
    "concept",
    "concept",
    "concept",
    "concept",
    "note",
    "note",
    "document",
    "canvas",
  ];

  for (let i = 0; i < nodeCount; i += 1) {
    const cluster = activeClusters[i % activeClusters.length]!;
    const kind = i < activeClusters.length ? "source" : kindsWeighted[Math.floor(rng() * kindsWeighted.length)]!;
    const prefixes = TOPIC_PREFIXES[kind];
    const prefix = prefixes[i % prefixes.length]!;
    const id = makeDeterministicUuid("11111111", i + 1);
    const resourceId = makeDeterministicUuid("22222222", i + 1);

    const list = clusterNodesMap.get(cluster.id) ?? [];
    list.push(id);
    clusterNodesMap.set(cluster.id, list);

    if (kind === "source") {
      const chunkId = makeDeterministicUuid("44444444", i + 1);
      evidenceById[chunkId] = {
        chunkId,
        sourceId: resourceId,
        sourceTitle: `${prefix} ${cluster.label} #${i + 1}`,
        pageStart: (i % 12) + 1,
        pageEnd: (i % 12) + 1,
        excerpt: `Trecho verificável da fixture determinística #${i + 1} pertencente ao domínio ${cluster.label}, utilizado exclusivamente para validação de performance espacial e navegação.`,
        sectionPath: `Seção ${(i % 5) + 1}`,
      };
    }

    nodes.push({
      id,
      kind,
      label: `${prefix} · ${cluster.label.split(" ")[0]} ${i + 1}`,
      resourceId,
      clusterId: cluster.id,
      clusterLabel: cluster.label,
      degree: 0,
      centrality: 0,
      summary:
        kind === "source"
          ? `Fonte indexada no agrupamento ${cluster.label}.`
          : `Entidade estrutural vinculada ao agrupamento ${cluster.label}.`,
      metadata:
        kind === "source"
          ? { sourceType: i % 3 === 0 ? "pdf" : "md", pageCount: (i % 24) + 3, status: "ready", chunkCount: 6 }
          : { provenance: "fixture" },
      href: kind === "source" ? `/w/${workspaceId}/sources/${resourceId}` : null,
      updatedAt: "2026-12-05T12:00:00.000Z",
    });
  }

  const edges: GraphEdgeDTO[] = [];
  const seenPairs = new Set<string>();
  const evidenceKeys = Object.keys(evidenceById);

  const addEdge = (
    fromIdx: number,
    toIdx: number,
    relationKind: string,
    origin: GraphEdgeOrigin,
    status: GraphEdgeStatus,
  ) => {
    if (fromIdx === toIdx) return;
    const fromId = nodes[fromIdx]!.id;
    const toId = nodes[toIdx]!.id;
    const key = fromId < toId ? `${fromId}:${toId}` : `${toId}:${fromId}`;
    if (seenPairs.has(key)) return;
    seenPairs.add(key);

    const evidenceId = evidenceKeys.length > 0 ? evidenceKeys[(fromIdx + toIdx) % evidenceKeys.length]! : undefined;
    edges.push({
      id: makeDeterministicUuid("33333333", edges.length + 1),
      fromNodeId: fromId,
      toNodeId: toId,
      relationKind,
      origin,
      status,
      evidenceIds: evidenceId ? [evidenceId] : [],
      createdAt: "2026-12-05T12:00:00.000Z",
    });
  };

  // 1. Espinha dorsal intra-cluster (garante conectividade real e navegabilidade BFS)
  for (let i = 0; i < nodeCount; i += 1) {
    const clusterIdx = i % activeClusters.length;
    const hubIdx = clusterIdx;
    if (i !== hubIdx) {
      const status: GraphEdgeStatus = rng() < 0.78 ? "confirmed" : "proposed";
      const origin: GraphEdgeOrigin = status === "confirmed" ? (rng() < 0.3 ? "manual" : "citation") : "lexical_cooccurrence";
      addEdge(i, hubIdx, origin === "manual" ? "manual_link" : "mentions", origin, status);
    }

    // Conexão local adicional dentro do cluster
    const prevInCluster = i - activeClusters.length;
    if (prevInCluster >= 0 && rng() < 0.52) {
      const status: GraphEdgeStatus = rng() < 0.72 ? "confirmed" : "proposed";
      addEdge(
        i,
        prevInCluster,
        status === "confirmed" ? "supports" : "shares_concept",
        status === "confirmed" ? "citation" : "lexical_cooccurrence",
        status,
      );
    }
  }

  // 2. Pontes inter-cluster (mantém o universo conectado com densidade realista ~1.7-2.2 arestas/nó)
  const bridgeCount = Math.max(activeClusters.length, Math.floor(nodeCount * 0.22));
  for (let b = 0; b < bridgeCount; b += 1) {
    const a = Math.floor(rng() * nodeCount);
    const target = Math.floor(rng() * nodeCount);
    const status: GraphEdgeStatus = rng() < 0.65 ? "confirmed" : "proposed";
    addEdge(
      a,
      target,
      status === "confirmed" ? "references" : "shares_concept",
      status === "confirmed" ? "manual" : "lexical_cooccurrence",
      status,
    );
  }

  // Calcular grau e centralidade normalizada
  const degreeMap = new Map<string, number>();
  for (const edge of edges) {
    if (edge.status === "rejected") continue;
    degreeMap.set(edge.fromNodeId, (degreeMap.get(edge.fromNodeId) ?? 0) + 1);
    degreeMap.set(edge.toNodeId, (degreeMap.get(edge.toNodeId) ?? 0) + 1);
  }

  let maxDegree = 1;
  for (const deg of degreeMap.values()) {
    if (deg > maxDegree) maxDegree = deg;
  }

  for (const node of nodes) {
    const deg = degreeMap.get(node.id) ?? 0;
    node.degree = deg;
    node.centrality = Number((deg / maxDegree).toFixed(4));
  }

  const clusters: GraphClusterDTO[] = activeClusters.map((c) => {
    const ids = clusterNodesMap.get(c.id) ?? [];
    return {
      id: c.id,
      label: c.label,
      nodeIds: ids,
      count: ids.length,
    };
  });

  const confirmedEdges = edges.filter((e) => e.status === "confirmed").length;
  const proposedEdges = edges.filter((e) => e.status === "proposed").length;

  return {
    workspaceId,
    revision: `fixture-${nodeCount}-${seed}`,
    nodes,
    edges,
    clusters,
    evidenceById,
    stats: {
      totalNodes: nodes.length,
      totalEdges: edges.length,
      confirmedEdges,
      proposedEdges,
      clusterCount: clusters.length,
    },
  };
}
