package fr.pnicolas57.gruppetto;

import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * « Ouvrir avec Gruppetto » : lit le fichier de parcours (GPX, TCX) reçu d'une autre appli et le transmet
 * à l'appli web, qui l'analyse et affiche l'aperçu d'import.
 */
@CapacitorPlugin(name = "IncomingFile")
public class IncomingFilePlugin extends Plugin {

    /** Au-delà, ce n'est sûrement pas un parcours (un GPX de 400 km pèse rarement plus de 15 Mo). */
    private static final int MAX_BYTES = 25 * 1024 * 1024;

    private static JSObject pending;
    private static IncomingFilePlugin instance;

    @Override
    public void load() {
        instance = this;
    }

    /** Fichier reçu avant que l'appli web ne soit prête : elle le récupère au démarrage. */
    @PluginMethod
    public void take(PluginCall call) {
        JSObject result = new JSObject();
        result.put("file", pending);
        pending = null;
        call.resolve(result);
    }

    /** Appelé par MainActivity pour chaque intent reçu (démarrage ou appli déjà ouverte). */
    static void handleIntent(Context context, Intent intent) {
        if (intent == null) return;
        Uri uri = null;
        String action = intent.getAction();
        if (Intent.ACTION_VIEW.equals(action)) {
            uri = intent.getData();
        } else if (Intent.ACTION_SEND.equals(action)) {
            uri = streamExtra(intent);
        }
        if (uri == null) return;
        JSObject file = read(context, uri);
        if (file == null) return;
        if (instance != null && instance.hasListeners("file")) {
            instance.notifyListeners("file", file);
        } else {
            pending = file;
        }
    }

    @SuppressWarnings("deprecation")
    private static Uri streamExtra(Intent intent) {
        if (Build.VERSION.SDK_INT >= 33) {
            return intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri.class);
        }
        return intent.getParcelableExtra(Intent.EXTRA_STREAM);
    }

    private static JSObject read(Context context, Uri uri) {
        ContentResolver resolver = context.getContentResolver();
        String name = displayName(resolver, uri);
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[64 * 1024];
            int n;
            while ((n = in.read(buffer)) != -1) {
                out.write(buffer, 0, n);
                if (out.size() > MAX_BYTES) return null;
            }
            JSObject file = new JSObject();
            file.put("name", name);
            // En base64 : les fichiers FIT sont binaires (l'appli reconnaît le format au contenu).
            file.put("data", Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP));
            return file;
        } catch (Exception e) {
            return null;
        }
    }

    private static String displayName(ContentResolver resolver, Uri uri) {
        if ("content".equals(uri.getScheme())) {
            try (Cursor c = resolver.query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String n = c.getString(0);
                    if (n != null) return n;
                }
            } catch (Exception ignored) {
                // nom indisponible : on prend la fin du chemin
            }
        }
        String last = uri.getLastPathSegment();
        return last != null ? last : "circuit.gpx";
    }
}
