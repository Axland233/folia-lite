// 没有音乐在播时的常驻提示：带「唤起操作」按钮；唤起失败时走和「正在匹配歌词」同一套
// 加载动画，最后变成 X 并提示「请手动唤起」。
import { useEffect, useRef } from 'react';
import {
    beginStatusLoading,
    cancelStatusLoading,
    failStatusLoading,
    setStatusMessage,
    type StatusMessage,
} from '@/stores/useStatusMessageStore';
import { lt } from '../i18n/liteT';
import { resumeSystemPlayback } from '../bridge';

// src/app/useLiteNoTrackBanner.ts
// 精简版没有自己的播放器：没接上系统媒体会话时，顶部给一条常驻提示和一个「唤起操作」按钮。
// 点了就调原生的 resumeSystemPlayback（等于系统播放器的播放键）：接上歌提示自己撤；等不到歌
// 就把加载动画收敛成 X，文案改成「请手动唤起」，并留一个重试按钮。

/** 唤起后最多等这么久还没接到歌，就判定失败。 */
const WAKE_TIMEOUT_MS = 6000;
/** 失败卡片（X）留一会儿再换回常驻提示，让动画走完。 */
const FAIL_SETTLE_MS = 1400;
/** 和播放相关提示共用一格浮层。 */
const CHANNEL = 'playback-load' as const;

const TEXT = {
    idle: () => lt('noTrack.idle', '请使用任意音乐播放器播放音乐'),
    wake: () => lt('noTrack.wake', '唤起操作'),
    waking: () => lt('noTrack.waking', '正在唤起系统播放器…'),
    manual: () => lt('noTrack.manual', '请手动唤起'),
    retry: () => lt('noTrack.retry', '重新唤起'),
};

/** 这条提示是不是我们画的（避免把别的提示一起清掉）。 */
const isOurs = (message: StatusMessage | null, texts: string[]): boolean => Boolean(message && texts.includes(message.text));

export function useLiteNoTrackBanner(hasTrack: boolean, onWake?: () => void): void {
    const wakingRef = useRef(false);
    const loadingRef = useRef<StatusMessage | null>(null);
    const wakeTimerRef = useRef(0);
    const settleTimerRef = useRef(0);
    const wakeRef = useRef<() => void>(() => {});

    const clearTimers = () => {
        window.clearTimeout(wakeTimerRef.current);
        window.clearTimeout(settleTimerRef.current);
        wakeTimerRef.current = 0;
        settleTimerRef.current = 0;
    };

    /** 撤掉自己那条提示（加载中的那条连同它的 loader 一起）。 */
    const clearBanner = () => {
        clearTimers();
        const loading = loadingRef.current;
        loadingRef.current = null;
        wakingRef.current = false;
        if (loading) cancelStatusLoading(loading);
        const mine = [TEXT.idle(), TEXT.waking(), TEXT.manual()];
        setStatusMessage(previous => (isOurs(previous, mine) ? null : previous));
    };

    const showIdle = () => {
        wakingRef.current = false;
        loadingRef.current = null;
        const idleText = TEXT.idle();
        setStatusMessage(previous => (
            isOurs(previous, [idleText])
                ? previous
                : {
                    type: 'info',
                    text: idleText,
                    persistent: true,
                    channel: CHANNEL,
                    actionLabel: TEXT.wake(),
                    onAction: () => wakeRef.current(),
                } satisfies StatusMessage
        ));
    };

    const showFailed = () => {
        wakingRef.current = false;
        loadingRef.current = null;
        setStatusMessage({
            type: 'error',
            activity: 'error',
            text: TEXT.manual(),
            persistent: true,
            channel: CHANNEL,
            actionLabel: TEXT.retry(),
            onAction: () => wakeRef.current(),
        } satisfies StatusMessage);
    };

    const wake = () => {
        if (wakingRef.current) return;
        wakingRef.current = true;
        clearTimers();
        const loading = beginStatusLoading(TEXT.waking(), { channel: CHANNEL });
        loadingRef.current = loading;
        onWake?.();
        resumeSystemPlayback();
        wakeTimerRef.current = window.setTimeout(() => {
            const current = loadingRef.current;
            if (!current) return;
            loadingRef.current = null;
            // 失败：同一个活动号收敛成 X，文案换成「请手动唤起」。
            failStatusLoading(current, TEXT.manual());
            settleTimerRef.current = window.setTimeout(() => {
                if (wakingRef.current) showFailed();
            }, FAIL_SETTLE_MS);
        }, WAKE_TIMEOUT_MS);
    };

    wakeRef.current = wake;

    // 接上歌就撤掉提示；没歌就一直挂着，歌没了再重新出现。
    useEffect(() => {
        if (hasTrack) {
            clearBanner();
            return undefined;
        }
        showIdle();
        return () => { clearTimers(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasTrack]);
}
