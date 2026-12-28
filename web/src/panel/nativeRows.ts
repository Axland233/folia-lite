import { useNativeSurface } from './nativePlayer';

export type PlayerRow = {
    id: string;
    kind: 'action' | 'toggle' | 'choice' | 'section' | 'note' | 'current' | 'queue'
        | 'empty' | 'offset' | 'sample' | 'version' | 'danger' | 'field' | 'secret' | 'line' | 'slider';
    min?: number;
    max?: number;
    step?: number;
    label: string;
    hint?: string;
    value?: string;
    icon?: string;
    image?: string;
    tag?: string;
    disabled?: boolean;
    options?: { id: string; label: string }[];
    run?: (value: string) => void;
};
export const action = (id: string, label: string, icon: string, run: () => void, hint?: string, disabled = false): PlayerRow =>
    ({ id, label, kind: 'action', icon, hint, disabled, run });
export const check = (id: string, label: string, value: boolean, change: (next: boolean) => void, hint?: string): PlayerRow =>
    ({ id, label, kind: 'toggle', value: String(value), hint, run: next => change(next === 'true') });
export const note = (id: string, label: string): PlayerRow => ({ id, label, kind: 'note' });

export function useNativeRows(tab: string, title: string, rows: PlayerRow[], extra: object = {}, route = tab) {
    return useNativeSurface('tab', route, { tab, title, rows, ...extra }, (id, value) => {
        const item = rows.find(row => row.id === id);
        if (item && !item.disabled) item.run?.(value);
    });
}
