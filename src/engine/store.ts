/** Downloaded models live in IndexedDB of the extension, never on the page. */
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('kakadub', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = db.transaction('files', mode);
      const r = run(t.objectStore('files'));
      t.oncomplete = () => resolve(r.result);
      t.onabort = t.onerror = () => reject(t.error ?? r.error);
    });
  } finally {
    db.close();
  }
}

export const getFile = (key: string) => tx<any>('readonly', (s) => s.get(key)).catch(() => undefined);
export const putFile = (key: string, value: unknown) =>
  tx('readwrite', (s) => s.put(value, key)).catch((e) => console.warn('Kakadub: model was not saved', e));
export const clearFiles = () => tx('readwrite', (s) => s.clear());

export class NetworkError extends Error {}

export async function download(url: string, onBytes: (n: number) => void): Promise<Uint8Array<ArrayBuffer>> {
  let res: Response;
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    res = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      onBytes(value.length);
    }
  } catch (e) {
    throw new NetworkError(`${new URL(url).host}: ${(e as Error).message}`);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
