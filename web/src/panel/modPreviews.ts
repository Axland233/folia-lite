import { useEffect, useSyncExternalStore } from 'react';
import { getLiteModRegistrations, type LiteModRegistration } from '../app/liteMods';

const observers = new Set<() => void>();
const subscribe = (callback: () => void) => {
    observers.add(callback);
    return () => { observers.delete(callback); };
};
const identity = (item: LiteModRegistration) => JSON.stringify([item.kind, item.modId, item.id, item.version]);
let ready = new Map<string, string>();
let queue = Promise.resolve();
const pending = new Set<string>();

function openPictures() {
    return new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('folia-lite-preview', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('images');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
    });
}

async function stored(key: string, image?: string) {
    const db = await openPictures();
    try {
        return await new Promise<string | undefined>((resolve, reject) => {
            const tx = db.transaction('images', image ? 'readwrite' : 'readonly');
            const store = tx.objectStore('images');
            const request = image ? store.put(image, key) : store.get(key);
            tx.oncomplete = () => resolve(image ?? request.result);
            tx.onabort = () => reject(tx.error);
        });
    } finally { db.close(); }
}

const active = (key: string) => getLiteModRegistrations().find(item => identity(item) === key);
const idle = () => new Promise<void>(resolve => {
    if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 1600 });
    else window.setTimeout(resolve, 100);
});

async function prepare(key: string) {
    if (!active(key) || ready.has(key)) return;
    let image = await stored(key).catch(() => undefined);
    if (!image || !image.startsWith('data:image/')) {
        await idle();
        const item = active(key);
        if (!item || document.hidden) return;
        const { renderModPicture } = await import('./renderModPicture');
        image = await renderModPicture(item, () => !!active(key));
        if (!image) return; // An interrupted or empty frame must never poison the disk cache.
        await stored(key, image).catch(error => console.warn('[LiteMod] preview storage unavailable', error));
    }
    if (!active(key)) return;
    ready = new Map(ready).set(key, image);
    observers.forEach(update => update());
}

// Scheduling belongs to the player, not to a picker. The queue serializes GPU
// use, while Web Locks also coalesce concurrent requests from other windows.
export function useModPreviewJobs(mods: LiteModRegistration[], enabled: boolean) {
    useEffect(() => {
        if (!enabled) return;
        const enabledKeys = new Set(mods.map(identity));
        if (Array.from(ready.keys()).some(key => !enabledKeys.has(key))) {
            ready = new Map(Array.from(ready).filter(([key]) => enabledKeys.has(key)));
            observers.forEach(update => update());
        }
        const schedule = () => {
            if (document.hidden) return;
            for (const key of enabledKeys) {
                if (ready.has(key) || pending.has(key)) continue;
                pending.add(key);
                queue = queue.then(async () => {
                    if (navigator.locks) await navigator.locks.request('folia-style/' + key, () => prepare(key));
                    else await prepare(key);
                }).catch(error => console.warn('[LiteMod] preview failed', error))
                    .finally(() => { pending.delete(key); });
            }
        };
        schedule();
        document.addEventListener('visibilitychange', schedule);
        return () => document.removeEventListener('visibilitychange', schedule);
    }, [enabled, mods]);
}

export function useModPictures() {
    const cache = useSyncExternalStore(subscribe, () => ready);
    return (mode?: string) => {
        if (!mode?.startsWith('mod:')) return undefined;
        const item = getLiteModRegistrations().find(entry => entry.mode === mode);
        return item ? cache.get(identity(item)) : undefined;
    };
}
