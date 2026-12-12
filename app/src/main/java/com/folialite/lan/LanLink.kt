package com.folialite.lan

import android.content.Context
import com.folialite.Prefs
import com.folialite.media.MediaRepo
import com.folialite.media.Track
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URL
import java.util.Collections
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.max

/**
 * 局域网联动：找到同一 Wi-Fi 上的桌面版 Folia，读它正在放什么，并把控制命令发回去。
 *
 * 这一层只做「扫到 / 连上 / 同步状态」，界面一律复用原来那套：
 * 状态推进 [MediaRepo]（当作一个虚拟播放器），歌词、挂件、妙控窗、队列页全都照旧；
 * 播放控制走 [control]，队列点歌走 [selectQueueItem]。
 *
 * 协议见桌面模组 `folia-link`：GET /api/ping、POST /api/pair、GET /api/state、POST /api/cmd。
 * 状态用轮询而不是 SSE：700ms 一次、单条 JSON 几 KB，比在 WebView 之外再养一条长连接稳。
 */
object LanLink {
    const val DEFAULT_PORT = 45871
    private const val POLL_MS = 700L
    private const val RETRY_MS = 3_000L
    private const val SCAN_CONNECT_TIMEOUT_MS = 350
    private const val SCAN_THREADS = 48
    /** 扫描时从 [Prefs.lanPort] 往后覆盖几个端口：模组端口被占用时会自己往后挪。 */
    private const val PORT_WINDOW = 5
    private const val REQUEST_TIMEOUT_MS = 2_500

    data class Peer(val host: String, val port: Int, val name: String)

    private val pollExecutor = Executors.newSingleThreadExecutor()
    /**
     * 命令单独一条线程。
     *
     * 以前命令和轮询共用一个单线程池：轮询循环是 `while (running)` 永不返回，池子里那一格被它占死，
     * 控制命令排进去永远轮不到——表现就是「界面正常、按暂停没反应」。这两个任务必须分开。
     */
    private val commandExecutor = Executors.newSingleThreadExecutor()
    private val scanExecutor = Executors.newFixedThreadPool(SCAN_THREADS)
    private val running = AtomicBoolean(false)
    private val generation = AtomicInteger(0)

    /** 最后一次扫描到的候选，按网段顺序。 */
    val peers = CopyOnWriteArrayList<Peer>()

    /** Application context：取歌词文档、写 Lyrics 用的，由 App 启动时挂上。 */
    @Volatile private var appContext: android.content.Context? = null

    fun attach(context: android.content.Context) {
        appContext = context.applicationContext
    }

    @Volatile var scanning = false
        private set
    @Volatile var connected = false
        private set
    @Volatile var error: String? = null
        private set

    /** 队列版本号：内容（或当前曲）变了就 +1，网页据此决定要不要重拉。 */
    @Volatile private var queueRev = 0
    @Volatile private var queueJson: JSONObject? = null

    fun revision(): Int = queueRev

    fun queueSnapshot(): JSONObject? = queueJson

    /* ------------------------------------------------------------ 开关 */

    fun startIfEnabled() {
        if (Prefs.lanTarget == "lan") start()
    }

    fun start() {
        if (running.getAndSet(true)) return
        MediaRepo.setExternalActive(true)
        val token = generation.incrementAndGet()
        pollExecutor.execute { pollLoop(token) }
    }

    fun stop() {
        running.set(false)
        generation.incrementAndGet()
        connected = false
        queueJson = null
        lastLyricsRev = -1
        lastQueueRev = -1
        appliedLyricsTrack = ""
        MediaRepo.setExternalActive(false)
        // 歌词解除远端锁定，回到本机匹配（否则断开后一直停在「等待电脑发送歌词」）。
        runCatching { com.folialite.lyrics.LyricRepo.onLanDisconnected() }
    }

