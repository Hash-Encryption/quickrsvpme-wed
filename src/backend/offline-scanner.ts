import { checkinStatus, extractScanToken } from './phase3-model.ts';
import type { EventGuest } from './types.ts';
import type { CheckinResolution } from './phase3.ts';

export interface OfflineGuestSnapshotItem {
  id: string;
  guest_name: string;
  phone: string | null;
  rsvp_status: EventGuest['rsvp_status'];
  confirmed_party_size: number;
  allowed_companions: number;
  checked_in_count: number;
  first_checked_in_at: string | null;
  share_token: string | null;
  token_hash: string | null;
}

export interface OfflineEventSnapshot {
  eventId: string;
  eventTitle: string;
  startsAt: string | null;
  lastSyncedAt: string;
  guests: OfflineGuestSnapshotItem[];
}

export interface QueuedOfflineCheckin {
  client_operation_id: string;
  event_id: string;
  guest_id: string;
  guest_name: string;
  arriving_count: number;
  recorded_at: string;
}

export type OfflineSyncStatus =
  | 'applied'
  | 'already_applied'
  | 'already_checked_in'
  | 'clamped_conflict'
  | 'not_authorized';

export interface OfflineSyncResponse {
  status: OfflineSyncStatus;
  applied_count?: number;
  guest_id?: string;
  checked_in_count?: number;
  confirmed_party_size?: number;
  first_checked_in_at?: string | null;
  last_checkin_activity_at?: string | null;
}

export interface OfflineFlushConflict {
  operation: QueuedOfflineCheckin;
  response: OfflineSyncResponse;
}

export interface OfflineFlushResult {
  syncedCount: number;
  remainingQueue: QueuedOfflineCheckin[];
  snapshot: OfflineEventSnapshot | null;
  conflicts: OfflineFlushConflict[];
  unauthorized: boolean;
  networkFailed: boolean;
}

const DB_NAME = 'quickrsvp_scanner_v1';
const STORE_NAME = 'kv';
const STORAGE_PREFIX = 'qr_scanner_v1:';

const snapshotKey = (eventId: string) => `snapshot:${eventId}`;
const queueKey = (eventId: string) => `queue:${eventId}`;

function openScannerDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE_NAME)) {
          req.result.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  const db = await openScannerDb();
  if (db) {
    try {
      const value = await new Promise<T | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => reject(req.error);
      });
      if (value !== null) return value;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await openScannerDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return;
    } catch {
      // Fall through to localStorage fallback.
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    }
  } catch {
    // Storage unavailable or full; keep runtime state only.
  }
}

export async function loadOfflineSnapshot(eventId: string): Promise<OfflineEventSnapshot | null> {
  if (!eventId) return null;
  return kvGet<OfflineEventSnapshot>(snapshotKey(eventId));
}

export async function saveOfflineSnapshot(snapshot: OfflineEventSnapshot): Promise<void> {
  if (!snapshot.eventId) return;
  await kvSet(snapshotKey(snapshot.eventId), snapshot);
}

export async function loadOfflineQueue(eventId: string): Promise<QueuedOfflineCheckin[]> {
  if (!eventId) return [];
  return (await kvGet<QueuedOfflineCheckin[]>(queueKey(eventId))) ?? [];
}

export async function saveOfflineQueue(eventId: string, queue: QueuedOfflineCheckin[]): Promise<void> {
  if (!eventId) return;
  await kvSet(queueKey(eventId), queue);
}

/**
 * Matches Postgres private.token_hash: encode(extensions.digest(p_token, 'sha256'), 'hex')
 */
