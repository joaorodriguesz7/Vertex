import type { CameraPose } from "../types";

export interface StoredGraphReturnContext {
  workspaceId: string;
  pose: CameraPose;
  selectedNodeId: string | null;
  savedAt: number;
}

const STORAGE_PREFIX = "vertex:graph-return-pose:";
const MAX_AGE_MS = 1000 * 60 * 60 * 4; // 4 horas

function keyFor(workspaceId: string): string {
  return `${STORAGE_PREFIX}${workspaceId}`;
}

export function saveGraphReturnPose(
  workspaceId: string,
  pose: CameraPose,
  selectedNodeId: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    const payload: StoredGraphReturnContext = {
      workspaceId,
      pose,
      selectedNodeId,
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(keyFor(workspaceId), JSON.stringify(payload));
  } catch {
    // sessionStorage indisponível
  }
}

export function consumeGraphReturnPose(workspaceId: string): StoredGraphReturnContext | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(keyFor(workspaceId));
    if (!raw) return null;
    window.sessionStorage.removeItem(keyFor(workspaceId));
    const parsed = JSON.parse(raw) as StoredGraphReturnContext;
    if (
      !parsed ||
      parsed.workspaceId !== workspaceId ||
      Date.now() - parsed.savedAt > MAX_AGE_MS ||
      !Array.isArray(parsed.pose?.position) ||
      !Array.isArray(parsed.pose?.target)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearAllGraphReturnPoses(): void {
  if (typeof window === "undefined") return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(STORAGE_PREFIX)) {
        keys.push(k);
      }
    }
    for (const k of keys) {
      window.sessionStorage.removeItem(k);
    }
  } catch {
    // ignore
  }
}
