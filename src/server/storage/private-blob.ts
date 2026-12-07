import { createReadStream } from "node:fs";
import { mkdir, open, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import {
  BlobNotFoundError,
  del,
  get as vercelBlobGet,
  head as vercelBlobHead,
  put as vercelBlobPut,
} from "@vercel/blob";
import {
  formatUserSafeMessage,
  isLocalTestModeAllowed,
  isSafeLocalBlobDir,
} from "@/server/security/diagnostics";
import { AppError } from "@/server/security/errors";

export interface PrivateBlobHead {
  sizeBytes: number;
  contentType: string;
}

export interface PrivateBlobSlice {
  data: Uint8Array;
  totalSize: number;
  contentType: string;
}

export interface PrivateBlobStream {
  stream: ReadableStream<Uint8Array>;
  sizeBytes?: number;
  contentType: string;
}

export interface PrivateBlobStorage {
  readonly mode: "vercel-blob" | "local-fs" | "memory";
  putPrivate(
    blobKey: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ blobKey: string; sizeBytes: number }>;
  headPrivate(blobKey: string): Promise<PrivateBlobHead | null>;
  getPrivateBuffer(blobKey: string): Promise<Uint8Array | null>;
  getPrivateStream(blobKey: string): Promise<PrivateBlobStream | null>;
  getPrivateSlice(blobKey: string, start: number, end: number): Promise<PrivateBlobSlice | null>;
  deletePrivate(blobKey: string): Promise<void>;
}

function assertSafeBlobKey(blobKey: string): string {
  const normalized = blobKey.replace(/^\/+/, "");
  if (!normalized || normalized.includes("..") || normalized.includes("\\")) {
    throw new AppError(400, "BAD_REQUEST", "Chave de armazenamento inválida.");
  }
  return normalized;
}

async function streamToUint8Array(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let totalLength = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      totalLength += value.byteLength;
    }
  }

  const out = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

export class VercelBlobPrivateStorage implements PrivateBlobStorage {
  readonly mode = "vercel-blob" as const;

  constructor(private readonly auth: { token?: string; storeId?: string }) {}

  private authOptions(): { token?: string; storeId?: string } {
    if (this.auth.token) {
      return { token: this.auth.token };
    }
    return this.auth.storeId ? { storeId: this.auth.storeId } : {};
  }

  async putPrivate(
    blobKey: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ blobKey: string; sizeBytes: number }> {
    const safeKey = assertSafeBlobKey(blobKey);
    const result = await vercelBlobPut(safeKey, Buffer.from(bytes), {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
      ...this.authOptions(),
    });
    return { blobKey: result.pathname, sizeBytes: bytes.byteLength };
  }

  async headPrivate(blobKey: string): Promise<PrivateBlobHead | null> {
    const safeKey = assertSafeBlobKey(blobKey);
    try {
      const meta = await vercelBlobHead(safeKey, this.authOptions());
      return { sizeBytes: meta.size, contentType: meta.contentType };
    } catch {
      return null;
    }
  }

