package studio.picky.app;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;
import java.util.*;
import org.json.*;

/** The whole studio, on the phone. The page and its database come from inside the app; this class lends them files, sharing and reminders. */
public class Main extends Activity {
    /** Reserved by Google for this use: it never exists on the internet, and pages on it count as secure. */
    static final String HOST = "appassets.androidplatform.net", BASE = "https://" + HOST;
    static final String CSP = "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data: blob:; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
    private static final int BONE = Color.parseColor("#F4F1EA"), INK = Color.parseColor("#141413"), MIN_WEBVIEW = 111;
    private WebView web; private ValueCallback<Uri[]> chosen; private Uri shot;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        Files.sweep(new File(Files.root(this), "share")); Files.sweep(new File(Files.root(this), "shots")); Remind.channel(this);
        PackageInfo p = WebView.getCurrentWebViewPackage(); int v = 0; try { v = Integer.parseInt(p.versionName.split("\\.")[0]); } catch (RuntimeException e) { /* unknown: let it try */ v = MIN_WEBVIEW; }
        if (v < MIN_WEBVIEW) { setContentView(old(p.packageName)); return; }
        web = makeWeb(); FrameLayout root = new FrameLayout(this); root.setBackgroundColor(BONE); root.addView(web); setContentView(root); paint(prefs().getBoolean("dark", false));
        web.loadUrl(BASE + path(getIntent()));
    }
    /** Only the one kind of address a reminder carries; other apps can start this screen too. */
    static String path(Intent i) { String to = i == null ? null : i.getStringExtra("to"); return to != null && to.matches(Remind.PATH) ? to : "/"; }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); String to = path(i); if (web != null && !to.equals("/")) web.evaluateJavascript("window.pickyGo?pickyGo('" + to + "'):location.assign('" + to + "')", null); }

    /* ---------- The page ---------- */
    static String type(String n) {
        String x = n.substring(n.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (x) { case "html": return "text/html"; case "js": case "mjs": return "text/javascript"; case "css": return "text/css"; case "wasm": return "application/wasm"; case "png": return "image/png"; case "jpg": return "image/jpeg"; case "webp": return "image/webp"; case "svg": return "image/svg+xml"; case "ttf": return "font/ttf"; case "otf": return "font/otf"; case "woff2": return "font/woff2"; case "json": case "webmanifest": return "application/json"; default: return "application/octet-stream"; }
    }
    static WebResourceResponse answer(int code, String type, InputStream in) {
        Map<String, String> h = new HashMap<>(); h.put("Content-Security-Policy", CSP); h.put("X-Content-Type-Options", "nosniff"); h.put("Cache-Control", "no-cache");
        boolean text = type.startsWith("text/") || type.endsWith("json"); return new WebResourceResponse(type, text ? "utf-8" : null, code, code == 200 ? "OK" : "Not Found", h, in);
    }
    /** Every request the page makes is answered here, from the app or from its private folder. Nothing reaches a network. */
    static WebResourceResponse serve(Context c, Uri u) {
        String p = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
        try {
            if (!HOST.equals(u.getHost())) throw new FileNotFoundException();
            if (p.startsWith("/_fs/")) return answer(200, type(p), new FileInputStream(Files.at(c, p.substring(5))));
            if (p.matches("/api/brands/[0-9a-f-]{36}/files/[^/]+")) { String[] s = p.split("/"); return answer(200, type(p), new FileInputStream(Files.at(c, "data/files/" + s[3] + "/" + s[5]))); }
            if (!p.substring(p.lastIndexOf('/')).contains(".")) p = "/index.html";
            if (p.contains("..")) throw new FileNotFoundException();
            return answer(200, type(p), c.getAssets().open("web" + p));
        } catch (IOException e) { return answer(404, "text/plain", new ByteArrayInputStream(new byte[0])); }
    }
    private WebView makeWeb() {
        WebView w = new WebView(this); w.setBackgroundColor(BONE);
        WebSettings s = w.getSettings(); s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        w.addJavascriptInterface(new Bridge(), "PickyAndroid");
        w.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { String k = r.getUrl().getScheme(); return "https".equals(k) || "http".equals(k) ? serve(getApplicationContext(), r.getUrl()) : null; }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl(); if (HOST.equals(u.getHost())) return false;
                if (String.valueOf(u.getScheme()).matches("https?")) try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* no browser */ }
                return true;
            }
            /** The system may take the page's memory back. Start it again; the work is saved. */
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { if (v == web) { web = null; ((ViewGroup) v.getParent()).removeView(v); v.destroy(); recreate(); } return true; }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chosen != null) chosen.onReceiveValue(null);
                chosen = cb; shot = null; Intent i;
                if (p.isCaptureEnabled()) {
                    shot = Files.lend("shots/" + System.currentTimeMillis() + ".jpg");
                    i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, shot);
                    i.setClipData(ClipData.newRawUri(null, shot)); i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else {
                    boolean images = true; StringBuilder all = new StringBuilder(); for (String t : p.getAcceptTypes()) { all.append(t); if (!t.startsWith("image/")) images = false; }
                    // Fonts, SVG and backups have no dependable type on Android, so those pickers show every file and the studio checks it.
                    i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(images && all.length() > 0 ? "image/*" : "*/*");
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                }
                try { startActivityForResult(i, 7); return true; } catch (ActivityNotFoundException e) { chosen = null; toast(say("لا تطبيق على هذا التلفون يفتح هذا النوع.", "No app on this phone opens this kind of file.")); return false; }
            }
        });
        return w;
    }
    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code != 7 || chosen == null) return;
        Uri[] out = null;
        if (result == RESULT_OK) {
            if (shot != null) out = new Uri[] { shot };
            else if (data != null && data.getClipData() != null) { ClipData c = data.getClipData(); out = new Uri[c.getItemCount()]; for (int i = 0; i < out.length; i++) out[i] = c.getItemAt(i).getUri(); }
            else if (data != null && data.getData() != null) out = new Uri[] { data.getData() };
        }
        chosen.onReceiveValue(out); chosen = null;
    }

    /* ---------- What the page may ask for ---------- */
    class Bridge {
        private OutputStream out; private Uri saving; private File plain;
        private byte[] raw(String b) { return Base64.decode(b, Base64.DEFAULT); }
        @JavascriptInterface public boolean fsWrite(String path, String data, double offset) { return Files.write(Main.this, path, raw(data), (long) offset); }
        @JavascriptInterface public boolean fsRename(String a, String b) { return Files.rename(Main.this, a, b); }
        @JavascriptInterface public void fsDelete(String path) { try { Files.at(Main.this, path).delete(); } catch (IOException e) { /* outside the folder */ } }
        @JavascriptInterface public double fsSize(String path) { try { File f = Files.at(Main.this, path); return f.isFile() ? f.length() : -1; } catch (IOException e) { return -1; } }

        @JavascriptInterface public boolean saveBegin(String name, String type) {
            String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_"); saving = null; plain = null;
            try {
                if (Build.VERSION.SDK_INT >= 29) { ContentValues v = new ContentValues(); v.put("_display_name", safe); v.put("mime_type", type); v.put("relative_path", "Download/Picky"); v.put("is_pending", 1); saving = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v); out = getContentResolver().openOutputStream(saving); }
                else { plain = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), safe); out = new FileOutputStream(plain); }
                return out != null;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface public boolean saveChunk(String data) { try { out.write(raw(data)); return true; } catch (Exception e) { return false; } }
        @JavascriptInterface public boolean saveEnd(boolean ok) {
            try { out.close(); } catch (Exception e) { ok = false; } out = null;
            if (saving != null) { if (!ok) getContentResolver().delete(saving, null, null); else { ContentValues v = new ContentValues(); v.put("is_pending", 0); getContentResolver().update(saving, v, null, null); } }
            else if (plain != null) { if (!ok) plain.delete(); else { final String at = plain.getPath(); runOnUiThread(new Runnable() { public void run() { toast(say("حُفظ في ", "Saved to ") + at); } }); } }
            return ok;
        }
        /** Straight into the platform's app when it is installed, otherwise the phone's share menu. */
        @JavascriptInterface public boolean share(final String path, final String type, final String text, final String platform) {
            runOnUiThread(new Runnable() { public void run() {
                if (!text.isEmpty()) ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("نص المنشور", text));
                Uri u = Files.lend(path); Intent i = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri(null, u)); if (!text.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, text);
                String app = app(platform);
                try { if (app != null) { startActivity(new Intent(i).setPackage(app)); return; } } catch (ActivityNotFoundException e) { /* not installed */ }
                startActivity(Intent.createChooser(i, null));
            } });
            return true;
        }
        @JavascriptInterface public void alarms(String json) { try { Remind.set(Main.this, new JSONArray(json)); } catch (JSONException e) { /* keep what is set */ } }
        @JavascriptInterface public boolean canNotify() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }
        @JavascriptInterface public boolean night() { return Main.this.night(); }
        @JavascriptInterface public void look(final boolean dark, String lang) { prefs().edit().putBoolean("dark", dark).putString("lang", lang).apply(); runOnUiThread(new Runnable() { public void run() { paint(dark); Remind.channel(Main.this); } }); }
        @JavascriptInterface public void askNotify() {
            runOnUiThread(new Runnable() { public void run() {
                SharedPreferences p = prefs(); boolean asked = p.getBoolean("asked", false);
                // Android shows its question only while the answer is open; after a refusal the switch lives in Settings.
                if (Build.VERSION.SDK_INT >= 33 && (!asked || shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS))) { p.edit().putBoolean("asked", true).apply(); requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 8); }
                else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            } });
        }
    }
    static String app(String platform) { switch (platform) { case "instagram": return "com.instagram.android"; case "facebook": return "com.facebook.katana"; case "linkedin": return "com.linkedin.android"; case "x": return "com.twitter.android"; default: return null; } }

    private SharedPreferences prefs() { return getSharedPreferences("picky", MODE_PRIVATE); }
    private String say(String ar, String en) { return prefs().getString("lang", "ar").equals("en") ? en : ar; }
    boolean night() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }
    /** The bars around the page follow the theme chosen inside it. */
    private void paint(boolean dark) {
        int c = dark ? INK : BONE; Window w = getWindow(); w.setStatusBarColor(c); w.setNavigationBarColor(INK); w.setBackgroundDrawable(new ColorDrawable(c)); if (web != null) { web.setBackgroundColor(c); ((View) web.getParent()).setBackgroundColor(c); }
        View v = w.getDecorView(); int f = v.getSystemUiVisibility(); v.setSystemUiVisibility(dark ? f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR : f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
    }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); if (web != null) web.evaluateJavascript("dispatchEvent(new Event('picky:back'))", null); }

    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }
    /** Phones that never updated their browser engine cannot run the studio; say so and open the page that fixes it. */
    private View old(final String pkg) {
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setGravity(Gravity.CENTER); l.setBackgroundColor(BONE); int d = Math.round(24 * getResources().getDisplayMetrics().density); l.setPadding(d, d, d, d);
        TextView t = new TextView(this); t.setText(say("يحتاج بيكي ستوديو نسخة أحدث من «Android System WebView». حدّثها مجاناً من Google Play، ثم افتح التطبيق.", "Picky Studio needs a newer Android System WebView. Update it for free from Google Play, then open the app again.")); t.setTextSize(17); t.setTextColor(INK); t.setGravity(Gravity.CENTER); l.addView(t);
        Button b = new Button(this); b.setText(say("افتح Google Play", "Open Google Play")); b.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://play.google.com/store/apps/details?id=" + pkg))); } catch (ActivityNotFoundException e) { /* no browser */ } } }); l.addView(b);
        return l;
    }
    @Override public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("!!(window.pickyBack&&pickyBack())", new ValueCallback<String>() { public void onReceiveValue(String used) { if ("true".equals(used) || web == null) return; if (web.canGoBack()) web.goBack(); else moveTaskToBack(true); } });
    }
    @Override protected void onResume() { super.onResume(); if (web != null) web.evaluateJavascript("dispatchEvent(new Event('picky:back'))", null); }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { if (web != null) web.evaluateJavascript("dispatchEvent(new Event('picky:back'))", null); }
    @Override protected void onDestroy() { if (web != null) web.destroy(); super.onDestroy(); }
}
