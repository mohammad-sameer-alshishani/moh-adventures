// The photos one by one, as big as the screen, with a line about each. These lines hang under the photos in the tunnel.
import { resolveMedia, h, icon } from './store.js';
import { micB } from './speak.js';
export function openFlip(ui, items, start, { creature, touch, remove, first }) {
  let i = start, url, d; const stage = h('div', { class: 'stage' }), cap = h('textarea', { rows: 2, maxlength: 240, placeholder: 'شو قصة هالصورة؟' }), count = h('b', { 'aria-live': 'polite' }), dots = h('i', { class: 'pg', 'aria-hidden': 'true' }), tools = h('div', { class: 'ft' });
  cap.addEventListener('input', () => { items[i].m.caption = cap.value; touch(); });
  const prev = h('button', { type: 'button', class: 'pill sq', 'aria-label': 'اللي قبلها', onclick: () => show(i - 1) }, icon('back')), next = h('button', { type: 'button', class: 'go', onclick: () => i === items.length - 1 ? d.close() : show(i + 1) });
  const drop = () => { if (url) URL.revokeObjectURL(url); url = null; };
  function face(it) {
    const m = it.m; drop(); if (m.kind === 'youtube') return ui.yt(m); const file = it.cut?.blob || it.p?.full, was = resolveMedia(m), src = file ? url = URL.createObjectURL(file) : was.cut || was.src;
    return m.kind === 'video' ? h('video', { src, controls: true, playsInline: true, poster: it.url || was.thumb || '' }) : h('img', { src, alt: m.caption || '', class: it.cut || was.cut ? 'c' : '' });
  }
  async function cut(b) {
    const it = items[i]; b.disabled = true;
    try { const c = await (await import('./cut.js')).openCut(ui, it.p ? it.p.full : resolveMedia(it.m).src); if (c) { if (it.cut) URL.revokeObjectURL(it.cut.url); it.cut = c; touch(); show(i); } } catch (e) { ui.toast(e.message, true); } finally { b.disabled = false; }
  }
  function show(k) {
    i = Math.max(0, Math.min(items.length - 1, k)); const it = items[i], m = it.m; stage.replaceChildren(face(it)); cap.value = m.caption || ''; cap.setAttribute('aria-label', `قصة الصورة ${i + 1}`); count.textContent = `${i + 1} من ${items.length}`; dots.style.transform = `scaleX(${(i + 1) / items.length})`; prev.disabled = !i;
    next.textContent = i === items.length - 1 ? 'تمام' : 'اللي بعدها';
    tools.replaceChildren(...[i > 0 && h('button', { type: 'button', class: 'pill', onclick: () => { first(it); show(0); ui.toast('صارت أول صورة.'); } }, 'خليها الأولى'), creature && m.kind === 'image' && h('button', { type: 'button', class: 'pill', onclick: e => cut(e.currentTarget) }, icon('cut'), it.cut || m.cut ? 'قصّه من جديد' : 'قصّ الكائن من الصورة'), creature && (it.cut || m.cut) && h('button', { type: 'button', class: 'pill', onclick: () => { if (it.cut) URL.revokeObjectURL(it.cut.url); it.cut = null; delete m.cut; touch(); show(i); } }, 'رجّع الصورة'), h('button', { type: 'button', class: 'pill bad', onclick: () => { remove(it); items.length ? show(i) : d.close(); } }, 'شيلها')].filter(Boolean));
  }
  d = ui.dialog('flip', 'قصة لكل صورة', h('header', {}, ui.closeB(() => d), count, h('span', { class: 'trackp' }, dots)), stage, h('div', { class: 'words' }, h('div', { class: 'say' }, cap, micB(ui, () => cap, false, 'احكي')), tools, h('footer', {}, prev, next)));
  d.dataset.keep = 1; d.addEventListener('gone', drop);
  // a swipe turns the page; the page reads from right to left
  let x = null; stage.addEventListener('pointerdown', e => { x = e.target.closest('video,iframe') ? null : e.clientX; }); stage.addEventListener('pointerup', e => { if (x === null) return; const dx = e.clientX - x; x = null; if (Math.abs(dx) > 46) show(i + (dx > 0 ? 1 : -1)); }); stage.addEventListener('pointercancel', () => { x = null; });
  d.addEventListener('keydown', e => { if (e.target.matches('textarea,video')) return; if (e.key === 'ArrowLeft') show(i + 1); if (e.key === 'ArrowRight') show(i - 1); }); show(i); return d;
}
