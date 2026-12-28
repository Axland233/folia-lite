import { useEffect, useState } from 'react';
import { resolveVisualizerBackgroundMode } from '@/stores/visualizerSettingsPersistence';
import { useVisualizerSettingsStore } from '@/stores/useVisualizerSettingsStore';
import { useVisualizerBackgroundConfig } from '@/components/visualizer/useVisualizerBackgroundConfig';
import { drawLyricStyleChoiceGlyph } from '@/components/visualizer/random/lyricStyleChoices';
import type { VisualizerMode } from '@/types';
import { StyleLayers, foreground, type Backdrop } from './StylePreview';
import { useModPictures } from './modPreviews';

// Uploaded artwork often lives in a blob: URL that only this WebView can read.
// Scale it once per source. Never send a webpage URL to the native image loader.
let upload: { url: string; picture: Promise<string | undefined> } | undefined;
function uploadedPicture(url: string) {
    if (upload?.url === url) return upload.picture;
    const picture = (async () => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = 720;
        canvas.height = 450;
        const scale = Math.max(720 / img.naturalWidth, 450 / img.naturalHeight);
        const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
        canvas.getContext('2d')!.drawImage(img, (720 - w) / 2, (450 - h) / 2, w, h);
        return canvas.toDataURL('image/webp', .9);
    })().catch(() => undefined);
    upload = { url, picture };
    return picture;
}

export function useStyleImages() {
    const active = useVisualizerSettingsStore(s => s.visualizerMode);
    const config = useVisualizerBackgroundConfig();
    const mode = resolveVisualizerBackgroundMode(config.mode, active);
    const modImage = useModPictures();
    const url = mode === 'monet' && config.monet?.tuning?.backgroundSource === 'uploaded-global'
        ? config.customImage?.url : undefined;
    const [custom, setCustom] = useState<{ url: string; image: string }>();
    useEffect(() => {
        if (!url) return;
        let live = true;
        void uploadedPicture(url).then(image => { if (live && image) setCustom({ url, image }); });
        return () => { live = false; };
    }, [url]);
    const backdrop: Backdrop = { mode, image: url && custom?.url === url ? custom.image : modImage(mode) };
    return { backdrop, modImage, active };
}

export function drawCachedChoice(mode: VisualizerMode) {
    return <CachedChoice mode={mode} />;
}
function CachedChoice({ mode }: { mode: VisualizerMode }) {
    const { backdrop, modImage } = useStyleImages();
    const src = foreground({ previewMode: mode, image: modImage(mode) });
    if (!src) return <span className="grid h-full w-full place-items-center">{drawLyricStyleChoiceGlyph(mode)}</span>;
    return <span className="ws-cached-choice"><StyleLayers src={src} background={backdrop} /></span>;
}
