package com.folialite.audio

import android.Manifest
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.content.ContextCompat
import com.folialite.App
import com.folialite.NativeTexts
import com.folialite.R
import com.folialite.WebViewBroadcast
import androidx.annotation.RequiresApi
import com.folialite.audio.SpectrumAnalyzer.Companion.FFT_SIZE
import com.folialite.audio.SpectrumAnalyzer.Companion.SAMPLE_RATE
import org.json.JSONObject

/**
 * 系统音频频谱：MediaProjection + AudioPlaybackCapture 录播放音频，在原生侧做 FFT，
 * 把 5 个频段 + 64 根频谱推给所有 WebView。Android 10 以下或应用禁止捕获时只会读到静音。
 */
class SystemAudioService : Service() {
    companion object {
        private const val CHANNEL_ID = "folia_lite_system_audio"
        private const val NOTIFICATION_ID = 4403
        private const val EXTRA_RESULT_CODE = "resultCode"
        private const val EXTRA_DATA = "data"
        private const val EXTRA_MODE = "mode"
        private const val MODE_SYSTEM = "system"
        private const val MODE_MIC = "mic"

        fun start(context: Context, resultCode: Int, data: Intent) {
            val intent = Intent(context, SystemAudioService::class.java)
                .putExtra(EXTRA_RESULT_CODE, resultCode)
                .putExtra(EXTRA_DATA, data)
                .putExtra(EXTRA_MODE, MODE_SYSTEM)
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
        }

        fun startMicrophone(context: Context) {
            val intent = Intent(context, SystemAudioService::class.java).putExtra(EXTRA_MODE, MODE_MIC)
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent) else context.startService(intent)
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, SystemAudioService::class.java))
        }

        @Volatile private var instance: SystemAudioService? = null

        /** 语言切换后刷新常驻通知的渠道名和文案。 */
        fun refreshNotification() {
            val svc = instance ?: return
            runCatching {
                svc.createChannel()
                svc.getSystemService(NotificationManager::class.java)
                    .notify(NOTIFICATION_ID, svc.buildNotification(svc.micNotification))
            }
        }
    }

    private var projection: MediaProjection? = null
    @Volatile private var record: AudioRecord? = null
    @Volatile private var micNotification = false

    private fun inputLabel(): String =
        if (micNotification) NativeTexts.inputMic() else NativeTexts.inputSystemAudio()

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL_ID, NativeTexts.spectrumChannel(), NotificationManager.IMPORTANCE_LOW).apply {
                    setShowBadge(false)
                },
            )
        }
    }

    private fun buildNotification(isMicrophone: Boolean): Notification {
        val channelId = CHANNEL_ID
        val pending = PendingIntent.getActivity(
            this,
            0,
            App.launchIntent(this),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        return Notification.Builder(this, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(NativeTexts.spectrumTitle())
            .setContentText(if (isMicrophone) NativeTexts.spectrumMicText() else NativeTexts.spectrumSystemText())
            .setContentIntent(pending)
            .setOngoing(true)
            .build()
    }

    override fun onCreate() {
        super.onCreate()
        instance = this
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // 同一 Service 可以连续收到启动命令。切换来源前先解除老录音和投屏回调。
        stopCapture()
        val mode = intent?.getStringExtra(EXTRA_MODE) ?: MODE_SYSTEM
        if (mode == MODE_MIC) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                pushState("error", NativeTexts.errNoMicPermission())
                stopSelf()
                return START_NOT_STICKY
            }
            runCatching { startForegroundWithNotification(isMicrophone = true) }
                .onFailure { error ->
                    pushState("error", NativeTexts.errMicServiceStart(error.message ?: ""))
                    stopSelf()
                    return START_NOT_STICKY
                }
            runCatching { startMicrophoneCapture() }
                .onFailure { error ->
                    pushState("error", error.message ?: NativeTexts.errMicStart())
                    stopSelf()
                }
            return START_NOT_STICKY
        }
        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        @Suppress("DEPRECATION")
        val data = intent?.getParcelableExtra<Intent>(EXTRA_DATA)
        if (resultCode != Activity.RESULT_OK || data == null) {
            pushState("error", NativeTexts.errNoSystemAudioAuth())
            stopSelf()
            return START_NOT_STICKY
        }
        runCatching { startForegroundWithNotification() }
            .onFailure { error ->
                pushState("error", NativeTexts.errSystemAudioServiceStart(error.message ?: ""))
                stopSelf()
                return START_NOT_STICKY
            }
        if (Build.VERSION.SDK_INT < 29) {
            pushState("error", NativeTexts.errNeedAndroid10())
            stopSelf()
            return START_NOT_STICKY
        }
        runCatching { startCapture(resultCode, data) }
            .onFailure { error ->
                pushState("error", error.message ?: NativeTexts.errSystemAudioStart())
                stopSelf()
            }
        return START_NOT_STICKY
    }

    private fun startForegroundWithNotification(isMicrophone: Boolean = false) {
        micNotification = isMicrophone
        val notification: Notification = buildNotification(isMicrophone)
        if (isMicrophone) {
            if (Build.VERSION.SDK_INT >= 30) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } else if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun startMicrophoneCapture() = startRecording(isMic = true) {
        setAudioSource(MediaRecorder.AudioSource.MIC)
    }

    @RequiresApi(29)
    private fun startCapture(resultCode: Int, data: Intent) {
        val manager = getSystemService(MediaProjectionManager::class.java)
        val mediaProjection = manager.getMediaProjection(resultCode, data)
            ?: throw IllegalStateException(NativeTexts.errSystemAudioStart())
        projection = mediaProjection
        mediaProjection.registerCallback(object : MediaProjection.Callback() {
            override fun onStop() {
                if (projection !== mediaProjection) return
                pushState("stopped", "")
                stopSelf()
            }
        }, Handler(Looper.getMainLooper()))

        val captureConfig = AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
            .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
            .addMatchingUsage(AudioAttributes.USAGE_GAME)
            .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
            .build()
        startRecording(isMic = false) { setAudioPlaybackCaptureConfig(captureConfig) }
    }

    private fun startRecording(isMic: Boolean, configure: AudioRecord.Builder.() -> Unit) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            throw SecurityException(NativeTexts.errNoMicPermission())
        }
        // 两种来源均优先立体声，不支持时回退单声道。
        for (candidate in intArrayOf(AudioFormat.CHANNEL_IN_STEREO, AudioFormat.CHANNEL_IN_MONO)) {
            val channels = if (candidate == AudioFormat.CHANNEL_IN_STEREO) 2 else 1
            val format = AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(SAMPLE_RATE)
                .setChannelMask(candidate)
                .build()
            val minBuffer = AudioRecord.getMinBufferSize(SAMPLE_RATE, candidate, AudioFormat.ENCODING_PCM_16BIT)
            val input = runCatching {
                AudioRecord.Builder()
                    .setAudioFormat(format)
                    .apply(configure)
                    .setBufferSizeInBytes(maxOf(minBuffer * 2, FFT_SIZE * 4 * channels))
                    .build()
            }.getOrNull() ?: continue
            if (input.state != AudioRecord.STATE_INITIALIZED) {
                input.release()
                continue
            }
            record = input
            try {
                input.startRecording()
            } catch (error: Exception) {
                stopCapture()
                val message = error.message.orEmpty()
                throw IllegalStateException(
                    if (isMic) NativeTexts.errMicServiceStart(message) else NativeTexts.errSystemAudioServiceStart(message),
                    error,
                )
            }
            pushState("running", if (isMic) NativeTexts.spectrumMicText() else NativeTexts.spectrumSystemText())
            val name = if (isMic) "folia-microphone-spectrum" else "folia-system-audio"
            Thread({ captureLoop(input, channels) }, name).apply { isDaemon = true }.start()
            return
        }
        throw IllegalStateException(if (isMic) NativeTexts.errMicStart() else NativeTexts.errSystemAudioStart())
    }

    private fun captureLoop(audioRecord: AudioRecord, channels: Int) {
        val samples = ShortArray(FFT_SIZE * channels)
        val analyzer = SpectrumAnalyzer()
        var lastPush = 0L
        val startedAt = android.os.SystemClock.elapsedRealtime()
        var peakSeen = 0
        var silenceReported = false
        while (record === audioRecord) {
            val read = runCatching { audioRecord.read(samples, 0, samples.size) }.getOrDefault(AudioRecord.ERROR)
            if (record !== audioRecord) return
            if (read < 0) {
                Handler(Looper.getMainLooper()).post {
                    if (record === audioRecord) {
                        pushState("error", NativeTexts.errNoSignal(inputLabel()))
                        stopSelf()
                    }
                }
                return
            }
            if (read == 0) {
                Thread.sleep(10)
                continue
            }
            val frames = read / channels
            var localPeak = 0
            for (frame in 0 until frames) {
                localPeak = maxOf(localPeak, kotlin.math.abs(samples[frame * channels].toInt()))
            }
            peakSeen = maxOf(peakSeen, localPeak)
            if (localPeak > 500 && silenceReported) {
                silenceReported = false
                pushState("running", if (micNotification) NativeTexts.spectrumMicText() else NativeTexts.spectrumSystemText())
            }
            val now = android.os.SystemClock.elapsedRealtime()
            if (now - lastPush < 45) continue
            lastPush = now
            val payload = analyzer.analyze(samples, frames, channels)
            if (record !== audioRecord) return
            SystemAudioBus.pushSpectrum(payload)
            if (!silenceReported && now - startedAt > 8000 && peakSeen < 300) {
                silenceReported = true
                pushState("error", NativeTexts.errNoSignal(inputLabel()))
            }
        }
    }

    private fun stopCapture() {
        val input = record
        record = null
        // 先停止录音，阻塞的 read 就会退出，不在主线程等待工作线程超时。
        runCatching { input?.stop() }
        runCatching { input?.release() }
        val session = projection
        projection = null
        runCatching { session?.stop() }
    }

    private fun pushState(state: String, message: String) {
        SystemAudioBus.pushState(state, message)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        stopCapture()
        pushState("stopped", "")
        super.onDestroy()
    }
}

/** 把系统音频结果和状态送到各 WebView。 */
object SystemAudioBus {
    fun pushSpectrum(json: String) = WebViewBroadcast.spectrum(json, fromMain = false)

    fun pushState(state: String, message: String) {
        val code = "window.__foliaSystemAudioState&&window.__foliaSystemAudioState(" +
            "${JSONObject.quote(state)},${JSONObject.quote(message)})"
        WebViewBroadcast.all(code)
    }
}
