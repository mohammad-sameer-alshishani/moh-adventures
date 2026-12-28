import { inApp } from './app.js';
import { allDrafts } from './drafts.js';
export const store = { drafts: new Map(), server: new Map(), entries: [], base: './', bike: 'gixxer', colour: 'black', live: new Map(), unsaved: new Set(), halves: new Map() };
export async function loadEntries(base) {
  store.base = base; let d; try { const r = await fetch(base + 'content/entries.json', { cache: 'no-cache' }); if (!r.ok) throw Error('entries ' + r.status); d = await r.json(); if (inApp) localStorage.setItem('moh-last', JSON.stringify(d)); }
  catch (e) { d = inApp && JSON.parse(localStorage.getItem('moh-last')); if (!d) throw e; } // the app still opens with no internet
  store.entries = d.entries || []; store.bike = d.bike || 'gixxer'; store.colour = d.bikeColour || 'black'; store.entries.forEach(e => store.server.set(e.id, e));
  try { for (const x of (await allDrafts()).sort((a, b) => a.at - b.at)) { x.files.forEach(f => store.live.set(f.path, URL.createObjectURL(f.blob))); store.drafts.set(x.id, x); store.unsaved.add(x.id); const i = store.entries.findIndex(e => e.id === x.id); if (i < 0) store.entries.unshift(x.entry); else store.entries[i] = x.entry; } } catch (e) { console.warn('drafts', e); }
  // The same ride always gets the same link. Saved rides use a small page of their own so WhatsApp can show a picture.
}
export const linkTo = e => new URL(import.meta.env.PROD ? `r/${e.id}/` : `#${e.id}`, new URL(store.base, location.href)).href;
// Files added in this visit are shown straight from memory; everything else comes from the site.
export const resolveMedia = m => ({ src: m.src && (store.live.get(m.src) || store.base + m.src), thumb: m.thumb && (store.live.get(m.thumb) || store.base + m.thumb), cut: m.cut && (store.live.get(m.cut) || store.base + m.cut) });
const many = (n, one, two, few, lots) => n === 1 ? one : n === 2 ? two : `${n} ${n < 11 ? few : lots}`;
// "4 صور", "3 صور وفيديو"
export const countOf = (l = []) => { const v = l.filter(m => m.kind !== 'image').length, p = l.length - v; return [p && many(p, 'صورة', 'صورتين', 'صور', 'صورة'), v && many(v, 'فيديو', 'فيديوهين', 'فيديوهات', 'فيديو')].filter(Boolean).join(' و'); };
export const TYPES = { ride: 'رحلة', creature: 'كائن', memory: 'ذكرى' }, STAMPS = { caught: 'مسكته وتركته', seen: 'شفته من بعيد', bite: 'عضّني', friend: 'صار صاحبي' };
export const day = d => { if (!d) return ''; const x = new Date(d + 'T12:00:00'); return isNaN(x) ? '' : x.toLocaleDateString('ar-JO-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }); };
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e;
}
const P = { pin: 'M12 21s7-6.2 7-11.5a7 7 0 10-14 0C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5z', nopin: 'M12 21s7-6.2 7-11.5A7 7 0 007.2 4.4M5.2 7.6A7 7 0 005 9.5C5 14.800 12 21 12 21M4 4l16 16', phone: 'M8 3h8a1.5 1.5 0 011.5 1.5v15A1.5 1.5 0 0116 21H8a1.5 1.5 0 01-1.5-1.5v-15A1.5 1.5 0 018 3zM11 18h2', globe: 'M12 21a9 9 0 100-18 9 9 0 000 18zM3.5 9.5h17M3.5 14.5h17M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18', list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', edit: 'M4 20l1-4.5L15.5 5l3.5 3.5L8.5 19zM13 7.5l3.5 3.5', cut: 'M6.5 9.5a3 3 0 100-6 3 3 0 000 6zM6.5 20.5a3 3 0 100-6 3 3 0 000 6zM20 5L9 15.8M9 8.2L20 19', up: 'M5 14.5l7-7 7 7', down: 'M5 9.5l7 7 7-7', behind: 'M5 20v-7a6 6 0 0112 0v3M13 12.5l4 4 4-4', link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1', tunnel: 'M3 20V12a9 9 0 0118 0v8M8 20v-7a4 4 0 018 0v7M2 20h20', mic: 'M12 4a3 3 0 013 3v5a3 3 0 01-6 0V7a3 3 0 013-3zM6 11.5a6 6 0 0012 0M12 17.5V21', pause: 'M8 5v14M16 5v14', share: 'M12 15V4M8 7.5L12 3.5l4 4M5 12v8h14v-8', back: 'M9 5l7 7-7 7', next: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', play: 'M8 5l11 7-11 7z', sound: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12', mute: 'M4 9v6h4l5 4V5L8 9zM17 9.5l5 5M22 9.5l-5 5', pics: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4' };
export function icon(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', P[n]); s.append(p); return s; }
