import React from 'react';
import { lt } from '../i18n/liteT';

type Props = { children: React.ReactNode; quiet?: boolean };
type State = { failed: boolean };

/**
 * 整个 WebView 的最后一道兜底。
 *
 * React 在渲染期抛错时会卸载整棵树，页面只剩黑底——用户看到的就是「打开某个界面之后
 * 崩溃黑屏」，而且只能杀进程重开。Lite 的界面大量来自上游组件，上游一改 props 形状
 * 就可能在这里点（手动搜索窗口的 `routes` 就是这样把整页搞黑的）。这一层接住之后
 * 至少给一个能点的重新加载，而不是死黑屏。
 *
 * `quiet`：悬浮窗 / 妙控窗 / 锁屏这几块是「贴在别的 App 上面」的，出错时不能再画一块
 * 出错界面（那样整块屏都被黑板盖住），只弹一条系统 Toast，然后悄悄重载一次。
 */
export default class LiteFatalBoundary extends React.Component<Props, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        console.error('[Lite] fatal render error', error);
        if (!this.props.quiet) return;
        const target = window as unknown as { FoliaNative?: { toast?: (text: string) => void } };
        target.FoliaNative?.toast?.(lt('fatal.quiet', '悬浮窗出错了，正在重新加载'));
        // 只自动重载一次：10 秒内又崩就别再循环，交给用户切回 App 处理。
        const key = 'lite_fatal_reload_at';
        const last = Number(window.sessionStorage.getItem(key) || 0);
        if (Date.now() - last > 10000) {
            window.sessionStorage.setItem(key, String(Date.now()));
            window.setTimeout(() => window.location.reload(), 1200);
        }
    }

    render() {
        if (!this.state.failed) return this.props.children;
        if (this.props.quiet) return null;
        return (
            <div
                style={{ background: '#0b0b0d', color: '#f4f4f5' }}
                className="grid h-full w-full place-items-center p-6 text-center"
            >
                <div>
                    <div className="text-[14px] leading-6">{lt('fatal.failed', '界面加载失败，可能是一次性错误。')}</div>
                    <button
                        type="button"
                        onClick={() => window.location.reload()}
                        className="mt-4 rounded-xl border border-white/15 bg-white/10 px-5 py-2 text-[13px] text-white active:scale-[0.98]"
                    >
                        {lt('fatal.reload', '重新加载')}
                    </button>
                </div>
            </div>
        );
    }
}