  async getPrivateBuffer(blobKey: string): Promise<Uint8Array | null> {
    const safeKey = assertSafeBlobKey(blobKey);
    const result = await vercelBlobGet(safeKey, {
      access: "private",
      useCache: false,
      ...this.authOptions(),
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    return streamToUint8Array(result.stream);
  }

  async getPrivateStream(blobKey: string): Promise<PrivateBlobStream | null> {
    const safeKey = assertSafeBlobKey(blobKey);
    const result = await vercelBlobGet(safeKey, {
      access: "private",
      useCache: false,
      ...this.authOptions(),
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    return {
      stream: result.stream,
      sizeBytes: typeof result.blob?.size === "number" ? result.blob.size : undefined,
      contentType: result.blob?.contentType ?? "application/octet-stream",
    };
  }

  async getPrivateSlice(
    blobKey: string,
    start: number,
    end: number,
  ): Promise<PrivateBlobSlice | null> {
    const safeKey = assertSafeBlobKey(blobKey);
    const result = await vercelBlobGet(safeKey, {
      access: "private",
      useCache: false,
      ...this.authOptions(),
    });
    if (!result || result.statusCode !== 200 || !result.stream) {
      return null;
    }
    const full = await streamToUint8Array(result.stream);
    const clampedStart = Math.max(0, Math.min(start, full.byteLength));
    const clampedEnd = Math.max(clampedStart, Math.min(end, full.byteLength - 1));
    return {
      data: full.slice(clampedStart, clampedEnd + 1),
      totalSize: full.byteLength,
      contentType: result.blob?.contentType ?? "application/octet-stream",
    };
  }

  async deletePrivate(blobKey: string): Promise<void> {
    const safeKey = assertSafeBlobKey(blobKey);
    try {
      await del(safeKey, this.authOptions());
    } catch (error) {
      if (error instanceof BlobNotFoundError) {
        return;
      }
      const msg = error instanceof Error ? error.message.toLowerCase() : "";
      if (msg.includes("not found") || msg.includes("404")) {
        return;
      }
      throw new AppError(
        503,
        "SERVICE_UNAVAILABLE",
        "Falha temporária ao remover o arquivo do armazenamento privado. Tente novamente.",
      );
    }
  }
}

export class LocalFilesystemPrivateStorage implements PrivateBlobStorage {
  readonly mode = "local-fs" as const;
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    const envDir =
      isLocalTestModeAllowed() && process.env.VERTEX_LOCAL_BLOB_DIR?.trim()
        ? process.env.VERTEX_LOCAL_BLOB_DIR.trim()
        : undefined;
    const chosenDir =
      rootDir ??
      (envDir && isSafeLocalBlobDir(envDir) ? envDir : undefined) ??
      path.join(/* turbopackIgnore: true */ process.cwd(), ".local-blobs");
    this.rootDir = path.resolve(/* turbopackIgnore: true */ chosenDir);
  }

  private resolveSafePath(blobKey: string): string {
    const safeKey = assertSafeBlobKey(blobKey);
    const full = path.resolve(/* turbopackIgnore: true */ this.rootDir, safeKey);
    if (!full.startsWith(this.rootDir + path.sep)) {
      throw new AppError(400, "BAD_REQUEST", "Caminho de armazenamento não permitido.");
    }
    return full;
  }

  async putPrivate(
    blobKey: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ blobKey: string; sizeBytes: number }> {
    const safeKey = assertSafeBlobKey(blobKey);
    const target = this.resolveSafePath(safeKey);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, bytes);
    await writeFile(`${target}.meta.json`, JSON.stringify({ contentType, sizeBytes: bytes.byteLength }));
    return { blobKey: safeKey, sizeBytes: bytes.byteLength };
  }

  async headPrivate(blobKey: string): Promise<PrivateBlobHead | null> {
    const target = this.resolveSafePath(blobKey);
    try {
      const info = await stat(target);
      let contentType = "application/octet-stream";
      try {
        const metaRaw = await readFile(`${target}.meta.json`, "utf8");
        const parsed = JSON.parse(metaRaw) as { contentType?: string };
        if (parsed.contentType) contentType = parsed.contentType;
      } catch {
        // usa fallback
      }
      return { sizeBytes: info.size, contentType };
    } catch {
      return null;
    }
  }

  async getPrivateBuffer(blobKey: string): Promise<Uint8Array | null> {
    const target = this.resolveSafePath(blobKey);
    try {
      const buf = await readFile(target);
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    } catch {
      return null;
    }
  }

  async getPrivateStream(blobKey: string): Promise<PrivateBlobStream | null> {
    const target = this.resolveSafePath(blobKey);
    const head = await this.headPrivate(blobKey);
    if (!head) return null;
    const nodeStream = createReadStream(target);
    return {
      stream: Readable.toWeb(nodeStream) as unknown as ReadableStream<Uint8Array>,
      sizeBytes: head.sizeBytes,
      contentType: head.contentType,
    };
  }

  async getPrivateSlice(
    blobKey: string,
    start: number,
    end: number,
  ): Promise<PrivateBlobSlice | null> {
    const target = this.resolveSafePath(blobKey);
    const head = await this.headPrivate(blobKey);
    if (!head || head.sizeBytes === 0) return null;

    const clampedStart = Math.max(0, Math.min(start, head.sizeBytes - 1));
    const clampedEnd = Math.max(clampedStart, Math.min(end, head.sizeBytes - 1));
    const length = clampedEnd - clampedStart + 1;

    const handle = await open(target, "r");
    try {
      const buffer = Buffer.allocUnsafe(length);
      const { bytesRead } = await handle.read(buffer, 0, length, clampedStart);
      return {
        data: new Uint8Array(buffer.buffer, buffer.byteOffset, bytesRead),
        totalSize: head.sizeBytes,
        contentType: head.contentType,
      };
    } finally {
      await handle.close();
    }
  }

  async deletePrivate(blobKey: string): Promise<void> {
    const target = this.resolveSafePath(blobKey);
    await rm(target, { force: true });
    await rm(`${target}.meta.json`, { force: true });
  }
}

export class MemoryPrivateBlobStorage implements PrivateBlobStorage {
  readonly mode = "memory" as const;
  private readonly store = new Map<string, { bytes: Uint8Array; contentType: string }>();

  async putPrivate(
    blobKey: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<{ blobKey: string; sizeBytes: number }> {
    const safeKey = assertSafeBlobKey(blobKey);
    this.store.set(safeKey, { bytes: new Uint8Array(bytes), contentType });
    return { blobKey: safeKey, sizeBytes: bytes.byteLength };
  }

  async headPrivate(blobKey: string): Promise<PrivateBlobHead | null> {
    const item = this.store.get(assertSafeBlobKey(blobKey));
    return item ? { sizeBytes: item.bytes.byteLength, contentType: item.contentType } : null;
  }

  async getPrivateBuffer(blobKey: string): Promise<Uint8Array | null> {
    const item = this.store.get(assertSafeBlobKey(blobKey));
    return item ? new Uint8Array(item.bytes) : null;
  }

  async getPrivateStream(blobKey: string): Promise<PrivateBlobStream | null> {
    const item = this.store.get(assertSafeBlobKey(blobKey));
    if (!item) return null;
    const copy = new Uint8Array(item.bytes);
    return {
      stream: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(copy);
          controller.close();
        },
      }),
      sizeBytes: copy.byteLength,
      contentType: item.contentType,
    };
  }

