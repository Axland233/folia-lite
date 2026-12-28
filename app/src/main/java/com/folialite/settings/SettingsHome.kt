package com.folialite.settings

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val groupShape = RoundedCornerShape(17.dp)
private val pressCurve = CubicBezierEasing(.19f, .82f, .22f, 1f)

@Composable
internal fun SettingsHome(page: SettingsPage, scroll: ScrollState, send: (String, String) -> Unit) {
    val colors = LocalSettingsColors.current
    val rows = remember(page.rows) { page.rows.associateBy { it.id } }
    BoxWithConstraints(Modifier.fillMaxWidth().background(colors.surface).padding(horizontal = 4.dp)) {
        val twoColumns = page.wide && maxWidth >= 500.dp
        val columnWidth = if (twoColumns) (maxWidth - 16.dp) / 2 else maxWidth
        val compact = columnWidth < 278.dp || LocalDensity.current.fontScale > 1.22f
        val titleSize = if (page.wide || maxWidth < 260.dp) 22.sp else 26.sp
        val short = maxHeight < 172.dp
        val bar = @Composable {
            Row(
                Modifier.fillMaxWidth().heightIn(min = if (page.wide) 48.dp else 60.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    page.title, Modifier.weight(1f).padding(start = 4.dp).semantics { heading() },
                    color = colors.text, fontWeight = FontWeight.SemiBold,
                    fontSize = titleSize,
                    letterSpacing = (-.5).sp, lineHeight = 32.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
                listOfNotNull(rows["language"], rows["search"], rows["close"].takeIf { page.wide })
                    .forEach { row ->
                        Box(
                            Modifier.size(44.dp).semantics {
                                contentDescription = row.label
                                if (row.value.isNotBlank()) stateDescription = row.value
                            }.pressable { send(row.id, "") },
                            contentAlignment = Alignment.Center,
                        ) { HomeGlyph(row.id, Color(0xFFDFE1EB), 21.dp) }
                    }
            }
        }
        val appearance = @Composable {
            rows["style"]?.let { style ->
                StyleCover(style, columnWidth, page.backdrop) { send(style.id, "") }
                Spacer(Modifier.height(14.dp))
            }
            HomeGroup(listOfNotNull(rows["background"], rows["scene"], rows["subtitles"]), compact, send, featured = true)
        }
        val other = @Composable {
            rows["devices"]?.let { GroupTitle(it.label, first = twoColumns) }
            HomeGroup(listOfNotNull(rows["playback"], rows["hud"], rows["remote"], rows["overlay"], rows["sync"]), compact, send)
            rows["general"]?.let { GroupTitle(it.label) }
            HomeGroup(listOfNotNull(rows["performance"], rows["icon"]), compact, send)
        }
        // Very short windows must still be able to scroll the toolbar out of the way.
        Column(Modifier.fillMaxWidth().then(if (short) Modifier.verticalScroll(scroll) else Modifier)) {
            bar()
            if (twoColumns) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Column(
                        Modifier.weight(1f).then(if (short) Modifier else Modifier.verticalScroll(rememberScrollState()))
                            .padding(vertical = 6.dp),
                    ) { appearance() }
                    Column(
                        Modifier.weight(1f).then(if (short) Modifier else Modifier.verticalScroll(scroll))
                            .padding(vertical = 6.dp),
                    ) { other() }
                }
            } else {
                Column(
                    Modifier.fillMaxWidth().then(if (short) Modifier else Modifier.verticalScroll(scroll))
                        .padding(top = 3.dp, bottom = 16.dp),
                ) {
                    appearance()
                    other()
                }
            }
        }
    }
}

@Composable
internal fun Modifier.pressable(onClick: () -> Unit): Modifier {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val zoom = animateFloatAsState(
        if (pressed) .969f else 1f, tween(if (pressed) 100 else 265, easing = pressCurve), label = "settingsPress",
    )
    val reduced = LocalSettingsReducedMotion.current
    return graphicsLayer {
        scaleX = if (reduced) 1f else zoom.value
        scaleY = if (reduced) 1f else zoom.value
    }
        .clickable(interactionSource = interaction, indication = null, role = Role.Button, onClick = onClick)
}

@Composable
private fun GroupTitle(label: String, first: Boolean = false) {
    Text(
        label, Modifier.padding(start = 5.dp, top = if (first) 0.dp else 25.dp, bottom = 7.dp).semantics { heading() },
        color = LocalSettingsColors.current.muted, fontSize = 13.sp, fontWeight = FontWeight.Medium, lineHeight = 19.sp,
    )
}

