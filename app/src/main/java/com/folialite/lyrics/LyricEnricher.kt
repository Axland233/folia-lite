package com.folialite.lyrics

import java.text.Normalizer
import kotlin.math.abs

/** 一对被确认指向同一句歌词的行；residualMs 是扣掉整首时间平移后的时间差。 */
data class LyricLinePair(
    val primaryIndex: Int,
    val donorIndex: Int,
    val residualMs: Long,
)

data class LyricAlignment(
    val pairs: List<LyricLinePair>,
    val offsetMs: Long,
    val medianResidualMs: Long,
    val primaryCoverage: Double,
    val donorCoverage: Double,
)

/**
 * 把另一份**已验证为同一首歌**的歌词里的逐字时间、翻译和罗马音叠到主歌词上。
 *
 * 文字、时间轴和主歌词本身始终保留；供体只填空字段。同曲判断不是只比标题：
 * 至少三句歌词去标点/空白后一致，双方正文行覆盖都达到门槛；这些相同的行还必须能用
 * 同一个全曲时间平移对齐，扣掉平移后的残差保持很小。少量前奏、制作名单行不影响，
 * 但同名翻唱、串烧、拼接歌词或只是刚好一两句相同都会被拒。
 */
object LyricEnricher {
    private const val MIN_MATCHED_LINES = 3
    private const val MIN_PRIMARY_COVERAGE = 0.60
    private const val MIN_DONOR_COVERAGE = 0.50
    private const val MAX_OFFSET_MS = 3_000L
    private const val OFFSET_CLUSTER_MS = 800L
    private const val MAX_LINE_RESIDUAL_MS = 1_000L
    private const val MAX_MEDIAN_RESIDUAL_MS = 450L

    private data class ContentLine(
        val index: Int,
        val key: String,
        val startMs: Long,
    )

    /** API 只为无译文、无逐字的整句歌词补时间。占位或正文太少时无法通过同曲校验。 */
    internal fun needsApiWords(doc: LyricDoc): Boolean =
        !doc.wordLevel && doc.lines.all { it.translation.isNullOrBlank() } &&
            doc.lines.asSequence().filter { normalizeLineForMatch(it.text).isNotEmpty() }
                .take(MIN_MATCHED_LINES).count() == MIN_MATCHED_LINES

    fun enrich(primary: LyricDoc, donors: List<LyricDoc>, wordsOnly: Boolean = false): LyricDoc {
        if (donors.isEmpty()) return primary
        val lines = primary.lines.toMutableList()
        var changed = false
        for (donor in donors) {
            if (donor.lines.none { it.hasOverlayContribution(wordsOnly) }) continue
            val alignment = align(primary, donor) ?: continue
            for (pair in alignment.pairs) {
                val target = lines.getOrNull(pair.primaryIndex) ?: continue
                val source = donor.lines.getOrNull(pair.donorIndex) ?: continue
                var next = target
                if (target.words.size <= 1) {
                    shiftedWords(target, source)?.let { words ->
                        next = next.copy(words = words)
                    }
                }
                if (!wordsOnly && next.translation.isNullOrBlank() && !source.translation.isNullOrBlank()) {
                    next = next.copy(translation = source.translation.trim())
                }
                if (!wordsOnly && next.romanization.isNullOrBlank() && !source.romanization.isNullOrBlank()) {
                    next = next.copy(romanization = source.romanization.trim())
                }
                if (next !== target) {
                    lines[pair.primaryIndex] = next
                    changed = true
                }
            }
        }
        return if (changed) primary.copy(lines = lines) else primary
    }

