package studio.picky.app;

import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import org.json.*;

/** Reminders. The page hands over the whole list each time it changes; the list is kept so a restart does not lose it. */
public class Remind extends BroadcastReceiver {
    static final String CHANNEL = "due";
    static final String PATH = "/b/[0-9a-f-]{36}/studio/[0-9a-f-]{36}/5";
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminders", Context.MODE_PRIVATE); }
    static synchronized JSONArray list(Context c) { try { return new JSONArray(prefs(c).getString("list", "[]")); } catch (JSONException e) { return new JSONArray(); } }

    private static PendingIntent fire(Context c, JSONObject x) {
        Intent i = new Intent(c, Remind.class).setAction("studio.picky.app.DUE").setData(Uri.parse("picky:" + x.optString("id"))).putExtra("id", x.optString("id")).putExtra("head", x.optString("head")).putExtra("title", x.optString("title")).putExtra("to", x.optString("to"));
        return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    static synchronized void set(Context c, JSONArray next) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE); JSONArray old = list(c);
        for (int i = 0; i < old.length(); i++) am.cancel(fire(c, old.optJSONObject(i)));
        prefs(c).edit().putString("list", next.toString()).commit();
        for (int i = 0; i < next.length(); i++) {
            JSONObject x = next.optJSONObject(i); long at = x.optLong("at");
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire(c, x));
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire(c, x));
        }
    }
    static void channel(Context c) {
        NotificationChannel n = new NotificationChannel(CHANNEL, c.getSharedPreferences("picky", Context.MODE_PRIVATE).getString("lang", "ar").equals("en") ? "Posting reminders" : "مواعيد النشر", NotificationManager.IMPORTANCE_HIGH);
        c.getSystemService(NotificationManager.class).createNotificationChannel(n);
    }
    @Override public void onReceive(Context c, Intent in) {
        // After a restart the alarms are gone; one that came due while the phone was off fires at once.
        if (!"studio.picky.app.DUE".equals(in.getAction())) { set(c, list(c)); return; }
        String id = String.valueOf(in.getStringExtra("id")), to = in.getStringExtra("to");
        synchronized (Remind.class) { JSONArray l = list(c), keep = new JSONArray(); for (int i = 0; i < l.length(); i++) if (!id.equals(l.optJSONObject(i).optString("id"))) keep.put(l.optJSONObject(i)); prefs(c).edit().putString("list", keep.toString()).commit(); }
        channel(c);
        Intent open = new Intent(c, Main.class).setData(Uri.parse("picky:" + id)).putExtra("to", to).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        Notification n = new Notification.Builder(c, CHANNEL).setSmallIcon(R.drawable.bell).setColor(Color.parseColor("#141413")).setContentTitle(in.getStringExtra("head")).setContentText(in.getStringExtra("title"))
            .setAutoCancel(true).setCategory(Notification.CATEGORY_REMINDER).setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build();
        c.getSystemService(NotificationManager.class).notify(id, 1, n);
    }
}
