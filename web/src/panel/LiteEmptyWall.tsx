import { useEffect, useState } from 'react';
import { Loader2, Play, QrCode, Radio, Wifi, WifiOff, X } from 'lucide-react';
import type { Theme } from '@/types';

import { lt } from '../i18n/liteT';
// src/panel/LiteEmptyWall.tsx
// 没有歌曲时电台墙上的唯一一张卡。
//
// 两种数据来源写法不同：
//   · KT 版（本机 Folia / 系统媒体）：点卡片恢复系统上一次的播放；
//   · 电脑版（局域网）：点卡片重新扫一次/拉一次状态，下面另有「扫码配对」「关闭联动」。
//
// 注意：卡片本身**不能**是 <button>——里面有 input 和别的按钮，嵌套交互元素会让点击
// 全被外层吞掉（表现就是「点了没一点反应」）。卡片用 div，可点区域单独一个 button。

type Props = {
    theme: Theme;
    resuming: boolean;
    noTarget: boolean;
    onResume: () => void;
    /** 电脑版：相册扫码（等价于扫电脑上的二维码）。 */
    onScanQr?: () => void;
    /** 电脑版：关掉联动总开关。 */
    onDisableLink?: () => void;
    /** 扫描到的电脑数量；>0 且没连上时给配对码输入。 */
    peers?: number;
    onConnectCode?: (code: string) => void;
    /** 是否已经连上（连上后隐藏配对码输入）。 */
    lanConnected?: boolean;
    /** 连接失败的原因，显示在按钮下面。 */
    lanError?: string;
};

