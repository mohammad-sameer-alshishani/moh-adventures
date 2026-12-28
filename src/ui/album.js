// Reads a shared Google Photos album. Google has no official way to do this from a link, so this takes the list out of the album's own page.
// Kept on its own, and away from the Android code, so that a change at Google can be fixed here without a new version of the app.
export const PIC = /^https:\/\/lh3\.googleusercontent\.com\/(pw\/[\w-]{20,600})$/;
// The link, out of whatever was pasted: { link } or { why }
export function albumLink(text) {
  const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i)?.[0] || (/^\s*photos\.(app\.goo\.gl|google\.com)\//i.test(text) ? 'https://' + text.trim() : ''); let u; try { u = new URL(m.replace(/[.,;:!?)\]،؛؟…]+$/, '')); } catch { return { why: 'الصق لينك الألبوم من Google Photos.' }; } u.protocol = 'https:';
  if (u.hostname === 'photos.app.goo.gl' && /^\/[\w-]{6,}$/.test(u.pathname)) return { link: u.origin + u.pathname };
  if (u.hostname !== 'photos.google.com') return { why: 'هاد مش لينك من Google Photos. لازم يبلش بـ photos.app.goo.gl' };
  if (/^\/(u\/\d+\/)?share\/[\w-]+/.test(u.pathname)) return { link: u.href.replace(/\/u\/\d+\//, '/') };
  return { why: 'هاد لينك خاص فيك، وما بينفتح لغيرك. افتح الألبوم بـ Google Photos، اكبس مشاركة، وبعدها «إنشاء رابط»، والصق الرابط اللي بيطلعلك.' };
}
export function readAlbum(html) {
  // The page holds several lists; the album is the one whose second part is a row of pictures.
  let data = null; for (const m of String(html).matchAll(/AF_initDataCallback\(\{key: '[^']*',[^[]*?data:([\s\S]*?), sideChannel: \{\}\}\);/g)) { if (!m[1].includes('googleusercontent.com/pw/')) continue; try { const d = JSON.parse(m[1]); if (Array.isArray(d?.[1]) && d[1].some(x => PIC.test(x?.[1]?.[0]))) { data = d; break; } } catch { } }
  const items = [], seen = new Set(), list = Array.isArray(data?.[1]) ? data[1] : [];
  for (const x of list) {
    const p = x?.[1], id = typeof p?.[0] === 'string' && p[0].match(PIC)?.[1]; if (!id || seen.has(id)) continue; seen.add(id);
    const more = x.find(v => v && typeof v === 'object' && !Array.isArray(v)) || {}, clip = more['76647426'], at = Number(x[2]) + (Number(x[4]) || 0); // the time where it was taken
    items.push({ id, key: typeof x[0] === 'string' ? x[0] : id, w: Number(p[1]) || 0, h: Number(p[2]) || 0, date: at > 0 ? new Date(at).toISOString().slice(0, 10) : '', hour: at > 0 ? new Date(at).getUTCHours() : null, kind: Array.isArray(clip) ? 'video' : 'image', secs: Array.isArray(clip) ? Math.round((Number(clip[0]) || 0) / 1000) : 0 });
  }
  const name = data?.[3]?.[1]; return { title: typeof name === 'string' ? name.trim().slice(0, 80) : '', more: !!data?.[2], items };
}
// Addresses go through the app (or the dev server), which fetches them for the page.
// Videos: first Google's 720p copy, which plays everywhere and is many times smaller, then a smaller one, then the original.
export const small = x => `${x.id}=w360-h360-c`, large = x => x.kind === 'video' ? ['m22', 'm18', 'dv'].map(k => `${x.id}=${k}`) : [`${x.id}=w2400-h2400`];
