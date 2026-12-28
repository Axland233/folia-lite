import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ArrowUpRight, Check, ChevronRight, Copy, Download, GitBranch, Loader2, MessageCircle, RefreshCw, Users, X } from 'lucide-react';
import liteIcon from '../assets/app-icons/lite.png';
import ContributorsWindow from '@/components/contributors/ContributorsWindow';
import { getProjectContributors } from '@/utils/projectContributors';
import { checkForUpdate, copyText, openDownloadPage, openUrl } from '../bridge';
import type { LiteModel } from '../app/useLiteModel';
import { useAndroidBack } from '../app/androidBack';
import { useLiteOverlayClose } from './useLiteOverlayClose';

import { lt, ltp } from '../i18n/liteT';
import { action, note, useNativeRows, type PlayerRow } from './nativeRows';
// src/panel/LiteAboutTab.tsx
// 面板的「关于」页：版本、这个版本的仓库地址、QQ 群号。仓库点图标用系统浏览器打开，
// 群号点一下复制（原生 ClipboardManager，WebView 里也能用）。

declare const __APP_VERSION__: string;

const REPO_URL = 'https://github.com/furry-maimai-fork/folia-lite';
const REPO_LABEL = 'github.com/furry-maimai-fork/folia-lite';
const GROUP_API = 'https://qq.folia-ce.cn/folia/groups';
// 群接口挂掉/超时时的兜底：只写死不会变的群号、群名和容量，8 个群全部列出。
// 实时人数、是否已满不写死；ok:false 时界面只显示“人数未知”。
const FALLBACK_GROUPS: GroupInfo[] = [
    { id: '1050229473', name: '社区交流群①', count: 0, capacity: 2000, full: false, ok: false },
    { id: '1073828003', name: '社区交流群②', count: 0, capacity: 2000, full: false, ok: false },
    { id: '1132120791', name: '社区交流群③', count: 0, capacity: 1000, full: false, ok: false },
    { id: '1006192809', name: '社区交流群④', count: 0, capacity: 1000, full: false, ok: false },
    { id: '210703382', name: '社区交流群⑤', count: 0, capacity: 1000, full: false, ok: false },
    { id: '776858334', name: '社区交流群⑥', count: 0, capacity: 1000, full: false, ok: false },
    { id: '599077081', name: '社区交流群⑦', count: 0, capacity: 1000, full: false, ok: false },
    { id: '1141824231', name: '社区交流群⑧', count: 0, capacity: 500, full: false, ok: false },
];

type GroupInfo = {
    id: string;
    name: string;
    count: number;
    capacity: number;
    remaining?: number;
    capacityLabel?: string;
    full: boolean;
    ok: boolean;
};

const GROUP_THEME_VARS = {
    '--st-fill': 'color-mix(in srgb, var(--text-primary, #fff) 9%, transparent)',
    '--st-accent': 'var(--text-accent, #8ab4ff)',
    '--st-on-accent': 'var(--text-on-accent, #111)',
} as CSSProperties;

function GroupJoinModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { closing, close, reset } = useLiteOverlayClose(onClose);
    useAndroidBack(open, close);
    const [groups, setGroups] = useState<GroupInfo[]>([]);
    const [selectedId, setSelectedId] = useState('');
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (open) reset();
    }, [open, reset]);

    useEffect(() => {
        if (!open) return undefined;
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 12000);
        setLoading(true);
        setFailed(false);
        setCopied(false);
        fetch(`${GROUP_API}${GROUP_API.includes('?') ? '&' : '?'}_=${Date.now()}`, { signal: controller.signal, cache: 'no-store' })
            .then(response => response.ok ? response.json() : Promise.reject(new Error(`HTTP ${response.status}`)))
            .then((data: { ok?: boolean; groups?: GroupInfo[]; recommended?: GroupInfo | null }) => {
                const list = Array.isArray(data?.groups) ? data.groups : [];
                if (!data?.ok || list.length === 0 || !list.some(group => group.ok)) throw new Error('no groups');
                setGroups(list);
                const auto = data.recommended
                    ?? list.find(group => group.ok && !group.full)
                    ?? list.find(group => group.ok)
                    ?? list[0];
                setSelectedId(String(auto?.id ?? list[0].id));
            })
            .catch(() => {
                setFailed(true);
                setGroups(FALLBACK_GROUPS);
                setSelectedId(FALLBACK_GROUPS[0].id);
            })
            .finally(() => {
                window.clearTimeout(timer);
                setLoading(false);
            });
        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [open]);

    useEffect(() => {
        if (!open) return undefined;
        const onKey = (event: KeyboardEvent) => {
            if (event.key === 'Escape') close();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, close]);

    if (!open && !closing) return null;
    const selected = groups.find(group => group.id === selectedId) ?? groups[0];
    const copySelected = () => {
        if (!selected) return;
        copyText(selected.id);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1600);
    };

    return createPortal(
        <div className={`lite-overlay fixed inset-0 z-[260] flex items-end justify-center bg-black/55 p-3 sm:items-center${closing ? ' lite-overlay-out' : ''}`} onClick={close}>
            <div
                className="w-full max-w-[460px] overflow-hidden rounded-3xl bg-[var(--st-surface,#19191c)] text-[var(--st-t1,#fff)] shadow-2xl"
                style={GROUP_THEME_VARS}
                onClick={event => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-4 px-5 pb-2 pt-5">
                    <div>
                        <div className="text-[14px] font-semibold">{lt("auto.37f93489f1", "加 Folia 交流群")}</div>
                        <div className="mt-1 text-[11px] leading-5 text-[color:var(--st-t3)]">{lt("auto.c2e5ca221a", "正在查群人数，优先选靠前的未满群")}</div>
                    </div>
                    <button type="button" onClick={close} className="rounded-full p-1.5 opacity-60 hover:bg-white/10 hover:opacity-100" aria-label={lt("auto.6c14bd7f6f", "关闭")}>
                        <X size={17} />
                    </button>
                </div>
                <div className="max-h-[52vh] overflow-y-auto px-3 pb-2">
                    {loading ? (
                        <div className="flex items-center justify-center gap-2 py-10 text-[12px] text-[color:var(--st-t2)]">
                            <Loader2 size={16} className="animate-spin" />{lt("auto.9a945f439f", "正在查群人数…")}</div>
                    ) : (
                        <>
                            {failed && (
                                <div className="mx-1 mb-2 rounded-xl bg-amber-400/10 px-3 py-2 text-[10px] leading-4 text-amber-200/80">{lt("auto.04dbe1482f", "没查到群人数")}</div>
                            )}
                            <div className="space-y-1.5">
                                {groups.map((group, index) => {
                                    const active = group.id === selected?.id;
                                    return (
                                        <button
                                            key={group.id}
                                            type="button"
                                            onClick={() => setSelectedId(group.id)}
                                            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors ${active ? 'bg-[var(--st-fill,#2a2a2e)]' : 'hover:bg-white/5'}`}
                                        >
                                            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ${active ? 'bg-[var(--st-accent,#8ab4ff)] text-[color:var(--st-on-accent)]' : 'bg-white/10 text-[color:var(--st-t2)]'}`}>
                                                {String(index + 1).padStart(2, '0')}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="truncate text-[12px] font-medium">{group.name || ltp('about.groupName', '群 {{id}}', { id: group.id })}</span>
                                                    {group.full && <span className="shrink-0 rounded bg-red-400/15 px-1.5 py-0.5 text-[9px] text-red-300">{lt("auto.184187e648", "已满")}</span>}
                                                </div>
                                                <div className="mt-0.5 text-[10px] text-[color:var(--st-t3)]">
                                                    {group.id}
                                                    {group.ok ? ` · ${ltp('about.groupMembers', '{{count}}/{{capacity}} 人', { count: group.count, capacity: group.capacity })}` : lt("auto.9ca4ad0cab", "· 人数未知")}
                                                </div>
                                            </div>
                                            {active && <Check size={16} className="shrink-0 text-[var(--st-accent,#8ab4ff)]" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </>
                    )}
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3">
                    <div className="min-w-0 text-[11px] text-[color:var(--st-t3)]">
                        {selected?.ok
                            ? `${selected.capacityLabel ?? (selected.capacity === 2000 ? lt("auto.b22ca77cef", "2000 人群") : lt("auto.3562fdfba0", "1000 人群"))}${ltp('about.groupRemaining', ' · 还差 {{count}} 人满', { count: Math.max(0, selected.capacity - selected.count) })}`
                            : lt("auto.b099152f30", "复制群号后去 QQ 搜着加")}
                    </div>
                    <button
                        type="button"
                        onClick={copySelected}
                        disabled={!selected}
                        className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--st-accent,#8ab4ff)] px-4 py-2 text-[11px] font-medium text-[color:var(--st-on-accent)] disabled:opacity-40"
                    >
                        {copied ? <Check size={14} /> : <Copy size={14} />}
                        {copied ? lt("auto.e381a5763d", "已复制") : lt("auto.f596ae9e05", "复制群号")}
                    </button>
                </div>
            </div>
        </div>,
        document.querySelector('.lite-app') ?? document.body,
    );
}

type Props = {
    model: LiteModel;
};

export default function LiteAboutTab({ model }: Props) {
    const { t } = useTranslation();
    const [groupOpen, setGroupOpen] = useState(false);
    const [contributorsOpen, setContributorsOpen] = useState(false);
    const contributors = getProjectContributors();
    useAndroidBack(contributorsOpen, () => setContributorsOpen(false));
    const version = model.state.version || __APP_VERSION__;
    const geckoBuild = Boolean((model.state as { geckoBuild?: boolean }).geckoBuild);
    const checking = Boolean(model.state.updateChecking);
    const available = Boolean(model.state.updateAvailable);
    const latestVersion = model.state.latestVersion ?? '';
    const updateUrl = model.state.updateUrl ?? '';
    const updateError = model.state.updateError ?? '';
    const ignoredVersion = model.state.ignoredUpdateVersion ?? '';

    // 进「关于」页检查一次；原生自己 5 分钟内不重复请求。
    useEffect(() => {
        checkForUpdate(false);
    }, []);

    const updateHint = checking
        ? lt("auto.36a3492d91", "正在查新版本…")
        : available
            ? `${t('lite.menu.update')} v${latestVersion}`
            : ignoredVersion && latestVersion && ignoredVersion === latestVersion
                ? `${t('lite.menu.skipped')} v${latestVersion}`
                : updateError
                    ? lt("auto.6f3b50e3a0", "检查失败（仓库得是公开的，或者带清单文件）")
                    : lt("auto.e0f88c2982", "已经是最新版了");

    const canDownload = available && Boolean(updateUrl);
    const rows: PlayerRow[] = [
        { id: 'version', kind: 'version', label: 'Folia-Lite', value: version ? 'v' + version : '',
            hint: geckoBuild ? lt('auto.d2e08c7e8e', 'Gecko 内核版') : lt('auto.72d3efd8c5', 'Android 精简版') },
        action('update', canDownload ? lt('auto.1e90fec8d8', '下载新版本') : lt('auto.a6df38586d', '检查更新'),
            canDownload ? 'download' : 'reload', () => canDownload ? openDownloadPage() : checkForUpdate(true), updateHint, checking),
        action('downloads', lt('auto.d1bf0f4018', '下载页'), 'download', () => openDownloadPage(),
            lt('auto.44d7254775', '在应用内下载，自动测线路并安装')),
        action('repo', lt('auto.d59f6e2837', '本版本仓库'), 'branch', () => openUrl(REPO_URL), REPO_LABEL),
    ];
    if (contributors.length) rows.push(action('people', t('help.contributorList'), 'people', () => setContributorsOpen(true)));
    rows.push(action('group', lt('about.joinGroup', '加 QQ 群'), 'chat', () => setGroupOpen(true)),
        note('credits', 'by maimai     AGPL-3.0'));
    const native = useNativeRows('about', t('lite.tab.about'), rows);
    if (native) return <>
        <GroupJoinModal open={groupOpen} onClose={() => setGroupOpen(false)} />
        {contributorsOpen && <ContributorsWindow onClose={() => setContributorsOpen(false)} />}
    </>;
    return (
        <div className="lt-section lt-about">
            <div className="lt-about-title">
                <img src={liteIcon} alt="" width={52} height={52} draggable={false} />
                <div>
                    <h2>Folia-Lite</h2>
                    <div className="lt-about-build">
                        {version && <span>v{version}</span>}
                        <span>{geckoBuild ? lt("auto.d2e08c7e8e", "Gecko 内核版") : lt("auto.72d3efd8c5", "Android 精简版")}</span>
                    </div>
                </div>
                <button type="button" className="lt-small lt-about-update" disabled={checking}
                    onClick={() => canDownload ? openDownloadPage() : checkForUpdate(true)}>
                    {canDownload
                        ? <Download size={16} aria-hidden />
                        : <RefreshCw size={16} aria-hidden className={checking ? 'animate-spin' : ''} />}
                    {canDownload ? lt("auto.1e90fec8d8", "下载新版本") : lt("auto.a6df38586d", "检查更新")}
                </button>
                <small role="status">{updateHint}</small>
            </div>
            <div className="lt-block lt-links lt-entry-list">
                <button type="button" onClick={() => openDownloadPage()}>
                    <Download size={18} aria-hidden />
                    <span>
                        <strong>{lt("auto.d1bf0f4018", "下载页")}</strong>
                        <small>{lt("auto.44d7254775", "在应用内下载，自动测线路并安装")}</small>
                    </span>
                    <ChevronRight size={17} aria-hidden />
                </button>
                <button type="button" onClick={() => openUrl(REPO_URL)}>
                    <GitBranch size={18} aria-hidden />
                    <span><strong>{lt("auto.d59f6e2837", "本版本仓库")}</strong><small>{REPO_LABEL}</small></span>
                    <ArrowUpRight size={17} aria-hidden />
                </button>
                {contributors.length > 0 && (
                    <button type="button" onClick={() => setContributorsOpen(true)}>
                        <Users size={18} aria-hidden />
                        <strong>{t('help.contributorList')}</strong>
                        <ChevronRight size={17} aria-hidden />
                    </button>
                )}
                <button type="button" aria-haspopup="dialog" onClick={() => setGroupOpen(true)}>
                    <MessageCircle size={18} aria-hidden />
                    <strong>{lt("about.joinGroup", "加 QQ 群")}</strong>
                    <ChevronRight size={17} aria-hidden />
                </button>
            </div>
            <footer className="lt-byline"><span>by maimai</span><span>AGPL-3.0</span></footer>
            <GroupJoinModal open={groupOpen} onClose={() => setGroupOpen(false)} />
            {contributorsOpen && <ContributorsWindow onClose={() => setContributorsOpen(false)} />}
        </div>
    );
}
