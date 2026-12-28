// The Android app shows this same site, and adds what a website cannot do: picking from Google Photos, the share menu and a locked place for the key.
// In a plain browser the site is for looking only.
import { store } from './store.js';
import { albumLink, readAlbum, small, large } from './album.js';
const demo = import.meta.env.DEV && new URLSearchParams(location.search).has('app');
export const inApp = demo || /MohAdventuresApp\/\d/.test(navigator.userAgent);
// The first version of the app did not know how to open an album.
const ver = Number(navigator.userAgent.match(/MohAdventuresApp\/(\d+)/)?.[1]) || 0; export const hasAlbum = import.meta.env.DEV || ver > 0;
// Pasting with one press, dictation and links from the share menu came with the third version.
export const canListen = demo || ver > 2, canPaste = demo || ver > 2;
export const canEdit = () => inApp || import.meta.env.DEV || store.drafts.size > 0;

// early: what the phone said before the page was ready to hear it
let port, n = 0; const open = new Map(), on = {}, early = []; let up; const ready = new Promise(r => { up = r; });
const plug = p => { port = p; p.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { open.get(m.id)?.(m); open.delete(m.id); } else if (on[m.ev]) on[m.ev](m); else early.push(m); }; up(); };
// Only the app itself can send a message with no window behind it; a video frame inside the page cannot.
if (inApp) addEventListener('message', e => { if (e.data === 'moh-port' && e.source === null && e.ports[0]) plug(e.ports[0]); });
if (demo) window.__plug = plug;
const ask = async (cmd, data = {}) => { await ready; return new Promise((ok, no) => { const id = ++n; open.set(id, m => m.err ? no(Error(m.err)) : ok(m)); port.postMessage(JSON.stringify({ id, cmd, ...data })); }); };

// A file that is still in Google Photos or the gallery. It is fetched when its turn comes, not all at once.
const later = f => ({ name: f.name, async load() { let r; try { r = await fetch(`${store.base}__in/${f.key}`); } catch { } if (!r?.ok) throw Error('ما قدرنا نجيبها. تأكد من النت، وجرب تختارها مرة ثانية.'); const b = await r.blob(); return new File([b], f.name, { type: f.type || b.type }); } });
const files = m => (m.files || []).map(later);
export const pickFrom = async from => { const m = await ask('pick', { from }); return { files: files(m), via: m.via }; };
// A shared album, from its link. Google does not let a website read one, so the app fetches the page and the pictures.
const WHY = { private: 'هالألبوم خاص وما بينفتح لغيرك. افتحه بـ Google Photos، اكبس مشاركة، وبعدها «إنشاء رابط»، والصق الرابط الجديد.', gone: 'هالرابط ما بيفتح على إشي. تأكد إنك نسخته كامل، وإن المشاركة لسا شغالة.', net: 'ما قدرنا نفتح الألبوم. تأكد من النت وجرب مرة ثانية.' };
export async function openAlbum(text) {
  const { link, why } = albumLink(text); if (why) throw Error(why); let m;
  if (import.meta.env.DEV) m = await (await fetch('/__album', { method: 'POST', body: link })).json(); else if (ver < 2) throw Error('لينك الألبوم بدو النسخة الجديدة من التطبيق. ثبّتها فوق القديمة، وصورك بتضل مكانها.'); else m = await ask('album', { link });
  if (!m.html) throw Error(WHY[m.why] || WHY.net); const a = readAlbum(m.html); if (!a.items.length) throw Error('ما لقينا صور بهالألبوم. إذا فيه صور، ابعتلنا الرابط عشان نفحصه، ولهلأ اختارها من Google Photos.'); return a;
}
export const albumThumb = x => `${store.base}__gp/${small(x)}`;
export const fromAlbum = (x, i) => ({ id: x.key, date: x.date, hour: x.hour, name: `${x.kind === 'video' ? 'الفيديو' : 'الصورة'} ${i + 1}`, async load() {
  let big = false; for (const p of large(x)) { let r; try { r = await fetch(`${store.base}__gp/${p}`); } catch { continue; } if (r.status === 413) big = true; if (!r.ok) continue; const b = await r.blob(); if (b.size) return new File([b], this.name, { type: b.type || (x.kind === 'video' ? 'video/mp4' : 'image/jpeg') }); }
  throw Error(big ? 'أكبر من 45 ميجا. قصّره، أو ارفعه على يوتيوب وحط رابطه هون.' : 'ما قدرنا نجيبها. تأكد من النت وجرب مرة ثانية.');
} });
export const paste = async () => (await ask('paste')).text || '';
export const listen = async () => { const m = await ask('listen'); if (m.why) throw Error('ما لقينا خدمة الكتابة بالصوت على هالموبايل. نزّل «Speech Recognition & Synthesis» من Google، أو سجّل بصوتك.'); return m.text || ''; };
export const awake = v => { if (inApp) ask('awake', { on: v }).catch(() => { }); };
export const shareLink = (title, url) => ask('share', { title, url });
export const key = { get: async () => (await ask('key.get')).key || null, set: k => ask('key.set', { key: k }), drop: () => ask('key.drop') };
// null: opened normally. Otherwise what came from the share menu: { files, text }, photos or the link of an album.
export const takeShared = async () => { if (!inApp) return null; const m = await Promise.race([ask('shared'), new Promise(r => setTimeout(r, 5000))]); return m?.files?.length || m?.text ? { files: files(m), text: m.text } : null; };
export const onShared = f => { on.shared = m => f({ files: files(m), text: m.text }); early.splice(0).forEach(m => on[m.ev]?.(m)); };
