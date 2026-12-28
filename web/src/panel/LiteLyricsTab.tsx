import { useContext, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, FileText, RotateCcw, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LyricTimelineOffsetControl from '@/components/panelTab/LyricTimelineOffsetControl';
import { EditLyricsButton } from '@/components/fiaEditor/EditLyricsButton';
import { FiaEditorContext } from '@/components/fiaEditor/FiaEditorHost';
import { PanelIconButton } from '@/components/panelTab/shell/PanelIconButton';
import { PanelRow } from '@/components/panelTab/shell/PanelRow';
import { clearMatch, setPref } from '../bridge';
import type { LiteModel } from '../app/useLiteModel';
import { applyFiaLyric } from '../app/liteFia';
import LiteLyricMatch from './LiteLyricMatch';

import { lt } from '../i18n/liteT';
import { action, useNativeRows, type PlayerRow } from './nativeRows';
import { usePlaybackStore } from '@/stores/usePlaybackStore';
import { untransformedLyrics } from '@/services/hostExtensionHooks';
import { songToExportMetadata } from '@/services/lyricExport/lyricCacheMetadata';
import { getLyricSegmentationRecord } from '@/stores/useLyricSegmentationStore';
import { lyricsBeforeRules } from '@/utils/lyrics/lyricLineRules';
import { applyLyricWordSegmentation } from '@/utils/lyrics/lyricSegmentationRecord';
import { getPlaybackSongKey, isLocalPlaybackSong, isNavidromePlaybackSong } from '@/utils/appPlaybackGuards';
// src/panel/LiteLyricsTab.tsx
// 面板的「歌词」页：现在用的是哪份歌词、时间轴偏移、手动匹配。手动匹配打开原版歌词匹配窗口
// （LiteLyricMatch），不再自己画一套搜索列表。

type Props = {
    model: LiteModel;
};

export default function LiteLyricsTab({ model }: Props) {
    const { t } = useTranslation();
    const heading = useId();
    const [matchOpen, setMatchOpen] = useState(false);
    const openFiaEditor = useContext(FiaEditorContext);

    const rawSource = model.nativeLyric.source;
    // 原生有时把「来源 · 逐字」拼成一条 status；拆掉后缀后再按语言映射来源名。
    const sourceName = rawSource.split(' · ')[0];
    const sourceKey = sourceName.includes('汽水')
        ? 'qishui'
        : sourceName.includes('网易')
            ? 'netease'
            : /QQ/i.test(sourceName)
                ? 'qq'
                : sourceName.includes('酷狗')
                    ? 'kugou'
                    : /LRCLIB/i.test(sourceName)
                        ? 'lrclib'
                        : null;
    // 被控端传来的歌词：旧原生叫「电脑」，v2 可能叫「被控端/host」；统一显示当前角色名。
    const sourceLabel = (sourceName === '电脑' || sourceName === '被控端' || sourceName === 'host')
        ? t('lite.link.host')
        : (sourceName === '控制端' || sourceName === 'control')
            ? t('lite.link.control')
            : sourceName === '未找到歌词'
                ? lt('toast.noLyrics', '没找到歌词')
                : sourceKey
                    ? t(`liteLyrics.${sourceKey}`)
                    : (sourceName || t('localMusic.statusNone'));
    const wordLevel = model.nativeLyric.wordLevel || rawSource.includes('逐字');
    const hasTranslation = rawSource.includes('翻译')
        || (model.nativeLyric.lines ?? []).some(line => Boolean(line.tr));
    const formats = [
        wordLevel ? lt('lyric.wordByWord', '逐字') : '',
        hasTranslation ? lt('lyric.hasTranslation', '翻译') : '',
        model.nativeLyric.manual ? t('lite.menu.manual') : '',
    ].filter(Boolean);
    const matching = model.nativeLyric.matching;
    const lyricApiMode = model.state.lyricApiMode || '';
    const receivingMode = Boolean(model.state.lyricApiEnabled)
        && (lyricApiMode === 'recv_lyricon' || lyricApiMode === 'recv_superlyric' || lyricApiMode === 'recv_lyricinfo');
    const receiving = receivingMode && !model.nativeLyric.apiFallback;
    const receiveModeLabel = lyricApiMode === 'recv_superlyric'
        ? 'lite.settings.lyricApiRecvSuperLyric'
        : lyricApiMode === 'recv_lyricon'
            ? 'lite.settings.lyricApiRecvLyricon'
            : 'lite.settings.lyricApiRecvLyricInfo';

    const waiting = receiving ? lt('lyricApi.receiveWait', '等待 API 发送歌词…') : t('localMusic.matching');
    const rows: PlayerRow[] = [
        { id: 'source', kind: 'current', label: matching ? waiting : sourceLabel,
            value: matching ? '' : formats.join(' / '), hint: receiving ? t(receiveModeLabel) : lt('auto.68702daae7', '优先匹配逐字歌词，没有就用逐行') },
        { id: 'offset', kind: 'offset', label: t('localMusic.lyricTimelineOffset'), value: String(model.state.offset),
            hint: t('localMusic.resetLyricTimelineOffset'), run: value => {
                if (Number.isSafeInteger(+value)) setPref('offset', +value);
            } },
    ];
    if (!receiving) {
        rows.push(action('match', lt('auto.c764ec09d8', '手动匹配歌词'), 'search', () => setMatchOpen(true),
            lt('auto.8b49167beb', t('lite.menu.online')).replace(/\s*\u00b7\s*/g, ' / ')),
            action('auto', lt('auto.c28214a1b6', '恢复自动匹配'), 'reload', () => clearMatch()));
        if (openFiaEditor) {
            rows.push(action('edit', t('fia.title'), 'edit', () => {
                const { currentSong: song, lyrics: shown, activeLocalLyricsSource, lyricTimelineOffsetMs, transitionDisplay } = usePlaybackStore.getState();
                const raw = lyricsBeforeRules(untransformedLyrics(shown));
                const lyrics = applyLyricWordSegmentation(raw?.lines.length ? raw : shown, getLyricSegmentationRecord());
                if (!song || !lyrics?.lines.length || transitionDisplay) return;
                const songKey = getPlaybackSongKey(song);
                openFiaEditor({
                    entry: { songKey, lyrics, song: { ...songToExportMetadata(song), key: songKey },
                        source: isLocalPlaybackSong(song) ? activeLocalLyricsSource ?? 'local'
                            : isNavidromePlaybackSong(song) ? 'navidrome' : song.onlineLyricsState?.lyricsSource === 'imported' ? 'imported' : 'online',
                        offsetMs: lyricTimelineOffsetMs },
                    apply: async content => applyFiaLyric(model.state.track?.key ?? '', content),
                });
            }, undefined, !model.sourceLyrics?.lines.length && !model.lyrics?.lines.length));
            rows.push(action('file', t('fia.external'), 'folder', () => openFiaEditor('file')));
        }
    }
    const native = useNativeRows('lyrics', t('localMusic.lyrics'), rows);
    if (native) return matchOpen ? createPortal(
        <LiteLyricMatch model={model} onClose={() => setMatchOpen(false)} />, document.body,
    ) : null;
    return (
        <div className="lt-section lt-lyrics">
            <div className="lt-heading" role="group" aria-labelledby={heading}>
                <h2 id={heading}>{t('localMusic.lyrics')}</h2>
                {!receiving && (
                    <div className="lt-tools">
                        <EditLyricsButton apply={async content => applyFiaLyric(model.state.track?.key ?? '', content)} />
                        <PanelIconButton label={lt("auto.c28214a1b6", "恢复自动匹配")} onClick={() => clearMatch()}>
                            <RotateCcw size={17} />
                        </PanelIconButton>
                    </div>
                )}
            </div>
            <div className="lt-block lt-lyric-details">
                <div className="lt-source" role="status">
                    <div>
                        <strong>{matching ? waiting : sourceLabel}</strong>
                        {!matching && formats.length > 0 && (
                            <span className="lt-formats">
                                {formats.map(label => <span key={label}>{label}</span>)}
                            </span>
                        )}
                    </div>
                    {!receiving && <p>{lt("auto.68702daae7", "优先匹配逐字歌词，没有就用逐行")}</p>}
                </div>
                {receiving && <PanelRow label={t('lite.settings.lyricApiMode')}>{t(receiveModeLabel)}</PanelRow>}
                <div className="lt-lyric-offset">
                    <LyricTimelineOffsetControl
                        offsetMs={model.state.offset}
                        onOffsetChange={offsetMs => setPref('offset', offsetMs)}
                    />
                </div>
            </div>
            {!receiving && (
                <div className="lt-block lt-links lt-entry-list">
                    <button type="button" aria-haspopup="dialog" onClick={() => setMatchOpen(true)}>
                        <Search size={18} aria-hidden />
                        <span>
                            <strong>{lt("auto.c764ec09d8", "手动匹配歌词")}</strong>
                            <small>{lt('auto.8b49167beb', t('lite.menu.online')).replace(/\s*\u00b7\s*/g, ' / ')}</small>
                        </span>
                        <ChevronRight size={17} aria-hidden />
                    </button>
                    {openFiaEditor && (
                        <button type="button" onClick={() => openFiaEditor('file')}>
                            <FileText size={18} aria-hidden />
                            <strong>{t('fia.external')}</strong>
                            <ChevronRight size={17} aria-hidden />
                        </button>
                    )}
                </div>
            )}

            {/* 原版窗口是 fixed 的：面板的玻璃层带 transform/filter，会把它困在面板里，所以挂到 body。 */}
            {matchOpen && createPortal(
                <LiteLyricMatch model={model} onClose={() => setMatchOpen(false)} />,
                document.body,
            )}
        </div>
    );
}
