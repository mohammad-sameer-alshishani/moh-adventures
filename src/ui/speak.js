// Talk, and the words are written: the phone's own dictation, in Arabic.
import { h, icon } from './store.js';
import { canListen, listen } from './app.js';
// Puts text where the writing stopped: straight after a started sentence, otherwise as a paragraph of its own.
export function addText(el, t, own) {
  const v = el.value, gap = !v || /\s$/.test(v) ? '' : own ? '\n\n' : ' '; el.value = (v + gap + t).slice(0, el.maxLength > 0 ? el.maxLength : 1e5);
  el.dispatchEvent(new Event('input', { bubbles: true })); el.scrollTop = el.scrollHeight;
}
export function micB(ui, target, own, label = 'احكي وبنكتب') {
  if (!canListen) return null;
  const b = h('button', { type: 'button', class: 'pill mic', onclick: async () => { if (b.disabled) return; b.disabled = true; try { const t = (await listen()).trim(); if (t) addText(target(), t, own); } catch (x) { ui.toast(x.message, true); } finally { b.disabled = false; } } }, icon('mic'), h('span', {}, label)); return b;
}
