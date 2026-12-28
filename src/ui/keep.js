// From this phone to the site, and what the page remembers afterwards.
import { store } from './store.js';
import { publish } from './github.js';
import { dropDraft } from './drafts.js';
export const upsert = e => l => { const i = l.findIndex(x => x.id === e.id); if (i < 0) l.unshift(e); else l[i] = e; return l; };
export async function published(e) { store.server.set(e.id, e); store.unsaved.delete(e.id); if (store.drafts.delete(e.id)) await dropDraft(e.id).catch(x => console.warn(x)); }
export const sendDraft = (c, x, tick) => publish(c, x.files, upsert(x.entry), `Add ${x.entry.type}: ${x.entry.title}`, tick).then(() => published(x.entry));
