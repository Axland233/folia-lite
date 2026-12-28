import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useShallow } from 'zustand/react/shallow';
import type { SubtitleContentMode, SubtitleOverlayLayout, SubtitleOverlayRowSource } from '@/types';
import { SUBTITLE_OVERLAY_LAYOUT_STORAGE_KEY, useTypographySettingsStore } from '@/stores/useTypographySettingsStore';
import { getSubtitleOverlayRows } from '@/utils/lyrics/subtitleOverlayLayout';
import type { SettingRow } from './nativeSettings';

const SOURCE_KEYS: Record<SubtitleOverlayRowSource, string> = {
    current: 'options.subtitleOverlaySourceCurrent',
    next: 'options.subtitleOverlaySourceNext',
    translation: 'options.subtitleContentTranslation',
    romanization: 'options.subtitleContentRomanization',
};
const CONTENT_KEYS: Record<SubtitleContentMode, string> = {
    translation: 'options.subtitleContentTranslation',
    romanization: 'options.subtitleContentRomanization',
    both: 'options.subtitleContentBoth',
    none: 'options.subtitleContentNone',
};

type FieldLabel = { id: string; label: string; hint?: string };
type ToggleField = FieldLabel & { kind: 'toggle'; value: boolean; change: (value: boolean) => void };
export type SubtitleField = ToggleField | (FieldLabel & {
    kind: 'slider'; value: number; min: number; max: number; step: number; change: (value: number) => void;
}) | (FieldLabel & {
    kind: 'choice'; value: string; options: { value: string; label: string }[];
    change: (value: string) => void; sub?: boolean; segmented?: boolean;
});

type SubtitleForm = { hide: ToggleField; overlay: SubtitleField[]; common: SubtitleField[] };

// Lite 允许各行独立选当前句或下一句。基座的 layout 校验会拒绝这些组合，
// 所以仍沿用 Lite 的双键保存方式，启动时由 useFoliaSync 恢复。
function editRows(edit: (rows: SubtitleOverlayRowSource[]) => void) {
    const rows = getSubtitleOverlayRows(useTypographySettingsStore.getState().subtitleOverlayLayout);
    edit(rows);
    const value = rows.join('+') as SubtitleOverlayLayout;
    window.localStorage.setItem('lite_subtitle_rows_v2', JSON.stringify(rows));
    window.localStorage.setItem(SUBTITLE_OVERLAY_LAYOUT_STORAGE_KEY, value);
    useTypographySettingsStore.setState({ subtitleOverlayLayout: value });
}

export function useSubtitleForm(active?: true): SubtitleForm;
export function useSubtitleForm(active: boolean): SubtitleForm | null;
export function useSubtitleForm(active = true): SubtitleForm | null {
    const { t } = useTranslation();
    const state = useTypographySettingsStore(useShallow(s => active ? {
        hidden: s.hidePlayerTranslationSubtitle,
        layout: s.subtitleOverlayLayout,
        opacity: s.subtitleOverlayOpacity,
        background: s.subtitleOverlayBackground,
        blur: s.subtitleUpcomingLyricsBlur,
        scale: s.subtitleFontScale,
        mode: s.subtitleContentMode,
    } : null));
    return useMemo(() => {
        if (!state) return null;
        const actions = useTypographySettingsStore.getState();
        const sources = getSubtitleOverlayRows(state.layout);
        const options = (keys: Record<string, string>) =>
            Object.entries(keys).map(([value, key]) => ({ value, label: t(key) }));
        const sourceChoices = options(SOURCE_KEYS);
        return {
            hide: {
                id: 'subtitle-hide', kind: 'toggle', value: state.hidden,
                label: t('options.hidePlayerTranslationSubtitle'), hint: t('options.hidePlayerTranslationSubtitleDesc'),
                change: actions.handleToggleHidePlayerTranslationSubtitle,
            },
            overlay: [
                {
                    id: 'subtitle-rows', kind: 'choice', segmented: true, value: String(sources.length),
                    label: t('options.subtitleOverlayRows'), hint: t('options.subtitleOverlayRowsDesc'),
                    options: ['One', 'Two', 'Three'].map((n, i) => ({
                        value: String(i + 1), label: t(`options.subtitleOverlayRows${n}`),
                    })),
                    change: value => editRows(rows => {
                        const count = Number(value);
                        rows.splice(count);
                        while (rows.length < count) rows.push(count === 2 ? 'translation' : 'romanization');
                    }),
                },
                ...sources.map((value, i): SubtitleField => ({
                    id: `subtitle-row-${i + 1}`, label: t(`options.subtitleOverlayRow${i + 1}`),
                    kind: 'choice', sub: true, value, options: sourceChoices,
                    change: next => editRows(rows => {
                        if (i < rows.length) rows[i] = next as SubtitleOverlayRowSource;
                    }),
                })),
                {
                    id: 'subtitle-opacity', label: t('options.subtitleOverlayOpacity'),
                    kind: 'slider', value: state.opacity, min: 0.2, max: 1, step: 0.05,
                    change: actions.handleSetSubtitleOverlayOpacity,
                },
                {
                    id: 'subtitle-background', label: t('options.subtitleOverlayBackground'),
                    hint: t('options.subtitleOverlayBackgroundDesc'), kind: 'toggle', value: state.background,
                    change: actions.handleToggleSubtitleOverlayBackground,
                },
                {
                    id: 'subtitle-upcoming-blur', label: t('options.subtitleUpcomingLyricsBlur'),
                    kind: 'toggle', value: state.blur, change: actions.handleToggleSubtitleUpcomingLyricsBlur,
                },
            ],
            common: [
                {
                    id: 'subtitle-font-scale', label: t('options.subtitleFontScale'),
                    kind: 'slider', value: state.scale, min: 0.85, max: 1.4, step: 0.05,
                    change: actions.handleSetSubtitleFontScale,
                },
                {
                    id: 'subtitle-content-mode', label: t('options.subtitleContentMode'),
                    hint: t('options.subtitleContentModeDesc'), kind: 'choice', value: state.mode,
                    options: options(CONTENT_KEYS), change: value => actions.handleSetSubtitleContentMode(value as SubtitleContentMode),
                },
            ],
        } satisfies SubtitleForm;
    }, [state, t]);
}

const percent = (value: number) => Math.round(value * 100);

function toRow(field: SubtitleField): SettingRow {
    const { id, label, hint, kind } = field;
    const row = { id, label, hint, kind, value: String(field.value) };
    if (field.kind === 'slider') {
        return {
            ...row, value: String(percent(field.value)),
            min: percent(field.min), max: percent(field.max), step: percent(field.step),
        };
    }
    if (field.kind === 'choice') {
        return { ...row, options: field.options.map(({ value, label }) => ({ id: value, label })) };
    }
    return row;
}

export function useSubtitleControls(active: boolean) {
    const form = useSubtitleForm(active);
    return useMemo(() => {
        const fields = form ? [form.hide, ...(form.hide.value ? [] : form.overlay), ...form.common] : [];
        const change = (id: string, value: string) => {
            const field = fields.find(item => item.id === id);
            if (!field) return;
            if (field.kind === 'toggle') {
                if (value === 'true' || value === 'false') field.change(value === 'true');
            } else if (field.kind === 'choice') {
                if (field.options.some(item => item.value === value)) field.change(value);
            } else {
                const amount = Number(value);
                if (amount >= percent(field.min) && amount <= percent(field.max)) field.change(amount / 100);
            }
        };
        return { rows: fields.map(toRow), change };
    }, [form]);
}
