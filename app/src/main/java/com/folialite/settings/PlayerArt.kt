package com.folialite.settings

import android.graphics.BitmapFactory
import android.util.Base64
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL

private const val maxBytes = 6 * 1024 * 1024
private val decoding = Semaphore(3)
private val covers = object : LruCache<String, ImageBitmap>(12 * 1024 * 1024) {
    override fun sizeOf(key: String, value: ImageBitmap) = key.length * 2 + value.width * value.height * 4
}

// Never pass an arbitrary path or content URI from a web message to the filesystem.
private fun readImage(src: String): ByteArray? {
    if (src.startsWith("data:image/")) {
        val comma = src.indexOf(',')
        if (comma !in 15..90 || !src.substring(0, comma).endsWith(";base64") || src.length > 8 * 1024 * 1024) return null
        return Base64.decode(src.substring(comma + 1), Base64.DEFAULT)
    }
    if (!src.startsWith("https://") && !src.startsWith("http://")) return null
    val url = URL(src)
    if (url.userInfo != null || url.host.isEmpty()) return null
    val connection = url.openConnection() as HttpURLConnection
    return try {
        connection.connectTimeout = 4000
        connection.readTimeout = 4500
        if (connection.responseCode !in 200..299 || connection.contentLength > maxBytes) return null
        connection.inputStream.use { input ->
            val out = ByteArrayOutputStream()
            val chunk = ByteArray(16384)
            while (true) {
                val n = input.read(chunk)
                if (n < 0) break
                if (out.size() + n > maxBytes) return null
                out.write(chunk, 0, n)
            }
            out.toByteArray()
        }
    } finally {
        connection.disconnect()
    }
}

private fun decodeCover(src: String, limit: Int): ImageBitmap? {
    val bytes = readImage(src) ?: return null
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    val side = maxOf(options.outWidth, options.outHeight)
    if (side !in 1..32768) return null
    options.inJustDecodeBounds = false
    options.inSampleSize = 1
    while (side / options.inSampleSize > limit) options.inSampleSize *= 2
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)?.asImageBitmap()
}

@Composable
internal fun PlayerImage(src: String, modifier: Modifier, limit: Int = 224, fallback: String = "music", layer: Boolean = false) {
    val cacheKey = remember(src, limit) { "$limit/$src" }
    key(cacheKey) {
        val picture by produceState<ImageBitmap?>(covers.get(cacheKey)) {
            if (value == null && src.isNotBlank()) {
                value = withContext(Dispatchers.IO) {
                    decoding.withPermit {
                        covers.get(cacheKey) ?: try {
                            decodeCover(src, limit)?.also { covers.put(cacheKey, it) }
                        } catch (_: Exception) { null }
                    }
                }
            }
        }
        Box(if (layer) modifier else modifier.background(playerColors.group), contentAlignment = Alignment.Center) {
            val image = picture
            if (image != null) Image(image, null, Modifier.matchParentSize(), contentScale = ContentScale.Crop)
            else if (!layer) HomeGlyph(fallback, playerColors.low, 20.dp)
        }
    }
}

@Composable
internal fun TrackHeading(song: JSONObject, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().heightIn(min = 47.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        PlayerImage(song.optString("cover"), Modifier.size(37.dp).clip(RoundedCornerShape(9.dp)))
        Column(Modifier.weight(1f)) {
            Text(song.optString("title"), color = playerColors.text, fontSize = 15.sp, lineHeight = 20.sp,
                fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            val artist = song.optString("artist")
            if (artist.isNotEmpty()) Text(artist, color = playerColors.muted, fontSize = 12.sp,
                lineHeight = 17.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
internal fun CoverPage(song: JSONObject, menu: JSONObject, send: SendAction) {
    Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(14.dp),
        horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.widthIn(max = 346.dp).fillMaxWidth()) {
            PlayerImage(song.optString("cover"), Modifier.fillMaxWidth().aspectRatio(1f)
                .clip(RoundedCornerShape(19.dp)), limit = 1280)
            IconKey("close", menu.optString("close"), Modifier.align(Alignment.TopEnd).padding(8.dp)
                .size(35.dp).clip(RoundedCornerShape(50)).background(playerColors.surface)) { send("close", "") }
        }
        Row(Modifier.widthIn(max = 346.dp).fillMaxWidth().padding(top = 15.dp, start = 3.dp),
            verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(menu.optString("title").ifBlank { song.optString("title") }, color = playerColors.text,
                    fontSize = 21.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold)
                val artist = menu.optString("artist")
                val album = menu.optString("album")
                if (artist.isNotBlank()) Text(artist, color = playerColors.muted, fontSize = 15.sp)
                if (album.isNotBlank() && album != artist) Text(album, color = playerColors.low, fontSize = 13.sp)
            }
            if (song.optBoolean("present")) IconKey("copy", menu.optString("copy"), tint = playerColors.accent) {
                send("copy", "")
            }
        }
    }
}
