package com.folialite.settings

import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

internal data class SettingChoice(val id: String, val label: String)
internal data class PreviewBackground(val mode: String, val image: String)

internal data class SettingRow(
    val id: String,
    val kind: String,
    val label: String,
    val value: String,
    val previewMode: String,
    val hint: String,
    val options: List<SettingChoice>,
    val min: Float,
    val max: Float,
    val step: Float,
    val icon: String = "",
    val image: String = "",
    val tag: String = "",
    val disabled: Boolean = false,
)

internal data class SettingsPage(
    val id: String,
    val title: String,
    val rows: List<SettingRow>,
    val focus: String,
    val wide: Boolean,
    val reduced: Boolean,
    val revision: Int,
    val backdrop: PreviewBackground? = null,
) {
    companion object {
        fun read(json: JSONObject) = SettingsPage(
            id = json.optString("id", json.optString("tab")),
            title = json.optString("title"),
            rows = (json.optJSONArray("rows") ?: JSONArray()).items { row ->
                SettingRow(
                    id = row.getString("id"),
                    kind = row.getString("kind"),
                    label = row.getString("label"),
                    value = row.optString("value"),
                    previewMode = row.optString("previewMode"),
                    hint = row.optString("hint"),
                    options = row.optJSONArray("options")?.items {
                        SettingChoice(it.getString("id"), it.getString("label"))
                    }.orEmpty(),
                    min = row.optDouble("min", 0.0).toFloat(),
                    max = row.optDouble("max", 100.0).toFloat(),
                    step = row.optDouble("step", 1.0).toFloat(),
                    icon = row.optString("icon"),
                    image = row.optString("image"),
                    tag = row.optString("tag"),
                    disabled = row.optBoolean("disabled"),
                )
            },
            focus = json.optString("focus"),
            wide = json.optBoolean("wide"),
            reduced = json.optBoolean("reduced"),
            revision = json.optInt("revision"),
            backdrop = json.optJSONObject("backdrop")?.let {
                PreviewBackground(it.optString("mode"), it.optString("image"))
            },
        )

        private inline fun <T> JSONArray.items(convert: (JSONObject) -> T): List<T> =
            List(length()) { convert(getJSONObject(it)) }
    }
}

internal data class SettingsColors(
    val surface: Color = Color(0xFF16171B),
    val group: Color = Color(0xFF202126),
    val text: Color = Color(0xFFF6F6FA),
    val muted: Color = Color(0xFFB3B5C0),
    val line: Color = Color(0xFF35363E),
    val accent: Color = Color(0xFFA4CFEF),
    val low: Color = Color(0xFF9496A2),
)

internal val LocalSettingsColors = staticCompositionLocalOf { SettingsColors() }
internal val LocalSettingsReducedMotion = staticCompositionLocalOf { false }

@Composable
internal fun SettingsContent(page: SettingsPage, send: SendAction) {
    val homeScroll = rememberScrollState()
    // Result updates and keyboard insets never replace the text input.
    key(page.id, page.revision) {
        if (page.id == "home") SettingsHome(page, homeScroll, send)
        else SettingsDetail(page, send)
    }
}
