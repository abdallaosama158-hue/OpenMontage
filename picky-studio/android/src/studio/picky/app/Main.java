package studio.picky.app;

import android.app.Activity;
import android.content.*;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.*;
import android.provider.MediaStore;
import android.text.InputType;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.io.*;

/** A window onto your own Picky Studio server: finds it, remembers it, and gives the page a camera, a photo picker and downloads. */
public class Main extends Activity {
    private static final int BONE = Color.parseColor("#F4F1EA"), INK = Color.parseColor("#141413"), DIM = Color.parseColor("#5C5952"), STONE = Color.parseColor("#B8B3A8");
    private WebView web; private View connect; private EditText address; private TextView status; private Button search, open;
    private ValueCallback<Uri[]> chosen; private Uri shot; private String base; private boolean failed, searching;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        base = prefs().getString("server", null);
        FrameLayout root = new FrameLayout(this); root.setBackgroundColor(BONE);
        web = makeWeb(); connect = makeConnect(); root.addView(web); root.addView(connect); setContentView(root);
        File[] old = Shots.dir(this).listFiles(); if (old != null) for (File f : old) if (f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
        if (base == null) { showConnect("نبحث عن حاسوبك على الشبكة…"); find(); }
        else if (state == null || web.restoreState(state) == null) go(base);
        else showWeb();
    }
    private SharedPreferences prefs() { return getSharedPreferences("picky", MODE_PRIVATE); }
    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private WebView makeWeb() {
        WebView w = new WebView(this); w.setBackgroundColor(BONE);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(true); s.setTextZoom(100); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        w.addJavascriptInterface(new Bridge(), "PickyAndroid");
        w.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
                if (base != null && base.equals(origin(url))) return false;
                // Only the studio's own pages run inside; everything else opens in the browser.
                if (url.matches("(?i)https?://.*")) try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException e) { /* no browser */ }
                return true;
            }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) { failed = true; showConnect("لم نصل إلى " + base + ". تأكد أن بيكي ستوديو يعمل على الحاسوب، وأن الجهازين على شبكة Wi-Fi نفسها."); find(); } }
            @Override public void onPageFinished(WebView v, String url) { if (!failed) { showWeb(); CookieManager.getInstance().flush(); } }
        });
        w.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chosen != null) chosen.onReceiveValue(null);
                chosen = cb; shot = null;
                Intent i;
                if (p.isCaptureEnabled()) {
                    shot = Uri.parse("content://studio.picky.app.shots/" + System.currentTimeMillis() + ".jpg");
                    i = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, shot);
                    i.setClipData(ClipData.newRawUri(null, shot)); i.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                } else {
                    boolean images = true; StringBuilder all = new StringBuilder(); for (String t : p.getAcceptTypes()) { all.append(t); if (!t.startsWith("image/")) images = false; }
                    // Fonts and SVG have no dependable type on Android, so those pickers show every file and the studio checks it.
                    i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(images && all.length() > 0 ? "image/*" : "*/*");
                    i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                }
                try { startActivityForResult(i, 7); return true; } catch (ActivityNotFoundException e) { chosen = null; toast("لا تطبيق على هذا التلفون يفتح هذا النوع."); return false; }
            }
        });
        return w;
    }
    private static String origin(String url) { return Finder.normalize(Uri.parse(url).getScheme() + "://" + Uri.parse(url).getEncodedAuthority()); }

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

    private class Bridge {
        /** Export: a blob made in the page cannot be downloaded by a WebView, so the page hands us the bytes. */
        @JavascriptInterface public boolean save(String name, String type, String data) {
            String safe = name.replaceAll("[\\\\/:*?\"<>|]", "_"); byte[] b = Base64.decode(data, Base64.DEFAULT);
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues(); v.put("_display_name", safe); v.put("mime_type", type); v.put("relative_path", "Download/Picky");
                    Uri u = getContentResolver().insert(Uri.parse("content://media/external/downloads"), v); if (u == null) return false;
                    OutputStream o = getContentResolver().openOutputStream(u); try { o.write(b); } finally { o.close(); }
                    later("حُفظ في التنزيلات، مجلد Picky.");
                } else {
                    File f = new File(getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), safe); OutputStream o = new FileOutputStream(f); try { o.write(b); } finally { o.close(); }
                    later("حُفظ في " + f.getPath());
                }
                return true;
            } catch (Exception e) { return false; }
        }
        @JavascriptInterface public void server() { runOnUiThread(new Runnable() { public void run() { showConnect("العنوان الحالي: " + base); } }); }
    }
    private void later(final String t) { runOnUiThread(new Runnable() { public void run() { toast(t); } }); }
    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    private void go(String to) { base = to; failed = false; prefs().edit().putString("server", to).apply(); showConnect("نتصل بـ " + to + "…"); web.loadUrl(to + "/"); }
    private void showWeb() { connect.setVisibility(View.GONE); web.setVisibility(View.VISIBLE); }
    private void showConnect(String t) { status.setText(t); if (base != null) address.setText(base); connect.setVisibility(View.VISIBLE); web.setVisibility(View.GONE); }

    private void find() {
        if (searching) return; searching = true; search.setEnabled(false); search.setText("نبحث…");
        new Thread(new Runnable() { public void run() { final String hit = Finder.search(Finder.prefixes()); runOnUiThread(new Runnable() { public void run() {
            searching = false; search.setEnabled(true); search.setText("ابحث على الشبكة"); if (isDestroyed() || connect.getVisibility() != View.VISIBLE) return;
            if (hit != null) go(hit); else status.setText("لم نجد بيكي ستوديو على هذه الشبكة. شغّله على الحاسوب، وتأكد أن الجهازين على شبكة Wi-Fi نفسها، ثم ابحث من جديد أو اكتب العنوان الظاهر على شاشة الحاسوب.");
        } }); } }).start();
    }
    private void openTyped() {
        final String to = Finder.normalize(address.getText().toString()); if (to == null) { status.setText("اكتب العنوان كما يظهر على شاشة الحاسوب، مثل 192.168.1.5"); return; }
        open.setEnabled(false); status.setText("نتصل بـ " + to + "…");
        new Thread(new Runnable() { public void run() { final boolean ok = Finder.isPicky(to, 5000); runOnUiThread(new Runnable() { public void run() { open.setEnabled(true); if (ok) go(to); else status.setText("لا يوجد بيكي ستوديو على " + to + "."); } }); } }).start();
    }

    private View makeConnect() {
        LinearLayout l = new LinearLayout(this); l.setOrientation(LinearLayout.VERTICAL); l.setLayoutDirection(View.LAYOUT_DIRECTION_RTL); l.setPadding(dp(24), dp(48), dp(24), dp(24)); l.setBackgroundColor(BONE);
        TextView h = label("بيكي ستوديو", 28, INK); h.setTypeface(h.getTypeface(), android.graphics.Typeface.BOLD); l.addView(h);
        l.addView(label("هذا التطبيق يفتح الاستوديو العامل على حاسوبك. عملك وبياناتك محفوظة هناك.", 15, DIM));
        status = label("", 15, INK); status.setPadding(0, dp(20), 0, dp(20)); l.addView(status);
        search = button("ابحث على الشبكة", true); search.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { status.setText("نبحث عن حاسوبك على الشبكة…"); find(); } }); l.addView(search);
        TextView or = label("أو اكتب العنوان", 14, DIM); or.setPadding(0, dp(24), 0, dp(8)); l.addView(or);
        address = new EditText(this); address.setSingleLine(); address.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI); address.setHint("192.168.1.5"); address.setTextDirection(View.TEXT_DIRECTION_LTR); address.setTextColor(INK); address.setHintTextColor(DIM); address.setBackground(box(Color.TRANSPARENT, STONE)); address.setPadding(dp(14), dp(12), dp(14), dp(12)); address.setContentDescription("عنوان الخادم"); l.addView(address);
        open = button("افتح هذا العنوان", false); ((LinearLayout.LayoutParams) open.getLayoutParams()).topMargin = dp(12); open.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { openTyped(); } }); l.addView(open);
        ScrollView s = new ScrollView(this); s.setFillViewport(true); s.setBackgroundColor(BONE); s.addView(l); return s;
    }
    private TextView label(String t, int sp, int color) { TextView v = new TextView(this); v.setText(t); v.setTextSize(sp); v.setTextColor(color); v.setTextDirection(View.TEXT_DIRECTION_RTL); v.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START); v.setLineSpacing(0, 1.25f); return v; }
    private GradientDrawable box(int fill, int line) { GradientDrawable g = new GradientDrawable(); g.setColor(fill); g.setStroke(dp(1), line); g.setCornerRadius(dp(2)); return g; }
    private Button button(String t, boolean first) { Button v = new Button(this, null, 0); v.setText(t); v.setTextSize(16); v.setGravity(Gravity.CENTER); v.setMinHeight(dp(48)); v.setClickable(true); v.setFocusable(true); v.setTextColor(first ? BONE : INK); v.setBackground(box(first ? INK : Color.TRANSPARENT, INK)); v.setLayoutParams(new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT)); return v; }

    @Override public void onBackPressed() { if (web.getVisibility() == View.VISIBLE && web.canGoBack()) web.goBack(); else if (web.getVisibility() != View.VISIBLE && !failed && web.getUrl() != null) showWeb(); else super.onBackPressed(); }
    @Override protected void onSaveInstanceState(Bundle s) { super.onSaveInstanceState(s); web.saveState(s); }
    @Override protected void onPause() { super.onPause(); CookieManager.getInstance().flush(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
