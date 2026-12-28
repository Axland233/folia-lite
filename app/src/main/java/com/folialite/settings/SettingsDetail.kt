package com.folialite.settings

import android.os.SystemClock
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.roundToInt

private val EaseOut = CubicBezierEasing(.19f, .82f, .22f, 1f)
private val Label = TextStyle(fontSize = 15.sp, lineHeight = 21.sp)
private val Note = TextStyle(fontSize = 13.sp, lineHeight = 18.sp)

@Composable
internal fun SettingsDetail(page: SettingsPage, send: (String, String) -> Unit) {
    val colors = LocalSettingsColors.current
    val focus = LocalFocusManager.current
    val searching = page.id == "search"
    val target = page.rows.indexOfFirst { page.focus.isNotBlank() && it.id == page.focus }
    val list = rememberLazyListState(initialFirstVisibleItemIndex = target.coerceAtLeast(0))
    var expanded by remember(page.id) { mutableStateOf<String?>(null) }

    // Wait for a gated row to appear, but don't move the list on unrelated state updates.
    LaunchedEffect(page.id, page.focus, target >= 0) {
        if (target >= 0) list.scrollToItem(target)
    }

    Column(Modifier.fillMaxWidth().background(colors.surface)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = if (page.wide) 50.dp else 58.dp).padding(end = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(
                    role = Role.Button,
                    onClickLabel = stringResource(androidx.appcompat.R.string.abc_action_bar_up_description),
                ) {
                    if (searching) focus.clearFocus()
                    send("back", "")
                },
                contentAlignment = Alignment.Center,
            ) { Arrow(colors.text, 180f) }
            if (searching) {
                QueryField(page.title, Modifier.weight(1f)) { send("query", it) }
            } else {
                BasicText(
                    page.title, Modifier.weight(1f).semantics { heading() },
                    style = TextStyle(color = colors.text, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, lineHeight = 26.sp),
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
            }
        }
        if (page.id == "style") {
            StyleChoices(page, Modifier.weight(1f, fill = false), send)
            return@Column
        }
        LazyColumn(
            modifier = Modifier.weight(1f, fill = false).fillMaxWidth(),
            state = list,
            contentPadding = PaddingValues(start = 4.dp, end = 4.dp, top = 6.dp, bottom = 16.dp),
        ) {
            itemsIndexed(page.rows, key = { _, row -> row.id }) { index, row ->
                if (row.kind == "section") {
                    BasicText(
                        row.label,
                        Modifier.padding(start = 5.dp, top = if (index == 0) 2.dp else 18.dp, bottom = 8.dp)
                            .semantics { heading() },
                        style = Note.copy(color = colors.muted, fontWeight = FontWeight.Medium),
                    )
                    return@itemsIndexed
                }
                val first = index == 0 || page.rows[index - 1].kind == "section"
                val last = index == page.rows.lastIndex || page.rows[index + 1].kind == "section"
                val top = if (first) 17.dp else 0.dp
                val bottom = if (last) 17.dp else 0.dp
                val highlight = row.id == page.focus
                val fill = if (highlight) lerp(colors.group, colors.accent, .14f) else colors.group
                Box(
                    Modifier.fillMaxWidth()
                        .clip(RoundedCornerShape(top, top, bottom, bottom))
                        .background(fill)
                        .drawBehind {
                            if (!first) drawLine(
                                colors.line, Offset(14.dp.toPx(), 0f),
                                Offset(size.width - 14.dp.toPx(), 0f), .6.dp.toPx(),
                            )
                        },
                ) {
                    val change: (String) -> Unit = { value ->
                        if (searching) focus.clearFocus()
                        send(row.id, value)
                    }
                    when (row.kind) {
                        "slider" -> PercentControl(row, change)
                        "choice" -> ChoiceControl(
                            row, expanded == row.id, page.reduced,
                            toggle = { expanded = if (expanded == row.id) null else row.id },
                            change = { expanded = null; change(it) },
                        )
                        else -> LinkOrSwitch(row, page.reduced, change)
                    }
                }
            }
        }
    }
}

