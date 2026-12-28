import React, { useLayoutEffect, useRef } from 'react';
import { motion, useTransform, type MotionStyle } from 'framer-motion';
import { Settings2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePlayerBottomBarBottomPx } from '@/hooks/usePlayerBottomBarBottomPx';
import { usePlayerOverlayObstacle } from '@/hooks/usePlayerOverlayLayout';
import { useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import { panelTokens } from '@/components/panelTab/shell/panelTheme';
import { useMeasuredSize } from '@/components/panelTab/shell/useMeasuredSize';
import {
    holdCompanionHover, releaseCompanionHover, useBottomDockStore, useIsDockCompactWithCapsule,
} from '@/stores/useBottomDockStore';
import type { Theme } from '@/types';
import { lt } from '../i18n/liteT';
import type { LitePanelTab } from './LitePanel';

type MenuTab = { id: LitePanelTab; label: string; icon: React.ComponentType<{ size?: number }> };
type MenuProps = {
    open: boolean;
    hideHandle: boolean;
    onToggle: () => void;
    tab: LitePanelTab;
    tabs: MenuTab[];
    select: (tab: LitePanelTab) => void;
    theme: Theme;
    header: React.ReactNode;
    children: React.ReactNode;
};

function MenuDock({ tabs, tab, select }: Pick<MenuProps, 'tabs' | 'tab' | 'select'>) {
    const dock = useRef<HTMLDivElement>(null);
    const names = useRef<HTMLDivElement>(null);
    const available = useMeasuredSize(dock);
    const needed = useMeasuredSize(names);
    const icons = needed.width > available.width;
    const selected = tabs.findIndex(item => item.id === tab);

    return (
        <div ref={dock} className="lt-tabs" role="group" data-icons={icons || undefined}
            style={{ '--lt-tab': selected, '--lt-count': tabs.length } as React.CSSProperties}>
            <span className="lt-tab-line" aria-hidden />
            {tabs.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" data-ponder-panel-tab-button={id}
                    aria-pressed={tab === id} aria-label={label} title={label} onClick={() => select(id)}>
                    {icons && <Icon size={20} />}
                    <span>{label}</span>
                </button>
            ))}
            {/* Equal-width columns sized with the longest localized name. */}
            <div className="lt-tab-measure" ref={names} aria-hidden>
                {tabs.map(item => <span key={item.id}>{item.label}</span>)}
            </div>
        </div>
    );
}

function MenuHandle({ open, onToggle }: Pick<MenuProps, 'open' | 'onToggle'>) {
    const { t } = useTranslation();
    const bottom = usePlayerBottomBarBottomPx();
    const docked = useIsDockCompactWithCapsule();
    const { ref, invalidate } = usePlayerOverlayObstacle('panel-toggle', 'panel');

    useLayoutEffect(() => {
        const store = useBottomDockStore.getState();
        store.setCompanion('panel-toggle', true);
        return () => {
            store.setCompanion('panel-toggle', false);
            releaseCompanionHover(true);
        };
    }, []);

    return (
        <motion.div ref={ref} style={{ bottom }} data-testid="panel-toggle"
            className={`lt-handle dock-companion dock-companion--panel${docked ? ' is-docked' : ''}`}
            onPointerEnter={event => { if (docked && event.pointerType !== 'touch') holdCompanionHover(); }}
            onPointerLeave={event => { if (event.pointerType !== 'touch') releaseCompanionHover(); }}
            onUpdate={invalidate} onTransitionEnd={invalidate}>
            <button type="button" aria-expanded={open} onClick={onToggle}
                aria-label={open ? lt('auto.6c14bd7f6f', '关闭') : t('lite.menu.open')}>
                {open ? <X size={21} /> : <Settings2 size={21} />}
            </button>
        </motion.div>
    );
}

function MenuSurface({ tab, tabs, select, theme, header, children }: MenuProps) {
    const bottom = usePlayerBottomBarBottomPx();
    const offset = useTransform(bottom, value => value + 'px');
    const docked = useIsDockCompactWithCapsule();
    const reduced = useKitReducedMotion();
    const { ref, invalidate } = usePlayerOverlayObstacle('player-panel', 'panel');
    const scroll = useRef<HTMLDivElement>(null);
    const flow = useRef<HTMLDivElement>(null);
    // The natural layout never takes its height from the moving viewport. This
    // also catches new queue entries, expanding rows and native page measurements.
    const { height } = useMeasuredSize(flow, tab);

    useLayoutEffect(() => {
        if (scroll.current) scroll.current.scrollTop = 0;
    }, [tab]);

    return (
        <div className={`dock-companion dock-companion--panel-surface${docked ? ' is-docked' : ''}`}
            onTransitionEnd={invalidate}>
            <motion.div
                ref={ref} data-testid="unified-panel-surface" className="st-window lt-menu"
                data-reduced={reduced || undefined}
                style={{
                    ...panelTokens(false, theme, reduced),
                    '--lt-bottom': offset,
                    '--text-primary': 'var(--lt-ink)',
                    '--st-win': 'var(--lt-panel)',
                    '--st-card': 'var(--lt-raised)',
                    '--st-line': 'var(--lt-rule)',
                    '--st-t1': 'var(--lt-ink)',
                    '--st-t2': 'var(--lt-muted)',
                    '--st-t3': 'var(--lt-low)',
                    '--st-accent': 'var(--lt-tint)',
                    '--st-on-accent': 'var(--lt-panel)',
                } as MotionStyle}
                onUpdate={invalidate}
                initial={reduced || tab === 'settings' ? false : { scale: .965 }}
                animate={{ scale: 1 }}
                transition={{ duration: .225, ease: [.19, .82, .22, 1] }}>
                <div className="lt-viewport"
                    style={{ '--lt-page-height': height ? height + 'px' : 'auto' } as React.CSSProperties}>
                    <div className="lt-flow" ref={flow}>
                        {tab !== 'settings' && header}
                        {tab !== 'cover' && (
                            <div className="lt-body st-scroll" ref={scroll}>
                                <div className="lt-page" key={tab}>{children}</div>
                            </div>
                        )}
                    </div>
                </div>
                <MenuDock tabs={tabs} tab={tab} select={select} />
            </motion.div>
        </div>
    );
}

// Keep the same two obstacles and bottom offset as FloatingPlayerControls. The
// handle stays outside the surface so CSS scale never moves it off its slot.
export default function LiteMenuShell(props: MenuProps) {
    const bottom = usePlayerBottomBarBottomPx();
    useLayoutEffect(() => {
        useBottomDockStore.getState().setCompanionOpen('panel', props.open);
    }, [props.open]);
    useLayoutEffect(() => () => useBottomDockStore.getState().setCompanionOpen('panel', false), []);

    return (
        <motion.div className="lt-anchor" style={{ bottom }} onClick={event => event.stopPropagation()}>
            {props.open && <MenuSurface {...props} />}
            {!props.hideHandle && <MenuHandle open={props.open} onToggle={props.onToggle} />}
        </motion.div>
    );
}
