package com.folialite.lyrics

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

class LyricEnricherTest {
    private fun line(
        text: String,
        startMs: Long,
        words: List<LyricWord> = emptyList(),
        translation: String? = null,
        romanization: String? = null,
    ) = LyricLine(
        text = text,
        startMs = startMs,
        endMs = startMs + 3000,
        translation = translation,
        romanization = romanization,
        words = words,
    )

    private fun charWords(text: String, lineStartMs: Long): List<LyricWord> =
        text.mapIndexed { index, ch ->
            LyricWord(ch.toString(), lineStartMs + 100L + index * 120L, lineStartMs + 180L + index * 120L)
        }

    private fun doc(name: String, lines: List<LyricLine>) = LyricDoc(name, "歌", "歌手", lines)

    private val texts = listOf(
        "夜色漫过城市的天台",
        "风把旧磁带吹得很响",
        "我们还在等同一首歌",
        "等它把这一刻留住",
        "让歌词重新长出光",
    )
    private val starts = listOf(1_000L, 4_200L, 8_600L, 13_200L, 17_800L)

    private fun primaryDocs(lines: List<LyricLine> = texts.indices.map { line(texts[it], starts[it]) }) =
        doc("主来源", lines)

    private fun lyricDonor(shift: Long = 0L, withWords: Boolean = true): LyricDoc = doc(
        "逐字供体",
        texts.mapIndexed { index, text ->
            line(
                text = text,
                startMs = starts[index] - shift,
                words = if (withWords) charWords(text, starts[index] - shift) else emptyList(),
                translation = "译文 ${index + 1}",
                romanization = "romanization ${index + 1}",
            )
        },
    )

    @Test
    fun alignedSameSongOverlaysWordsTranslationAndRomanization() {
        val primary = primaryDocs()
        val donor = lyricDonor(shift = 500L)

        val merged = LyricEnricher.enrich(primary, listOf(donor))

        assertEquals("主来源", merged.source)
        for (index in texts.indices) {
            val original = primary.lines[index]
            val result = merged.lines[index]
            assertEquals(original.text, result.text)
            assertEquals(original.startMs, result.startMs)
            assertEquals(original.endMs, result.endMs)
            assertEquals(original.text, result.words.joinToString("") { it.text })
            assertEquals(original.startMs + 100L, result.words.first().startMs)
            assertEquals("译文 ${index + 1}", result.translation)
            assertEquals("romanization ${index + 1}", result.romanization)
        }
    }

    @Test
    fun rejectsDifferentSongEvenWhenTitleMetadataWouldLookTheSame() {
        val primary = primaryDocs()
        val other = doc(
            "别的歌",
            listOf(
                line("清晨的公车经过海边", 1_000),
                line("你把昨天写进了明信片", 4_200),
                line("潮水退去以后才看见", 8_600),
                line("我们都已走得很远", 13_200),
            ),
        )

        assertNull(LyricEnricher.align(primary, other))
        assertSame(primary, LyricEnricher.enrich(primary, listOf(other)))
    }

    @Test
    fun rejectsSameWordsWhenLineTimingsDoNotShareOneOffset() {
        val primary = primaryDocs()
        val badTiming = doc(
            "同名不同版本",
            texts.mapIndexed { index, text ->
                line(text, listOf(100L, 9_500L, 23_000L, 41_000L, 55_000L)[index], translation = "错位译文")
            },
        )

        assertNull(LyricEnricher.align(primary, badTiming))
        assertSame(primary, LyricEnricher.enrich(primary, listOf(badTiming)))
    }

    @Test
    fun rejectsTooFewOrTooSmallOverlap() {
        val primary = primaryDocs()
        val onlyTwo = doc("只有两句", texts.take(2).mapIndexed { index, text -> line(text, starts[index]) })
        val mostlyDifferent = doc(
            "大部分不同",
            listOf(
                line(texts[0], starts[0]),
                line("第一句不一样", starts[1]),
                line("第二句不一样", starts[2]),
                line("第三句不一样", starts[3]),
                line("第四句不一样", starts[4]),
            ),
        )

        assertNull(LyricEnricher.align(primary, onlyTwo))
        assertNull(LyricEnricher.align(primary, mostlyDifferent))
    }

