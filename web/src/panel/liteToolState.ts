import { createContext, useCallback, useRef, useState } from 'react';
import { useAndroidBack } from '../app/androidBack';

export type PlayerTool = 'subtitles' | 'lyric-style' | 'sleep-timer' | 'filter';
// null follows the player's touch/hover reveal. Only a deliberate choice pins
// the bar, so the upstream four-second timer never tears down an editor.
type View = PlayerTool | 'rail' | 'track' | null;

export function useLiteToolState() {
    const [view, setView] = useState<View>(null);
    const filterClose = useRef<(() => void) | null>(null);
    const afterFilter = useRef<(() => void) | null>(null);

    const request = useCallback((next: View, then?: () => void) => {
        const commit = () => {
            setView(next);
            then?.();
        };
        if (view === 'filter' && filterClose.current) {
            // The editor owns validation and its unsaved-changes question.
            afterFilter.current = commit;
            filterClose.current();
        } else {
            commit();
        }
    }, [view]);

    const finishFilter = useCallback(() => {
        const commit = afterFilter.current;
        afterFilter.current = null;
        if (commit) commit();
        else setView('rail');
    }, []);
    const cancelFilterExit = useCallback(() => { afterFilter.current = null; }, []);
    const reset = useCallback(() => {
        afterFilter.current = null;
        setView(null);
    }, []);
    const active = view === 'rail' || view === 'track' ? null : view;
    useAndroidBack(!!active || view === 'rail', () => request(active ? 'rail' : 'track'));
    return { view, active, request, reset, filterClose, finishFilter, cancelFilterExit };
}

export type LiteToolState = ReturnType<typeof useLiteToolState>;
export const InlineToolContext = createContext<LiteToolState | null>(null);