export async function hashScanToken(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function toCheckinResolution(
  guest: OfflineGuestSnapshotItem,
  snapshot: OfflineEventSnapshot
): CheckinResolution {
  const remaining = Math.max(0, guest.confirmed_party_size - guest.checked_in_count);
  return {
    status: checkinStatus(guest.checked_in_count, guest.confirmed_party_size),
    guest_id: guest.id,
    guest_name: guest.guest_name,
    event_id: snapshot.eventId,
    event_title: snapshot.eventTitle,
    rsvp_status: guest.rsvp_status,
    confirmed_party_size: guest.confirmed_party_size,
    allowed_companions: guest.allowed_companions,
    checked_in_count: guest.checked_in_count,
    remaining_expected: remaining,
    first_checked_in_at: guest.first_checked_in_at,
  };
}

export async function resolveGuestFromSnapshot(
  snapshot: OfflineEventSnapshot | null,
  rawValue: string
): Promise<CheckinResolution | null> {
  if (!snapshot) return null;
  const token = extractScanToken(rawValue);
  if (!token) return { status: 'invalid' };

  const direct = snapshot.guests.find((g) => g.share_token && g.share_token === token);
  if (direct) return toCheckinResolution(direct, snapshot);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashed = await hashScanToken(token);
    const byHash = snapshot.guests.find((g) => g.token_hash && g.token_hash.toLowerCase() === hashed);
    if (byHash) return toCheckinResolution(byHash, snapshot);
  }

  return null;
}

export function resolveGuestByIdFromSnapshot(
  snapshot: OfflineEventSnapshot | null,
  guestId: string
): CheckinResolution | null {
  if (!snapshot || !guestId) return null;
  const guest = snapshot.guests.find((g) => g.id === guestId);
  return guest ? toCheckinResolution(guest, snapshot) : null;
}

export function applyLocalCheckinToSnapshot(
  snapshot: OfflineEventSnapshot,
  guestId: string,
  arrivingCount: number,
  recordedAt: string
): OfflineEventSnapshot {
  return {
    ...snapshot,
    guests: snapshot.guests.map((g) => {
      if (g.id !== guestId) return g;
      const nextCount = Math.min(g.confirmed_party_size, g.checked_in_count + Math.max(0, arrivingCount));
      return {
        ...g,
        checked_in_count: nextCount,
        first_checked_in_at: g.first_checked_in_at ?? recordedAt,
      };
    }),
  };
}

export function reconcileSnapshotWithServerResult(
  snapshot: OfflineEventSnapshot,
  guestId: string,
  serverRes: OfflineSyncResponse
): OfflineEventSnapshot {
  if (typeof serverRes.checked_in_count !== 'number') return snapshot;
  return {
    ...snapshot,
    guests: snapshot.guests.map((g) => {
      if (g.id !== guestId) return g;
      return {
        ...g,
        checked_in_count: serverRes.checked_in_count ?? g.checked_in_count,
        confirmed_party_size: serverRes.confirmed_party_size ?? g.confirmed_party_size,
        first_checked_in_at: serverRes.first_checked_in_at ?? g.first_checked_in_at,
      };
    }),
  };
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('offline') ||
    msg.includes('connection')
  );
}

export async function flushOfflineCheckinQueue(
  eventId: string,
  queue: QueuedOfflineCheckin[],
  snapshot: OfflineEventSnapshot | null,
  sendFn: (op: QueuedOfflineCheckin) => Promise<OfflineSyncResponse>
): Promise<OfflineFlushResult> {
  let nextSnapshot = snapshot;
  const remaining: QueuedOfflineCheckin[] = [];
  const conflicts: OfflineFlushConflict[] = [];
  let syncedCount = 0;
  let unauthorized = false;
  let networkFailed = false;

  for (let i = 0; i < queue.length; i += 1) {
    const op = queue[i];
    if (networkFailed || unauthorized) {
      remaining.push(op);
      continue;
    }

    try {
      const res = await sendFn(op);
      if (res.status === 'not_authorized') {
        unauthorized = true;
        remaining.push(op);
        continue;
      }

      if (nextSnapshot) {
        nextSnapshot = reconcileSnapshotWithServerResult(nextSnapshot, op.guest_id, res);
      }

      if (res.status === 'clamped_conflict' || res.status === 'already_checked_in') {
        conflicts.push({ operation: op, response: res });
      }
      syncedCount += 1;
    } catch (err) {
      remaining.push(op);
      if (isLikelyNetworkError(err)) {
        networkFailed = true;
      }
    }
  }

  await saveOfflineQueue(eventId, remaining);
  if (nextSnapshot) {
    await saveOfflineSnapshot(nextSnapshot);
  }

  return {
    syncedCount,
    remainingQueue: remaining,
    snapshot: nextSnapshot,
    conflicts,
    unauthorized,
    networkFailed,
  };
}
