package com.folialite

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/**
 * Native source of truth for every WebView setting.
 *
 * Both the system-WebView build and the Gecko build use the same package and
 * therefore the same JSON file. Overlay/lock/remote/wallpaper WebViews read the same store
 * instead of keeping a per-origin localStorage copy.
 *
 * 每次实际变更还会在 `filesDir/settings-timeline/timeline.json` 追加一条带 rev / 时间 / 写入方
 * （main / stage / app）的时间轴记录。壁纸层和主界面可能一前一后各自改设置：主界面回到前台时
 * 用 `revision()` 和页面自己看到的 rev 比较，原生时间轴更新就重新加载页面，把新设置读回来。
 */
internal class SettingsStore(
    directory: File,
    legacySnapshot: String? = null,
    private val onChange: (String?, String?, String) -> Unit = { _, _, _ -> },
) {
    private companion object {
        const val TIMELINE_LIMIT = 200
        const val TIMELINE_VALUE_LIMIT = 160
    }

    private val lock = Any()
    private val file = File(directory, "ui-settings.json")
    private val timelineFile = File(directory, "settings-timeline/timeline.json")
    private var values = readObject(file) ?: JSONObject()
    private val timeline = JSONArray()
    @Volatile private var revision = 0L
    private var lastWriteAt = 0L
    private var lastWriter = ""
    private var settingsDirty = false
    private var timelineDirty = false

    init {
        readObject(timelineFile)?.let { obj ->
            revision = obj.optLong("rev", 0L)
            lastWriteAt = obj.optLong("updatedAt", 0L)
            lastWriter = obj.optString("writer", "")
            obj.optJSONArray("entries")?.let { entries ->
                for (i in maxOf(0, entries.length() - TIMELINE_LIMIT) until entries.length()) {
                    timeline.put(entries.opt(i))
                }
            }
        }
        // 已明确清空的设置不能在下次启动时被 1.2.5 快照重新填回。
        if (!file.exists() && !legacySnapshot.isNullOrBlank() && mergeMissing(legacySnapshot)) {
            settingsDirty = true
            flushLocked()
        }
    }

    fun revision(): Long = revision

    fun timelineJson(): String = synchronized(lock) {
        JSONObject().apply {
            put("rev", revision)
            put("updatedAt", lastWriteAt)
            put("writer", lastWriter)
            put("entries", timeline)
        }.toString()
    }

    fun all(): String = synchronized(lock) { values.toString() }
    fun get(key: String): String = synchronized(lock) { values.optString(key, "") }
    fun keys(): String = synchronized(lock) { JSONArray(values.keys().asSequence().toList()).toString() }

    fun set(key: String, value: String, writer: String = "app") = change(key, value, writer) {
        if (values.has(key) && values.optString(key) == value) return@change false
        values.put(key, value)
        true
    }

    fun remove(key: String, writer: String = "app") = change(key, null, writer) {
        values.remove(key) != null
    }

    fun clear(writer: String = "app") = change(null, null, writer) {
        if (values.length() == 0) return@change false
        values = JSONObject()
        true
    }

    fun importAll(raw: String, writer: String = "app") = change(null, null, writer) { mergeMissing(raw) }

    private fun mergeMissing(raw: String): Boolean {
        val incoming = runCatching { JSONObject(raw) }.getOrNull() ?: return false
        val before = values.length()
        incoming.keys().forEach { key ->
            if (key != "__folia_sync_at" && !values.has(key)) values.put(key, incoming.optString(key))
        }
        return values.length() != before
    }

    // 比较、落盘和版本号更新是一次操作。监听器会回读、写入设置，必须在释放锁后调用。
    private inline fun change(key: String?, value: String?, writer: String, update: () -> Boolean) {
        val changed = synchronized(lock) {
            val modified = update()
            if (modified) {
                recordLocked(key ?: "*", value, writer)
                settingsDirty = true
                timelineDirty = true
            }
            flushLocked()
            modified
        }
        if (changed) onChange(key, value, writer)
    }

    /** 追加一条时间轴记录并落盘。调用方已持有 lock。 */
    private fun recordLocked(key: String, value: String?, writer: String) {
        revision += 1
        lastWriteAt = System.currentTimeMillis()
        lastWriter = writer
        val entry = JSONObject().apply {
            put("rev", revision)
            put("at", lastWriteAt)
            put("writer", writer)
            put("key", key)
            if (value == null) {
                put("removed", true)
            } else {
                put("value", if (value.length <= TIMELINE_VALUE_LIMIT) value else value.substring(0, TIMELINE_VALUE_LIMIT) + "…")
            }
        }
        timeline.put(entry)
        while (timeline.length() > TIMELINE_LIMIT) timeline.remove(0)
    }

    private fun flushLocked() {
        if (settingsDirty) settingsDirty = !replaceFile(file, values.toString())
        if (!settingsDirty && timelineDirty) timelineDirty = !replaceFile(timelineFile, timelineJson())
    }

    private fun readObject(target: File): JSONObject? = runCatching {
        if (target.isFile) JSONObject(target.readText()) else null
    }.getOrNull()

    /** 同目录原子替换，失败保留旧文件，下一次写入时重试。 */
    private fun replaceFile(target: File, contents: String): Boolean = runCatching {
        target.parentFile?.mkdirs()
        val temp = File(target.parentFile, "${target.name}.tmp")
        temp.writeText(contents)
        Files.move(temp.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
    }.isSuccess
}
