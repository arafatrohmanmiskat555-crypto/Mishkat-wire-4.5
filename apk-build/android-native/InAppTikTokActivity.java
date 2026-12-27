package com.miskatwire.chat;

import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatActivity;

import java.util.Locale;

/**
 * Full-screen in-app TikTok viewer inside MISKAT WIRE.
 * - Restricts in-WebView navigation to official https:// TikTok hosts (plus SSO sign-in hosts).
 * - Blocks unsafe schemes (javascript:, file:, content:, data:).
 * - Disables local file/content access for hardened WebView browsing.
 */
public class InAppTikTokActivity extends AppCompatActivity {
    public static final String EXTRA_URL = "tiktok_url";
    private static final String DEFAULT_TIKTOK_URL = "https://www.tiktok.com";

    private WebView webView;
    private ProgressBar progressBar;
    private FrameLayout fullscreenContainer;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;

    private static boolean isAllowedHost(String rawHost) {
        if (rawHost == null) return false;
        String host = rawHost.toLowerCase(Locale.US);
        return host.equals("tiktok.com")
                || host.endsWith(".tiktok.com")
                || host.endsWith(".tiktokv.com")
                || host.endsWith(".tiktokcdn.com")
                || host.endsWith(".byteoversea.com")
                || host.endsWith(".ibytedtos.com")
                || host.equals("accounts.google.com")
                || host.equals("www.facebook.com")
                || host.equals("m.facebook.com")
                || host.equals("appleid.apple.com");
    }

    private static String sanitizeInitialUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return DEFAULT_TIKTOK_URL;
        try {
            Uri uri = Uri.parse(rawUrl.trim());
            if ("https".equalsIgnoreCase(uri.getScheme()) && isAllowedHost(uri.getHost())) {
                return uri.toString();
            }
        } catch (Exception ignored) {
        }
        return DEFAULT_TIKTOK_URL;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                getResources().getDisplayMetrics()
        ));
    }

    private TextView buildToolbarButton(String label, int color, View.OnClickListener listener) {
        TextView btn = new TextView(this);
        btn.setText(label);
        btn.setTextColor(color);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        btn.setTypeface(null, Typeface.BOLD);
        btn.setPadding(dp(12), dp(8), dp(12), dp(8));
        btn.setGravity(Gravity.CENTER);
        btn.setOnClickListener(listener);
        return btn;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        final String startUrl = sanitizeInitialUrl(getIntent().getStringExtra(EXTRA_URL));

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#07051A"));

        // Top toolbar matching MISKAT WIRE dark cosmic theme
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(Color.parseColor("#0B0A1F"));
        bar.setPadding(dp(6), dp(6), dp(6), dp(6));
        bar.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(52)
        ));

        TextView backBtn = buildToolbarButton("‹ Back", Color.parseColor("#25F4EE"), v -> {
            if (webView != null && webView.canGoBack()) {
                webView.goBack();
            } else {
                finish();
            }
        });

        TextView titleView = new TextView(this);
        titleView.setText("TikTok • MISKAT WIRE");
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        titleView.setTypeface(null, Typeface.BOLD);
        titleView.setGravity(Gravity.CENTER);
        titleView.setLayoutParams(new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        TextView homeBtn = buildToolbarButton("Home", Color.parseColor("#CBD5E1"), v -> {
            if (webView != null) webView.loadUrl(DEFAULT_TIKTOK_URL);
        });

        TextView reloadBtn = buildToolbarButton("↻", Color.parseColor("#CBD5E1"), v -> {
            if (webView != null) webView.reload();
        });

        TextView shareBtn = buildToolbarButton("Share", Color.parseColor("#A78BFA"), v -> {
            String currentUrl = (webView != null && webView.getUrl() != null) ? webView.getUrl() : startUrl;
            try {
                Intent sendIntent = new Intent(Intent.ACTION_SEND);
                sendIntent.setType("text/plain");
                sendIntent.putExtra(Intent.EXTRA_TEXT, currentUrl);
                startActivity(Intent.createChooser(sendIntent, "Share TikTok link"));
            } catch (Exception ignored) {
            }
        });

        TextView closeBtn = buildToolbarButton("✕", Color.parseColor("#FB7185"), v -> finish());

        bar.addView(backBtn);
        bar.addView(titleView);
        bar.addView(homeBtn);
        bar.addView(reloadBtn);
        bar.addView(shareBtn);
        bar.addView(closeBtn);
        root.addView(bar);

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(3)
        ));
        root.addView(progressBar);

        webView = new WebView(this);
        webView.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
        ));
        webView.setBackgroundColor(Color.BLACK);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (progressBar == null) return;
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                }
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                if (fullscreenContainer != null) {
                    fullscreenContainer.addView(view, new FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                    ));
                    fullscreenContainer.setVisibility(View.VISIBLE);
                }
                if (webView != null) webView.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                if (fullscreenContainer != null) {
                    fullscreenContainer.removeView(customView);
                    fullscreenContainer.setVisibility(View.GONE);
                }
                customView = null;
                if (customViewCallback != null) {
                    customViewCallback.onCustomViewHidden();
                    customViewCallback = null;
                }
                if (webView != null) webView.setVisibility(View.VISIBLE);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return true;
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
                if (!"https".equals(scheme)) {
                    // Block javascript:, file:, content:, data:, intent:, and plain http://
                    return true;
                }
                if (isAllowedHost(uri.getHost())) {
                    return false;
                }
                // External https:// links open in system browser rather than inside the TikTok WebView
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        root.addView(webView);

        FrameLayout outer = new FrameLayout(this);
        outer.setBackgroundColor(Color.BLACK);
        outer.addView(root, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        fullscreenContainer = new FrameLayout(this);
        fullscreenContainer.setBackgroundColor(Color.BLACK);
        fullscreenContainer.setVisibility(View.GONE);
        outer.addView(fullscreenContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        setContentView(outer);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (customView != null && fullscreenContainer != null) {
                    fullscreenContainer.removeView(customView);
                    fullscreenContainer.setVisibility(View.GONE);
                    customView = null;
                    if (customViewCallback != null) {
                        customViewCallback.onCustomViewHidden();
                        customViewCallback = null;
                    }
                    if (webView != null) webView.setVisibility(View.VISIBLE);
                    return;
                }
                if (webView != null && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    finish();
                }
            }
        });

        webView.loadUrl(startUrl);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
