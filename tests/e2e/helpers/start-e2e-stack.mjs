import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";

const NEXT_PORT = Number.parseInt(process.env.PLAYWRIGHT_PORT ?? "3100", 10);
const NEXT_HOST = "127.0.0.1";
const BASE_URL = `http://${NEXT_HOST}:${NEXT_PORT}`;
const TEST_AUTH_SECRET =
  process.env.BETTER_AUTH_SECRET && process.env.BETTER_AUTH_SECRET.length >= 32
    ? process.env.BETTER_AUTH_SECRET
    : "vertex-e2e-test-secret-0123456789abcdef0123456789abcdef0123456789";

function encodeStartupResponse() {
  const frames = [];

  // AuthenticationOk ('R', len=8, code=0)
  const authOk = Buffer.alloc(9);
  authOk[0] = 0x52;
  authOk.writeInt32BE(8, 1);
  authOk.writeInt32BE(0, 5);
  frames.push(authOk);

  const params = [
    ["server_version", "17.5"],
    ["client_encoding", "UTF8"],
    ["server_encoding", "UTF8"],
    ["DateStyle", "ISO, MDY"],
    ["TimeZone", "UTC"],
    ["standard_conforming_strings", "on"],
    ["integer_datetimes", "on"],
  ];

  for (const [key, val] of params) {
    const kBuf = Buffer.from(`${key}\0`, "utf8");
    const vBuf = Buffer.from(`${val}\0`, "utf8");
    const frame = Buffer.alloc(1 + 4 + kBuf.length + vBuf.length);
    frame[0] = 0x53; // 'S' ParameterStatus
    frame.writeInt32BE(4 + kBuf.length + vBuf.length, 1);
    kBuf.copy(frame, 5);
    vBuf.copy(frame, 5 + kBuf.length);
    frames.push(frame);
  }

  // BackendKeyData ('K', len=12, pid=1, secret=1)
  const bkd = Buffer.alloc(13);
  bkd[0] = 0x4b;
  bkd.writeInt32BE(12, 1);
  bkd.writeInt32BE(1, 5);
  bkd.writeInt32BE(1, 9);
  frames.push(bkd);

  // ReadyForQuery ('Z', len=5, 'I')
  const rfq = Buffer.alloc(6);
  rfq[0] = 0x5a;
  rfq.writeInt32BE(5, 1);
  rfq[5] = 0x49; // 'I'
  frames.push(rfq);

  return Buffer.concat(frames);
}

/**
 * Servidor PostgreSQL TCP descartável (wire-protocol v3 sobre PGlite 17 + pgvector).
 * Exclusivo para a suíte E2E local — permite testar pg.Pool, pnpm db:migrate e Better Auth reais
 * sem tocar em bancos externos nem alterar código de produção.
 */
