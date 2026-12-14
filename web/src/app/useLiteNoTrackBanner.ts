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
import { bringToFront, resumeSystemPlayback } from '../bridge';

// src/app/useLiteNoTrackBanner.ts
// 没接上系统媒体会话时，用原版那张「当前不能播放」的提示卡：标题 + 一句说明 + 「取消」「唤起操作」
// 两颗按钮（按钮行由 StatusToast 自己画）。说明只写一句「10 秒后自动唤起」，不每秒重画卡片
// （重画会一直推新的卡）；到点没人管就自动替系统播放器按播放。
// 唤起中转圈，接上歌收成打勾并把自己拉回前台，等不到歌收成 X 并提示「请手动唤起」。

/** 多久没人管就自动唤起。 */
const AUTO_WAKE_MS = 10000;
/** 唤起后等这么久还没接到歌就算失败。 */
const WAKE_TIMEOUT_MS = 6000;
/** 共用浮层通道。 */
const CHANNEL = 'playback-load' as const;

const TEXT = {
    idle: () => lt('noTrack.idle', '请在后台播放音乐'),
    autoWake: () => lt('noTrack.autoWake', '10 秒后自动唤起'),
    wake: () => lt('noTrack.wake', '唤起操作'),
    cancel: () => lt('noTrack.cancel', '取消'),
    waking: () => lt('noTrack.waking', '正在唤起系统播放器…'),
    ready: () => lt('noTrack.ready', '已唤起播放'),
    manual: () => lt('noTrack.manual', '请手动唤起'),
};

export function useLiteNoTrackBanner(hasTrack: boolean): void {
    const autoTimerRef = useRef(0);
    const wakeTimerRef = useRef(0);
    const loadingRef = useRef<StatusMessage | null>(null);
    const cardRef = useRef<StatusMessage | null>(null);
    const wakingRef = useRef(false);
    const wakeRef = useRef<() => void>(() => {});

    const clearTimers = () => {
        window.clearTimeout(autoTimerRef.current);
        window.clearTimeout(wakeTimerRef.current);
        autoTimerRef.current = 0;
        wakeTimerRef.current = 0;
    };

    const dismissCard = () => {
        const card = cardRef.current;
        cardRef.current = null;
        updateStatusChannel(CHANNEL, current => (current === card ? null : current));
    };

    /** 画提示卡：一句说明 + 取消 + 唤起操作；到点自动唤起。 */
    const showPrompt = () => {
        clearTimers();
        wakingRef.current = false;
        const card: StatusMessage = {
            type: 'info',
            text: TEXT.idle(),
            note: TEXT.autoWake(),
            persistent: true,
            channel: CHANNEL,
            nonce: Date.now(),
            actionLabel: TEXT.wake(),
            cancelLabel: TEXT.cancel(),
            onAction: () => wakeRef.current(),
            onCancel: () => {
                // 取消只停掉自动唤起，卡片留着，想手动点还是能点。
                window.clearTimeout(autoTimerRef.current);
                autoTimerRef.current = 0;
            },
        };
        cardRef.current = card;
        setStatusMessage(card);
        autoTimerRef.current = window.setTimeout(() => {
            autoTimerRef.current = 0;
            wakeRef.current();
        }, AUTO_WAKE_MS);
    };

    const wake = () => {
        if (wakingRef.current) return;
        wakingRef.current = true;
        clearTimers();
        cardRef.current = null;
        const loading = beginStatusLoading(TEXT.waking(), { channel: CHANNEL });
        loadingRef.current = loading;
        resumeSystemPlayback();
        wakeTimerRef.current = window.setTimeout(() => {
            wakingRef.current = false;
            loadingRef.current = null;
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
                // 唤起成功：转圈收成打勾，并把界面自己拉回前台。
                completeStatusLoading(loading, TEXT.ready());
                bringToFront();
                return undefined;
            }
            if (loading) completeStatusLoading(loading, TEXT.ready());
            dismissCard();
            return undefined;
        }
        showPrompt();
        return () => { clearTimers(); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasTrack]);

    useEffect(() => () => { clearTimers(); }, []);
}
