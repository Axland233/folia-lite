import { useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLyricSettingsStore } from '@/stores/useLyricSettingsStore';
import { setStatusMessage } from '@/stores/useStatusMessageStore';
import { isInterludeLine } from '@/utils/lyrics/parserCore';
import { getLyricStaffPatternError } from '@/utils/lyrics/staffCredits';
import { LYRIC_STAFF_MIN_DWELL_RANGE } from '@/utils/lyrics/staffCreditsPolicy';
import {
    createLyricLineRuleId, compileLyricLineRules, getLyricLineRuleError, LYRIC_LINE_PRESETS, suggestLyricLineRules,
    type LyricLineRule, type LyricLineRuleDraft,
} from '@/utils/lyrics/lyricLineRules';
import { useWrittenRuleCheck, writtenRuleState } from '@/components/modal/lyric-filter/useWrittenRuleCheck';
import { lyricRuleLabel } from '@/components/modal/lyric-filter/LyricRuleList';
import { buildLyricFilterPreviewModel } from '@/components/modal/lyric-filter/buildLyricFilterPreviewModel';
import type { LiteModel } from '../app/useLiteModel';
import { useAndroidBack } from '../app/androidBack';
import type { LiteToolState } from './liteToolState';
import { useNativeSurface } from './nativePlayer';
import { action, check, note, type PlayerRow } from './nativeRows';

function readDraft() {
    const state = useLyricSettingsStore.getState();
    return {
        rules: state.lyricLineRules, policy: state.lyricStaffPolicy,
        minDwellSeconds: state.lyricStaffMinDwellSeconds, absorbMode: state.lyricStaffAbsorbMode,
        pattern: state.lyricStaffPattern,
    };
}

