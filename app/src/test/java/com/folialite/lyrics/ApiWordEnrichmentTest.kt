package com.folialite.lyrics

import com.folialite.LyricApi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiWordEnrichmentTest {
    private val tasks = ArrayDeque<Runnable>()
    private val enrichment = ApiWordEnrichment { tasks.addLast(it) }
    private val published = mutableListOf<LyricDoc>()
    private var searches = 0

    private val primary = LyricDoc(
        source = LyricApi.SOURCE_SUPERLYRIC,
        title = "歌",
        artist = "歌手",
        lines = (1..8).map { i ->
            val start = i * 3000L
            LyricLine("第${i}句", start, start + 2500L)
        },
    )

    private val donor = LyricDoc(
        source = "逐字来源",
        lines = primary.lines.map { line ->
            val start = line.startMs - 500L
            LyricLine(
                line.text, start, start + 2000L, translation = "译文", romanization = "拼音",
                words = listOf(
                    LyricWord("第", start + 100, start + 500),
                    LyricWord(line.text.drop(1), start + 500, start + 1200),
                ),
            )
        },
    )

    private fun receive(doc: LyricDoc, key: String = "track", donors: List<LyricDoc> = listOf(donor)) {
        enrichment.schedule(key, doc, load = {
            searches++
            donors
        }, publish = published::add)
    }

    private fun drain() {
        while (tasks.isNotEmpty()) tasks.removeFirst().run()
    }

    @Test
    fun eachApiReceivesOnlyAlignedWordsAndKeepsItsOwnTextTimingAndSideLines() {
        for (source in listOf(LyricApi.SOURCE_SUPERLYRIC, LyricApi.SOURCE_LYRICON, LyricApi.SOURCE_LYRICINFO)) {
            val first = primary.lines.first()
            val annotated = first.copy(
                translation = " ",
                romanization = "原注音",
                words = listOf(LyricWord(first.text, first.startMs, first.endMs)),
            )
            val doc = primary.copy(source = source, lines = listOf(annotated) + primary.lines.drop(1))
            receive(doc)
            assertTrue(published.isEmpty())
            drain()
            val expected = doc.lines.mapIndexed { i, line ->
                line.copy(words = donor.lines[i].words.map {
                    it.copy(startMs = it.startMs + 500, endMs = it.endMs + 500)
                })
            }
            assertEquals(doc.copy(lines = expected), published.single())
            published.clear()
        }
        assertEquals(3, searches)
    }

    @Test
    fun skipsTranslatedOrWordTimedLyricsAndInsufficientContent() {
        val lines = primary.lines
        receive(primary.copy(lines = lines.dropLast(1) + lines.last().copy(translation = "已有译文")))
        receive(primary.copy(lines = lines.dropLast(1) + lines.last().copy(words = donor.lines.last().words)))
        receive(primary.copy(lines = listOf(LyricLine("正在匹配歌词…", 0, 1))))
        receive(primary.copy(lines = lines.take(2) + LyricLine("…", 9000, 10000)))
        drain()
        assertEquals(0, searches)
        assertTrue(published.isEmpty())
    }

    @Test
    fun streamedLinesShareOneSearchAndRecheckCoverageAsMoreLinesArrive() {
        receive(primary.copy(lines = primary.lines.take(3)))
        drain()
        assertTrue(published.isEmpty()) // 只有 3/8 句，供体覆盖率不足。
        receive(primary.copy(lines = primary.lines.take(6)))
        receive(primary)
        drain()
        assertEquals(1, searches)
        assertEquals(8, published.single().lines.size)
        assertTrue(published.single().wordLevel)
    }

    @Test
    fun newerDocumentDuringSearchWinsWithoutAnotherRequest() {
        receive(primary.copy(lines = primary.lines.take(5)))
        receive(primary)
        drain()
        assertEquals(1, searches)
        assertEquals(8, published.single().lines.size)
    }

    @Test
    fun stoppingOrReceivingTranslationDiscardsPendingResults() {
        receive(primary)
        tasks.removeFirst().run()
        enrichment.clear()
        drain()
        receive(primary)
        tasks.removeFirst().run()
        receive(primary.copy(lines = primary.lines.map { it.copy(translation = "API 译文") }))
        drain()
        assertTrue(published.isEmpty())
    }

    @Test
    fun changingTrackOrSourceDiscardsPendingResults() {
        receive(primary)
        tasks.removeFirst().run()
        val otherSource = primary.copy(source = LyricApi.SOURCE_LYRICON)
        receive(otherSource)
        drain()
        assertEquals(LyricApi.SOURCE_LYRICON, published.single().source)
        published.clear()
        receive(otherSource)
        receive(otherSource.copy(title = "新歌"), key = "next")
        drain()
        assertEquals("新歌", published.single().title)
    }

    @Test
    fun noPublishOnFailureWrongSongOrTranslationOnly() {
        val other = donor.copy(lines = donor.lines.map { it.copy(text = "另一首歌") })
        val translation = donor.copy(lines = donor.lines.map { it.copy(words = emptyList()) })
        receive(primary, donors = listOf(other, translation))
        drain()
        enrichment.schedule("next", primary, load = { error("offline") }, publish = { published.add(it) })
        drain()
        assertTrue(published.isEmpty())
    }
}
