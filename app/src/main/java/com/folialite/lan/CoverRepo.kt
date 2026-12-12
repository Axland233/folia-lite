package com.folialite.lan

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Shader
import android.graphics.Typeface
import android.util.Base64
import java.io.ByteArrayOutputStream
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
 *   2. 后台依次问酷狗、QQ 音乐、网易云、iTunes、Deezer，谁先给出一张图就回调替换掉占位图。
 *
 * **酷狗排第一**：QQ 的搜索接口对匿名请求经常限流，网易云常回「操作频繁」（code 405），
 * 酷狗的匿名搜索 + `union_cover` 目前最稳，也最接近中文曲库，所以优先用它，其它几家只当兜底。
 *
 * 同一首歌只查一次；查不到也记一笔，但 10 分钟后允许重试——网络瞬时抽风不该让某首歌
 * 一整个会话都停在占位图上。
 */
object CoverRepo {
    private const val QQ_COVER = "https://y.gtimg.cn/music/photo_new/T002R300x300M000%s.jpg"

    private val cache = ConcurrentHashMap<String, String>()
    private val misses = ConcurrentHashMap<String, Long>()
    private val placeholders = ConcurrentHashMap<String, String>()
    private val executor = Executors.newSingleThreadExecutor()

    /** 没查到的歌多久后允许再查：一次 DNS/网络抖动不该永久判死刑。 */
    private const val MISS_TTL_MS = 10 * 60 * 1000L

    /**
     * 抢一次查询权：没有近期失败记录才返回 true。
     *
     * 失败时间戳先记上，避免同一首歌被轮询/队列线程同时打十几次；查到真图时再删掉。
     */
    private fun beginLookup(key: String): Boolean {
        val now = System.currentTimeMillis()
        val previous = misses.putIfAbsent(key, now)
        if (previous == null) return true
        if (now - previous < MISS_TTL_MS) return false
        return misses.replace(key, previous, now)
    }

