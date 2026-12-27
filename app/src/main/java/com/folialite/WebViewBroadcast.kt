package com.folialite

import com.folialite.overlay.OverlayService
import com.folialite.remote.RemoteWindowService
import com.folialite.wallpaper.FoliaWallpaperService
import com.folialite.widget.FoliaWidgetStageService
import org.json.JSONObject

/** 原生推送只在这里枚举接收方。主页面发出的事件通常不需要回传给自己。 */
internal object WebViewBroadcast {
    fun all(script: String) {
        runCatching { MainActivity.evaluateJsGlobal(script) }
        stages(script)
    }

    fun stages(script: String) {
        runCatching { OverlayService.evaluateJs(script) }
        runCatching { RemoteWindowService.evaluateJs(script) }
        runCatching { LockScreenActivity.evaluateJs(script) }
        runCatching { FoliaWallpaperService.evaluateJs(script) }
        runCatching { FoliaWidgetStageService.evaluateJs(script) }
    }

    fun reloadBackgrounds() {
        if (Prefs.wallpaperDisplayEnabled) FoliaWallpaperService.reload()
        FoliaWidgetStageService.reloadAll()
    }

    fun frameRate(value: String) =
        stages("window.__foliaFrameRateChanged&&window.__foliaFrameRateChanged(${JSONObject.quote(value)})")

    fun notifySettingsChanged() =
        stages("window.__foliaSettingsChanged&&window.__foliaSettingsChanged()")

    fun spectrum(payload: String, fromMain: Boolean) {
        val script = "window.__foliaSpectrum&&window.__foliaSpectrum(${JSONObject.quote(payload)})"
        if (fromMain) stages(script) else all(script)
    }

    /** 应用内部随机换样式使用自己的广播。手动设置由写入方决定是否通知主页面。 */
    fun onSettingChanged(key: String?, value: String?, writer: String) {
        if (writer == "app") return
        when (key) {
            "scene_id", "scene_options" -> {
                if (key == "scene_id") OverlayService.refreshVisibility()
                reloadBackgrounds()
            }
            "visualizer_mode" -> if (value != null && App.settings.get(key) == value) {
                val script = "window.__foliaVisualizerModeChanged&&window.__foliaVisualizerModeChanged(${JSONObject.quote(value)})"
                if (writer == "stage") all(script) else stages(script)
            }
        }
    }
}