  async getPrivateSlice(
    blobKey: string,
    start: number,
    end: number,
  ): Promise<PrivateBlobSlice | null> {
    const item = this.store.get(assertSafeBlobKey(blobKey));
    if (!item) return null;
    const clampedStart = Math.max(0, Math.min(start, item.bytes.byteLength));
    const clampedEnd = Math.max(clampedStart, Math.min(end, item.bytes.byteLength - 1));
    return {
      data: item.bytes.slice(clampedStart, clampedEnd + 1),
      totalSize: item.bytes.byteLength,
      contentType: item.contentType,
    };
  }

  async deletePrivate(blobKey: string): Promise<void> {
    this.store.delete(assertSafeBlobKey(blobKey));
  }
}

export function hasVercelBlobReadWriteToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

export function hasVercelBlobOidcStore(): boolean {
  const storeId = process.env.BLOB_STORE_ID?.trim();
  if (!storeId) return false;
  return (
    process.env.VERCEL === "1" ||
    process.env.VERCEL === "true" ||
    Boolean(process.env.VERCEL_OIDC_TOKEN?.trim())
  );
}

export function isVercelBlobConfigured(): boolean {
  return hasVercelBlobReadWriteToken() || hasVercelBlobOidcStore();
}

export function isPrivateFileUploadAvailable(): boolean {
  if (isVercelBlobConfigured()) return true;
  // Em ambiente estritamente local (dev ou next start em localhost/127.0.0.1 fora da Vercel),
  // o adaptador privado local (.local-blobs) fica disponível sem exigir flag manual.
  return isLocalTestModeAllowed();
}

export function getOptionalPrivateBlobStorage(): PrivateBlobStorage | null {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (token) {
    return new VercelBlobPrivateStorage({ token });
  }
  const storeId = process.env.BLOB_STORE_ID?.trim();
  if (storeId && hasVercelBlobOidcStore()) {
    return new VercelBlobPrivateStorage({ storeId });
  }
  if (isLocalTestModeAllowed()) {
    return new LocalFilesystemPrivateStorage();
  }
  return null;
}

export function getPrivateBlobStorage(): PrivateBlobStorage {
  const storage = getOptionalPrivateBlobStorage();
  if (storage) {
    return storage;
  }
  throw new AppError(
    503,
    "SERVICE_UNAVAILABLE",
    formatUserSafeMessage(
      "O armazenamento privado de arquivos está temporariamente indisponível. Fontes de texto colado continuam operacionais.",
      "BLOB_READ_WRITE_TOKEN ou BLOB_STORE_ID (Vercel Blob) não configurados em produção",
    ),
  );
}
