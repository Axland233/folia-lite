package com.folialite.lyrics

import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executor

/**
 * SuperLyric 可能按行推送，同一首歌只搜索一次。保留未对齐的候选，后续收到更多行时
 * 用最新的 API 正文重新校验，避免早期行数不足导致整首歌都补不上逐字。
 */
internal class ApiWordEnrichment(private val executor: Executor) {
    private class Search(val trackKey: String, val source: String) {
        val donors = CompletableFuture<List<LyricDoc>>()
        @Volatile var latest: LyricDoc? = null
    }

    @Volatile private var current: Search? = null

    fun clear() {
        current = null
    }

    @Synchronized
    fun schedule(
        trackKey: String,
        primary: LyricDoc,
        load: (isCurrent: () -> Boolean) -> List<LyricDoc>,
        publish: (LyricDoc) -> Unit,
    ) {
        if (!LyricEnricher.needsApiWords(primary)) {
            clear()
            return
        }
        val search = current?.takeIf { it.trackKey == trackKey && it.source == primary.source }
            ?: Search(trackKey, primary.source).also { request ->
                current = request
                executor.execute {
                    if (current !== request) return@execute
                    val donors = runCatching { load { current === request }.filter { it.wordLevel } }
                        .getOrDefault(emptyList())
                    request.donors.complete(donors)
                }
            }
        search.latest = primary
        search.donors.thenAcceptAsync({ donors ->
            if (current !== search || search.latest !== primary || donors.isEmpty()) return@thenAcceptAsync
            val enriched = LyricEnricher.enrich(primary, donors, wordsOnly = true)
            if (enriched !== primary && current === search && search.latest === primary) publish(enriched)
        }, executor)
    }
}
