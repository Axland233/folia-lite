import { useMemo } from 'react';
import type { VisualizerMode, VisualizerBackgroundMode } from '@/types';
import type { VisualizerSharedProps } from '@/components/visualizer/definition';
import { DEFAULT_THEME } from '@/services/baseThemes';
import { getVisualizerRegistryEntry, getVisualizerScopedSeed } from '@/components/visualizer/registry';
import { DEFAULT_VISUALIZER_BACKGROUND_MODE, getVisualizerBackgroundRegistryEntry } from '@/components/visualizer/backgrounds/registry';
import { applyVisualizerTuning } from '@/components/visualizer/tuningRegistry';
import { usePreviewClock } from '@/components/visualizer/preview/usePreviewClock';

// This stage only runs in the asset generator or a newly enabled mod's cache
// job. The picker itself never mounts a visualizer or starts a preview clock.
export default function PreviewStage({ mode, backdrop, renderMod }: {
    mode: VisualizerMode;
    backdrop?: VisualizerBackgroundMode;
    renderMod?: (props: VisualizerSharedProps) => React.ReactNode;
}) {
    const clock = usePreviewClock({ mode, placeholderId: 'default' });
    const background = useMemo(() => ({ mode: DEFAULT_VISUALIZER_BACKGROUND_MODE, transparent: true }), []);
    if (backdrop) {
        const layer = getVisualizerBackgroundRegistryEntry(backdrop);
        return <div data-preview-engine={backdrop} data-line="0"
            style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: DEFAULT_THEME.backgroundColor }}>
            {layer.render({
                config: { mode: backdrop }, theme: DEFAULT_THEME, isDaylight: false,
                audioPower: clock.audioPower, audioBands: clock.audioBands, coverUrl: clock.placeholder.coverUrl,
                seed: 'style-picture', staticMode: false, paused: false,
            })}
        </div>;
    }
    const entry = getVisualizerRegistryEntry(mode);
    if (!renderMod && entry.mode !== mode) return null;
    const render = renderMod ?? entry.render;
    return (
        <div data-preview-engine={mode} data-line={clock.currentLineIndex}
            style={{ position: 'absolute', inset: 0, overflow: 'hidden', backgroundColor: 'transparent',
                color: DEFAULT_THEME.primaryColor }}>
            {render(applyVisualizerTuning(mode, {
                currentTime: clock.currentTime, currentLineIndex: clock.currentLineIndex,
                duration: clock.placeholder.loopDuration, lines: clock.placeholder.lines,
                songTitle: clock.placeholder.title, coverUrl: clock.placeholder.coverUrl,
                audioPower: clock.audioPower, audioPowerMax: 1, audioBands: clock.audioBands,
                theme: DEFAULT_THEME, isDaylight: false, showText: true, isPreviewMode: mode.startsWith('mod:'),
                lyricsFontScale: 1, background, subtitleContentMode: 'none', showSubtitleTranslation: false,
                showHarmonySubtitle: false, hideTranslationSubtitle: true, seed: getVisualizerScopedSeed(mode, 'style-picture'),
            }, undefined))}
        </div>
    );
}
