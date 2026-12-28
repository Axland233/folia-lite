import React, { useContext, useRef, useState } from 'react';
import { ChevronUp, Timer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import ProgressBar from '@/components/ProgressBar';
import CompactCapsuleContent from '@/components/floating-player/compact/CompactCapsuleContent';
import PlayerControlSlotButton from '@/components/floating-player/PlayerControlSlotButton';
import { HifiProgressRow } from '@/components/hifi/HifiBadge';
import { useIsHifiRoute } from '@/components/hifi/useHifiSignalPath';
import { useBottomDockStore } from '@/stores/useBottomDockStore';
import { PlayerState } from '@/types';
import { useAndroidBack } from '../app/androidBack';
import LiteToolbox, { LitePlayerBarContext, type PlayerBarHost } from './LiteToolbox';

type BarProps = React.ComponentProps<typeof CompactCapsuleContent>;

// Shared FloatingPlayerControls also runs on the song wall, with its own locate
// button and gestures. Only the player opts into the Lite layout.
export default function LiteCompactBar(props: BarProps) {
    const player = useContext(LitePlayerBarContext);
    return player ? <PlayerBar {...props} host={player} /> : <CompactCapsuleContent {...props} />;
}

// Interpolate two halves of the same glyph. A rapid second tap retargets the
// paths already on screen, without replacing the button or crossfading icons.
function PlayMark({ playing }: { playing: boolean }) {
    const reduced = useKitReducedMotion();
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"
            stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden>
            <motion.path
                initial={false}
                animate={{ d: playing
                    ? 'M5 5 L9 5 L9 19 L5 19 Z M15 5 L19 5 L19 19 L15 19 Z'
                    : 'M6 4 L13 8 L13 16 L6 20 Z M13 8 L20 12 L20 12 L13 16 Z' }}
                transition={{ duration: reduced ? 0 : .21, ease: [.19, .82, .22, 1] }}
            />
        </svg>
    );
}

function PlayerBar(props: BarProps & { host: PlayerBarHost }) {
    const {
        currentSong, noTrackText, primaryColor, secondaryColor, trackColor, isDaylight,
        trackNavigation: navigation, slotPrimary, slotSecondary, slotContext, controlsDisabled,
        onCustomizePrimary, onCustomizeSecondary, host, card, currentTime, duration, onSeek,
    } = props;
    const { t } = useTranslation();
    const hifi = useIsHifiRoute();
    // The upstream renderer keeps "expanded" true for its closing animation.
    // The dock switches at the start, so a reversal can resume mid-motion.
    const phase = useBottomDockStore(state => state.capsule);
    const { tools, allowTools, sleepLabel } = host;
    const expanded = !!tools.view || phase === 'expanded' || phase === 'quick';
    const showQuick = allowTools && (tools.view ? tools.view !== 'track' : phase === 'quick');
    const toggleTools = () => tools.request(showQuick ? 'track' : 'rail');
    useAndroidBack(showQuick && !tools.view, toggleTools);
    const drag = useRef<{ id: number; x: number; y: number } | null>(null);
    const swiped = useRef(false);
    const playing = props.playerState === PlayerState.PLAYING;
    const title = currentSong?.name || noTrackText;
    const artist = card?.song.artist;
    const cover = card?.song.coverUrl;
    const [failedCover, setFailedCover] = useState<string | null>(null);
    const label = t(playing ? 'player.pause' : 'player.play');
    const progress = (
        <ProgressBar
            currentTime={currentTime} duration={duration} onSeek={onSeek}
            primaryColor={primaryColor} secondaryColor={secondaryColor} trackColor={trackColor}
            disabled={controlsDisabled || !expanded} collapsed={!expanded}
        />
    );

    return (
        <div
            className="lite-transport"
            data-compact-capsule={expanded ? 'expanded' : 'rest'}
            data-has-panel={props.hasCompanion || undefined}
            data-quick={showQuick || undefined}
            style={{ '--lt-primary': primaryColor } as React.CSSProperties}
            onClick={event => {
                // Lite has no command palette. Keep the shared pointer-up
                // reveal, but never turn a tap inside this bar into navigation.
                event.stopPropagation();
                if (!expanded && allowTools && !controlsDisabled) tools.request('rail');
            }}
        >
            {allowTools && <LiteToolbox host={host} visible={showQuick} context={slotContext} />}
            <div className="lt-track" inert={!expanded}>
                <button type="button" className="lt-track-info" disabled={controlsDisabled || !allowTools}
                    title={title} aria-expanded={allowTools ? showQuick : undefined}
                    onPointerDown={event => {
                        swiped.current = false;
                        if (!host.allowSwipe || !event.isPrimary) return;
                        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
                        event.currentTarget.setPointerCapture(event.pointerId);
                    }}
                    onPointerCancel={() => { drag.current = null; }}
                    onPointerUp={event => {
                        const start = drag.current;
                        if (!start || event.pointerId !== start.id) return;
                        drag.current = null;
                        const dx = event.clientX - start.x;
                        const dy = event.clientY - start.y;
                        swiped.current = Math.hypot(dx, dy) > 12;
                        if (!navigation || Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
                        if (dx > 0 && navigation.canPrev) navigation.onPrev();
                        if (dx < 0 && navigation.canNext) navigation.onNext();
                    }}
                    onClick={event => { if (!swiped.current || !event.detail) toggleTools(); }}>
                    {cover && cover !== failedCover && (
                        <img key={cover} src={cover} alt="" draggable={false} onError={() => setFailedCover(cover)} />
                    )}
                    <span className="lt-track-copy">
                        <strong>{title}</strong>
                        {artist && <span>{artist}</span>}
                    </span>
                </button>
                {sleepLabel && allowTools && (
                    <button type="button" className="lt-time-left" disabled={controlsDisabled}
                        aria-label={t('commandPalette.sleepTimerTitle') + ' ' + sleepLabel}
                        onClick={() => tools.request(tools.active === 'sleep-timer' ? 'rail' : 'sleep-timer')}>
                        <Timer size={14} />{sleepLabel}
                    </button>
                )}
            </div>
            <div className="lt-progress">
                {hifi
                    ? <HifiProgressRow className="w-full" isDaylight={isDaylight} disabled={controlsDisabled}>{progress}</HifiProgressRow>
                    : progress}
            </div>
            <div className="lt-actions" inert={!expanded}>
                <div className="lt-deck">
                    {allowTools && (
                        <button type="button" className="lt-rail-toggle" disabled={controlsDisabled}
                            aria-label={t('player.capsuleQuickActions')} aria-expanded={showQuick}
                            onClick={toggleTools}>
                            <ChevronUp size={20} />
                        </button>
                    )}
                    <PlayerControlSlotButton
                        actionId={slotPrimary} context={slotContext} primaryColor={primaryColor}
                        isDaylight={isDaylight} controlsDisabled={controlsDisabled} onCustomize={onCustomizePrimary}
                    />
                    <PlayerControlSlotButton
                        actionId={slotSecondary} context={slotContext} primaryColor={primaryColor}
                        isDaylight={isDaylight} controlsDisabled={controlsDisabled} onCustomize={onCustomizeSecondary}
                    />
                </div>
            </div>
            <div className="lt-play-anchor">
                <button
                    type="button" className="lt-play" title={label} aria-label={label}
                    disabled={controlsDisabled || !props.canTogglePlay}
                    onClick={event => { event.stopPropagation(); props.onTogglePlay(); }}
                >
                    <PlayMark playing={playing} />
                </button>
            </div>
            {props.hasCompanion && <span className="lt-panel-space" aria-hidden />}
        </div>
    );
}
