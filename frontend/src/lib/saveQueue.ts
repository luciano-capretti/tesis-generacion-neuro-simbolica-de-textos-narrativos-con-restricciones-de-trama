/**
 * Cola de saves con reintento persistente para PATCH /api/my/documents/{id}.
 *
 * - Persistencia: IndexedDB (store `patch-queue`, key = documentId). Si IDB no
 *   está disponible (Safari privado viejo, entornos raros) cae a localStorage.
 * - Coalescing: sólo queda el body más reciente por `documentId`. El usuario
 *   puede encolar 50 ediciones rápidas y sólo se envía una request al server
 *   cuando vuelve online.
 * - Retry: se intenta flushear al montar la app, al recibir el evento
 *   `online`, y después de cada `enqueue`. Los ítems fallidos por red quedan
 *   en la cola; los rechazados por el server (4xx no-auth) los remueve el
 *   caller vía `dequeue`.
 *
 * Esta cola NO es multi-tab safe: el caso de borde (dos pestañas flusheando
 * a la vez) genera a lo sumo requests duplicadas, pero el server ya es
 * idempotente respecto al contenido (PATCH con el mismo body es no-op).
 */

import type { StoryBodyAux } from "@/types/story-marks";

// ─────────────────────────────────────────────────────────────────────────────
// LIB · cola de saves (offline)
// ─────────────────────────────────────────────────────────────────────────────

export interface QueuedPatchBody {
  body_plain?: string;
  body_editor_json?: unknown;
  body_aux_json?: StoryBodyAux;
  title?: string | null;
}

export interface QueuedPatch {
  documentId: string;
  body: QueuedPatchBody;
  updatedAt: number;
  attempts: number;
  lastError?: string;
}

const DB_NAME = "tesis-save-queue";
const STORE = "patch-queue";
const LS_KEY = "tesis:saveQueue:patch";

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  if (typeof indexedDB === "undefined") {
    dbPromise = Promise.resolve(null);
    return dbPromise;
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "documentId" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

/* ——— Fallback localStorage ——— */

function readLs(): QueuedPatch[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as QueuedPatch[]) : [];
  } catch {
    return [];
  }
}

function writeLs(items: QueuedPatch[]): void {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch {
    /* quota: nada que hacer */
  }
}

/* ——— API pública ——— */

type Listener = () => void;
const listeners = new Set<Listener>();

function notify(): void {
  for (const cb of listeners) {
    try {
      cb();
    } catch {
      /* cada listener aislado */
    }
  }
}

export function subscribe(cb: Listener): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export async function enqueue(documentId: string, body: QueuedPatchBody): Promise<void> {
  const now = Date.now();
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const getReq = store.get(documentId);
      getReq.onsuccess = () => {
        const prev = getReq.result as QueuedPatch | undefined;
        const next: QueuedPatch = {
          documentId,
          body,
          updatedAt: now,
          attempts: prev?.attempts ?? 0,
        };
        store.put(next);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } else {
    const items = readLs();
    const idx = items.findIndex((i) => i.documentId === documentId);
    const prev = idx >= 0 ? items[idx] : undefined;
    const next: QueuedPatch = {
      documentId,
      body,
      updatedAt: now,
      attempts: prev?.attempts ?? 0,
    };
    if (idx >= 0) items[idx] = next;
    else items.push(next);
    writeLs(items);
  }
  notify();
}

export async function dequeue(documentId: string): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(documentId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } else {
    writeLs(readLs().filter((i) => i.documentId !== documentId));
  }
  notify();
}

export async function list(): Promise<QueuedPatch[]> {
  const db = await openDb();
  if (db) {
    return await new Promise<QueuedPatch[]>((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve((req.result as QueuedPatch[]) ?? []);
      req.onerror = () => resolve([]);
    });
  }
  return readLs();
}

export async function peek(documentId: string): Promise<QueuedPatch | null> {
  const db = await openDb();
  if (db) {
    return await new Promise<QueuedPatch | null>((resolve) => {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(documentId);
      req.onsuccess = () => resolve((req.result as QueuedPatch | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  }
  return readLs().find((i) => i.documentId === documentId) ?? null;
}

async function recordAttempt(
  documentId: string,
  attempts: number,
  lastError: string | undefined,
): Promise<void> {
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      const store = tx.objectStore(STORE);
      const getReq = store.get(documentId);
      getReq.onsuccess = () => {
        const prev = getReq.result as QueuedPatch | undefined;
        if (!prev) return;
        store.put({ ...prev, attempts, lastError });
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } else {
    const items = readLs();
    const idx = items.findIndex((i) => i.documentId === documentId);
    if (idx >= 0) {
      items[idx] = { ...items[idx], attempts, lastError };
      writeLs(items);
    }
  }
}

export type PatchSender = (documentId: string, body: QueuedPatchBody) => Promise<unknown>;

export interface FlushResult {
  sentOk: string[];
  stillQueued: string[];
  offline: boolean;
}

/** Intenta vaciar la cola. Errores de red dejan el ítem; errores 4xx
 *  propagados por el caller (vía `dequeue`) no se reintentan automáticamente. */
export async function flush(sender: PatchSender): Promise<FlushResult> {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const result: FlushResult = { sentOk: [], stillQueued: [], offline };
  if (offline) {
    const pending = await list();
    result.stillQueued = pending.map((i) => i.documentId);
    return result;
  }
  const pending = await list();
  for (const item of pending) {
    try {
      await sender(item.documentId, item.body);
      await dequeue(item.documentId);
      result.sentOk.push(item.documentId);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await recordAttempt(item.documentId, (item.attempts ?? 0) + 1, msg);
      result.stillQueued.push(item.documentId);
    }
  }
  if (result.stillQueued.length && result.sentOk.length === 0) {
    /* si no pasó ninguno, mantenemos el flag notificación para la UI */
    notify();
  }
  return result;
}

/** Engancha el listener `online` y hace un flush inicial. Devuelve un
 *  dispose para desuscribir. */
export function setupAutoFlush(sender: PatchSender): () => void {
  const onOnline = () => {
    void flush(sender);
  };
  if (typeof window !== "undefined") {
    window.addEventListener("online", onOnline);
  }
  void flush(sender);
  return () => {
    if (typeof window !== "undefined") {
      window.removeEventListener("online", onOnline);
    }
  };
}

export function isNetworkish(err: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  if (err instanceof TypeError) return true; // fallo de red del fetch
  /* ApiError con 5xx: tratamos como transitorio también. */
  const anyErr = err as { status?: number };
  if (typeof anyErr?.status === "number" && anyErr.status >= 500) return true;
  return false;
}
