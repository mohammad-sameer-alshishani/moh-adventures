// The site as a phone app: installing it, and photos that arrive through the share menu.
let ask = null; const heard = new Set(), tell = () => heard.forEach(f => f());
export const installed = () => matchMedia('(display-mode: standalone)').matches;
export const canInstall = () => !!ask;
export const onInstall = f => { heard.add(f); return () => heard.delete(f); };
export async function install() { const a = ask; if (!a) return false; ask = null; await a.prompt(); const { outcome } = await a.userChoice; tell(); return outcome === 'accepted'; }
export function startApp(base) {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; tell(); }); addEventListener('appinstalled', () => { ask = null; tell(); });
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register(base + 'sw.js').catch(e => console.warn('sw', e));
}
// null: opened normally. []: something was shared but nothing usable arrived.
export async function takeShared() {
  const q = new URLSearchParams(location.search); if (!q.has('shared')) return null; q.delete('shared'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash);
  try { return await new Promise((ok, no) => { const r = indexedDB.open('moh-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { autoIncrement: true }); r.onerror = () => no(r.error); r.onsuccess = () => { const db = r.result, t = db.transaction('files', 'readwrite'), o = t.objectStore('files'), g = o.getAll(); g.onsuccess = () => o.clear(); t.oncomplete = () => { db.close(); ok(g.result); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }; }); } catch (e) { console.error(e); return []; }
}
