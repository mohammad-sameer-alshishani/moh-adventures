package moh.adventures;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.speech.RecognizerIntent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Shows the Moh Adventures site and gives it what a website cannot have: Google Photos, the share menu,
 * and a locked place for the GitHub key. The site's files travel inside the app, so it opens fast and also offline.
 */
public class MainActivity extends Activity {
  static final String HOST = "mohammad-sameer-alshishani.github.io", BASE = "/moh-adventures/", HOME = "https://" + HOST + BASE;
  static final String PHOTOS = "com.google.android.apps.photos";
  static final String AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
  static final int LIMIT = 45 * 1048576; // the biggest video that fits on GitHub
  static final int PICK = 1, FILE = 2, MIC = 3, LISTEN = 4;

  FrameLayout root;
  WebView web;
  WebMessagePort port;
  int asked = 0;                 // the page's request that waits for a pick
  int hearing = 0;               // the page's request that waits for dictation
  boolean working = false;
  ValueCallback<Uri[]> chooser;
  PermissionRequest mic;
  JsResult question;             // a yes or no the page waits for
  List<Uri> shared = new ArrayList<>();
  String words;                  // text from the share menu, such as the link of an album
  // Only files the user picked or shared can be read, each through a random key.
  Map<String, Uri> given = new ConcurrentHashMap<>();
  boolean local = false;          // test builds use only what is inside them
  volatile boolean packed = true; // the site on the internet is the same one that is inside the app

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) { WebView.setWebContentsDebuggingEnabled(true); local = !getIntent().getBooleanExtra("live", false); }
    root = new FrameLayout(this);
    root.setBackgroundColor(Color.parseColor("#02040a"));
    root.setOnApplyWindowInsetsListener((v, i) -> {
      if (Build.VERSION.SDK_INT >= 30) {
        Insets s = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
        v.setPadding(s.left, s.top, s.right, s.bottom);
        return WindowInsets.CONSUMED;
      }
      return v.onApplyWindowInsets(i);
    });
    setContentView(root);
    Object old = getLastNonConfigurationInstance();
    if (old instanceof MainActivity) { adopt((MainActivity) old); return; }
    if (b == null) take(getIntent());
    open();
  }

  // ---- a new window, the same page ----
  // Android sometimes builds the window again while the app is open: a new theme, or the first moments after it is installed.
  // The page moves into the new window as it is, with everything that is being added in it.
  MainActivity heir;             // the window that took over from this one
  boolean moving = false;
  MainActivity now() { return heir == null ? this : heir.now(); }

  @Override public Object onRetainNonConfigurationInstance() { moving = true; return this; }

  void adopt(MainActivity o) {
    o.heir = this;
    web = o.web; port = o.port; asked = o.asked; hearing = o.hearing; working = o.working; chooser = o.chooser; mic = o.mic;
    shared = o.shared; words = o.words; given = o.given; packed = o.packed;
    new WebView(this).destroy(); // brings the engine's own words into this window: without them its calendar takes the app down
    ((MutableContextWrapper) web.getContext()).setBaseContext(this);
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    if (working) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  }

  void open() {
    web = new WebView(new MutableContextWrapper(this));
    web.setBackgroundColor(Color.parseColor("#02040a"));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " MohAdventuresApp/3");
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    web.loadUrl(HOME);
  }

  // ---- talking with the page: a private line that is handed to our own address only ----
  void plug() {
    if (port != null) port.close();
    asked = hearing = 0;
    WebMessagePort[] p = web.createWebMessageChannel();
    port = p[0];
    port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
      @Override public void onMessage(WebMessagePort q, WebMessage m) { now().hear(m.getData()); }
    });
    web.postWebMessage(new WebMessage("moh-port", new WebMessagePort[]{p[1]}), Uri.parse("https://" + HOST));
  }

  void say(JSONObject o) { WebMessagePort p = now().port; if (p != null) p.postMessage(new WebMessage(o.toString())); }

  void hear(String text) {
    int id = 0;
    try {
      JSONObject m = new JSONObject(text), r = new JSONObject();
      id = m.getInt("id");
      r.put("id", id);
      switch (m.getString("cmd")) {
        case "pick": pick(id, "google".equals(m.optString("from"))); return;
        case "album": album(id, m.getString("link")); return;
        case "shared": r.put("files", list(shared)).put("text", words == null ? "" : words); shared.clear(); words = null; break;
        case "paste": r.put("text", copied()); break;
        case "listen": listen(id); return;
        case "key.get": { String k = Vault.read(this); r.put("key", k == null ? JSONObject.NULL : k); break; }
        case "key.set": Vault.write(this, m.getString("key")); break;
        case "key.drop": Vault.drop(this); break;
        case "awake":
          working = m.optBoolean("on");
          if (working) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
          break;
        case "share":
          startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_SUBJECT, m.optString("title")).putExtra(Intent.EXTRA_TEXT, m.getString("url")), null));
          break;
        default: throw new Exception("unknown");
      }
      say(r);
    } catch (Exception e) {
      android.util.Log.w("moh", "message", e);
      try { say(new JSONObject().put("id", id).put("err", "صار خطأ بالتطبيق. جرب مرة ثانية.")); } catch (Exception x) { /* nothing left to tell */ }
    }
  }

  // ---- a shared Google Photos album ----
  // Google's own addresses only, on every step of the way. Null when it leads somewhere else, such as the sign-in page.
  static HttpURLConnection google(String u, boolean page) throws IOException {
    for (int i = 0; i < 6; i++) {
      URL x = new URL(u);
      String h = x.getHost();
      if (!"https".equals(x.getProtocol()) || !(page ? h.equals("photos.app.goo.gl") || h.equals("photos.google.com") : h.endsWith(".googleusercontent.com") || h.endsWith(".googlevideo.com"))) return null;
      HttpURLConnection c = (HttpURLConnection) x.openConnection();
      c.setInstanceFollowRedirects(false);
      c.setConnectTimeout(15000);
      c.setReadTimeout(30000);
      c.setRequestProperty("User-Agent", AGENT);
      int k = c.getResponseCode();
      if (k < 300 || k > 399) return c;
      String to = c.getHeaderField("Location");
      c.disconnect();
      if (to == null) return null;
      u = new URL(x, to).toString();
    }
    return null;
  }

  // The page goes to the site as it is: the site knows how to read it, so a change at Google needs no new app.
  void album(int id, String link) {
    new Thread(() -> {
      String why = "net", html = null;
      try {
        HttpURLConnection c = google(link, true);
        if (c == null) why = "private";
        else if (c.getResponseCode() == 200) html = new String(all(new Cap(c.getInputStream(), 24 * 1048576)), StandardCharsets.UTF_8);
        else if (c.getResponseCode() == 404) why = "gone";
      } catch (IOException e) { android.util.Log.w("moh", "album", e); }
      final String w = why, t = html;
      runOnUiThread(() -> { try { say(new JSONObject().put("id", id).put("why", w).put("html", t == null ? JSONObject.NULL : t)); } catch (Exception e) { android.util.Log.w("moh", "album", e); } });
    }).start();
  }

  // One picture or video of an album.
  static WebResourceResponse picture(String p) {
    int code = 404;
    try {
      if (p.matches("pw/[\\w-]{20,600}=(w\\d{2,4}-h\\d{2,4}(-c)?|m\\d\\d|dv)")) {
        String u = "https://lh3.googleusercontent.com/" + p;
        if (p.endsWith("-c")) return new WebResourceResponse("image/jpeg", null, new Later(u));
        HttpURLConnection c = google(u, false);
        if (c != null && c.getResponseCode() == 200) {
          if (c.getContentLength() <= LIMIT) { String t = c.getContentType(); return new WebResourceResponse(t == null ? "application/octet-stream" : t.split(";")[0].trim(), null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new Cap(c.getInputStream(), LIMIT)); }
          code = 413;
        }
        if (c != null) c.disconnect();
      }
    } catch (IOException e) { android.util.Log.w("moh", "picture", e); code = 502; }
    return new WebResourceResponse("text/plain", "utf-8", code, "No", null, new ByteArrayInputStream(new byte[0]));
  }

  // Google does not always say how big a file is, so the reading itself stops at the limit.
  static class Cap extends FilterInputStream {
    long left;
    Cap(InputStream in, long max) { super(in); left = max; }
    int count(int n) throws IOException { if (n > 0 && (left -= n) < 0) throw new IOException("too big"); return n; }
    @Override public int read() throws IOException { int b = super.read(); if (b >= 0) count(1); return b; }
    @Override public int read(byte[] b, int o, int n) throws IOException { return count(super.read(b, o, n)); }
    @Override public long skip(long n) throws IOException { long k = super.skip(n); count((int) Math.min(Integer.MAX_VALUE, k)); return k; }
    @Override public boolean markSupported() { return false; }
  }

  // The small pictures of a long album open only when they are read, so they do not wait for each other in one line.
  static class Later extends InputStream {
    final String u;
    InputStream in;
    Later(String u) { this.u = u; }
    InputStream in() throws IOException {
      if (in == null) { HttpURLConnection c = google(u, false); if (c == null || c.getResponseCode() != 200) throw new IOException("picture"); in = c.getInputStream(); }
      return in;
    }
    @Override public int read() throws IOException { return in().read(); }
    @Override public int read(byte[] b, int o, int n) throws IOException { return in().read(b, o, n); }
    @Override public void close() throws IOException { if (in != null) in.close(); }
  }

  // ---- words ----
  // What was copied last. Read only when the paste button is pressed.
  String copied() {
    ClipData c = ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).getPrimaryClip();
    CharSequence t = c == null || c.getItemCount() == 0 ? null : c.getItemAt(0).coerceToText(this);
    return t == null ? "" : t.subSequence(0, Math.min(4000, t.length())).toString();
  }

  // The phone's own dictation window, in Arabic. It asks for the microphone by itself.
  void listen(int id) throws Exception {
    if (hearing != 0) say(new JSONObject().put("id", hearing).put("text", ""));
    hearing = id;
    Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
      .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-JO").putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "ar-JO").putExtra(RecognizerIntent.EXTRA_PROMPT, "احكي قصتك");
    try { startActivityForResult(i, LISTEN); }
    catch (Exception e) { hearing = 0; say(new JSONObject().put("id", id).put("why", "none")); }
  }

  void heard(int result, Intent d) {
    int id = hearing;
    hearing = 0;
    ArrayList<String> l = result == RESULT_OK && d != null ? d.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS) : null;
    if (id != 0) try { say(new JSONObject().put("id", id).put("text", l == null || l.isEmpty() ? "" : l.get(0))); } catch (Exception e) { android.util.Log.w("moh", "heard", e); }
  }

  // ---- picking ----
  void pick(int id, boolean google) throws Exception {
    Intent i = null;
    if (google) {
      for (String act : new String[]{Intent.ACTION_GET_CONTENT, Intent.ACTION_PICK}) {
        Intent t = new Intent(act).setPackage(PHOTOS).setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"}).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        if (act.equals(Intent.ACTION_GET_CONTENT)) t.addCategory(Intent.CATEGORY_OPENABLE);
        if (t.resolveActivity(getPackageManager()) != null) { i = t; break; }
      }
      if (i == null) { say(new JSONObject().put("id", id).put("via", "none").put("files", new JSONArray())); return; }
    } else if (Build.VERSION.SDK_INT >= 33) {
      i = new Intent(MediaStore.ACTION_PICK_IMAGES).putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, Math.min(100, MediaStore.getPickImagesMaxLimit()));
    } else {
      i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "video/*"}).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
    }
    if (asked != 0) say(new JSONObject().put("id", asked).put("files", new JSONArray()));
    asked = id;
    try { startActivityForResult(i, PICK); } catch (Exception e) { asked = 0; throw e; }
  }

  @Override protected void onActivityResult(int code, int result, Intent d) {
    if (code == LISTEN) { heard(result, d); return; }
    List<Uri> l = new ArrayList<>();
    if (result == RESULT_OK && d != null) {
      ClipData c = d.getClipData();
      if (c != null) for (int i = 0; i < c.getItemCount(); i++) keep(l, c.getItemAt(i).getUri());
      if (l.isEmpty()) keep(l, d.getData());
    }
    if (code == FILE && chooser != null) { chooser.onReceiveValue(l.isEmpty() ? null : l.toArray(new Uri[0])); chooser = null; }
    if (code != PICK) return;
    int id = asked;
    asked = 0;
    try {
      // The phone may have closed the page meanwhile to free memory: then they arrive like shared photos.
      if (id == 0) shared.addAll(l); else say(new JSONObject().put("id", id).put("files", list(l)));
    } catch (Exception e) { android.util.Log.w("moh", "result", e); }
  }

  // Never a path on the disk, and never this app's own files.
  static void keep(List<Uri> l, Uri u) { if (u != null && "content".equals(u.getScheme()) && !l.contains(u)) l.add(u); }

  JSONArray list(List<Uri> l) throws Exception {
    JSONArray a = new JSONArray();
    for (Uri u : l) {
      String name = null, type = null;
      try { type = getContentResolver().getType(u); } catch (Exception e) { /* the name decides */ }
      try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) { if (c != null && c.moveToFirst()) name = c.getString(0); } catch (Exception e) { /* some apps give no name */ }
      String key = UUID.randomUUID().toString();
      given.put(key, u);
      a.put(new JSONObject().put("key", key).put("name", name == null ? "photo" : name).put("type", type == null ? "" : type));
    }
    return a;
  }

  // ---- the share menu ----
  boolean take(Intent i) {
    if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return false;
    List<Uri> l = new ArrayList<>();
    if (Intent.ACTION_SEND.equals(i.getAction())) { Object u = i.getParcelableExtra(Intent.EXTRA_STREAM); if (u instanceof Uri) keep(l, (Uri) u); }
    else if (Intent.ACTION_SEND_MULTIPLE.equals(i.getAction())) { List<?> m = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM); if (m != null) for (Object u : m) if (u instanceof Uri) keep(l, (Uri) u); }
    shared.addAll(l);
    words = l.isEmpty() && Intent.ACTION_SEND.equals(i.getAction()) ? i.getStringExtra(Intent.EXTRA_TEXT) : null;
    if (words != null && words.length() > 4000) words = words.substring(0, 4000);
    return !l.isEmpty() || words != null;
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (!take(i) || port == null) return;
    try { say(new JSONObject().put("ev", "shared").put("files", list(shared)).put("text", words == null ? "" : words)); shared.clear(); words = null; } catch (Exception e) { android.util.Log.w("moh", "shared", e); }
  }

  // ---- life ----
  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    web.evaluateJavascript("window.mohBack?window.mohBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }
  @Override protected void onPause() { super.onPause(); if (!working) web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { if (question != null) question.cancel(); root.removeAllViews(); if (!moving) web.destroy(); super.onDestroy(); }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    if (code != MIC || mic == null) return;
    if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) mic.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE}); else mic.deny();
    mic = null;
  }

  static boolean ours(Uri u) { return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(BASE); }

  class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (chooser != null) chooser.onReceiveValue(null);
      chooser = cb;
      Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
      try { startActivityForResult(i, FILE); return true; } catch (Exception e) { chooser = null; return false; }
    }
    @Override public void onPermissionRequest(PermissionRequest r) {
      if (!HOST.equals(r.getOrigin().getHost()) || !Arrays.equals(r.getResources(), new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE})) { r.deny(); return; }
      if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) { r.grant(r.getResources()); return; }
      mic = r;
      requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC);
    }
    @Override public boolean onJsConfirm(WebView v, String url, String text, JsResult r) {
      question = r;
      new AlertDialog.Builder(MainActivity.this).setMessage(text).setPositiveButton("آه", (d, w) -> { question = null; r.confirm(); }).setNegativeButton("لا", (d, w) -> { question = null; r.cancel(); }).setOnCancelListener(d -> { question = null; r.cancel(); }).show();
      return true;
    }
  }

  class Client extends WebViewClient {
    @Override public void onPageFinished(WebView v, String url) { if (ours(Uri.parse(url))) plug(); }
    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
      if (!r.isForMainFrame() || ours(r.getUrl())) return false;
      if ("https".equals(r.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (Exception e) { android.util.Log.w("moh", "no browser", e); }
      return true;
    }
    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
      port = null;
      root.removeAllViews();
      web.destroy();
      open();
      return true;
    }
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      if (!ours(u)) return null;
      String p = u.getPath().substring(BASE.length());
      if (p.startsWith("__in/")) return given(p.substring(5));
      if (!"GET".equals(r.getMethod())) return null;
      if (p.startsWith("__gp/")) return picture(p.substring(5));
      if (p.isEmpty() || p.equals("index.html")) return index();
      if (p.contains("..") || p.startsWith("content/") || p.startsWith("media/") || p.startsWith("r/")) return null;
      // Names under assets/ carry a fingerprint, so a copy inside the app is always the right one.
      if (!packed && !p.startsWith("assets/")) return null;
      try { return answer(p, getAssets().open("site/" + p)); } catch (IOException e) { return null; }
    }
  }

  WebResourceResponse given(String key) {
    Uri u = given.get(key);
    try {
      InputStream in = u == null ? null : getContentResolver().openInputStream(u);
      if (in != null) { given.remove(key); String t = getContentResolver().getType(u); return new WebResourceResponse(t == null ? "application/octet-stream" : t, null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), in); }
    } catch (Exception e) { android.util.Log.w("moh", "open", e); }
    return new WebResourceResponse("text/plain", "utf-8", 404, "Gone", null, new ByteArrayInputStream(new byte[0]));
  }

  // The newest site when there is internet, the one inside the app when there is not.
  WebResourceResponse index() {
    try {
      byte[] mine = all(getAssets().open("site/index.html")), page = mine;
      if (!local) try {
        HttpURLConnection c = (HttpURLConnection) new URL(HOME).openConnection();
        c.setConnectTimeout(4000);
        c.setReadTimeout(4000);
        c.setInstanceFollowRedirects(false);
        if (c.getResponseCode() == 200) { byte[] b = all(c.getInputStream()); if (new String(b, StandardCharsets.UTF_8).contains("id=\"ui\"")) page = b; }
        c.disconnect();
      } catch (IOException e) { /* no internet */ }
      now().packed = Arrays.equals(mine, page);
      return answer("index.html", new ByteArrayInputStream(page));
    } catch (IOException e) { return null; }
  }

  static byte[] all(InputStream in) throws IOException {
    try (InputStream i = in) { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[16384]; for (int n; (n = i.read(b)) > 0; ) o.write(b, 0, n); return o.toByteArray(); }
  }

  static WebResourceResponse answer(String name, InputStream in) {
    String x = name.substring(name.lastIndexOf('.') + 1), t;
    switch (x) {
      case "html": t = "text/html"; break;
      case "js": t = "text/javascript"; break;
      case "css": t = "text/css"; break;
      case "json": case "webmanifest": t = "application/json"; break;
      case "webp": case "png": case "jpg": t = "image/" + (x.equals("jpg") ? "jpeg" : x); break;
      case "svg": t = "image/svg+xml"; break;
      case "woff2": case "woff": t = "font/" + x; break;
      default: t = "application/octet-stream";
    }
    return new WebResourceResponse(t, t.startsWith("text/") || t.endsWith("json") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), in);
  }
}