async function startPgliteTcpServer() {
  const pglite = new PGlite({ extensions: { vector } });
  await pglite.waitReady;

  let serialQueue = Promise.resolve();

  const server = net.createServer((socket) => {
    let started = false;
    let pending = Buffer.alloc(0);

    const processBuffer = () => {
      while (pending.length > 0) {
        if (!started) {
          if (pending.length < 8) return;
          const msgLen = pending.readInt32BE(0);
          if (pending.length < msgLen) return;

          const code = pending.readInt32BE(4);
          const packet = pending.subarray(0, msgLen);
          pending = pending.subarray(msgLen);

          // SSLRequest (80877103 = 0x04d2162f) -> responder 'N' (sem SSL em loopback local)
          if (msgLen === 8 && code === 80877103) {
            if (!socket.destroyed) socket.write(Buffer.from("N"));
            continue;
          }

          // CancelRequest (80877102)
          if (msgLen === 16 && code === 80877102) {
            socket.end();
            return;
          }

          // StartupMessage (v3.0 = 196608)
          if (packet.length >= 8 && code === 196608) {
            started = true;
            if (!socket.destroyed) socket.write(encodeStartupResponse());
            continue;
          }

          socket.destroy();
          return;
        }

        // Acumula todos os frames completos disponíveis no buffer
        const batch = [];
        let cursor = 0;
        let terminated = false;

        while (cursor + 5 <= pending.length) {
          const msgType = pending[cursor];
          const msgLen = pending.readInt32BE(cursor + 1);
          const frameLen = 1 + msgLen;
          if (cursor + frameLen > pending.length) break;

          const frame = pending.subarray(cursor, cursor + frameLen);
          cursor += frameLen;

          if (msgType === 0x58) {
            // 'X' Terminate: fecha socket sem enviar ao single-user backend PGlite
            terminated = true;
            break;
          }
          batch.push(frame);
        }

        if (cursor === 0 && !terminated) {
          return;
        }

        pending = pending.subarray(cursor);

        if (batch.length > 0) {
          const payload = Buffer.concat(batch);
          serialQueue = serialQueue
            .then(async () => {
              const reply = await pglite.execProtocolRaw(new Uint8Array(payload));
              if (reply.length > 0 && !socket.destroyed) {
                socket.write(Buffer.from(reply));
              }
            })
            .catch((err) => {
              console.error("[e2e:pg] Erro wire protocol:", err);
              socket.destroy();
            });
        }

        if (terminated) {
          serialQueue = serialQueue.then(() => {
            if (!socket.destroyed) socket.end();
          });
          return;
        }
      }
    };

    socket.on("data", (chunk) => {
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
      processBuffer();
    });
  });

  await new Promise((resolve) => server.listen(0, NEXT_HOST, resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    databaseUrl: `postgresql://postgres:postgres@${NEXT_HOST}:${port}/vertex_e2e`,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      await pglite.close();
    },
  };
}

function runCommand(cmd, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: "inherit",
      env,
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Comando ${cmd} ${args.join(" ")} saiu com código ${code}`));
    });
    child.on("error", reject);
  });
}

async function main() {
  const externalDbUrl = process.env.E2E_DATABASE_URL?.trim();
  let pgServer = null;
  let databaseUrl = externalDbUrl;

  if (!databaseUrl) {
    pgServer = await startPgliteTcpServer();
    databaseUrl = pgServer.databaseUrl;
    console.log(`[e2e:stack] Banco PostgreSQL de testes (PGlite TCP) ativo em ${databaseUrl}`);
  } else {
    console.log("[e2e:stack] Usando banco externo definido em E2E_DATABASE_URL");
  }

  const tempBlobDir = fs.mkdtempSync(path.join(os.tmpdir(), "vertex-e2e-blobs-"));

  const runtimeEnv = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    DATABASE_URL_UNPOOLED: databaseUrl,
    BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
    BETTER_AUTH_URL: BASE_URL,
    VERTEX_DB_POOL_MAX: "1",
    VERTEX_ALLOW_LOCAL_BLOB: "1",
    VERTEX_LOCAL_BLOB_DIR: tempBlobDir,
    VERTEX_E2E_RELAX_RATE_LIMIT: "1",
    BLOB_READ_WRITE_TOKEN: "",
    GOOGLE_GENERATIVE_AI_API_KEY: "",
    AI_GENERATION_MODEL: "",
    AI_EMBEDDING_MODEL: "",
  };

  // Aplica migrations reais usando o script oficial do projeto (pnpm db:migrate)
  await runCommand("pnpm", ["db:migrate"], runtimeEnv);

  // Sobe o servidor Next.js real de produção contra o banco de testes
  const nextProc = spawn("pnpm", ["start", "-p", String(NEXT_PORT), "-H", NEXT_HOST], {
    stdio: "inherit",
    env: runtimeEnv,
  });

  const cleanup = async () => {
    if (!nextProc.killed) {
      nextProc.kill("SIGTERM");
    }
    if (pgServer) {
      await pgServer.close().catch(() => {});
    }
    fs.rmSync(tempBlobDir, { recursive: true, force: true });
  };

  process.on("SIGINT", async () => {
    await cleanup();
    process.exit(0);
  });
  process.on("SIGTERM", async () => {
    await cleanup();
    process.exit(0);
  });

  nextProc.on("exit", async (code) => {
    if (pgServer) {
      await pgServer.close().catch(() => {});
    }
    fs.rmSync(tempBlobDir, { recursive: true, force: true });
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error("[e2e:stack] Falha ao iniciar ambiente E2E:", err);
  process.exit(1);
});
