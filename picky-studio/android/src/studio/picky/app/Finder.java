package studio.picky.app;

import java.io.InputStream;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;

/** Finds the computer running Picky Studio on this Wi-Fi. Plain Java, so it can be tested off the phone. */
public class Finder {
    static final int PORT = 8787;

    /** "192.168.1.5" becomes "http://192.168.1.5:8787"; a full address is kept as it is. */
    static String normalize(String s) {
        s = s.trim().replaceAll("/+$", "");
        if (s.isEmpty()) return null;
        boolean bare = !s.matches("(?i)https?://.*");
        try {
            URL u = new URL(bare ? "http://" + s : s);
            if (u.getHost().isEmpty()) return null;
            int port = u.getPort() > 0 ? u.getPort() : bare ? PORT : -1;
            return u.getProtocol().toLowerCase(Locale.ROOT) + "://" + u.getHost() + (port > 0 ? ":" + port : "");
        } catch (MalformedURLException e) { return null; }
    }

    static boolean isPicky(String base, int ms) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/api/health").openConnection();
            c.setConnectTimeout(ms); c.setReadTimeout(4000); c.setInstanceFollowRedirects(false);
            if (c.getResponseCode() != 200) return false;
            byte[] b = new byte[200]; InputStream in = c.getInputStream(); int n = in.read(b); in.close();
            return n > 0 && new String(b, 0, n, "UTF-8").contains("\"app\":\"picky\"");
        } catch (Exception e) { return false; } finally { if (c != null) c.disconnect(); }
    }

    static List<String> prefixes() {
        List<String> out = new ArrayList<String>();
        try {
            for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!n.isUp() || n.isLoopback() || n.getName().startsWith("rmnet")) continue;
                for (InetAddress a : Collections.list(n.getInetAddresses())) if (a instanceof Inet4Address && a.isSiteLocalAddress()) { String h = a.getHostAddress(); out.add(h.substring(0, h.lastIndexOf('.') + 1)); }
            }
        } catch (SocketException e) { /* no network */ }
        return out;
    }

    static String search(List<String> prefixes) {
        final AtomicReference<String> hit = new AtomicReference<String>();
        ExecutorService pool = Executors.newFixedThreadPool(64);
        for (String p : new LinkedHashSet<String>(prefixes)) for (int i = 1; i < 255; i++) {
            final String base = "http://" + p + i + ":" + PORT;
            pool.execute(new Runnable() { public void run() { if (hit.get() == null && isPicky(base, 900)) hit.compareAndSet(null, base); } });
        }
        pool.shutdown();
        try { while (hit.get() == null && !pool.awaitTermination(150, TimeUnit.MILLISECONDS)) { /* keep looking */ } } catch (InterruptedException e) { /* stop */ }
        pool.shutdownNow();
        return hit.get();
    }
}
