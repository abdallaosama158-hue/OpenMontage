package studio.picky.app;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;

/** The studio's private folder. Other apps see one file at a time, only when lent: a picture being shared, or an empty file for the camera. */
public class Files extends ContentProvider {
    static final String AUTHORITY = "studio.picky.app.files";
    static File root(Context c) { return new File(c.getFilesDir(), "studio"); }
    /** Any path the page names must stay inside the folder. */
    static File at(Context c, String path) throws IOException {
        File r = root(c).getCanonicalFile(), f = new File(r, path).getCanonicalFile();
        if (path.isEmpty() || !f.getPath().startsWith(r.getPath() + File.separator)) throw new FileNotFoundException(path);
        return f;
    }
    static Uri lend(String path) { return new Uri.Builder().scheme("content").authority(AUTHORITY).path(path).build(); }
    static boolean write(Context c, String path, byte[] b, long offset) {
        try {
            File f = at(c, path); f.getParentFile().mkdirs(); RandomAccessFile o = new RandomAccessFile(f, "rw");
            try { if (offset == 0) o.setLength(0); if (offset > o.length()) return false; o.seek(offset); o.write(b); } finally { o.close(); }
            return true;
        } catch (IOException e) { return false; }
    }
    static boolean rename(Context c, String a, String b) {
        try { File to = at(c, b), from = at(c, a); to.getParentFile().mkdirs(); FileInputStream i = new FileInputStream(from); try { i.getFD().sync(); } finally { i.close(); } return from.renameTo(to); } catch (IOException e) { return false; }
    }
    static void sweep(File dir) { File[] l = dir.listFiles(); if (l != null) for (File f : l) if (f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete(); }

    private File file(Uri u) throws FileNotFoundException {
        String p = u.getPath(); if (p == null || !p.matches("/(share|shots)/[^/]+")) throw new FileNotFoundException();
        try { return at(getContext(), p.substring(1)); } catch (IOException e) { throw new FileNotFoundException(); }
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { String p = String.valueOf(u.getPath()); return p.endsWith(".png") ? "image/png" : p.endsWith(".zip") ? "application/zip" : "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { File f = file(u); if (!mode.equals("r") && !u.getPath().startsWith("/shots/")) throw new FileNotFoundException(); f.getParentFile().mkdirs(); return ParcelFileDescriptor.open(f, ParcelFileDescriptor.parseMode(mode)); }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        String[] cols = p == null ? new String[] { "_display_name", "_size" } : p; MatrixCursor c = new MatrixCursor(cols);
        try { File f = file(u); Object[] r = new Object[cols.length]; for (int i = 0; i < r.length; i++) r[i] = cols[i].equals("_display_name") ? f.getName() : cols[i].equals("_size") ? (Object) f.length() : cols[i].equals("mime_type") ? getType(u) : null; c.addRow(r); } catch (FileNotFoundException e) { /* empty */ }
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
