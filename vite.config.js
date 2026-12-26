import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data:; connect-src 'self' blob: https://api.github.com; frame-src https://www.youtube-nocookie.com; object-src 'none'; base-uri 'none'; form-action 'none'";
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Every ride gets a tiny page (r/<id>/) carrying its title and photo, so shared links show a preview, then opens the ride.
async function sharePages(out) {
  const [owner, repo] = (process.env.GITHUB_REPOSITORY || '').split('/'), site = owner ? `https://${owner.toLowerCase()}.github.io/${repo.toLowerCase() === `${owner.toLowerCase()}.github.io` ? '' : repo + '/'}` : '';
  const sharp = (await import('sharp')).default, { entries } = JSON.parse(fs.readFileSync('public/content/entries.json', 'utf8'));
  await Promise.all(entries.filter(e => /^[\w-]+$/.test(e.id)).map(async e => {
    const dir = path.join(out, 'r', e.id); fs.mkdirSync(dir, { recursive: true }); const m = (e.media || []).find(m => m.thumb || m.kind === 'image'), src = m && path.resolve('public', m.thumb || m.src); let img = false;
    if (src?.startsWith(path.resolve('public', 'media') + path.sep) && fs.existsSync(src)) try { await sharp(src).resize(1200, 630, { fit: 'cover' }).jpeg({ quality: 80 }).toFile(path.join(dir, 'card.jpg')); img = true; } catch (x) { console.warn('no card for', e.id, x.message); }
    const d = (e.story || '').split(/\n/)[0].slice(0, 160), u = `${site}r/${e.id}/`;
    fs.writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(e.title)}</title><meta name="description" content="${esc(d)}"><meta property="og:type" content="article"><meta property="og:site_name" content="Moh Adventures"><meta property="og:title" content="${esc(e.title)}"><meta property="og:description" content="${esc(d)}">${site ? `<meta property="og:url" content="${esc(u)}">` : ''}${img ? `<meta property="og:image" content="${esc(site ? u + 'card.jpg' : 'card.jpg')}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">` : ''}<meta http-equiv="refresh" content="0;url=../../#${e.id}"></head><body style="background:#02040a;color:#fbf4e8;font:18px system-ui"><a style="color:#ffb02e" href="../../#${e.id}">${esc(e.title)}</a></body></html>`);
  }));
}
// What the Android app does for a shared Google Photos album, for trying it out with npm run dev. Google's own addresses only.
async function google(u, page) {
  for (let i = 0; i < 6; i++) {
    const x = new URL(u); if (x.protocol !== 'https:' || !(page ? ['photos.app.goo.gl', 'photos.google.com'].includes(x.hostname) : /\.(googleusercontent|googlevideo)\.com$/.test(x.hostname))) return null;
    const r = await fetch(x, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' } }), to = r.headers.get('location'); if (r.status < 300 || r.status > 399 || !to) return r; u = new URL(to, x).href;
  }
  return null;
}
function album(server) {
  const end = (res, code, type, body) => { res.statusCode = code; res.setHeader('content-type', type); res.setHeader('cache-control', 'no-store'); res.end(body); };
  server.middlewares.use('/__album', async (q, res) => { let t = ''; for await (const c of q) if ((t += c).length > 4000) break; let o = { why: 'net' }; try { const r = await google(t, true); o = !r ? { why: 'private' } : r.status === 200 ? { html: await r.text() } : { why: r.status === 404 ? 'gone' : 'net' }; } catch { } end(res, 200, 'application/json', JSON.stringify(o)); });
  server.middlewares.use('/__gp/', async (q, res) => { const p = q.url.replace(/^\//, ''); if (!/^pw\/[\w-]{20,600}=(w\d{2,4}-h\d{2,4}(-c)?|m\d\d|dv)$/.test(p)) return end(res, 404, 'text/plain', ''); try { const r = await google('https://lh3.googleusercontent.com/' + p, false); if (r?.status !== 200) return end(res, 404, 'text/plain', ''); if (Number(r.headers.get('content-length')) > 45 * 1048576) { r.body.cancel(); return end(res, 413, 'text/plain', ''); } end(res, 200, r.headers.get('content-type'), Buffer.from(await r.arrayBuffer())); } catch { end(res, 502, 'text/plain', ''); } });
}
export default defineConfig({
  base: './', build: { chunkSizeWarningLimit: 900 },
  plugins: [
    { name: 'csp', apply: 'build', transformIndexHtml: h => h.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`) },
    { name: 'album', apply: 'serve', configureServer: album },
    { name: 'share-pages', apply: 'build', writeBundle: o => sharePages(o.dir) }
  ]
});
