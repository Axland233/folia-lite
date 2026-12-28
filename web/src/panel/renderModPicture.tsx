import { createRoot } from 'react-dom/client';
import type { VisualizerMode } from '@/types';
import { ModStyleStage } from '../app/LiteModHost';
import type { LiteModRegistration } from '../app/liteMods';
import PreviewStage from './PreviewStage';

const width = 720;
const height = 450;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

// Capture in the animation frame, before a non-preserved WebGL buffer is
// discarded. Keep the styling of DOM/SVG visualizers, not just their canvases.
function snapshot(source: Element): Element {
    const copy = source instanceof HTMLCanvasElement || source instanceof HTMLVideoElement
        ? document.createElement('img') : source.cloneNode(false) as HTMLElement;
    if (copy instanceof HTMLImageElement) {
        if (source instanceof HTMLCanvasElement) copy.src = source.toDataURL();
        else if (source instanceof HTMLImageElement || source instanceof HTMLVideoElement) {
            const canvas = document.createElement('canvas');
            canvas.width = source.clientWidth || width;
            canvas.height = source.clientHeight || height;
            canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
            copy.src = canvas.toDataURL();
            copy.removeAttribute('srcset');
        }
    }
    const css = getComputedStyle(source);
    if (copy.style) {
        for (const property of Array.from(css)) {
            if (property.startsWith('--') || /^(animation|transition)/.test(property)) continue;
            const value = css.getPropertyValue(property);
            if (value && !/url\(["']?(https?:|blob:)/.test(value)) copy.style.setProperty(property, value);
        }
    }
    for (const child of Array.from(source.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) copy.append(child.cloneNode());
        else if (child instanceof Element && !child.matches('style,script,link,iframe,object,embed')) copy.append(snapshot(child));
    }
    return copy;
}

async function capture(root: HTMLElement): Promise<string | undefined> {
    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    const ctx = output.getContext('2d', { willReadFrequently: true })!;
    const canvases = root.querySelectorAll('canvas');
    const only = canvases[0];
    if (canvases.length === 1 && !root.textContent?.trim() && !root.querySelector('img,svg,video') &&
        only.clientWidth === width && only.clientHeight === height) {
        ctx.drawImage(only, 0, 0, width, height);
    } else {
        const clone = snapshot(root) as HTMLElement;
        Object.assign(clone.style, { position: 'relative', top: '0', left: '0', transform: 'none' });
        const body = new XMLSerializer().serializeToString(clone);
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="720" height="450">' +
            '<foreignObject width="100%" height="100%">' + body + '</foreignObject></svg>';
        const image = new Image();
        image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
        await image.decode();
        ctx.drawImage(image, 0, 0);
    }
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let visible = 0;
    let different = 0;
    for (let p = 0; p < pixels.length; p += 4) {
        if (pixels[p + 3] > 16) visible++;
        if (Math.abs(pixels[p] - pixels[0]) + Math.abs(pixels[p + 1] - pixels[1]) +
            Math.abs(pixels[p + 2] - pixels[2]) + Math.abs(pixels[p + 3] - pixels[3]) > 24) different++;
        if (visible > 100 && different > 100) return output.toDataURL('image/webp', .9);
    }
    return undefined;
}

export async function renderModPicture(item: LiteModRegistration, active: () => boolean) {
    const host = document.createElement('div');
    host.inert = true;
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:720px;height:450px;overflow:hidden;pointer-events:none;contain:strict';
    document.body.append(host);
    const root = createRoot(host);
    try {
        root.render(<PreviewStage mode={item.mode as VisualizerMode}
            renderMod={props => <ModStyleStage registration={item} props={props} />} />);
        await wait(1250);
        // One mount, including asynchronous module setup. A blank startup
        // frame may be sampled again without restarting the animation.
        for (let i = 0; i < 6 && active() && !document.hidden; i++) {
            const image = await new Promise<string | undefined>((resolve, reject) => {
                const frame = requestAnimationFrame(() => {
                    const stage = host.firstElementChild as HTMLElement | null;
                    if (!stage?.firstElementChild || !active()) {
                        clearTimeout(deadline);
                        return resolve(undefined);
                    }
                    capture(stage).then(resolve, reject).finally(() => clearTimeout(deadline));
                });
                const deadline = setTimeout(() => { cancelAnimationFrame(frame); resolve(undefined); }, 1200);
            });
            if (image) return image;
            await wait(420);
        }
        return undefined;
    } finally {
        root.unmount();
        host.remove();
    }
}