    /** 换目标/换连接时用：先停再起，旧线程靠 generation 自己退出。 */
    fun restart() {
        stop()
        if (Prefs.lanTarget == "lan") start()
    }

    /* ------------------------------------------------------------ 扫描 */

    /**
     * 扫一遍局域网里模组可能占的端口，把回 `folia-link` 的收进 [peers]。
     *
     * 只扫本机所在的那几个 /24：家里/办公室 Wi-Fi 基本都是这个规模，254 个地址、几个端口、
     * 48 个并发、每个 350ms 超时，一般 4～8 秒出结果。虚拟网卡（VMware、WSL）也会扫，
     * 但它们扫不出东西，不影响。
     *
     * 端口不是一个固定值：模组的 45871 被占用时会自己往后挪几位，所以这里跟着扫一小段窗口，
     * 免得用户改过端口就连不上。
     */
    fun scan() {
        if (scanning) return
        scanning = true
        error = null
        val hosts = localPrefixes()
        if (hosts.isEmpty()) {
            scanning = false
            error = "没有找到局域网地址，先连上 Wi-Fi"
            return
        }
        val basePort = Prefs.lanPort.coerceAtLeast(1024)
        val ports = (basePort until basePort + PORT_WINDOW).toList()
        val found = CopyOnWriteArrayList<Peer>()
        // 一个地址一个任务：端口窗口在这个任务里顺序试，连不上就立刻放弃这个地址，
        // 不会因为多试几个端口把整轮扫描拖成十几秒。
        val remaining = AtomicInteger(hosts.size * 254)
        hosts.forEach { prefix ->
            for (last in 1..254) {
                scanExecutor.execute {
                    try {
                        val host = "$prefix.$last"
                        for (port in ports) {
                            val answer = request("http://$host:$port/api/ping", "GET", null, null, SCAN_CONNECT_TIMEOUT_MS)
                            if (answer.first == 200 && answer.second?.contains("folia-link") == true) {
                                found.add(Peer(host, port, "Folia（$host）"))
                                break
                            }
                            // 0 = 连不上（这个地址根本没开机/没监听），换端口也是一样的结果。
                            if (answer.first == 0) break
                        }
                    } catch (_: Exception) {
                        // 扫不到很正常
                    } finally {
                        if (remaining.decrementAndGet() == 0) {
                            scanning = false
                            peers.clear()
                            peers.addAll(found.sortedBy { it.host })
                            if (peers.isEmpty()) error = "没找到电脑：确认桌面版开了「Folia 联动」，且在同一 Wi-Fi"
                        }
                    }
                }
            }
        }
    }

    /** 本机所在网段的前三段，例如 192.168.31。 */
    private fun localPrefixes(): List<String> = runCatching {
        Collections.list(NetworkInterface.getNetworkInterfaces())
            .filter { it.isUp && !it.isLoopback }
            .flatMap { Collections.list(it.inetAddresses) }
            .filterIsInstance<Inet4Address>()
            .mapNotNull { address ->
                val bytes = address.address
                val prefix = "${bytes[0].toInt() and 0xFF}.${bytes[1].toInt() and 0xFF}.${bytes[2].toInt() and 0xFF}"
                if (prefix == "127.0.0") null else prefix
            }
            .distinct()
    }.getOrDefault(emptyList())

    /* ------------------------------------------------------------ 连接 */

