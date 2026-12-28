import { ArrowUpRight } from 'lucide-react';
import { isBuiltinVisualizerMode, isBuiltinVisualizerBackgroundMode } from '@/types/visualizerModes';
import type { SettingRow } from './nativeSettings';

export type Backdrop = { mode: string; image?: string };

export function foreground(row: Pick<SettingRow, 'image' | 'previewMode'>) {
    if (row.previewMode && isBuiltinVisualizerMode(row.previewMode)) return './lyric-previews/' + row.previewMode + '.webp';
    return row.image || '';
}

export function previewBackground(background?: Backdrop) {
    if (!background) return '';
    if (background.image) return background.image;
    return isBuiltinVisualizerBackgroundMode(background.mode) && background.mode !== 'url'
        ? './lyric-previews/bg-' + background.mode + '.webp' : '';
}

export function StyleLayers({ src, background, onError }: { src: string; background?: Backdrop; onError?: () => void }) {
    const base = previewBackground(background);
    return <>
        {base && <img key={'b/' + base} src={base} alt="" draggable={false}
            onError={event => { event.currentTarget.hidden = true; }} />}
        {src && <img key={'f/' + src} className="ws-ink" src={src} alt="" draggable={false} onError={onError} />}
    </>;
}

export function StyleCover({ row, background, act }: {
    row: SettingRow; background?: Backdrop; act: (id: string, value: string) => void;
}) {
    const src = foreground(row);
    const parts = (row.value ?? '').split(/\s*\u00b7\s*/);
    const split = parts.length === 2 && parts[0].length <= 5 && parts[1].length <= 7;
    const title = split ? parts[0] : parts.join(' ');
    return (
        <button type="button" className="ws-cover" data-preview={!!(src || previewBackground(background)) || undefined}
            onClick={() => act(row.id, '')}>
            <StyleLayers src={src} background={background} />
            <span>{row.label}</span>
            <span className="ws-caption">
                <strong data-family={split || undefined} data-size={title.length > 16 ? 's' : title.length > 7 ? 'm' : undefined}>
                    {title}
                </strong>
                {split && <span>{parts[1]}</span>}
                <ArrowUpRight size={32} aria-hidden />
            </span>
        </button>
    );
}
