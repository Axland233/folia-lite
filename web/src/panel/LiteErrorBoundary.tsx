import React from 'react';

import { lt } from '../i18n/liteT';
type Props = { children: React.ReactNode; fallback?: React.ReactNode };
type State = { failed: boolean };

/** 设置面板里的单个异常不应把整页 React 树卸载成黑屏。 */
export default class LiteErrorBoundary extends React.Component<Props, State> {
    state: State = { failed: false };

    static getDerivedStateFromError(): State {
        return { failed: true };
    }

    componentDidCatch(error: unknown) {
        console.warn('[Lite] panel render failed', error);
    }

    render() {
        if (this.state.failed) {
            return this.props.fallback ?? (
                <div className="p-4 text-[12px] text-[color:var(--st-t2)]">{lt("auto.fb945c17a0", "这个设置页没加载出来，退回去再试一次")}</div>
            );
        }
        return this.props.children;
    }
}
