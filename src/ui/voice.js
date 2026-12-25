import { scrubLocation } from './media.js';
export const MAX_MIN = 10, MAX_AUDIO = 20 * 1048576;
const TYPES = [['audio/mp4;codecs=mp4a.40.2', 'm4a'], ['audio/webm;codecs=opus', 'webm'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/mp4', 'm4a']];
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
export async function record(onTick) { // resolves once the microphone is running; stop() gives the recording
  let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { throw Error(e.name === 'NotFoundError' ? 'ما لقينا ميكروفون على هالجهاز.' : 'المتصفح مانع الميكروفون. اسمحله من القفل اللي جنب العنوان، وجرب مرة ثانية.'); }
  const t = TYPES.find(t => MediaRecorder.isTypeSupported(t[0])), r = new MediaRecorder(st, { ...(t && { mimeType: t[0] }), audioBitsPerSecond: 64000 }), parts = [], t0 = performance.now(), ctx = new AudioContext(), an = ctx.createAnalyser(), buf = new Uint8Array(an.fftSize = 512); ctx.createMediaStreamSource(st).connect(an); let done, id;
  const secs = () => (performance.now() - t0) / 1000, off = () => { clearInterval(id); st.getTracks().forEach(t => t.stop()); ctx.close().catch(() => {}); };
  const result = new Promise((ok, no) => { r.ondataavailable = e => { if (e.data.size) parts.push(e.data); }; r.onerror = () => { off(); no(Error('التسجيل وقف فجأة. جرب مرة ثانية.')); }; r.onstop = () => { off(); const type = (r.mimeType || 'audio/webm').split(';')[0]; ok({ blob: new Blob(parts, { type }), ext: t?.[1] || (/mp4/.test(type) ? 'm4a' : 'webm'), t: Math.round(done) }); }; });
  const stop = () => { if (r.state !== 'inactive') { done = secs(); r.stop(); } return result; }; r.start(1000);
  id = setInterval(() => { an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); onTick(secs(), Math.min(1, m / 70)); if (secs() > MAX_MIN * 60) stop(); }, 80); return { stop, result };
}
export async function audioFile(f) {
  if (f.size > MAX_AUDIO) throw Error(`الملف ${Math.round(f.size / 1048576)} ميجا، والحد 20.`); const ext = { opus: 'ogg', oga: 'ogg', mp4: 'm4a' }[f.name.split('.').pop().toLowerCase()] || f.name.split('.').pop().toLowerCase(); if (!['mp3', 'm4a', 'ogg', 'wav', 'aac', 'webm'].includes(ext)) throw Error('هالنوع مش مدعوم. جرب MP3 أو M4A.');
  const by = new Uint8Array(await f.arrayBuffer()); scrubLocation(by); const blob = new Blob([by], { type: { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac' }[ext] || 'audio/' + ext }), url = URL.createObjectURL(blob), a = new Audio();
  try { const t = await new Promise((ok, no) => { const k = setTimeout(no, 10000); a.onloadedmetadata = () => { clearTimeout(k); ok(a.duration); }; a.onerror = () => { clearTimeout(k); no(); }; a.src = url; }); return { blob, ext, t: isFinite(t) ? Math.round(t) : 0 }; } catch { throw Error('المتصفح ما قدر يشغل هالصوت. جرب MP3 أو M4A.'); } finally { a.removeAttribute('src'); URL.revokeObjectURL(url); }
}
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