    private fun finishLookup(key: String, url: String?) {
        if (url != null) {
            cache[key] = url
            misses.remove(key)
        }
    }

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
        if (!beginLookup(key)) return fallback
        executor.execute {
            val url = search(title, artist)
            finishLookup(key, url)
            if (url != null) onReady(url)
        }
        return fallback
    }

    /** 只读缓存：已经搜到过真封面就回 URL，没有就 null（不会联网）。 */
    fun cachedCover(title: String, artist: String): String? =
        if (title.isBlank()) null else cache[keyOf(title, artist)]

    /** 队列里每一行的兜底封面：同一首歌永远同一张，纯本地生成，不打网络。 */
    fun fallbackCover(title: String): String {
        val key = title.trim().lowercase()
        return placeholders.getOrPut(key) { placeholder(title.ifBlank { "♪" }) }
    }

    /**
     * 同步查一次真实封面（命中缓存直接回；没查过就联网，失败记 miss）。
     *
     * 队列里逐行补封面用它：一次一首、可限速，调用方负责节奏。
     */
    fun lookup(title: String, artist: String): String? {
        if (title.isBlank()) return null
        val key = keyOf(title, artist)
        cache[key]?.let { return it }
        if (!beginLookup(key)) return null
        val url = search(title, artist)
        finishLookup(key, url)
        return url
    }

    /**
     * 依次问所有封面源，第一个给出图的胜出。
     *
     * 酷狗在最前面（见文件头注释）：QQ/网易云现在对匿名请求不稳定，先把最可能成功的试掉。
     * 任何一家抛异常/超时都只是跳过，不影响后面的兜底。
     */
    private fun search(title: String, artist: String): String? =
        runCatching { lookupKugou(title, artist) }.getOrNull()
            ?: runCatching { lookupQq(title, artist) }.getOrNull()
            ?: runCatching { lookupNetease(title, artist) }.getOrNull()
            ?: runCatching { lookupItunes(title, artist) }.getOrNull()
            ?: runCatching { lookupDeezer(title, artist) }.getOrNull()

    /* ------------------------------------------------------------ 占位图 */

    /**
     * 占位封面：画一张渐变 + 首字的 PNG，转成 data URL。
     *
     * 不要用 SVG：WebView 里 `data:image/svg+xml` 时不时被当成不支持，整列变成破图。
     * PNG 走 base64 和 Lite 原来的封面是同一条路，一定能渲染。
     */
    private fun placeholder(title: String): String {
        val size = 180
        return try {
            val seed = abs(title.trim().hashCode())
            val hue = (seed % 360).toFloat()
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            val paint = Paint(Paint.ANTI_ALIAS_FLAG)
            val colors = intArrayOf(
                Color.HSVToColor(floatArrayOf(hue, 0.52f, 0.46f)),
                Color.HSVToColor(floatArrayOf((hue + 42f) % 360f, 0.58f, 0.22f)),
            )
            paint.shader = LinearGradient(
                0f, 0f, size.toFloat(), size.toFloat(), colors, null, Shader.TileMode.CLAMP,
            )
            canvas.drawRect(0f, 0f, size.toFloat(), size.toFloat(), paint)
            paint.shader = null
            paint.color = Color.argb(225, 255, 255, 255)
            paint.textSize = size * 0.52f
            paint.textAlign = Paint.Align.CENTER
            paint.typeface = Typeface.create(Typeface.SANS_SERIF, Typeface.BOLD)
            canvas.drawText(title.trim().take(1).ifBlank { "♪" }, size / 2f, size * 0.68f, paint)
            val out = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, out)
            bitmap.recycle()
            "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Throwable) {
            ""
        }
    }

    /* ------------------------------------------------------------ 在线封面 */

    /** 搜索结果里的标题可能带 `<em>` 高亮：比对前先剥掉标签。 */
    private fun plainName(value: String?): String =
        value.orEmpty().replace(Regex("<[^>]*>"), "").trim().lowercase()

    private fun lookupQq(title: String, artist: String): String? {
        val query = URLEncoder.encode("$title $artist".trim(), "UTF-8")
        val url = "https://c.y.qq.com/soso/fcgi-bin/client_search_cp?format=json&n=6&p=1&w=$query"
        val text = Http.get(url, mapOf("Referer" to "https://y.qq.com/")) ?: return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        val list = json.optJSONObject("data")
            ?.optJSONObject("song")
            ?.optJSONArray("list")
            ?: return null
        val wanted = plainName(title)
        for (index in 0 until list.length()) {
            val song = list.optJSONObject(index) ?: continue
            val songTitle = plainName(song.optString("songname").ifBlank { song.optString("title") })
            // 搜索会带出翻唱/同名歌：标题对不上就别拿它的封面。
            if (songTitle.isEmpty() || !songTitle.contains(wanted)) continue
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
        val wanted = plainName(title)
        for (index in 0 until songs.length()) {
            val song = songs.optJSONObject(index) ?: continue
            val songTitle = plainName(song.optString("name"))
            if (songTitle.isEmpty() || !songTitle.contains(wanted)) continue
            // 网页版接口字段是 al.picUrl，个别老接口用 album.picUrl。
            val pic = song.optJSONObject("al")?.optString("picUrl").orEmpty()
                .ifBlank { song.optJSONObject("album")?.optString("picUrl").orEmpty() }
            if (pic.startsWith("http")) return pic.replace("http:", "https:")
        }
        return null
    }
    /**
     * 酷狗：匿名搜索就够用，`trans_param.union_cover` 是一张模板 URL（`{size}` 换 240/480），
     * 实测不带 Referer、不带 UA 伪装也能直接取到图，比 QQ / 网易云那两个现在稳得多。
     * 封面兜底的第一选择（见文件头）。
     */
    private fun lookupKugou(title: String, artist: String): String? {
        val query = URLEncoder.encode("$title $artist".trim(), "UTF-8")
        val url = "http://mobilecdn.kugou.com/api/v3/search/song?format=json&keyword=$query&page=1&pagesize=8&showtype=1"
        val text = Http.get(url, mapOf("User-Agent" to "Mozilla/5.0")) ?: return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        val info = json.optJSONObject("data")?.optJSONArray("info") ?: return null
        val wanted = plainName(title)
        for (index in 0 until info.length()) {
            val song = info.optJSONObject(index) ?: continue
            val name = plainName(song.optString("songname").ifBlank { song.optString("filename") })
            if (name.isEmpty() || !name.contains(wanted)) continue
            val cover = song.optJSONObject("trans_param")?.optString("union_cover").orEmpty()
                .ifBlank { song.optString("album_cover") }
                .ifBlank { song.optString("imgurl") }
            if (cover.isBlank()) continue
            return cover.replace("{size}", "240").replace("http:", "https:")
        }
        return null
    }
    /** iTunes：匿名可用，`artworkUrl100` 把尺寸段换成 600x600 就是大图。 */
    private fun lookupItunes(title: String, artist: String): String? {
        val query = URLEncoder.encode("$title $artist".trim(), "UTF-8")
        val url = "https://itunes.apple.com/search?term=$query&entity=album&limit=5&country=US"
        val text = Http.get(url) ?: return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        val results = json.optJSONArray("results") ?: return null
        val wanted = plainName(title)
        for (index in 0 until results.length()) {
            val album = results.optJSONObject(index) ?: continue
            val name = plainName(album.optString("collectionName"))
            if (name.isEmpty() || !name.contains(wanted)) continue
            val art = album.optString("artworkUrl100")
            if (art.isBlank()) continue
            return art.replace("100x100bb", "600x600bb")
        }
        return null
    }

    /** Deezer：匿名可用，`album.cover_big` 直接是 500x500。 */
    private fun lookupDeezer(title: String, artist: String): String? {
        val query = URLEncoder.encode("$title $artist".trim(), "UTF-8")
        val url = "https://api.deezer.com/search?q=$query&limit=5"
        val text = Http.get(url) ?: return null
        val json = runCatching { JSONObject(text) }.getOrNull() ?: return null
        val data = json.optJSONArray("data") ?: return null
        val wanted = plainName(title)
        for (index in 0 until data.length()) {
            val row = data.optJSONObject(index) ?: continue
            val name = plainName(row.optString("title"))
            if (name.isEmpty() || !name.contains(wanted)) continue
            val cover = row.optJSONObject("album")?.optString("cover_big").orEmpty()
            if (cover.isNotBlank()) return cover
        }
        return null
    }
}