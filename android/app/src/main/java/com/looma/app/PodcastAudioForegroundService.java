package com.looma.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import java.util.List;

/**
 * Android Foreground Service that keeps Looma live audio room playback and microphone
 * streaming active while the app is minimized or in the background, paired with an
 * ongoing status notification and native speaker/earpiece audio routing.
 */
public class PodcastAudioForegroundService extends Service {

    public static final String ACTION_START_OR_UPDATE = "com.looma.app.action.PODCAST_START_OR_UPDATE";
    public static final String ACTION_STOP = "com.looma.app.action.PODCAST_STOP";
    public static final String ACTION_SET_ROUTE = "com.looma.app.action.PODCAST_SET_ROUTE";

    public static final String EXTRA_ROOM_TITLE = "roomTitle";
    public static final String EXTRA_HOST_NAME = "hostName";
    public static final String EXTRA_IS_SPEAKER = "isSpeaker";
    public static final String EXTRA_IS_MUTED = "isMuted";
    public static final String EXTRA_AUDIO_ROUTE = "audioRoute";

    private static final String CHANNEL_ID = "looma_live_audio_playback";
    private static final int NOTIFICATION_ID = 9421;
    private static final String WAKELOCK_TAG = "Looma:PodcastAudioWakeLock";

    private PowerManager.WakeLock wakeLock;
    private AudioFocusRequest audioFocusRequest;
    private boolean hasAudioFocus = false;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopPodcastSession();
            return START_NOT_STICKY;
        }

        if (ACTION_SET_ROUTE.equals(action)) {
            String route = intent.getStringExtra(EXTRA_AUDIO_ROUTE);
            if (route != null) {
                applyAudioRoute(this, route);
            }
            return START_STICKY;
        }

        String roomTitle = intent.getStringExtra(EXTRA_ROOM_TITLE);
        if (roomTitle == null || roomTitle.trim().isEmpty()) {
            roomTitle = "Live Audio Room";
        }
        String hostName = intent.getStringExtra(EXTRA_HOST_NAME);
        if (hostName == null) {
            hostName = "";
        }
        boolean isSpeaker = intent.getBooleanExtra(EXTRA_IS_SPEAKER, false);
        boolean isMuted = intent.getBooleanExtra(EXTRA_IS_MUTED, true);
        String audioRoute = intent.getStringExtra(EXTRA_AUDIO_ROUTE);
        if (audioRoute == null || audioRoute.trim().isEmpty()) {
            audioRoute = "speaker";
        }

        ensureNotificationChannel();
        Notification notification = buildOngoingNotification(roomTitle.trim(), hostName.trim(), isSpeaker, isMuted);
        startForegroundSafely(notification, isSpeaker);

        acquireWakeLock();
        requestAudioFocus();
        applyAudioRoute(this, audioRoute);

        return START_STICKY;
    }

    private void startForegroundSafely(Notification notification, boolean isSpeaker) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            int serviceType = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
            boolean hasMicPermission =
                ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED;
            if (isSpeaker && hasMicPermission && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                serviceType |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
            }
            try {
                startForeground(NOTIFICATION_ID, notification, serviceType);
            } catch (SecurityException ex) {
                // Fall back to mediaPlayback-only foreground type if microphone FGS is restricted
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            }
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return;
        }
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) {
            return;
        }
        NotificationChannel channel = new NotificationChannel(
            CHANNEL_ID,
            "Live Audio Rooms",
            NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Keeps live audio rooms playing in the background on Looma");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private Notification buildOngoingNotification(
        String roomTitle,
        String hostName,
        boolean isSpeaker,
        boolean isMuted
    ) {
        Intent launchIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launchIntent == null) {
            launchIntent = new Intent(this, MainActivity.class);
        }
        launchIntent.addFlags(
            Intent.FLAG_ACTIVITY_SINGLE_TOP |
            Intent.FLAG_ACTIVITY_CLEAR_TOP |
            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
        );

        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            pendingFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, 9421, launchIntent, pendingFlags);

        String subtitle;
        if (isSpeaker) {
            subtitle = isMuted ? "Live · On stage (muted)" : "Live · Microphone active";
        } else if (!hostName.isEmpty()) {
            subtitle = "Live · Listening to " + hostName;
        } else {
            subtitle = "Live · Listening in background";
        }

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now)
            .setContentTitle(roomTitle)
            .setContentText(subtitle)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(contentIntent)
            .build();
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock == null) {
                PowerManager powerManager = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (powerManager != null) {
                    wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, WAKELOCK_TAG);
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                // Max 6 hours safety timeout
                wakeLock.acquire(6L * 60L * 60L * 1000L);
            }
        } catch (Exception ignored) {
            // Best-effort wake lock
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
            // Ignore release errors
        }
    }

    private void requestAudioFocus() {
        if (hasAudioFocus) return;
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(true)
                    .build();
                int result = audioManager.requestAudioFocus(audioFocusRequest);
                hasAudioFocus = (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            } else {
                @SuppressWarnings("deprecation")
                int result = audioManager.requestAudioFocus(
                    null,
                    AudioManager.STREAM_VOICE_CALL,
                    AudioManager.AUDIOFOCUS_GAIN
                );
                hasAudioFocus = (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED);
            }
        } catch (Exception ignored) {
            // Best-effort audio focus
        }
    }

    private void abandonAudioFocus() {
        if (!hasAudioFocus) return;
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager != null) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
                    audioManager.abandonAudioFocusRequest(audioFocusRequest);
                } else {
                    @SuppressWarnings("deprecation")
                    int ignored = audioManager.abandonAudioFocus(null);
                }
            } catch (Exception ignored) {
                // Ignore abandon errors
            }
        }
        hasAudioFocus = false;
        audioFocusRequest = null;
    }

    public static boolean applyAudioRoute(Context context, String route) {
        if (context == null) return false;
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return false;

        boolean useSpeaker = !"earpiece".equalsIgnoreCase(route);
        try {
            audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                List<AudioDeviceInfo> devices = audioManager.getAvailableCommunicationDevices();
                AudioDeviceInfo target = null;
                if (useSpeaker) {
                    for (AudioDeviceInfo device : devices) {
                        if (device.getType() == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER) {
                            target = device;
                            break;
                        }
                    }
                } else {
                    // Prefer wired or Bluetooth headset if connected, otherwise built-in earpiece
                    AudioDeviceInfo earpiece = null;
                    for (AudioDeviceInfo device : devices) {
                        int type = device.getType();
                        if (
                            type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                            type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                            type == AudioDeviceInfo.TYPE_USB_HEADSET
                        ) {
                            target = device;
                            break;
                        }
                        if (type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE) {
                            earpiece = device;
                        }
                    }
                    if (target == null) {
                        target = earpiece;
                    }
                }
                if (target != null) {
                    return audioManager.setCommunicationDevice(target);
                }
                audioManager.clearCommunicationDevice();
                return true;
            } else {
                @SuppressWarnings("deprecation")
                boolean ignored = false;
                audioManager.setSpeakerphoneOn(useSpeaker);
                return true;
            }
        } catch (Exception ex) {
            return false;
        }
    }

    public static void resetAudioRoute(Context context) {
        if (context == null) return;
        AudioManager audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                audioManager.clearCommunicationDevice();
            } else {
                @SuppressWarnings("deprecation")
                boolean ignored = false;
                audioManager.setSpeakerphoneOn(false);
            }
            audioManager.setMode(AudioManager.MODE_NORMAL);
        } catch (Exception ignored) {
            // Best-effort reset
        }
    }

    private void stopPodcastSession() {
        releaseWakeLock();
        abandonAudioFocus();
        resetAudioRoute(this);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE);
        } else {
            @SuppressWarnings("deprecation")
            boolean remove = true;
            stopForeground(remove);
        }
        stopSelf();
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        abandonAudioFocus();
        resetAudioRoute(this);
        super.onDestroy();
    }
}