    /**
     * 连最近一次扫描到的第一台电脑。
     *
     * 已经存过 token 就不再要配对码；token 失效（电脑上清空过配对）会回来要一次新的。
     * 返回 null 表示成功，否则是给界面看的错误文案。
     */
    fun connect(code: String): String? {
        val peer = peers.firstOrNull() ?: return "先扫描，找到电脑再连"
        Prefs.lanPort = peer.port
        val saved = Prefs.lanToken?.takeIf { it.isNotBlank() && Prefs.lanHost == peer.host }
        if (saved != null) {
            val answer = request("http://${peer.host}:${peer.port}/api/state", "GET", null, saved, REQUEST_TIMEOUT_MS)
            if (answer.first == 200) {
                Prefs.lanName = peer.name
                begin()
                return null
            }
            // 401 或连不上：落到下面用配对码重新换一个 token。
            Prefs.lanToken = null
        }
        val digits = code.filter { it.isDigit() }
        if (digits.length != 6) return "配对码是 6 位数字（电脑设置页上有）"
        val body = JSONObject().put("code", digits).toString()
        val answer = request("http://${peer.host}:${peer.port}/api/pair", "POST", body, null, REQUEST_TIMEOUT_MS)
        val json = answer.second?.let { runCatching { JSONObject(it) }.getOrNull() }
        val token = json?.optString("token").orEmpty()
        if (answer.first != 200 || token.isBlank()) {
            return when (json?.optString("error")) {
                "code-mismatch" -> "配对码不对，看电脑上的那 6 位"
                "code-expired" -> "配对码过期了，让电脑刷新一个"
                "pairing-closed" -> "电脑上关掉了「允许新的手机配对」"
                else -> "配对失败（${answer.first}）"
            }
        }
        Prefs.lanHost = peer.host
        Prefs.lanPort = peer.port
        Prefs.lanToken = token
        Prefs.lanName = peer.name
        begin()
        return null
    }

    fun disconnect() {
        stop()
        Prefs.lanToken = null
        error = null
    }

    /**
     * 从一段二维码/链接文本里取参数并连接（相册扫码、App Link 共用）。
     *
     * 只认两种来源：`https://dl.folia-ce.cn/?…` 和 `folialite://pair?…`——别把随手扫到的
     * 任何 URL 都当成本机的联动指令。
     */
    fun connectFromLinkText(text: String): Boolean {
        val uri = runCatching { android.net.Uri.parse(text.trim()) }.getOrNull() ?: return false
        val trustedHost = uri.scheme.equals("https", true) && uri.host.equals("dl.folia-ce.cn", true)
        val customScheme = uri.scheme.equals("folialite", true)
        if (!trustedHost && !customScheme) return false
        val host = uri.getQueryParameter("h")?.takeIf { it.isNotBlank() } ?: return false
        val port = uri.getQueryParameter("p")?.toIntOrNull() ?: DEFAULT_PORT
        val code = uri.getQueryParameter("c")?.filter { it.isDigit() }.orEmpty()
        val name = uri.getQueryParameter("n").orEmpty()
        connectFromLink(host, port, code, name)
        return true
    }

    /**
     * 从二维码链接连电脑（`https://dl.folia-ce.cn/?h=…&p=…&c=…` 或 `folialite://pair?…`）。
     *
     * 链接里带的是电脑上现显示的一次性配对码，不放 token——二维码会被截图转发。
     * 已经配对过（同 host 存着 token）就直接起轮询，token 失效时 pollOnce 会回来要新码。
     * 网络请求在后台线程跑，失败原因写进 [error]，设置页与状态轮询都能看到。
     */
    fun connectFromLink(host: String, port: Int, code: String, name: String) {
        if (host.isBlank()) return
        Prefs.lanTarget = "lan"
        Prefs.lanHost = host
        Prefs.lanPort = port.coerceIn(1024, 65535)
        if (name.isNotBlank()) Prefs.lanName = name
        peers.clear()
        peers.add(Peer(host, Prefs.lanPort, if (name.isNotBlank()) name else "Folia（$host）"))
        if (Prefs.lanToken?.isNotBlank() == true && Prefs.lanHost == host) {
            start()
            return
        }
        Thread {
            val message = connect(code)
            reportError(message)
        }.start()
    }

    /** 连接结果（失败原因）由这里回给界面；[connect] 本身跑在后台线程。 */
    fun reportError(message: String?) {
        error = message
    }

