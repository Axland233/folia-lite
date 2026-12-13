package com.folialite

import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Small file-manager backend for the Lite mods screen. The right pane may
 * browse the whole shared storage; the left pane is always the mods folder.
 * Only directories that contain a valid mod.json can be copied or moved.
 *
 * 失败一律回 `code`（给网页按当前语言翻译）+ `error`（中文兜底，日志和旧版用）；
 * 需要名字的错误再带 `name`。原生这边不做 i18n。
 */
object LiteFileManager {
    fun list(context: Context, rawPath: String?): JSONObject {
        val requested = rawPath?.takeIf { it.isNotBlank() }
            ?: Environment.getExternalStorageDirectory().absolutePath
        val modsRoot = ModStore.root(context)
        // The left pane's path comes from modsPath(); resolve it through
        // ModStore so storage moves between internal/external do not leave an
        // empty stale path behind.
        val directory = if (requested == modsRoot.absolutePath || requested == ModStore.displayPath(context)) {
            modsRoot
        } else {
            File(requested)
        }
        if (!directory.exists()) return error("no_dir", "目录不存在")
        if (!directory.isDirectory) return error("not_dir", "不是目录")
        if (!directory.canRead()) return error("no_read_permission", "没有读取权限")
        val entries = JSONArray()
        directory.listFiles()
            ?.sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))
            ?.forEach { file ->
                entries.put(JSONObject().apply {
                    put("name", file.name)
                    put("path", file.absolutePath)
                    put("dir", file.isDirectory)
                    put("size", if (file.isFile) file.length() else 0L)
                    put("mod", file.isDirectory && isModDir(file))
                    put("zip", file.isFile && file.extension.equals("zip", ignoreCase = true))
                })
            }
        return JSONObject().apply {
            put("ok", true)
            put("path", directory.absolutePath)
            put("parent", directory.parentFile?.absolutePath ?: directory.absolutePath)
            put("entries", entries)
        }
    }

    fun copy(context: Context, src: String, dst: String, move: Boolean): JSONObject {
        val source = File(src)
        val destination = File(dst)
        if (!source.exists()) return error("no_source", "源文件不存在")
        if (!source.isDirectory) return error("copy_dir_only", "只能复制模组文件夹")
        if (!isModDir(source)) return error("not_mod", "不是有效模组：缺少 mod.json")
        if (!destination.isDirectory) return error("dest_not_dir", "目标不是目录")
        if (destination.absolutePath.startsWith(source.absolutePath + File.separator)) {
            return error("copy_into_self", "不能复制到自身内部")
        }
        val target = File(destination, source.name)
        if (target.exists()) return error("dest_exists", "目标已存在：${source.name}", source.name)
        return try {
            if (move) {
                if (!source.renameTo(target)) {
                    source.copyRecursively(target, overwrite = false)
                    source.deleteRecursively()
                }
            } else {
                source.copyRecursively(target, overwrite = false)
            }
            JSONObject().put("ok", true).put("target", target.absolutePath)
        } catch (failure: Exception) {
            runCatching { if (target.exists()) target.deleteRecursively() }
            error("copy_failed", failure.message ?: "复制失败")
        }
    }

    fun zipMod(src: String, dst: String): JSONObject {
        val source = File(src)
        val destination = File(dst)
        if (!source.isDirectory || !isModDir(source)) return error("export_dir_only", "只能导出有效模组文件夹")
        val parent = source.parentFile ?: return error("bad_mod_path", "模组路径无效")
        if (!destination.isDirectory) return error("dest_not_dir", "目标不是目录")
        val target = File(destination, "${source.name}.zip")
        if (target.exists()) return error("dest_exists", "目标已存在：${target.name}", target.name)
        return try {
            java.util.zip.ZipOutputStream(target.outputStream().buffered()).use { zip ->
                source.walkTopDown().filter { it.isFile }.forEach { file ->
                    val relative = file.relativeTo(parent).invariantSeparatorsPath
                    zip.putNextEntry(java.util.zip.ZipEntry(relative))
                    file.inputStream().use { input -> input.copyTo(zip) }
                    zip.closeEntry()
                }
            }
            JSONObject().put("ok", true).put("target", target.absolutePath)
        } catch (failure: Exception) {
            runCatching { target.delete() }
            error("export_failed", failure.message ?: "导出失败")
        }
    }

    fun delete(path: String): JSONObject {
        val file = File(path)
        if (!file.exists()) return error("no_file", "文件不存在")
        return try {
            if (!file.deleteRecursively()) error("delete_failed", "删除失败")
            JSONObject().put("ok", true)
        } catch (failure: Exception) {
            error("delete_failed", failure.message ?: "删除失败")
        }
    }

    fun inspectZip(zipPath: String): JSONObject {
        val zip = File(zipPath)
        if (!zip.isFile || !zip.extension.equals("zip", ignoreCase = true)) {
            return error("pick_zip", "请选择一个 zip 文件")
        }
        return try {
            java.util.zip.ZipInputStream(zip.inputStream().buffered()).use { input ->
                while (true) {
                    val entry = input.nextEntry ?: break
                    if (entry.isDirectory) continue
                    if (entry.name.substringAfterLast('/') != "mod.json") continue
                    val text = input.readBytes().toString(Charsets.UTF_8)
                    val id = JSONObject(text).optString("id")
                    if (id.isBlank()) return error("mod_json_no_id", "mod.json 缺少 id")
                    return JSONObject().put("ok", true).put("id", id)
                }
            }
            error("zip_no_manifest", "压缩包缺少 mod.json")
        } catch (failure: Exception) {
            error("invalid_zip", failure.message ?: "不是有效模组压缩包")
        }
    }

    fun extractMod(context: Context, zipPath: String): JSONObject {
        val zip = File(zipPath)
        if (!zip.isFile || !zip.extension.equals("zip", ignoreCase = true)) {
            return error("pick_zip", "请选择一个 zip 文件")
        }
        val result = ModStore.importZip(context, Uri.fromFile(zip))
        return if (result.optBoolean("ok")) {
            JSONObject().put("ok", true).put("id", result.optString("id"))
        } else {
            error(result.optString("code", "extract_failed"), result.optString("error", "解压失败"))
        }
    }

    fun isModDir(directory: File): Boolean {
        if (!directory.isDirectory) return false
        val manifest = File(directory, "mod.json")
        if (!manifest.isFile) return false
        return runCatching {
            JSONObject(manifest.readText()).optString("id").isNotBlank()
        }.getOrDefault(false)
    }

    fun hasAllFilesAccess(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            true
        }
    }

    private fun error(code: String, message: String, name: String? = null): JSONObject =
        JSONObject().put("ok", false).put("code", code).put("error", message).apply {
            if (name != null) put("name", name)
        }
}
