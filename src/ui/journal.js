// The explorer's notebook: one page for every creature, turned like paper. An Arabic book, so the spine is on the right and the next page lies on the left.
import '@fontsource/aref-ruqaa/arabic-400.css'; import '@fontsource/aref-ruqaa/arabic-700.css'; import '@fontsource/aref-ruqaa/latin-400.css'; import '@fontsource/aref-ruqaa/latin-700.css';
import './journal.css';
import { store, resolveMedia, day, STAMPS, h, icon } from './store.js';
const INK = '<svg width="0" height="0" aria-hidden="true"><filter id="ink" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="4" result="a"/><feDisplacementMap in="SourceGraphic" in2="a" scale="3" result="b"/><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3.4 2.55"/><feComposite in="b" operator="in"/></filter></svg>';
const num = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7), tilt = (e, k, max) => ((num(e.id + k) / 997 - .5) * 2 * max).toFixed(1) + 'deg', ease = x => x < .5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2;
const count = n => n === 1 ? 'كائن واحد' : n === 2 ? 'كائنين' : `${n} ${n < 11 ? 'كائنات' : 'كائن'}`;

export function openJournal(ui, first) {
  if (ui.book) return ui.book.show(first);
  const au = new Audio(), own = ui.owner(), calm = ui.cb.calm; let n = 1, P = [], at = 0, busy = false, gone = false;
  const right = h('div', { class: 'slot right' }), left = h('div', { class: 'slot left' }), front = h('div', { class: 'face front' }), back = h('div', { class: 'face back' }), leaf = h('div', { class: 'leaf', hidden: true }, front, back), bk = h('div', { class: 'bk shut' }, right, left, leaf);
  const prev = h('button', { class: 'pill', onclick: () => turn(at - n) }, icon('back'), 'اللي قبل'), next = h('button', { class: 'pill', onclick: () => turn(at + n) }, 'اللي بعد', icon('next')), mid = h('button', { class: 'pill', 'aria-live': 'polite', onclick: () => turn(0) }), bar = h('footer', {}, prev, mid, next), ink = h('div'); ink.innerHTML = INK;
  const d = ui.dialog('book', 'دفتر المستكشف', ink, bk, bar, h('button', { class: 'close', 'aria-label': 'سكّر الدفتر', onclick: () => d.close() }, icon('x'))); d.dataset.keep = 1;
  const drop = () => { gone = true; ui.book = null; au.pause(); removeEventListener('resize', fit); ui.cb.closed(first); }; d.addEventListener('gone', drop);

  // ---- what is on the pages
  const sheet = (cls, no, ...kids) => h('article', { class: 'pg ' + cls }, h('div', { class: 'in' }, ...kids), no && h('span', { class: 'no', 'aria-hidden': 'true' }, String(no)));
  const inside = () => h('article', { class: 'pg lining' }, h('div', { class: 'plate' }, h('small', {}, 'هالدفتر لـ'), h('b', { dir: 'ltr' }, 'Moh'), h('small', {}, 'إذا لقيته رجّعه، فيه عمر من المسكات.')));
  const blank = () => h('article', { class: 'pg' });
  const cover = () => h('div', { class: 'cover' }, h('i', { class: 'strap' }), h('div', {}, h('b', {}, 'دفتر', h('br'), 'المستكشف'), h('span', { dir: 'ltr' }, 'Moh')));
  const add = no => sheet('add', no, h('p', {}, store.entries.some(e => e.type === 'creature') ? 'هالصفحة لسا فاضية' : 'الدفتر لسا فاضي'), h('small', {}, 'شو مسكت؟ شو شفت؟ صورة وسطر بكفّوا.'), h('button', { class: 'inkb', onclick: () => ui.studio('creature') }, icon('plus'), 'ضيف كائن'));
  function contents(list, from, no, all) {
    return sheet('contents', no, from ? null : h('h2', {}, 'شو في بالدفتر؟'), from ? null : h('small', { class: 'sum' }, list.length || all ? count(all) : 'لسا ما في ولا كائن.'), h('ol', {}, list.map(([e, p]) => { const m = e.media?.find(m => m.cut) || e.media?.find(m => m.thumb || m.kind === 'image'), r = m && resolveMedia(m); return h('li', {}, h('button', { onclick: () => show(e) }, r ? h('img', { src: r.cut || r.thumb || r.src, alt: '', class: r.cut ? 'c' : '', loading: 'lazy', draggable: 'false' }) : h('i', { class: 'q' }, '؟'), h('b', {}, e.title), h('u', {}), h('span', {}, String(p)))); })));
  }
  const stamp = e => { const t = STAMPS[e.stamp]; return t && h('div', { class: 'stamp ' + e.stamp, style: `--r:${(-9 + parseFloat(tilt(e, 's', 5))).toFixed(1)}deg` }, h('b', {}, t), e.date && h('small', {}, day(e.date))); };
  function creature(e, no) {
    const m = e.media || [], k = Math.max(0, m.findIndex(x => x.cut)), x = m[k], r = x && resolveMedia(x), cut = r?.cut, ride = store.entries.find(q => q.id === e.ride), tape = () => h('i', { class: 'tape', 'aria-hidden': 'true' });
    const pic = !x ? h('div', { class: 'pic none' }, tape(), own ? h('button', { class: 'inkb', onclick: () => ui.studio('creature', e) }, icon('plus'), 'الصق صورته هون') : h('span', {}, 'لسا بدون صورة'))
      : h('button', { class: 'pic ' + (cut ? 'cutout' : 'photo'), style: `--r:${tilt(e, 'p', cut ? 4 : 2.6)}`, 'aria-label': `كبّر صورة ${e.title}`, onclick: () => ui.view(m, k) }, r.thumb || r.src ? h('img', { src: cut || r.thumb || r.src, alt: x.caption || e.title, draggable: 'false' }) : h('span', { class: 'film' }), x.kind !== 'image' && h('span', { class: 'pl' }, icon('play')), !cut && tape());
    const rest = m.map((q, i) => i).filter(i => i !== k || cut), facts = [['وين', e.place], ['متى', day(e.date)], ['كيف', e.how]].filter(f => f[1]);
    const talk = e.voice && h('button', { class: 'inkb', onclick: () => { const u = resolveMedia(e.voice).src; if (!au.paused) return au.pause(); if (au.dataset.of !== e.id || au.ended) { au.src = u; au.dataset.of = e.id; } au.onplay = au.onpause = () => talk.replaceChildren(icon(au.paused ? 'mic' : 'pause'), au.paused ? 'اسمعها' : 'وقّف'); au.play().catch(() => ui.toast('ما قدرنا نشغل الصوت.', true)); } }, icon('mic'), 'اسمعها');
    return sheet('one', no, h('div', { class: 'top2' }, pic, stamp(e)), h('div', { class: 'txt' }, h('h2', {}, e.title), facts.length > 0 && h('dl', {}, facts.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, b)))), ...(e.story || '').split(/\n+/).filter(Boolean).map(t => h('p', {}, t)),
      rest.length > 0 && h('div', { class: 'strip' }, rest.slice(0, 5).map((i, j) => { const q = resolveMedia(m[i]); return h('button', { 'aria-label': `صورة ${i + 1}`, style: `--r:${tilt(e, 'x' + i, 4)}`, onclick: () => ui.view(m, i) }, q.thumb || q.src ? h('img', { src: q.thumb || q.src, alt: '', loading: 'lazy', draggable: 'false' }) : icon('play'), j === 4 && rest.length > 5 && h('span', {}, `+${rest.length - 5}`)); })),
      h('div', { class: 'tools2' }, talk, ride && h('button', { class: 'inkb', onclick: () => { const here = ui.e === ride && !ui.hudEl.hidden; d.close(); if (!here) ui.cb.open(ride); } }, icon('tunnel'), ride.title), h('button', { class: 'inkb', onclick: () => ui.share(e) }, icon('share'), 'ابعتها'), own && h('button', { class: 'inkb', onclick: () => ui.studio('creature', e) }, icon('edit'), 'عدّل'))));
  }
  // ---- the book itself
  function pages(ph) {
    const l = store.entries.filter(e => e.type === 'creature').map((e, i) => [e, i]).sort(([a, i], [b, j]) => (a.date || '9').localeCompare(b.date || '9') || j - i).map(x => x[0]), room = Math.max(3, Math.floor((ph - 176) / 56)), idx = Math.max(1, Math.ceil(l.length / room)), num = i => idx + i + 1; P = n === 2 ? [{ make: inside }] : [];
    for (let k = 0; k < idx; k++) P.push({ name: 'الفهرس', make: () => contents(l.slice(k * room, (k + 1) * room).map((e, i) => [e, num(k * room + i)]), k, k + 1, l.length) }); l.forEach((e, i) => P.push({ e, name: `${i + 1} من ${l.length}`, make: () => creature(e, num(i)) })); if (own) P.push({ name: 'صفحة جديدة', make: () => add(num(l.length)) }); if (P.length % n) P.push({ make: blank });
  }
  const page = i => (P[i] || { make: blank }).make(), find = e => { const i = e ? P.findIndex(p => p.e?.id === e.id) : 0; return Math.max(0, i - i % n); };
  function rest() { left.replaceChildren(page(at + n - 1)); if (n === 2) right.replaceChildren(page(at)); leaf.hidden = true; front.replaceChildren(); back.replaceChildren(); mark(); }
  function mark() { prev.disabled = at <= 0; next.disabled = at + n >= P.length; const p = P[at].e ? P[at] : P[at + n - 1]?.e ? P[at + n - 1] : P[at + n - 1]; mid.textContent = at === 0 ? 'الفهرس' : p?.name || ''; mid.disabled = at === 0; }
  // Lays the leaf over the book for the way from this place to another. The same leaf goes forward and back; only the angle runs the other way.
  function lift(to) { const fwd = to > at, a = fwd ? at : to, b = fwd ? to : at; front.replaceChildren(page(a + n - 1)); back.replaceChildren(n === 2 ? page(b) : blank()); left.replaceChildren(page(b + n - 1)); if (n === 2) right.replaceChildren(page(a)); leaf.hidden = false; return p => lay(fwd ? p : 1 - p); }
  function lay(p) { leaf.style.transform = `rotateY(${(p * 180).toFixed(2)}deg)`; bk.style.setProperty('--sh', Math.sin(p * Math.PI).toFixed(3)); bk.style.setProperty('--p', p.toFixed(3)); }
  const run = (set, from, to, ms) => new Promise(ok => { const t0 = performance.now(), f = t => { if (gone) return ok(); const k = Math.min(1, Math.max(0, (t - t0) / ms)); set(from + (to - from) * ease(k)); k < 1 ? requestAnimationFrame(f) : ok(); }; requestAnimationFrame(f); });
  async function turn(to, set, from = 0) { to = Math.max(0, Math.min(P.length - n, to)); to -= to % n; if (busy || to === at) return; busy = true; au.pause(); if (!calm) { set ||= lift(to); await run(set, from, 1, 620 * (1 - from) + 120); } if (gone) return; at = to; rest(); busy = false; }
  function show(e) { const keep = P[at + n - 1]?.e || P[at]?.e; fit(true, keep); if (e) { const to = find(e); if (to === at) rest(); else turn(to); } }
  function fit(force, stay) {
    if (busy && force !== true) return; const W = innerWidth, H = innerHeight, short = H < 520, ah = H - (short ? 78 : 158), wide = W >= 700 && W / H > 1.12, keep = stay || P[at + n - 1]?.e || P[at]?.e; n = wide ? 2 : 1;
    const pw = Math.round(wide ? Math.min((W - (short ? 130 : 90)) / 2, short ? 430 : ah * .78, 600) : Math.min(W - 30, 500, ah * .82)), ph = Math.round(Math.min(ah, short ? ah : pw * 1.9)); bk.style.setProperty('--w', pw + 'px'); bk.style.setProperty('--h', ph + 'px'); bk.classList.toggle('two', wide); pages(ph); at = keep ? find(keep) : Math.min(at - at % n, P.length - n); if (at < 0) at = 0; if (force !== true || !bk.classList.contains('shut')) rest();
  }
  addEventListener('resize', fit); ui.book = { show, close: () => d.close() };
  // a finger pulls the page over; letting go early lays it back
  let g = null; bk.addEventListener('pointerdown', e => { if (e.button || busy || calm || !e.isPrimary) return; g = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId }; });
  bk.addEventListener('pointermove', e => { if (!g || e.pointerId !== g.id) return; const dx = e.clientX - g.x; if (!g.set) { if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - g.y) * 1.2) return; const to = at + (dx > 0 ? n : -n); if (to < 0 || to >= P.length) { g = null; return; } g.to = to; g.dir = Math.sign(dx); g.set = lift(to); busy = true; try { bk.setPointerCapture(e.pointerId); } catch { } } g.p = Math.min(.98, Math.max(0, dx * g.dir / (bk.clientWidth * (n === 2 ? .9 : .95)))); g.set(g.p); });
  const off = async e => { const q = g; g = null; if (!q?.set) return; const quick = (e.clientX - q.x) * q.dir / Math.max(30, e.timeStamp - q.t) > .35; if (e.type === 'pointerup' && (q.p > .32 || quick)) { busy = false; turn(q.to, q.set, q.p); } else { await run(q.set, q.p, 0, 260); if (!gone) { rest(); busy = false; } } }; bk.addEventListener('pointerup', off); bk.addEventListener('pointercancel', off); bk.addEventListener('dragstart', e => e.preventDefault());
  d.addEventListener('keydown', e => { if (e.target.matches('audio')) return; if (e.key === 'ArrowLeft') turn(at + n); else if (e.key === 'ArrowRight') turn(at - n); });

  // opening: the cover swings away, straight to the page that was asked for
  fit(true); at = find(first); (async () => {
    if (!calm) { busy = true; front.replaceChildren(cover()); back.replaceChildren(n === 2 ? page(at) : inside()); left.replaceChildren(page(at + n - 1)); leaf.hidden = false; lay(0); mark(); await new Promise(r => setTimeout(r, first ? 420 : 700)); bk.classList.add('opening'); await run(lay, 0, 1, 900); if (gone) return; busy = false; }
    bk.classList.remove('shut', 'opening'); fit(true, first); next.focus({ preventScroll: true, focusVisible: false });
  })();
}