    /** 仅供同曲对齐使用；不改原歌词。返回 null 表示证据不足，应整份丢弃，不能部分叠加。 */
    fun align(primary: LyricDoc, donor: LyricDoc): LyricAlignment? {
        val left = contentLines(primary)
        val right = contentLines(donor)
        if (left.size < MIN_MATCHED_LINES || right.size < MIN_MATCHED_LINES) return null

        val offsets = ArrayList<Long>()
        for (a in left) {
            for (b in right) {
                if (a.key == b.key) offsets.add(a.startMs - b.startMs)
            }
        }
        if (offsets.size < MIN_MATCHED_LINES) return null
        offsets.sort()

        // 同一首歌在不同平台的整首时间可能相差一个固定值；相同的副歌会给出多组差值，
        // 取最密集的一组作为候选平移，再用逐行残差做第二次筛选。
        var bestFrom = 0
        var bestTo = 0
        var windowFrom = 0
        for (to in offsets.indices) {
            while (offsets[to] - offsets[windowFrom] > OFFSET_CLUSTER_MS) windowFrom++
            if (to - windowFrom > bestTo - bestFrom) {
                bestFrom = windowFrom
                bestTo = to
            }
        }
        val offset = offsets[(bestFrom + bestTo) / 2]
        if (abs(offset) > MAX_OFFSET_MS) return null

        data class Candidate(val primaryIndex: Int, val donorIndex: Int, val residualMs: Long)
        val possible = ArrayList<Candidate>()
        for (a in left) for (b in right) {
            if (a.key != b.key) continue
            val residual = abs((a.startMs - b.startMs) - offset)
            if (residual <= MAX_LINE_RESIDUAL_MS) {
                possible.add(Candidate(a.index, b.index, residual))
            }
        }
        if (possible.size < MIN_MATCHED_LINES) return null
        possible.sortWith(compareBy<Candidate> { it.residualMs }.thenBy { it.primaryIndex }.thenBy { it.donorIndex })

        // 一句只能对上另一份里的一句，避免副歌重复时同一行被多次使用、虚增覆盖率。
        val usedPrimary = HashSet<Int>()
        val usedDonor = HashSet<Int>()
        val pairs = ArrayList<LyricLinePair>()
        for (candidate in possible) {
            if (!usedPrimary.add(candidate.primaryIndex)) continue
            if (!usedDonor.add(candidate.donorIndex)) {
                usedPrimary.remove(candidate.primaryIndex)
                continue
            }
            pairs.add(LyricLinePair(candidate.primaryIndex, candidate.donorIndex, candidate.residualMs))
        }
        pairs.sortBy { it.primaryIndex }
        if (pairs.size < MIN_MATCHED_LINES) return null

        val primaryCoverage = pairs.size.toDouble() / left.size
        val donorCoverage = pairs.size.toDouble() / right.size
        val residuals = pairs.map { it.residualMs }.sorted()
        val medianResidual = residuals[residuals.size / 2]
        if (primaryCoverage < MIN_PRIMARY_COVERAGE || donorCoverage < MIN_DONOR_COVERAGE) return null
        if (medianResidual > MAX_MEDIAN_RESIDUAL_MS) return null

        return LyricAlignment(
            pairs = pairs,
            offsetMs = offset,
            medianResidualMs = medianResidual,
            primaryCoverage = primaryCoverage,
            donorCoverage = donorCoverage,
        )
    }

    internal fun normalizeLineForMatch(value: String): String {
        val normalized = Normalizer.normalize(value, Normalizer.Form.NFKC).lowercase()
        val out = StringBuilder(normalized.length)
        for (ch in normalized) if (ch.isLetterOrDigit()) out.append(ch)
        return out.toString()
    }

    private fun contentLines(doc: LyricDoc): List<ContentLine> = doc.lines.mapIndexedNotNull { index, line ->
        val key = normalizeLineForMatch(line.text)
        key.takeIf { it.isNotEmpty() }?.let { ContentLine(index, it, line.startMs) }
    }

    private fun LyricLine.hasOverlayContribution(wordsOnly: Boolean): Boolean =
        words.size > 1 || (!wordsOnly && (!translation.isNullOrBlank() || !romanization.isNullOrBlank()))

    /**
     * 逐字只放到文字完全一致的主歌词行上。KRC 的词块常带首尾空格，先只裁这两端；
     * 如果两份正文的标点/文字本身不同，宁可不上逐字，也不拿错位的词块硬套。
     */
    private fun shiftedWords(target: LyricLine, source: LyricLine): List<LyricWord>? {
        if (source.words.size <= 1) return null
        val raw = source.words.map { it.text }.joinToString("")
        val text = source.text.trim()
        if (raw.trim() != text || text != target.text) return null
        val firstSignificant = raw.indexOfFirst { !it.isWhitespace() }
        val afterSignificant = raw.indexOfLast { !it.isWhitespace() } + 1
        if (firstSignificant < 0 || afterSignificant <= firstSignificant) return null

        val trimmed = ArrayList<LyricWord>(source.words.size)
        var cursor = 0
        for (word in source.words) {
            val wordStart = cursor
            val wordEnd = cursor + word.text.length
            cursor = wordEnd
            val from = maxOf(wordStart, firstSignificant)
            val to = minOf(wordEnd, afterSignificant)
            if (from < to) trimmed.add(word.copy(text = raw.substring(from, to)))
        }
        if (trimmed.size <= 1 || trimmed.joinToString("") { it.text } != target.text) return null
        if (trimmed.zipWithNext().any { (a, b) -> b.startMs < a.startMs }) return null

        val delta = target.startMs - source.startMs
        return trimmed.map { word ->
            word.copy(startMs = word.startMs + delta, endMs = word.endMs + delta)
        }
    }
}
