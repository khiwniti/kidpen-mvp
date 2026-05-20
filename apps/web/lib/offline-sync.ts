/**
 * Offline Sync for kidpen.space
 *
 * Workbox-based runtime caching plus interaction queuing.
 * Queues failed interactions while offline and replays on reconnect.
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';

interface QueuedInteraction {
  id: string;
  type: 'chat_message' | 'mastery_update' | 'consent_record';
  payload: Record<string, unknown>;
  timestamp: number;
  retryCount: number;
}

interface KidpenDB extends DBSchema {
  'offline-queue': {
    key: string;
    value: QueuedInteraction;
    indexes: { 'by-timestamp': number };
  };
}

const DB_NAME = 'kidpen-offline';
const DB_VERSION = 1;
const STORE_NAME = 'offline-queue';
const MAX_RETRIES = 3;

// ============================================================
// IndexedDB Queue
// ============================================================

let dbPromise: Promise<IDBPDatabase<KidpenDB>> | null = null;

async function getDB(): Promise<IDBPDatabase<KidpenDB>> {
  if (!dbPromise) {
    dbPromise = openDB<KidpenDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by-timestamp', 'timestamp');
      },
    });
  }
  return dbPromise;
}

// ============================================================
// Queue Operations
// ============================================================

/**
 * Add an interaction to the offline queue.
 */
export async function queueInteraction(
  type: QueuedInteraction['type'],
  payload: Record<string, unknown>,
): Promise<string> {
  const interaction: QueuedInteraction = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    type,
    payload,
    timestamp: Date.now(),
    retryCount: 0,
  };

  const db = await getDB();
  await db.add(STORE_NAME, interaction);

  // Try to sync immediately if online
  if (navigator.onLine) {
    syncQueue();
  }

  return interaction.id;
}

/**
 * Get all queued interactions.
 */
export async function getQueuedInteractions(): Promise<QueuedInteraction[]> {
  const db = await getDB();
  return db.getAllFromIndex(STORE_NAME, 'by-timestamp');
}

/**
 * Remove an interaction from the queue.
 */
export async function dequeueInteraction(id: string): Promise<void> {
  const db = await getDB();
  await db.delete(STORE_NAME, id);
}

/**
 * Update retry count for an interaction.
 */
export async function incrementRetryCount(id: string): Promise<void> {
  const db = await getDB();
  const interaction = await db.get(STORE_NAME, id);
  if (interaction) {
    interaction.retryCount += 1;
    await db.put(STORE_NAME, interaction);
  }
}

// ============================================================
// Sync Logic
// ============================================================

let syncInProgress = false;

/**
 * Attempt to sync all queued interactions.
 */
export async function syncQueue(): Promise<void> {
  if (syncInProgress || !navigator.onLine) return;

  syncInProgress = true;

  try {
    const queue = await getQueuedInteractions();

    for (const interaction of queue) {
      if (interaction.retryCount >= MAX_RETRIES) {
        // Move to dead letter queue (just delete for now)
        await dequeueInteraction(interaction.id);
        console.warn(`[OfflineSync] Dropping interaction ${interaction.id} after ${MAX_RETRIES} retries`);
        continue;
      }

      try {
        await syncInteraction(interaction);
        await dequeueInteraction(interaction.id);
      } catch {
        await incrementRetryCount(interaction.id);
        // Exponential backoff before next retry
        const delay = Math.pow(2, interaction.retryCount) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  } finally {
    syncInProgress = false;
  }
}

/**
 * Sync a single interaction to the server.
 */
async function syncInteraction(interaction: QueuedInteraction): Promise<void> {
  const endpoints: Record<QueuedInteraction['type'], string> = {
    chat_message: '/v1/chat/messages',
    mastery_update: '/v1/student/mastery',
    consent_record: '/v1/consent',
  };

  const endpoint = endpoints[interaction.type];

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(interaction.payload),
  });

  if (!response.ok) {
    throw new Error(`Sync failed: ${response.status}`);
  }
}

// ============================================================
// Network Status
// ============================================================

/**
 * Check if we're currently online.
 */
export function isOnline(): boolean {
  return navigator.onLine;
}

/**
 * Register online/offline event listeners for auto-sync.
 */
export function initOfflineSync(): () => void {
  const handleOnline = () => {
    console.log('[OfflineSync] Back online, syncing queue...');
    syncQueue();
  };

  const handleOffline = () => {
    console.log('[OfflineSync] Gone offline, queuing interactions...');
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  // Initial sync if online
  if (navigator.onLine) {
    syncQueue();
  }

  // Return cleanup function
  return () => {
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
}

// ============================================================
// Convenience Wrappers
// ============================================================

/**
 * Queue a chat message if offline.
 */
export async function queueChatMessage(
  sessionId: string,
  content: string,
): Promise<string | null> {
  if (navigator.onLine) {
    // Send directly
    try {
      const response = await fetch('/v1/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ session_id: sessionId, content }),
      });
      if (response.ok) return null;
    } catch {
      // Fall through to queueing
    }
  }

  return queueInteraction('chat_message', { session_id: sessionId, content });
}

/**
 * Queue a mastery update if offline.
 */
export async function queueMasteryUpdate(
  studentId: string,
  kcId: string,
  pMastery: number,
): Promise<string | null> {
  if (navigator.onLine) {
    try {
      const response = await fetch('/v1/student/mastery', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, kc_id: kcId, p_mastery: pMastery }),
      });
      if (response.ok) return null;
    } catch {
      // Fall through
    }
  }

  return queueInteraction('mastery_update', {
    student_id: studentId,
    kc_id: kcId,
    p_mastery: pMastery,
  });
}

/**
 * Queue a consent record if offline (critical, always try to sync).
 */
export async function queueConsentRecord(
  userId: string,
  consentType: string,
  consentGiven: boolean,
): Promise<string | null> {
  if (navigator.onLine) {
    try {
      const response = await fetch('/v1/consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: userId,
          consent_type: consentType,
          consent_given: consentGiven,
        }),
      });
      if (response.ok) return null;
    } catch {
      // Fall through
    }
  }

  return queueInteraction('consent_record', {
    user_id: userId,
    consent_type: consentType,
    consent_given: consentGiven,
  });
}

// Export the init function as default
export default initOfflineSync;