package com.folialite.settings

import android.os.SystemClock
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import org.json.JSONObject
import java.util.Locale

private val quickActions = listOf("subtitles", "lyric-style", "sleep-timer", "hud", "filter")

@Composable
internal fun PlayerBarCard(
    song: JSONObject, menu: JSONObject, tool: JSONObject?, sample: State<TimeSample>, barSpace: Dp,
    playerAction: SendAction, menuAction: SendAction, send: SendEvent, targets: MutableMap<String, Rect>,
) {
    DisposableEffect(Unit) { onDispose { targets.remove("bar") } }
    val bounds = Modifier.onGloballyPositioned { targets["bar"] = it.boundsInRoot() }
    val open = menu.optBoolean("open")
    val labels = song.getJSONObject("labels")
    val toggle = { menuAction("toggle", "") }
    val menuLabel = menu.optString(if (open) "close" else "openLabel")
    if (!song.optBoolean("present")) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.BottomEnd) {
            IconKey("settings", menuLabel, bounds.clip(CircleShape).background(playerColors.surface), onTap = toggle)
        }
        return
    }
    val playing = song.optBoolean("playing")
    val view = song.optString("view")
    val rail = !open && (view == "rail" || view in quickActions)
    val active = tool?.takeIf { rail && it.optString("id") == view }
    var folded by remember(playing, song.optString("key"), open) { mutableStateOf(false) }
    var interaction by remember { mutableIntStateOf(0) }
    val expanded = !open && (rail || view == "track" || (!playing && !folded))
    val short = active != null && barSpace < 375.dp
    val reduced = LocalSettingsReducedMotion.current
    val progress by animateFloatAsState(if (expanded && !short) 1f else 0f,
        if (reduced) snap() else spring(1f, 430f), label = "transport")
    val rotation by animateFloatAsState(if (rail) 180f else 0f,
        if (reduced) snap() else spring(1f, 470f), label = "tools")
    LaunchedEffect(view, playing, interaction, open, playerAction) {
        if (view == "track" && playing && !open) {
            delay(4000)
            playerAction("collapse", "")
        }
    }
    val toggleRail = { playerAction(if (rail) "track" else "rail", "") }
    val expand: () -> Unit = {
        if (open) menuAction("close", "")
        if (expanded) {
            folded = true
            playerAction("collapse", "")
        } else {
            folded = false
            playerAction("rail", "")
        }
    }
    val shape = RoundedCornerShape(24.dp)
    val timer = song.optString("sleepLabel")
    Column(bounds.fillMaxWidth().heightIn(max = barSpace).clip(shape).background(playerColors.surface)
        .border(1.dp, Color(0xFF323339), shape).padding(horizontal = 11.dp, vertical = 6.dp)) {
        var previous by remember { mutableStateOf<JSONObject?>(null) }
        if (active != null) SideEffect { previous = active }
        val body = active ?: previous
        val maxTool = (barSpace - (if (short) 110.dp else 196.dp)).coerceIn(1.dp, 482.dp)
        reveal(active != null) {
            if (body != null) {
                DisposableEffect(Unit) { onDispose { previous = null } }
                ToolEditor(body, maxTool, labels, targetAction(body, "tool", send)) { playerAction("rail", "") }
            }
        }
        reveal(rail) {
            Column {
                Row(Modifier.fillMaxWidth().height(46.dp), horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically) {
                    for (item in quickActions) {
                        val selected = item == view
                        val tint = if (selected || (item == "sleep-timer" && timer.isNotEmpty())) playerColors.accent else playerColors.muted
                        Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                            IconKey(item, labels.optString(item), Modifier.size(39.dp), tint) { playerAction(item, "") }
                            Box(Modifier.width(if (selected) 18.dp else 0.dp).height(2.dp)
                                .clip(CircleShape).background(playerColors.accent))
                        }
                    }
                }
                Box(Modifier.fillMaxWidth().height(1.dp).background(playerColors.line))
            }
        }
        // A single time rail, play key and settings key travel to their open
        // positions. Nothing is duplicated or cross-faded while resizing.
        BoxWithConstraints(Modifier.fillMaxWidth().height(44.dp + 79.dp * progress)
            .clipToBounds().pressable(expand)) {
            val w = maxWidth
            val playX = (w - 86.dp) * (1f - progress) + (w / 2 - 20.dp) * progress
            val controlY = 1.dp + 79.dp * progress
            if (progress > 0f) {
                val drag = if (song.optBoolean("swipe")) Modifier.pointerInput(playerAction) {
                    var dx = 0f
                    detectHorizontalDragGestures(
                        onDragStart = { dx = 0f },
                        onDragEnd = { if (kotlin.math.abs(dx) > 44.dp.toPx()) playerAction(if (dx > 0) "prev" else "next", "") },
                    ) { change, amount -> change.consume(); dx += amount }
                } else Modifier
                Box(Modifier.fillMaxWidth().height(47.dp * progress).clipToBounds()) {
                    TrackHeading(song, Modifier.align(Alignment.BottomCenter).then(drag).pressable(toggleRail))
                }
            }
            val total = song.optDouble("duration", 0.0).toFloat().takeIf { it.isFinite() && it > 0f } ?: 0f
            TimeRail(sample, playing, total, progress, Modifier.offset(y = 5.dp + 41.dp * progress)
                .padding(start = 2.dp, end = 92.dp * (1f - progress) + 2.dp), playerAction) { interaction++ }
            if (progress > 0f) {
                Box(Modifier.offset(y = controlY).fillMaxWidth().height(42.dp * progress).clipToBounds()) {
                    IconKey("up", labels.optString("rail"), rotation = rotation, tint = playerColors.accent, onTap = toggleRail)
                    for (dir in listOf(-1, 1)) {
                        val id = if (dir < 0) "prev" else "next"
                        Box(Modifier.align(Alignment.Center).offset(x = minOf(w / 2 - 64.dp, 60.dp) * dir)
                            .size(42.dp).semantics { contentDescription = labels.optString(id) }.pressable {
                                interaction++
                                playerAction(id, "")
                            }, contentAlignment = Alignment.Center) {
                            TransportSymbol(dir, false, playerColors.text)
                        }
                    }
                }
            }
            val button = if (playing) "pause" else "play"
            Box(Modifier.offset(x = playX, y = controlY + 1.dp).size(40.dp).clip(CircleShape)
                .background(Color(0xFFEAF2F6)).semantics { contentDescription = labels.optString(button) }
                .pressable { interaction++; playerAction("toggle", "") }, contentAlignment = Alignment.Center) {
                TransportSymbol(0, playing, playerColors.surface)
            }
            IconKey("settings", menuLabel, Modifier.align(Alignment.TopEnd).offset(y = controlY),
                tint = if (open) playerColors.accent else playerColors.text, onTap = toggle)
        }
        if (timer.isNotEmpty() && !open && !short) Text(timer, Modifier.align(Alignment.CenterHorizontally)
            .pressable { playerAction("sleep-timer", "") }, fontSize = 12.sp, color = playerColors.accent)
    }
}

