package com.folialite.settings

import android.content.res.AssetManager
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.BiasAlignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

// Assets exported by web/dev/render-previews.mjs. Never interpolate a mod identifier into an asset path.
private val artworkModes = setOf(
    "cadenza", "cappella", "claddagh", "classic", "diorama", "miro", "nebbia", "fume", "hanabi", "lumiere",
    "machi", "metaphor", "monet", "partita", "pendolo", "sonnet", "still", "tempera", "tilt", "tune",
)
private val backgroundModes = setOf("common", "latent", "monet", "nomand", "sora")
internal fun SettingRow.hasArtwork() = previewMode in artworkModes || image.isNotBlank() || previewMode.startsWith("mod:")

private val cache = object : LruCache<String, ImageBitmap>(12 * 1024 * 1024) {
    override fun sizeOf(key: String, value: ImageBitmap) = value.width * value.height * 4
}

// Each grid cell shares a background, including the first concurrent decodes.
@Synchronized
private fun readLayer(assets: AssetManager, name: String, sample: Int, cacheKey: String): ImageBitmap? {
    cache.get(cacheKey)?.let { return it }
    return try {
        assets.open("webui/lyric-previews/$name.webp").use { stream ->
            val options = BitmapFactory.Options().apply { inSampleSize = sample }
            BitmapFactory.decodeStream(stream, null, options)?.asImageBitmap()?.also { cache.put(cacheKey, it) }
        }
    } catch (_: IOException) { null }
}

@Composable
private fun LayerImage(name: String, source: String, modifier: Modifier, thumbnail: Boolean, ink: Boolean) {
    val assets = LocalContext.current.assets
    val sample = if (thumbnail) 2 else 1
    if (source.isNotEmpty()) {
        PlayerImage(source, modifier, limit = if (thumbnail) 480 else 960, layer = true)
    } else if (name.isNotEmpty()) {
        val id = "$name/$sample"
        key(id) {
            val bitmap by produceState<ImageBitmap?>(cache.get(id)) {
                if (value == null) value = withContext(Dispatchers.IO) { readLayer(assets, name, sample, id) }
            }
            bitmap?.let {
                Image(it, null, modifier, contentScale = ContentScale.Crop,
                    alignment = if (!thumbnail && ink) BiasAlignment(0f, -.12f) else Alignment.Center)
            }
        }
    }
}

@Composable
internal fun StyleArtwork(row: SettingRow, backdrop: PreviewBackground?, modifier: Modifier, thumbnail: Boolean = false) {
    Box(modifier, contentAlignment = Alignment.CenterEnd) {
        if (backdrop != null) {
            val asset = if (backdrop.mode in backgroundModes) "bg-${backdrop.mode}" else ""
            LayerImage(asset, backdrop.image, Modifier.matchParentSize(), thumbnail, ink = false)
        }
        val asset = row.previewMode.takeIf { it in artworkModes }.orEmpty()
        // Some engines paint their own scenery. Feather only the left edge
        // of the still image, leaving the UI and the backdrop untouched.
        val frame = if (thumbnail) Modifier.matchParentSize() else Modifier.fillMaxHeight().fillMaxWidth(.76f)
            .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
            .drawWithCache {
                val edge = Brush.horizontalGradient(0f to Color.Transparent, .14f to Color.Black, 1f to Color.Black)
                onDrawWithContent {
                    drawContent()
                    drawRect(edge, blendMode = BlendMode.DstIn)
                }
            }
        LayerImage(asset, row.image, frame, thumbnail, ink = true)
    }
}
