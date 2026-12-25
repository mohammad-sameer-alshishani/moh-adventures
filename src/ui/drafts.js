// Things kept on this device until they are published. Files stay in the browser's own database.
const open = () => new Promise((ok, no) => { const r = indexedDB.open('moh-adventures', 1); r.onupgradeneeded = () => r.result.createObjectStore('drafts', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); r.onblocked = () => no(Error('blocked')); });
const run = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const t = db.transaction('drafts', mode), q = f(t.objectStore('drafts')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error || Error('db')); }); } finally { db.close(); } };
export const allDrafts = () => run('readonly', s => s.getAll());
export const putDraft = d => { navigator.storage?.persist?.().catch(() => { }); return run('readwrite', s => s.put({ ...d, id: d.entry.id, at: Date.now() })); };
export const dropDraft = id => run('readwrite', s => s.delete(id));
