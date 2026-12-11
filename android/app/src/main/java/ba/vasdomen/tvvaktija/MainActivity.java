package ba.vasdomen.tvvaktija;

import android.os.Bundle;
import android.view.KeyEvent;
import android.view.WindowManager;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Ekran uvijek upaljen
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    // Puni ekran (immersive): sakrij statusnu i navigacijsku traku
    private void hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.hide(WindowInsetsCompat.Type.systemBars());
        controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    // Back na daljinskom se prvo šalje React-u kao Escape: ako su otvorene postavke,
    // one ga "potroše" (preventDefault) i zatvore se. Ako ga niko ne potroši, korisnik je
    // na glavnom ekranu, pa Back izlazi iz aplikacije (kao Home: ostaje u pozadini).
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (event.getAction() == KeyEvent.ACTION_UP) {
                if (bridge == null || bridge.getWebView() == null) {
                    moveTaskToBack(true);
                } else {
                    bridge.getWebView().evaluateJavascript(
                            "(document.activeElement || document.body).dispatchEvent("
                                    + "new KeyboardEvent('keydown', {key: 'Escape', bubbles: true, cancelable: true}));",
                            (notHandled) -> {
                                if ("true".equals(notHandled)) moveTaskToBack(true);
                            });
                }
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
