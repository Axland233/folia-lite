import { useEffect, useRef } from 'react';
import {
    beginStatusLoading,
    completeStatusLoading,
    failStatusLoading,
    setStatusMessage,
    type StatusMessage,
} from '@/stores/useStatusMessageStore';
import { lt } from '../i18n/liteT';
import { bringToFront, resumeSystemPlayback } from '../bridge';

// src/app/useLiteNoTrackBanner.ts
// 没接上系统媒体会话时，用原版那张「当前不能播放」的提示卡：标题 + 倒计时 + 「取消」「唤起操作」
// 两颗按钮。倒计时交给 StatusToast 自己的按钮进度条（countdown.totalMs），卡片本身不重建，
// 副标题也不会一直变；10 秒到点自动唤起。
// 取消后重新发一张没有倒计时的卡：只剩「唤起操作」按钮，点了照样能唤起。
// 唤起中收成打勾并把界面拉回前台；若回前台时还是暂停，再尝试播放一次。等不到歌收成 X「请手动唤起」。

/** 多久没人管就自动唤起。 */
const AUTO_WAKE_MS = 10000;
/** 唤起后等这么久还没接到歌就算失败（原生会依次试几个音乐 App，留够时间）。 */
const WAKE_TIMEOUT_MS = 9000;
/** 回到前台后再补一次播放（状态还是暂停时）。 */
const REPLAY_AFTER_FOREGROUND_MS = 900;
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

export function useLiteNoTrackBanner(hasTrack: boolean, isPlaying: boolean, autoWakeOnStart = false): void {
    const autoTimerRef = useRef(0);
    const wakeTimerRef = useRef(0);
    const replayTimerRef = useRef(0);
    const loadingRef = useRef<StatusMessage | null>(null);
    const cardRef = useRef<StatusMessage | null>(null);
    const wakingRef = useRef(false);
    const wakeRef = useRef<() => void>(() => {});
    const playingRef = useRef(isPlaying);
    playingRef.current = isPlaying;

    const clearTimers = () => {
        window.clearTimeout(autoTimerRef.current);
        window.clearTimeout(wakeTimerRef.current);
        window.clearTimeout(replayTimerRef.current);
        autoTimerRef.current = 0;
        wakeTimerRef.current = 0;
        replayTimerRef.current = 0;
    };

    /** 画提示卡：倒计时（进度由按钮自己走）+ 取消 + 唤起操作；到点自动唤起。 */
    const showPrompt = () => {
        clearTimers();
        wakingRef.current = false;
        const card: StatusMessage = {
            type: 'info',
            text: TEXT.idle(),
            persistent: true,
            channel: CHANNEL,
            nonce: Date.now(),
            actionLabel: TEXT.wake(),
            cancelLabel: TEXT.cancel(),
            countdown: { text: TEXT.autoWake(), seconds: Math.round(AUTO_WAKE_MS / 1000), totalMs: AUTO_WAKE_MS },
            onAction: () => wakeRef.current(),
            onCancel: () => {
                // 取消：停掉自动唤起，换一张没有倒计时的卡（按钮还在，点了仍可唤起）。
                window.clearTimeout(autoTimerRef.current);
                autoTimerRef.current = 0;
                showCancelled();
            },
        };
        cardRef.current = card;
        setStatusMessage(card);
        autoTimerRef.current = window.setTimeout(() => {
            autoTimerRef.current = 0;
            wakeRef.current();
        }, AUTO_WAKE_MS);
    };

    /** 取消之后那张卡：没有倒计时/进度，能点「唤起操作」。 */
    const showCancelled = () => {
        const card: StatusMessage = {
            type: 'info',
            text: TEXT.idle(),
            persistent: true,
            channel: CHANNEL,
            nonce: Date.now(),
            actionLabel: TEXT.wake(),
            cancelLabel: TEXT.cancel(),
            onAction: () => wakeRef.current(),
            onCancel: () => {
                // 已经取消了：再点只是把这张卡收起来。
                dismissCard();
            },
        };
        cardRef.current = card;
        setStatusMessage(card);
    };

    const dismissCard = () => {
        const card = cardRef.current;
        cardRef.current = null;
        setStatusMessage(current => (current === card ? null : current));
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
                // 唤起成功：先把界面拉回前台，等它真回到前台再提示「已唤起播放」
                // （提前提示的话，用户看到的是前台另一张脸，提示早结束了）；回去之后还是暂停就再按一次播放。
                bringToFront();
                replayTimerRef.current = window.setTimeout(() => {
                    if (!playingRef.current) resumeSystemPlayback();
                }, REPLAY_AFTER_FOREGROUND_MS);
                const announce = () => {
                    completeStatusLoading(loading, TEXT.ready());
                    // 打勾卡默认只留 850ms，这里补一条久一点的，别一闪就没了。
                    window.setTimeout(() => {
                        if (document.visibilityState !== 'visible') return;
                        setStatusMessage({ type: 'success', text: TEXT.ready(), channel: CHANNEL, durationMs: 2200 });
                    }, 900);
                };
                if (document.visibilityState === 'visible') {
                    announce();
                } else {
                    const onVisible = () => {
                        if (document.visibilityState !== 'visible') return;
                        document.removeEventListener('visibilitychange', onVisible);
                        announce();
                    };
                    document.addEventListener('visibilitychange', onVisible);
                    // 有的设备切回来时 visibilitychange 不一定发，兜底轮询一下。
                    const poll = window.setInterval(() => {
                        if (document.visibilityState !== 'visible') return;
                        window.clearInterval(poll);
                        document.removeEventListener('visibilitychange', onVisible);
                        announce();
                    }, 300);
                    window.setTimeout(() => { window.clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); }, 4000);
                }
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

    // 「进入后自动拉起播放」：冷启动进来还没歌时自动按一次系统播放键（只试一次）。
    const autoWakeTriedRef = useRef(false);
    useEffect(() => {
        if (autoWakeTriedRef.current) return;
        if (hasTrack) { autoWakeTriedRef.current = true; return; }
        if (!autoWakeOnStart) return;
        autoWakeTriedRef.current = true;
        const timer = window.setTimeout(() => {
            if (!hasTrack) resumeSystemPlayback();
        }, 1200);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasTrack, autoWakeOnStart]);
}
