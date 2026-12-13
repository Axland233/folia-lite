import React from 'react';
import { lt } from '../i18n/liteT';

type Props = { children: React.ReactNode };
type State = { failed: boolean };

/**
 * 整个 WebView 的最后一道兜底。
 *
 * React 在渲染期抛错时会卸载整棵树，页面只剩黑底——用户看到的就是「打开某个界面后
 * 崩溃黑屏」，而且只能杀进程重开。Lite 的界面大量来自上游组件，上游一改 props
 * 形状就可能在这里炸（手动搜索窗口的 `routes` 就是这么把整页搞黑的）。这一层接住
 * 后至少给一个能点的重新加载，而不是死黑屏。
 */
export default class LiteFatalBoundary extends React.Component<Props, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        console.error('[Lite] fatal render error', error);
    }

    render() {
        if (!this.state.failed) return this.props.children;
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
