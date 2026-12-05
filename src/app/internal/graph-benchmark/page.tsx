import { notFound } from "next/navigation";
import { isLocalTestModeAllowed } from "@/server/security/diagnostics";
import { generateDeterministicGraphFixture } from "@/modules/graph/domain/benchmark-fixtures";
import { GraphBenchmarkClient } from "./benchmark-client";

export const dynamic = "force-dynamic";

/**
 * Harness interno de benchmark de hardware (100/500/1000 nós determinísticos).
 * Estritamente bloqueado com HTTP 404 salvo em ambiente local/loopback com VERTEX_ENABLE_BENCHMARK_HARNESS=1.
 * Nunca expõe dados fictícios em produção.
 */
export default async function InternalGraphBenchmarkPage({
  searchParams,
}: {
  searchParams: Promise<{ nodes?: string; seed?: string }>;
}) {
  if (process.env.VERTEX_ENABLE_BENCHMARK_HARNESS !== "1" || !isLocalTestModeAllowed()) {
    notFound();
  }

  const sp = await searchParams;
  const rawNodes = sp.nodes ? Number.parseInt(sp.nodes, 10) : 100;
  const clampedNodes = Number.isFinite(rawNodes)
    ? Math.max(10, Math.min(1000, rawNodes))
    : 100;
  const rawSeed = sp.seed ? Number.parseInt(sp.seed, 10) : 20261205;
  const seed = Number.isFinite(rawSeed) ? rawSeed : 20261205;

  const snapshot = generateDeterministicGraphFixture(clampedNodes, seed);

  return <GraphBenchmarkClient snapshot={snapshot} />;
}
