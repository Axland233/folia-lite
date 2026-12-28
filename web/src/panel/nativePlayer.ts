import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { MotionValue } from 'framer-motion';

type Endpoint = 'player' | 'menu' | 'tab' | 'tool';
type Handler = (id: string, value: string) => void;
type Channel = {
    postMessage: (data: string) => void;
    onmessage: ((event: MessageEvent<string>) => void) | null;
};

function channel() {
    return (window as Window & { FoliaSettings?: Channel }).FoliaSettings;
}

// Keep the stores, localization and side effects in their original owners. Only
// the current, validated actions of each mounted screen can be invoked by UI.
function createBridge() {
    const entries = new Map<Endpoint, { token: string; json: string; act: Handler }>();
    const dirty = new Set<Endpoint>();
    let post: ((type: string, body: object) => void) | null = null;
    let scheduled = false;
    let generation = 0;
    const flush = () => {
        scheduled = false;
        if (!post || !dirty.size) return;
        const fields: Record<string, unknown> = {};
        for (const key of dirty) {
            const e = entries.get(key);
            fields[key] = e ? { ...JSON.parse(e.json), token: e.token } : null;
        }
        dirty.clear();
        post('render', { fields });
    };
    const changed = (key: Endpoint) => {
        dirty.add(key);
        if (!scheduled) {
            scheduled = true;
            queueMicrotask(flush);
        }
    };
    return {
        bind(key: Endpoint, route: string, act: Handler) {
            const token = (++generation) + '/' + route;
            entries.set(key, { token, json: '{}', act });
            changed(key);
            return () => {
                if (entries.get(key)?.token !== token) return;
                entries.delete(key);
                changed(key);
            };
        },
        update(key: Endpoint, json: string) {
            const entry = entries.get(key);
            if (!entry || entry.json === json) return;
            entry.json = json;
            changed(key);
        },
        dispatch(key: Endpoint, token: string, id: string, value: string) {
            const entry = entries.get(key);
            if (entry?.token === token && entry) entry.act(id, value);
        },
        connect(send: typeof post) {
            post = send;
            if (send) entries.forEach((_, key) => changed(key));
        },
    };
}

type NativePlayer = {
    bus: ReturnType<typeof createBridge>;
    webPanel: boolean;
    setWebPanel: (show: boolean) => void;
};
export const NativePlayerContext = createContext<NativePlayer | null>(null);

export function useNativeSurface(key: Endpoint, route: string, data: object, act: Handler) {
    const bus = useContext(NativePlayerContext)?.bus;
    const action = useRef(act);
    useLayoutEffect(() => { action.current = act; });
    useLayoutEffect(() => bus?.bind(key, route, (id, value) => action.current(id, value)), [bus, key, route]);
    useLayoutEffect(() => { if (bus) bus.update(key, JSON.stringify(data)); });
    return !!bus;
}

// One session for the lifetime of the player, not one per tab or viewport.
// Time samples travel separately from artwork and potentially large queue lists.
export function useNativePlayer(enabled: boolean, clock: MotionValue<number>, suspended: boolean) {
    const bus = useMemo(createBridge, []);
    const [ready, setReady] = useState(false);
    const [webPanel, setWebPanel] = useState(false);
    const send = useRef<(type: string, body: object) => void>(() => {});
    useLayoutEffect(() => {
        const port = enabled && channel();
        if (!port) return;
        const session = crypto.randomUUID?.() ?? String(performance.now());
        let live = true;
        const stop = () => {
            if (!live) return;
            live = false;
            bus.connect(null);
            setReady(false);
            try { port.postMessage(JSON.stringify({ session, type: 'detach' })); } catch { /* page unloaded */ }
        };
        const post = (type: string, body: object) => {
            if (!live) return;
            try {
                const raw = JSON.stringify({ session, type, ...body });
                if (raw.length > 8388608) return stop();
                port.postMessage(raw);
            } catch { stop(); }
        };
        send.current = post;
        const timeout = window.setTimeout(stop, 1600);
        const receive = (event: MessageEvent<string>) => {
            if (!live) return;
            const message = JSON.parse(event.data);
            if (message.session !== session) return;
            if (message.type === 'fallback') stop();
            if (message.type === 'ready' && message.protocol === 2) {
                clearTimeout(timeout);
                bus.connect(post);
                setReady(true);
            }
            if (message.type === 'action') bus.dispatch(message.surface, message.token, message.id, message.value);
        };
        port.onmessage = receive;
        post('attach', { protocol: 2 });
        return () => {
            clearTimeout(timeout);
            if (port.onmessage === receive) port.onmessage = null;
            stop();
        };
    }, [enabled, bus]);

    useLayoutEffect(() => {
        if (!ready) return;
        let last = -Infinity;
        let previous = -1;
        const tick = (time: number) => {
            if (!Number.isFinite(time)) return;
            const now = performance.now();
            if (now - last < 220 && Math.abs(time - previous) < .75) return;
            previous = time;
            last = now;
            send.current('clock', { time });
        };
        tick(clock.get());
        return clock.on('change', tick);
    }, [ready, clock]);

    useLayoutEffect(() => {
        if (!ready) return;
        let previous = '';
        const refresh = () => {
            const covered = suspended || webPanel || document.hidden || !!document.querySelector(
                '.lite-overlay, .lite-lyric-match, .lite-page, [aria-modal="true"], [role="dialog"]:not([hidden]), .lite-ui-scale-preview',
            );
            const scale = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--lite-ui-scale')) || 1;
            const state = JSON.stringify({ covered, scale, viewport: window.innerWidth });
            if (previous === state) return;
            previous = state;
            send.current('window', JSON.parse(state));
        };
        const observer = new MutationObserver(refresh);
        // Only window owners can cover the native layer. Geometry/keyboard
        // changes never count as dismissal, nor do animation frames on stage.
        for (const root of [document.body, ...document.querySelectorAll('.lite-app,.lite-player,#root')]) {
            observer.observe(root, { childList: true });
        }
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
        window.addEventListener('resize', refresh);
        document.addEventListener('visibilitychange', refresh);
        refresh();
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [ready, suspended, webPanel]);
    return useMemo(() => ready ? { bus, webPanel, setWebPanel } : null, [ready, bus, webPanel]);
}
