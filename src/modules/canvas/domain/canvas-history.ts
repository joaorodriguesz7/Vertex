import type { CanvasEdgeDTO, CanvasElementDTO } from "./types";

export interface CanvasStateSnapshot {
  elements: CanvasElementDTO[];
  edges: CanvasEdgeDTO[];
}

export interface CanvasHistoryStack {
  past: CanvasStateSnapshot[];
  present: CanvasStateSnapshot;
  future: CanvasStateSnapshot[];
}

const MAX_HISTORY_ENTRIES = 60;

function cloneSnapshot(snapshot: CanvasStateSnapshot): CanvasStateSnapshot {
  return {
    elements: snapshot.elements.map((el) => ({
      ...el,
      styleJson: el.styleJson ? { ...el.styleJson } : null,
    })),
    edges: snapshot.edges.map((ed) => ({ ...ed })),
  };
}

function snapshotsEqual(a: CanvasStateSnapshot, b: CanvasStateSnapshot): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function createCanvasHistory(initial: CanvasStateSnapshot): CanvasHistoryStack {
  return {
    past: [],
    present: cloneSnapshot(initial),
    future: [],
  };
}

export function pushCanvasHistory(
  history: CanvasHistoryStack,
  next: CanvasStateSnapshot,
): CanvasHistoryStack {
  const clonedNext = cloneSnapshot(next);
  if (snapshotsEqual(history.present, clonedNext)) {
    return history;
  }
  const nextPast = [...history.past, cloneSnapshot(history.present)];
  if (nextPast.length > MAX_HISTORY_ENTRIES) {
    nextPast.shift();
  }
  return {
    past: nextPast,
    present: clonedNext,
    future: [],
  };
}

export function undoCanvasHistory(history: CanvasHistoryStack): CanvasHistoryStack {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1]!;
  return {
    past: history.past.slice(0, -1),
    present: cloneSnapshot(previous),
    future: [cloneSnapshot(history.present), ...history.future].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export function redoCanvasHistory(history: CanvasHistoryStack): CanvasHistoryStack {
  if (history.future.length === 0) return history;
  const next = history.future[0]!;
  return {
    past: [...history.past, cloneSnapshot(history.present)].slice(-MAX_HISTORY_ENTRIES),
    present: cloneSnapshot(next),
    future: history.future.slice(1),
  };
}

export function canUndoCanvas(history: CanvasHistoryStack): boolean {
  return history.past.length > 0;
}

export function canRedoCanvas(history: CanvasHistoryStack): boolean {
  return history.future.length > 0;
}
