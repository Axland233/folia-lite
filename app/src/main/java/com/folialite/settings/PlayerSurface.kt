package com.folialite.settings

import android.content.res.Configuration
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

internal val playerEase = CubicBezierEasing(.18f, .82f, .22f, 1f)
internal val playerColors = SettingsColors()

@Composable
internal fun Modifier.followContent(): Modifier {
    if (LocalSettingsReducedMotion.current) return this
    // A spring retargets from the current size and velocity on rapid taps.
    return animateContentSize(animationSpec = spring(dampingRatio = 1f, stiffness = 510f), alignment = Alignment.BottomCenter)
}

@Composable
internal fun reveal(open: Boolean, content: @Composable () -> Unit) {
    if (LocalSettingsReducedMotion.current) {
        if (open) content()
        return
    }
    AnimatedVisibility(
        visible = open,
        enter = expandVertically(tween(325, easing = playerEase), expandFrom = Alignment.Bottom),
        exit = shrinkVertically(tween(248, easing = playerEase), shrinkTowards = Alignment.Bottom),
    ) { content() }
}

@Composable
internal fun targetAction(frame: JSONObject?, surface: String, send: SendEvent): SendAction {
    val token = frame?.optString("token").orEmpty()
    return remember(token, surface, send) { { id, value -> send(surface, token, id, value) } }
}

@Composable
internal fun IconKey(
    icon: String, label: String, modifier: Modifier = Modifier, tint: Color = playerColors.text,
    rotation: Float = 0f, onTap: () -> Unit,
) {
    Box(modifier.size(42.dp).semantics { contentDescription = label }.pressable(onTap),
        contentAlignment = Alignment.Center) {
        Box(Modifier.graphicsLayer { rotationZ = rotation }) { HomeGlyph(icon, tint, 20.dp) }
    }
}

@Composable
internal fun PlayerSurface(
    frames: PlayerFrames, sample: State<TimeSample>, pixels: Float,
    targets: MutableMap<String, Rect>, send: SendEvent,
) {
    val song = frames.player ?: return
    val menu = frames.menu
    val open = menu?.optBoolean("open") == true
    val reduced = song.optBoolean("reduced")
    val wide = LocalConfiguration.current.orientation == Configuration.ORIENTATION_LANDSCAPE
    val menuAction = targetAction(menu, "menu", send)
    val playerAction = targetAction(song, "player", send)
    CompositionLocalProvider(
        LocalDensity provides Density(pixels, 1f),
        LocalSettingsReducedMotion provides reduced,
    ) {
        BoxWithConstraints(
            Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)
                .padding(horizontal = 12.dp, vertical = 8.dp),
            contentAlignment = Alignment.BottomCenter,
        ) {
            val barWidth = minOf(maxWidth, 520.dp)
            val menuWidth = minOf(maxWidth, if (wide) 608.dp else 398.dp)
            val available = maxHeight
            val editing = open && (frames.tab?.optString("id") == "search" ||
                frames.tab?.optString("token")?.endsWith("/ai-form") == true)
            val offset = if (editing) 0.dp else (song.optInt("offset", 32) - 24).coerceAtLeast(0).dp
                .coerceAtMost((available / 3).coerceAtLeast(0.dp))
            val fullMenu = open && available < 365.dp
            val clearance = if (fullMenu) 0.dp else 66.dp
            val baseline = if (fullMenu) 0.dp else offset
            val menuLimit = (available - clearance - baseline).coerceAtLeast(1.dp)
            val barSpace = (available - offset).coerceAtLeast(1.dp)
            if (!fullMenu && menu != null) {
                Box(Modifier.width(barWidth).padding(bottom = offset)) {
                    PlayerBarCard(song, menu, frames.tool, sample, barSpace, playerAction, menuAction, send, targets)
                }
            }
            // Keep the previous content for the closing clip only. It carries
            // its old action token, which is no longer registered in the page.
            var last by remember { mutableStateOf<PlayerFrames?>(null) }
            if (open && menu != null) SideEffect { last = frames }
            val visible = if (open) frames else last
            Box(Modifier.width(menuWidth).padding(bottom = baseline + clearance)) {
                reveal(open) {
                    val shown = visible
                    if (shown?.menu != null) {
                        DisposableEffect(Unit) { onDispose { targets.remove("menu"); last = null } }
                        MenuCard(shown, menuLimit, wide, menuAction, send, targets)
                    }
                }
            }
        }
    }
}