    /** 给设置页看的连接状态。 */
    fun statusJson(): String = JSONObject().apply {
        put("target", Prefs.lanTarget)
        put("connected", connected)
        put("scanning", scanning)
        put("host", Prefs.lanHost ?: "")
        put("port", Prefs.lanPort)
        put("name", Prefs.lanName ?: "")
        put("error", error ?: "")
        put("peers", JSONArray().apply {
            peers.forEach { peer ->
                put(JSONObject().put("host", peer.host).put("port", peer.port).put("name", peer.name))
            }
        })
    }.toString()

    private fun begin() {
        error = null
        Prefs.lanTarget = "lan"
        start()
    }

    /* ------------------------------------------------------------ 轮询 */

    private fun pollLoop(token: Int) {
        while (running.get() && generation.get() == token) {
            val ok = pollOnce()
            if (!running.get() || generation.get() != token) return
            sleep(if (ok) POLL_MS else RETRY_MS)
        }
    }

    private fun pollOnce(): Boolean {
        val host = Prefs.lanHost?.takeIf { it.isNotBlank() } ?: run {
            error = "还没连过电脑"
            connected = false
            return false
        }
        val token = Prefs.lanToken?.takeIf { it.isNotBlank() } ?: run {
            error = "还没配对"
            connected = false
            return false
        }
        val answer = request("http://$host:${Prefs.lanPort}/api/state", "GET", null, token, REQUEST_TIMEOUT_MS)
        if (answer.first == 401) {
            connected = false
            error = "配对失效了，重新扫一次并用新配对码连"
            Prefs.lanToken = null
            return false
        }
        val json = answer.second?.let { runCatching { JSONObject(it) }.getOrNull() }
        if (answer.first != 200 || json == null) {
            connected = false
            error = "连不上电脑（$host:${Prefs.lanPort}）"
            return false
        }
        if (connected.not()) {
            error = null
            // 刚连上（首次连接或断线重连）：队列和歌词必须强制拉一次。
            // 否则电脑那边的版本号还是上次的，「版本没变」就永远不拉，表现为
            // 「歌词/队列要切一次歌才出现」。
            lastQueueRev = -1
            lastLyricsRev = -1
            appliedLyricsTrack = ""
        }
        connected = true
        applyState(json)
        return true
    }

    private fun applyState(json: JSONObject) {
        // 时长在快照顶层（track 里只有标题/歌手/专辑），位置也一样。
        val durationMs = (json.optDouble("duration", 0.0) * 1000).toLong()
        val trackJson = json.optJSONObject("track")
        val track = trackJson?.let {
            val title = it.optString("title")
            val artist = it.optString("artist")
            val trackKey = "lan:" + it.optString("key").ifBlank { "$title|$artist" }
            // 模组接口没有封面：手机按歌名/歌手自己搜一张，命中再补进当前曲。
            val cover = CoverRepo.coverFor(title, artist) { url -> MediaRepo.updateExternalCover(trackKey, url) }
            Track(
                // 前缀让局域网曲目和系统媒体会话的 key 不会撞：撞了会误判成「同一首」而不重建。
                key = trackKey,
                title = title,
                artist = artist,
                album = it.optString("album"),
                durationMs = durationMs,
                coverUrl = cover,
                packageName = "lan",
                lookupTitle = title,
            )
        }
        val playing = json.optBoolean("playing", false)
        val positionMs = (json.optDouble("position", 0.0) * 1000).toLong()
        MediaRepo.applyExternal(
            track.takeIf { it != null && it.title.isNotBlank() },
            playing,
            positionMs,
            durationMs,
        )

        // 队列：状态里只带版本号和条数，正文等真变了再去 /api/queue 取整份。
        val queue = json.optJSONObject("queue")
        val queueVersion = queue?.optInt("rev", -1) ?: -1
        val queueLength = queue?.optInt("length", 0) ?: 0
        // 没有内容、或者还没拿到过（queueJson 为空），也要拉：这正是「必须切一次歌才出现」的根因。
        if (queueLength > 0 && (queueVersion != lastQueueRev || queueJson == null)) {
            lastQueueRev = queueVersion
            if (!fetchQueue()) lastQueueRev = -1
        }

        // 歌词：电脑把它屏幕上那份整份发过来，状态里只带版本号。
        val lyrics = json.optJSONObject("lyrics")
        val lyricsVersion = lyrics?.optInt("rev", -1) ?: -1
        val lyricsLines = lyrics?.optInt("lines", 0) ?: 0
        val currentKey = track?.key.orEmpty()
        // 换歌（哪怕版本号没变）也要重新取一次歌词；失败就把版本号清掉，下一次轮询重试。
        val lyricStale = lyricsLines > 1 && (lyricsVersion != lastLyricsRev || appliedLyricsTrack != currentKey)
        if (lyricStale) {
            lastLyricsRev = lyricsVersion
            if (!fetchLyrics()) lastLyricsRev = -1
        }
    }

