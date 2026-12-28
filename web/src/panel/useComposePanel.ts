import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import { useChosenScene, useSceneList } from '@/components/scenes/registry';
import { sceneLabel } from '@/components/scenes/settings/SceneRow';
import { useSceneSettingsStore } from '@/components/scenes/settings/useSceneSettingsStore';
import { useAndroidBack } from '../app/androidBack';
import { lt } from '../i18n/liteT';
import { LITE_LANGUAGES } from '../i18n/liteLocales';
import type { LiteLanguagePreference } from '../i18n/liteLanguage';
import { LITE_SETTINGS } from './liteSettingsStatic';
import { searchSettings, type LiteSettingEntry } from './liteSettingsIndex';
import { useSubtitleControls } from './useSubtitleControls';
import { useStyleImages } from './useStyleImages';
import { useNativeSettings, type SettingRow } from './nativeSettings';

type Choice = { value: string; label: string };
type Picker = { selected: string; options: Choice[]; select: (id: string) => void };
export type BoundControl = SettingRow & { change: (value: string) => void };
type Section = 'sync' | 'remote' | 'overlay' | 'performance' | 'playback' | 'icon';
type Route = Section | 'home' | 'language' | 'subtitles' | 'style' | 'background' | 'scene' | 'search';
type Props = {
    blocked: boolean;
    language: LiteLanguagePreference;
    setLanguage: (language: LiteLanguagePreference) => void;
    style: Picker;
    background: Picker;
    controls: Partial<Record<Section, BoundControl[]>>;
    close: () => void;
    hud: () => void;
    split: () => void;
    openAdvanced: (route: Route) => void;
    closeAdvanced: () => void;
    jump: (entry: LiteSettingEntry) => Promise<void>;
};

const index = new Map(LITE_SETTINGS.map(entry => [entry.id, entry]));
const rootIds: Record<string, Route> = {
    language: 'language', scene: 'scene', 'lyric-style': 'style', 'background-type': 'background',
    subtitle: 'subtitles', 'section-playback': 'playback', 'section-app-icon': 'icon',
    'section-folia-link': 'sync', 'section-remote-window': 'remote',
    'section-overlay': 'overlay', 'section-performance': 'performance',
};
const parents = new Map(Object.entries(rootIds).map(([id, section]) => [index.get(id)!.label, section]));
const languageKeys = { system: 'system', 'zh-CN': 'zhCN', 'zh-TW': 'zhTW', miao: 'miao', en: 'en', in: 'in', vi: 'vi' };

export function toggle(id: string, checked: boolean, onChange: (checked: boolean) => void, hint?: string): BoundControl {
    return {
        kind: 'toggle', id, value: String(checked), label: '', hint,
        change: next => { if (next === 'true' || next === 'false') onChange(next === 'true'); },
    };
}
export function slider(id: string, fraction: number, min: number, max: number, step: number, onChange: (value: number) => void): BoundControl {
    return {
        kind: 'slider', id, label: '', value: String(Math.round(fraction * 100)), min, max, step,
        change: value => {
            const percent = Number(value);
            if (percent >= min && percent <= max) onChange(percent / 100);
        },
    };
}
export function choice(id: string, label: string, selected: string, list: Choice[], onChange: (value: string) => void): BoundControl {
    return {
        kind: 'choice', id, label, value: selected, options: list.map(item => ({ id: item.value, label: item.label })),
        change: value => { if (list.some(item => item.value === value)) onChange(value); },
    };
}

const groupNames: Record<string, [string, string]> = {
    'zh-CN': ['播放与设备', '通用'], miao: ['播放与设备', '通用'], 'zh-TW': ['播放與裝置', '一般'],
    en: ['Playback & devices', 'General'], in: ['Pemutaran dan perangkat', 'Umum'],
    vi: ['Phát nhạc và thiết bị', 'Chung'],
};