@Composable
private fun QueryField(placeholder: String, modifier: Modifier, onQuery: (String) -> Unit) {
    val colors = LocalSettingsColors.current
    val input = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    // Preserve the IME's composing region and cursor when results arrive.
    var query by remember { mutableStateOf(TextFieldValue()) }
    LaunchedEffect(Unit) {
        withFrameNanos { }
        input.requestFocus()
    }
    Row(
        modifier.clip(RoundedCornerShape(14.dp)).background(colors.group).padding(start = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Canvas(Modifier.size(17.dp)) {
            drawCircle(colors.muted, size.width * .32f, center * .83f, style = Stroke(1.5.dp.toPx()))
            drawLine(colors.muted, center * 1.31f, center * 1.89f, 1.6.dp.toPx(), StrokeCap.Round)
        }
        BasicTextField(
            value = query,
            onValueChange = { next ->
                val changed = query.text != next.text
                query = next
                if (changed) onQuery(next.text)
            },
            modifier = Modifier.weight(1f).focusRequester(input).padding(horizontal = 9.dp, vertical = 11.dp),
            textStyle = Label.copy(color = colors.text, fontSize = 16.sp),
            cursorBrush = SolidColor(colors.accent),
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { keyboard?.hide() }),
            decorationBox = { content ->
                Box {
                    if (query.text.isEmpty()) BasicText(
                        placeholder, style = Label.copy(color = colors.muted),
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    content()
                }
            },
        )
        if (query.text.isNotEmpty()) {
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(
                    role = Role.Button,
                    onClickLabel = stringResource(androidx.appcompat.R.string.abc_searchview_description_clear),
                ) {
                    query = TextFieldValue()
                    onQuery("")
                    input.requestFocus()
                },
                contentAlignment = Alignment.Center,
            ) {
                Canvas(Modifier.size(17.dp)) {
                    val d = size.width * .3f
                    drawCircle(colors.muted)
                    for (direction in listOf(-1, 1)) {
                        val delta = Offset(d, d * direction)
                        drawLine(colors.group, center - delta, center + delta, 1.5.dp.toPx(), StrokeCap.Round)
                    }
                }
            }
        }
    }
}

@Composable
private fun RowCaption(row: SettingRow, modifier: Modifier = Modifier) {
    val colors = LocalSettingsColors.current
    Column(modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        BasicText(row.label, style = Label.copy(color = colors.text))
        if (row.hint.isNotBlank()) BasicText(row.hint, style = Note.copy(color = colors.muted))
    }
}

@Composable
private fun Arrow(color: Color, angle: Float = 0f) {
    Canvas(Modifier.size(18.dp).rotate(angle)) {
        val right = Offset(size.width * .65f, center.y)
        for (y in listOf(.20f, .80f)) {
            drawLine(color, right, Offset(size.width * .35f, size.height * y), 1.8.dp.toPx(), StrokeCap.Round)
        }
    }
}

@Composable
internal fun SelectionMark() {
    val colors = LocalSettingsColors.current
    Canvas(Modifier.size(21.dp)) {
        drawCircle(colors.accent)
        val middle = Offset(size.width * .43f, size.height * .65f)
        val stroke = 1.9.dp.toPx()
        drawLine(colors.surface, Offset(size.width * .26f, center.y), middle, stroke, StrokeCap.Round)
        drawLine(colors.surface, middle, Offset(size.width * .73f, size.height * .35f), stroke, StrokeCap.Round)
    }
}

