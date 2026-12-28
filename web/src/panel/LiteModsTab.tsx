import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Boxes, ChevronRight, FolderTree, Loader2, Store, Upload } from 'lucide-react';
import { fetchModMarketCatalogAsync, installMarketMod, listMods, modsPath, pickModZip, removeMod, setModEnabled, type InstalledMod, type ModInstallProgress } from '../bridge';
import { getLiteModRegistrations, loadLiteMods } from '../app/liteMods';
import LiteModMarket, { InstallProgressBar, isNewerVersion, type MarketMod } from './LiteModMarket';
import LiteFileManager from './LiteFileManager';
import { LiteCollapse } from './LiteCollapse';

import type { Theme } from '@/types';
import { lt, ltp } from '../i18n/liteT';
import { action, check, note, useNativeRows, type PlayerRow } from './nativeRows';
/** 模组页只显示已安装模组；市场是单独页面。 */
export default function LiteModsTab({ theme }: { theme?: Theme }) {
    const [installed, setInstalled] = useState<InstalledMod[]>(listMods);
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [marketOpen, setMarketOpen] = useState(false);
    const [fileManagerOpen, setFileManagerOpen] = useState(false);
    const [importing, setImporting] = useState(false);
    const [notice, setNotice] = useState('');
    const [registrations, setRegistrations] = useState(getLiteModRegistrations);
    const [path] = useState(modsPath);
    const [updates, setUpdates] = useState<Record<string, MarketMod>>({});
    const [updatingId, setUpdatingId] = useState('');
    const [updateProgress, setUpdateProgress] = useState<ModInstallProgress | null>(null);
    const updateCheckSeq = useRef(0);

    const syncRegistrations = async (force = false) => {
        // 只是打开模组页时不用重载模组；重载会重跑模组注册，打断正在播放的模组动画。
        await loadLiteMods(force);
        setRegistrations(getLiteModRegistrations());
    };

    const refresh = (force = false) => {
        setInstalled(listMods());
        return syncRegistrations(force);
    };

    /** 页面打开时顺手在后台比一遍市场里的最新版：有更新就在列表上高亮，不用先点进市场。 */
    const checkUpdates = async () => {
        const seq = ++updateCheckSeq.current;
        const answer = await fetchModMarketCatalogAsync();
        if (seq !== updateCheckSeq.current || !answer.ok) return;
        try {
            const parsed = JSON.parse(answer.body) as { mods?: MarketMod[] };
            const latestById = new Map((parsed.mods ?? []).map(item => [item.id, item]));
            const found: Record<string, MarketMod> = {};
            for (const mod of listMods()) {
                const latest = latestById.get(mod.id);
                if (latest && isNewerVersion(latest.version, mod.version)) found[mod.id] = latest;
            }
            setUpdates(found);
        } catch {
            // 市场数据坏了就保持现状，不影响模组页本身。
        }
    };

    useEffect(() => {
        void syncRegistrations();
        void checkUpdates();
        return () => {
            // 关掉模组页后，还在路上的后台目录请求回来也不用再更新状态。
            updateCheckSeq.current += 1;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const updateMod = async (mod: MarketMod) => {
        if (!mod.download || updatingId) return;
        setUpdatingId(mod.id);
        setUpdates(previous => {
            const next = { ...previous };
            delete next[mod.id];
            return next;
        });
        setNotice(ltp('modMarket.updatingTo', '正在更新 {{name}} 到 v{{version}}…', { name: mod.name, version: mod.version }));
        setUpdateProgress({ phase: 'download', received: 0, total: mod.download.size ?? undefined });
        const result = await installMarketMod(mod.download.url, mod.download.sha256, progress => {
            setUpdateProgress(previous => ({
                ...previous,
                ...progress,
                total: progress.total ?? previous?.total,
            }));
        });
        setUpdatingId('');
        setUpdateProgress(null);
        setNotice(result.ok
            ? ltp('modMarket.updatedTo', '已更新到 v{{version}}', { version: mod.version })
            : (result.error || lt('modMarket.updateFailed', '更新失败')));
        await refresh(true);
        void checkUpdates();
    };

    // 开始下载时 updates 会移除对应条目，保留正在更新的行以显示进度。
    const shownInstalled = installed.filter(mod => !mod.hasMain || mod.id === updatingId || Boolean(updates[mod.id]));
    const updateCount = Object.keys(updates).length;

    const importZip = async () => {
        setImporting(true);
        try {
            await pickModZip();
            await refresh(true);
            setNotice(lt("auto.425516b373", "导入成功"));
            void checkUpdates();
        } catch (error) {
            setNotice(error instanceof Error ? error.message : lt("auto.a01a8d5393", "导入失败"));
        } finally {
            setImporting(false);
        }
    };
    const uninstall = (id: string) => {
        removeMod(id);
        setExpandedId(null);
        void refresh(true);
        setUpdates(previous => {
            const next = { ...previous };
            delete next[id];
            return next;
        });
        setNotice(lt("auto.c2ad33781c", "已卸载"));
    };

    const rows: PlayerRow[] = [
        action('market', lt('auto.b068ec5449', '模组市场'), 'market', () => setMarketOpen(true),
            updateCount ? ltp('modMarket.updatesAvailable', '{{count}} 个模组有更新', { count: updateCount }) : ''),
        action('files', lt('auto.3f2244c98f', '文件管理'), 'folder', () => setFileManagerOpen(true)),
        action('import', importing ? lt('auto.de56a0bf71', '正在导入…') : lt('auto.1838167ae8', '导入 zip'),
            'upload', () => void importZip(), undefined, importing),
        { id: 'installed', kind: 'section', label: lt('auto.fb98f1331b', '已装模组') },
    ];
    if (notice) rows.push(note('notice', notice));
    if (!shownInstalled.length) rows.push({ id: 'empty', kind: 'empty', label: lt('auto.0e95bbf746', '还没装模组'), icon: 'mods' });
    for (const mod of shownInstalled) {
        const latest = updates[mod.id];
        const updating = updatingId === mod.id;
        const expanded = expandedId === mod.id;
        rows.push(check('enable/' + mod.id, mod.name || mod.id, mod.enabled !== false,
            next => { setModEnabled(mod.id, next); void refresh(true); }, (mod.author || mod.id) + '  v' + mod.version));
        rows.push(action('details/' + mod.id, mod.id, 'mods', () => setExpandedId(expanded ? null : mod.id),
            expanded ? mod.description : undefined));
        if (latest || updating) {
            const progress = updating && updateProgress?.total && updateProgress.received !== undefined
                ? Math.floor(100 * updateProgress.received / updateProgress.total) + '%' : '';
            rows.push(action('update/' + mod.id, updating ? lt('modMarket.updating', '更新中…') : lt('modMarket.update', '更新'),
                'download', () => { if (latest?.download) void updateMod(latest); },
                updating ? progress : lt('modMarket.updateAvailable', '可更新') + ' v' + latest?.version, !!updatingId || !latest?.download));
        }
        if (expanded) rows.push({ ...action('remove/' + mod.id, lt('auto.200cf1550d', '卸载'), 'remove',
            () => uninstall(mod.id), undefined, updating), kind: 'danger' });
    }
    rows.push(note('active', lt('auto.21c257d744', '已启用歌词动画') + ' ' + registrations.filter(item => item.kind === 'visualizer').length
        + ' ' + lt('auto.7aa383b53f', '/ 背景') + ' ' + registrations.filter(item => item.kind === 'background').length));
    if (path) rows.push(note('path', path));
    const native = useNativeRows('mods', lt('tab.mods', '模组'), rows);
    if (native) return <>
        {marketOpen && createPortal(<LiteModMarket theme={theme} onClose={() => {
            setMarketOpen(false); void refresh(); void checkUpdates();
        }} />, document.body)}
        {fileManagerOpen && createPortal(<LiteFileManager onClose={() => {
            setFileManagerOpen(false); void refresh(true); void checkUpdates();
        }} />, document.body)}
    </>;
    return (
        <div className="lt-section lt-mods">
            <div className="lt-heading">
                <h2>{lt("tab.mods", "模组")}</h2>
                <button type="button" className="lt-small" onClick={() => setFileManagerOpen(true)}>
                    <FolderTree aria-hidden size={16} />{lt("auto.3f2244c98f", "文件管理")}
                </button>
            </div>
            <button type="button" className="lt-mod-market" onClick={() => setMarketOpen(true)}>
                <Store aria-hidden size={25} />
                <span>
                    {lt("auto.b068ec5449", "模组市场")}
                    {updateCount > 0 && (
                        <small>{ltp('modMarket.updatesAvailable', '{{count}} 个模组有更新', { count: updateCount })}</small>
                    )}
                </span>
                <ChevronRight aria-hidden size={19} />
            </button>
            <div className="lt-mod-library">
                <h3>{lt("auto.fb98f1331b", "已装模组")}</h3>
                <button type="button" className="lt-small" disabled={importing} aria-busy={importing} onClick={() => void importZip()}>
                    {importing ? <Loader2 aria-hidden size={16} className="animate-spin" /> : <Upload aria-hidden size={16} />}
                    {importing ? lt("auto.de56a0bf71", "正在导入…") : lt("auto.1838167ae8", "导入 zip")}
                </button>
            </div>
            {notice && <div className="lt-note" role="status">{notice}</div>}
            {shownInstalled.length === 0 ? (
                <div className="lt-empty"><Boxes aria-hidden size={29} />{lt("auto.0e95bbf746", "还没装模组")}</div>
            ) : (
                <div className="lt-block">
                    {shownInstalled.map(mod => {
                        const latest = updates[mod.id];
                        const updating = updatingId === mod.id;
                        const expanded = expandedId === mod.id;
                        return (
                            <article key={mod.id} className="lt-mod">
                                <div className="lt-mod-title">
                                    <button type="button" className="lt-mod-summary" aria-expanded={expanded}
                                        onClick={() => setExpandedId(expanded ? null : mod.id)}>
                                        <span>
                                            <strong>{mod.name || mod.id}</strong>
                                            <span className="lt-mod-byline"><span>{mod.author || mod.id}</span><span>v{mod.version}</span></span>
                                        </span>
                                        <ChevronRight aria-hidden size={16} />
                                    </button>
                                    <button type="button" role="switch" aria-label={mod.name || mod.id}
                                        aria-checked={mod.enabled !== false} className="lt-switch"
                                        onClick={() => { setModEnabled(mod.id, mod.enabled === false); void refresh(true); }}>
                                        <span />
                                    </button>
                                </div>
                                {latest && (
                                    <div className="lt-mod-tools">
                                        <span>{lt('modMarket.updateAvailable', '可更新')} v{latest.version}</span>
                                        {latest.download && (
                                            <button type="button" disabled={Boolean(updatingId)}
                                                onClick={() => void updateMod(latest)} className="lt-small">
                                                {updating ? lt('modMarket.updating', '更新中…') : lt('modMarket.update', '更新')}
                                            </button>
                                        )}
                                    </div>
                                )}
                                {updating && updateProgress && <InstallProgressBar progress={updateProgress} />}
                                <LiteCollapse open={expanded}>
                                    {mod.description && <p className="lt-mod-description">{mod.description}</p>}
                                    <button type="button" className="lt-uninstall" disabled={updating}
                                        onClick={() => uninstall(mod.id)}>{lt("auto.200cf1550d", "卸载")}</button>
                                </LiteCollapse>
                            </article>
                        );
                    })}
                </div>
            )}
            <div className="lt-note lt-mod-info">
                <span>{lt("auto.21c257d744", "已启用歌词动画")} {registrations.filter(item => item.kind === 'visualizer').length} </span>
                <span>{lt("auto.7aa383b53f", "/ 背景")} {registrations.filter(item => item.kind === 'background').length}</span>
                <p className="lt-mod-path" title={path}>{path || lt('settings.modDirectory', '模组目录')}</p>
            </div>
            {marketOpen && createPortal(
                <LiteModMarket theme={theme} onClose={() => { setMarketOpen(false); void refresh(); void checkUpdates(); }} />,
                document.body,
            )}
            {fileManagerOpen && createPortal(
                <LiteFileManager onClose={() => { setFileManagerOpen(false); void refresh(true); void checkUpdates(); }} />,
                document.body,
            )}
        </div>
    );
}
