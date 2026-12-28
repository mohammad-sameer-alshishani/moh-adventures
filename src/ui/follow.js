// Albums this phone keeps an eye on. The link opens the whole album to whoever has it, so it stays here and never goes to the site.
import { store } from './store.js';
import { openAlbum } from './app.js';
const KEY = 'moh-albums', put = o => localStorage.setItem(KEY, JSON.stringify(o));
export const followed = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const follow = (id, link, title, seen) => put({ ...followed(), [id]: { link, title, seen: [...new Set(seen)] } });
export const unfollow = id => { const o = followed(); delete o[id]; put(o); };
export const sawAll = (id, keys) => { const o = followed(); if (o[id]) { o[id].seen = [...new Set([...o[id].seen, ...keys])]; put(o); } };
// What was added to each album since the last time: [{ e, album, fresh }]. One after the other, and quietly when there is no internet.
export async function news() {
  const out = []; for (const [id, f] of Object.entries(followed())) {
    const e = store.entries.find(x => x.id === id); if (!e) { if (store.server.size) unfollow(id); continue; }
    try { const album = await openAlbum(f.link), seen = new Set(f.seen), fresh = album.items.filter(x => !seen.has(x.key)); if (fresh.length) out.push({ e, album: { ...album, link: f.link, title: f.title || album.title }, fresh }); } catch (x) { console.warn('album', id, x.message); }
  }
  return out;
}