export default function NativeFilter({ model, tools }: { model: LiteModel; tools: LiteToolState }) {
    const { t } = useTranslation();
    const [initial] = useState(readDraft);
    const [draft, setDraft] = useState(initial);
    const [confirm, setConfirm] = useState(false);
    const [picked, setPicked] = useState<number | null>(null);
    const [showSong, setShowSong] = useState(false);
    const { rules, policy, pattern, minDwellSeconds, absorbMode } = draft;
    const lyrics = model.sourceLyrics;
    const lines = useMemo(() => lyrics?.lines.filter(line => !isInterludeLine(line)).map(line => line.fullText) ?? [], [lyrics]);
    const checks = useWrittenRuleCheck(true, lines, rules);
    const tested = useMemo(() => rules.filter(rule => writtenRuleState(rule, checks) === 'ok'), [rules, checks]);
    const invalidPattern = policy === 'keep' ? null : getLyricStaffPatternError(pattern);
    const blocked = !!invalidPattern || rules.some(rule => rule.on && (!tested.includes(rule) || !!getLyricLineRuleError(rule)));
    const preview = useMemo(() => buildLyricFilterPreviewModel(lyrics, compileLyricLineRules(tested), {
        policy, pattern: invalidPattern ? '' : pattern, minDwellSeconds, absorbMode,
    }), [lyrics, tested, policy, pattern, invalidPattern, minDwellSeconds, absorbMode]);
    const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
    const cancel = () => { tools.cancelFilterExit(); setConfirm(false); };
    useAndroidBack(confirm, cancel);
    useLayoutEffect(() => {
        tools.filterClose.current = () => dirty ? setConfirm(true) : tools.finishFilter();
        return () => { tools.filterClose.current = null; };
    }, [tools.filterClose, tools.finishFilter, dirty]);
    const save = () => {
        if (blocked) return;
        const state = useLyricSettingsStore.getState();
        state.handleSetLyricLineRules(rules);
        state.handleSetLyricStaffPolicy(policy);
        state.handleSetLyricStaffMinDwellSeconds(minDwellSeconds);
        state.handleSetLyricStaffAbsorbMode(absorbMode);
        state.handleSetLyricStaffPattern(pattern);
        setStatusMessage({ type: 'success', text: t('toast.lyricFilterUpdated') });
        tools.finishFilter();
    };
    const patch = (change: Partial<typeof draft>) => setDraft(old => ({ ...old, ...change }));
    const add = (rule: LyricLineRuleDraft) => {
        const id = createLyricLineRuleId();
        setDraft(old => ({ ...old, rules: [...old.rules, { ...rule, id, on: true }] }));
        setPicked(null);
        setShowSong(false);
    };
    const choice = (id: string, label: string, value: string, values: readonly string[], prefix: string,
        run: (value: string) => void): PlayerRow => ({
        id, label, kind: 'choice', value, run: next => { if (values.includes(next)) run(next); },
        options: values.map(key => ({ id: key, label: t(prefix + key[0].toUpperCase() + key.slice(1)) })),
    });
    const commit = action('save', t('lyricFilter.save'), 'check', save, undefined, blocked);
    const rows: PlayerRow[] = [];
    if (confirm) {
        rows.push(note('question', t('lyricFilter.unsavedTitle')), commit,
            { ...action('discard', t('lyricFilter.discard'), 'remove', tools.finishFilter), kind: 'danger' },
            action('return', t('ui.cancel'), 'back', cancel));
    } else {
        rows.push(commit, action('song', t('lyricFilter.tabSong'), 'lyrics', () => setShowSong(old => !old),
            t('lyricFilter.filteredCount', { removed: preview.removedCount, total: preview.totalCount })));
        if (showSong) {
            rows.push(note('tip', t('lyricFilter.pickHint')));
            for (const line of preview.rows) {
                const id = 'line/' + line.index;
                rows.push({ id, kind: 'line', label: line.line.fullText, tag: line.removedByFilter || line.removedByStaff ? 'removed' : '',
                    run: () => setPicked(old => old === line.index ? null : line.index) });
                if (picked === line.index) suggestLyricLineRules(line.line.fullText).forEach((item, i) => {
                    rows.push(action(id + '/' + i, lyricRuleLabel(t, item), 'filter', () => add(item)));
                });
            }
        } else {
            rows.push({ id: 'rules', kind: 'section', label: t('lyricFilter.rulesTitle') });
            for (const rule of rules) {
                const edit = (fields: Partial<LyricLineRule>) => setDraft(old => ({
                    ...old, rules: old.rules.map(item => item.id === rule.id ? { ...item, ...fields } : item),
                }));
                const id = 'rule/' + rule.id + '/';
                const result = writtenRuleState(rule, checks);
                rows.push(check(id + 'on', lyricRuleLabel(t, rule), rule.on, on => edit({ on })));
                if (rule.shape !== 'preset') {
                    if (rule.shape !== 'written') rows.push(choice(id + 'type', t('lyricFilter.addByWords'), rule.shape,
                        ['starts', 'contains', 'whole', 'ends'], 'lyricFilter.shape', shape => edit({ shape: shape as LyricLineRule['shape'] })));
                    rows.push({ id: id + 'text', kind: 'field', value: rule.text, tag: rule.shape === 'written' ? '' : 'multi',
                        label: t(rule.shape === 'written' ? 'lyricFilter.writtenName' : 'lyricFilter.wordsPlaceholder'),
                        hint: result === 'slow' ? t('lyricFilter.writtenSlow') : getLyricLineRuleError(rule) ? t('lyricFilter.writtenInvalid') : '',
                        run: text => edit({ text }) });
                    if (rule.shape === 'starts') rows.push(check(id + 'colon', t('lyricFilter.colonChip'), !!rule.colon, colon => edit({ colon })));
                }
                rows.push(check(id + 'edges', t('lyricFilter.edgesOnlyBadge'), !!rule.edgesOnly, edgesOnly => edit({ edgesOnly })),
                    { ...action(id + 'remove', t('lyricFilter.deleteRule'), 'remove',
                        () => patch({ rules: rules.filter(item => item.id !== rule.id) })), kind: 'danger' });
            }
            rows.push({ id: 'add', kind: 'section', label: t('lyricFilter.addRule') },
                action('words', t('lyricFilter.addByWords'), 'edit', () => add({ shape: 'contains', text: '' })));
            for (const preset of LYRIC_LINE_PRESETS) {
                if (!rules.some(rule => rule.shape === 'preset' && rule.text === preset.id)) {
                    rows.push(action('preset/' + preset.id, t('lyricFilter.preset.' + preset.id), 'filter',
                        () => add({ shape: 'preset', text: preset.id })));
                }
            }
            rows.push(action('written', t('lyricFilter.addWritten'), 'edit', () => add({ shape: 'written', text: '' })),
                { id: 'staff', kind: 'section', label: t('lyricStaff.title') },
                choice('policy', t('lyricStaff.policy'), policy, ['keep', 'smart', 'hide'], 'lyricStaff.policy',
                    value => patch({ policy: value as typeof policy })));
            if (policy === 'smart') {
                const { min, max } = LYRIC_STAFF_MIN_DWELL_RANGE;
                rows.push({ id: 'dwell', label: t('lyricStaff.minDwell'), kind: 'slider', value: String(minDwellSeconds),
                    min, max, step: .1, tag: 'seconds', run: value => { if (+value >= min && +value <= max) patch({ minDwellSeconds: +value }); } },
                    choice('absorb', t('lyricStaff.absorb'), absorbMode, ['off', 'before', 'both'], 'lyricStaff.absorb',
                        value => patch({ absorbMode: value as typeof absorbMode })));
            }
            if (policy !== 'keep') rows.push({ id: 'pattern', kind: 'field', label: t('lyricStaff.customPattern'),
                hint: invalidPattern ? String(invalidPattern) : t('lyricStaff.customPatternDesc'), value: pattern, run: pattern => patch({ pattern }) });
        }
    }
    useNativeSurface('tool', 'filter', { id: 'filter', rows, confirm }, (id, value) => {
        const row = rows.find(item => item.id === id);
        if (row && !row.disabled) row.run?.(value);
    });
    return null;
}
