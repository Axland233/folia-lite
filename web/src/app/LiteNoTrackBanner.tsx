import { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { LoadingBars } from '@/components/shared/LoadingBars';
import { lt } from '../i18n/liteT';
import { resumeSystemPlayback } from '../bridge';

// src/app/LiteNoTrackBanner.tsx
// 没接上系统媒体会话时，顶部常驻一条提示，带一个「唤起操作」按钮。
//
// 不用原版的 StatusToast：它的标题和按钮分两行摆，长文案会把卡片撑高、按钮掉到下一行。
// 这里自己画一条单行的：图标 + 文案 + 按钮同一行，宁可卡片变宽也不换行。
//
// 动画用原版那颗 LoadingBars（和「正在匹配歌词」同一个）：唤起中转圈，接上歌收成打勾，
// 等不到歌收成 X 并提示「请手动唤起」。

/** 唤起后最多等这么久还没接到歌，就判定失败。 */
const WAKE_TIMEOUT_MS = 6000;
/** 打勾留在屏幕上的时间，和歌词匹配成功那一档一致。 */
const DONE_MS = 900;
/** X 之后留一会儿再换成「重新唤起」。 */
const FAIL_SETTLE_MS = 1200;

type Phase = 'idle' | 'waking' | 'failed' | 'done';

export default function LiteNoTrackBanner({ hasTrack }: { hasTrack: boolean }) {
    const [phase, setPhase] = useState<Phase>('idle');
    const [visible, setVisible] = useState(!hasTrack);
    const wakeTimerRef = useRef(0);
    const settleTimerRef = useRef(0);
    const wakingRef = useRef(false);
    const doneTimerRef = useRef(0);

    const clearTimers = () => {
        window.clearTimeout(wakeTimerRef.current);
        window.clearTimeout(settleTimerRef.current);
        window.clearTimeout(doneTimerRef.current);
        wakeTimerRef.current = 0;
        settleTimerRef.current = 0;
        doneTimerRef.current = 0;
    };

    const wake = () => {
        if (wakingRef.current) return;
        wakingRef.current = true;
        clearTimers();
        setPhase('waking');
        setVisible(true);
        // 原生那边等于替系统播放器按了播放键；接上歌后 hasTrack 变 true，这里收成打勾。
        resumeSystemPlayback();
        wakeTimerRef.current = window.setTimeout(() => {
            wakingRef.current = false;
            setPhase('failed');
            settleTimerRef.current = window.setTimeout(() => {
                setPhase(current => (current === 'failed' ? 'failed' : 'idle'));
            }, FAIL_SETTLE_MS);
        }, WAKE_TIMEOUT_MS);
    };

    useEffect(() => {
        if (hasTrack) {
            clearTimers();
            if (wakingRef.current) {
                // 唤起成功：加载动画在自己身上收成打勾，停一下再撤掉整条。
                wakingRef.current = false;
                setPhase('done');
                setVisible(true);
                doneTimerRef.current = window.setTimeout(() => {
                    setVisible(false);
                    setPhase('idle');
                }, DONE_MS);
                return undefined;
            }
            setVisible(false);
            setPhase('idle');
            return undefined;
        }
        wakingRef.current = false;
        setPhase('idle');
        setVisible(true);
        return () => { clearTimers(); };
    }, [hasTrack]);

    useEffect(() => () => { clearTimers(); }, []);

    if (!visible) return null;

    const waking = phase === 'waking';
    const failed = phase === 'failed';
    const done = phase === 'done';
    const text = done
        ? lt('noTrack.ready', '已唤起播放')
        : failed
            ? lt('noTrack.manual', '请手动唤起')
            : waking
                ? lt('noTrack.waking', '正在唤起系统播放器…')
                : lt('noTrack.idle', '请使用任意音乐播放器播放音乐');

    return (
        <div className="pointer-events-none fixed inset-x-0 top-[30px] z-[210] flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-[calc(100vw-24px)] items-center gap-2.5 rounded-2xl border border-white/10 bg-black/80 py-2 pl-2.5 pr-2 text-[12px] text-white shadow-2xl backdrop-blur-md">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10">
                    {waking || failed || done
                        ? <LoadingBars size={18} status={done ? 'success' : failed ? 'error' : 'loading'} />
                        : <Sparkles size={16} className="text-amber-300" />}
                </span>
                <span className="whitespace-nowrap font-medium" style={{ color: 'rgba(255,255,255,0.92)' }}>{text}</span>
                {!waking && !done && (
                    <button
                        type="button"
                        onClick={wake}
                        className="shrink-0 whitespace-nowrap rounded-full bg-[var(--st-accent)] px-2.5 py-1 text-[11px] font-semibold text-[color:var(--st-on-accent)]"
                    >
                        {failed ? lt('noTrack.retry', '重新唤起') : lt('noTrack.wake', '唤起操作')}
                    </button>
                )}
            </div>
        </div>
    );
}
