// The Android app shows this same site, and adds what a website cannot do: picking from Google Photos, the share menu and a locked place for the key.
// In a plain browser the site is for looking only.
import { store } from './store.js';
const demo = import.meta.env.DEV && new URLSearchParams(location.search).has('app');
export const inApp = demo || /MohAdventuresApp\/\d/.test(navigator.userAgent);
export const canEdit = () => inApp || import.meta.env.DEV || store.drafts.size > 0;

let port, n = 0; const open = new Map(), on = {}; let up; const ready = new Promise(r => { up = r; });
const plug = p => { port = p; p.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { open.get(m.id)?.(m); open.delete(m.id); } else on[m.ev]?.(m); }; up(); };
// Only the app itself can send a message with no window behind it; a video frame inside the page cannot.
if (inApp) addEventListener('message', e => { if (e.data === 'moh-port' && e.source === null && e.ports[0]) plug(e.ports[0]); });
if (demo) window.__plug = plug;
const ask = async (cmd, data = {}) => { await ready; return new Promise((ok, no) => { const id = ++n; open.set(id, m => m.err ? no(Error(m.err)) : ok(m)); port.postMessage(JSON.stringify({ id, cmd, ...data })); }); };

// A file that is still in Google Photos or the gallery. It is fetched when its turn comes, not all at once.
const later = f => ({ name: f.name, async load() { let r; try { r = await fetch(`${store.base}__in/${f.key}`); } catch { } if (!r?.ok) throw Error('ما قدرنا نجيبها. تأكد من النت، وجرب تختارها مرة ثانية.'); const b = await r.blob(); return new File([b], f.name, { type: f.type || b.type }); } });
const files = m => (m.files || []).map(later);
export const pickFrom = async from => { const m = await ask('pick', { from }); return { files: files(m), via: m.via }; };
export const awake = v => { if (inApp) ask('awake', { on: v }).catch(() => { }); };
export const shareLink = (title, url) => ask('share', { title, url });
export const key = { get: async () => (await ask('key.get')).key || null, set: k => ask('key.set', { key: k }), drop: () => ask('key.drop') };
// null: opened normally. Otherwise the photos sent from the share menu.
export const takeShared = async () => { if (!inApp) return null; const m = await Promise.race([ask('shared'), new Promise(r => setTimeout(r, 5000))]); return m?.files?.length ? files(m) : null; };
export const onShared = f => { on.shared = m => f(files(m)); };
