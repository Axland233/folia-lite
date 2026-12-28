package com.folialite.settings

import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

private val rose = Color(0xFFFFA499)

@Composable
internal fun PlayerRows(rows: List<SettingRow>, body: JSONObject, modifier: Modifier, act: SendAction) {
    val reduced = LocalSettingsReducedMotion.current
    var expanded by remember { mutableStateOf("") }
    val fields = remember { mutableStateMapOf<String, TextFieldValue>() }
    val form = body.optString("token").endsWith("/ai-form")
    LazyColumn(modifier.fillMaxWidth(), contentPadding = PaddingValues(start = 10.dp, end = 10.dp, bottom = 10.dp)) {
        itemsIndexed(rows, key = { _, row -> row.id }) { index, row ->
            val send: (String) -> Unit = { value -> if (!row.disabled) act(row.id, value) }
            val standalone = row.kind in setOf("section", "note", "line", "empty", "queue")
            val previous = rows.getOrNull(index - 1)?.kind
            val next = rows.getOrNull(index + 1)?.kind
            val groupBreak = setOf(null, "section", "note", "line", "empty", "queue", "sample", "version")
            val start = previous in groupBreak || row.kind in listOf("sample", "version")
            val end = next in groupBreak || row.kind in listOf("sample", "version")
            val top = if (start) 17.dp else 3.dp
            val bottom = if (end) 17.dp else 3.dp
            val move = if (reduced) Modifier else Modifier.animateItem(
                fadeInSpec = null, placementSpec = spring(dampingRatio = 1f, stiffness = 570f), fadeOutSpec = null,
            )
            val group = if (standalone) Modifier else Modifier.padding(top = if (start) 7.dp else 1.dp)
                .clip(RoundedCornerShape(top, top, bottom, bottom)).background(playerColors.group)
            Box(move.fillMaxWidth().then(group)) {
                when (row.kind) {
                    "slider" -> PercentControl(row, send)
                    "toggle", "option" -> LinkOrSwitch(row, reduced, send)
                    "choice" -> ChoiceControl(row, expanded == row.id, reduced, {
                        expanded = if (expanded == row.id) "" else row.id
                    }) { expanded = ""; send(it) }
                    "field", "secret" -> {
                        val text = fields[row.id] ?: TextFieldValue(row.value, TextRange(row.value.length))
                        FormField(row, text) { value ->
                            fields[row.id] = value
                            if (!form && text.text != value.text) send(value.text)
                        }
                    }
                    "section", "note" -> {
                        val section = row.kind == "section"
                        Text(row.label, Modifier.padding(start = 10.dp, end = 10.dp, top = if (section) 17.dp else 8.dp, bottom = 3.dp),
                            color = if (section) playerColors.muted else playerColors.low, fontSize = if (section) 14.sp else 12.sp,
                            lineHeight = 18.sp, fontWeight = if (section) FontWeight.Medium else FontWeight.Normal)
                    }
                    "line" -> Text(row.label, Modifier.fillMaxWidth().pressable { send("") }.padding(horizontal = 10.dp, vertical = 9.dp), fontSize = 13.sp,
                        color = if (row.tag.isNotEmpty()) rose else playerColors.muted,
                        textDecoration = if (row.tag.isNotEmpty()) TextDecoration.LineThrough else null)
                    "empty" -> Column(Modifier.fillMaxWidth().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        HomeGlyph(row.icon, playerColors.low, 32.dp)
                        Text(row.label, color = playerColors.muted, fontSize = 14.sp)
                    }
                    "offset" -> OffsetEditor(row, send)
                    "sample", "version", "current" -> Information(row, body)
                    else -> ActionLine(row) {
                        if (form && row.id == "submit") {
                            val data = JSONObject()
                            rows.filter { it.kind == "field" || it.kind == "secret" }
                                .forEach { data.put(it.id, fields[it.id]?.text ?: it.value) }
                            send(data.toString())
                        } else send("")
                    }
                }
            }
        }
    }
}

