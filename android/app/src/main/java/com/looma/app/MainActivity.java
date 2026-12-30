package com.looma.app;

import android.content.Context;
import android.media.AudioManager;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LoomaAuthPlugin.class);
        super.onCreate(savedInstanceState);

        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                WebSettings settings = getBridge().getWebView().getSettings();
                settings.setMediaPlaybackRequiresUserGesture(false);
            }
        } catch (Exception ignored) {
            // Keep default WebView settings if unavailable
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int action = event.getAction();
        int keyCode = event.getKeyCode();
        boolean handled = super.dispatchKeyEvent(event);

        if (
            action == KeyEvent.ACTION_DOWN &&
            (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)
        ) {
            notifyWebHardwareVolume(keyCode == KeyEvent.KEYCODE_VOLUME_UP ? "up" : "down");
        }

        return handled;
    }

    private void notifyWebHardwareVolume(final String direction) {
        try {
            if (getBridge() == null || getBridge().getWebView() == null) {
                return;
            }
            final WebView webView = getBridge().getWebView();
            final String safeDirection = "up".equals(direction) ? "up" : "down";

            // Wait briefly so AudioManager reflects the post-press STREAM_MUSIC level
            webView.postDelayed(
                () -> {
                    try {
                        AudioManager audioManager = (AudioManager) getSystemService(
                            Context.AUDIO_SERVICE
                        );
                        int volume = audioManager != null
                            ? audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
                            : ("up".equals(safeDirection) ? 1 : 0);
                        int maxVolume = audioManager != null
                            ? audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                            : 15;
                        boolean muted = "down".equals(safeDirection) && volume <= 0;

                        String js =
                            "window.dispatchEvent(new CustomEvent('looma:hardware-volume', { detail: { action: '" +
                            safeDirection +
                            "', volume: " +
                            volume +
                            ", maxVolume: " +
                            maxVolume +
                            ", muted: " +
                            muted +
                            " } }));";
                        webView.evaluateJavascript(js, null);
                    } catch (Exception ignored) {
                        // Ignore JS bridge errors while WebView is paused or torn down
                    }
                },
                40L
            );
        } catch (Exception ignored) {
            // Ignore errors during activity lifecycle transitions
        }
    }
}
