import { store, linkTo, resolveMedia, countOf, TYPES, day, h, icon } from './store.js';
import { START, T0, T1, END, ROUTE } from '../world/path.js';
import { setSound, muted, motor, sound } from './sound.js';
import { canEdit, inApp, shareLink, albumThumb } from './app.js';
import { albumLink } from './album.js';
import { halfFiles } from './half.js';
import { drawing, lines, stats } from './track.js';
const $ = id => document.getElementById(id);

export class UI {
  constructor(cb) {
    this.cb = cb; this.pinB = []; const root = $('ui');
    this.homeEl = h('main', { class: 'home' }, h('h1', { 'aria-label': 'Moh Adventures' }, 'Moh', h('br'), 'Adventures'), h('p', {}, 'رحلاتي على الدراجة، والكائنات اللي صادفتها، وقصص بحب أرجعلها.'),
      h('div', { class: 'starts' }, inApp && h('button', { class: 'go', onclick: () => this.lobby.show() }, icon('list'), 'رحلاتي'), h('button', { class: inApp ? 'pill' : 'go', onclick: () => { const e = store.entries.find(e => e.type !== 'creature'); e ? cb.open(e) : this.list('ride', 'الرحلات'); } }, 'انزل على الطريق'), h('button', { class: 'pill', onclick: () => this.tunnels() }, icon('tunnel'), 'ادخل نفق الصور')), h('small', {}, 'أو لف الكوكب واكبس على أي علامة'));
    this.nav = h('nav', { class: 'nav', 'aria-label': 'الأقسام' }, ...[['ride', 'الرحلات'], ['creature', 'دفتر المستكشف'], ['memory', 'الذكريات']].map(([t, n]) => h('button', { onclick: () => this.list(t, n) }, n)), this.addB = h('button', { class: 'add', onclick: () => inApp || import.meta.env.DEV ? this.studio() : this.studio('ride', null, null, 'mine') }, icon('plus'), inApp || import.meta.env.DEV ? 'ضيف صور' : 'المحفوظ على جهازك'));
    this.pinsEl = h('div', { class: 'pins' });
    this.cap = h('p', { class: 'cap', 'aria-live': 'polite' }); this.end = h('div', { class: 'end' }); this.titleEl = h('div', { class: 'ttl' });
    // Two pedals. Held: faster, or slower and then backwards. A short press: one step, and the bike keeps that speed.
    const pedal = (cls, dir) => {
      let t0 = 0, on = false; const down = () => { if (on) return; on = true; t0 = performance.now(); cb.hold(false); this.started(); cb.gas(dir); b.classList.add('on'); }, up = e => { if (!on) return; on = false; b.classList.remove('on'); cb.gas(0); if (performance.now() - t0 < 240 && e?.type !== 'pointercancel' && e?.type !== 'blur') cb.nudge(dir); }, key = f => e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) f(); } };
      const b = h('button', { class: 'pedal ' + cls, onpointerdown: e => { if (e.button) return; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { } down(); }, onpointerup: up, onpointercancel: up, onlostpointercapture: up, oncontextmenu: e => e.preventDefault(), onkeydown: key(down), onkeyup: key(up), onblur: up }); return b;
    };
    this.gasB = pedal('gas', 1); this.gasB.append(icon('up'), h('span', {}, 'غاز')); this.brkB = pedal('brk', -1); this.brkB.append(icon('down'), this.brkT = h('span', {}, 'ريفيرس')); this.lookB = h('button', { class: 'pill sq', 'aria-label': 'اتطلع لورا', 'aria-pressed': 'false', onclick: () => cb.look() }, icon('behind'));
    this.picsB = h('button', { class: 'pill', onclick: () => this.e.media?.length ? this.view(this.e.media, 0) : this.studio(this.e.type, this.e) }); this.chap = [['road', 'الطريق'], ['tunnel', 'نفق الصور'], ['end', 'الإطلالة']].map(([k, n]) => h('button', { onclick: () => cb.jump(k) }, n));
    const snd = h('button', { class: 'pill sq', 'aria-label': 'صوت الدراجة', 'aria-pressed': 'false', onclick: () => { setSound(!sound.on); paintS(); } }, icon('mute')), paintS = () => { snd.replaceChildren(icon(sound.on ? 'sound' : 'mute')); snd.setAttribute('aria-pressed', sound.on); }; this.started = () => { if (!sound.on && !muted()) { setSound(true); paintS(); } }; // the engine is heard from the first press, unless it was muted before
    this.au = new Audio(); this.au.preload = 'auto'; this.voB = h('button', { class: 'pill sq vo', onclick: () => this.talk(this.au.paused) }); for (const k of ['play', 'pause', 'ended']) this.au.addEventListener(k, () => this.voIcon()); this.au.addEventListener('error', () => { if (this.e?.voice && this.au.getAttribute('src')) this.voB.hidden = true; });
    this.mapEl = h('div', { class: 'mini' }); this.hudEl = h('section', { class: 'hud', 'aria-label': 'الرحلة' }, h('div', { class: 'top' }, h('button', { class: 'pill', onclick: () => cb.home() }, icon('back'), this.outT = h('span', {}, 'الكوكب')), this.titleEl), h('div', { class: 'tools' }, this.voB, this.picsB, h('button', { class: 'pill sq', 'aria-label': 'ابعت رابط الرحلة', onclick: () => this.share(this.e) }, icon('share')), snd), this.mapEl, this.cap, h('div', { class: 'dash' }, this.brkB, this.lookB, this.gasB), h('nav', { class: 'chap', 'aria-label': 'محطات الرحلة' }, this.chap), this.end);
    this.spot = h('button', { class: 'spot', onclick: () => { const e = this.seen; if (e) { cb.hold(true); this.creature(e); } } }); this.shot = h('button', { class: 'shot', onclick: () => { if (this.shotI >= 0) { cb.hold(true); this.setCruise(false); this.view(this.e.media, this.shotI); } } }); this.shot.inert = true; this.gate = h('button', { class: 'spot gate', onclick: () => { cb.jump('tunnel'); this.setCruise(true); } }); this.gate.inert = true; this.hudEl.append(this.spot, this.shot, this.gate); this.hudEl.hidden = true; this.tip = h('p', { class: 'tip' }, matchMedia('(pointer: coarse)').matches ? 'كبسة على «غاز» وبتمشي لحالك، وكل كبسة بتزيد السرعة. اسحب الشاشة عشان تتطلع حواليك وتحتك.' : 'كبسة على «غاز» وبتمشي لحالك، أو استعمل أسهم الكيبورد. اسحب بالماوس عشان تتطلع حواليك وتحتك.');
    this.toastEl = h('div', { class: 'toast', role: 'status' }); this.busy = h('div', { class: 'busy', role: 'status', hidden: true }, 'عم نبني المكان'); this.hudEl.append(this.tip);
    root.append(this.pinsEl, this.homeEl, this.nav, this.hudEl, this.busy, this.toastEl); this.homeEl.inert = this.nav.inert = true;
  }
  progress(p) { $('bar').style.transform = `scaleX(${Math.min(1, p)})`; }
  ready() { this.lift(); this.homeEl.inert = this.nav.inert = false; this.addB.hidden = !canEdit() || inApp; document.body.classList.add('in'); }
  lift() { const l = $('load'); if (!l) return; l.classList.add('gone'); setTimeout(() => l.remove(), 900); }
  // The app opens on its own list, with the globe one press away.
  enterLobby(l) { this.lobby = l; $('ui').prepend(l.el); this.addB.hidden = true; this.lift(); }
  get atLobby() { return !!this.lobby?.on; }
  albumThumb(x) { return albumThumb(x); }
  fail(t) { $('load')?.classList.add('bad'); if ($('loadt')) $('loadt').textContent = t; }
  wait(on, t = 'عم نبني المكان') { this.busy.textContent = t; this.busy.hidden = !on; }
  toast(t, bad) { const el = this.toastEl; el.textContent = t; clearTimeout(this.tt); const up = () => el.showPopover && el.matches(':popover-open'); if (el.showPopover) { el.popover = 'manual'; if (up()) el.hidePopover(); el.className = 'toast'; el.showPopover(); el.offsetWidth; } el.className = 'toast show' + (bad ? ' bad' : ''); this.tt = setTimeout(() => { el.classList.remove('show'); this.tt = setTimeout(() => up() && el.hidePopover(), 450); }, 6000); } // a popover, so it is seen above any open window
  async share(e) {
    if (store.unsaved.has(e.id)) return this.toast('هاي محفوظة على جهازك بس. انشرها أول، وبعدها بصير إلها رابط.'); const url = linkTo(e);
    if (inApp) return shareLink(e.title, url).catch(() => this.toast(url));
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: e.title, url }); return; } catch (x) { if (x.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.toast('انتسخ الرابط. الصقه وين ما بدك.'); } catch { this.toast(url); }
  }
  voIcon() { const on = !this.au.paused && !this.au.ended; sound.talking = on; this.voB.replaceChildren(icon(on ? 'pause' : 'mic')); this.voB.setAttribute('aria-label', on ? 'وقف صوت القصة' : 'اسمع القصة بصوت صاحبها'); this.voB.classList.toggle('on', on); }
  talk(on) { this.waits = false; this.held = false; if (!on) return this.au.pause(); if (this.au.ended) this.au.currentTime = 0; this.au.play().catch(e => { if (e.name === 'NotAllowedError') { this.voB.classList.add('ask'); addEventListener('pointerup', () => { if (this.au.paused && !this.hudEl.hidden) this.au.play().then(() => this.voB.classList.remove('ask')).catch(() => {}); }, { once: true }); } }); }
  setCruise(on) { if (on) this.started(); else this.cb.gas(0); this.cb.keep(on ? 24 : 0); }
  looking(back) { this.lookB.setAttribute('aria-pressed', back); }
  owner() { return canEdit(); }
  get adding() { return !!document.querySelector('dialog.studio[open],dialog.book[open]'); }
  modal() { return !!document.querySelector('dialog[open]'); }
  dialog(cls, label, ...kids) {
    // The browser's own event waits for the next drawn frame, which may be long in coming, so the end is not left to it.
    const d = h('dialog', { class: cls, 'aria-label': label }, ...kids); const shut = d.close.bind(d), end = () => { if (!d.isConnected) return; d.dispatchEvent(new Event('gone')); d.remove(); }; d.close = v => { shut(v); end(); }; d.addEventListener('close', end); d.addEventListener('pointerdown', e => { d.hit = e.target === d; }); d.addEventListener('click', e => { if (e.target === d && d.hit && !d.dataset.keep) d.close(); });
    document.body.append(d); d.showModal(); return d;
  }
  closeB(d) { return h('button', { class: 'close', 'aria-label': 'سكّر', onclick: () => d().close() }, icon('x')); }

  pins(ps) {
    const list = store.entries.filter(e => e.lat != null); if (this.pinB.length !== ps.length || this.pinB.some((b, i) => b.e !== list[i])) { this.pinB = list.map(e => { const b = h('button', { class: 'pin ' + e.type, onclick: () => this.cb.open(e) }, e.title); b.e = e; return b; }); this.pinsEl.replaceChildren(...this.pinB); this.pinW = this.pinB.map(b => b.offsetWidth); }
    const used = [], TOP = 100, low = innerWidth < innerHeight ? this.homeEl.offsetTop - 26 : 1e4; ps.forEach((p, i) => { const b = this.pinB[i], w = this.pinW[i]; let y = Math.max(TOP, Math.min(low, p.y - 34)), dir = -1; const x = Math.min(innerWidth - w / 2 - 8, Math.max(w / 2 + 8, p.x)); if (p.front) { for (let k = 0, hit; k < 14; k++) { hit = used.find(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 4 && Math.abs(u[1] - y) < 46); if (!hit) break; y = hit[1] + dir * 48; if (y < TOP) { dir = 1; y = hit[1] + 48; } } used.push([x, y, w]); } b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; const on = p.front && y <= low; if (b.on !== on) { b.on = on; b.classList.toggle('on', on); b.inert = !on; } });
  }
  enter(e) { this.quiet(); motor(null); this.book?.close(); document.body.classList.remove('in'); this.homeEl.inert = this.nav.inert = true; this.hudEl.hidden = true; this.pinsEl.hidden = true; this.end.replaceChildren(); this.end.classList.remove('on'); }
  riding(e) {
    this.e = e; this.seen = null; this.spot.classList.remove('on'); this.spot.inert = true; this.lastCap = null; this.endOn = false; this.parts = (e.story || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    { const n = e.media?.length; this.shotI = null; this.shot.classList.remove('on'); this.shot.inert = true; this.gateOn = false; this.gate.classList.remove('on'); this.gate.inert = true; this.chap[1].textContent = n ? 'نفق الصور' : 'النفق'; if (n) this.gate.replaceChildren(h('small', {}, 'قدامك'), h('b', {}, 'نفق الصور'), h('small', { class: 'n' }, countOf(e.media)), h('span', {}, 'ادخله')); }
    this.titleEl.replaceChildren(h('h2', {}, e.title), h('p', {}, [e.place, day(e.date)].filter(Boolean).join('، '))); { const n = e.media?.length; this.picsB.hidden = !n && !this.owner(); this.picsB.classList.toggle('want', !n); this.picsB.replaceChildren(icon(n ? 'pics' : 'plus'), h('span', {}, n ? 'الصور' : 'ضيف صور'), n ? String(n) : ''); }
    this.voB.hidden = !e.voice; this.voB.classList.remove('ask'); this.waits = !!e.voice; this.held = false; if (e.voice) { this.au.src = resolveMedia(e.voice).src; this.voIcon(); }
    this.map = lines(e.track).length ? drawing(e.track) : null; this.mapEl.hidden = !this.map; if (this.map) this.mapEl.replaceChildren(this.map.svg, h('span', {}, stats(e.track))); sound.sea = !!ROUTE.sea;
    this.hudEl.hidden = false; this.tip.classList.remove('gone'); this.cap.textContent = ''; this.cap.className = 'cap'; this.gasB.focus({ preventScroll: true, focusVisible: false });
  }
  quiet() { this.setCruise(false); this.waits = this.held = false; this.au.pause(); this.au.removeAttribute('src'); }
  leave() { this.quiet(); this.hudEl.hidden = true; motor(null); }
  home(list) { if (list) this.lobby.show(); document.body.classList.add('in'); this.homeEl.inert = this.nav.inert = false; this.pinsEl.hidden = false; if (!list) this.homeEl.querySelector('.go').focus({ preventScroll: true, focusVisible: false }); }
  hud(st, tun) {
    if (this.hudEl.hidden) return; const go = st.v > .4; if (go !== this.vv) { this.vv = go; this.brkT.textContent = go ? 'بريك' : 'ريفيرس'; } motor({ v: st.v, rpm: st.engine.rpm, load: st.engine.load, tunnel: tun }); if (st.v > 5) this.tip.classList.add('gone'); this.map?.at((st.s - START) / (END - START));
    const over = this.modal(); sound.quiet = over; if (this.waits && st.v > 1 && !over) this.talk(true); if (over && !this.au.paused) { this.au.pause(); this.held = true; } else if (!over && this.held) this.talk(true);
    const see = this.cb.board(st.board); if (see !== this.seen) { this.seen = see; this.spot.inert = !see; this.spot.classList.toggle('on', !!see); if (see) this.spot.replaceChildren(h('small', {}, 'هون شفت'), h('b', {}, see.title), h('span', {}, 'وقف وشوفه')); }
    const g = !!this.e.media?.length && !see && st.intro < .1 && st.s > T0 - 330 && st.s < T0 - 48; if (g !== this.gateOn) { this.gateOn = g; this.gate.inert = !g; this.gate.classList.toggle('on', g); }
    const si = st.shot ?? null; if (si !== this.shotI) { this.shotI = si; const m = this.e.media?.[si], on = si !== null; this.shot.inert = !m; this.shot.classList.toggle('on', on); if (on) this.tip.classList.add('gone'); if (on) this.shot.replaceChildren(...(m ? [h('small', {}, `${si + 1} من ${this.e.media.length}`), m.caption && h('p', {}, m.caption), h('span', {}, icon(m.kind === 'image' ? 'pics' : 'play'), m.kind === 'image' ? 'كبّرها' : 'شغّله')] : [h('small', {}, 'قصة الرحلة'), h('p', {}, this.parts[0] || this.e.title)]).filter(Boolean)); }
    const n = this.parts.length, a = START + 25, b = T0 - 60, i = n && st.s >= START && st.intro < .1 && st.s < b ? Math.min(n - 1, Math.max(0, Math.floor((st.s - a) / (b - a) * n))) : -1; const txt = i >= 0 ? this.parts[i] : '';
    if (txt !== this.lastCap) { this.lastCap = txt; this.cap.classList.remove('on'); clearTimeout(this.ct); this.ct = setTimeout(() => { this.cap.textContent = txt; if (txt) this.cap.classList.add('on'); }, this.cap.textContent ? 260 : 0); }
    const c = st.s < T0 - 50 ? 0 : st.s < T1 ? 1 : 2; if (c !== this.cc) { this.cc = c; this.chap.forEach((b, j) => b.setAttribute('aria-current', j === c)); }
    const end = st.s > END - 14; if (end !== this.endOn) { this.endOn = end; this.end.classList.toggle('on', end); this.end.inert = !end; if (end) { this.setCruise(false); const l = store.entries.filter(e => e.type !== 'creature'), nx = l[(l.indexOf(this.e) + 1) % l.length]; this.end.replaceChildren(h('h3', {}, 'وصلت'), h('div', {}, this.e.media?.length && h('button', { class: 'pill', onclick: () => { this.cb.jump('tunnel'); this.setCruise(true); } }, icon('tunnel'), 'ارجع لنفق الصور'), nx && nx !== this.e && h('button', { class: 'go', onclick: () => this.cb.open(nx) }, `كمّل على ${nx.title}`), h('button', { class: 'pill', onclick: () => this.cb.jump('road') }, 'عيد الطريق'))); } }
  }

  thumb(e) { const m = e.media?.find(m => m.thumb || m.kind === 'image'); if (!m) return h('span', { class: 'th ' + (e.scene || '') + ' ' + (e.time || '') }); const r = resolveMedia(m); return h('img', { class: 'th', src: r.thumb || r.src, alt: '', loading: 'lazy' }); }
  list(type, name) {
    if (type === 'creature') return this.creature(); const l = store.entries.filter(e => e.type === type); let d; const empty = { ride: ['لسا ما في رحلات', 'ضيف أول رحلة'], memory: ['لسا ما في ذكريات', 'ضيف أول ذكرى'] }[type];
    const body = !l.length ? h('div', { class: 'empty' }, h('p', {}, empty[0]), this.owner() && h('button', { class: 'go', onclick: () => { d.close(); this.studio(type); } }, empty[1]))
      : h('ul', { class: 'rows' }, l.map(e => h('li', {}, h('button', { onclick: () => { d.close(); this.cb.open(e); } }, this.thumb(e), h('span', {}, h('b', {}, e.title), h('small', {}, [e.place, day(e.date)].filter(Boolean).join('، ')))))));
    d = this.dialog('drawer', name, h('header', {}, h('h2', {}, name), this.closeB(() => d)), body);
  }
  // The phone's back button: closes what is on top first. False lets the app go to the background.
  back(riding) { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return true; } if (riding) { this.cb.home(); return true; } if (this.lobby && !this.lobby.on) { this.lobby.show(); return true; } return false; }
  // Straight into a tunnel: one ride opens at once, more than one asks which.
  tunnels() {
    const l = store.entries.filter(e => e.type !== 'creature' && e.media?.length); if (!l.length) return this.toast('لسا ما في صور بالنفق.'); const to = e => this.cb.open(e, true, 'tunnel'); if (l.length === 1) return to(l[0]); let d;
    d = this.dialog('drawer', 'نفق الصور', h('header', {}, h('h2', {}, 'نفق الصور'), this.closeB(() => d)), h('ul', { class: 'rows' }, l.map(e => h('li', {}, h('button', { onclick: () => { d.close(); to(e); } }, this.thumb(e), h('span', {}, h('b', {}, e.title), h('small', {}, countOf(e.media))))))));
  }
  // The explorer's notebook, at this creature's page or at its first one.
  async creature(e) { motor(null); try { (await import('./journal.js')).openJournal(this, e); } catch (x) { console.error(x); this.cb.closed(e); this.toast('ما قدرنا نفتح الدفتر. تأكد من النت وجرب.', true); } }
  yt(m) { const box = h('div', { class: 'yt' }, h('button', { onclick: () => { box.replaceChildren(h('iframe', { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.id)}?autoplay=1&rel=0`, allow: 'autoplay; fullscreen; encrypted-media', allowfullscreen: true, title: m.caption || 'فيديو يوتيوب', referrerpolicy: 'strict-origin-when-cross-origin' })); } }, icon('play'), 'شغّل الفيديو من يوتيوب')); return box; }
  view(list, i) {
    if (!list?.length) return; const mine = store.entries.find(e => e.media === list), stage = h('div', { class: 'stage' }), cap = h('p', { 'aria-live': 'polite' }); let d;
    const show = k => { i = (k + list.length) % list.length; const m = list[i], r = resolveMedia(m); stage.replaceChildren(m.kind === 'video' ? h('video', { src: r.src, poster: r.thumb, controls: true, autoplay: true, playsInline: true }) : m.kind === 'youtube' ? this.yt(m) : h('img', { src: r.src, alt: m.caption || `صورة ${i + 1}` })); cap.textContent = [list.length > 1 && `${i + 1} من ${list.length}`, m.caption].filter(Boolean).join('، '); };
    d = this.dialog('view', 'عارض الصور', stage, h('footer', {}, list.length > 1 && h('button', { class: 'pill sq', 'aria-label': 'اللي قبلها', onclick: () => show(i - 1) }, icon('back')), cap, mine && this.owner() && h('button', { class: 'pill', onclick: () => { d.close(); this.studio(mine.type, mine); } }, icon('plus'), 'ضيف صور'), list.length > 1 && h('button', { class: 'pill sq', 'aria-label': 'اللي بعدها', onclick: () => show(i + 1) }, icon('next'))), this.closeB(() => d));
    d.addEventListener('keydown', e => { if (e.target.matches('video')) return; if (e.key === 'ArrowLeft') show(i + 1); if (e.key === 'ArrowRight') show(i - 1); }); show(i);
  }
  // Published, or kept: what now?
  done(e, out) {
    let d; const tun = e.type !== 'creature' && e.media.length, svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 52 52'); svg.setAttribute('class', 'check'); svg.setAttribute('aria-hidden', 'true'); for (const [t, a] of [['circle', { cx: 26, cy: 26, r: 23, pathLength: 1 }], ['path', { d: 'M15 27l8 8 15-17', pathLength: 1 }]]) { const x = document.createElementNS(svg.namespaceURI, t); for (const k in a) x.setAttribute(k, a[k]); svg.append(x); }
    d = this.dialog('done', out ? 'انتشرت' : 'انحفظت', svg, h('h2', {}, out ? 'انتشرت' : 'انحفظت'), h('p', {}, out ? `«${e.title}» بتظهر للكل خلال دقيقة أو ثنتين.` : `«${e.title}» على جهازك. بتقدر تنشرها للكل وقت ما بدك.`), h('button', { class: 'go', onclick: () => { d.close(); this.cb.open(e, true, tun ? 'tunnel' : undefined); } }, tun ? 'شوفها بنفق الصور' : 'شوفها'), h('div', { class: 'hb' }, out && h('button', { class: 'pill', onclick: () => this.share(e) }, icon('share'), 'ابعت الرابط'), h('button', { class: 'pill', onclick: () => d.close() }, 'تمام')));
  }
  // What came from the phone's share menu: the link of an album, or photos for a new entry or one that is already there.
  // While something is being saved it waits its turn, so it is neither lost nor mixed into that.
  async shared(x) {
    await this.opening; const { files, text } = x; if (this.desk?.busy()) { (this.late ??= []).push(x); return this.toast('وصلت. بنفتحها أول ما يخلص الحفظ.'); }
    if (!files.length && text) { const { link, why } = albumLink(text); if (!link) return this.toast(why, true); return this.desk ? this.desk.link(link) : this.studio('ride', null, null, 'add', { link }); }
    if (!files.length) return this.toast('ما وصلت ولا صورة. جرب شاركها مرة ثانية.', true); if (this.desk) return this.desk.add(files);
    // The phone closed the app while its photos were being chosen: they go to where they were wanted.
    const halves = [...store.halves.values()], here = halves.find(x => x.picking && Date.now() - x.at < 36e5); if (here) return this.resume(here, files); const open = halves.filter(x => !x.edit && !x.empty), own = store.entries.filter(e => !e.sample); if (!own.length && !open.length) return this.studio('ride', null, files);
    let d; const to = e => { d.close(); this.studio(e?.type || 'ride', e, files); }, n = files.length;
    d = this.dialog('drawer', 'لوين هالصور؟', h('header', {}, h('h2', {}, 'لوين هالصور؟'), this.closeB(() => d)), h('div', { class: 'where2' }, h('p', {}, n === 1 ? 'وصل ملف واحد.' : n === 2 ? 'وصل ملفين.' : n < 11 ? `وصلت ${n} ملفات.` : `وصل ${n} ملف.`), h('button', { class: 'go', onclick: () => to(null) }, 'ضيفها جديدة'), h('p', {}, 'أو حطها على وحدة موجودة:')),
      h('ul', { class: 'rows' }, open.map(x => h('li', {}, h('button', { onclick: () => { d.close(); this.resume(x, files); } }, h('span', {}, h('b', {}, x.name), h('small', {}, 'لسا ما خلصت'))))), own.map(e => h('li', {}, h('button', { onclick: () => to(e) }, this.thumb(e), h('span', {}, h('b', {}, e.title), h('small', {}, [TYPES[e.type], day(e.date)].filter(Boolean).join('، '))))))));
    d.dataset.keep = 1;
  }
  free() { this.desk = null; const l = this.late; this.late = null; if (l) setTimeout(async () => { document.querySelector('.done[open]')?.close(); for (const x of l) await this.shared(x); }); }
  resume(x, files) { return this.studio(x.s.type, x.edit ? store.entries.find(e => e.id === x.id) : null, files, 'add', { half: x }); }
  studio(...a) { return this.opening = this.open1(...a); }
  async open1(type, edit, files, tab, o = {}) {
    this.setCruise(false); motor(null);
    // Something that was not finished comes back as it was, also when its trip is opened again to be changed. It is never published by itself.
    try { const { openStudio } = await import('./studio.js'), half = o.half || edit && store.halves.get(edit.id); if (half) o = { ...o, auto: false, half, moved: o.moved || half.moved, had: await halfFiles(half.id) }; openStudio(this, type, edit, files, tab, o); } catch (e) { console.error(e); this.toast('ما قدرنا نفتح صفحة الإضافة. حدّث الصفحة وجرب.', true); } }
}
