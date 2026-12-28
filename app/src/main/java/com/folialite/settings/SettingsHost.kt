package com.folialite.settings

import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

internal data class TimeSample(val seconds: Float = 0f, val sampledAt: Long = SystemClock.elapsedRealtime())
internal data class PlayerFrames(
    val player: JSONObject? = null,
    val menu: JSONObject? = null,
    val tab: JSONObject? = null,
    val tool: JSONObject? = null,
) {
    fun update(fields: JSONObject): PlayerFrames {
        fun change(key: String, old: JSONObject?) = if (fields.has(key)) fields.optJSONObject(key) else old
        return PlayerFrames(change("player", player), change("menu", menu), change("tab", tab), change("tool", tool))
    }

    fun current(name: String) = when (name) {
        "player" -> player
        "menu" -> menu
        "tab" -> tab
        "tool" -> tool
        else -> null
    }
}

internal typealias SendAction = (String, String) -> Unit
internal typealias SendEvent = (String, String, String, String) -> Unit

// An unhandled press outside the two native surfaces belongs to the lyric
// stage, including gestures whose pointer later travels across a card.
private class PlayerLayer(activity: AppCompatActivity) : FrameLayout(activity) {
    val targets = mutableMapOf<String, Rect>()
    override fun dispatchTouchEvent(event: MotionEvent): Boolean {
        if (event.actionMasked == MotionEvent.ACTION_DOWN && targets.values.none {
                event.x >= it.left && event.x < it.right && event.y >= it.top && event.y < it.bottom
            }) return false
        super.dispatchTouchEvent(event)
        return true
    }
}

/** One view for the entire player session. IME changes resize its usable area
 * without detaching the focused editor or asking the DOM for a hit rectangle. */
internal class SettingsHost private constructor(
    private val activity: AppCompatActivity,
    private val web: WebView,
) {
    private var session by mutableStateOf("")
    private var frames by mutableStateOf(PlayerFrames())
    private val sample = mutableStateOf(TimeSample())
    private var unitScale by mutableFloatStateOf(1f)
    private var channel: JavaScriptReplyProxy? = null
    private var layer: PlayerLayer? = null
    private var covered = true
    private var disposed = false

    companion object {
        private const val NAME = "FoliaSettings"
        private const val ORIGIN = "https://appassets.androidplatform.net"

        fun install(activity: AppCompatActivity, web: WebView): SettingsHost? {
            if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return null
            val host = SettingsHost(activity, web)
            WebViewCompat.addWebMessageListener(web, NAME, setOf(ORIGIN)) { view, message, origin, mainFrame, reply ->
                if (host.disposed || !mainFrame || origin.host != "appassets.androidplatform.net" ||
                    view.url?.substringBefore('?') != "$ORIGIN/assets/webui/index.html") return@addWebMessageListener
                val raw = message.data ?: return@addWebMessageListener
                if (raw.length > 8 * 1024 * 1024) return@addWebMessageListener
                try {
                    host.receive(JSONObject(raw), reply)
                } catch (_: Exception) {
                    reply.postMessage(JSONObject().put("type", "fallback").put("session", host.session).toString())
                    host.clear()
                }
            }
            return host
        }
    }

    private val send: SendEvent = { surface, token, id, value ->
        if (!disposed && !covered && token.isNotBlank() && frames.current(surface)?.optString("token") == token) {
            channel?.postMessage(JSONObject().put("type", "action").put("session", session)
                .put("surface", surface).put("token", token).put("id", id).put("value", value).toString())
        }
    }

    private fun receive(data: JSONObject, reply: JavaScriptReplyProxy) {
        val token = data.getString("session")
        val type = data.getString("type")
        if (type == "attach") {
            if (token.isBlank() || token.length > 128 || data.optInt("protocol") != 2) return
            clear()
            session = token
            channel = reply
            reply.postMessage(JSONObject().put("type", "ready").put("protocol", 2).put("session", session).toString())
            return
        }
        if (session.isEmpty() || token != session) return
        when (type) {
            "detach" -> clear()
            "clock" -> {
                val time = data.getDouble("time").toFloat()
                if (time.isFinite()) sample.value = TimeSample(time.coerceAtLeast(0f))
            }
            "window" -> {
                val viewport = data.getDouble("viewport").toFloat()
                val density = if (viewport > 0 && web.width > 0) web.width / viewport else web.resources.displayMetrics.density
                val unit = density * data.getDouble("scale").toFloat()
                if (unit in .2f..24f) unitScale = unit
                covered = data.optBoolean("covered")
                updateVisibility()
            }
            "render" -> {
                val next = frames.update(data.getJSONObject("fields"))
                if (frames.tab?.optString("token") != next.tab?.optString("token") ||
                    frames.tool?.optString("token") != next.tool?.optString("token")) clearInput()
                frames = next
                updateVisibility()
            }
        }
    }

    private fun updateVisibility() {
        if (covered || frames.player == null) {
            if (layer?.visibility == View.VISIBLE) {
                clearInput()
                layer?.visibility = View.INVISIBLE
            }
        } else {
            ensureLayer().visibility = View.VISIBLE
        }
    }

    private fun ensureLayer(): PlayerLayer {
        layer?.let { return it }
        val window = PlayerLayer(activity)
        val content = ComposeView(activity).apply {
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnViewTreeLifecycleDestroyed)
            setContent {
                val current = frames
                if (current.player != null) key(session) {
                    PlayerSurface(current, sample, unitScale, window.targets, send)
                }
            }
        }
        window.addView(content, FrameLayout.LayoutParams(-1, -1))
        layer = window
        activity.addContentView(window, FrameLayout.LayoutParams(-1, -1))
        ViewCompat.requestApplyInsets(window)
        return window
    }

    private fun clearInput() {
        val view = layer ?: return
        if (view.hasFocus()) {
            ViewCompat.getWindowInsetsController(view)?.hide(WindowInsetsCompat.Type.ime())
            view.clearFocus()
        }
    }

    fun clear() {
        clearInput()
        covered = true
        layer?.visibility = View.INVISIBLE
        layer?.targets?.clear()
        frames = PlayerFrames()
        sample.value = TimeSample()
        session = ""
        channel = null
    }

    fun dispose() {
        disposed = true
        clear()
        WebViewCompat.removeWebMessageListener(web, NAME)
        layer?.let {
            (it.getChildAt(0) as ComposeView).disposeComposition()
            (it.parent as? ViewGroup)?.removeView(it)
        }
        layer = null
    }
}