@Composable
private fun FormField(row: SettingRow, text: TextFieldValue, change: (TextFieldValue) -> Unit) {
    val secret = row.kind == "secret"
    Column(Modifier.fillMaxWidth().padding(horizontal = 15.dp, vertical = 11.dp)) {
        Text(row.label, color = playerColors.muted, fontSize = 12.sp)
        BasicTextField(
            value = text, onValueChange = change,
            modifier = Modifier.fillMaxWidth().semantics { contentDescription = row.label }.padding(vertical = 9.dp),
            singleLine = row.tag != "multi", maxLines = if (row.tag == "multi") 5 else 1,
            textStyle = TextStyle(color = playerColors.text, fontSize = 15.sp, lineHeight = 20.sp),
            cursorBrush = SolidColor(playerColors.accent),
            keyboardOptions = KeyboardOptions(keyboardType = when {
                secret -> KeyboardType.Password
                row.id == "url" -> KeyboardType.Uri
                else -> KeyboardType.Text
            }),
            visualTransformation = if (secret) PasswordVisualTransformation() else VisualTransformation.None,
        )
        if (row.hint.isNotEmpty()) Text(row.hint, color = playerColors.low, fontSize = 12.sp, lineHeight = 17.sp)
    }
}

@Composable
private fun ActionLine(row: SettingRow, click: () -> Unit) {
    val track = row.kind == "queue"
    val tint = when {
        row.disabled -> playerColors.low
        row.kind == "danger" -> rose
        row.tag.isNotBlank() || row.id == "submit" -> playerColors.accent
        else -> playerColors.text
    }
    Row(Modifier.fillMaxWidth().then(if (row.disabled) Modifier else Modifier.pressable(click))
        .heightIn(min = if (track) 61.dp else 52.dp)
        .padding(horizontal = if (track) 7.dp else 15.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(11.dp), verticalAlignment = Alignment.CenterVertically) {
        if (track) PlayerImage(row.image, Modifier.size(39.dp).clip(RoundedCornerShape(10.dp)))
        else if (row.icon.isNotBlank()) HomeGlyph(row.icon, if (tint == playerColors.text) playerColors.muted else tint, 19.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(row.label, color = tint, fontSize = 15.sp, lineHeight = 20.sp,
                maxLines = if (track) 1 else 3, fontWeight = FontWeight.Medium, overflow = TextOverflow.Ellipsis)
            if (row.hint.isNotBlank()) Text(row.hint, color = playerColors.muted, fontSize = 12.sp, lineHeight = 17.sp,
                maxLines = if (track) 1 else Int.MAX_VALUE, overflow = TextOverflow.Ellipsis)
        }
        if (track) Text(row.tag.ifBlank { row.value }, color = if (row.tag.isNotBlank()) tint else playerColors.low, fontSize = 12.sp)
        else if (!row.disabled && row.kind != "danger") HomeGlyph("forward", playerColors.low, 15.dp)
    }
}

@Composable
private fun Information(row: SettingRow, body: JSONObject) {
    Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        val version = row.kind == "version"
        Text(row.label, color = if (version) playerColors.text else playerColors.muted,
            fontSize = if (version) 26.sp else 13.sp, fontWeight = FontWeight.SemiBold)
        if (row.value.isNotBlank()) Text(row.value, color = playerColors.text, fontWeight = FontWeight.Medium, fontSize = 16.sp)
        if (row.hint.isNotBlank()) Text(row.hint, color = playerColors.muted, fontSize = 13.sp, lineHeight = 19.sp)
        if (row.kind == "sample") {
            val colors = body.optJSONArray("colors")
            Row(Modifier.fillMaxWidth().padding(top = 7.dp).height(28.dp).clip(RoundedCornerShape(9.dp))) {
                repeat(colors?.length() ?: 0) { i ->
                    val color = runCatching { Color(android.graphics.Color.parseColor(colors?.optString(i).orEmpty())) }.getOrNull()
                    if (color != null) Box(Modifier.weight(if (i == 0) 2f else 1f).fillMaxHeight().background(color))
                }
            }
        }
    }
}

@Composable
private fun OffsetEditor(row: SettingRow, send: (String) -> Unit) {
    val value = row.value.toIntOrNull() ?: 0
    Column(Modifier.fillMaxWidth().padding(horizontal = 15.dp, vertical = 11.dp)) {
        Text(row.label, color = playerColors.text, fontSize = 15.sp)
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween) {
            for (delta in listOf(-250, 0, 250)) {
                val caption = when (delta) { 0 -> "$value ms"; 250 -> "+250"; else -> "−250" }
                Box(Modifier.height(40.dp).weight(if (delta == 0) 1.6f else 1f)
                    .clip(RoundedCornerShape(12.dp)).then(if (delta == 0) Modifier.semantics {
                        contentDescription = row.hint
                    } else Modifier.background(playerColors.line)).pressable {
                        send(if (delta == 0) "0" else (value + delta).toString())
                    }, contentAlignment = Alignment.Center) {
                    Text(caption, color = if (delta == 0) playerColors.accent else playerColors.text, fontSize = 15.sp)
                }
            }
        }
    }
}