@Composable
private fun MenuCard(
    frames: PlayerFrames, limit: Dp, wide: Boolean, menuAction: SendAction, send: SendEvent,
    targets: MutableMap<String, Rect>,
) {
    val menu = frames.menu ?: return
    val song = frames.player ?: return
    val tab = menu.optString("tab")
    val body = frames.tab?.takeIf { it.optString("tab") == tab }
    val act = targetAction(body, "tab", send)
    val shape = RoundedCornerShape(26.dp)
    Column(
        Modifier.fillMaxWidth().heightIn(max = limit).followContent()
            .onGloballyPositioned { targets["menu"] = it.boundsInRoot() }
            .clip(shape).background(playerColors.surface).border(1.dp, Color(0xFF303138), shape)
            .padding(top = if (tab == "cover") 0.dp else 8.dp),
    ) {
        Column(Modifier.weight(1f, fill = false).fillMaxWidth()) {
            if (tab == "cover") {
                CoverPage(song, menu, menuAction)
            } else if (body != null) {
                val page = remember(body, wide) { SettingsPage.read(body).copy(wide = wide) }
                if (tab == "settings") {
                    Box(Modifier.padding(horizontal = 9.dp)) { SettingsContent(page, act) }
                } else {
                    if (tab in listOf("ai", "lyrics") && song.optBoolean("present") && limit > 315.dp) {
                        TrackHeading(song, Modifier.padding(horizontal = 16.dp).pressable { menuAction("tab", "cover") })
                    }
                    PageTitle(page.title, body.optString("counter"), menu.optString("close")) { menuAction("close", "") }
                    key(body.optString("token")) {
                        PlayerRows(page.rows, body, Modifier.weight(1f, fill = false), act)
                    }
                }
            }
        }
        MenuTabs(menu, menuAction)
    }
}

@Composable
internal fun PageTitle(title: String, counter: String, closeLabel: String, close: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(start = 17.dp, end = 6.dp).heightIn(min = 48.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f), color = playerColors.text, fontWeight = FontWeight.SemiBold,
            fontSize = 20.sp, lineHeight = 25.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (counter.isNotBlank()) Text(counter, Modifier.widthIn(max = 126.dp), color = playerColors.muted,
            fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        IconKey("close", closeLabel, tint = playerColors.muted, onTap = close)
    }
}

@Composable
private fun MenuTabs(menu: JSONObject, send: SendAction) {
    val tabs = remember(menu) {
        val entries = menu.getJSONArray("tabs")
        List(entries.length()) { entries.getJSONObject(it) }
    }
    val index = tabs.indexOfFirst { it.optString("id") == menu.optString("tab") }.coerceAtLeast(0)
    val reduced = LocalSettingsReducedMotion.current
    val cursor = animateFloatAsState(index.toFloat(),
        if (reduced) snap() else spring(1f, 470f), label = "navigation")
    val typography = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.Medium)
    val measure = rememberTextMeasurer()
    BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = 10.dp).height(56.dp)) {
        val width = constraints.maxWidth / tabs.size.coerceAtLeast(1)
        val icons = tabs.any { measure.measure(it.optString("label"), typography, maxLines = 1).size.width + 6 > width }
        Row(Modifier.fillMaxSize().drawBehind {
            drawLine(playerColors.line, Offset.Zero, Offset(size.width, 0f), .7.dp.toPx())
            val center = (cursor.value + .5f) * size.width / tabs.size.coerceAtLeast(1)
            val line = 10.dp.toPx()
            val y = size.height - 7.dp.toPx()
            drawLine(playerColors.accent, Offset(center - line, y), Offset(center + line, y), 2.4.dp.toPx(), StrokeCap.Round)
        }) {
            tabs.forEachIndexed { i, item ->
                val id = item.getString("id")
                val label = item.getString("label")
                val color = if (i == index) playerColors.accent else playerColors.muted
                Box(Modifier.weight(1f).fillMaxHeight().semantics {
                    selected = i == index
                    if (icons) contentDescription = label
                }.pressable { if (i != index) send("tab", id) }, contentAlignment = Alignment.Center) {
                    if (icons) HomeGlyph(id, color, 20.dp)
                    else Text(label, style = typography, color = color, maxLines = 1)
                }
            }
        }
    }
}
