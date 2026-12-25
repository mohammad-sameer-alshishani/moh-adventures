// Only one job: catch photos shared from the phone's gallery or Google Photos. Nothing is cached, so the site is always the newest one.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));
const put = files => new Promise((ok, no) => { const r = indexedDB.open('moh-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('files', { autoIncrement: true }); r.onerror = () => no(r.error); r.onsuccess = () => { const db = r.result, t = db.transaction('files', 'readwrite'), s = t.objectStore('files'); s.clear(); files.forEach(f => s.add(f)); t.oncomplete = () => { db.close(); ok(); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; }; });
addEventListener('fetch', e => {
  const home = new URL(registration.scope); if (e.request.method !== 'POST' || new URL(e.request.url).pathname !== home.pathname + 'share') return;
  e.respondWith((async () => { let n = 0; try { const l = (await e.request.formData()).getAll('files').filter(f => f instanceof File && f.size && (/^(image|video)\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|hei[cf]|mp4|mov|webm)$/i.test(f.name))); if (l.length) await put(l); n = l.length; } catch (x) { console.error(x); } home.search = '?shared=' + n; return Response.redirect(home.href, 303); })());
});
