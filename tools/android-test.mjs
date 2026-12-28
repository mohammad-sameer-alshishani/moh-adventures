// Uses the test app on a connected emulator the way a person would, and saves screenshots to shots/.
import { execFileSync } from 'child_process'; import fs from 'fs';
const APK = 'android/out/Moh-Adventures-test.apk', PKG = 'moh.adventures', PHOTOS = 'com.google.android.apps.photos'; fs.mkdirSync('shots', { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1e8 }), sh = c => { try { return adb('shell', c).trim(); } catch (e) { return 'ERR ' + (e.stderr || e.message).trim(); } }, W = ms => new Promise(r => setTimeout(r, ms)); let bad = 0, k = 0; const PART = process.argv[2];
const shot = n => fs.writeFileSync(`shots/${String(++k).padStart(2, '0')}-${n}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8 })), ok = (n, v, note = '') => { console.log(v ? 'PASS' : 'FAIL', n, note); if (!v) bad++; };
const top = () => (sh('dumpsys activity activities').match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:].*/) || [''])[0], until = async (f, s = 60) => { for (const end = Date.now() + s * 1500; Date.now() < end;) { try { const v = await f(); if (v) return v; } catch { } await W(1000); } return null; };
// One press at a time, and only while another app is in front: a press too many would leave this app as well.
const leave = async () => { for (let i = 0; i < 4 && !top().includes(PKG); i++) { sh('input keyevent 4'); await until(() => top().includes(PKG), 8); } };
let ws, n = 0; const wait = new Map();
async function page() { ws?.close(); const pid = await until(() => sh(`pidof ${PKG}`).split(' ')[0]); adb('forward', 'tcp:9444', `localabstract:webview_devtools_remote_${pid}`); const t = await until(async () => (await (await fetch('http://127.0.0.1:9444/json')).json()).find(x => x.type === 'page' && x.url.includes('moh-adventures'))); ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; }); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)?.(d); } else if (d.method === 'Runtime.exceptionThrown') console.log('EXC', JSON.stringify(d.params.exceptionDetails).slice(0, 400)); else if (d.method === 'Runtime.consoleAPICalled' && /error|warn/.test(d.params.type)) console.log('CON', JSON.stringify(d.params.args.map(a => a.value ?? a.description)).slice(0, 300)); }; ws.send(JSON.stringify({ id: ++n, method: 'Runtime.enable' })); }
const ev = x => new Promise(r => { const late = setTimeout(() => { console.log('SLOW', x.slice(0, 60)); r(null); }, 30000); const id = ++n; wait.set(id, d => { clearTimeout(late); r(d.result?.result?.value ?? d.result); }); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true, userGesture: true } })); });
// The emulator has no graphics card, and its drawing can hang for good and take the whole app with it. So everything here runs for real except the
// drawing commands themselves, which are let through only for the pictures at the end. How the site looks is checked in a browser, not here.
const LAZY = "if(!window.__calm){window.__calm=1;window.__draw=false;Object.defineProperty(window,'devicePixelRatio',{get:()=>.3,configurable:true});for(const C of [window.WebGL2RenderingContext,window.WebGLRenderingContext])if(C)for(const k of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','drawRangeElements','clear']){const f=C.prototype[k];if(f)C.prototype[k]=function(...a){if(window.__draw)return f.apply(this,a)}}}";
const cdp = (method, params) => Promise.race([W(60000), new Promise(r => { const id = ++n; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); })]);
const coarse = async () => { await cdp('Page.enable'); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: LAZY }); await cdp('Page.reload'); await W(3000); }, lazy = () => cdp('Runtime.evaluate', { expression: LAZY });
const items = "return document.querySelectorAll('.studio .items li:not(.wait)').length", ui = async re => { sh('uiautomator dump /sdcard/u.xml'); const m = [...sh('cat /sdcard/u.xml').matchAll(/<node [^>]*>/g)].map(x => x[0]).filter(x => re.test(x)).map(x => x.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number)); return m.map(b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]); }, tap = p => sh(`input tap ${p[0] | 0} ${p[1] | 0}`);

const FILL = `const t=document.querySelectorAll('.items textarea'); t[0].value='وقفت هون أشرب قهوة'; t[0].dispatchEvent(new Event('input',{bubbles:true})); const nx=()=>[...document.querySelectorAll('.studio footer .go')].find(b=>!b.hidden).click(), w=ms=>new Promise(r=>setTimeout(r,ms)); nx(); await w(200); const f=document.querySelectorAll('.step')[1]; f.querySelector('input').value='رحلة وادي رم'; f.querySelector('textarea').value='طلعنا الفجر قبل ما تحمى الشمس.'; nx(); await w(200); const c=document.querySelector('[inputmode=text]'); c.value='29.57, 35.42'; c.dispatchEvent(new Event('input',{bubbles:true})); await w(100); nx(); return 1`, SHOTON = "return document.querySelector('.shot').classList.contains('on')";
const ride = async n => { const t0 = Date.now(); ok(n + ', and the ride opens', await until(() => ev("return !document.querySelector('.hud').hidden"), 80), `${Math.round((Date.now() - t0) / 1000)}s`); ok('rides by itself to the first photo of the tunnel', await until(() => ev("return document.querySelector('.shot').innerText.includes('قهوة')"), 60), `${Math.round((Date.now() - t0) / 1000)}s ` + JSON.stringify(await ev("return document.querySelector('.shot').innerText"))); };
// Last of all, because it may hang the emulator: one real picture.
const picture = async n => { await ev('window.__draw=true; return 1'); await W(6000); try { shot(n); } catch { } console.log('NOTE picture', n, (await ev("window.__draw=false; return 'drawn'")) || 'the emulator hung while drawing'); };
// three photos on the phone; the first one knows where it was taken
const pics = ['coast-1', 'canyon-2', 'coast-3']; const sharp = (await import('sharp')).default;
for (const p of pics) { await sharp(`public/media/samples/${p}.webp`).jpeg().toFile(`shots/${p}.jpg`); adb('push', `shots/${p}.jpg`, `/sdcard/Pictures/${p}.jpg`); fs.rmSync(`shots/${p}.jpg`); }
sh('content call --method scan_volume --uri content://media --arg external_primary'); await W(2000); const ids = [...sh('content query --uri content://media/external/images/media --projection _id').matchAll(/_id=(\d+)/g)].map(m => m[1]); ok('photos on the phone', ids.length >= 3, ids.join());
sh('wm size 720x1560; wm density 280'); adb('install', '-r', APK); sh('settings put secure immersive_mode_confirmations confirmed'); sh('settings put global hide_error_dialogs 1');
// What a sharing app does by itself: let this app read the pictures it hands over.
const lend = u => sh(`am start -W -a android.intent.action.MAIN -d ${u} -t image/jpeg --grant-read-uri-permission -n ${PKG}/.MainActivity`);

sh(`am start -W -n ${PKG}/.MainActivity`); await page();
if (PART === 'old') { ok('an old engine is told to update', await until(() => ev("return document.getElementById('loadt').textContent.includes('WebView')"), 30)); shot('old'); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); process.exit(bad ? 1 : 0); }
await coarse(); ok('site starts from inside the app', await until(() => ev("return document.body.classList.contains('in')"), 120)); await W(2500); shot('home');
console.log('info', JSON.stringify(await ev("return {calm:window.__calm,ua:navigator.userAgent,in:[innerWidth,innerHeight],sw:!!(await navigator.serviceWorker?.getRegistration?.()),btn:[...document.querySelectorAll('.home button')].map(b=>b.textContent)}")));
ok('add button is there', await ev("return !!document.querySelector('.home .go')?.textContent.includes('ضيف')"));

if (PART === 'pick') {
// Google Photos
const res = sh(`cmd package query-activities --brief -a android.intent.action.GET_CONTENT -c android.intent.category.OPENABLE -t image/jpeg`); console.log('GET_CONTENT handlers\n' + res); console.log('photos version', sh(`dumpsys package ${PHOTOS} | grep versionName`));
await ev("document.querySelector('.home .go').click()"); await until(() => ev("return !!document.querySelector('.from .drop')")); shot('studio');
await ev("document.querySelector('.from .drop').click()"); await W(9000); const g = top(); shot('google'); console.log('top after Google Photos button:', g, '| page says:', await ev("return document.querySelector('.errs').textContent")); ok('Google Photos opens', g.includes(PHOTOS));
if (g.includes(PHOTOS)) {
  for (let i = 0; i < 5; i++) { const b = await ui(/text="(Allow|Allow all|Skip|Not now|Continue|Don.t allow|Use without an account|While using the app|Got it|Close|Dismiss|Cancel|Turn off backup|Keep off|Don.t back up|Confirm)"/i); if (!b.length) break; tap(b[0]); await W(3500); shot('google-ask'); }
  let l = await ui(/content-desc="Photo taken/i); console.log('photos seen', l.length);
  if (!l.length) { const d = await ui(/text="(Pictures|Camera|On this device)"/i); if (d.length) { tap(d[0]); await W(3500); l = await ui(/content-desc="Photo taken/i); shot('google-album'); } }
  if (l.length > 1) { sh(`input swipe ${l[0][0] | 0} ${l[0][1] | 0} ${l[0][0] | 0} ${l[0][1] | 0} 900`); await W(1000); tap(l[1]); await W(1200); shot('google-picked'); } else if (l.length) { tap(l[0]); await W(1500); }
  const d = await ui(/text="(Done|Add|Select)( \(\d+\))?"|content-desc="Done"/i); if (d.length) tap(d[0]); await W(6000); if (top().includes(PHOTOS)) { shot('google-left'); fs.writeFileSync('shots/google.xml', sh('cat /sdcard/u.xml')); await leave(); }
  const t0 = Date.now(); await until(async () => (await ev(items)) > 1, 90); const c = await ev(items); ok('photos came from Google Photos', c > 1, `${c} after ${Math.round((Date.now() - t0) / 1000)}s ${await ev("return document.querySelector('.errs').textContent")}`); shot('google-back');
}
// end to end: the story, the key, publishing, and into the tunnel. GitHub is played by the page here, so nothing real is touched.
await ev(`const real=window.fetch, J=(o,s=200)=>new Response(JSON.stringify(o),{status:s}), db=window.__gh={blobs:0,auth:true}; let n=0; const old=await (await real('content/entries.json')).json(); window.fetch=async(u,o={})=>{ u=String(u); if(!u.startsWith('https://api.github.com/')) return real(u,o); if(o.headers.Authorization!=='Bearer TEST-ONLY-VALUE') db.auth=false; const p=u.replace(/^.*?\\/repos\\/[^/]+\\/[^/]+/,''), b=o.body&&JSON.parse(o.body);
 if(!p) return J({permissions:{push:true},default_branch:'main',size:2048}); if(p==='/git/blobs'){db.blobs++; return J({sha:'b'+(++n)})} if(p.startsWith('/git/ref/')) return J({object:{sha:'c0'}}); if(p.startsWith('/git/commits/')) return J({tree:{sha:'t0'}}); if(p.startsWith('/contents/')) return J({content:btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(old)))),sha:'x'}); if(p.startsWith('/git/trees/')) return J({tree:[]}); if(p==='/git/trees'){db.tree=b.tree; return J({sha:'t1'})} if(p==='/git/commits'){db.msg=b.message; return J({sha:'n'})} if(p.startsWith('/git/refs/')){db.done=true; return J({})} return J({},500); }; return 1`);
await ev("const w=ms=>new Promise(r=>setTimeout(r,ms)); document.querySelector('.tabs [data-k=link]').click(); await w(500); document.querySelector('.linkv input[type=password]').value='TEST-ONLY-VALUE'; document.querySelector('.linkv button[type=submit]').click(); await w(2500)"); ok('the add page comes back with the photos after linking', (await ev(items)) > 1);
await ev(FILL); ok('published', await until(() => ev('return !!window.__gh.done'), 60), JSON.stringify(await ev("const g=window.__gh, e=g.tree&&JSON.parse(g.tree.find(t=>t.path.endsWith('entries.json')).content).entries[0]; return {blobs:g.blobs,auth:g.auth,msg:g.msg,title:e?.title,cap:e?.media[0].caption,media:e?.media.length}")));
await ride('published');
await picture('tunnel');
}
if (PART === 'back') {
await ev("document.querySelector('.home .go').click()"); await until(() => ev("return !!document.querySelector('.from .drop')"));
// the phone's own gallery
await ev("document.querySelector('.from .pill').click()"); await W(5000); shot('gallery'); console.log('top gallery', top()); ok('gallery opens', !top().includes(PKG)); await leave();
await W(1500); ok('closing the gallery does not leave the button stuck', await ev("return !document.querySelector('.from .pill').disabled")); await ev("window.__keep=1");

// back button: a question first when something was added, then closes
if (await until(() => ev("return !!document.querySelector('.items')"), 5)) { await ev("document.querySelectorAll('.steps button')[1].click()"); sh('input keyevent 4'); await W(1500); ok('back goes one step back first', await ev("return document.querySelector('.steps button').getAttribute('aria-current')==='step'")); await ev("const t=document.querySelectorAll('.step input')[1]||document.querySelector('.step input'); document.querySelector('.studio form').dispatchEvent(new Event('input')); return 1"); }
const had = 1; sh('input keyevent 4'); await W(1500); shot('back'); if (had) { const y = await ui(/text="آه"/); ok('asks before losing photos', y.length > 0); if (y.length) tap(y[0]); await W(1200); } ok('back closes the add page', await ev("return !document.querySelector('dialog[open]')")); ok('still in the app', top().includes(PKG));

}
const many = ids.slice(-3).map(i => `content://media/external/images/media/${i}`);
if (PART === 'share') {
await ev('window.__keep=1');
// share menu, while the app is open
for (const u of many) lend(u);
console.log(sh(`am start -W -a android.intent.action.SEND_MULTIPLE -t image/jpeg --eua android.intent.extra.STREAM ${many.join(',')} --grant-read-uri-permission -n ${PKG}/.MainActivity`));
const got = await until(async () => (await ev(items)) === 3, 40); ok('shared photos arrive while open', got, String(await ev(items))); shot('shared'); ok('same page, not a restart', (await ev('return window.__keep')) === 1);
await ev(FILL);
await ride('saved');
sh('input keyevent 4'); ok('back leaves the ride', await until(() => ev("return document.body.classList.contains('in')"), 20));

}
if (PART === 'life') {
// the key: saved locked, still there after a restart, never readable on the disk. GitHub itself is not contacted.
const linkTab = "const w=ms=>new Promise(r=>setTimeout(r,ms)); if(!document.querySelector('.studio')) document.querySelector('.home .go').click(); await w(1500); document.querySelector('.tabs [data-k=link]').click(); await w(1200);";
await ev(linkTab + "const f=window.fetch; window.fetch=(u,o)=>String(u).startsWith('https://api.github.com')?Promise.resolve(new Response(JSON.stringify({permissions:{push:true},default_branch:'main',size:2048}))):f(u,o); const i=document.querySelector('.linkv input[type=password]'); i.value='TEST-ONLY-VALUE'; document.querySelector('.linkv button[type=submit]').click(); await w(2500)"); shot('linked');
const disk = sh(`run-as ${PKG} cat shared_prefs/moh-vault.xml`); ok('key is kept, and encrypted', disk.includes('name="v"') && !disk.includes('TEST-ONLY'), disk.slice(0, 60)); ok('key is nowhere in the page storage', !sh(`run-as ${PKG} grep -rl TEST-ONLY-VALUE . 2>/dev/null`).includes('Local'));
sh(`am force-stop ${PKG}`); await W(1000);
// share with the app closed
sh(`am start -W -a android.intent.action.SEND -d ${many[0]} -t image/jpeg --eu android.intent.extra.STREAM ${many[0]} --grant-read-uri-permission -n ${PKG}/.MainActivity`); await page(); await lazy(); ok('shared photo opens the closed app', await until(async () => { const b = await ev("return [...document.querySelectorAll('dialog[open] .go')].find(b=>b.textContent.includes('جديدة'))?.click(), document.querySelectorAll('.studio .items li:not(.wait)').length"); return b === 1; }, 90)); shot('shared-cold');
await ev("[...document.querySelectorAll('dialog')].forEach(d=>{d.close()}); return 1"); await until(() => ev("return document.body.classList.contains('in')"), 90); ok('key is still there after a restart', String(await ev(linkTab + "return document.querySelector('.linkv h3')?.textContent")).includes('moh-adventures'));
} if (PART === 'share') { sh(`am force-stop ${PKG}`); await W(1000); sh(`am start -W -n ${PKG}/.MainActivity`); await page(); await lazy(); await until(() => ev("return document.body.classList.contains('in')"), 120); ok('the ride saved before is still there after a restart', await ev("return new Promise(r=>{const q=indexedDB.open('moh-adventures',1);q.onsuccess=()=>{const g=q.result.transaction('drafts').objectStore('drafts').getAll();g.onsuccess=()=>r(g.result.length===1&&g.result[0].files.length===6)}})"));
}
if (PART === 'life') {
// a file path must never be read
sh(`am force-stop ${PKG}`); sh(`am start -W -a android.intent.action.SEND -t image/jpeg --eu android.intent.extra.STREAM file:///data/data/${PKG}/shared_prefs/moh-vault.xml -n ${PKG}/.MainActivity`); await page(); await lazy(); await until(() => ev("return document.body.classList.contains('in')"), 120); await W(6000); ok("the app's own files cannot be shared into it", (await ev("return document.querySelectorAll('.studio').length")) === 0);
// no internet
sh(`am force-stop ${PKG}`); sh('svc wifi disable; svc data disable'); await W(4000); sh(`am start -W -n ${PKG}/.MainActivity`); await page(); await lazy(); ok('opens with no internet', await until(() => ev("return document.body.classList.contains('in')"), 90)); shot('offline'); sh('svc wifi enable; svc data enable');
}
const crash = sh('logcat -d -b crash').split('\n').filter(l => l.includes(PKG)); ok('no crashes', !crash.length, crash.slice(0, 5).join('\n')); fs.writeFileSync('shots/logcat.txt', sh("logcat -d -s moh:* AndroidRuntime:E chromium:*")); console.log(bad ? `${bad} FAILED` : 'ALL PASSED'); ws.close(); process.exit(bad ? 1 : 0);
