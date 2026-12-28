// What is being added right now, kept as it is written. If the phone closes the app in the middle, or the page is left, it is all still there.
// It has a database of its own: the copy of the site inside the app may be an older one, and it must still be able to open the other database.
import { store } from './store.js';
const open = () => new Promise((ok, no) => { const r = indexedDB.open('moh-half', 1); r.onupgradeneeded = () => { r.result.createObjectStore('words', { keyPath: 'id' }); r.result.createObjectStore('files'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(Error('blocked')); });
const run = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction(['words', 'files'], mode), q = f(t.objectStore('words'), t.objectStore('files')); t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error || Error('db')); }); } finally { db.close(); } };
const all = id => IDBKeyRange.bound(id + '/', id + '/\uffff');
export const halfFile = (id, k) => run('readonly', (w, f) => f.get(`${id}/${k}`));
export async function halfFiles(id) { const keys = await run('readonly', (w, f) => f.getAllKeys(all(id))), files = await run('readonly', (w, f) => f.getAll(all(id))); return new Map(keys.map((k, i) => [k.slice(id.length + 1), files[i]])); }
export function dropHalf(id) { store.halves.delete(id); return run('readwrite', (w, f) => { w.delete(id); f.delete(all(id)); }).catch(e => console.warn('half', e)); }
export async function loadHalves() {
  for (const x of await run('readonly', w => w.getAll())) {
    const old = Date.now() - x.at > 36e5, there = store.entries.some(e => e.id === x.id);
    // saved after all, just before the app was closed; or the photos were being chosen and nothing came of it
    if (x.edit ? store.drafts.get(x.id)?.at > x.at : there) dropHalf(x.id); else if (x.empty && old) dropHalf(x.id); else if (!x.edit || there) store.halves.set(x.id, x);
  }
}
// snap() gives { words, files } as they are now, or null when there is nothing worth keeping. Files are written once, the words every time.
// now() says whether everything is safely there.
export function keeper(id, snap, had = []) {
  const has = new Set(had); let t = 0, last = 0, over = false, line = Promise.resolve(true);
  async function write() {
    if (over) return false; last = Date.now(); const x = snap(); if (!x) { has.clear(); await dropHalf(id); return true; } let whole = true;
    for (const [k, v] of x.files) if (!has.has(k)) try { await run('readwrite', (w, f) => { f.put(v, `${id}/${k}`); }); has.add(k); } catch (e) { console.warn('half', e); whole = false; }
    const words = { ...x.words, id, at: Date.now() }, gone = [...has].filter(k => !x.files.has(k)); await run('readwrite', (w, f) => { w.put(words); gone.forEach(k => f.delete(`${id}/${k}`)); }); gone.forEach(k => has.delete(k)); if (!over) store.halves.set(id, { ...words, rest: x.rest }); return whole;
  }
  const now = () => { clearTimeout(t); t = 0; return line = line.then(write).catch(e => { console.warn('half', e); return false; }); };
  return { now, soon() { if (!over) t ||= setTimeout(now, Date.now() - last > 2000 ? 50 : 700); }, stop() { clearTimeout(t); over = true; }, drop() { clearTimeout(t); over = true; store.halves.delete(id); return line.then(() => dropHalf(id)); } };
}
