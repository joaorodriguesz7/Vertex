import type { GraphEdgeDTO, GraphSnapshot } from "./types";

export interface PathSearchResult {
  found: boolean;
  nodeIds: string[];
  edgeIds: string[];
  hopCount: number;
  usedProposedEdges: boolean;
  reason?: string;
}

/**
 * Busca o menor caminho verificável entre dois nós usando BFS.
 * Por padrão percorre apenas arestas com status === "confirmed".
 */
export function findShortestPathBFS(
  snapshot: Pick<GraphSnapshot, "nodes" | "edges">,
  fromNodeId: string,
  toNodeId: string,
  options?: { includeProposed?: boolean },
): PathSearchResult {
  const includeProposed = options?.includeProposed ?? false;
  const nodeExists = new Set(snapshot.nodes.map((n) => n.id));

  if (!nodeExists.has(fromNodeId) || !nodeExists.has(toNodeId)) {
    return {
      found: false,
      nodeIds: [],
      edgeIds: [],
      hopCount: 0,
      usedProposedEdges: false,
      reason: "Um ou ambos os nós selecionados não pertencem ao snapshot atual.",
    };
  }

  if (fromNodeId === toNodeId) {
    return {
      found: true,
      nodeIds: [fromNodeId],
      edgeIds: [],
      hopCount: 0,
      usedProposedEdges: false,
    };
  }

  const allowedEdges = snapshot.edges.filter((edge) =>
    includeProposed ? edge.status !== "rejected" : edge.status === "confirmed",
  );

  const adjacency = new Map<string, Array<{ neighborId: string; edge: GraphEdgeDTO }>>();
  for (const edge of allowedEdges) {
    const listA = adjacency.get(edge.fromNodeId) ?? [];
    listA.push({ neighborId: edge.toNodeId, edge });
    adjacency.set(edge.fromNodeId, listA);

    const listB = adjacency.get(edge.toNodeId) ?? [];
    listB.push({ neighborId: edge.fromNodeId, edge });
    adjacency.set(edge.toNodeId, listB);
  }

  const visited = new Set<string>([fromNodeId]);
  const parent = new Map<string, { prevNodeId: string; edge: GraphEdgeDTO }>();
  const queue: string[] = [fromNodeId];

  let found = false;
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current === toNodeId) {
      found = true;
      break;
    }

    const neighbors = adjacency.get(current) ?? [];
    // Ordenação determinística por ID para estabilidade de caminho
    neighbors.sort((a, b) => a.neighborId.localeCompare(b.neighborId));

    for (const entry of neighbors) {
      if (visited.has(entry.neighborId)) continue;
      visited.add(entry.neighborId);
      parent.set(entry.neighborId, { prevNodeId: current, edge: entry.edge });
      if (entry.neighborId === toNodeId) {
        found = true;
        break;
      }
      queue.push(entry.neighborId);
    }
    if (found) break;
  }

  if (!found) {
    return {
      found: false,
      nodeIds: [],
      edgeIds: [],
      hopCount: 0,
      usedProposedEdges: false,
      reason: includeProposed
        ? "Nenhum caminho conectado encontrado entre os dois nós neste workspace."
        : "Nenhum caminho verificado (arestas confirmadas) encontrado entre os dois nós. Você pode revisar relações sugeridas ou criar um vínculo fundamentado.",
    };
  }

  const nodeIds: string[] = [];
  const edgeIds: string[] = [];
  let usedProposedEdges = false;
  let cursor: string | undefined = toNodeId;

  while (cursor) {
    nodeIds.push(cursor);
    if (cursor === fromNodeId) break;
    const step = parent.get(cursor);
    if (!step) break;
    edgeIds.push(step.edge.id);
    if (step.edge.status === "proposed") {
      usedProposedEdges = true;
    }
    cursor = step.prevNodeId;
  }

  nodeIds.reverse();
  edgeIds.reverse();

  return {
    found: true,
    nodeIds,
    edgeIds,
    hopCount: edgeIds.length,
    usedProposedEdges,
  };
}

export interface NodeNeighborhood {
  centerId: string;
  neighborIds: Set<string>;
  edgeIds: Set<string>;
}

export function getNodeNeighborhood(
  snapshot: Pick<GraphSnapshot, "edges">,
  centerId: string,
  depth = 1,
): NodeNeighborhood {
  const neighborIds = new Set<string>([centerId]);
  const edgeIds = new Set<string>();
  let frontier = new Set<string>([centerId]);

  for (let d = 0; d < depth; d += 1) {
    const nextFrontier = new Set<string>();
    for (const edge of snapshot.edges) {
      if (edge.status === "rejected") continue;
      const fromIn = frontier.has(edge.fromNodeId);
      const toIn = frontier.has(edge.toNodeId);
      if (fromIn || toIn) {
        edgeIds.add(edge.id);
        if (!neighborIds.has(edge.fromNodeId)) {
          neighborIds.add(edge.fromNodeId);
          nextFrontier.add(edge.fromNodeId);
        }
        if (!neighborIds.has(edge.toNodeId)) {
          neighborIds.add(edge.toNodeId);
          nextFrontier.add(edge.toNodeId);
        }
      }
    }
    frontier = nextFrontier;
    if (frontier.size === 0) break;
  }

  return { centerId, neighborIds, edgeIds };
}

