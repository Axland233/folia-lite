package com.folialite.lyrics

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.concurrent.Executors

class LyricDiskCacheTest {
    @get:Rule val folder = TemporaryFolder()
    private val dir get() = folder.root
    private fun entry(hits: Int = 0) = JSONObject().put("hits", hits).put("text", "歌曲🎵")
    private fun assertStats(cache: LyricDiskCache) {
        val files = dir.listFiles()!!.filter { it.isFile }
        assertEquals(LyricDiskCache.Stats(files.sumOf { it.length() }, files.size), cache.stats())
    }

    @Test fun handlesOldFilesAndKeepsCountersAccurateWhenHitsGainDigits() {
        val cache = LyricDiskCache(dir)
        cache.put("one", entry(9))
        val restarted = LyricDiskCache(dir)
        val original = restarted.stats()
        repeat(1000) { assertSame(original, restarted.stats()) }
        assertEquals(10, restarted.read("one") { true }!!.getInt("hits"))
        assertEquals(original.bytes + 1L, restarted.stats().bytes)
        restarted.put("one", entry().put("text", "替换歌词"))
        assertStats(restarted)
        assertNull(restarted.read("one") { false })
        assertEquals(LyricDiskCache.Stats(0, 0), restarted.stats())
    }

    @Test fun evictsFewestHitsAndKeepsEditedFilesOutsideTheCache() {
        val edits = folder.newFolder("lyric-edits")
        val edited = File(edits, "keep.json").apply { writeText("FIA") }
        val cache = LyricDiskCache(folder.newFolder("lyrics"), entry().toString().toByteArray().size.toLong())
        cache.put("popular", entry(2))
        cache.put("other", entry())
        assertNull(cache.read("other") { true })
        assertEquals(3, cache.read("popular") { true }!!.getInt("hits"))
        cache.clear()
        assertEquals(LyricDiskCache.Stats(0, 0), cache.stats())
        assertEquals("FIA", edited.readText())
    }

    @Test fun recoversFromUnreadableEntryAndSupportsConcurrentReads() {
        val cache = LyricDiskCache(dir)
        cache.put("one", entry())
        val pool = Executors.newFixedThreadPool(4)
        try {
            val jobs = List(40) { pool.submit<Int> { cache.read("one") { true }!!.getInt("hits") } }
            assertEquals((1..40).toList(), jobs.map { it.get() }.sorted())
        } finally {
            pool.shutdownNow()
        }
        assertStats(cache)
        dir.listFiles()!!.single().writeText("bad JSON")
        val restarted = LyricDiskCache(dir)
        assertNull(restarted.read("one") { true })
        assertStats(restarted)
        restarted.put("again", entry())
        restarted.remove("again")
        restarted.remove("again")
        assertStats(restarted)
    }
}
