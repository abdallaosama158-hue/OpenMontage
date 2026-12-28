package studio.picky.app;

import android.content.*;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

/** Lends the camera app one file in our own cache, and nothing else. */
public class Shots extends ContentProvider {
    static File dir(Context c) { File d = new File(c.getCacheDir(), "shots"); d.mkdirs(); return d; }
    private File file(Uri u) throws FileNotFoundException {
        String n = u.getLastPathSegment();
        if (n == null || !n.matches("[0-9]+\\.jpg")) throw new FileNotFoundException();
        return new File(dir(getContext()), n);
    }
    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri u) { return "image/jpeg"; }
    @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException { return ParcelFileDescriptor.open(file(u), ParcelFileDescriptor.parseMode(mode)); }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[] { "_display_name", "_size" });
        try { File f = file(u); c.addRow(new Object[] { f.getName(), f.length() }); } catch (FileNotFoundException e) { /* empty */ }
        return c;
    }
    @Override public Uri insert(Uri u, ContentValues v) { return null; }
    @Override public int delete(Uri u, String s, String[] a) { return 0; }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return 0; }
}
