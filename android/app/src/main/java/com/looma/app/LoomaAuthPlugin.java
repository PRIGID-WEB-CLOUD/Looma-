package com.looma.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.util.Size;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import androidx.annotation.NonNull;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;
import com.google.firebase.auth.AuthCredential;
import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseUser;
import com.google.firebase.auth.GoogleAuthProvider;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@CapacitorPlugin(
    name = "LoomaAuth",
    permissions = {
        @Permission(
            alias = "microphone",
            strings = {
                Manifest.permission.RECORD_AUDIO,
                Manifest.permission.MODIFY_AUDIO_SETTINGS
            }
        ),
        @Permission(
            alias = "camera",
            strings = { Manifest.permission.CAMERA }
        ),
        @Permission(
            alias = "location",
            strings = {
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION
            }
        ),
        @Permission(
            alias = "notifications",
            strings = { "android.permission.POST_NOTIFICATIONS" }
        ),
        @Permission(
            alias = "media",
            strings = {
                "android.permission.READ_MEDIA_IMAGES",
                "android.permission.READ_MEDIA_VIDEO",
                "android.permission.READ_MEDIA_AUDIO"
            }
        ),
        @Permission(
            alias = "mediaLegacy",
            strings = {
                Manifest.permission.READ_EXTERNAL_STORAGE
            }
        )
    }
)
public class LoomaAuthPlugin extends Plugin {

    private static final String CALLBACK_SCHEME = "com.looma.app";
    private static final String CALLBACK_HOST = "auth-callback";
    private String pendingCallbackUrl = null;
    private WebViewListener safeAreaWebViewListener = null;