    @Test
    fun toleratesCreditsLinesAndIgnoresPunctuationForAlignment() {
        val primary = primaryDocs(
            listOf(
                line("夜色，漫过城市的天台", starts[0]),
                line("风把旧磁带吹得很响！", starts[1]),
                line("我们还在等同一首歌", starts[2]),
                line("等它把这一刻留住。", starts[3]),
                line("让歌词重新长出光？", starts[4]),
            ),
        )
        val donor = lyricDonor(withWords = false)
        val withCredits = donor.copy(
            lines = listOf(
                line("作词：某人", 100),
                line("编曲：某人", 500),
            ) + donor.lines,
        )

        val alignment = LyricEnricher.align(primary, withCredits)
        assertNotNull(alignment)
        assertEquals(5, alignment!!.pairs.size)
        assertTrue(alignment.primaryCoverage == 1.0)

        val merged = LyricEnricher.enrich(primary, listOf(withCredits))
        // 标点不同不硬套逐字，但同一句的译文/罗马音仍然可以补。
        assertTrue(merged.lines.all { it.words.isEmpty() })
        assertEquals("译文 1", merged.lines.first().translation)
        assertEquals("romanization 1", merged.lines.first().romanization)
    }

    @Test
    fun neverOverwritesPrimaryWordsTranslationOrRomanization() {
        val ownWords = listOf(LyricWord("夜色", starts[0], starts[0] + 500), LyricWord("漫过城市的天台", starts[0] + 500, starts[0] + 2_000))
        val primary = primaryDocs(
            listOf(
                line(texts[0], starts[0], words = ownWords, translation = "原译", romanization = "original"),
            ) + texts.drop(1).mapIndexed { index, text -> line(text, starts[index + 1]) },
        )
        val donor = lyricDonor()

        val merged = LyricEnricher.enrich(primary, listOf(donor))

        assertEquals(ownWords, merged.lines[0].words)
        assertEquals("原译", merged.lines[0].translation)
        assertEquals("original", merged.lines[0].romanization)
        assertEquals("译文 2", merged.lines[1].translation)
    }

    @Test
    fun trimsOnlyOuterWhitespaceFromKrcWordChunks() {
        val primary = primaryDocs(
            listOf(line("Hello world", 1_000)) + texts.drop(1).mapIndexed { index, text -> line(text, starts[index + 1]) },
        )
        val donor = lyricDonor().let { source ->
            source.copy(lines = listOf(
                line(
                    "Hello world",
                    1_000,
                    words = listOf(
                        LyricWord("  Hello ", 1_100, 1_500),
                        LyricWord("world  ", 1_500, 2_000),
                    ),
                ),
            ) + source.lines.drop(1))
        }

        val merged = LyricEnricher.enrich(primary, listOf(donor))

        assertEquals("Hello world", merged.lines[0].words.joinToString("") { it.text })
        assertEquals(listOf("Hello ", "world"), merged.lines[0].words.map { it.text })
        assertEquals(1_100L, merged.lines[0].words.first().startMs)
    }

    @Test
    fun usesGlobalOffsetToAlignRepeatedChorusLinesOneToOne() {
        val chorus = "副歌一起唱"
        val p = doc(
            "主",
            listOf(
                line(chorus, 1_000),
                line("第一段主歌", 3_000),
                line(chorus, 5_000),
                line("第二段主歌", 8_000),
                line(chorus, 11_000),
            ),
        )
        val donorStarts = listOf(2_000L, 4_000L, 6_000L, 9_000L, 12_000L)
        val d = doc(
            "供体",
            listOf(chorus, "第一段主歌", chorus, "第二段主歌", chorus).mapIndexed { index, text ->
                line(text, donorStarts[index], words = charWords(text, donorStarts[index]), translation = "chorus ${index + 1}")
            },
        )

        val alignment = LyricEnricher.align(p, d)
        assertNotNull(alignment)
        assertEquals(-1_000L, alignment!!.offsetMs)
        assertEquals(mapOf(0 to 0, 1 to 1, 2 to 2, 3 to 3, 4 to 4), alignment.pairs.associate { it.primaryIndex to it.donorIndex })

        val merged = LyricEnricher.enrich(p, listOf(d))
        for (index in p.lines.indices) {
            assertEquals(p.lines[index].text, merged.lines[index].words.joinToString("") { it.text })
            assertEquals(p.lines[index].startMs + 100L, merged.lines[index].words.first().startMs)
            assertEquals("chorus ${index + 1}", merged.lines[index].translation)
        }
    }

    @Test
    fun rejectsOffsetTooLargeToBeTheSameRecording() {
        val primary = primaryDocs()
        val donor = lyricDonor(shift = 4_000L)
        assertNull(LyricEnricher.align(primary, donor))
    }
}
