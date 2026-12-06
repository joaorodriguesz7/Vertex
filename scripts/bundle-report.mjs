#!/usr/bin/env node
/**
 * Relatório real de isolamento de bundle JS por rota após `pnpm build` (Next.js 16 Turbopack).
 * Verifica:
 * 1. Tamanho real (raw + gzip) dos chunks client JS por rota App Router.
 * 2. Isolamento de dependências pesadas:
 *    - @tiptap / prosemirror NÃO entram no bundle estático inicial da Landing, Auth ou Workspaces.
 *    - @xyflow/react NÃO entra no bundle estático inicial fora de /canvas.
 *    - @react-three/fiber / postprocessing / d3-force-3d NÃO entram fora de /graph.
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const NEXT_DIR = path.resolve(process.cwd(), ".next");
const CHUNKS_DIR = path.join(NEXT_DIR, "static", "chunks");

if (!fs.existsSync(CHUNKS_DIR)) {
  console.error("Erro: .next/static/chunks não encontrado. Execute `pnpm build` antes.");
  process.exit(1);
}

const chunkFiles = fs
  .readdirSync(CHUNKS_DIR)
  .filter((f) => f.endsWith(".js"))
  .map((file) => {
    const full = path.join(CHUNKS_DIR, file);
    const buf = fs.readFileSync(full);
    const text = buf.toString("utf8");
    const gzipBytes = zlib.gzipSync(buf, { level: 6 }).byteLength;
    return {
      file,
      rawBytes: buf.byteLength,
      gzipBytes,
      hasTiptap: text.includes("ProseMirror") || text.includes("@tiptap"),
      hasXyflow: text.includes("react-flow__") || text.includes("xyflow"),
      hasR3FOrPostproc:
        text.includes("EffectComposer") ||
        text.includes("d3-force-3d") ||
        text.includes("react-three-fiber"),
      hasThreeCore: text.includes("WebGLRenderer"),
      hasPdfjs: text.includes("pdfjs-dist") || text.includes("PDFWorker"),
    };
  });

// Lê os manifests client gerados pelo Next.js 16 App Router por rota
const serverAppDir = path.join(NEXT_DIR, "server", "app");
const routeManifests = [];

function walk(dir, relPrefix = "") {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, `${relPrefix}/${entry.name}`);
    } else if (entry.name === "page_client-reference-manifest.js") {
      const route = relPrefix || "/";
      routeManifests.push({ route, file: full });
    }
  }
}

walk(serverAppDir);

const chunkByName = new Map(chunkFiles.map((c) => [c.file, c]));
// Next.js 16 Turbopack usa prefixos p0/p2 ("/_next/static/chunks/", "static/chunks/") ou caminhos literais
const chunkRegex = /(?:\b[a-z]\d+\+"|static\/chunks\/)([a-zA-Z0-9._-]+\.js)"?/g;

const report = [];
let isolationFailures = 0;

for (const item of routeManifests.sort((a, b) => a.route.localeCompare(b.route))) {
  const rawManifest = fs.readFileSync(item.file, "utf8");
  const referenced = new Set();
  for (const match of rawManifest.matchAll(chunkRegex)) {
    if (match[1] && chunkByName.has(match[1])) {
      referenced.add(match[1]);
    }
  }

  let rawBytes = 0;
  let gzipBytes = 0;
  const flags = {
    tiptap: false,
    xyflow: false,
    r3fGraph: false,
    threeCore: false,
    pdfjs: false,
  };

  for (const name of referenced) {
    const meta = chunkByName.get(name);
    if (!meta) continue;
    rawBytes += meta.rawBytes;
    gzipBytes += meta.gzipBytes;
    if (meta.hasTiptap) flags.tiptap = true;
    if (meta.hasXyflow) flags.xyflow = true;
    if (meta.hasR3FOrPostproc) flags.r3fGraph = true;
    if (meta.hasThreeCore) flags.threeCore = true;
    if (meta.hasPdfjs) flags.pdfjs = true;
  }

  const isNotesOrDocs = item.route.endsWith("/notes") || item.route.endsWith("/documents");
  const isCanvas = item.route.endsWith("/canvas");
  const isGraph = item.route.endsWith("/graph") || item.route.includes("graph-benchmark");

  const warnings = [];
  if (flags.tiptap && !isNotesOrDocs) {
    warnings.push("Tiptap carregado fora de Notes/Documents");
    isolationFailures += 1;
  }
  if (flags.xyflow && !isCanvas) {
    warnings.push("React Flow carregado fora de Canvas");
    isolationFailures += 1;
  }
  if (flags.r3fGraph && !isGraph) {
    warnings.push("R3F/Postprocessing carregado fora de Graph");
    isolationFailures += 1;
  }

  report.push({
    route: item.route,
    chunks: referenced.size,
    rawKb: Number((rawBytes / 1024).toFixed(1)),
    gzipKb: Number((gzipBytes / 1024).toFixed(1)),
    isolated: warnings.length === 0,
    flags,
    warnings,
  });
}

console.log("=== VERTEX Bundle Isolation Report (Client Chunks per Route) ===");
for (const row of report) {
  const tags = Object.entries(row.flags)
    .filter(([, v]) => v)
    .map(([k]) => k)
    .join(", ");
  const status = row.isolated ? "OK" : `FAIL (${row.warnings.join("; ")})`;
  console.log(
    `${row.route.padEnd(40)} | chunks: ${String(row.chunks).padStart(2)} | raw: ${String(row.rawKb).padStart(6)} KB | gzip: ${String(row.gzipKb).padStart(5)} KB | [${tags || "core"}] | ${status}`,
  );
}

const totalChunks = chunkFiles.length;
const largest = [...chunkFiles].sort((a, b) => b.gzipBytes - a.gzipBytes).slice(0, 5);
console.log("\nTop 5 largest client chunks (gzip):");
for (const c of largest) {
  console.log(
    `  - ${c.file}: ${(c.rawBytes / 1024).toFixed(1)} KB raw / ${(c.gzipBytes / 1024).toFixed(1)} KB gzip`,
  );
}
console.log(`\nTotal client chunks: ${totalChunks} | Isolation failures: ${isolationFailures}`);

if (isolationFailures > 0) {
  process.exit(1);
}
