package app.dway.studyforfun;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabsCallback;

import java.io.PrintWriter;
import java.io.StringWriter;

/**
 * The app's launcher: the library's TWA launcher, with two changes for the closed test.
 * 1. Chrome's quality check ("quality_enforcement.crash") never crashes the app – the reason is logged and shown
 *    in a toast (a tester's screenshot tells us what Chrome didn't like).
 * 2. A black box: an uncaught crash is kept (its first lines) and shown once on the next launch.
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final String TAG = "SFF-TWA";
    private static final String PREFS = "sff_crash", KEY = "last";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        keepCrashes(getApplicationContext());
        showLastCrash(getApplicationContext());
        super.onCreate(savedInstanceState);
    }

    @Override
    protected CustomTabsCallback getCustomTabsCallback() {
        return new CustomTabsCallback() {
            @Override
            public Bundle extraCallbackWithResult(String callbackName, Bundle args) {
                if ("quality_enforcement.crash".equals(callbackName)) {
                    final String why = args == null ? "" : String.valueOf(args.getString("crash_reason"));
                    Log.w(TAG, "Chrome quality check: " + why);
                    final Context c = getApplicationContext();
                    new Handler(Looper.getMainLooper()).post(() ->
                            Toast.makeText(c, "Study for fun (Chrome): " + why, Toast.LENGTH_LONG).show());
                    Bundle ok = new Bundle();
                    ok.putBoolean("success", true);
                    return ok;
                }
                return Bundle.EMPTY;
            }
        };
    }

    private static void keepCrashes(final Context c) {
        final Thread.UncaughtExceptionHandler prev = Thread.getDefaultUncaughtExceptionHandler();
        if (prev instanceof Keeper) return;
        Thread.setDefaultUncaughtExceptionHandler(new Keeper(c, prev));
    }

    private static void showLastCrash(Context c) {
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            String last = p.getString(KEY, null);
            if (last == null) return;
            p.edit().remove(KEY).commit();
            Toast.makeText(c, "Study for fun – last crash:\n" + last, Toast.LENGTH_LONG).show();
        } catch (Throwable ignored) { }
    }

    private static final class Keeper implements Thread.UncaughtExceptionHandler {
        private final Context c;
        private final Thread.UncaughtExceptionHandler prev;
        Keeper(Context c, Thread.UncaughtExceptionHandler prev) { this.c = c; this.prev = prev; }
        @Override
        public void uncaughtException(Thread t, Throwable e) {
            try {
                StringWriter w = new StringWriter();
                e.printStackTrace(new PrintWriter(w));
                String[] lines = w.toString().split("\n");
                StringBuilder s = new StringBuilder();
                for (int i = 0; i < Math.min(5, lines.length); i++) s.append(lines[i].trim()).append('\n');
                c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, s.toString()).commit();
                Log.e(TAG, "crash", e);
            } catch (Throwable ignored) { }
            if (prev != null) prev.uncaughtException(t, e);
        }
    }
}