export function normalizeConceptLabel(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PT_EN_STOPWORDS = new Set([
  "a", "as", "o", "os", "um", "uma", "uns", "umas", "de", "do", "da", "dos", "das",
  "em", "no", "na", "nos", "nas", "por", "para", "com", "sem", "sob", "sobre", "entre",
  "ate", "apos", "ante", "contra", "desde", "que", "quem", "qual", "quais", "como",
  "onde", "quando", "porque", "pois", "mas", "porem", "contudo", "todavia", "entretanto",
  "ou", "nem", "se", "caso", "enquanto", "ainda", "ja", "nao", "sim", "tambem", "muito",
  "muita", "muitos", "muitas", "pouco", "pouca", "mais", "menos", "maior", "menor",
  "melhor", "pior", "todo", "toda", "todos", "todas", "outro", "outra", "outros", "outras",
  "mesmo", "mesma", "este", "esta", "estes", "estas", "esse", "essa", "esses", "essas",
  "aquele", "aquela", "isto", "isso", "aquilo", "ser", "estar", "ter", "haver", "fazer",
  "poder", "dever", "ir", "vir", "dizer", "ver", "dar", "saber", "querer", "foi", "eram",
  "sao", "seja", "sejam", "sendo", "sido", "tem", "tinha", "foram", "sera", "serao",
  "pode", "podem", "deve", "devem", "faz", "fazem", "ha", "houve", "seu", "sua", "seus",
  "suas", "meu", "minha", "nosso", "nossa", "ele", "ela", "eles", "elas", "nos", "vos",
  "ao", "aos", "pelo", "pela", "pelos", "pelas", "numa", "num", "deste", "desta", "desse",
  "dessa", "neste", "nesta", "nesse", "nessa", "forma", "modo", "parte", "parte", "atraves",
  "partir", "assim", "entao", "logo", "portanto", "cada", "apenas", "somente", "bem",
  "the", "and", "for", "with", "that", "this", "from", "into", "over", "under", "about",
  "between", "their", "there", "these", "those", "which", "while", "where", "when", "have",
  "has", "had", "were", "been", "being", "will", "would", "should", "could", "also", "more",
  "most", "other", "such", "only", "than", "then", "them", "they", "what", "your", "some",
]);

export interface LexicalChunkInput {
  chunkId: string;
  sourceId: string;
  text: string;
}

export interface DiscoveredConceptCandidate {
  normalizedLabel: string;
  displayLabel: string;
  sourceIds: string[];
  evidenceChunkIds: string[];
  score: number;
}

/**
 * Extração lexical determinística, 100% local e sem IA paga,
 * ancorada estritamente nos trechos reais (source_chunks) do workspace.
 */
export function extractLexicalConceptsFromChunks(
  chunks: LexicalChunkInput[],
  maxConcepts = 14,
): DiscoveredConceptCandidate[] {
  if (chunks.length === 0) return [];

  const termStats = new Map<
    string,
    {
      displayCounts: Map<string, number>;
      sourceIds: Set<string>;
      chunkIds: Set<string>;
      totalOccurrences: number;
    }
  >();

  for (const chunk of chunks) {
    const rawTokens = chunk.text.match(/[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9-]{3,32}/g) ?? [];
    const seenInChunk = new Set<string>();

    for (const token of rawTokens) {
      const normalized = normalizeConceptLabel(token);
      if (normalized.length < 4 || /^\d+$/.test(normalized) || PT_EN_STOPWORDS.has(normalized)) {
        continue;
      }

      let entry = termStats.get(normalized);
      if (!entry) {
        entry = {
          displayCounts: new Map(),
          sourceIds: new Set(),
          chunkIds: new Set(),
          totalOccurrences: 0,
        };
        termStats.set(normalized, entry);
      }

      entry.totalOccurrences += 1;
      const cleanDisplay =
        token.charAt(0).toUpperCase() + token.slice(1).toLowerCase();
      entry.displayCounts.set(cleanDisplay, (entry.displayCounts.get(cleanDisplay) ?? 0) + 1);

      if (!seenInChunk.has(normalized)) {
        seenInChunk.add(normalized);
        entry.sourceIds.add(chunk.sourceId);
        entry.chunkIds.add(chunk.chunkId);
      }
    }
  }

  const distinctSources = new Set(chunks.map((c) => c.sourceId)).size;
  const candidates: DiscoveredConceptCandidate[] = [];

  for (const [normalizedLabel, stats] of termStats.entries()) {
    const sourceSpread = stats.sourceIds.size;
    const chunkSpread = stats.chunkIds.size;

    // Quando há múltiplas fontes, priorizamos conceitos compartilhados ou recorrentes
    const qualifies =
      distinctSources >= 2
        ? sourceSpread >= 2 || (chunkSpread >= 2 && stats.totalOccurrences >= 3)
        : stats.totalOccurrences >= 2;

    if (!qualifies) continue;

    let displayLabel = normalizedLabel;
    let bestCount = -1;
    for (const [label, count] of stats.displayCounts.entries()) {
      if (count > bestCount || (count === bestCount && label.localeCompare(displayLabel) < 0)) {
        bestCount = count;
        displayLabel = label;
      }
    }

    const score = sourceSpread * 4 + chunkSpread * 1.5 + Math.log2(stats.totalOccurrences + 1);
    candidates.push({
      normalizedLabel,
      displayLabel,
      sourceIds: Array.from(stats.sourceIds).sort(),
      evidenceChunkIds: Array.from(stats.chunkIds).sort().slice(0, 6),
      score,
    });
  }

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.normalizedLabel.localeCompare(b.normalizedLabel);
  });

  return candidates.slice(0, maxConcepts);
}