@Composable
private fun HomeGroup(
    items: List<SettingRow>,
    compact: Boolean,
    send: (String, String) -> Unit,
    featured: Boolean = false,
) {
    val colors = LocalSettingsColors.current
    val inset = if (featured) 15.dp else 5.dp
    val base = if (featured) Modifier.clip(groupShape).background(colors.group) else Modifier
    Column(Modifier.fillMaxWidth().then(base)) {
        items.forEachIndexed { index, row ->
            if (index != 0) {
                Spacer(Modifier.padding(start = inset + 33.dp, end = inset).fillMaxWidth().height(.6.dp).background(colors.line))
            }
            Row(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).pressable { send(row.id, "") }
                    .padding(horizontal = inset, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                HomeGlyph(row.id, if (featured) colors.accent else Color(0xFFCCD0DE), 20.dp)
                Spacer(Modifier.width(13.dp))
                Column(Modifier.weight(1f)) {
                    Text(row.label, color = colors.text, fontSize = 15.sp, lineHeight = 22.sp)
                    if (compact && row.value.isNotBlank()) {
                        Text(row.value, color = colors.muted, fontSize = 13.sp, lineHeight = 19.sp)
                    }
                }
                if (!compact && row.value.isNotBlank()) {
                    Text(
                        row.value, Modifier.padding(start = 7.dp).widthIn(max = 112.dp),
                        color = colors.muted, textAlign = TextAlign.End, fontSize = 13.sp, lineHeight = 18.sp,
                        maxLines = 2, overflow = TextOverflow.Ellipsis,
                    )
                }
                Spacer(Modifier.width(7.dp))
                HomeGlyph("forward", colors.low, 15.dp)
            }
        }
    }
}

@Composable
private fun StyleCover(row: SettingRow, width: Dp, backdrop: PreviewBackground?, onClick: () -> Unit) {
    val colors = LocalSettingsColors.current
    // Only split a name if the registry supplied a separate family and variant.
    val family = row.value.substringBefore('\u00b7').trim()
    val variant = row.value.substringAfter('\u00b7', "").trim()
    val useSubtitle = variant.isNotEmpty() && family.length <= 5 && variant.length <= 7 && width >= 254.dp
    val title = if (useSubtitle) family else row.value
    val preview = row.hasArtwork() || backdrop != null
    val titleSize = when {
        width < 250.dp || title.length > 16 -> 21
        title.length > 7 -> 25
        else -> 32
    }
    Box(Modifier.fillMaxWidth().pressable(onClick).clip(groupShape).background(colors.group)) {
        if (preview) {
            StyleArtwork(row, backdrop, Modifier.matchParentSize())
            Box(Modifier.matchParentSize().background(Brush.linearGradient(
                0f to Color(0xDF090C13), .32f to Color(0x99090C13), .78f to Color(0x1A090C13),
            )).background(Brush.verticalGradient(
                .36f to Color.Transparent, 1f to Color(0x80080A10),
            )))
        }
        Column(
            Modifier.fillMaxWidth().heightIn(min = if (preview) (width * .415f).coerceIn(118.dp, 148.dp) else 102.dp)
                .padding(horizontal = 18.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(row.label, color = Color.White, fontSize = 13.sp, lineHeight = 18.sp)
            Spacer(Modifier.height(if (preview) 20.dp else 11.dp))
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        title, Modifier.weight(1f, fill = false).alignByBaseline(), color = Color.White,
                        fontSize = titleSize.sp, lineHeight = (titleSize + 6).sp,
                        fontFamily = if (useSubtitle) FontFamily.Serif else FontFamily.Default,
                        fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis,
                    )
                    if (useSubtitle) Text(
                        variant, Modifier.padding(start = 9.dp).alignByBaseline(), color = Color.White,
                        fontSize = 14.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
                Box(Modifier.size(32.dp).background(Color(0xBB16171B), CircleShape), contentAlignment = Alignment.Center) {
                    HomeGlyph("open", Color.White, 17.dp)
                }
            }
        }
    }
}

