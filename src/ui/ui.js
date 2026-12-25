import { store, linkTo, resolveMedia, countOf, TYPES, day, h, icon } from './store.js';
import { START, T0, T1, END, ROUTE } from '../world/path.js';
import { setSound, wanted, wind, sound } from './sound.js';
import { canEdit, inApp, shareLink } from './app.js';
import { drawing, lines, stats } from './track.js';
const $ = id => document.getElementById(id);

export class UI {
  constructor(cb) {
    this.cb = cb; this.pinB = []; const root = $('ui');
    this.homeEl = h('main', { class: 'home' }, h('h1', { 'aria-label': 'Moh Adventures' }, 'Moh', h('br'), 'Adventures'), h('p', {}, 'رحلاتي على الدراجة، والكائنات اللي صادفتها، وقصص بحب أرجعلها.'),
      h('div', { class: 'starts' }, inApp && h('button', { class: 'go', onclick: () => this.studio() }, icon('plus'), 'ضيف صور وقصة'), h('button', { class: inApp ? 'pill' : 'go', onclick: () => { const e = store.entries.find(e => e.type !== 'creature'); e ? cb.open(e) : this.list('ride', 'الرحلات'); } }, 'انزل على الطريق'), h('button', { class: 'pill', onclick: () => this.tunnels() }, icon('tunnel'), 'ادخل نفق الصور')), h('small', {}, 'أو لف الكوكب واكبس على أي علامة'));
    this.nav = h('nav', { class: 'nav', 'aria-label': 'الأقسام' }, ...[['ride', 'الرحلات'], ['creature', 'الكائنات'], ['memory', 'الذكريات']].map(([t, n]) => h('button', { onclick: () => this.list(t, n) }, n)), this.addB = h('button', { class: 'add', onclick: () => inApp || import.meta.env.DEV ? this.studio() : this.studio('ride', null, null, 'mine') }, icon('plus'), inApp || import.meta.env.DEV ? 'ضيف صور' : 'المحفوظ على جهازك'));
    this.pinsEl = h('div', { class: 'pins' });
    this.cap = h('p', { class: 'cap', 'aria-live': 'polite' }); this.spd = h('b', {}, '0'); this.end = h('div', { class: 'end' }); this.titleEl = h('div', { class: 'ttl' });
    // A short press keeps the bike going until the next press; holding works like a real throttle.
    this.cruise = false; let t0 = 0, press = false; const down = () => { if (this.cruise) { this.setCruise(false); this.braking = true; cb.hold(true); return; } this.braking = false; cb.hold(false); press = true; t0 = performance.now(); cb.gas(1); }, up = () => { if (!press) return; press = false; if (performance.now() - t0 < 280) this.setCruise(true); else cb.gas(0); };
    this.gasB = h('button', { class: 'gas', onpointerdown: e => { if (e.button) return; e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch { } down(); }, onpointerup: up, onpointercancel: up, onlostpointercapture: up, oncontextmenu: e => e.preventDefault(), onkeydown: e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down(); } }, onkeyup: e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } }, onblur: up }, 'امشي');
    this.picsB = h('button', { class: 'pill', onclick: () => this.e.media?.length ? this.view(this.e.media, 0) : this.studio(this.e.type, this.e) }); this.chap = [['road', 'الطريق'], ['tunnel', 'نفق الصور'], ['end', 'الإطلالة']].map(([k, n]) => h('button', { onclick: () => cb.jump(k) }, n));
    const snd = h('button', { class: 'pill sq', 'aria-label': 'شغل صوت الريح', 'aria-pressed': 'false', onclick: () => { setSound(!sound.on); paintS(); } }, icon('mute')), paintS = () => { snd.replaceChildren(icon(sound.on ? 'sound' : 'mute')); snd.setAttribute('aria-pressed', sound.on); }; if (wanted()) addEventListener('pointerup', e => { if (!sound.on && !snd.contains(e.target)) { setSound(true); paintS(); } }, { once: true });
    this.au = new Audio(); this.au.preload = 'auto'; this.voB = h('button', { class: 'pill sq vo', onclick: () => this.talk(this.au.paused) }); for (const k of ['play', 'pause', 'ended']) this.au.addEventListener(k, () => this.voIcon()); this.au.addEventListener('error', () => { if (this.e?.voice && this.au.getAttribute('src')) this.voB.hidden = true; });
    this.mapEl = h('div', { class: 'mini' }); this.hudEl = h('section', { class: 'hud', 'aria-label': 'الرحلة' }, h('div', { class: 'top' }, h('button', { class: 'pill', onclick: () => cb.home() }, icon('back'), 'الكوكب'), this.titleEl), h('div', { class: 'tools' }, this.voB, this.picsB, h('button', { class: 'pill sq', 'aria-label': 'ابعت رابط الرحلة', onclick: () => this.share(this.e) }, icon('share')), snd), this.mapEl, this.cap, h('div', { class: 'dash' }, h('div', { class: 'spd', 'aria-hidden': 'true' }, this.spd, h('span', {}, 'كم/س')), this.gasB), h('nav', { class: 'chap', 'aria-label': 'محطات الرحلة' }, this.chap), this.end);
    this.spot = h('button', { class: 'spot', onclick: () => { const e = this.seen; if (e) { cb.hold(true); this.creature(e); } } }); this.shot = h('button', { class: 'shot', onclick: () => { if (this.shotI >= 0) { cb.hold(true); this.setCruise(false); this.view(this.e.media, this.shotI); } } }); this.shot.inert = true; this.gate = h('button', { class: 'spot gate', onclick: () => { cb.jump('tunnel'); this.setCruise(true); } }); this.gate.inert = true; this.hudEl.append(this.spot, this.shot, this.gate); this.hudEl.hidden = true; this.tip = h('p', { class: 'tip' }, matchMedia('(pointer: coarse)').matches ? 'اكبس «امشي» مرة وبتضل ماشي، واسحب الشاشة عشان تتفرج حواليك' : 'اكبس «امشي» مرة وبتضل ماشي، واسحب بالماوس عشان تتفرج حواليك');
    this.toastEl = h('div', { class: 'toast', role: 'status' }); this.busy = h('div', { class: 'busy', role: 'status', hidden: true }, 'عم نبني المكان'); this.hudEl.append(this.tip);
    root.append(this.pinsEl, this.homeEl, this.nav, this.hudEl, this.busy, this.toastEl); this.homeEl.inert = this.nav.inert = true;
  }
  progress(p) { $('bar').style.transform = `scaleX(${Math.min(1, p)})`; }
  ready() { $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 900); this.homeEl.inert = this.nav.inert = false; this.addB.hidden = !canEdit() || inApp; document.body.classList.add('in'); }
  fail(t) { $('load')?.classList.add('bad'); if ($('loadt')) $('loadt').textContent = t; }
  wait(on) { this.busy.hidden = !on; }
  toast(t, bad) { this.toastEl.textContent = t; this.toastEl.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(this.tt); this.tt = setTimeout(() => this.toastEl.classList.remove('show'), 6000); }
  async share(e) {
    if (store.unsaved.has(e.id)) return this.toast('هاي محفوظة على جهازك بس. انشرها أول، وبعدها بصير إلها رابط.'); const url = linkTo(e);
    if (inApp) return shareLink(e.title, url).catch(() => this.toast(url));
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: e.title, url }); return; } catch (x) { if (x.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); this.toast('انتسخ الرابط. الصقه وين ما بدك.'); } catch { this.toast(url); }
  }
  voIcon() { const on = !this.au.paused && !this.au.ended; sound.talking = on; this.voB.replaceChildren(icon(on ? 'pause' : 'mic')); this.voB.setAttribute('aria-label', on ? 'وقف صوت القصة' : 'اسمع القصة بصوت صاحبها'); this.voB.classList.toggle('on', on); }
  talk(on) { this.waits = false; this.held = false; if (!on) return this.au.pause(); if (this.au.ended) this.au.currentTime = 0; this.au.play().catch(e => { if (e.name === 'NotAllowedError') { this.voB.classList.add('ask'); addEventListener('pointerup', () => { if (this.au.paused && !this.hudEl.hidden) this.au.play().then(() => this.voB.classList.remove('ask')).catch(() => {}); }, { once: true }); } }); }
  setCruise(on) { this.cruise = on; this.gasB.textContent = on ? 'وقّف' : 'امشي'; this.gasB.classList.toggle('on', on); if (!on) this.cb.gas(0); }
  owner() { return canEdit(); }
  get adding() { return !!document.querySelector('dialog.studio[open]'); }
  modal() { return !!document.querySelector('dialog[open]'); }
  dialog(cls, label, ...kids) {
    const d = h('dialog', { class: cls, 'aria-label': label }, ...kids); d.addEventListener('close', () => { d.dispatchEvent(new Event('gone')); d.remove(); }); d.addEventListener('pointerdown', e => { d.hit = e.target === d; }); d.addEventListener('click', e => { if (e.target === d && d.hit && !d.dataset.keep) d.close(); });
    document.body.append(d); d.showModal(); return d;
  }
  closeB(d) { return h('button', { class: 'close', 'aria-label': 'سكّر', onclick: () => d().close() }, icon('x')); }

  pins(ps) {
    const list = store.entries.filter(e => e.lat != null); if (this.pinB.length !== ps.length || this.pinB.some((b, i) => b.e !== list[i])) { this.pinB = list.map(e => { const b = h('button', { class: 'pin ' + e.type, onclick: () => this.cb.open(e) }, e.title); b.e = e; return b; }); this.pinsEl.replaceChildren(...this.pinB); this.pinW = this.pinB.map(b => b.offsetWidth); }
    const used = [], TOP = 100, low = innerWidth < innerHeight ? this.homeEl.offsetTop - 26 : 1e4; ps.forEach((p, i) => { const b = this.pinB[i], w = this.pinW[i]; let y = Math.max(TOP, Math.min(low, p.y - 34)), dir = -1; const x = Math.min(innerWidth - w / 2 - 8, Math.max(w / 2 + 8, p.x)); if (p.front) { for (let k = 0, hit; k < 14; k++) { hit = used.find(u => Math.abs(u[0] - x) < (u[2] + w) / 2 + 4 && Math.abs(u[1] - y) < 46); if (!hit) break; y = hit[1] + dir * 48; if (y < TOP) { dir = 1; y = hit[1] + 48; } } used.push([x, y, w]); } b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; const on = p.front && y <= low; if (b.on !== on) { b.on = on; b.classList.toggle('on', on); b.inert = !on; } });
  }
  enter(e) { this.quiet(); document.body.classList.remove('in'); this.homeEl.inert = this.nav.inert = true; this.hudEl.hidden = true; this.pinsEl.hidden = true; this.end.replaceChildren(); this.end.classList.remove('on'); }
  riding(e) {
    this.e = e; this.seen = null; this.spot.classList.remove('on'); this.spot.inert = true; this.lastCap = null; this.endOn = false; this.parts = (e.story || '').split(/\n\s*\n/).map(s => s.trim()).filter(Boolean);
    { const n = e.media?.length; this.shotI = null; this.shot.classList.remove('on'); this.shot.inert = true; this.gateOn = false; this.gate.classList.remove('on'); this.gate.inert = true; this.chap[1].textContent = n ? 'نفق الصور' : 'النفق'; if (n) this.gate.replaceChildren(h('small', {}, 'قدامك'), h('b', {}, 'نفق الصور'), h('small', { class: 'n' }, countOf(e.media)), h('span', {}, 'ادخله')); }
    this.titleEl.replaceChildren(h('h2', {}, e.title), h('p', {}, [e.place, day(e.date)].filter(Boolean).join('، '))); { const n = e.media?.length; this.picsB.hidden = !n && !this.owner(); this.picsB.classList.toggle('want', !n); this.picsB.replaceChildren(icon(n ? 'pics' : 'plus'), h('span', {}, n ? 'الصور' : 'ضيف صور'), n ? String(n) : ''); }
    this.voB.hidden = !e.voice; this.voB.classList.remove('ask'); this.waits = !!e.voice; this.held = false; if (e.voice) { this.au.src = resolveMedia(e.voice).src; this.voIcon(); }
    this.map = lines(e.track).length ? drawing(e.track) : null; this.mapEl.hidden = !this.map; if (this.map) this.mapEl.replaceChildren(this.map.svg, h('span', {}, stats(e.track))); sound.sea = !!ROUTE.sea;
    this.hudEl.hidden = false; this.tip.classList.remove('gone'); this.cap.textContent = ''; this.cap.className = 'cap'; this.gasB.focus({ preventScroll: true, focusVisible: false });
  }
  quiet() { this.setCruise(false); this.braking = false; this.waits = this.held = false; this.au.pause(); this.au.removeAttribute('src'); }
  leave() { this.quiet(); this.hudEl.hidden = true; wind(0, false); this.wq = 0; }
  home() { document.body.classList.add('in'); this.homeEl.inert = this.nav.inert = false; this.pinsEl.hidden = false; this.homeEl.querySelector('.go').focus({ preventScroll: true, focusVisible: false }); }
  hud(st, tun) {
    if (this.hudEl.hidden) return; const v = Math.round(Math.abs(st.v) * 3.6); if (v !== this.vv) this.spd.textContent = this.vv = v; wind(st.v, tun); if (this.braking && Math.abs(st.v) < .3) { this.braking = false; this.cb.hold(false); } if (st.v > 5) this.tip.classList.add('gone'); this.map?.at((st.s - START) / (END - START));
    const over = this.modal(); if (this.waits && st.v > 1 && !over) this.talk(true); if (over && !this.au.paused) { this.au.pause(); this.held = true; } else if (!over && this.held) this.talk(true);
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
    const l = store.entries.filter(e => e.type === type); let d; const empty = { ride: ['لسا ما في رحلات', 'ضيف أول رحلة'], creature: ['لسا ما سجلت ولا كائن', 'ضيف أول كائن'], memory: ['لسا ما في ذكريات', 'ضيف أول ذكرى'] }[type];
    const body = !l.length ? h('div', { class: 'empty' }, h('p', {}, empty[0]), this.owner() && type === 'creature' && h('small', {}, 'صوّر أي حيوان أو حشرة بتصادفها، واكتب شو عرفت عنها. كل وحدة بتصير بطاقة هون.'), this.owner() && h('button', { class: 'go', onclick: () => { d.close(); this.studio(type); } }, empty[1]))
      : h('ul', { class: type === 'creature' ? 'cards' : 'rows' }, l.map(e => h('li', {}, h('button', { onclick: () => { d.close(); this.cb.open(e); } }, this.thumb(e), h('span', {}, h('b', {}, e.title), h('small', {}, [e.place, day(e.date)].filter(Boolean).join('، ')))))));
    d = this.dialog('drawer', name, h('header', {}, h('h2', {}, name), this.closeB(() => d)), body);
  }
  // The phone's back button: closes what is on top first. False lets the app go to the background.
  back(riding) { const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { if (d.dispatchEvent(new Event('cancel', { cancelable: true }))) d.close(); return true; } if (riding) { this.cb.home(); return true; } return false; }
  // Straight into a tunnel: one ride opens at once, more than one asks which.
  tunnels() {
    const l = store.entries.filter(e => e.type !== 'creature' && e.media?.length); if (!l.length) return this.toast('لسا ما في صور بالنفق.'); const to = e => this.cb.open(e, true, 'tunnel'); if (l.length === 1) return to(l[0]); let d;
    d = this.dialog('drawer', 'نفق الصور', h('header', {}, h('h2', {}, 'نفق الصور'), this.closeB(() => d)), h('ul', { class: 'rows' }, l.map(e => h('li', {}, h('button', { onclick: () => { d.close(); to(e); } }, this.thumb(e), h('span', {}, h('b', {}, e.title), h('small', {}, countOf(e.media))))))));
  }
  creature(e) {
    let d; const m = e.media?.[0], r = m && resolveMedia(m), pic = m ? (m.kind === 'video' ? h('video', { src: r.src, poster: r.thumb, controls: true, playsInline: true }) : m.kind === 'youtube' ? this.yt(m) : h('img', { src: r.src, alt: m.caption || e.title })) : h('div', { class: 'nopic' }, 'لسا بدون صورة'), shine = h('i', { 'aria-hidden': 'true' }), frame = h('figure', {}, pic, shine);
    d = this.dialog('spec', e.title, frame, h('div', { class: 'info' }, this.closeB(() => d), h('h2', {}, e.title), h('p', { class: 'meta' }, [e.place, day(e.date)].filter(Boolean).join('، ')), ...(e.story || '').split(/\n+/).map(p => h('p', {}, p)), e.voice && h('audio', { src: resolveMedia(e.voice).src, controls: true, preload: 'metadata' }), h('div', { class: 'acts' }, e.media?.length > 1 && h('button', { class: 'pill', onclick: () => this.view(e.media, 0) }, icon('pics'), `كل الصور ${e.media.length}`), h('button', { class: 'pill', onclick: () => this.share(e) }, icon('share'), 'ابعت الرابط'))));
    d.addEventListener('gone', () => this.cb.closed(e));
    if (!this.cb.calm) d.addEventListener('pointermove', ev => { const b = frame.getBoundingClientRect(), x = (ev.clientX - b.left) / b.width - .5, y = (ev.clientY - b.top) / b.height - .5; frame.style.transform = `perspective(900px) rotateY(${(x * 13).toFixed(2)}deg) rotateX(${(-y * 11).toFixed(2)}deg)`; shine.style.transform = `translate(${(x * 60).toFixed(1)}%,${(y * 60).toFixed(1)}%)`; });
  }
  yt(m) { const box = h('div', { class: 'yt' }, h('button', { onclick: () => { box.replaceChildren(h('iframe', { src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(m.id)}?autoplay=1&rel=0`, allow: 'autoplay; fullscreen; encrypted-media', allowfullscreen: true, title: m.caption || 'فيديو يوتيوب', referrerpolicy: 'strict-origin-when-cross-origin' })); } }, icon('play'), 'شغّل الفيديو من يوتيوب')); return box; }
  view(list, i) {
    if (!list?.length) return; const mine = store.entries.find(e => e.media === list), stage = h('div', { class: 'stage' }), cap = h('p', { 'aria-live': 'polite' }); let d;
    const show = k => { i = (k + list.length) % list.length; const m = list[i], r = resolveMedia(m); stage.replaceChildren(m.kind === 'video' ? h('video', { src: r.src, poster: r.thumb, controls: true, autoplay: true, playsInline: true }) : m.kind === 'youtube' ? this.yt(m) : h('img', { src: r.src, alt: m.caption || `صورة ${i + 1}` })); cap.textContent = [list.length > 1 && `${i + 1} من ${list.length}`, m.caption].filter(Boolean).join('، '); };
    d = this.dialog('view', 'عارض الصور', stage, h('footer', {}, list.length > 1 && h('button', { class: 'pill sq', 'aria-label': 'اللي قبلها', onclick: () => show(i - 1) }, icon('back')), cap, mine && this.owner() && h('button', { class: 'pill', onclick: () => { d.close(); this.studio(mine.type, mine); } }, icon('plus'), 'ضيف صور'), list.length > 1 && h('button', { class: 'pill sq', 'aria-label': 'اللي بعدها', onclick: () => show(i + 1) }, icon('next'))), this.closeB(() => d));
    d.addEventListener('keydown', e => { if (e.target.matches('video')) return; if (e.key === 'ArrowLeft') show(i + 1); if (e.key === 'ArrowRight') show(i - 1); }); show(i);
  }
  // Photos that came from the phone's share menu: a new entry, or one that is already there.
  shared(files) {
    if (!files.length) return this.toast('ما وصلت ولا صورة. جرب شاركها مرة ثانية.', true); const own = store.entries.filter(e => !e.sample); if (!own.length) return this.studio('ride', null, files);
    let d; const to = e => { d.close(); this.studio(e?.type || 'ride', e, files); }, n = files.length;
    d = this.dialog('drawer', 'لوين هالصور؟', h('header', {}, h('h2', {}, 'لوين هالصور؟'), this.closeB(() => d)), h('div', { class: 'where2' }, h('p', {}, n === 1 ? 'وصل ملف واحد.' : n === 2 ? 'وصل ملفين.' : n < 11 ? `وصلت ${n} ملفات.` : `وصل ${n} ملف.`), h('button', { class: 'go', onclick: () => to(null) }, 'ضيفها جديدة'), h('p', {}, 'أو حطها على وحدة موجودة:')),
      h('ul', { class: 'rows' }, own.map(e => h('li', {}, h('button', { onclick: () => to(e) }, this.thumb(e), h('span', {}, h('b', {}, e.title), h('small', {}, [TYPES[e.type], day(e.date)].filter(Boolean).join('، '))))))));
    d.dataset.keep = 1;
  }
  async studio(type, edit, files, tab) { this.setCruise(false); try { (await import('./studio.js')).openStudio(this, type, edit, files, tab); } catch (e) { console.error(e); this.toast('ما قدرنا نفتح صفحة الإضافة. حدّث الصفحة وجرب.', true); } }
}
