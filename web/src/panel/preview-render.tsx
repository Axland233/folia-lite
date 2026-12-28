import { createRoot } from 'react-dom/client';
import { BUILTIN_VISUALIZER_MODES, BUILTIN_VISUALIZER_BACKGROUND_MODES } from '@/types/visualizerModes';
import PreviewStage from './PreviewStage';
import { StyleCover } from './StylePreview';
import '../tw.css';
import './webSettings.css';

const root = createRoot(document.getElementById('root')!);
Object.assign(window, {
    showCard: (mode: string, name: string, background: string) => {
        if (!document.querySelector('base')) {
            const base = document.createElement('base');
            base.href = '/';
            document.head.append(base);
        }
        root.render(<div className="ws-panel" style={{ width: 380, background: '#16171b', padding: '10px 5px' }}>
            <div className="ws-scroll" style={{ padding: '0 4px' }}>
                <StyleCover row={{ id: 'style', kind: 'hero', label: '歌词样式', value: name, previewMode: mode }}
                    background={{ mode: background }} act={() => {}} />
            </div>
        </div>);
    },
    previewModes: BUILTIN_VISUALIZER_MODES,
    previewBackgrounds: BUILTIN_VISUALIZER_BACKGROUND_MODES.filter(id => id !== 'url'),
    showPreview: (mode: typeof BUILTIN_VISUALIZER_MODES[number], backdrop?: typeof BUILTIN_VISUALIZER_BACKGROUND_MODES[number]) =>
        root.render(<PreviewStage key={backdrop ? 'bg-' + backdrop : mode} mode={mode} backdrop={backdrop} />),
});
