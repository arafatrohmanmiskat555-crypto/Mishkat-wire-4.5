import type { ContactEntry } from '../types/chat';
import { apiRequest } from './api';
import { normalizeBDPhone } from './phone';

const CACHE_PREFIX = 'mishkat_contacts_permanent_cache_v1:';
const QUEUE_PREFIX = 'mishkat_contacts_sync_queue_v1:';

export interface PendingContactUpsert {
  phone: string;
  savedName: string;
  updatedAt: number;
}

export interface PendingContactDelete {
  contactId?: string;
  phone: string;
  deletedAt: number;
}

interface ContactSyncQueue {
  upserts: PendingContactUpsert[];
  deletes: PendingContactDelete[];
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function loadCachedContacts(userId: string): ContactEntry[] {
  if (!userId) return [];
  const data = safeReadJson<ContactEntry[]>(`${CACHE_PREFIX}${userId}`, []);
  if (!Array.isArray(data)) return [];
  return data.filter((c) => c && typeof c.phone === 'string' && typeof c.savedName === 'string');
}

export function saveCachedContacts(userId: string, contacts: ContactEntry[]): void {
  if (!userId) return;
  const dedup = new Map<string, ContactEntry>();
  for (const c of contacts) {
    if (!c?.phone) continue;
    const key = normalizeBDPhone(c.phone) || c.phone;
    const prev = dedup.get(key);
    if (!prev || (c.updatedAt || c.createdAt || 0) >= (prev.updatedAt || prev.createdAt || 0)) {
      dedup.set(key, c);
    }
  }
  const sorted = Array.from(dedup.values()).sort((a, b) =>
    a.savedName.localeCompare(b.savedName),
  );
  safeWriteJson(`${CACHE_PREFIX}${userId}`, sorted);
}

export function loadContactSyncQueue(userId: string): ContactSyncQueue {
  if (!userId) return { upserts: [], deletes: [] };
  const q = safeReadJson<Partial<ContactSyncQueue>>(`${QUEUE_PREFIX}${userId}`, {});
  return {
    upserts: Array.isArray(q.upserts) ? q.upserts : [],
    deletes: Array.isArray(q.deletes) ? q.deletes : [],
  };
}

export function saveContactSyncQueue(userId: string, queue: ContactSyncQueue): void {
  if (!userId) return;
  safeWriteJson(`${QUEUE_PREFIX}${userId}`, queue);
}

export function queueOfflineContactUpsert(
  userId: string,
  phone: string,
  savedName: string,
): ContactEntry {
  const normalized = normalizeBDPhone(phone) || phone;
  const now = Date.now();
  const cleanName = savedName.trim().slice(0, 60) || normalized;
  const queue = loadContactSyncQueue(userId);
  queue.deletes = queue.deletes.filter((d) => (normalizeBDPhone(d.phone) || d.phone) !== normalized);
  const existingIdx = queue.upserts.findIndex(
    (u) => (normalizeBDPhone(u.phone) || u.phone) === normalized,
  );
  if (existingIdx >= 0) {
    queue.upserts[existingIdx] = { phone: normalized, savedName: cleanName, updatedAt: now };
  } else {
    queue.upserts.push({ phone: normalized, savedName: cleanName, updatedAt: now });
  }
  saveContactSyncQueue(userId, queue);

  const cached = loadCachedContacts(userId);
  const foundIdx = cached.findIndex((c) => (normalizeBDPhone(c.phone) || c.phone) === normalized);
  const optimistic: ContactEntry =
    foundIdx >= 0
      ? {
          ...cached[foundIdx],
          savedName: cleanName,
          updatedAt: now,
        }
      : {
          id: `offline-${normalized}-${now}`,
          ownerId: userId,
          contactUserId: `pending-${normalized}`,
          phone: normalized,
          savedName: cleanName,
          createdAt: now,
          updatedAt: now,
        };
  if (foundIdx >= 0) {
    cached[foundIdx] = optimistic;
  } else {
    cached.push(optimistic);
  }
  saveCachedContacts(userId, cached);
  return optimistic;
}

export function queueOfflineContactDelete(
  userId: string,
  contactId: string,
  phone: string,
): void {
  const normalized = normalizeBDPhone(phone) || phone;
  const now = Date.now();
  const queue = loadContactSyncQueue(userId);
  queue.upserts = queue.upserts.filter((u) => (normalizeBDPhone(u.phone) || u.phone) !== normalized);
  if (!contactId.startsWith('offline-')) {
    const exists = queue.deletes.some(
      (d) => (normalizeBDPhone(d.phone) || d.phone) === normalized,
    );
    if (!exists) {
      queue.deletes.push({ contactId, phone: normalized, deletedAt: now });
    }
  }
  saveContactSyncQueue(userId, queue);

  const cached = loadCachedContacts(userId).filter(
    (c) => c.id !== contactId && (normalizeBDPhone(c.phone) || c.phone) !== normalized,
  );
  saveCachedContacts(userId, cached);
}

export function upsertIntoContactCache(userId: string, contact: ContactEntry): ContactEntry[] {
  const cached = loadCachedContacts(userId);
  const normalized = normalizeBDPhone(contact.phone) || contact.phone;
  const next = cached.filter(
    (c) => c.id !== contact.id && (normalizeBDPhone(c.phone) || c.phone) !== normalized,
  );
  next.push(contact);
  saveCachedContacts(userId, next);
  return loadCachedContacts(userId);
}

export function removeFromContactCache(
  userId: string,
  contactId: string,
  phone?: string,
): ContactEntry[] {
  const normalized = phone ? normalizeBDPhone(phone) || phone : '';
  const next = loadCachedContacts(userId).filter((c) => {
    if (c.id === contactId) return false;
    if (normalized && (normalizeBDPhone(c.phone) || c.phone) === normalized) return false;
    return true;
  });
  saveCachedContacts(userId, next);
  return next;
}

export function hasPendingContactChanges(userId: string): boolean {
  const q = loadContactSyncQueue(userId);
  return q.upserts.length > 0 || q.deletes.length > 0;
}

/**
 * Bi-directional account-scoped contact sync:
 * - Flushes any offline-queued saves/edits/deletes to backend DB
 * - Never deletes server contacts unless explicitly queued by user delete
 * - Updates the permanent per-user offline cache with the authoritative server list
 */
export async function syncAccountContacts(
  userId: string,
  token: string,
): Promise<ContactEntry[]> {
  const queue = loadContactSyncQueue(userId);
  const hasQueued = queue.upserts.length > 0 || queue.deletes.length > 0;
  try {
    const res = await apiRequest<{ contacts: ContactEntry[] }>('/api/contacts/sync', {
      method: 'POST',
      token,
      body: {
        upserts: queue.upserts,
        deletes: queue.deletes,
      },
    });
    if (hasQueued) {
      saveContactSyncQueue(userId, { upserts: [], deletes: [] });
    }
    const contacts = Array.isArray(res.contacts) ? res.contacts : [];
    saveCachedContacts(userId, contacts);
    return contacts;
  } catch {
    // Fallback to simple GET if offline queue is empty, or preserve cached contacts offline
    try {
      const res = await apiRequest<{ contacts: ContactEntry[] }>('/api/contacts', { token });
      const serverContacts = Array.isArray(res.contacts) ? res.contacts : [];
      if (!hasQueued) {
        saveCachedContacts(userId, serverContacts);
        return serverContacts;
      }
      // Keep optimistic pending edits merged on top until sync succeeds
      const merged = [...serverContacts];
      for (const u of queue.upserts) {
        const norm = normalizeBDPhone(u.phone) || u.phone;
        if (!merged.some((c) => (normalizeBDPhone(c.phone) || c.phone) === norm)) {
          merged.push({
            id: `offline-${norm}-${u.updatedAt}`,
            ownerId: userId,
            contactUserId: `pending-${norm}`,
            phone: norm,
            savedName: u.savedName,
            createdAt: u.updatedAt,
            updatedAt: u.updatedAt,
          });
        }
      }
      return merged;
    } catch {
      return loadCachedContacts(userId);
    }
  }
}
