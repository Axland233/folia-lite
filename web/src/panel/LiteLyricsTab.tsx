import { useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LyricTimelineOffsetControl from '@/components/panelTab/LyricTimelineOffsetControl';
import { GroupLine } from '@/components/panelTab/shell/GroupLine';
import { PanelButton } from '@/components/panelTab/shell/PanelButton';
import { PanelIconButton } from '@/components/panelTab/shell/PanelIconButton';
import { PanelRow } from '@/components/panelTab/shell/PanelRow';
import { clearMatch, setPref } from '../bridge';
import type { LiteModel } from '../app/useLiteModel';
import LiteLyricMatch from './LiteLyricMatch';

import { lt } from '../i18n/liteT';
// src/panel/LiteLyricsTab.tsx
// 面板的「歌词」页：现在用的是哪份歌词、时间轴偏移、手动匹配。手动匹配打开原版歌词匹配窗口
// （LiteLyricMatch），不再自己画一套搜索列表。

type Props = {
    model: LiteModel;
};

export default function LiteLyricsTab({ model }: Props) {
    const { t } = useTranslation();
    const [matchOpen, setMatchOpen] = useState(false);

    const rawSource = model.nativeLyric.source;
    const sourceKey = rawSource.includes('汽水')
        ? 'qishui'
        : rawSource.includes('网易')
            ? 'netease'
            : /QQ/i.test(rawSource)
                ? 'qq'
                : rawSource.includes('酷狗')
                    ? 'kugou'
                    : /LRCLIB/i.test(rawSource)
                        ? 'lrclib'
                        : null;
    const sourceLabel = rawSource === '电脑'
        ? t('lite.link.lan')
        : rawSource === '未找到歌词'
            ? lt('toast.noLyrics', '未找到歌词')
            : sourceKey
                ? t(`liteLyrics.${sourceKey}`)
                : (rawSource || t('localMusic.statusNone'));
    const manual = model.nativeLyric.manual;
    const matching = model.nativeLyric.matching;

    return (
        <div>
            <PanelRow
                label={t('localMusic.lyrics')}
                hint={matching ? t('localMusic.matching') : `${sourceLabel}${manual ? lt("auto.7733eb541b", "· 手动") : ''}`}
            >
                <PanelIconButton
                    size="s"
                    label={lt("auto.c28214a1b6", "恢复自动匹配")}
                    onClick={() => clearMatch()}
                >
                    <RotateCcw size={15} />
                </PanelIconButton>
            </PanelRow>

            <LyricTimelineOffsetControl
                offsetMs={model.state.offset}
                onOffsetChange={offsetMs => setPref('offset', offsetMs)}
            />

            <div className="flex flex-wrap gap-2 px-1 py-2">
                <PanelButton grow icon={Search} onClick={() => setMatchOpen(true)}>{lt("auto.c764ec09d8", "手动匹配歌词")}</PanelButton>
            </div>

            <GroupLine />

            <div className="px-1 py-2 text-[11px] leading-5 text-[color:var(--st-t3)]">{lt("auto.8b49167beb", "在线搜索：网易云音乐 · QQ 音乐 · 酷狗音乐")}<br />{lt("auto.68702daae7", "自动匹配优先逐字歌词，没有逐字时用逐行")}</div>

            {/* 原版窗口是 fixed 的：面板的玻璃层带 transform/filter，会把它困在面板里，所以挂到 body。 */}
            {matchOpen && createPortal(
                <LiteLyricMatch model={model} onClose={() => setMatchOpen(false)} />,
                document.body,
            )}
        </div>
    );
}