    @Volatile private var lastLyricsRev = -1
    /** 已经成功套用过电脑歌词的曲目 key：换歌后必须重新取，不能只看版本号。 */
    @Volatile private var appliedLyricsTrack = ""

    /**
     * 取电脑上正在显示的歌词，交给 [com.folialite.lyrics.LyricRepo]。
     *
     * 为什么不用手机自己匹配：电脑那边有原版的歌词源和手动匹配结果，屏幕上是什么这里就是什么，
     * 而且逐字时间直接从宿主拿，不用再猜。
     */
    private fun fetchLyrics(): Boolean {
        val host = Prefs.lanHost ?: return false
        val token = Prefs.lanToken ?: return false
        val context = appContext ?: return false
        val answer = request("http://$host:${Prefs.lanPort}/api/lyrics", "GET", null, token, REQUEST_TIMEOUT_MS)
        val json = answer.second?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return false
        val trackKey = "lan:" + json.optString("key")
        val items = json.optJSONArray("lines") ?: return false
        if (items.length() < 2) return false
        val lines = ArrayList<com.folialite.lyrics.LyricLine>(items.length())
        for (index in 0 until items.length()) {
            val item = items.optJSONObject(index) ?: continue
            val wordsJson = item.optJSONArray("w")
            val words = ArrayList<com.folialite.lyrics.LyricWord>()
            if (wordsJson != null) {
                for (wordIndex in 0 until wordsJson.length()) {
                    val word = wordsJson.optJSONObject(wordIndex) ?: continue
                    words.add(
                        com.folialite.lyrics.LyricWord(
                            text = word.optString("t"),
                            startMs = (word.optDouble("s", 0.0) * 1000).toLong(),
                            endMs = (word.optDouble("e", 0.0) * 1000).toLong(),
                        ),
                    )
                }
            }
            lines.add(
                com.folialite.lyrics.LyricLine(
                    text = item.optString("t"),
                    startMs = (item.optDouble("s", 0.0) * 1000).toLong(),
                    endMs = (item.optDouble("e", 0.0) * 1000).toLong(),
                    translation = item.optString("tr").takeIf { it.isNotBlank() },
                    romanization = item.optString("ro").takeIf { it.isNotBlank() },
                    words = words,
                ),
            )
        }
        val doc = com.folialite.lyrics.LyricDoc(
            source = "电脑",
            title = json.optString("title"),
            artist = json.optString("artist"),
            lines = lines,
        )
        com.folialite.lyrics.LyricRepo.applyRemote(context, trackKey, doc)
        appliedLyricsTrack = trackKey
        return true
    }

    @Volatile private var lastQueueRev = -1

