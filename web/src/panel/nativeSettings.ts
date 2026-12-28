import { useContext, useLayoutEffect } from 'react';
import { NativePlayerContext, useNativeSurface } from './nativePlayer';

export type SettingRow = {
    id: string;
    kind: 'toggle' | 'slider' | 'choice' | 'option' | 'action' | 'section' | 'row' | 'hero';
    label: string;
    value?: string;
    previewMode?: string;
    image?: string;
    hint?: string;
    options?: { id: string; label: string }[];
    min?: number;
    max?: number;
    step?: number;
};

export type SettingsPage = {
    backdrop?: import('./StylePreview').Backdrop;
    id: string;
    title: string;
    rows: SettingRow[];
    revision: number;
    focus?: string;
    reduced: boolean;
};

export function useNativeSettings(
    page: SettingsPage,
    suspended: boolean,
    onAction: (id: string, value: string) => void,
) {
    const setWebPanel = useContext(NativePlayerContext)?.setWebPanel;
    const enabled = useNativeSurface('tab', 'settings/' + page.revision, { ...page, tab: 'settings' }, onAction);
    useLayoutEffect(() => {
        if (!suspended || !setWebPanel) return;
        setWebPanel(true);
        return () => setWebPanel(false);
    }, [suspended, setWebPanel]);
    return { enabled };
}
