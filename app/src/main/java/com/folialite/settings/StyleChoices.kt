package com.folialite.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

private val previewShape = RoundedCornerShape(14.dp)

@Composable
internal fun StyleChoices(page: SettingsPage, modifier: Modifier, send: (String, String) -> Unit) {
    val colors = LocalSettingsColors.current
    val actions = remember(page.rows) { page.rows.filter { it.kind == "action" } }
    val (pictured, other) = remember(page.rows) {
        page.rows.filter { it.kind == "option" }.partition { it.hasArtwork() }
    }
    LazyVerticalGrid(
        columns = GridCells.Adaptive(124.dp),
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(start = 4.dp, end = 4.dp, bottom = 17.dp, top = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(15.dp),
    ) {
        if (actions.isNotEmpty()) item(span = { GridItemSpan(maxLineSpan) }) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                actions.forEach { row ->
                    Row(
                        Modifier.weight(1f).clip(previewShape).background(colors.group)
                            .clickable(role = Role.Button) { send(row.id, "") }
                            .heightIn(min = 46.dp).padding(horizontal = 13.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        Text(row.label, Modifier.weight(1f), color = colors.text, fontSize = 14.sp, lineHeight = 20.sp)
                        HomeGlyph("forward", colors.muted, 14.dp)
                    }
                }
            }
        }
        items(pictured, key = { it.id }) { row ->
            val selected = row.value.toBoolean()
            Column(
                Modifier.fillMaxWidth().clip(previewShape)
                    .selectable(selected, role = Role.RadioButton) { send(row.id, "") },
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val ring = if (selected) Modifier.border(2.dp, colors.accent, previewShape) else Modifier
                Box(Modifier.fillMaxWidth().aspectRatio(16f / 10f).then(ring).clip(previewShape).background(colors.group)) {
                    StyleArtwork(row, page.backdrop, Modifier.matchParentSize(), thumbnail = true)
                    if (selected) Box(Modifier.align(Alignment.TopEnd).padding(7.dp)) { SelectionMark() }
                }
                Text(
                    row.label, color = if (selected) colors.accent else colors.text, textAlign = TextAlign.Center,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                    fontSize = 14.sp, lineHeight = 19.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                )
            }
        }
        // Registry entries without a matching Folia image retain their own name.
        // A mod must never be illustrated by a different built-in mode.
        if (other.isNotEmpty()) item(span = { GridItemSpan(maxLineSpan) }) {
            Column(Modifier.fillMaxWidth().clip(previewShape).background(colors.group)) {
                other.forEach { row ->
                    val selected = row.value.toBoolean()
                    Row(
                        Modifier.fillMaxWidth().selectable(selected, role = Role.RadioButton) { send(row.id, "") }
                            .heightIn(min = 54.dp).padding(horizontal = 15.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(row.label, Modifier.weight(1f), color = colors.text, fontSize = 15.sp, lineHeight = 22.sp)
                        if (selected) SelectionMark()
                    }
                }
            }
        }
    }
}
