import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import { PlayerState } from '@/types';
import { useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import { VISUALIZER_REGISTRY, getVisualizerModeLabel } from '@/components/visualizer/registry';
import { useVisualizerSettingsStore } from '@/stores/useVisualizerSettingsStore';
import { selectSleepTimerSnapshot, useSleepTimerStore } from '@/stores/useSleepTimerStore';
import { useLiteModRegistrations } from '../app/LiteModHost';
import type { LiteModel } from '../app/useLiteModel';
import { control } from '../bridge';
import { lt } from '../i18n/liteT';
import { useSubtitleControls } from './useSubtitleControls';
import { useNativeSurface } from './nativePlayer';
import type { LiteToolState, PlayerTool } from './liteToolState';
import NativeFilter from './NativeFilter';
import { useStyleImages } from './useStyleImages';

type Props = {
    model: LiteModel;
    tools: LiteToolState;
    sleepLabel: string;
    offset: number;
    onHud: () => void;
};

const toolIds: PlayerTool[] = ['subtitles', 'lyric-style', 'sleep-timer', 'filter'];

export default function NativePlayerControls({ model, tools, sleepLabel, offset, onHud }: Props) {
    const { t } = useTranslation();
    const reduced = useKitReducedMotion();
    const playing = model.playerState === PlayerState.PLAYING;
    const key = String(model.state.track?.key ?? model.song?.id ?? '');
    useNativeSurface('player', key, {
        present: !!model.song, key, title: model.song?.name || t('ui.noTrack'), artist: model.artist,
        cover: model.coverUrl || '', playing, duration: model.duration, offset, reduced,
        swipe: model.state.gestureSwipeSwitch !== false, sleepLabel, view: tools.view || '',
        labels: {
            play: t('player.play'), pause: t('player.pause'), prev: t('ui.previousTrack'), next: t('ui.nextTrack'),
            rail: t('player.capsuleQuickActions'), subtitles: lt('auto.140a1e618f', '字幕设置'),
            'lyric-style': lt('auto.75528744f7', '歌词动画'), 'sleep-timer': t('commandPalette.sleepTimerTitle'),
            hud: t('lite.settings.hud'), filter: lt('settings.lyricFilter', '歌词过滤'),
            close: lt('auto.6c14bd7f6f', '关闭'),
        },
    }, (id, value) => {
        if (!model.song) return;
        if (id === 'prev' || id === 'next' || id === 'toggle') control(id);
        if (id === 'seek' && Number.isFinite(+value) && model.duration > 0) {
            control('seek', Math.round(Math.max(0, Math.min(+value, model.duration)) * 1000));
        }
        if (id === 'hud') onHud();
        if (id === 'collapse') tools.request(null);
        if (id === 'track' || id === 'rail') tools.request(id);
        const tool = toolIds.find(item => item === id);
        if (tool) tools.request(tool === tools.active ? 'rail' : tool);
    });
    if (tools.active === 'filter') return <NativeFilter model={model} tools={tools} />;
    if (tools.active === 'sleep-timer') return <TimerBody />;
    if (tools.active === 'lyric-style') return <StyleBody />;
    if (tools.active === 'subtitles') return <SubtitleBody />;
    return null;
}

function SubtitleBody() {
    const { rows, change } = useSubtitleControls(true);
    useNativeSurface('tool', 'subtitles', { id: 'subtitles', rows }, change);
    return null;
}

function StyleBody() {
    const { t } = useTranslation();
    const { backdrop, modImage } = useStyleImages();
    useLiteModRegistrations();
    const mode = useVisualizerSettingsStore(state => state.visualizerMode);
    const setMode = useVisualizerSettingsStore(state => state.handleSetVisualizerMode);
    const rows = VISUALIZER_REGISTRY.map(entry => ({
        id: entry.mode, kind: 'option', previewMode: entry.mode, image: modImage(entry.mode),
        value: String(entry.mode === mode), label: getVisualizerModeLabel(entry.mode, key => t(key)),
    }));
    useNativeSurface('tool', 'lyric-style', { id: 'lyric-style', rows, backdrop }, id => {
        const item = rows.find(row => row.id === id);
        if (item && item.id !== mode) setMode(item.id);
    });
    return null;
}

function TimerBody() {
    const { t } = useTranslation();
    const sleep = useSleepTimerStore(useShallow(selectSleepTimerSnapshot));
    useNativeSurface('tool', 'sleep-timer', {
        id: 'sleep-timer', hours: sleep.sleepTimerHours, minutes: sleep.sleepTimerMinutes, enabled: sleep.sleepTimerEnabled,
        hoursLabel: t('commandPalette.sleepTimerHoursLabel'), minutesLabel: t('commandPalette.sleepTimerMinutesLabel'),
    }, (id, value) => {
        if (id === 'enabled') sleep.handleToggleSleepTimer(value === 'true');
        if (!Number.isInteger(+value) || +value < 0) return;
        if (id === 'hours' && +value <= 999) sleep.handleSetSleepTimerHours(+value);
        if (id === 'minutes' && +value < 60) sleep.handleSetSleepTimerMinutes(+value);
    });
    return null;
}
