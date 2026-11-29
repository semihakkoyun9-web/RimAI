package com.rimai.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import androidx.core.app.NotificationCompat;
import androidx.webkit.WebViewAssetLoader;

public class RimAIOverlayService extends Service {
    public static volatile boolean isRunning = false;
    public static final String EXTRA_SIDE = "side";
    private static final String CHANNEL_ID = "rimai_overlay_channel";
    private static final int NOTIFICATION_ID = 7071;

    private WindowManager windowManager;
    private View handleView;
    private WindowManager.LayoutParams handleParams;
    private FrameLayout panelContainer;
    private WebView overlayWebView;
    private boolean panelVisible = false;
    private String edgeSide = "right";
    private final java.util.List<View> blockerBoxes = new java.util.ArrayList<>();

    @Override
    public void onCreate() {
        super.onCreate();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        createNotificationChannel();
        startForeground(NOTIFICATION_ID, buildNotification());
        isRunning = true;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (intent != null && intent.hasExtra(EXTRA_SIDE)) {
            edgeSide = "left".equals(intent.getStringExtra(EXTRA_SIDE)) ? "left" : "right";
        }
        if (handleView == null) {
            attachEdgeHandle();
        } else {
            updateHandleGravity();
        }
        return START_STICKY;
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }

    private void attachEdgeHandle() {
        FrameLayout container = new FrameLayout(this);
        View pill = new View(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(215, 14, 22, 38));
        bg.setStroke(dp(1), Color.argb(135, 125, 211, 252));
        bg.setCornerRadius(dp(12));
        pill.setBackground(bg);

        FrameLayout.LayoutParams pillLp = new FrameLayout.LayoutParams(dp(10), dp(78));
        pillLp.gravity = Gravity.CENTER;
        container.addView(pill, pillLp);
        container.setPadding(dp(8), dp(12), dp(8), dp(12));

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        handleParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT
        );
        handleParams.gravity = ("left".equals(edgeSide) ? Gravity.START : Gravity.END) | Gravity.TOP;
        handleParams.x = 0;
        handleParams.y = dp(240);