@Composable
internal fun LinkOrSwitch(row: SettingRow, reduced: Boolean, change: (String) -> Unit) {
    val colors = LocalSettingsColors.current
    val checked = row.value.toBoolean()
    val action = when (row.kind) {
        "toggle" -> Modifier.toggleable(checked, role = Role.Switch) { change(it.toString()) }
        "option" -> Modifier.selectable(checked, role = Role.RadioButton) { change("") }
        "action" -> Modifier.clickable(role = Role.Button) { change("") }
        else -> Modifier
    }
    Row(
        Modifier.fillMaxWidth().then(action).heightIn(min = 56.dp).padding(horizontal = 15.dp, vertical = 13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        RowCaption(row, Modifier.weight(1f))
        when (row.kind) {
            "toggle" -> {
                val progress by animateFloatAsState(
                    if (checked) 1f else 0f, tween(if (reduced) 0 else 235, easing = EaseOut), label = "switch",
                )
                Canvas(Modifier.size(41.dp, 25.dp)) {
                    val mid = size.height / 2
                    val knobX = mid + progress * (size.width - size.height)
                    drawLine(
                        lerp(lerp(colors.group, colors.muted, .42f), colors.accent, progress),
                        Offset(mid, mid), Offset(size.width - mid, mid), size.height, StrokeCap.Round,
                    )
                    drawCircle(lerp(colors.text, colors.surface, progress), mid - 3.dp.toPx(), Offset(knobX, mid))
                }
            }
            "option" -> if (checked) SelectionMark()
            "action" -> {
                if (row.value.isNotBlank()) BasicText(
                    row.value, Modifier.widthIn(max = 105.dp),
                    style = Note.copy(color = colors.muted, textAlign = TextAlign.End),
                    maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
                Arrow(colors.muted)
            }
        }
    }
}

@Composable
internal fun ChoiceControl(
    row: SettingRow, expanded: Boolean, reduced: Boolean, toggle: () -> Unit, change: (String) -> Unit,
) {
    val colors = LocalSettingsColors.current
    val measure = rememberTextMeasurer()
    val style = Note.copy(fontWeight = FontWeight.Medium)
    val density = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = 14.dp)) {
        val segmentWidth = (constraints.maxWidth - with(density) { 4.dp.roundToPx() } * (row.options.size - 1)) /
            row.options.size.coerceAtLeast(1)
        val segmented = row.options.size in 2..4 && row.options.all {
            measure.measure(it.label, style, maxLines = 1).size.width + with(density) { 16.dp.roundToPx() } <= segmentWidth
        }
        Column(Modifier.fillMaxWidth()) {
            if (segmented) {
                RowCaption(row, Modifier.padding(top = 15.dp, bottom = 2.dp))
                Row(
                    Modifier.fillMaxWidth().selectableGroup().padding(bottom = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    row.options.forEach { option ->
                        val selected = option.id == row.value
                        Box(
                            Modifier.weight(1f).clip(RoundedCornerShape(10.dp))
                                .drawBehind {
                                    if (selected) {
                                        val y = size.height - 2.dp.toPx()
                                        val half = 9.dp.toPx()
                                        drawLine(colors.accent, Offset(center.x - half, y),
                                            Offset(center.x + half, y), 2.dp.toPx(), StrokeCap.Round)
                                    }
                                }
                                .selectable(selected, role = Role.RadioButton) { if (!selected) change(option.id) }
                                .heightIn(min = 44.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            BasicText(option.label, style = style.copy(color = if (selected) colors.accent else colors.muted))
                        }
                    }
                }
            } else {
                val duration = if (reduced) 0 else 250
                val angle by animateFloatAsState(
                    if (expanded) -90f else 90f, tween(duration, easing = EaseOut), label = "expand",
                )
                Row(
                    Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = toggle)
                        .heightIn(min = 56.dp).padding(vertical = 13.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    val current = row.options.find { it.id == row.value }?.label.orEmpty()
                    Column(Modifier.weight(1f)) {
                        RowCaption(row)
                        if (current.isNotBlank()) BasicText(current, style = Note.copy(color = colors.accent))
                    }
                    Arrow(colors.muted, angle)
                }
                AnimatedVisibility(
                    visible = expanded,
                    enter = expandVertically(tween(duration, easing = EaseOut), expandFrom = Alignment.Top),
                    exit = shrinkVertically(tween(duration, easing = EaseOut), shrinkTowards = Alignment.Top),
                ) {
                    Column(Modifier.fillMaxWidth().selectableGroup().padding(bottom = 7.dp)) {
                        row.options.forEach { option ->
                            val selected = option.id == row.value
                            Row(
                                Modifier.fillMaxWidth().selectable(selected, role = Role.RadioButton) { change(option.id) }
                                    .heightIn(min = 46.dp).padding(vertical = 7.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                BasicText(option.label, Modifier.weight(1f), style = Label.copy(color = colors.text))
                                if (selected) {
                                    Spacer(Modifier.width(10.dp))
                                    SelectionMark()
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun PercentControl(row: SettingRow, change: (String) -> Unit) {
    val colors = LocalSettingsColors.current
    if (row.max <= row.min) return
    val model = (row.value.toFloatOrNull() ?: row.min).coerceIn(row.min, row.max)
    val step = row.step.takeIf { it > 0f } ?: 1f
    var local by remember(row.id) { mutableFloatStateOf(model) }
    var dragging by remember(row.id) { mutableStateOf(false) }
    var pending by remember(row.id) { mutableStateOf(false) }
    var lastSent by remember(row.id) { mutableLongStateOf(0L) }

    // A returned preview may be older than the released thumb. Wait for its final echo,
    // then resume following external changes. A rejected change falls back to the model.
    LaunchedEffect(pending, model, dragging) {
        if (pending && !dragging) {
            if (abs(model - local) > .001f) delay(450)
            pending = false
        }
    }
    val value = if (dragging || pending) local else model
    Column(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 8.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            RowCaption(row, Modifier.weight(1f))
            val caption = if (row.tag == "seconds") "%.1f s".format(value) else "${value.roundToInt()}%"
            BasicText(caption, style = Label.copy(color = colors.accent))
        }
        Slider(
            value = value,
            valueRange = row.min..row.max,
            onValueChange = { v ->
                val next = (row.min + ((v - row.min) / step).roundToInt() * step).coerceIn(row.min, row.max)
                if (!dragging || next != local) {
                    dragging = true
                    local = next
                    val now = SystemClock.uptimeMillis()
                    if (now - lastSent >= 50) {
                        lastSent = now
                        change(next.toString())
                    }
                }
            },
            onValueChangeFinished = {
                if (dragging) {
                    pending = true
                    dragging = false
                    change(local.toString())
                }
            },
            colors = SliderDefaults.colors(
                thumbColor = colors.accent,
                activeTrackColor = colors.accent,
                inactiveTrackColor = colors.line,
            ),
        )
    }
}
