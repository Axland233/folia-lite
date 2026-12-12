package com.folialite.lan

import com.folialite.util.Http
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import kotlin.math.abs

/**
 * 给局域网联动补封面。
 *
 * 电脑那边的模组拿不到封面（Folium 的模组接口只有歌名/歌手/时长），所以手机自己按
 * 「歌名 + 歌手」去搜一张专辑图。两级兜底，保证封面位永远有东西：
 *
 *   1. 立刻返回一张**本地生成的渐变占位图**（按歌名散列出色相 + 首字），不等网络；
 *   2. 后台依次问 QQ 音乐、网易云，谁先给出一张图就回调替换掉占位图。
 *
 * 同一首歌只查一次；查不到也记住，下次切回来不会反复打网络（继续用占位图）。
 */
object CoverRepo {
    private const val QQ_COVER = "https://y.gtimg.cn/music/photo_new/T002R300x300M000%s.jpg"

    private val cache = ConcurrentHashMap<String, String>()
    private val misses = ConcurrentHashMap.newKeySet<String>()
    private val placeholders = ConcurrentHashMap<String, String>()
    private val executor = Executors.newSingleThreadExecutor()

    private fun keyOf(title: String, artist: String) =
        "${title.trim().lowercase()}|${artist.trim().lowercase()}"

    /**
     * 当前曲的封面：有真图给真图，没有就立刻给占位图，并在后台查一次。
     * [onReady] 只在查到真图时调用（参数是图片 URL），调用方据此替换封面。
     */
    fun coverFor(title: String, artist: String, onReady: (String) -> Unit): String? {
        if (title.isBlank()) return null
        val key = keyOf(title, artist)
        cache[key]?.let { return it }
        val fallback = placeholders.getOrPut(key) { placeholder(title) }
        if (!misses.add(key)) return fallback
        executor.execute {
            val url = runCatching { lookupQq(title, artist) }.getOrNull()
                ?: runCatching { lookupNetease(title, artist) }.getOrNull()
            if (url != null) {
                cache[key] = url
                onReady(url)
            }
        }
        return fallback
    }

    /** 队列里每一行的兜底封面：同一首歌永远同一张，纯本地生成，不打网络。 */
    fun fallbackCover(title: String): String {
        val key = title.trim().lowercase()
        return placeholders.getOrPut(key) { placeholder(title.ifBlank { "♪" }) }
    }

    /* ------------------------------------------------------------ 占位图 */

    /** 按歌名散列出稳定色相的渐变 + 首字，转成 data URL；同一首永远同一张，不会闪。 */
    private fun placeholder(title: String): String {
        val seed = abs((title.trim() + "|" + title.length).hashCode())
        val hue = seed % 360
        val hue2 = (hue + 42) % 360
        val initial = escapeXml(title.trim().take(1).ifBlank { "♪" })
        val svg = """
            <svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">
            <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="hsl($hue,52%,44%)"/>
            <stop offset="1" stop-color="hsl($hue2,58%,22%)"/>
            </linearGradient></defs>
            <rect width="300" height="300" fill="url(#g)"/>
            <text x="150" y="188" font-size="132" font-family="sans-serif" font-weight="600"
            fill="rgba(255,255,255,0.88)" text-anchor="middle">$initial</text>
            </svg>
        """.trimIndent().replace("\n", "")
        return "data:image/svg+xml;charset=utf-8," + URLEncoder.encode(svg, "UTF-8")
    }

    private fun escapeXml(value: String): String = value
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace("\"", "&quot;")

    /* ------------------------------------------------------------ 在线封面 */

    private fun lookupQq(title: String, artist: String): String? {
        val query = URLEncoder.encode("$title $artist".trim(), "UTF-8")
        val url = "https://c.y.qq.com/soso/fcgi-bin/client_search_cp?format=json&n=6&p=1&w=$query"
        val text = Http.get(url, mapOf("Referer" to "https://y.qq.com/")) ?: return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        val list = json.optJSONObject("data")
            ?.optJSONObject("song")
            ?.optJSONArray("list")
            ?: return null
        val wanted = title.trim().lowercase()
        for (index in 0 until list.length()) {
            val song = list.optJSONObject(index) ?: continue
            val songTitle = song.optString("songname").ifBlank { song.optString("title") }
            // 搜索会带出翻唱/同名歌：标题对不上就别拿它的封面。
            if (songTitle.isBlank() || !songTitle.trim().lowercase().contains(wanted)) continue
            val albumMid = song.optJSONObject("album")?.optString("mid").orEmpty()
            if (albumMid.isNotBlank()) return QQ_COVER.format(albumMid)
        }
        return null
    }

    private fun lookupNetease(title: String, artist: String): String? {
        val query = URLEncoder.encode("$title $artist".trim(), "UTF-8")
        val url = "https://music.163.com/api/search/get/web?type=1&offset=0&limit=6&s=$query"
        val text = Http.get(
            url,
            mapOf(
                "Referer" to "https://music.163.com/",
                "Cookie" to "appver=2.0.2",
            ),
        ) ?: return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        val songs = json.optJSONObject("result")?.optJSONArray("songs") ?: return null
        val wanted = title.trim().lowercase()
        for (index in 0 until songs.length()) {
            val song = songs.optJSONObject(index) ?: continue
            val songTitle = song.optString("name")
            if (songTitle.isBlank() || !songTitle.trim().lowercase().contains(wanted)) continue
            val pic = song.optJSONObject("al")?.optString("picUrl").orEmpty()
            if (pic.startsWith("http")) return pic
        }
        return null
    }
}