        container.setOnTouchListener(new View.OnTouchListener() {
            private int initialY;
            private float initialTouchY;
            private float initialTouchX;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        initialY = handleParams.y;
                        initialTouchY = event.getRawY();
                        initialTouchX = event.getRawX();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dy = event.getRawY() - initialTouchY;
                        float dx = event.getRawX() - initialTouchX;
                        if (Math.abs(dy) > dp(10)) {
                            moved = true;
                            handleParams.y = Math.max(dp(60), initialY + (int) dy);
                            windowManager.updateViewLayout(handleView, handleParams);
                        } else if (Math.abs(dx) > dp(26)) {
                            moved = true;
                            showOverlayPanel();
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            showOverlayPanel();
                        }
                        return true;
                }
                return false;
            }
        });

        handleView = container;
        windowManager.addView(handleView, handleParams);
    }

    private void updateHandleGravity() {
        if (handleView == null || handleParams == null) return;
        handleParams.gravity = ("left".equals(edgeSide) ? Gravity.START : Gravity.END) | Gravity.TOP;
        windowManager.updateViewLayout(handleView, handleParams);
    }

    private void showOverlayPanel() {
        if (panelVisible) return;
        panelVisible = true;
        if (handleView != null) {
            handleView.setVisibility(View.GONE);
        }

        if (panelContainer == null) {
            panelContainer = new FrameLayout(this);
            panelContainer.setBackgroundColor(Color.TRANSPARENT);

            overlayWebView = new WebView(this);
            overlayWebView.setBackgroundColor(Color.TRANSPARENT);
            WebSettings settings = overlayWebView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setAllowFileAccess(true);
            settings.setMediaPlaybackRequiresUserGesture(false);

            WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                    .addPathHandler("/", path -> {
                        String cleanPath = (path == null || path.isEmpty() || "/".equals(path))
                                ? "index.html"
                                : path;
                        try {
                            java.io.InputStream is = getAssets().open("public/" + cleanPath);
                            String mime = "application/octet-stream";
                            if (cleanPath.endsWith(".html")) mime = "text/html";
                            else if (cleanPath.endsWith(".js")) mime = "application/javascript";
                            else if (cleanPath.endsWith(".css")) mime = "text/css";
                            else if (cleanPath.endsWith(".svg")) mime = "image/svg+xml";
                            else if (cleanPath.endsWith(".png")) mime = "image/png";
                            else if (cleanPath.endsWith(".json") || cleanPath.endsWith(".webmanifest")) mime = "application/json";
                            else if (cleanPath.endsWith(".wasm")) mime = "application/wasm";
                            return new WebResourceResponse(mime, "UTF-8", is);
                        } catch (Exception e) {
                            return null;
                        }
                    })
                    .build();

            overlayWebView.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    return assetLoader.shouldInterceptRequest(request.getUrl());
                }
            });

            overlayWebView.addJavascriptInterface(new OverlayBridge(), "RimAIOverlay");
            overlayWebView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
            overlayWebView.loadUrl("https://appassets.androidplatform.net/index.html?overlay=1&side=" + edgeSide);

            panelContainer.setOnTouchListener((v, event) -> {
                if (event.getAction() == MotionEvent.ACTION_OUTSIDE) {
                    hideOverlayPanel();
                    return true;
                }
                return false;
            });

            panelContainer.addView(overlayWebView, new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
            ));
        }

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        int panelWidth = Math.min(dp(376), (int) (dm.widthPixels * 0.86f));
        int panelHeight = (int) (dm.heightPixels * 0.86f);

        WindowManager.LayoutParams panelParams = new WindowManager.LayoutParams(
                panelWidth,
                panelHeight,
                type,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH
                        | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
                PixelFormat.TRANSLUCENT
        );
        panelParams.gravity = ("left".equals(edgeSide) ? Gravity.START : Gravity.END) | Gravity.CENTER_VERTICAL;
        panelParams.x = dp(8);
        panelParams.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;

        windowManager.addView(panelContainer, panelParams);
    }

    private void addFloatingBlockerBox() {
        FrameLayout box = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.argb(235, 6, 10, 20));
        bg.setStroke(dp(1), Color.argb(120, 255, 255, 255));
        bg.setCornerRadius(dp(16));
        box.setBackground(bg);

        android.widget.TextView closeBtn = new android.widget.TextView(this);
        closeBtn.setText("×");
        closeBtn.setTextColor(Color.WHITE);
        closeBtn.setTextSize(16);
        closeBtn.setGravity(Gravity.CENTER);
        closeBtn.setPadding(dp(10), dp(4), dp(10), dp(4));
        FrameLayout.LayoutParams closeLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
        );
        closeLp.gravity = Gravity.END | Gravity.TOP;
        box.addView(closeBtn, closeLp);

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                dp(260),
                dp(110),
                type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );
        lp.gravity = Gravity.CENTER_HORIZONTAL | Gravity.TOP;
        lp.y = dp(180) + (blockerBoxes.size() * dp(28));

        closeBtn.setOnClickListener(v -> {
            if (box.isAttachedToWindow()) {
                windowManager.removeView(box);
            }
            blockerBoxes.remove(box);
        });

        box.setOnTouchListener(new View.OnTouchListener() {
            private int startX, startY;
            private float touchX, touchY;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = lp.x;
                        startY = lp.y;
                        touchX = event.getRawX();
                        touchY = event.getRawY();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        lp.x = startX + (int) (event.getRawX() - touchX);
                        lp.y = startY + (int) (event.getRawY() - touchY);
                        windowManager.updateViewLayout(box, lp);
                        return true;
                }
                return false;
            }
        });

        blockerBoxes.add(box);
        windowManager.addView(box, lp);
        hideOverlayPanel();
    }

    private void clearAllBlockerBoxes() {
        for (View box : blockerBoxes) {
            if (box.isAttachedToWindow()) {
                windowManager.removeView(box);
            }
        }
        blockerBoxes.clear();
    }

    private void hideOverlayPanel() {
        if (!panelVisible) return;
        panelVisible = false;
        if (panelContainer != null && panelContainer.isAttachedToWindow()) {
            windowManager.removeView(panelContainer);
        }
        if (handleView != null) {
            handleView.setVisibility(View.VISIBLE);
        }
    }

    private class OverlayBridge {
        @JavascriptInterface
        public void hidePanel() {
            if (panelContainer != null) {
                panelContainer.post(() -> hideOverlayPanel());
            }
        }

        @JavascriptInterface
        public void addBlockerBox() {
            if (panelContainer != null) {
                panelContainer.post(() -> addFloatingBlockerBox());
            }
        }

        @JavascriptInterface
        public void clearBlockerBoxes() {
            if (panelContainer != null) {
                panelContainer.post(() -> clearAllBlockerBoxes());
            }
        }
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "RimAI Kenar Çubuğu",
                    NotificationManager.IMPORTANCE_MIN
            );
            channel.setDescription("RimAI sistem kenar çubuğu aktif");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) {
                nm.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent pi = PendingIntent.getActivity(
                this,
                0,
                openIntent,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("RimAI Kenar Çubuğu Aktif")
                .setContentText("Herhangi bir uygulamanın kenarından çekerek RimAI'yi aç.")
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setOngoing(true)
                .setContentIntent(pi)
                .build();
    }

    @Override
    public void onDestroy() {
        isRunning = false;
        clearAllBlockerBoxes();
        if (panelContainer != null && panelContainer.isAttachedToWindow()) {
            windowManager.removeView(panelContainer);
        }
        if (overlayWebView != null) {
            overlayWebView.destroy();
            overlayWebView = null;
        }
        if (handleView != null && handleView.isAttachedToWindow()) {
            windowManager.removeView(handleView);
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
