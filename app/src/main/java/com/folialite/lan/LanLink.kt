package com.folialite.lan

import android.content.Context
import android.os.SystemClock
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
    /** 一份队列最多为多少行去搜真封面：再多也翻不到底，还会把搜索接口打到限流。 */
    private const val MAX_COVER_LOOKUPS = 400
    /** 连续多少帧没有曲目才认为电脑真的停了（700ms 一帧 → 约 2 秒）。 */
    private const val NO_TRACK_FALLBACK_POLLS = 3
    /** 电脑有歌词但手机没套上时，隔多久重拉一次。 */
    private const val LYRICS_RETRY_MS = 5_000L
    private const val REQUEST_TIMEOUT_MS = 2_500
    /** 整份逐字歌词可能上百 KB：给它比状态轮询更长的读超时，慢 Wi-Fi 下别一超时就当没有。 */
    private const val LYRICS_TIMEOUT_MS = 6_000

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

    /** 电脑正在用的主题（强调色 + 关键词高亮色）；手机在电脑版下直接套用。 */
    @Volatile private var lanTheme: JSONObject? = null

    /** 电脑上可选的歌词样式/背景 + 当前选中项，由模组 client 从 folium.visualizer 读出来。 */
    @Volatile private var lanStyles: JSONObject? = null

    /** 电脑音量（0..1）和静音；联动设置里的音量条用它回显。 */
    @Volatile private var lanVolume: Float = 0f
    @Volatile private var lanMuted: Boolean = false

    fun stylesJson(): JSONObject? = lanStyles

    fun volume(): Float = lanVolume

    fun muted(): Boolean = lanMuted

    /** 调电脑音量（0..1）；和电脑上拖音量条一样。 */
    fun setVolume(value: Float) {
        command("volume", value.coerceIn(0f, 1f))
    }

    /** 让电脑切歌词样式；id 来自 stylesJson 的 modes。 */
    fun setStyle(id: String) {
        if (id.isNotBlank()) command("setStyle", id)
    }

    /** 让电脑切背景；id 来自 stylesJson 的 backgrounds。 */
    fun setBackground(id: String) {
        if (id.isNotBlank()) command("setBackground", id)
    }

    /** 让电脑改动画强度：calm / normal / chaotic。 */
    fun setIntensity(value: String) {
        if (value.isNotBlank()) command("setIntensity", value)
    }

    /** 改电脑当前样式的一项或几项参数；patchJson 是 `{key: value}`。 */
    fun setTuning(mode: String, patchJson: String) {
        if (mode.isBlank()) return
        val patch = runCatching { JSONObject(patchJson) }.getOrNull() ?: return
        if (patch.length() == 0) return
        command("setTuning", JSONObject().put("mode", mode).put("patch", patch))
    }

    /** 电脑当前样式的参数恢复默认（内置样式写回 defaultValue），动画强度回「标准」。 */
    fun resetStyle() {
        command("resetStyle", null)
    }

    /** 电脑那边到底有没有歌词（状态里只带行数和这份歌词属于哪首）。 */
    @Volatile private var remoteLyricsLines = 0
    /** 状态里那份歌词的曲目 key；老模组不写这个字段时留空，按「有歌词就算」。 */
    @Volatile private var remoteLyricsKey = ""

    /**
     * 电脑那边有没有**当前这首**的歌词。
     *
     * 只看行数不行：切歌瞬间状态里还是上一首的歌词（行数 > 1），手机就会一直等一份永远不来的
     * 文档；带上 key 才能分清「电脑有这首的歌词」和「电脑还停在上一首」。
     */
    fun hasRemoteLyricsFor(trackKey: String): Boolean {
        if (remoteLyricsLines <= 1) return false
        val lyricsKey = remoteLyricsKey.trim()
        if (lyricsKey.isEmpty()) return true
        return trackKey == "lan:$lyricsKey"
    }

    /**
     * 「现在就重拉一次歌词」：轮询线程在 700ms 内会看到版本号被清掉，立刻去取。
     * 歌词被清空/本地匹配抢跑时，不用干等 5 秒的自愈间隔。
     */
    fun requestLyricsNow() {
        lastLyricsRev = -1
        lastLyricsFetchAt = 0L
        lastLyricsAttemptTrack = ""
    }

    fun themeJson(): JSONObject? = lanTheme

    fun revision(): Int = queueRev

    fun queueSnapshot(): JSONObject? = queueJson

    /* ------------------------------------------------------------ 开关 */

    fun startIfEnabled() {
        if (Prefs.foliaLinkEnabled && Prefs.lanTarget == "lan") start()
    }

    fun start() {
        // 总开关关着就什么都不做（设置里关掉后连重启都不用，下一次 start 自己就不起）。
        if (!Prefs.foliaLinkEnabled) {
            stop()
            return
        }
        if (running.getAndSet(true)) return
        /*
         * 不要一开就抢占 MediaRepo：电脑没在放（或者还没连上）的时候，手机自己的播放器
         * （网易云、QQ 音乐…）还得能读。接管是 applyState 里「电脑真有歌」时才发生的，
         * 电脑没歌就回退系统媒体，两边都能用。
         */
        val token = generation.incrementAndGet()
        pollExecutor.execute { pollLoop(token) }
    }

    fun stop() {
        running.set(false)
        generation.incrementAndGet()
        connected = false
        queueJson = null
        queueRows = emptyList()
        queueCoverGeneration += 1
        lastLyricsRev = -1
        lastQueueRev = -1
        appliedLyricsTrack = ""
        lastLyricsAttemptTrack = ""
        remoteLyricsLines = 0
        remoteLyricsKey = ""
        lanStyles = null
        lanVolume = 0f
        lanMuted = false
        MediaRepo.setExternalActive(false)
        // 歌词解除远端锁定，回到本机匹配（否则断开后一直停在「等待电脑发送歌词」）。
        runCatching { com.folialite.lyrics.LyricRepo.onLanDisconnected() }
    }

    /** 换目标/换连接时用：先停再起，旧线程靠 generation 自己退出。 */
    fun restart() {
        stop()
        if (Prefs.foliaLinkEnabled && Prefs.lanTarget == "lan") start()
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
                "pair-window-closed" -> "电脑上先打开「安卓遥控器」设置页，再扫一次"
                "pair-blocked" -> "电脑暂停配对了（连续猜错），等一分钟再试"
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
        // 参数放在 # 片段里（浏览器不会把它发给网站）；老二维码是 ? 查询，两种都认。
        val raw = uri.fragment?.takeIf { it.contains("=") } ?: uri.query.orEmpty()
        val params = runCatching { android.net.Uri.parse("https://folia.invalid/?$raw") }.getOrNull() ?: return false
        val host = params.getQueryParameter("h")?.takeIf { it.isNotBlank() } ?: return false
        val port = params.getQueryParameter("p")?.toIntOrNull() ?: DEFAULT_PORT
        val code = params.getQueryParameter("c")?.filter { it.isDigit() }.orEmpty()
        val name = params.getQueryParameter("n").orEmpty()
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
            lastLyricsAttemptTrack = ""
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
            // 电脑模组现在会带当前封面 URL；能直接加载就直接用，拿不到再按歌名/歌手自己搜。
            val remoteCover = it.optString("cover").takeIf { url ->
                url.startsWith("https://") || url.startsWith("http://") || url.startsWith("data:image/")
            }
            val cover = remoteCover ?: CoverRepo.coverFor(title, artist) { url -> MediaRepo.updateExternalCover(trackKey, url) }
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
        // 电脑的主题：手机在电脑版下直接套用（强调色、关键词高亮），不再自己生成。
        lanTheme = json.optJSONObject("theme")?.takeIf { it.length() > 0 }
        // 电脑上的歌词样式/背景列表：手机联动设置里直接列出来，点一个发命令回去。
        lanStyles = json.optJSONObject("styles")?.takeIf { it.length() > 0 }
        // 电脑音量/静音：联动设置里的音量条回显，拖一下把 volume 命令发回去。
        lanVolume = json.optDouble("volume", 0.0).toFloat().coerceIn(0f, 1f)
        lanMuted = json.optBoolean("muted", false)
        /*
         * 谁在放谁说了算：
         *   · 电脑真有歌 → 接管 MediaRepo（手机显示电脑的内容，系统会话暂停轮询）；
         *   · 电脑没歌 / 还没连上 → 交回系统媒体，手机自己的播放器（网易云、QQ 音乐…）照样能读。
         * 以前是一开电脑版就永久接管，结果电脑没在放时手机上放网易云也读不出来。
         */
        val hasTrack = track != null && track.title.isNotBlank()
        /*
         * 切歌瞬间电脑可能有一两帧没带曲目：别立刻交回系统媒体，否则 current 被清空、
         * 歌词反复重置成「匹配中」。连续几帧都没有曲目才算电脑真的停了。
         */
        if (hasTrack) {
            noTrackPolls = 0
            if (!MediaRepo.isExternal()) MediaRepo.setExternalActive(true)
        } else if (MediaRepo.isExternal()) {
            noTrackPolls += 1
            if (noTrackPolls >= NO_TRACK_FALLBACK_POLLS) {
                MediaRepo.setExternalActive(false)
                return
            }
        }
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
        remoteLyricsLines = lyricsLines
        remoteLyricsKey = lyrics?.optString("key").orEmpty()
        val currentKey = track?.key.orEmpty()
        // 电脑那边这份歌词是不是当前这首的：不是就别拿它当「有歌词」，也别为它反复拉。
        val remoteHasCurrent = hasRemoteLyricsFor(currentKey)
        // 换歌（哪怕版本号没变）也要重新取一次歌词；同一首没套上时靠下面的 5 秒自愈，不每帧重拉。
        val lyricStale = remoteHasCurrent &&
            (lyricsVersion != lastLyricsRev ||
                (appliedLyricsTrack != currentKey && lastLyricsAttemptTrack != currentKey))
        /*
         * 自愈：电脑明明有这首的歌词，手机却没在用（本地匹配抢跑、歌词被清空后没重拉、
         * 或某次拉取失败之后再没重试），表现就是「一直匹配中 / 只剩音符，重启 App 才有」。
         * 只要发现没套上，就每 5 秒重拉一次。
         */
        val nowMs = SystemClock.elapsedRealtime()
        val notApplied = currentKey.isNotBlank() && remoteHasCurrent &&
            !com.folialite.lyrics.LyricRepo.remoteApplied(currentKey) &&
            nowMs - lastLyricsFetchAt > LYRICS_RETRY_MS
        if (lyricStale || notApplied) {
            lastLyricsRev = lyricsVersion
            lastLyricsFetchAt = nowMs
            lastLyricsAttemptTrack = currentKey
            if (!fetchLyrics()) lastLyricsRev = -1
        }
    }

    @Volatile private var lastLyricsRev = -1
    /** 上次尝试拉歌词的时间；见自愈重试。 */
    @Volatile private var lastLyricsFetchAt = 0L
    /** 已经成功套用过电脑歌词的曲目 key：换歌后必须重新取，不能只看版本号。 */
    @Volatile private var appliedLyricsTrack = ""
    /** 这一首已经为它尝试过一次拉取：失败后交给 5 秒自愈，别每 700ms 重拉一整份歌词。 */
    @Volatile private var lastLyricsAttemptTrack = ""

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
        val answer = request("http://$host:${Prefs.lanPort}/api/lyrics", "GET", null, token, LYRICS_TIMEOUT_MS)
        val json = answer.second?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return false
        // 老模组可能不写 key：退回「标题|歌手」，和状态里的兜底 key 保持同一种形状。
        val rawKey = json.optString("key").trim()
            .ifBlank { "${json.optString("title")}|${json.optString("artist")}" }
        val trackKey = "lan:$rawKey"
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
        // 只有真的套上了才记「这首已经用远端歌词」：否则自愈重试会误以为成功，
        // 界面就一直停在空歌词上。
        if (com.folialite.lyrics.LyricRepo.remoteApplied(MediaRepo.current?.key ?: trackKey)) {
            appliedLyricsTrack = MediaRepo.current?.key ?: trackKey
        }
        // 回执：电脑等这个握手，没收到会重推（切歌太快时丢的那份靠它补）。
        ack("lyrics", json.optInt("rev", 0))
        return true
    }

    /** 告诉电脑「这份我收到了」。失败无所谓，电脑超时会自己重推。 */
    private fun ack(kind: String, rev: Int) {
        if (rev <= 0) return
        val host = Prefs.lanHost ?: return
        val token = Prefs.lanToken ?: return
        val body = JSONObject().put("kind", kind).put("rev", rev).toString()
        commandExecutor.execute {
            runCatching {
                request("http://$host:${Prefs.lanPort}/api/ack", "POST", body, token, REQUEST_TIMEOUT_MS)
            }
        }
    }

    @Volatile private var lastQueueRev = -1
    /** 连续多少帧电脑没给曲目；见 applyState 里的防抖。 */
    @Volatile private var noTrackPolls = 0

    /** 队列里一行：绝对位置 + 歌名/歌手 + 当前封面（占位或真图）。 */
    private class QueueRow(val absolute: Int, val title: String, val artist: String) {
        @Volatile var cover: String = ""
        /** 已经拿到真封面（不是占位图）。 */
        @Volatile var resolved: Boolean = false
    }

    @Volatile private var queueRows: List<QueueRow> = emptyList()
    @Volatile private var queueCursor = 0
    private val queueLock = Any()
    /** 换一次队列就 +1，老的补封面线程看到代次变了就自己退出。 */
    @Volatile private var queueCoverGeneration = 0

    /**
     * 取完整队列。
     *
     * 跑在轮询线程上，一次几百条、几十 KB；只在版本号变化时发生，所以切歌/改队列才有这一下。
     * 大列表直接放在状态里的话，700ms 一次轮询要反复搬运，手机就烫了。
     *
     * 封面：先全部给本地占位图（列表不留灰块），再开一条低优先级线程按 4 首/秒 逐行补真图，
     * 每拿到 6 张重建一次队列 JSON——手机上看到的就是「先有图、慢慢变真」。
     */
    private fun fetchQueue(): Boolean {
        val host = Prefs.lanHost ?: return false
        val token = Prefs.lanToken ?: return false
        val answer = request("http://$host:${Prefs.lanPort}/api/queue", "GET", null, token, REQUEST_TIMEOUT_MS)
        val json = answer.second?.let { runCatching { JSONObject(it) }.getOrNull() } ?: return false
        val items = json.optJSONArray("items") ?: JSONArray()
        if (items.length() == 0) return false
        val current = json.optInt("index", -1)
        val rows = ArrayList<QueueRow>(items.length())
        var cursor = 0
        for (position in 0 until items.length()) {
            val item = items.optJSONObject(position) ?: continue
            val absolute = item.optInt("index", position)
            if (absolute == current) cursor = position
            val title = item.optString("title")
            val row = QueueRow(absolute, title, item.optString("artist"))
            // 先塞占位图：队列立即可画，不用等联网。
            val cached = CoverRepo.cachedCover(title, row.artist)
            row.cover = cached ?: CoverRepo.fallbackCover(title)
            row.resolved = cached != null
            rows.add(row)
        }
        synchronized(queueLock) {
            queueRows = rows
            queueCursor = cursor
            rebuildQueueJsonLocked()
        }
        startQueueCoverLoader(rows)
        ack("queue", json.optInt("rev", 0))
        return true
    }

    /** 按队列行重新拼 queueJson；调用方持 [queueLock] 或本身就是唯一写者。 */
    private fun rebuildQueueJsonLocked() {
        val entries = JSONArray()
        queueRows.forEach { row ->
            entries.put(
                JSONObject().apply {
                    // key 里带的是电脑队列里的绝对位置，点歌时原样发回去。
                    put("key", "lan:${row.absolute}")
                    put("title", row.title)
                    put("artist", row.artist)
                    put("album", "")
                    put("duration", 0L)
                    put("packageName", "lan")
                    put("cover", row.cover)
                },
            )
        }
        queueJson = JSONObject()
            .put("entries", entries)
            .put("cursor", queueCursor)
        queueRev += 1
    }

    /**
     * 逐行补真封面。
     *
     * 限速 4 首/秒、每份队列最多查 [MAX_COVER_LOOKUPS] 首：QQ 的搜索接口被短时间打几百次会限流，
     * 而且再长的队列用户也翻不到底。换队列/断开时代次变了就停，不留下野线程。
     */
    private fun startQueueCoverLoader(rows: List<QueueRow>) {
        val generation = ++queueCoverGeneration
        Thread {
            var resolved = 0
            var checked = 0
            var dirty = false
            for (row in rows) {
                if (generation != queueCoverGeneration || !running.get()) return@Thread
                if (row.resolved) continue
                if (checked >= MAX_COVER_LOOKUPS) break
                checked += 1
                val url = runCatching { CoverRepo.lookup(row.title, row.artist) }.getOrNull()
                if (url != null && generation == queueCoverGeneration) {
                    row.cover = url
                    row.resolved = true
                    resolved += 1
                    dirty = true
                }
                // 攒几首再推一次，避免每秒几十次状态重绘。
                if (dirty && resolved % 6 == 0) {
                    synchronized(queueLock) { if (generation == queueCoverGeneration) rebuildQueueJsonLocked() }
                    dirty = false
                }
                sleep(250L)
            }
            if (dirty && generation == queueCoverGeneration) {
                synchronized(queueLock) { if (generation == queueCoverGeneration) rebuildQueueJsonLocked() }
            }
        }.apply {
            name = "lan-queue-covers"
            isDaemon = true
        }.start()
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