export default function LiteEmptyWall({
    theme,
    resuming,
    noTarget,
    onResume,
    lanMode = false,
    lanConnected = false,
    lanScanning = false,
    lanError = '',
    onScanQr,
    onDisableLink,
    peers = 0,
    onConnectCode,
}: Props & { lanMode?: boolean; lanScanning?: boolean }) {
    const [code, setCode] = useState('');
    const [connecting, setConnecting] = useState(false);

    // 连上或报错就把「连接中」收掉，避免按钮一直转。
    useEffect(() => {
        if (lanConnected) setConnecting(false);
    }, [lanConnected]);
    useEffect(() => {
        if (!connecting) return undefined;
        const timer = window.setTimeout(() => setConnecting(false), 8000);
        return () => window.clearTimeout(timer);
    }, [connecting]);

    const lanStatus = (() => {
        if (lanScanning) return lt('settings.empty.scanning', '正在扫描同一 Wi-Fi 上的电脑…');
        if (connecting || resuming) return lt('settings.empty.connecting', '正在连接电脑…');
        if (lanError) return lanError;
        if (lanConnected) return lt('settings.empty.connectedIdle', '电脑连上了，但它那边没有在播放');
        if (peers > 0) return lt('settings.empty.peersFound', '找到了电脑，输入它上面显示的 6 位配对码');
        return lt('settings.empty.rescan', '点上面重新扫描电脑');
    })();
    const status = lanMode
        ? lanStatus
        : resuming
            ? lt("auto.0a346b0de3", "正在唤起上次的音乐 App…")
            : noTarget
                ? lt("auto.a1cb55f31e", "没有找到可恢复的播放")
                : lt("auto.14dfee3965", "由系统选择上次播放的应用");
    const title = lanMode
        ? (lanConnected ? lt("auto.86e019c776", "电脑那边没有在播放") : lt("auto.898246bf72", "还没有连上电脑"))
        : lt("auto.3b18cdfbc4", "没有正在播放的音乐");
    const action = lanMode
        ? (lanConnected ? lt("auto.9336a51f46", "点一下重新拉取电脑的播放") : lt("auto.748f4c9c5c", "点一下扫描电脑"))
        : lt("auto.caa88187d3", "点一下恢复系统播放");

    return (
        <div
            className="absolute left-1/2 top-1/2 z-20 w-[min(84vw,330px)] -translate-x-1/2 -translate-y-1/2 rounded-[28px] border border-white/10 p-5 text-left shadow-2xl backdrop-blur-xl"
            style={{
                background: `linear-gradient(160deg, ${theme.accentColor}26 0%, rgba(255,255,255,0.045) 46%, rgba(255,255,255,0.02) 100%)`,
            }}
        >
            <span aria-hidden="true" className="pointer-events-none absolute -inset-7 -z-10 rounded-full border border-dashed border-white/10" />
            <span aria-hidden="true" className="pointer-events-none absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center rounded-full border border-white/10 bg-white/[0.04] text-white/40">
                {lanMode ? (lanConnected ? <Wifi size={18} /> : <WifiOff size={18} />) : <Radio size={18} />}
            </span>

            <div className="flex flex-col">
                <div className="text-[10px] font-semibold tracking-[0.28em] text-white/35">
                    {lanMode ? lt("auto.efee71ccda", "FOLIA · 局域网") : 'FOLIA · RADIO'}
                </div>

                <button
                    type="button"
                    onClick={onResume}
                    disabled={resuming || lanScanning}
                    className="flex flex-col items-center justify-center py-6 text-center disabled:opacity-70"
                >
                    <span
                        className="flex h-16 w-16 items-center justify-center rounded-full shadow-lg"
                        style={{ background: 'var(--text-accent)', color: 'var(--text-on-accent)' }}
                    >
                        {resuming || lanScanning
                            ? <Loader2 size={28} className="animate-spin" />
                            : <Play size={28} fill="currentColor" />}
                    </span>
                    <span className="mt-4 text-lg font-bold leading-6 text-white">{title}</span>
                    <span className="mt-1.5 text-sm text-white/65">{action}</span>
                    <span className={`mt-2 text-[11px] ${noTarget || lanError ? 'text-amber-300/90' : 'text-white/40'}`}>{status}</span>
                </button>

                {lanMode && (
                    <div className="mb-3 flex flex-col gap-2">
                        {peers > 0 && !lanConnected && (
                            <div className="flex items-center gap-2">
                                <input
                                    value={code}
                                    onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                                    inputMode="numeric"
                                    placeholder={lt("auto.8cadbd369a", "6 位配对码")}
                                    className="h-10 min-w-0 flex-1 rounded-xl border border-white/25 bg-black/45 px-3 text-center text-[15px] tracking-[0.2em] text-white outline-none placeholder:text-white/40 focus:border-white/50"
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        setConnecting(true);
                                        onConnectCode?.(code);
                                    }}
                                    className="h-10 shrink-0 rounded-xl px-4 text-[13px] font-semibold shadow-lg"
                                    style={{ background: 'var(--text-accent)', color: 'var(--text-on-accent)' }}
                                >
                                    {connecting ? lt("auto.9d02d12157", "连接中…") : lt("auto.7328deebb5", "连接")}
                                </button>
                            </div>
                        )}
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => onScanQr?.()}
                                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 text-[12px] font-medium text-white/90"
                            >
                                <QrCode size={14} />{lt("auto.28984370b8", "扫码配对")}</button>
                            <button
                                type="button"
                                onClick={() => onDisableLink?.()}
                                className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/15 text-[12px] font-medium text-white/75"
                            >
                                <X size={14} />{lt("auto.98c3807ee1", "关闭联动")}</button>
                        </div>
                    </div>
                )}

                <div className="flex items-center justify-between border-t border-white/10 pt-3 text-[10px] text-white/30">
                    <span>{lanMode ? lt("auto.ca0f3d8b3c", "电脑上要装「安卓遥控器」模组") : lt("auto.cc54923878", "点击卡片继续上次的播放")}</span>
                    <span>{lanMode ? lt("auto.7ec197dbed", "电脑媒体") : lt("auto.27d894dd20", "系统媒体")}</span>
                </div>
            </div>
        </div>
    );
}
