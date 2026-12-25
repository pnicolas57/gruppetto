package fr.pnicolas57.gruppetto;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Fermeture complète de l'application : retire Gruppetto des applis récentes puis arrête le processus,
 * ce qui coupe aussi toutes les connexions Bluetooth restées ouvertes.
 */
@CapacitorPlugin(name = "AppExit")
public class AppExitPlugin extends Plugin {

    @PluginMethod
    public void quit(PluginCall call) {
        call.resolve();
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            activity.finishAndRemoveTask();
            // Laisse à Android le temps de fermer la fenêtre, puis arrête le processus.
            new Handler(Looper.getMainLooper()).postDelayed(() -> System.exit(0), 300);
        });
    }
}
