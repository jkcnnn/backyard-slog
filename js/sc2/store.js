// The game files, kept on this device only (IndexedDB). Nothing here is ever uploaded.
// Files are stored under their path inside the APK, e.g. 'assets/json/batsman.json'.
const DB = 'backyard-slog-files', STORE = 'files', META = 'meta';

function open() {
  return new Promise((resolve, reject) => {
    const rq = indexedDB.open(DB, 1);
    rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE); rq.result.createObjectStore(META); };
    rq.onsuccess = () => resolve(rq.result);
    rq.onerror = () => reject(rq.error);
  });
}
let dbp = null;
const db = () => (dbp = dbp || open());

function tx(store, mode, fn) {
  return db().then(d => new Promise((resolve, reject) => {
    const t = d.transaction(store, mode), s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
  }));
}

export const putFiles = list => tx(STORE, 'readwrite', s => { for (const [k, v] of list) s.put(v, k); });
export const getFile = path => tx(STORE, 'readonly', s => s.get(path));
export const setMeta = (k, v) => tx(META, 'readwrite', s => s.put(v, k));
export const getMeta = k => tx(META, 'readonly', s => s.get(k));
export const clearAll = () => tx(STORE, 'readwrite', s => s.clear()).then(() => tx(META, 'readwrite', s => s.clear()));
