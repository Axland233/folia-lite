// Run with Node from web/. Uses the same Vite aliases and demo as the app.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const web = fileURLToPath(new URL('..', import.meta.url));
const folder = path.join(web, 'src/public/lyric-previews');
const server = await createServer({
    configFile: path.join(web, 'vite.config.ts'),
    server: { host: '127.0.0.1', port: 0, open: false, hmr: false, fs: { allow: [path.resolve(web, '../..')] } },
    optimizeDeps: { entries: ['panel/preview-render.tsx'] },
    logLevel: 'error',
});
let browser;
try {
    await server.listen();
    const base = server.resolvedUrls.local[0];
    browser = await chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'] });
    const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: .75 });
    await page.route('**/*', route => route.request().url().startsWith(base) ? route.continue() : route.abort());
    page.on('pageerror', err => console.error(err.message.slice(0, 240)));
    page.on('response', r => { if (r.status() >= 400) console.error(r.status(), r.url().slice(0, 135)); });
    await page.goto(base + 'panel/preview-render.html');
    await page.waitForFunction(() => !!window.previewModes, undefined, { timeout: 90000 });
    await mkdir(folder, { recursive: true });
    const modes = await page.evaluate(() => [
        ...window.previewBackgrounds.map(mode => 'bg-' + mode), ...window.previewModes,
    ]);
    const wanted = process.argv.slice(2);
    for (const name of modes) {
        const background = name.startsWith('bg-');
        if (wanted.length && !wanted.includes(name) && (background || !wanted.includes('--styles'))) continue;
        const mode = background ? name.slice(3) : name;
        await page.evaluate(({ mode, background }) => background
            ? window.showPreview('classic', mode) : window.showPreview(mode), { mode, background });
        const stage = page.locator('[data-preview-engine="' + mode + '"]');
        await stage.waitFor({ state: 'visible', timeout: 20000 });
        await page.evaluate(() => document.fonts.ready.then(() => true));
        await page.waitForFunction(() => +document.querySelector('[data-preview-engine]').dataset.line >= 0, undefined, { timeout: 12000 });
        const delay = { diorama: 2600, machi: 2100, hanabi: 2200, cappella: 2100, miro: 1800 };
        await page.waitForTimeout(delay[mode] ?? 1450);
        const png = await page.screenshot({ type: 'png', omitBackground: !background, scale: 'device' });
        const { image, clear, visible } = await page.evaluate(async src => {
            const picture = new Image();
            picture.src = 'data:image/png;base64,' + src;
            await picture.decode();
            const canvas = document.createElement('canvas');
            canvas.width = picture.width;
            canvas.height = picture.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(picture, 0, 0);
            const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            let clear = 0, visible = 0;
            for (let i = 3; i < pixels.length; i += 4) {
                if (pixels[i] < 250) clear++;
                if (pixels[i] > 24) visible++;
            }
            return { image: canvas.toDataURL('image/webp', .92).split(',')[1], clear, visible };
        }, png.toString('base64'));
        if (visible < 40) throw new Error('Empty stage: ' + name);
        await writeFile(path.join(folder, name + '.webp'), Buffer.from(image, 'base64'));
        console.log(name, { clear, visible });
    }
} finally {
    await browser?.close();
    await server.close();
}
