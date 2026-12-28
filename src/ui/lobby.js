// The app's first screen: a new trip with one press, an album from its link, and everything kept so far. Nothing 3D is loaded for it, so it opens at once.
import { store, TYPES, resolveMedia, day, countOf, h, icon } from './store.js';
import { hasAlbum, canPaste, paste, fromAlbum } from './app.js';
import { saved } from './github.js';
import { news, sawAll } from './follow.js';
import { sendDraft } from './keep.js';
import { halfFile, dropHalf } from './half.js';
import './lobby.css';
const ROOM = 40, few = (n, one, two, some, lots) => n === 1 ? one : n === 2 ? two : `${n} ${n < 11 ? some : lots}`;
export function openLobby(ui) {
  let ready = false, checked = 0, sending = false; const fresh = new Map();
  const link = h('input', { dir: 'ltr', inputmode: 'url', placeholder: 'photos.app.goo.gl/...', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'لينك الألبوم' }), bad = h('p', { class: 'badl', role: 'alert' }), start = t => { if (!t?.trim()) { bad.textContent = 'انسخ لينك الألبوم من Google Photos، وبعدها اكبس «الصق».'; return; } bad.textContent = ''; link.value = ''; ui.studio('ride', null, null, 'add', { link: t.trim() }); };
  link.addEventListener('paste', () => setTimeout(() => start(link.value))); link.addEventListener('keydown', e => { if (e.key === 'Enter') start(link.value); });
  const go = h('button', { type: 'button', class: 'pill', onclick: async () => { if (link.value.trim()) return start(link.value); if (!canPaste) return link.focus(); try { start(await paste()); } catch (x) { bad.textContent = x.message; } } }, 'الصق'); link.addEventListener('input', () => { bad.textContent = ''; go.textContent = link.value.trim() || !canPaste ? 'جيبه' : 'الصق'; });
  const halfB = h('div', { class: 'news half' }), newsB = h('div', { class: 'news', role: 'status' }), todo = h('div', { class: 'todo' }), cards = h('ul', { class: 'cards', 'aria-busy': 'true' });
  const el = h('main', { class: 'lobby' }, h('header', {}, h('h1', {}, 'رحلاتي'), h('div', { class: 'hb' }, h('button', { class: 'pill', onclick: () => ui.cb.globe() }, icon('globe'), 'الكوكب'), h('button', { class: 'pill sq', 'aria-label': 'رتّب واحذف', onclick: () => ui.studio('ride', null, null, 'mine') }, icon('list')), h('button', { class: 'pill sq', 'aria-label': 'ربط GitHub', onclick: () => ui.studio('ride', null, null, 'link') }, icon('link')))),
    halfB, h('section', { class: 'new' }, h('button', { class: 'go big', onclick: () => ui.studio('ride') }, icon('plus'), 'رحلة جديدة'), h('div', { class: 'two2' }, h('button', { class: 'pill', onclick: () => ui.studio('creature') }, 'كائن جديد'), h('button', { class: 'pill', onclick: () => ui.studio('memory') }, 'ذكرى جديدة')),
      hasAlbum && h('div', { class: 'albl' }, h('b', {}, 'عندك ألبوم على Google Photos؟'), h('small', {}, 'الصق لينكه، وبتصير رحلة جاهزة باسمه وتاريخه وصوره.'), h('div', { class: 'line' }, link, go), bad)), newsB, todo, cards);
  const skeleton = () => cards.replaceChildren(...[1, 2, 3].map(() => h('li', { class: 'sk' })));
  const card = e => { const mine = store.unsaved.has(e.id), open = () => ui.cb.open(e, true, e.type !== 'creature' && e.media?.length ? 'tunnel' : undefined); return h('li', {}, h('button', { class: 'cd', onclick: open }, ui.thumb(e), h('span', { class: 'tx' }, h('b', {}, e.title), h('small', {}, [TYPES[e.type], e.media?.length && countOf(e.media), day(e.date)].filter(Boolean).join('، '))), (mine || e.sample) && h('span', { class: 'tag' + (mine ? ' mine' : '') }, mine ? 'على جهازك بس' : 'مثال')), h('div', { class: 'cb' }, h('button', { class: 'pill', onclick: () => ui.studio(e.type, e) }, icon('edit'), 'عدّل'), h('button', { class: 'pill', onclick: () => ui.share(e) }, icon('share'), 'ابعت'))); };
  function paintTodo() {
    const n = store.drafts.size, c = saved(); if (sending) return; if (!n && c) return todo.replaceChildren(); if (!c) return todo.replaceChildren(h('div', { class: 'box' }, h('b', {}, n ? `${few(n, 'وحدة', 'ثنتين', 'رحلات', 'رحلة')} على جهازك بس` : 'رحلاتك لسا بتنحفظ على جهازك بس'), h('small', {}, 'اربط GitHub مرة وحدة، وبعدها النشر بكبسة.'), h('button', { class: 'pill', onclick: () => ui.studio('ride', null, null, 'link') }, icon('link'), 'اربط GitHub')));
    const b = h('button', { class: 'go save', onclick: async () => {
      if (sending) return; sending = true; b.classList.add('load'); const l = [...store.drafts.values()]; let k = 0;
      try { for (const x of l) { await sendDraft(c, x, (t, p) => { b.textContent = l.length > 1 ? `${k + 1} من ${l.length}، ${t}` : t; b.style.setProperty('--p', (k + (p ?? 1)) / l.length); }); k++; } ui.toast('انتشروا. بيظهروا للكل خلال دقيقة أو ثنتين.'); } catch (x) { console.error(x); ui.toast(x.message, true); } finally { sending = false; ui.cb.onEntries(); }
    } }, 'انشر للكل'); todo.replaceChildren(h('div', { class: 'box' }, h('b', {}, `${few(n, 'وحدة', 'ثنتين', 'رحلات', 'رحلة')} على جهازك بس`), b));
  }
  // What was not finished, first of all: one press and it goes on from where it stopped.
  const cover = x => { const it = x.items.find(y => y.k || y.m.thumb), img = h('img', { alt: '' }); if (!it) return icon('edit'); if (it.k) halfFile(x.id, it.k).then(f => { img.src = URL.createObjectURL(f.small); img.onload = () => URL.revokeObjectURL(img.src); }).catch(e => console.warn('half', e)); else img.src = resolveMedia(it.m).thumb; return img; };
  function paintHalves() {
    halfB.replaceChildren(...[...store.halves.values()].filter(x => !x.empty).sort((a, b) => b.at - a.at).map(x => { const n = x.items.length, words = x.fields[3].trim();
      return h('div', { class: 'box un' }, h('div', { class: 'hw' }, cover(x), h('div', {}, h('b', {}, x.name), h('small', {}, [x.edit ? 'تعديل لسا ما خلص' : 'لسا ما خلصت', n && countOf(x.items.map(y => y.m)), !n && words && 'فيها قصة'].filter(Boolean).join('، ')))),
        h('div', { class: 'hb' }, h('button', { class: 'go', onclick: () => ui.resume(x) }, 'كمّل'), h('button', { class: 'pill', onclick: () => { if (!confirm(x.edit ? `بدك تحذف تعديلك على «${x.name}»؟ النسخة المحفوظة بتضل.` : `بدك تحذف «${x.name}»؟ ما في رجعة.`)) return; dropHalf(x.id); paintHalves(); } }, 'احذف'))); }));
  }
  function paintNews() {
    newsB.replaceChildren(...[...fresh.values()].map(x => h('div', { class: 'box nw' }, h('b', {}, `${countOf(x.fresh)} ${x.fresh.length === 1 ? 'جديدة' : x.fresh.length === 2 ? 'جداد' : 'جديدة'} بألبوم «${x.album.title || x.e.title}»`), h('div', { class: 'strip' }, x.fresh.slice(0, 6).map(p => h('img', { src: ui.albumThumb(p), alt: '', loading: 'lazy' }))),
      h('div', { class: 'hb' }, h('button', { class: 'go', onclick: () => bring(x) }, (x.e.media?.length || 0) + x.fresh.length > ROOM ? 'اعملها رحلة جديدة' : 'ضيفها'), h('button', { class: 'pill', onclick: () => { sawAll(x.e.id, x.fresh.map(p => p.key)); fresh.delete(x.e.id); paintNews(); } }, 'تجاهلها')))));
  }
  // One press: the new photos join the trip and it is published. When it is full, they start another one.
  function bring(x) {
    const e = store.entries.find(y => y.id === x.e.id); if (!e) return; const fits = (e.media?.length || 0) + x.fresh.length <= ROOM, files = x.fresh.map((p, i) => fromAlbum(p, i)), album = { link: x.album.link, title: x.album.title, keys: x.fresh.map(p => p.key) }; if (fits) return ui.studio(e.type, e, files, 'add', { auto: true, album });
    ui.studio(e.type, null, files.slice(0, ROOM), 'add', { album: { ...album, keys: [...x.album.items.map(p => p.key)].filter(k => !x.fresh.slice(ROOM).some(p => p.key === k)) }, title: `${e.title} 2`, moved: e.id });
  }
  async function look(force) { if (!ready || !force && Date.now() - checked < 6e5) return; checked = Date.now(); const l = await news(); fresh.clear(); l.forEach(x => fresh.set(x.e.id, x)); paintNews(); }
  const me = {
    el, get on() { return !el.hidden; },
    paint() { if (!ready) return; for (const id of [...fresh.keys()]) if (!store.entries.some(e => e.id === id)) fresh.delete(id); cards.removeAttribute('aria-busy'); const l = store.entries; cards.replaceChildren(...l.map(card)); if (!l.length) cards.replaceChildren(h('li', { class: 'none' }, h('p', {}, 'لسا ما في رحلات'), h('small', {}, 'أول وحدة بتاخد دقيقة.'))); paintTodo(); paintNews(); paintHalves(); },
    loaded() { ready = true; me.paint(); look(true).catch(console.warn); }, done(id) { fresh.delete(id); me.paint(); },
    failed() { cards.replaceChildren(h('li', { class: 'none' }, h('p', {}, 'ما قدرنا نجيب رحلاتك'), h('small', {}, 'تأكد من النت وجرب مرة ثانية.'), h('button', { class: 'go', onclick: () => location.reload() }, 'جرب مرة ثانية'))); },
    show() { el.hidden = false; me.paint(); look().catch(console.warn); }, hide() { el.hidden = true; }
  };
  addEventListener('visibilitychange', () => { if (!document.hidden && me.on) look().catch(console.warn); }); skeleton(); return me;
}