    /**
     * 取完整队列。
     *
     * 跑在轮询线程上，一次几百条、几十 KB；只在版本号变化时发生，所以切歌/改队列才有这一下。
     * 大列表直接放在状态里的话，700ms 一次轮询要反复搬运，手机就烫了。
     */
    private fun fetchQueue(): Boolean {
        val host = Prefs.lanHost ?: return false
        val token = Prefs.lanToken ?: return false
        val answer = request("http://$host:${Prefs.lanPort}/api/queue", "GET", null, token, REQUEST_TIMEOUT_MS)
        val json = answer.second?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return false
        val items = json.optJSONArray("items") ?: JSONArray()
        if (items.length() == 0) return false
        val current = json.optInt("index", -1)
        val entries = JSONArray()
        var cursor = 0
        for (position in 0 until items.length()) {
            val item = items.optJSONObject(position) ?: continue
            val absolute = item.optInt("index", position)
            if (absolute == current) cursor = position
            val title = item.optString("title")
            entries.put(
                JSONObject().apply {
                    // key 里带的是电脑队列里的绝对位置，点歌时原样发回去。
                    put("key", "lan:$absolute")
                    put("title", title)
                    put("artist", item.optString("artist"))
                    put("album", "")
                    put("duration", 0L)
                    put("packageName", "lan")
                    // 电脑不提供逐条封面，给一张本地生成的兜底图：队列里不会出现灰块。
                    put("cover", CoverRepo.fallbackCover(title))
                },
            )
        }
        queueJson = JSONObject()
            .put("entries", entries)
            .put("cursor", cursor)
        queueRev += 1
        return true
    }

    /* ------------------------------------------------------------ 控制 */

    fun control(action: String, seekMs: Long = -1) {
        val mapped = when (action) {
            "prev", "next", "toggle", "play", "pause" -> action
            "seek" -> if (seekMs >= 0) "seek" else return
            else -> return
        }
        val value: Any? = if (mapped == "seek") seekMs / 1000.0 else null
        command(mapped, value)
    }

    fun selectQueueItem(key: String): Boolean {
        val index = key.removePrefix("lan:").toIntOrNull() ?: return false
        command("playIndex", index)
        return true
    }

    fun shuffle(): Boolean {
        command("shuffle", null)
        return true
    }

    fun setMuted(muted: Boolean) = command("mute", muted)

    private fun command(cmd: String, value: Any?) {
        val host = Prefs.lanHost ?: return
        val token = Prefs.lanToken ?: return
        val body = JSONObject().apply {
            put("cmd", cmd)
            if (value != null) put("value", value)
        }.toString()
        commandExecutor.execute {
            val answer = request("http://$host:${Prefs.lanPort}/api/cmd", "POST", body, token, REQUEST_TIMEOUT_MS)
            if (answer.first != 200) {
                error = "电脑拒绝操作（${answer.first}）"
            } else {
                // 命令落地后马上刷一帧，按下按钮到画面变化不用等下一个 700ms。
                pollOnce()
            }
        }
    }

    /* ------------------------------------------------------------ HTTP */

    /**
     * 一次最简单的 HTTP 请求：返回 (状态码, 正文)，连不上时状态码是 0。
     *
     * 不复用 util.Http 是因为这里要区分 401 和「连不上」——前者说明配对失效，
     * 后者只是电脑关了，两件事界面要说不同的话。
     */
    private fun request(
        url: String,
        method: String,
        body: String?,
        token: String?,
        timeoutMs: Int,
    ): Pair<Int, String?> {
        var connection: HttpURLConnection? = null
        return try {
            connection = (URL(url).openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = false
                setRequestProperty("Accept", "application/json")
                if (token != null) setRequestProperty("x-folia-token", token)
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json")
                    outputStream.use { it.write(body.toByteArray()) }
                }
            }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val text = stream?.bufferedReader()?.use { it.readText() }
            code to text
        } catch (_: Exception) {
            0 to null
        } finally {
            connection?.disconnect()
        }
    }

    private fun sleep(ms: Long) {
        try {
            Thread.sleep(ms)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
        }
    }
}
