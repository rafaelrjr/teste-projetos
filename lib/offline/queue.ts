// Fila de lançamentos feitos sem sinal. O que a pessoa lança (foto, nota fiscal) é guardado no
// próprio aparelho (IndexedDB) e enviado quando a internet volta (ver components/pwa/offline-sync.tsx).
// Sem 'use server': roda só no navegador.

export type QueueKind = 'foto' | 'nota' | 'comprovante' | 'extrato' | 'meta';

export type QueuedItem = {
  id: string;
  kind: QueueKind;
  projectId: string;
  label: string;
  createdAt: number;
  // FormData guardado como lista de pares (arquivos entram como File/Blob)
  entries: [string, string | File][];
  error?: string;
};

const DB_NAME = 'peo-offline';
const STORE = 'queue';
export const QUEUE_EVENT = 'peo-queue-changed';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error);
        };
      })
  );
}

function notify() {
  window.dispatchEvent(new Event(QUEUE_EVENT));
}

export async function enqueueOffline(kind: QueueKind, projectId: string, label: string, formData: FormData): Promise<void> {
  const entries: [string, string | File][] = [];
  formData.forEach((value, key) => entries.push([key, value]));
  const item: QueuedItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    projectId,
    label,
    createdAt: Date.now(),
    entries,
  };
  await run('readwrite', (s) => s.put(item));
  notify();
}

export async function listQueue(): Promise<QueuedItem[]> {
  const all = await run<QueuedItem[]>('readonly', (s) => s.getAll() as IDBRequest<QueuedItem[]>);
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function updateQueued(item: QueuedItem): Promise<void> {
  await run('readwrite', (s) => s.put(item));
  notify();
}

export async function removeQueued(id: string): Promise<void> {
  await run('readwrite', (s) => s.delete(id));
  notify();
}

export function toFormData(item: QueuedItem): FormData {
  const fd = new FormData();
  for (const [k, v] of item.entries) fd.append(k, v);
  return fd;
}
