import { createContext, useLayoutEffect, useRef, useState } from 'react';
import { motion, useTransform, type MotionStyle } from 'framer-motion';
import { Filter } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { LyricData, Theme } from '@/types';
import { usePlayerBottomBarBottomPx } from '@/hooks/usePlayerBottomBarBottomPx';
import { COMPACT_CAPSULE_BASE_BOTTOM_PX } from '@/utils/playerBottomBarLayout';
import { usePlayerChromeSettingsStore } from '@/stores/usePlayerChromeSettingsStore';
import { resolvePlayerControlSlot, type PlayerControlSlotContext } from '@/components/floating-player/playerControlSlotActions';
import { useMeasuredSize } from '@/components/panelTab/shell/useMeasuredSize';
import { settingsTokens } from '@/components/modal/settings/kit/kitTheme';
import { kitMotionTokens, useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import { lt } from '../i18n/liteT';
import LiteSubtitleSettings from './LiteSubtitleSettings';
import LiteVisualizerPicker from './LiteVisualizerPicker';
import LiteSleepTimer from './LiteSleepTimer';
import { LiteLyricFilterEditor } from './LiteLyricFilterHost';
import { InlineToolContext, type LiteToolState, type PlayerTool } from './liteToolState';

export type PlayerBarHost = {
    tools: LiteToolState;
    theme: Theme;
    lyrics: LyricData | null;
    title: string | null;
    sleepLabel: string;
    allowFilter: boolean;
    allowTools: boolean;
    allowSwipe: boolean;
};

export const LitePlayerBarContext = createContext<PlayerBarHost | null>(null);

type Props = {
    host: PlayerBarHost;
    context: PlayerControlSlotContext;
    visible: boolean;
};

function ToolRail({ host, context, visible }: Props) {
    const { t } = useTranslation();
    const island = usePlayerChromeSettingsStore(state => state.playerCapsuleIsland);
    const { active, request } = host.tools;
    const filterLabel = lt('settings.lyricFilter', '歌词过滤');
    return (
        <div className="lt-shortcuts" inert={!visible} data-testid="capsule-quick-actions">
            <div className="lt-tool-rail" role="group" aria-label={t('player.capsuleQuickActions')}>
                {island.map(id => {
                    const action = resolvePlayerControlSlot(id, context);
                    if (action.disabled) return null;
                    const selected = id === active;
                    const label = t(action.labelKey);
                    const Icon = action.icon;
                    return (
                        <button key={id} type="button" title={label} aria-label={label}
                            data-capsule-action={id}
                            aria-expanded={id === 'add-to-playlist' ? undefined : selected}
                            onClick={() => selected ? request('rail') : action.onActivate()}>
                            <Icon size={20} />
                        </button>
                    );
                })}
                {host.allowFilter && (
                    <button type="button" title={filterLabel} aria-label={filterLabel}
                        data-capsule-action="filter" aria-expanded={active === 'filter'}
                        onClick={() => request(active === 'filter' ? 'rail' : 'filter')}>
                        <Filter size={19} />
                    </button>
                )}
            </div>
        </div>
    );
}

function ToolBody({ host, tool }: { host: PlayerBarHost; tool: PlayerTool }) {
    const { tools, theme, lyrics, title } = host;
    const close = () => tools.request('rail');
    switch (tool) {
        case 'subtitles': return <LiteSubtitleSettings theme={theme} onClose={close} />;
        case 'lyric-style': return <LiteVisualizerPicker theme={theme} onClose={close} />;
        case 'sleep-timer': return <LiteSleepTimer theme={theme} onClose={close} />;
        case 'filter': return <LiteLyricFilterEditor lyrics={lyrics} songTitle={title} onClose={tools.finishFilter} />;
    }
}

// Only the viewport changes height. Measure the sheet independently so changing
// tools or opening a group can retarget the current height without a layout loop.
function ToolViewport({ host }: { host: PlayerBarHost }) {
    const { active } = host.tools;
    const reduced = useKitReducedMotion();
    const [retained, setRetained] = useState<PlayerTool | null>(active);
    const tool = active ?? retained;
    const flow = useRef<HTMLDivElement>(null);
    const { height } = useMeasuredSize(flow, tool);
    const bottom = usePlayerBottomBarBottomPx(COMPACT_CAPSULE_BASE_BOTTOM_PX);
    const offset = useTransform(bottom, value => value + 'px');

    useLayoutEffect(() => {
        if (active || reduced) {
            setRetained(active);
            return;
        }
        if (!retained) return;
        // Fallback for WebViews that skip transitionend on a viewport resize.
        const timer = window.setTimeout(() => setRetained(null), 340);
        return () => window.clearTimeout(timer);
    }, [active, retained, reduced]);

    return (
        <motion.div
            className="lt-tool-viewport" inert={!active}
            data-reduced={reduced || undefined}
            style={{ height: active ? height : 0, '--lt-bottom': offset } as MotionStyle}
            onTransitionEnd={event => {
                if (!active && event.target === event.currentTarget && event.propertyName === 'height') setRetained(null);
            }}
        >
            <div className="lt-tool-flow" ref={flow}
                style={{ ...settingsTokens(false, host.theme), ...kitMotionTokens(reduced) }}>
                {tool && (
                    <InlineToolContext.Provider value={host.tools}>
                        <ToolBody key={tool} host={host} tool={tool} />
                    </InlineToolContext.Provider>
                )}
            </div>
        </motion.div>
    );
}

export default function LiteToolbox(props: Props) {
    return (
        <div className="lt-toolbox" data-gesture-ignore=""
            onPointerUp={event => event.stopPropagation()}
            onClick={event => event.stopPropagation()}>
            <ToolViewport host={props.host} />
            <ToolRail {...props} />
        </div>
    );
}