@Composable
private fun TransportSymbol(direction: Int, pause: Boolean, ink: Color) {
    Canvas(Modifier.size(20.dp)) {
        val unit = size.width / 20
        if (pause) {
            for (x in listOf(7f, 13f)) drawLine(ink, Offset(x * unit, 4.6f * unit), Offset(x * unit, 15.4f * unit), 3.6f * unit, StrokeCap.Round)
        } else {
            val left = if (direction < 0) 15f else if (direction > 0) 4f else 5f
            val tip = if (direction < 0) 5f else if (direction > 0) 15f else 17f
            drawPath(Path().apply {
                moveTo(left * unit, 3f * unit); lineTo(tip * unit, 10f * unit)
                lineTo(left * unit, 17f * unit); close()
            }, ink)
            if (direction != 0) {
                val x = (10 + direction * 7) * unit
                drawLine(ink, Offset(x, 4 * unit), Offset(x, 16 * unit), 2 * unit, StrokeCap.Round)
            }
        }
    }
}

private fun timestamp(seconds: Float): String {
    val value = seconds.toInt().coerceAtLeast(0)
    return String.format(Locale.ROOT, "%02d:%02d", value / 60, value % 60)
}

@Composable
private fun TimeRail(
    sample: State<TimeSample>, playing: Boolean, duration: Float, progress: Float,
    modifier: Modifier, send: SendAction, touch: () -> Unit,
) {
    var clock by remember { mutableFloatStateOf(sample.value.seconds) }
    var seek by remember(duration, send) { mutableStateOf<Float?>(null) }
    val liveTouch by rememberUpdatedState(touch)
    val source = sample.value
    LaunchedEffect(source, playing) {
        clock = source.seconds
        if (playing) {
            do {
                withFrameNanos { }
                val elapsed = (SystemClock.elapsedRealtime() - source.sampledAt) / 1000f
                clock = source.seconds + elapsed.coerceIn(0f, .32f)
            } while (elapsed < .32f)
        }
    }
    val second by remember { derivedStateOf { (seek ?: clock).toInt() } }
    val end = remember(duration) { timestamp(duration) }
    val current = remember(second) { timestamp(second.toFloat()) }
    Row(modifier.fillMaxWidth().height(34.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(current, color = playerColors.muted, fontSize = 11.sp, maxLines = 1, fontWeight = FontWeight.Medium)
        val scrub = if (duration > 0f) Modifier.pointerInput(duration, send) {
            detectHorizontalDragGestures(
                onDragStart = { liveTouch(); seek = duration * (it.x / size.width).coerceIn(0f, 1f) },
                onDragCancel = { seek = null },
                onDragEnd = {
                    seek?.let { clock = it; send("seek", it.toString()) }
                    seek = null
                    liveTouch()
                },
            ) { change, _ -> change.consume(); seek = duration * (change.position.x / size.width).coerceIn(0f, 1f) }
        } else Modifier
        val tap = if (progress > .98f && duration > 0f) Modifier.pointerInput(duration, send) {
            detectTapGestures { pos ->
                liveTouch()
                clock = duration * (pos.x / size.width).coerceIn(0f, 1f)
                send("seek", clock.toString())
            }
        } else Modifier
        Canvas(Modifier.weight(1f).height(32.dp).then(scrub).then(tap)) {
            val fraction = if (duration > 0f) ((seek ?: clock) / duration).coerceIn(0f, 1f) else 0f
            val stroke = (if (seek != null) 7.dp else 5.dp).toPx()
            val from = Offset(stroke / 2, center.y)
            val to = Offset((size.width - stroke / 2).coerceAtLeast(from.x), center.y)
            drawLine(playerColors.line, from, to, stroke, StrokeCap.Round)
            if (fraction > 0f) drawLine(Color(0xFFEAF2F6), from, from + (to - from) * fraction, stroke, StrokeCap.Round)
        }
        Text(end, color = playerColors.muted, fontSize = 11.sp, maxLines = 1, fontWeight = FontWeight.Medium)
    }
}

@Composable
private fun ToolEditor(tool: JSONObject, height: Dp, labels: JSONObject, act: SendAction, close: () -> Unit) {
    val id = tool.optString("id")
    val page = remember(tool) { SettingsPage.read(tool) }
    val counter = if (id == "lyric-style") page.rows.find { it.value == "true" }?.label.orEmpty() else ""
    Column(Modifier.fillMaxWidth().heightIn(max = height).followContent()) {
        PageTitle(labels.optString(id), counter, labels.optString("close"), close)
        key(tool.optString("token")) {
            val body = Modifier.weight(1f, fill = false)
            when (id) {
                "lyric-style" -> StyleChoices(page, body.padding(horizontal = 5.dp), act)
                "sleep-timer" -> TimerForm(tool, body, labels.optString(id), act)
                else -> PlayerRows(page.rows, tool, body, act)
            }
        }
    }
}

@Composable
private fun TimerForm(tool: JSONObject, modifier: Modifier, label: String, act: SendAction) {
    Column(modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 7.dp).clip(RoundedCornerShape(17.dp))
        .background(playerColors.group)) {
        Row(Modifier.fillMaxWidth().padding(13.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            for (id in listOf("hours", "minutes")) {
                val name = tool.optString(id + "Label")
                val current = tool.optInt(id)
                var value by remember { mutableStateOf(current.toString()) }
                Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(name, color = playerColors.muted, fontSize = 13.sp)
                    BasicTextField(value, { next ->
                        if (next.isEmpty() || (next.all { it in '0'..'9' } && next.length <= 3 &&
                                next.toInt() <= (if (id == "hours") 999 else 59))) {
                            value = next
                            act(id, next.ifBlank { "0" })
                        }
                    }, Modifier.fillMaxWidth().padding(8.dp).semantics { contentDescription = name },
                        textStyle = TextStyle(color = playerColors.text, textAlign = TextAlign.Center, fontSize = 28.sp),
                        cursorBrush = SolidColor(playerColors.accent), singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                }
            }
        }
        val row = SettingRow("enabled", "toggle", label, tool.optBoolean("enabled").toString(), "", "",
            emptyList(), 0f, 1f, 1f)
        LinkOrSwitch(row, LocalSettingsReducedMotion.current) { act("enabled", it) }
    }
}
