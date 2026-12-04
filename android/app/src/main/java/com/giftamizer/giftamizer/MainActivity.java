package com.giftamizer.giftamizer;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Android 17 (API 37) runtime permission; declared in src/debug/AndroidManifest.xml only
    private static final String ACCESS_LOCAL_NETWORK = "android.permission.ACCESS_LOCAL_NETWORK";

    private final ActivityResultLauncher<String> localNetworkPermission = registerForActivityResult(
        new ActivityResultContracts.RequestPermission(),
        granted -> {
            // requests made before the grant failed; load the app again so they're retried
            if (granted && getBridge() != null) getBridge().reload();
        }
    );

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // The page draws behind the status bar and gesture bar; the SystemBars plugin (insetsHandling: 'css')
        // measures their real size and hands it to the page as --safe-area-inset-* (see index.css).
        EdgeToEdge.enable(this);
        requestLocalNetworkForDebug();
    }

    // Debug builds point at a dev backend on the LAN, which the WebView blocks
    // (net::ERR_LOCAL_NETWORK_PERMISSION_MISSING) until this permission is granted.
    private void requestLocalNetworkForDebug() {
        boolean debuggable = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (!debuggable || Build.VERSION.SDK_INT < 37) return;
        if (checkSelfPermission(ACCESS_LOCAL_NETWORK) == PackageManager.PERMISSION_GRANTED) return;
        localNetworkPermission.launch(ACCESS_LOCAL_NETWORK);
    }
}