@Composable
internal fun HomeGlyph(id: String, tint: Color, side: Dp) {
    val path = remember(id) {
        val shape = when (id) {
            "language" -> "M2 5H14M8 2V5M12 5C11 11 7 16 2 18M5 9C7 13 9 15 12 16M12 21L17 9L22 21M14 17H20"
            "search" -> "M18 10.5a7.5 7.5 0 1 1-15 0a7.5 7.5 0 1 1 15 0M16 16L21 21"
            "close" -> "M5 5L19 19M19 5L5 19"
            "cover", "background" -> "M6 3H18Q21 3 21 6V18Q21 21 18 21H6Q3 21 3 18V6Q3 3 6 3ZM3 17L8 12L12 16L17 10L21 15M10 8a1.5 1.5 0 1 1-3 0a1.5 1.5 0 1 1 3 0"
            "ai" -> "M10 3Q11 11 19 12Q11 13 10 21Q9 13 1 12Q9 11 10 3ZM18 2V8M15 5H21"
            "settings" -> "M3 7H7M13 7H21M3 17H12M18 17H21M13 7a3 3 0 1 1-6 0a3 3 0 1 1 6 0M18 17a3 3 0 1 1-6 0a3 3 0 1 1 6 0"
            "lyrics" -> "M5 3H15L20 8V21H5ZM15 3V8H20M9 12H16M9 16H14"
            "music" -> "M8 17V6L20 3V15M8 17a3 3 0 1 1-6 0a3 3 0 1 1 6 0M20 15a3 3 0 1 1-6 0a3 3 0 1 1 6 0"
            "queue" -> "M3 5H17M3 10H12M3 15H9M17 17V9L22 11M17 17a3 3 0 1 1-6 0a3 3 0 1 1 6 0"
            "mods" -> "M12 2L21 7V17L12 22L3 17V7ZM3 7L12 12L21 7M12 12V22M7 5L16 10"
            "about" -> "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 11V17M12 7V7.5"
            "timer", "sleep-timer" -> "M20 14a8 8 0 1 1-16 0a8 8 0 1 1 16 0M12 14L15 10M10 2H14M18 8L20 6"
            "filter" -> "M2 4H22L14 13V21L10 19V13Z"
            "lyric-style" -> "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z"
            "copy" -> "M3 15V3H15M9 9H21V21H9Z"
            "up" -> "M5 15L12 8L19 15"
            "download" -> "M12 3V15M7 10L12 15L17 10M3 16V20H21V16"
            "upload" -> "M12 15V3M7 8L12 3L17 8M3 16V20H21V16"
            "folder" -> "M3 5H10L12 8H21V19H3Z"
            "market" -> "M4 10V21H20V10M2 10L5 3H19L22 10Q19 14 15 10Q12 14 9 10Q5 14 2 10ZM9 21V16H15V21"
            "branch" -> "M6 3V15M6 14Q18 14 18 8M21 5a3 3 0 1 1-6 0a3 3 0 1 1 6 0M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0"
            "people" -> "M13 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M2 21Q2 14 9 14Q16 14 16 21M17 4Q23 8 17 11M18 15Q22 16 22 21"
            "chat" -> "M4 17Q0 12 4 6Q10 0 18 5Q24 10 19 17Q15 21 8 19L3 21Z"
            "reload" -> "M3 10A9 9 0 1 1 4 17M3 4V10H9"
            "shuffle" -> "M3 6H6C11 6 13 18 18 18H21M18 15L21 18L18 21M3 18H6L9 15M15 8L18 6H21M18 3L21 6L18 9"
            "remove" -> "M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17"
            "edit", "palette" -> "M4 16L17 3L21 7L8 20L3 21ZM14 6L18 10"
            "back" -> "M15 5L8 12L15 19"
            "check" -> "M4 12L10 18L20 6"
            "scene" -> "M4 10H20V19Q20 21 18 21H6Q4 21 4 19ZM4 10L3 6L19 2L20 6ZM7 5L11 8M13 3.5L17 6.5"
            "subtitles" -> "M5 5H19Q22 5 22 8V16Q22 19 19 19H5Q2 19 2 16V8Q2 5 5 5ZM6 11H10M14 11H18M6 15H8M12 15H18"
            "playback" -> "M5 4H19Q22 4 22 7V16Q22 18 19 18H5Q2 18 2 16V7Q2 4 5 4ZM9 21H15M10 14L15 11L10 8Z"
            "hud" -> "M5 9H19Q22 9 22 12V17Q22 20 19 20H5Q2 20 2 17V12Q2 9 5 9ZM6 14H9M6 17H8M18 14.5a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M15 5V2M11 6L9 4M19 6L21 4"
            "remote" -> "M9 18H5Q2 18 2 15V6Q2 3 5 3H17Q20 3 20 6V8M14 11H20Q22 11 22 13V19Q22 21 20 21H14Q12 21 12 19V13Q12 11 14 11Z"
            "overlay" -> "M21 12H7V3H21ZM3 8V19Q3 21 5 21H16M11 8H16"
            "sync" -> "M3 11a9 9 0 0 1 15-5L21 9M21 4V9H16M21 13a9 9 0 0 1-15 5L3 15M3 20V15H8"
            "performance" -> "M3 18a10 10 0 1 1 18 0M12 15L17 9M3 18H21"
            "icon" -> "M4 3H9Q10 3 10 4V9Q10 10 9 10H4Q3 10 3 9V4Q3 3 4 3ZM15 3H20Q21 3 21 4V9Q21 10 20 10H15Q14 10 14 9V4Q14 3 15 3ZM4 14H9Q10 14 10 15V20Q10 21 9 21H4Q3 21 3 20V15Q3 14 4 14ZM14 17.5H21M17.5 14V21"
            "open" -> "M5 19L19 5M6 5H19V18"
            else -> "M9 5L16 12L9 19"
        }
        PathParser().parsePathString(shape).toPath()
    }
    val ink = remember { Stroke(width = 1.75f, cap = StrokeCap.Round, join = StrokeJoin.Round) }
    Canvas(Modifier.size(side)) {
        scale(size.width / 24f, pivot = Offset.Zero) { drawPath(path, tint, style = ink) }
    }
}
