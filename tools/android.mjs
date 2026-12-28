// Builds the Android app with the SDK's own tools, no Gradle. Run: npm run android  (add -- --debug for a test build)
// Needs the Android SDK (platform 35, build-tools 35.0.0) and a JDK 17 or newer; Android Studio brings both.
import { spawnSync } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import crypto from 'crypto'; import sharp from 'sharp';
const debug = process.argv.includes('--debug'), win = process.platform === 'win32', exe = win ? '.exe' : '', { version } = JSON.parse(fs.readFileSync('package.json', 'utf8')), [a, b, c] = version.split('.').map(Number);
const have = l => l.filter(Boolean).find(p => fs.existsSync(p)), sdk = have([process.env.ANDROID_HOME, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Android/Sdk'), path.join(os.homedir(), 'Library/Android/sdk'), path.join(os.homedir(), 'Android/Sdk')]), jdk = have([process.env.MOH_JDK, win && 'C:/Program Files/Android/Android Studio/jbr', process.env.JAVA_HOME]);
if (!sdk || !jdk) throw Error('Android SDK or JDK not found');
const T = path.join(sdk, 'build-tools/35.0.0'), jar = path.join(sdk, 'platforms/android-35/android.jar'), java = n => path.join(jdk, 'bin', n + exe), out = path.join(os.tmpdir(), 'moh-android' + (debug ? '-debug' : '')), at = (...p) => path.join(out, ...p);
const run = (cmd, args, env) => { const r = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1e8 }); if (r.status !== 0) throw Error(`${path.basename(cmd)} failed\n${r.stdout}\n${r.stderr}`); return r.stdout; };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : path.join(d, e.name));
fs.rmSync(out, { recursive: true, force: true }); for (const d of ['res/mipmap-xxxhdpi', 'classes', 'assets/site', 'dex']) fs.mkdirSync(at(d), { recursive: true });

// the site, without what changes on the internet
if (!fs.existsSync('dist/index.html')) throw Error('run npm run build first');
fs.cpSync('dist', at('assets/site'), { recursive: true, filter: s => !['media', 'content', 'r', 'sw.js'].includes(path.relative('dist', s).split(path.sep)[0]) });
// the icon: Android shows only the middle two thirds
await sharp({ create: { width: 432, height: 432, channels: 3, background: '#060a12' } }).composite([{ input: await sharp('public/icons/mask-512.png').resize(330).toBuffer() }]).png().toFile(at('res/mipmap-xxxhdpi/ic_front.png'));

// the signing key: made once and kept out of git. Updates only install over the app when signed with the same key.
const keep = path.resolve('android/private'), ks = path.join(keep, 'moh.p12'), pw = path.join(keep, 'password.txt');
if (!fs.existsSync(ks)) { fs.mkdirSync(keep, { recursive: true }); fs.writeFileSync(pw, crypto.randomBytes(24).toString('hex')); run(java('keytool'), ['-genkeypair', '-keystore', ks, '-storetype', 'PKCS12', '-storepass:env', 'MOH_PW', '-alias', 'moh', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '18000', '-dname', 'CN=Moh Adventures'], { MOH_PW: fs.readFileSync(pw, 'utf8') }); }

{ const m = fs.readFileSync('android/AndroidManifest.xml', 'utf8'); fs.writeFileSync(at('AndroidManifest.xml'), debug ? m.replace('</application>', '<activity android:name=".Sharer" android:exported="true" android:theme="@style/App" /></application>') : m); }
run(path.join(T, 'aapt2' + exe), ['compile', '--dir', 'android/res', '-o', at('res1.zip')]); run(path.join(T, 'aapt2' + exe), ['compile', '--dir', at('res'), '-o', at('res2.zip')]);
run(path.join(T, 'aapt2' + exe), ['link', '-I', jar, '--manifest', at('AndroidManifest.xml'), '--min-sdk-version', '26', '--target-sdk-version', '35', '--version-code', String(a * 10000 + b * 100 + c), '--version-name', version, ...(debug ? ['--debug-mode'] : []), '-o', at('base.apk'), at('res1.zip'), at('res2.zip')]);
run(java('javac'), ['-encoding', 'UTF-8', '-source', '11', '-target', '11', '-Xlint:-options', '-classpath', jar, '-d', at('classes'), ...walk('android/src'), ...(debug ? walk('android/test') : [])]);
run(java('java'), ['-cp', path.join(T, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', jar, '--output', at('dex'), ...walk(at('classes'))]);
// jar and not aapt2 adds the site: on Windows aapt2 writes the names with \ and Android then finds none of the files
run(java('jar'), ['uf', at('base.apk'), '-C', at('dex'), 'classes.dex', ...walk(at('assets')).flatMap(f => ['-C', out, path.relative(out, f).split(path.sep).join('/')])]);
if (!run(java('jar'), ['tf', at('base.apk')]).split(/\r?\n/).includes('assets/site/index.html')) throw Error('the site is not inside the app');
run(path.join(T, 'zipalign' + exe), ['-f', '-p', '4', at('base.apk'), at('aligned.apk')]);
fs.mkdirSync('android/out', { recursive: true }); const apk = `android/out/Moh-Adventures${debug ? '-test' : ''}.apk`;
run(java('java'), ['-jar', path.join(T, 'lib/apksigner.jar'), 'sign', '--ks', ks, '--ks-type', 'PKCS12', '--ks-pass', 'env:MOH_PW', '--v4-signing-enabled', 'false', '--out', apk, at('aligned.apk')], { MOH_PW: fs.readFileSync(pw, 'utf8') });
console.log(run(java('java'), ['-jar', path.join(T, 'lib/apksigner.jar'), 'verify', '--print-certs', apk]).split('\n')[1]); fs.rmSync(out, { recursive: true, force: true }); console.log(apk, (fs.statSync(apk).size / 1048576).toFixed(1) + ' MB', version);
