import { useEffect, useRef } from 'react';
import {
    beginStatusLoading,
    completeStatusLoading,
    failStatusLoading,
    setStatusMessage,
    updateStatusChannel,
    type StatusMessage,
} from '@/stores/useStatusMessageStore';
import { lt } from '../i18n/liteT';
import { resumeSystemPlayback } from '../bridge';

// src/app/useLiteNoTrackBanner.ts
// 没接上系统媒体会话时，用原版那张「当前不能播放」的倒计时卡：文案 + 倒计时 + 「唤起操作」和
// 「取消」两颗按钮（按钮行由 StatusToast 自己画）。10 秒不取消就自动替系统播放器按播放；
// 唤起中转圈，接上歌收成打勾，等不到歌收成 X 并提示「请手动唤起」。

/** 多久没人动就自动唤起。 */
const AUTO_WAKE_MS = 10000;
/** 唤起后等这么久还没接到歌就算失败。 */
const WAKE_TIMEOUT_MS = 6000;
/** 共用的浮层通道。 */
const CHANNEL = 'playback-load' as const;
const COUNTDOWN_STEP_MS = 1000;

const TEXT = {
    idle: () => lt('noTrack.idle', '请在后台播放音乐'),
    countdown: (seconds: number) => lt('noTrack.countdown', '{{seconds}} 秒后自动唤起').replace('{{seconds}}', String(seconds)),
    wake: () => lt('noTrack.wake', '唤起操作'),
    cancel: () => lt('noTrack.cancel', '取消'),
    waking: () => lt('noTrack.waking', '正在唤起系统播放器…'),
    ready: () => lt('noTrack.ready', '已唤起播放'),
    manual: () => lt('noTrack.manual', '请手动唤起'),
};

export function useLiteNoTrackBanner(hasTrack: boolean): void {
    const autoTimerRef = useRef(0);
    const tickTimerRef = useRef(0);
    const wakeTimerRef = useRef(0);
    const loadingRef = useRef<StatusMessage | null>(null);
    const cardRef = useRef<StatusMessage | null>(null);
    const wakingRef = useRef(false);
    const cancelledRef = useRef(false);

    const clearTimers = () => {
        window.clearTimeout(autoTimerRef.current);
        window.clearInterval(tickTimerRef.current);
        window.clearTimeout(wakeTimerRef.current);
        autoTimerRef.current = 0;
        tickTimerRef.current = 0;
        wakeTimerRef.current = 0;
    };

    const wakeRef = useRef<() => void>(() => {});

    /** 画「当前不能播放」那张卡：倒计时 + 唤起 + 取消。cancelled=true 时不倒计时（手动取消过）。 */
    const showPrompt = (countdown: boolean) => {
        clearTimers();
        wakingRef.current = false;
        let remaining = Math.round(AUTO_WAKE_MS / 1000);
        let last: StatusMessage | null = null;

        const build = (seconds: number): StatusMessage => ({
            type: 'info',
            text: TEXT.idle(),
            persistent: true,
            channel: CHANNEL,
            nonce: Date.now(),
            actionLabel: TEXT.wake(),
            cancelLabel: TEXT.cancel(),
            onAction: () => wakeRef.current(),
            onCancel: () => {
                cancelledRef.current = true;
                showPrompt(false);
            },
            ...(countdown ? { countdown: { text: TEXT.countdown(seconds), seconds, totalMs: AUTO_WAKE_MS } } : {}),
        });

        last = build(remaining);
        cardRef.current = last;
        setStatusMessage(last);
        if (!countdown) return;

        autoTimerRef.current = window.setTimeout(() => { wakeRef.current(); }, AUTO_WAKE_MS);
        tickTimerRef.current = window.setInterval(() => {
            remaining -= 1;
            if (remaining <= 0) {
                window.clearInterval(tickTimerRef.current);
                tickTimerRef.current = 0;
                return;
            }
            updateStatusChannel(CHANNEL, current => {
                if (current !== last) return current;
                last = build(remaining);
                cardRef.current = last;
                return last;
            });
        }, COUNTDOWN_STEP_MS);
    };

    const wake = () => {
        if (wakingRef.current) return;
        wakingRef.current = true;
        clearTimers();
        const loading = beginStatusLoading(TEXT.waking(), { channel: CHANNEL });
        loadingRef.current = loading;
        resumeSystemPlayback();
        wakeTimerRef.current = window.setTimeout(() => {
            wakingRef.current = false;
            loadingRef.current = null;
            // 失败：同一张卡收成 X。
            failStatusLoading(loading, TEXT.manual());
        }, WAKE_TIMEOUT_MS);
    };

    wakeRef.current = wake;

    useEffect(() => {
        if (hasTrack) {
            clearTimers();
            const loading = loadingRef.current;
            loadingRef.current = null;
            if (wakingRef.current) {
                wakingRef.current = false;
                // 成功：转圈收成打勾，卡片自己走。
                completeStatusLoading(loading, TEXT.ready());
                return undefined;
            }
            if (loading) completeStatusLoading(loading, TEXT.ready());
            updateStatusChannel(CHANNEL, current => (current === cardRef.current ? null : current));
            cardRef.current = null;
            return undefined;
        }
        cancelledRef.current = false;
        showPrompt(true);
        return () => { clearTimers(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasTrack]);

    useEffect(() => () => { clearTimers(); }, []);
}
