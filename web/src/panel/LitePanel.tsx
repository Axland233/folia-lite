import React, { useContext, useState } from 'react';
import { NativePlayerContext, useNativeSurface } from './nativePlayer';
import { ArrowUpRight, Boxes, Copy, FileText, Image as Cover, Info, ListMusic, Music2, Settings, Sparkles, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import LiteMenuShell from './LiteMenuShell';
import { getSizedCoverUrl } from '@/utils/coverUrl';
import { getProviderSongMetadata, getProviderSongPageUrl } from '@/services/onlineMusic/songMetadata';
import { copyText } from '@/utils/system/clipboard';
import { isPrimaryModifierPressed } from '@/utils/platform';
import { setStatusMessage } from '@/stores/useStatusMessageStore';
import { openUrl } from '../bridge';
import type { LiteModel } from '../app/useLiteModel';
import LiteSettingsTab from './LiteSettingsTab';
import LiteLyricsTab from './LiteLyricsTab';
import LiteAboutTab from './LiteAboutTab';
import LiteAiTab from './LiteAiTab';
import { useAndroidBack } from '../app/androidBack';
import LiteModsTab from './LiteModsTab';
import LiteQueueTab from './LiteQueueTab';
import LiteErrorBoundary from './LiteErrorBoundary';
import { lt } from '../i18n/liteT';

export type LitePanelTab = 'cover' | 'ai' | 'settings' | 'lyrics' | 'queue' | 'about' | 'mods';

type Props = {
    model: LiteModel;
    isOpen: boolean;
    settingsCovered?: boolean;
    onToggle: () => void;
    /** 「设置」页里的 HUD 投影入口。 */
    onStartHud: () => void;
    /** 「设置」页里的睡眠定时完整设置入口。 */
    onOpenSleepTimer: () => void;
    onClosePanel: () => void;
    hidePanelHandle?: boolean;
};

export default function LitePanel({ model, isOpen, onToggle, onStartHud, onOpenSleepTimer, onClosePanel, hidePanelHandle = false, settingsCovered = false }: Props) {
    const { t } = useTranslation();
    useAndroidBack(isOpen, onClosePanel);
    const [tab, setTab] = useState<LitePanelTab>('cover');
    const isCover = tab === 'cover';
    const showTrack = Boolean(model.song) && (tab === 'ai' || tab === 'lyrics');

    const tabs = [
        { id: 'cover' as const, label: t('lite.tab.cover'), icon: Cover },
        { id: 'ai' as const, label: 'AI', icon: Sparkles },
        { id: 'settings' as const, label: t('lite.tab.settings'), icon: Settings },
        { id: 'lyrics' as const, label: t('lite.tab.lyrics'), icon: FileText },
        { id: 'queue' as const, label: t('lite.tab.queue'), icon: ListMusic },
        { id: 'mods' as const, label: t('lite.tab.mods'), icon: Boxes },
        { id: 'about' as const, label: t('lite.tab.about'), icon: Info },
    ];

    const [failedCover, setFailedCover] = useState<string | null>(null);
    const art = isOpen && (isCover || showTrack) && model.coverUrl ? getSizedCoverUrl(model.coverUrl, 768) : null;
    const hasArt = Boolean(art && failedCover !== art);
    const metadata = isOpen && (isCover || showTrack) && model.song ? getProviderSongMetadata(model.song) : null;
    const artists = metadata?.artists.map(artist => artist.name).filter(Boolean) ?? [];
    const album = metadata?.album?.name;
    const songTitle = model.song?.name || t('ui.noTrack');
    const copyCredits = (event?: React.MouseEvent<HTMLButtonElement>) => {
        if (!model.song) return;
        const url = getProviderSongPageUrl(model.song);
        if (event && isPrimaryModifierPressed(event) && url) {
            openUrl(url);
            return;
        }
        const credits = [model.song.name, artists.join(', '), album].filter(Boolean).join(' - ');
        const text = [credits, url].filter(Boolean).join('\n');
        if (!text) return;
        void copyText(text).then(
            () => setStatusMessage({ type: 'success', text: t('status.copiedSongInfo') }),
            () => setStatusMessage({ type: 'error', text: t('status.copyFailed') }),
        );
    };
    const native = useContext(NativePlayerContext);
    useNativeSurface('menu', 'panel', {
        open: isOpen, tab, tabs: tabs.map(({ id, label }) => ({ id, label })),
        hideHandle: hidePanelHandle, title: songTitle, artist: artists.join(' / ') || model.artist,
        album, copy: t('mods.view.copy'), close: lt('auto.6c14bd7f6f', '关闭'), openLabel: t('lite.menu.open'),
    }, (id, value) => {
        if (id === 'toggle' && !hidePanelHandle) return onToggle();
        if (!isOpen) return;
        if (id === 'close') onClosePanel();
        if (id === 'copy') copyCredits();
        if (id === 'tab') {
            const next = tabs.find(item => item.id === value);
            if (next) setTab(next.id);
        }
    });
    const artwork = (
        <span data-ponder-panel-artwork="" className="lt-cover">
            {art && failedCover !== art ? (
                <img src={art} alt="" draggable={false} decoding="async" onError={() => setFailedCover(art)} />
            ) : <Music2 aria-hidden size={isCover ? 36 : 19} />}
        </span>
    );
    const header = (
        <div className="lite-panel-header">
            {isCover ? (
                <div className="lt-now" data-no-art={!hasArt || undefined}>
                    {artwork}
                    <div className="lt-credits">
                        <h2>{model.song ? (
                            <button type="button" className="lt-copy-song" onClick={copyCredits} title={t('mods.view.copy')}>
                                <span>{songTitle}</span>
                                <Copy size={18} aria-label={t('mods.view.copy')} />
                            </button>
                        ) : songTitle}</h2>
                        {artists.length > 0 && <p>{artists.join(' / ')}</p>}
                        {album && <p className="lt-album">{album}</p>}
                    </div>
                </div>
            ) : showTrack && (
                <button type="button" className="lt-current" onClick={() => setTab('cover')}>
                    {artwork}
                    <span className="lt-current-label">
                        <strong>{songTitle}</strong>
                        {artists.length > 0 && <span>{artists.join(' / ')}</span>}
                    </span>
                    <ArrowUpRight aria-hidden size={17} />
                </button>
            )}
            <button type="button" className="lite-panel-close" aria-label={lt('auto.6c14bd7f6f', '关闭')} onClick={onClosePanel}>
                <X size={18} />
            </button>
        </div>
    );

    return (
        <div data-current-track={showTrack || undefined} data-full-art={(isCover && hasArt) || undefined}
            style={native && !native.webPanel ? { display: 'none' } : undefined}
            className={`lite-panel lite-ui-zoom lite-panel--${tab}${isOpen ? ' lite-panel--open' : ''}`}>
            <LiteMenuShell
                open={isOpen} hideHandle={hidePanelHandle} onToggle={onToggle} theme={model.theme}
                header={header} tab={tab} tabs={tabs} select={setTab}
            >
                {tab === 'ai' && <LiteAiTab controller={model.themeController} model={model} />}
                {tab === 'settings' && (
                    <LiteErrorBoundary>
                        <LiteSettingsTab
                            model={model}
                            covered={!isOpen || settingsCovered}
                            onStartHud={onStartHud}
                            onOpenSleepTimer={onOpenSleepTimer}
                            onClosePanel={onClosePanel}
                        />
                    </LiteErrorBoundary>
                )}
                {tab === 'lyrics' && <LiteLyricsTab model={model} />}
                {tab === 'queue' && <LiteQueueTab model={model} />}
                {tab === 'about' && <LiteAboutTab model={model} />}
                {tab === 'mods' && <LiteModsTab theme={model.theme} />}
            </LiteMenuShell>
        </div>
    );
}
