"use client";

export type LocalDraftKind = "note" | "document" | "canvas";

export interface LocalDraftEnvelope<T> {
  savedAt: string;
  baseRevision: number;
  payload: T;
}

const DRAFT_PREFIX = "vertex:draft:";

function buildDraftKey(
  userId: string,
  workspaceId: string,
  kind: LocalDraftKind,
  resourceId: string,
): string {
  return `${DRAFT_PREFIX}${userId}:${workspaceId}:${kind}:${resourceId}`;
}

export function saveLocalDraft<T>(params: {
  userId: string;
  workspaceId: string;
  kind: LocalDraftKind;
  resourceId: string;
  baseRevision: number;
  payload: T;
}): void {
  if (typeof window === "undefined") return;
  try {
    const envelope: LocalDraftEnvelope<T> = {
      savedAt: new Date().toISOString(),
      baseRevision: params.baseRevision,
      payload: params.payload,
    };
    window.localStorage.setItem(
      buildDraftKey(params.userId, params.workspaceId, params.kind, params.resourceId),
      JSON.stringify(envelope),
    );
  } catch {
    // Quota local excedida ou modo privado restrito: falha silenciosa segura
  }
}

export function loadLocalDraft<T>(params: {
  userId: string;
  workspaceId: string;
  kind: LocalDraftKind;
  resourceId: string;
}): LocalDraftEnvelope<T> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(
      buildDraftKey(params.userId, params.workspaceId, params.kind, params.resourceId),
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LocalDraftEnvelope<T>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.baseRevision !== "number") {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalDraft(params: {
  userId: string;
  workspaceId: string;
  kind: LocalDraftKind;
  resourceId: string;
}): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(
      buildDraftKey(params.userId, params.workspaceId, params.kind, params.resourceId),
    );
  } catch {
    // ignora
  }
}

/**
 * Remove todos os rascunhos locais particionados no logout (docs/SECURITY.md).
 */
export function clearAllLocalDrafts(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(DRAFT_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignora
  }
}
