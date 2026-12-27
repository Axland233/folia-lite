package com.folialite

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

class SettingsStoreTest {
    @get:Rule val folder = TemporaryFolder()

    @Test
    fun legacySnapshotSeedsOnceAndImportsOnlyMissingKeys() {
        val legacy = """{"style":"商籁","__folia_sync_at":123}"""
        val store = SettingsStore(folder.root, legacy)
        assertEquals("商籁", store.get("style"))
        assertFalse(JSONObject(store.all()).has("__folia_sync_at"))
        assertEquals(0L, store.revision())
        store.importAll("""{"style":"旧值","offset":"125","__folia_sync_at":456}""", "main")
        val reopened = SettingsStore(folder.root, legacy)
        assertEquals("商籁", reopened.get("style"))
        assertEquals("125", reopened.get("offset"))
        assertEquals(2, JSONArray(reopened.keys()).length())
        assertEquals(1L, reopened.revision())

        reopened.clear("stage")
        reopened.clear("main")
        val cleared = SettingsStore(folder.root, legacy)
        assertEquals(0, JSONObject(cleared.all()).length())
        assertEquals(2L, cleared.revision())
        assertEquals("stage", JSONObject(cleared.timelineJson()).getString("writer"))
    }

    @Test
    fun noOpWritesDoNotTouchFilesOrNotifyOtherViews() {
        val events = mutableListOf<Triple<String?, String?, String>>()
        val store = SettingsStore(folder.root) { key, value, writer -> events.add(Triple(key, value, writer)) }
        store.set("scene_id", "", "main")
        val files = listOf("ui-settings.json", "settings-timeline/timeline.json").map { folder.root.resolve(it) }
        files.forEach { assertTrue(it.setLastModified(1_000_000_000_000L)) }
        val times = files.map { it.lastModified() }
        store.set("scene_id", "", "stage")
        store.remove("missing")
        store.importAll("invalid")
        store.importAll("""{"scene_id":"old"}""")
        assertEquals(times, files.map { it.lastModified() })
        assertEquals(1L, store.revision())
        assertEquals(listOf(Triple("scene_id", "", "main")), events)

        store.remove("scene_id", "stage")
        assertEquals(Triple("scene_id", null, "stage"), events.last())
        val entries = JSONObject(SettingsStore(folder.root).timelineJson()).getJSONArray("entries")
        assertEquals(2, entries.length())
        assertTrue(entries.getJSONObject(1).getBoolean("removed"))
    }

    @Test
    fun callbackCanReadAndWriteFromAnotherThread() {
        val worker = Executors.newSingleThreadExecutor()
        try {
            lateinit var store: SettingsStore
            store = SettingsStore(folder.root) { key, _, _ ->
                if (key == "source") {
                    // 若回调持有锁，另一线程的读取会一直等待。
                    worker.submit { store.set("copy", store.get("source")) }.get(5, TimeUnit.SECONDS)
                }
            }
            store.set("source", "classic", "stage")
            val reopened = SettingsStore(folder.root)
            assertEquals("classic", reopened.get("copy"))
            assertEquals(2L, reopened.revision())
        } finally {
            worker.shutdownNow()
        }
    }

    @Test
    fun failedWriteKeepsOldSnapshotAndIdenticalRetryFlushesWithoutNewRevision() {
        var changes = 0
        val store = SettingsStore(folder.root) { _, _, _ -> changes++ }
        store.set("mode", "old")
        val blocked = folder.newFolder("ui-settings.json.tmp")
        store.set("mode", "new")
        assertEquals("new", store.get("mode"))
        val previous = SettingsStore(folder.root)
        assertEquals("old", previous.get("mode"))
        assertEquals(1L, previous.revision())

        assertTrue(blocked.delete())
        store.set("mode", "new")
        val reopened = SettingsStore(folder.root)
        assertEquals("new", reopened.get("mode"))
        assertEquals(2L, reopened.revision())
        assertEquals(2, changes)
    }

    @Test
    fun timelineLimitsDoNotTruncateStoredSettingsOrResetRevision() {
        val entries = JSONArray()
        for (rev in 1..200) entries.put(JSONObject().put("rev", rev))
        folder.newFolder("settings-timeline").resolve("timeline.json")
            .writeText(JSONObject().put("rev", 200).put("entries", entries).toString())
        val value = "字".repeat(180)
        SettingsStore(folder.root).set("large", value, "stage")
        val reopened = SettingsStore(folder.root)
        val recent = JSONObject(reopened.timelineJson()).getJSONArray("entries")
        assertEquals(201L, reopened.revision())
        assertEquals(200, recent.length())
        assertEquals(2, recent.getJSONObject(0).getInt("rev"))
        assertEquals(value.take(160) + "…", recent.getJSONObject(199).getString("value"))
        assertEquals(value, reopened.get("large"))
    }
}