export function useComposePanel(props: Props) {
    const { t, i18n } = useTranslation();
    const reduced = useKitReducedMotion();
    const { modImage, backdrop, active } = useStyleImages();
    const [navigation, setNavigation] = useState<{ id: Route; revision: number; focus?: string }>({ id: 'home', revision: 0 });
    const [advanced, setAdvanced] = useState(false);
    const [query, setQuery] = useState('');
    const { id, revision, focus } = navigation;
    const subtitle = useSubtitleControls(id === 'subtitles');
    const scenes = useSceneList();
    const chosen = useChosenScene();
    const scene: Picker = {
        selected: chosen?.manifest.id ?? 'none',
        options: [{ value: 'none', label: t('ui.sceneNone') }, ...scenes.map(item => ({
            value: item.manifest.id, label: sceneLabel(item.manifest, i18n.language),
        }))],
        select: value => useSceneSettingsStore.getState().setSceneId(value === 'none' ? null : value),
    };
    const languages: Picker = {
        selected: props.language,
        options: (['system', ...LITE_LANGUAGES] as const).map(value => ({
            value, label: t('lite.language.' + languageKeys[value]),
        })),
        select: value => props.setLanguage(value as LiteLanguagePreference),
    };
    const pickers: Partial<Record<Route, Picker>> = { style: props.style, background: props.background, scene, language: languages };
    const picker = pickers[id];
    const translate = (key: string, fallback: string) => key.startsWith('auto.')
        ? lt(key, fallback) : String(t(key, { defaultValue: fallback }));
    const name = (key: string) => {
        const item = index.get(key);
        return item ? translate(item.labelKey, item.label) : key;
    };
    const buttons = new Map<string, string>(Object.entries(rootIds).map(([key, route]) => [route, name(key)]));
    buttons.set('hud', t('lite.settings.hud'));
    buttons.set('home', t('lite.tab.settings'));
    buttons.set('search', lt('search.placeholder', '搜设置'));
    buttons.set('close', lt('auto.6c14bd7f6f', '关闭'));
    const [devices, general] = groupNames[i18n.language] ?? groupNames.en;
    const title = buttons.get(id)!;
    function entry(key: string): SettingRow {
        const pick = pickers[key as Route];
        const value = pick?.options.find(option => option.value === pick.selected)?.label
            ?? (key === 'style' ? pick?.selected : undefined);
        return {
            id: key, kind: key === 'style' ? 'hero' : 'row', label: buttons.get(key)!, value,
            previewMode: key === 'style' ? active : undefined,
            image: key === 'style' ? modImage(active) : undefined,
        };
    }
    const links = ['style', 'background', ...(scenes.length ? ['scene'] : []), 'subtitles', 'playback', 'hud', 'remote', 'overlay', 'sync', 'performance', 'icon'];
    const matches = useMemo(() => query.trim() ? searchSettings(query, translate) : [], [query, i18n.language]);
    const controls = props.controls[id as Section] ?? [];
    const more: SettingRow = { id: 'more', kind: 'action', label: t('ui.moreSettings') };
    let rows: SettingRow[];
    let target = focus;
    if (id === 'home') {
        rows = [
            ...['language', 'search', 'close', 'style', 'background'].map(entry),
            ...(scenes.length ? [entry('scene')] : []), entry('subtitles'),
            { id: 'devices', kind: 'section', label: devices },
            ...['playback', 'hud', 'remote', 'overlay', 'sync'].map(entry),
            { id: 'general', kind: 'section', label: general },
            entry('performance'), entry('icon'),
        ];
    } else if (id === 'search') {
        rows = query.trim() ? matches.map(hit => ({
            id: 'hit:' + hit.id, label: hit.displayLabel, kind: 'action', hint: hit.displaySection,
        })) : [...links, 'language'].map(key => ({ ...entry(key), kind: 'action' }));
        if (!rows.length) rows.push({ id: 'empty', kind: 'section', label: lt('search.empty', '没找到这个设置') });
    } else if (picker) {
        rows = picker.options.map(option => ({
            kind: 'option', id: 'pick:' + option.value, label: option.label, value: String(option.value === picker.selected),
            previewMode: id === 'style' ? option.value : undefined,
            image: id === 'style' ? modImage(option.value) : undefined,
        }));
        if (id !== 'language') rows.unshift(more);
        if (id === 'style') rows.unshift({ id: 'segmentation', kind: 'action', label: lt('auto.39c3d975f3', '拆词') });
    } else if (id === 'subtitles') {
        rows = subtitle.rows;
        if (focus && !rows.some(r => r.id === focus)) target = rows.some(r => r.id === 'subtitle-rows') ? 'subtitle-rows' : 'subtitle-hide';
    } else {
        rows = controls.map(({ change, ...row }) => ({ ...row, label: row.label || name(row.id) }));
        if (id !== 'playback') rows.push(more);
    }

    const go = (route: Route, toWeb = false, row?: string) => {
        setNavigation(old => ({ id: route, revision: old.revision + 1, focus: row }));
        setQuery('');
        setAdvanced(toWeb);
        if (toWeb) props.openAdvanced(route);
    };
    const back = () => {
        if (advanced) props.closeAdvanced();
        go(advanced && id !== 'icon' ? id : 'home');
    };
    // Deep links skip the section button that was replaced by the native list.
    // Only replay the remaining path once the original section is actually mounted.
    useEffect(() => {
        if (!advanced || !focus) return;
        const hit = index.get(focus);
        if (!hit) return;
        const handle = requestAnimationFrame(() => {
            const match = searchSettings(hit.label, translate).find(item => item.id === focus);
            if (match) void props.jump({ ...match, path: match.path.slice(1) });
        });
        return () => cancelAnimationFrame(handle);
    }, [advanced, focus, revision]);
    const follow = (hit: LiteSettingEntry) => {
        if (hit.id === 'segmentation') { go('style'); props.split(); return; }
        const route = rootIds[hit.id] ?? parents.get(hit.path[0]?.row ?? '');
        if (!route) { void props.jump(hit); return; }
        const child = hit.path.length ? hit.id : undefined;
        const inCompose = route === 'subtitles' || props.controls[route as Section]?.some(r => r.id === child);
        go(route, route === 'icon' || Boolean(child && !inCompose), child);
    };
    const act = (key: string, value: string) => {
        if (key === 'back') return back();
        if (id === 'search' && key === 'query') { setQuery(value); return; }
        if (!rows.some(row => row.id === key)) return;
        if (key.startsWith('hit:')) {
            const hit = matches.find(r => r.id === key.slice(4));
            if (hit) follow(hit);
        } else if (key === 'close') props.close();
        else if (key === 'hud') props.hud();
        else if (key === 'segmentation') props.split();
        else if (key === 'more') go(id, true);
        else if (key.startsWith('pick:') && picker) {
            const item = picker.options.find(option => option.value === key.slice(5));
            if (item) { picker.select(item.value); go('home'); }
        } else if (id === 'home' || id === 'search') go(key as Route, key === 'icon');
        else if (id === 'subtitles') subtitle.change(key, value);
        else controls.find(r => r.id === key)?.change(value);
    };
    const page = { id, revision, title, rows, focus: target, reduced,
        backdrop: id === 'home' || id === 'style' ? backdrop : undefined };
    const host = useNativeSettings(page, props.blocked || advanced, act);
    useAndroidBack(id !== 'home', back);
    return { ...host, advanced, title, id, back, page, query, act };
}
