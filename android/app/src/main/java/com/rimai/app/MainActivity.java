package com.rimai.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new RimAIHostBridge(), "RimAIHost");
        }
    }

    private class RimAIHostBridge {
        @JavascriptInterface
        public boolean isOverlaySupported() {
            return true;
        }

        @JavascriptInterface
        public boolean hasOverlayPermission() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
            return Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(MainActivity.this)) {
                Intent intent = new Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + getPackageName())
                );
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(intent);
            }
        }

        @JavascriptInterface
        public boolean startOverlay(String side) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(MainActivity.this)) {
                requestOverlayPermission();
                return false;
            }
            Intent serviceIntent = new Intent(MainActivity.this, RimAIOverlayService.class);
            serviceIntent.putExtra(RimAIOverlayService.EXTRA_SIDE, "left".equals(side) ? "left" : "right");
            ContextCompat.startForegroundService(MainActivity.this, serviceIntent);
            return true;
        }

        @JavascriptInterface
        public void stopOverlay() {
            stopService(new Intent(MainActivity.this, RimAIOverlayService.class));
        }

        @JavascriptInterface
        public boolean isOverlayRunning() {
            return RimAIOverlayService.isRunning;
        }
    }
}
