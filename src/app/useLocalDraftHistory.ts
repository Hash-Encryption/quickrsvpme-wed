import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export const MAX_DRAFT_HISTORY_STEPS = 30;
const STORAGE_PREFIX = 'qr:local-draft:v1:';

export type DraftHistoryState<T> = {
  past: T[];
  present: T;
  future: T[];
  lastPublishedSnapshot: T;
};

function stableSerialize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item)).join(',')}]`;
  }
  const keys = Object.keys(value as Record<string, unknown>).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableSerialize((value as Record<string, unknown>)[k])}`).join(',')}}`;
}

export function areSnapshotsEqual<T>(a: T, b: T): boolean {
  return stableSerialize(a) === stableSerialize(b);
}

export function createDraftHistoryState<T>(
  initialWorking: T,
  lastPublishedSnapshot: T = initialWorking,
): DraftHistoryState<T> {
  return {
    past: [],
    present: initialWorking,
    future: [],
    lastPublishedSnapshot,
  };
}

export function applyDraftEdit<T>(state: DraftHistoryState<T>, next: T): DraftHistoryState<T> {
  if (areSnapshotsEqual(state.present, next)) {
    return state;
  }
  const nextPast = [...state.past, state.present].slice(-MAX_DRAFT_HISTORY_STEPS);
  return {
    ...state,
    past: nextPast,
    present: next,
    future: [],
  };
}

export function undoDraftEdit<T>(state: DraftHistoryState<T>): DraftHistoryState<T> {
  if (state.past.length === 0) return state;
  const previous = state.past[state.past.length - 1];
  const nextPast = state.past.slice(0, -1);
  const nextFuture = [state.present, ...state.future].slice(0, MAX_DRAFT_HISTORY_STEPS);
  return {
    ...state,
    past: nextPast,
    present: previous,
    future: nextFuture,
  };
}

export function redoDraftEdit<T>(state: DraftHistoryState<T>): DraftHistoryState<T> {
  if (state.future.length === 0) return state;
  const next = state.future[0];
  const nextFuture = state.future.slice(1);
  const nextPast = [...state.past, state.present].slice(-MAX_DRAFT_HISTORY_STEPS);
  return {
    ...state,
    past: nextPast,
    present: next,
    future: nextFuture,
  };
}

export function discardDraftEdits<T>(state: DraftHistoryState<T>): DraftHistoryState<T> {
  if (areSnapshotsEqual(state.present, state.lastPublishedSnapshot)) {
    return state;
  }
  return {
    past: [],
    present: state.lastPublishedSnapshot,
    future: [],
    lastPublishedSnapshot: state.lastPublishedSnapshot,
  };
}

export function markDraftPublished<T>(
  state: DraftHistoryState<T>,
  publishedSnapshot: T = state.present,
): DraftHistoryState<T> {
  return {
    past: state.past,
    present: publishedSnapshot,
    future: state.future,
    lastPublishedSnapshot: publishedSnapshot,
  };
}

export function computeHasUnpublishedChanges<T>(state: DraftHistoryState<T>): boolean {
  return !areSnapshotsEqual(state.present, state.lastPublishedSnapshot);
}

function readLocalDraft<T>(eventId: string): T | null {
  if (!eventId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${eventId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { snapshot?: T };
    return parsed?.snapshot ?? null;
  } catch {
    return null;
  }
}

function writeLocalDraft<T>(eventId: string, snapshot: T): void {
  if (!eventId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${eventId}`,
      JSON.stringify({ updatedAt: Date.now(), snapshot }),
    );
  } catch {
    // Ignore quota/private-mode storage errors
  }
}

export function clearLocalDraft(eventId: string): void {
  if (!eventId || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${eventId}`);
  } catch {
    // Ignore
  }
}

export function useLocalDraftHistory<T>(options: {
  eventId: string;
  initialPublished: T;
  debounceMs?: number;
}) {
  const { eventId, initialPublished, debounceMs = 300 } = options;

  const [state, setState] = useState<DraftHistoryState<T>>(() => {
    const restored = readLocalDraft<T>(eventId);
    return createDraftHistoryState(restored ?? initialPublished, initialPublished);
  });

  const lastEventIdRef = useRef(eventId);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Re-initialize cleanly when switching events
  useEffect(() => {
    if (lastEventIdRef.current !== eventId) {
      lastEventIdRef.current = eventId;
      const restored = readLocalDraft<T>(eventId);
      setState(createDraftHistoryState(restored ?? initialPublished, initialPublished));
    }
  }, [eventId, initialPublished]);

  // Debounced localStorage persistence
  useEffect(() => {
    if (!eventId) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (areSnapshotsEqual(state.present, state.lastPublishedSnapshot)) {
        clearLocalDraft(eventId);
      } else {
        writeLocalDraft(eventId, state.present);
      }
    }, debounceMs);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [debounceMs, eventId, state.lastPublishedSnapshot, state.present]);

  const applyEdit = useCallback((nextOrUpdater: T | ((prev: T) => T)) => {
    setState((prev) => {
      const next =
        typeof nextOrUpdater === 'function'
          ? (nextOrUpdater as (curr: T) => T)(prev.present)
          : nextOrUpdater;
      return applyDraftEdit(prev, next);
    });
  }, []);

  const undo = useCallback(() => {
    setState((prev) => undoDraftEdit(prev));
  }, []);

  const redo = useCallback(() => {
    setState((prev) => redoDraftEdit(prev));
  }, []);

  const discardChanges = useCallback(() => {
    clearLocalDraft(eventId);
    setState((prev) => discardDraftEdits(prev));
  }, [eventId]);

  const markPublished = useCallback(
    (publishedSnapshot?: T) => {
      clearLocalDraft(eventId);
      setState((prev) => markDraftPublished(prev, publishedSnapshot ?? prev.present));
    },
    [eventId],
  );

  const hasUnpublishedChanges = useMemo(() => computeHasUnpublishedChanges(state), [state]);

  return {
    draft: state.present,
    lastPublishedSnapshot: state.lastPublishedSnapshot,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    hasUnpublishedChanges,
    applyEdit,
    undo,
    redo,
    discardChanges,
    markPublished,
  };
}
