package com.folialite.lyrics

import org.json.JSONObject
import java.io.File
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest

/** 只管理 filesDir/lyrics。编辑稿另存，清理缓存和淘汰都不会删除编辑稿。 */
internal class LyricDiskCache(
    private val directory: File,
    private val limitBytes: Long = 2L * 1024 * 1024 * 1024,
) {
    data class Stats(val bytes: Long, val count: Int)

    @Volatile private var snapshot: Stats? = null

    /** 首次统计后，所有修改都在同一把锁内更新快照。多个页面轮询只读取一个引用。 */
    fun stats(): Stats = snapshot ?: synchronized(this) {
        snapshot ?: scan().also { snapshot = it }
    }

    private fun scan(): Stats {
        var bytes = 0L
        var count = 0
        directory.listFiles()?.forEach { file ->
            if (file.isFile && file.name != TEMP_NAME) {
                bytes += file.length()
                count++
            }
        }
        return Stats(bytes, count)
    }

    private fun fileFor(trackKey: String): File {
        // 沿用现有缓存文件名，升级后仍能命中。
        val digest = MessageDigest.getInstance("MD5").digest(trackKey.toByteArray())
            .joinToString("") { "%02x".format(it) }
        return File(directory, "$digest.json")
    }

    @Synchronized
    fun put(trackKey: String, json: JSONObject) = write(fileFor(trackKey), json)

    @Synchronized
    fun read(trackKey: String, accepts: (JSONObject) -> Boolean): JSONObject? {
        val file = fileFor(trackKey)
        if (!file.isFile) return null
        val json = runCatching { JSONObject(file.readText()) }.getOrNull()
        if (json == null || !accepts(json)) {
            delete(file)
            return null
        }
        json.put("hits", json.optInt("hits", 0) + 1)
        // 存储已满时，计数写不进去也仍可使用已经读取的歌词。
        runCatching { write(file, json) }
        return json
    }

    private fun write(file: File, json: JSONObject) {
        directory.mkdirs()
        val stats = stats()
        val existed = file.isFile
        val oldBytes = file.length()
        val temp = File(directory, TEMP_NAME)
        try {
            temp.writeText(json.toString())
            Files.move(temp.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
        } catch (error: java.io.IOException) {
            temp.delete()
            throw error
        }
        val bytes = stats.bytes - oldBytes + file.length()
        snapshot = Stats(bytes, if (existed) stats.count else stats.count + 1)
        if (bytes > limitBytes) evict()
    }

    @Synchronized
    fun remove(trackKey: String) = delete(fileFor(trackKey))

    private fun delete(file: File) {
        val size = file.length()
        if (file.delete()) snapshot = snapshot?.let { Stats(it.bytes - size, it.count - 1) }
    }

    @Synchronized
    fun clear() {
        directory.listFiles()?.forEach { if (it.isFile) it.delete() }
        snapshot = scan()
    }

    /** 只有超出上限时才遍历目录，先淘汰命中次数少的，同次数先淘汰最旧的。 */
    private fun evict() {
        val ranked = directory.listFiles()?.filter { it.isFile && it.name != TEMP_NAME }?.map { file ->
            val hits = runCatching { JSONObject(file.readText()).optInt("hits", 0) }.getOrDefault(0)
            Triple(file, hits, file.lastModified())
        }?.sortedWith(compareBy<Triple<File, Int, Long>> { it.second }.thenBy { it.third }) ?: return
        for ((file, _, _) in ranked) {
            if (stats().bytes <= limitBytes) break
            delete(file)
        }
    }

    private companion object {
        const val TEMP_NAME = ".lyric.tmp"
    }
}
