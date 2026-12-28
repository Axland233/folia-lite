import { useContext } from 'react';
import { useTranslation } from 'react-i18next';
import { PictureGrid } from '@/components/modal/settings/kit/PictureGrid';
import { VISUALIZER_REGISTRY, getVisualizerModeLabel } from '@/components/visualizer/registry';
import { useVisualizerSettingsStore } from '@/stores/useVisualizerSettingsStore';
import type { Theme, VisualizerMode } from '@/types';
import { useLiteModRegistrations } from '../app/LiteModHost';
import { lt } from '../i18n/liteT';
import LiteQuickSheet from './LiteQuickSheet';
import { InlineToolContext } from './liteToolState';
import { drawCachedChoice } from './useStyleImages';
import './webSettings.css';

export default function LiteVisualizerPicker({ theme, onClose }: { theme: Theme; onClose: () => void }) {
    const { t } = useTranslation();
    const inline = useContext(InlineToolContext);
    const mode = useVisualizerSettingsStore(state => state.visualizerMode);
    const setMode = useVisualizerSettingsStore(state => state.handleSetVisualizerMode);
    useLiteModRegistrations();
    const options = VISUALIZER_REGISTRY.map(entry => ({
        value: entry.mode, label: getVisualizerModeLabel(entry.mode, key => t(key)),
    }));
    const title = lt('auto.75528744f7', '歌词动画');
    return (
        <LiteQuickSheet id="lyric-style-panel" theme={theme} onClose={onClose} title={title}
            closeLabel={lt('auto.418b4e8cf8', '关掉歌词动画')}
            selection={options.find(option => option.value === mode)?.label}>
            <div className="lt-sheet-body lt-style-grid">
                <PictureGrid<VisualizerMode> value={mode} options={options} picture={drawCachedChoice}
                    columns={inline ? 2 : 3} onChange={next => setMode(next)} label={title} maxHeight={420} />
            </div>
        </LiteQuickSheet>
    );
}
