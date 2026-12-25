package moh.adventures;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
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
  static final int PICK = 1, FILE = 2, MIC = 3;

  FrameLayout root;
  WebView web;
  WebMessagePort port;
  int asked = 0;                 // the page's request that waits for a pick
  boolean working = false;
  ValueCallback<Uri[]> chooser;
  PermissionRequest mic;
  final List<Uri> shared = new ArrayList<>();
  // Only files the user picked or shared can be read, each through a random key.
  final Map<String, Uri> given = new ConcurrentHashMap<>();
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
    if (b == null) take(getIntent());
    open();
  }

  void open() {
    web = new WebView(this);
    web.setBackgroundColor(Color.parseColor("#02040a"));
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false);
    s.setTextZoom(100);
    s.setUserAgentString(s.getUserAgentString() + " MohAdventuresApp/1");
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    root.addView(web, new FrameLayout.LayoutParams(-1, -1));
    web.loadUrl(HOME);
  }

  // ---- talking with the page: a private line that is handed to our own address only ----
  void plug() {
    if (port != null) port.close();
    asked = 0;
    WebMessagePort[] p = web.createWebMessageChannel();
    port = p[0];
    port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
      @Override public void onMessage(WebMessagePort q, WebMessage m) { hear(m.getData()); }
    });
    web.postWebMessage(new WebMessage("moh-port", new WebMessagePort[]{p[1]}), Uri.parse("https://" + HOST));
  }

  void say(JSONObject o) { if (port != null) port.postMessage(new WebMessage(o.toString())); }

  void hear(String text) {
    int id = 0;
    try {
      JSONObject m = new JSONObject(text), r = new JSONObject();
      id = m.getInt("id");
      r.put("id", id);
      switch (m.getString("cmd")) {
        case "pick": pick(id, "google".equals(m.optString("from"))); return;
        case "shared": r.put("files", list(shared)); shared.clear(); break;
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
    return !l.isEmpty();
  }

  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    if (!take(i) || port == null) return;
    try { say(new JSONObject().put("ev", "shared").put("files", list(shared))); shared.clear(); } catch (Exception e) { android.util.Log.w("moh", "shared", e); }
  }

  // ---- life ----
  @SuppressWarnings("deprecation")
  @Override public void onBackPressed() {
    web.evaluateJavascript("window.mohBack?window.mohBack():false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }
  @Override protected void onPause() { super.onPause(); if (!working) web.onPause(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { root.removeAllViews(); web.destroy(); super.onDestroy(); }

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
      new AlertDialog.Builder(MainActivity.this).setMessage(text).setPositiveButton("آه", (d, w) -> r.confirm()).setNegativeButton("لا", (d, w) -> r.cancel()).setOnCancelListener(d -> r.cancel()).show();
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
      packed = Arrays.equals(mine, page);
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