    @Override
    public void load() {
        super.load();
        if (safeAreaWebViewListener == null && getBridge() != null) {
            safeAreaWebViewListener = new WebViewListener() {
                @Override
                public void onPageCommitVisible(WebView view, String url) {
                    super.onPageCommitVisible(view, url);
                    syncSafeAreaInsetsToWebView(null);
                }

                @Override
                public void onPageLoaded(WebView view) {
                    super.onPageLoaded(view);
                    syncSafeAreaInsetsToWebView(null);
                }
            };
            getBridge().addWebViewListener(safeAreaWebViewListener);
        }

        Activity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> {
                try {
                    View decorView = activity.getWindow().getDecorView();
                    decorView.addOnLayoutChangeListener(
                        (v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
                            syncSafeAreaInsetsToWebView(null);
                        }
                    );
                    decorView.post(() -> syncSafeAreaInsetsToWebView(null));
                } catch (Exception ignored) {
                    // Best-effort layout listener attachment
                }
            });
        }
    }

    @PluginMethod
    public void configureSystemBars(PluginCall call) {
        final Boolean overlayOption = call.getBoolean("overlaysWebView");
        final String style = call.getString("style", "DEFAULT");
        final String backgroundColor = call.getString("backgroundColor");
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Android activity is not available.");
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                Window window = activity.getWindow();
                View decorView = window.getDecorView();
                WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decorView);
                if (controller != null) {
                    controller.show(WindowInsetsCompat.Type.systemBars());
                    if ("DARK".equalsIgnoreCase(style)) {
                        controller.setAppearanceLightStatusBars(false);
                        controller.setAppearanceLightNavigationBars(false);
                    } else if ("LIGHT".equalsIgnoreCase(style)) {
                        controller.setAppearanceLightStatusBars(true);
                        controller.setAppearanceLightNavigationBars(true);
                    }
                }

                if (backgroundColor != null && !backgroundColor.trim().isEmpty()) {
                    try {
                        int parsedColor = Color.parseColor(backgroundColor.trim());
                        window.setStatusBarColor(parsedColor);
                        window.setNavigationBarColor(parsedColor);
                        decorView.setBackgroundColor(parsedColor);
                        if (getBridge() != null && getBridge().getWebView() != null) {
                            getBridge().getWebView().setBackgroundColor(parsedColor);
                        }
                    } catch (IllegalArgumentException ignored) {
                        // Ignore invalid color string
                    }
                }

                JSObject result = syncSafeAreaInsetsToWebView(overlayOption);
                if (backgroundColor != null) {
                    result.put("backgroundColor", backgroundColor);
                }
                call.resolve(result);
            } catch (Exception ex) {
                call.reject("Unable to configure Android system bars.", ex);
            }
        });
    }

    private int getAndroidSystemDimenPx(Activity activity, String resourceName) {
        try {
            int resourceId = activity.getResources().getIdentifier(resourceName, "dimen", "android");
            if (resourceId > 0) {
                return activity.getResources().getDimensionPixelSize(resourceId);
            }
        } catch (Exception ignored) {
            // Ignore resource lookup failure
        }
        return 0;
    }

    private JSObject syncSafeAreaInsetsToWebView(Boolean forceOverlaysWebView) {
        JSObject result = new JSObject();
        Activity activity = getActivity();
        if (activity == null || getBridge() == null || getBridge().getWebView() == null) {
            result.put("top", 0);
            result.put("right", 0);
            result.put("bottom", 0);
            result.put("left", 0);
            result.put("overlaysWebView", true);
            return result;
        }

        View decorView = activity.getWindow().getDecorView();
        WindowInsetsCompat rootInsets = ViewCompat.getRootWindowInsets(decorView);
        int topPx = 0;
        int rightPx = 0;
        int bottomPx = 0;
        int leftPx = 0;

        if (rootInsets != null) {
            Insets systemBarsInsets = rootInsets.getInsetsIgnoringVisibility(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            topPx = systemBarsInsets.top;
            rightPx = systemBarsInsets.right;
            bottomPx = systemBarsInsets.bottom;
            leftPx = systemBarsInsets.left;
        }

        if (topPx <= 0) {
            topPx = getAndroidSystemDimenPx(activity, "status_bar_height");
        }
        if (bottomPx <= 0) {
            bottomPx = getAndroidSystemDimenPx(activity, "navigation_bar_height");
        }

        float density = activity.getResources().getDisplayMetrics().density;
        if (density <= 0f) {
            density = 1f;
        }

        if (forceOverlaysWebView != null && !forceOverlaysWebView) {
            decorView.setPadding(leftPx, topPx, rightPx, bottomPx);
        }

        boolean nativePadded = decorView.getPaddingTop() > 0 || decorView.getPaddingBottom() > 0;
        int topCssPx = nativePadded ? 0 : Math.round(topPx / density);
        int rightCssPx = nativePadded ? 0 : Math.round(rightPx / density);
        int bottomCssPx = nativePadded ? 0 : Math.round(bottomPx / density);
        int leftCssPx = nativePadded ? 0 : Math.round(leftPx / density);

        String script = String.format(
            Locale.US,
            "try{var r=document.documentElement.style;" +
            "r.setProperty('--safe-area-inset-top','%dpx');" +
            "r.setProperty('--safe-area-inset-right','%dpx');" +
            "r.setProperty('--safe-area-inset-bottom','%dpx');" +
            "r.setProperty('--safe-area-inset-left','%dpx');" +
            "}catch(e){}",
            topCssPx,
            rightCssPx,
            bottomCssPx,
            leftCssPx
        );
        getBridge().getWebView().evaluateJavascript(script, null);

        result.put("top", topCssPx);
        result.put("right", rightCssPx);
        result.put("bottom", bottomCssPx);
        result.put("left", leftCssPx);
        result.put("overlaysWebView", !nativePadded);
        return result;
    }

    private String resolveDefaultWebClientId(Context context) {
        if (context == null) return null;
        try {
            int resId = context
                .getResources()
                .getIdentifier("default_web_client_id", "string", context.getPackageName());
            if (resId == 0) return null;
            String value = context.getString(resId);
            if (value == null) return null;
            String trimmed = value.trim();
            return trimmed.isEmpty() ? null : trimmed;
        } catch (Exception ignored) {
            return null;
        }
    }

    private String getAppSigningSha1(Context context) {
        if (context == null) return null;
        try {
            PackageManager pm = context.getPackageManager();
            String pkg = context.getPackageName();
            Signature[] signatures = null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNING_CERTIFICATES);
                SigningInfo signingInfo = info != null ? info.signingInfo : null;
                if (signingInfo != null) {
                    signatures = signingInfo.hasMultipleSigners()
                        ? signingInfo.getApkContentsSigners()
                        : signingInfo.getSigningCertificateHistory();
                }
            } else {
                @SuppressWarnings("deprecation")
                PackageInfo info = pm.getPackageInfo(pkg, PackageManager.GET_SIGNATURES);
                if (info != null) {
                    signatures = info.signatures;
                }
            }
            if (signatures == null || signatures.length == 0 || signatures[0] == null) {
                return null;
            }
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] digest = md.digest(signatures[0].toByteArray());
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < digest.length; i++) {
                if (i > 0) sb.append(':');
                sb.append(String.format(Locale.US, "%02X", digest[i] & 0xFF));
            }
            return sb.toString();
        } catch (Exception ignored) {
            return null;
        }
    }

    @PluginMethod
    public void getFirebaseSdkInfo(PluginCall call) {
        Context context = getContext();
        JSObject ret = new JSObject();
        ret.put("platform", "android");
        ret.put("sdk", "android-native");
        ret.put("nativeFirebaseAuth", true);
        ret.put("hasWebClientId", resolveDefaultWebClientId(context) != null);
        ret.put("signingSha1", getAppSigningSha1(context));
        String signedInUid = null;
        try {
            FirebaseUser currentUser = FirebaseAuth.getInstance().getCurrentUser();
            if (currentUser != null) {
                signedInUid = currentUser.getUid();
            }
        } catch (Exception ignored) {
            // FirebaseAuth may not be initialized if google-services.json was absent
        }
        ret.put("signedInUid", signedInUid);
        call.resolve(ret);
    }

    @PluginMethod
    public void signInWithGoogleNative(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Android activity is not available.");
            return;
        }

        String serverClientId = resolveDefaultWebClientId(activity);
        if (serverClientId == null) {
            call.reject(
                "Missing default_web_client_id from google-services.json. Add the Android app SHA-1/SHA-256 fingerprint in Firebase Console and rebuild with the updated google-services.json."
            );
            return;
        }

        GetSignInWithGoogleOption googleSignInOption = new GetSignInWithGoogleOption.Builder(
            serverClientId
        ).build();

        GetCredentialRequest request = new GetCredentialRequest.Builder()
            .addCredentialOption(googleSignInOption)
            .build();

        CredentialManager credentialManager = CredentialManager.create(activity);
        CancellationSignal cancellationSignal = new CancellationSignal();
        final long startedAtMs = SystemClock.elapsedRealtime();

        credentialManager.getCredentialAsync(
            activity,
            request,
            cancellationSignal,
            ContextCompat.getMainExecutor(activity),
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse result) {
                    if (result == null || result.getCredential() == null) {
                        call.reject("Native Google Sign-In returned no credential.");
                        return;
                    }

                    Credential credential = result.getCredential();
                    if (
                        !(credential instanceof CustomCredential) ||
                        !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(
                            credential.getType()
                        )
                    ) {
                        call.reject("Unexpected credential type returned by Android Credential Manager.");
                        return;
                    }

                    final GoogleIdTokenCredential googleIdTokenCredential;
                    try {
                        googleIdTokenCredential = GoogleIdTokenCredential.createFrom(
                            credential.getData()
                        );
                    } catch (Exception ex) {
                        call.reject("Unable to parse Google ID token credential.", ex);
                        return;
                    }

                    final String idToken = googleIdTokenCredential.getIdToken();
                    if (idToken == null || idToken.trim().isEmpty()) {
                        call.reject("Google Sign-In did not provide an ID token.");
                        return;
                    }

                    try {
                        AuthCredential firebaseCredential = GoogleAuthProvider.getCredential(
                            idToken,
                            null
                        );
                        FirebaseAuth.getInstance()
                            .signInWithCredential(firebaseCredential)
                            .addOnSuccessListener(
                                activity,
                                authResult -> {
                                    FirebaseUser firebaseUser = authResult != null
                                        ? authResult.getUser()
                                        : FirebaseAuth.getInstance().getCurrentUser();
                                    JSObject ret = new JSObject();
                                    ret.put("idToken", idToken);
                                    ret.put("sdk", "android-native");
                                    if (firebaseUser != null) {
                                        ret.put("uid", firebaseUser.getUid());
                                        ret.put("email", firebaseUser.getEmail());
                                        ret.put("displayName", firebaseUser.getDisplayName());
                                        ret.put(
                                            "photoUrl",
                                            firebaseUser.getPhotoUrl() != null
                                                ? firebaseUser.getPhotoUrl().toString()
                                                : null
                                        );
                                    }
                                    call.resolve(ret);
                                }
                            )
                            .addOnFailureListener(
                                activity,
                                ex -> {
                                    String msg =
                                        ex != null && ex.getMessage() != null
                                            ? ex.getMessage()
                                            : "Native Firebase Google authentication failed.";
                                    call.reject(msg, ex);
                                }
                            );
                    } catch (Exception ex) {
                        call.reject("Unable to sign in to Firebase Android Auth SDK.", ex);
                    }
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    String rawMessage = e.getMessage() != null ? e.getMessage().trim() : "";
                    String lower = rawMessage.toLowerCase(Locale.US);
                    String sha1 = getAppSigningSha1(activity);
                    long elapsedMs = SystemClock.elapsedRealtime() - startedAtMs;

                    boolean looksLikeConfigError =
                        lower.contains("28444") ||
                        lower.contains("developer_error") ||
                        lower.contains("developer console") ||
                        lower.contains("reauth failed") ||
                        lower.contains("calling uid") ||
                        lower.contains("not allowed") ||
                        lower.contains("unauthorized") ||
                        lower.contains("client_id") ||
                        lower.contains("signature");

                    if (looksLikeConfigError) {
                        String shaHint = sha1 != null ? " (APK SHA-1: " + sha1 + ")" : "";
                        call.reject(
                            "Google Sign-In configuration error" + shaHint + ": " + rawMessage,
                            e
                        );
                        return;
                    }

                    if (e instanceof GetCredentialCancellationException) {
                        if (elapsedMs < 1000L && sha1 != null) {
                            call.reject(
                                "Google Sign-In was aborted immediately by Google Play Services (APK SHA-1: " +
                                sha1 +
                                "). Add this SHA-1 fingerprint to your Android app in Firebase Console and try again.",
                                e
                            );
                            return;
                        }
                        call.reject("Google sign-in was cancelled.", e);
                        return;
                    }
                    if (e instanceof NoCredentialException) {
                        call.reject(
                            "NoCredentialException: No Google account was found on this device.",
                            e
                        );
                        return;
                    }
                    String shaHint = sha1 != null ? " (APK SHA-1: " + sha1 + ")" : "";
                    call.reject(
                        !rawMessage.isEmpty()
                            ? rawMessage + shaHint
                            : "Unable to complete native Google Sign-In." + shaHint,
                        e
                    );
                }
            }
        );
    }

    @PluginMethod
    public void signOutNative(PluginCall call) {
        try {
            FirebaseAuth.getInstance().signOut();
        } catch (Exception ignored) {
            // Ignore if native FirebaseAuth had no active session
        }

        Context context = getContext();
        if (context == null) {
            JSObject ret = new JSObject();
            ret.put("signedOut", true);
            call.resolve(ret);
            return;
        }

        try {
            CredentialManager credentialManager = CredentialManager.create(context);
            credentialManager.clearCredentialStateAsync(
                new ClearCredentialStateRequest(),
                null,
                ContextCompat.getMainExecutor(context),
                new CredentialManagerCallback<Void, ClearCredentialException>() {
                    @Override
                    public void onResult(Void result) {
                        JSObject ret = new JSObject();
                        ret.put("signedOut", true);
                        call.resolve(ret);
                    }

                    @Override
                    public void onError(@NonNull ClearCredentialException e) {
                        JSObject ret = new JSObject();
                        ret.put("signedOut", true);
                        call.resolve(ret);
                    }
                }
            );
        } catch (Exception ignored) {
            JSObject ret = new JSObject();
            ret.put("signedOut", true);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openAuthBrowser(PluginCall call) {
        String url = call.getString("url");
        if (url == null || !url.startsWith("https://")) {
            call.reject("A valid https:// authentication URL is required.");
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Android activity is not available.");
            return;
        }

        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            activity.startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject("Unable to launch browser for sign-in.", ex);
        }
    }

    @PluginMethod
    public void getPendingCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("url", pendingCallbackUrl);
        pendingCallbackUrl = null;
        call.resolve(ret);
    }

    private static final String PREFS_NAME = "LoomaPermissionsPrefs";
    private static final String CALL_CHANNEL_ID = "looma_incoming_calls_high";
    private static final int CALL_NOTIFICATION_ID = 9412;

    private String normalizeInternalAlias(String requestedAlias) {
        if ("media".equals(requestedAlias)) {
            return Build.VERSION.SDK_INT >= 33 ? "media" : "mediaLegacy";
        }
        return requestedAlias;
    }

    private String[] getManifestStringsForAlias(String requestedAlias) {
        if ("microphone".equals(requestedAlias)) {
            return new String[] { Manifest.permission.RECORD_AUDIO };
        }
        if ("camera".equals(requestedAlias)) {
            return new String[] { Manifest.permission.CAMERA };
        }
        if ("location".equals(requestedAlias)) {
            return new String[] {
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            };
        }
        if ("notifications".equals(requestedAlias)) {
            return Build.VERSION.SDK_INT >= 33
                ? new String[] { "android.permission.POST_NOTIFICATIONS" }
                : new String[0];
        }
        if ("media".equals(requestedAlias)) {
            if (Build.VERSION.SDK_INT >= 33) {
                return new String[] {
                    "android.permission.READ_MEDIA_IMAGES",
                    "android.permission.READ_MEDIA_VIDEO",
                    "android.permission.READ_MEDIA_AUDIO"
                };
            }
            return new String[] { Manifest.permission.READ_EXTERNAL_STORAGE };
        }
        return new String[0];
    }

    private void markPermissionRequested(String requestedAlias) {
        Activity activity = getActivity();
        if (activity == null) return;
        SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean("requested_" + requestedAlias, true).apply();
    }

    private boolean wasPermissionRequestedBefore(String requestedAlias) {
        Activity activity = getActivity();
        if (activity == null) return false;
        SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean("requested_" + requestedAlias, false);
    }

    private String evaluateAliasStatus(String requestedAlias, boolean afterRequest) {
        if ("notifications".equals(requestedAlias) && Build.VERSION.SDK_INT < 33) {
            return "granted";
        }
        String internalAlias = normalizeInternalAlias(requestedAlias);
        PermissionState state = getPermissionState(internalAlias);
        if (state == PermissionState.GRANTED) {
            return "granted";
        }
        Activity activity = getActivity();
        if (activity != null) {
            String[] perms = getManifestStringsForAlias(requestedAlias);
            boolean rationaleShown = false;
            for (String perm : perms) {
                if (ActivityCompat.shouldShowRequestPermissionRationale(activity, perm)) {
                    rationaleShown = true;
                    break;
                }
            }
            if (rationaleShown) {
                return "denied";
            }
            if (afterRequest || wasPermissionRequestedBefore(requestedAlias)) {
                return "blocked";
            }
        }
        return "denied";
    }

    @PluginMethod
    public void checkPermissionsState(PluginCall call) {
        resolvePermissionStates(call, false);
    }

    @PluginMethod
    public void ensurePermissions(PluginCall call) {
        JSArray requested = call.getArray("permissions");
        List<String> internalAliasesToRequest = new ArrayList<>();

        if (requested != null) {
            try {
                List<String> rawList = requested.toList();
                for (Object item : rawList) {
                    if (!(item instanceof String)) continue;
                    String alias = ((String) item).trim().toLowerCase();
                    if ("notifications".equals(alias) && Build.VERSION.SDK_INT < 33) {
                        continue;
                    }
                    if (
                        "microphone".equals(alias) ||
                        "camera".equals(alias) ||
                        "location".equals(alias) ||
                        "notifications".equals(alias) ||
                        "media".equals(alias)
                    ) {
                        String internalAlias = normalizeInternalAlias(alias);
                        if (getPermissionState(internalAlias) != PermissionState.GRANTED) {
                            markPermissionRequested(alias);
                            internalAliasesToRequest.add(internalAlias);
                        }
                    }
                }
            } catch (Exception ignored) {
                // Fall through to current state report
            }
        }

        if (internalAliasesToRequest.isEmpty()) {
            resolvePermissionStates(call, false);
            return;
        }

        requestPermissionForAliases(
            internalAliasesToRequest.toArray(new String[0]),
            call,
            "handlePermissionsResult"
        );
    }

    @PermissionCallback
    private void handlePermissionsResult(PluginCall call) {
        resolvePermissionStates(call, true);
    }

    private void resolvePermissionStates(PluginCall call, boolean afterRequest) {
        JSObject ret = new JSObject();
        String[] publicAliases = new String[] {
            "microphone",
            "camera",
            "location",
            "notifications",
            "media"
        };
        for (String alias : publicAliases) {
            ret.put(alias, evaluateAliasStatus(alias, afterRequest));
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void showIncomingCallNotification(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Android context unavailable");
            return;
        }
        String callerName = call.getString("callerName", "Looma Caller");
        String callType = call.getString("callType", "Voice call");
        String callId = call.getString("callId", "");

        try {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager == null) {
                call.reject("NotificationManager unavailable");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                NotificationChannel channel = new NotificationChannel(
                    CALL_CHANNEL_ID,
                    "Incoming Calls",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("High-priority notifications for incoming Looma calls");
                channel.enableVibration(true);
                Uri ringtoneUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
                AudioAttributes audioAttributes = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                channel.setSound(ringtoneUri, audioAttributes);
                manager.createNotificationChannel(channel);
            }

            Intent launchIntent = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            if (launchIntent == null) {
                launchIntent = new Intent(context, MainActivity.class);
            }
            launchIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            launchIntent.putExtra("callId", callId);

            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(context, 0, launchIntent, pendingFlags);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CALL_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.sym_action_call)
                .setContentTitle(callerName)
                .setContentText("Incoming " + callType + " on Looma")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setAutoCancel(true)
                .setOngoing(true)
                .setContentIntent(pendingIntent)
                .setFullScreenIntent(pendingIntent, true);

            manager.notify(CALL_NOTIFICATION_ID, builder.build());
            call.resolve();
        } catch (Exception ex) {
            call.reject("Failed to show incoming call notification", ex);
        }
    }

    @PluginMethod
    public void cancelIncomingCallNotification(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) {
                manager.cancel(CALL_NOTIFICATION_ID);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void startPodcastAudioService(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Android context unavailable");
            return;
        }
        try {
            Intent serviceIntent = new Intent(context, PodcastAudioForegroundService.class);
            serviceIntent.setAction(PodcastAudioForegroundService.ACTION_START_OR_UPDATE);
            serviceIntent.putExtra(
                PodcastAudioForegroundService.EXTRA_ROOM_TITLE,
                call.getString("roomTitle", "Live Audio Room")
            );
            serviceIntent.putExtra(
                PodcastAudioForegroundService.EXTRA_HOST_NAME,
                call.getString("hostName", "")
            );
            serviceIntent.putExtra(
                PodcastAudioForegroundService.EXTRA_IS_SPEAKER,
                Boolean.TRUE.equals(call.getBoolean("isSpeaker", false))
            );
            serviceIntent.putExtra(
                PodcastAudioForegroundService.EXTRA_IS_MUTED,
                Boolean.TRUE.equals(call.getBoolean("isMuted", true))
            );
            serviceIntent.putExtra(
                PodcastAudioForegroundService.EXTRA_AUDIO_ROUTE,
                call.getString("audioRoute", "speaker")
            );
            ContextCompat.startForegroundService(context, serviceIntent);
            JSObject ret = new JSObject();
            ret.put("active", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Unable to start background audio service.", ex);
        }
    }

    @PluginMethod
    public void updatePodcastAudioService(PluginCall call) {
        startPodcastAudioService(call);
    }

    @PluginMethod
    public void stopPodcastAudioService(PluginCall call) {
        Context context = getContext();
        if (context != null) {
            try {
                Intent stopIntent = new Intent(context, PodcastAudioForegroundService.class);
                stopIntent.setAction(PodcastAudioForegroundService.ACTION_STOP);
                context.stopService(stopIntent);
                PodcastAudioForegroundService.resetAudioRoute(context);
            } catch (Exception ignored) {
                // Best-effort service stop
            }
        }
        JSObject ret = new JSObject();
        ret.put("active", false);
        call.resolve(ret);
    }

    @PluginMethod
    public void setPodcastAudioRoute(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Android context unavailable");
            return;
        }
        String rawRoute = call.getString("route", "speaker");
        String normalizedRoute = "earpiece".equalsIgnoreCase(rawRoute) ? "earpiece" : "speaker";
        boolean applied = PodcastAudioForegroundService.applyAudioRoute(context, normalizedRoute);
        JSObject ret = new JSObject();
        ret.put("route", normalizedRoute);
        ret.put("applied", applied);
        call.resolve(ret);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Android activity is not available.");
            return;
        }
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            Uri uri = Uri.fromParts("package", activity.getPackageName(), null);
            intent.setData(uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
            call.resolve();
        } catch (Exception ex) {
            call.reject("Unable to open Android application settings.", ex);
        }
    }

    private final ExecutorService mediaExecutor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void getDeviceMedia(PluginCall call) {
        Context context = getContext();
        if (context == null) {
            call.reject("Android context unavailable.");
            return;
        }
        String status = evaluateAliasStatus("media", false);
        if (!"granted".equals(status)) {
            JSObject denied = new JSObject();
            denied.put("granted", false);
            denied.put("status", status);
            denied.put("items", new JSArray());
            denied.put("hasMore", false);
            call.resolve(denied);
            return;
        }

        final String filter = call.getString("filter", "all");
        final int requestedLimit = Math.min(120, Math.max(1, call.getInt("limit", 60)));
        final int requestedOffset = Math.max(0, call.getInt("offset", 0));

        mediaExecutor.execute(() -> {
            JSArray items = new JSArray();
            boolean hasMore = false;
            ContentResolver resolver = context.getContentResolver();
            Uri filesUri = MediaStore.Files.getContentUri("external");
            String[] projection = new String[] {
                MediaStore.Files.FileColumns._ID,
                MediaStore.Files.FileColumns.MEDIA_TYPE,
                MediaStore.MediaColumns.MIME_TYPE,
                MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.SIZE,
                MediaStore.MediaColumns.DATE_MODIFIED,
                MediaStore.MediaColumns.WIDTH,
                MediaStore.MediaColumns.HEIGHT,
                "duration"
            };
            String selection;
            if ("photos".equalsIgnoreCase(filter)) {
                selection = MediaStore.Files.FileColumns.MEDIA_TYPE + "=" + MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE;
            } else if ("videos".equalsIgnoreCase(filter)) {
                selection = MediaStore.Files.FileColumns.MEDIA_TYPE + "=" + MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
            } else {
                selection = MediaStore.Files.FileColumns.MEDIA_TYPE + " IN (" +
                    MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE + "," +
                    MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO + ")";
            }
            String sortOrder = MediaStore.MediaColumns.DATE_MODIFIED + " DESC";
            try (Cursor cursor = resolver.query(filesUri, projection, selection, null, sortOrder)) {
                if (cursor != null && cursor.moveToPosition(requestedOffset)) {
                    int idCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns._ID);
                    int typeCol = cursor.getColumnIndexOrThrow(MediaStore.Files.FileColumns.MEDIA_TYPE);
                    int mimeCol = cursor.getColumnIndex(MediaStore.MediaColumns.MIME_TYPE);
                    int nameCol = cursor.getColumnIndex(MediaStore.MediaColumns.DISPLAY_NAME);
                    int sizeCol = cursor.getColumnIndex(MediaStore.MediaColumns.SIZE);
                    int dateCol = cursor.getColumnIndex(MediaStore.MediaColumns.DATE_MODIFIED);
                    int widthCol = cursor.getColumnIndex(MediaStore.MediaColumns.WIDTH);
                    int heightCol = cursor.getColumnIndex(MediaStore.MediaColumns.HEIGHT);
                    int durationCol = cursor.getColumnIndex("duration");

                    int count = 0;
                    do {
                        if (count >= requestedLimit) {
                            hasMore = true;
                            break;
                        }
                        long id = cursor.getLong(idCol);
                        int mediaTypeInt = cursor.getInt(typeCol);
                        boolean isVideo = mediaTypeInt == MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO;
                        Uri contentUri = ContentUris.withAppendedId(
                            isVideo ? MediaStore.Video.Media.EXTERNAL_CONTENT_URI : MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                            id
                        );
                        String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : null;
                        if (mime == null || mime.trim().isEmpty()) {
                            mime = isVideo ? "video/mp4" : "image/jpeg";
                        }
                        String displayName = nameCol >= 0 ? cursor.getString(nameCol) : null;
                        if (displayName == null || displayName.trim().isEmpty()) {
                            displayName = (isVideo ? "video_" : "photo_") + id + (isVideo ? ".mp4" : ".jpg");
                        }
                        long sizeBytes = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0L;
                        long dateModSec = dateCol >= 0 ? cursor.getLong(dateCol) : 0L;
                        int width = widthCol >= 0 ? cursor.getInt(widthCol) : 0;
                        int height = heightCol >= 0 ? cursor.getInt(heightCol) : 0;
                        long durationMs = isVideo && durationCol >= 0 ? cursor.getLong(durationCol) : 0L;

                        String thumbDataUrl = "";
                        Bitmap thumb = null;
                        try {
                            if (Build.VERSION.SDK_INT >= 29) {
                                thumb = resolver.loadThumbnail(contentUri, new Size(240, 240), null);
                            } else if (isVideo) {
                                thumb = MediaStore.Video.Thumbnails.getThumbnail(
                                    resolver,
                                    id,
                                    MediaStore.Video.Thumbnails.MINI_KIND,
                                    null
                                );
                            } else {
                                thumb = MediaStore.Images.Thumbnails.getThumbnail(
                                    resolver,
                                    id,
                                    MediaStore.Images.Thumbnails.MINI_KIND,
                                    null
                                );
                            }
                            if (thumb != null) {
                                ByteArrayOutputStream baos = new ByteArrayOutputStream();
                                thumb.compress(Bitmap.CompressFormat.JPEG, 68, baos);
                                thumbDataUrl = "data:image/jpeg;base64," + Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP);
                            }
                        } catch (Exception ignored) {
                            thumbDataUrl = "";
                        } finally {
                            if (thumb != null && !thumb.isRecycled()) {
                                thumb.recycle();
                            }
                        }

                        JSObject obj = new JSObject();
                        obj.put("id", String.valueOf(id));
                        obj.put("uri", contentUri.toString());
                        obj.put("kind", isVideo ? "video" : "image");
                        obj.put("mimeType", mime);
                        obj.put("name", displayName);
                        obj.put("size", sizeBytes);
                        obj.put("dateModifiedMs", dateModSec * 1000L);
                        obj.put("width", width);
                        obj.put("height", height);
                        obj.put("durationMs", durationMs);
                        obj.put("thumbnailDataUrl", thumbDataUrl);
                        items.put(obj);
                        count++;
                    } while (cursor.moveToNext());
                }

                JSObject res = new JSObject();
                res.put("granted", true);
                res.put("status", "granted");
                res.put("items", items);
                res.put("hasMore", hasMore);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject("Unable to read device media gallery.", ex);
            }
        });
    }

    @PluginMethod
    public void readMediaUriBase64(PluginCall call) {
        Context context = getContext();
        String uriStr = call.getString("uri", "");
        if (context == null || uriStr == null || uriStr.trim().isEmpty()) {
            call.reject("Media URI is required.");
            return;
        }
        mediaExecutor.execute(() -> {
            try {
                Uri uri = Uri.parse(uriStr);
                ContentResolver resolver = context.getContentResolver();
                try (InputStream is = resolver.openInputStream(uri)) {
                    if (is == null) {
                        call.reject("Unable to open selected media file.");
                        return;
                    }
                    ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                    byte[] chunk = new byte[16384];
                    long total = 0L;
                    int read;
                    while ((read = is.read(chunk)) != -1) {
                        total += read;
                        if (total > 52L * 1024L * 1024L) {
                            call.reject("Selected file exceeds 50 MB limit.");
                            return;
                        }
                        buffer.write(chunk, 0, read);
                    }
                    JSObject res = new JSObject();
                    res.put("base64", Base64.encodeToString(buffer.toByteArray(), Base64.NO_WRAP));
                    call.resolve(res);
                }
            } catch (Exception ex) {
                call.reject("Failed to read selected media file.", ex);
            }
        });
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }

        Uri data = intent.getData();
        if (data == null) {
            return;
        }

        if (
            !CALLBACK_SCHEME.equalsIgnoreCase(data.getScheme()) ||
            !CALLBACK_HOST.equalsIgnoreCase(data.getHost())
        ) {
            return;
        }

        String callbackUrl = data.toString();
        JSObject ret = new JSObject();
        ret.put("url", callbackUrl);

        if (hasListeners("authCallback")) {
            pendingCallbackUrl = null;
            notifyListeners("authCallback", ret, false);
        } else {
            pendingCallbackUrl = callbackUrl;
            notifyListeners("authCallback", ret, true);
        }
    }
}
