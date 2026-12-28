// Saves straight from the browser to the user's own repository. The key never goes anywhere except api.github.com.
import { inApp, key } from './app.js';
const FILE = 'public/content/entries.json', KEY = 'moh-github';
let held = null; // in the app the key lives in the phone's own locked storage
export const loadKey = async () => { if (inApp) held = JSON.parse(await key.get()); };
export const saved = () => { if (inApp) return held; try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY)); } catch { return null; } };
export const remember = async (c, keep) => { if (inApp) { await key.set(JSON.stringify(c)); held = c; return; } forget(); (keep ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(c)); };
export const forget = async () => { if (inApp) { await key.drop(); held = null; return; } sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); };
export const guessRepo = () => { const m = location.hostname.match(/^([\w-]+)\.github\.io$/i), p = location.pathname.split('/').filter(Boolean)[0]; return m ? { owner: m[1], repo: p || `${m[1]}.github.io` } : { owner: '', repo: '' }; };
export const filesOf = e => [...(e.media || []).flatMap(m => [m.src, m.thumb, m.cut]), e.voice?.src];
class GitError extends Error { constructor(s, m) { super(m); this.status = s; } }
async function api(c, path, body, method = body ? 'POST' : 'GET') {
  let r; try { r = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}${path}`, { method, cache: 'no-store', headers: { Authorization: `Bearer ${c.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }, body: body && JSON.stringify(body) }); } catch { throw new GitError(0, 'ما وصلنا لـ GitHub. تأكد من النت وجرب مرة ثانية.'); }
  if (r.ok) return r.json(); const t = { 401: 'المفتاح غلط أو خلصت مدته. اعمل مفتاح جديد.', 403: 'المفتاح ما معه صلاحية الكتابة. لازم Contents تكون Read and write.', 404: 'ما لقينا المشروع. تأكد من الاسم، وإن المفتاح مربوط فيه.', 413: 'الملف أكبر من المسموح على GitHub.' }[r.status]; throw new GitError(r.status, t || `GitHub رد بخطأ ${r.status}. جرب بعد شوي.`);
}
export async function check(c) { const r = await api(c, ''); if (!r.permissions?.push) throw new GitError(403, 'هالحساب ما بقدر يكتب على المشروع.'); return { branch: r.default_branch, mb: Math.round(r.size / 1024) }; }
const b64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1] || ''); f.onerror = no; f.readAsDataURL(blob); });
const text = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
// change: entries => entries. Runs on the newest copy in the repo, so two devices never erase each other's work.
export async function publish(c, files, change, message, tick = () => { }) {
  const { branch } = await check(c), tree = []; let n = 0;
  let i = 0; const said = () => tick(`عم نرفع ${Math.min(n + 1, files.length)} من ${files.length}`, n / (files.length + 1)), one = async () => { while (i < files.length) { const k = i++, f = files[k], b = await api(c, '/git/blobs', { content: await b64(f.blob), encoding: 'base64' }); tree[k] = { path: 'public/' + f.path, mode: '100644', type: 'blob', sha: b.sha }; n++; if (n < files.length) said(); } };
  if (files.length) { said(); await Promise.all([one(), one(), one()]); } // three at a time
  tick('عم نحفظ', .96);
  for (let go = 0; ; go++) {
    const head = (await api(c, `/git/ref/heads/${branch}`)).object.sha, base = (await api(c, `/git/commits/${head}`)).tree.sha, cur = await api(c, `/contents/${FILE}?ref=${head}`);
    const raw = cur.content ? cur.content : (await api(c, `/git/blobs/${cur.sha}`)).content, doc = JSON.parse(text(raw)), old = doc.entries || [], next = change(structuredClone(old));
    const used = new Set(next.flatMap(filesOf)), dead = [...new Set(old.flatMap(filesOf))].filter(p => p && !used.has(p) && /^media\/[\w./-]+$/.test(p) && !p.includes('..'));
    const live = dead.length ? new Set((await api(c, `/git/trees/${base}?recursive=1`)).tree.map(t => t.path)) : null;
    const t = await api(c, '/git/trees', { base_tree: base, tree: [...tree, ...dead.filter(p => live.has('public/' + p)).map(p => ({ path: 'public/' + p, mode: '100644', type: 'blob', sha: null })), { path: FILE, mode: '100644', type: 'blob', content: JSON.stringify({ ...doc, entries: next }, null, 2) + '\n' }] });
    const m = await api(c, '/git/commits', { message, tree: t.sha, parents: [head] });
    try { await api(c, `/git/refs/heads/${branch}`, { sha: m.sha, force: false }, 'PATCH'); return next; } catch (e) { if (go > 2 || (e.status !== 422 && e.status !== 409)) throw e; }
  }
}
