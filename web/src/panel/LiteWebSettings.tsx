import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    Captions, Check, ChevronLeft, ChevronRight, Clapperboard, Gauge, Image,
    Languages, LayoutGrid, MonitorPlay, MonitorSmartphone, PictureInPicture2, Projector,
    RefreshCw, Search, X, type LucideIcon,
} from 'lucide-react';
import { Row } from '@/components/modal/settings/kit/Row';
import { Slider } from '@/components/modal/settings/kit/Slider';
import { Toggle } from '@/components/modal/settings/kit/Toggle';
import type { SettingRow, SettingsPage } from './nativeSettings';
import './webSettings.css';
import { StyleCover, StyleLayers, foreground as preview, type Backdrop } from './StylePreview';

type Act = (id: string, value: string) => void;
type Props = { page: SettingsPage; act: Act; query: string; back: () => void };

const icons: Record<string, LucideIcon> = {
    language: Languages, search: Search, close: X, background: Image, scene: Clapperboard,
    subtitles: Captions, playback: MonitorPlay, hud: Projector, remote: MonitorSmartphone,
    overlay: PictureInPicture2, sync: RefreshCw, performance: Gauge, icon: LayoutGrid,
};

function Home({ rows, act, backdrop }: { rows: SettingRow[]; act: Act; backdrop?: Backdrop }) {
    const style = rows.find(row => row.kind === 'hero');
    const group = (ids: string[], featured = false) => (
        <div className={featured ? 'ws-featured' : 'ws-list'}>
            {rows.filter(row => ids.includes(row.id)).map(row => {
                if (row.kind === 'section') return <h3 key={row.id}>{row.label}</h3>;
                const Icon = icons[row.id];
                return (
                    <button key={row.id} type="button" className="ws-home-row" onClick={() => act(row.id, '')}>
                        <Icon size={20} strokeWidth={1.75} aria-hidden />
                        <span>{row.label}</span>
                        {row.value && <small>{row.value}</small>}
                        <ChevronRight size={15} aria-hidden />
                    </button>
                );
            })}
        </div>
    );
    return (
        <div className="ws-home">
            <div>
                {style && <StyleCover row={style} act={act} background={backdrop} />}
                {group(['background', 'scene', 'subtitles'], true)}
            </div>
            {group(['devices', 'playback', 'hud', 'remote', 'overlay', 'sync', 'general', 'performance', 'icon'])}
        </div>
    );
}

const mark = <Check className="ws-mark" size={21} strokeWidth={3} aria-hidden />;

function StyleChoices({ rows, act, backdrop }: { rows: SettingRow[]; act: Act; backdrop?: Backdrop }) {
    const [missing, setMissing] = useState<string[]>([]);
    const options = rows.filter(row => row.kind === 'option');
    const hasImage = (row: SettingRow) => preview(row) && !missing.includes(row.id);
    const other = options.filter(row => !hasImage(row));
    return (
        <div className="ws-gallery">
            <div className="ws-actions">
                {rows.filter(row => row.kind === 'action').map(row => (
                    <button type="button" key={row.id} onClick={() => act(row.id, '')}>
                        {row.label}<ChevronRight size={15} aria-hidden />
                    </button>
                ))}
            </div>
            {options.filter(hasImage).map(row => (
                <button key={row.id} className="ws-style" type="button" aria-pressed={row.value === 'true'}
                    onClick={() => act(row.id, '')}>
                    <span>
                        <StyleLayers src={preview(row)} background={backdrop}
                            onError={() => setMissing(ids => [...ids, row.id])} />
                        {row.value === 'true' && mark}
                    </span>
                    {row.label}
                </button>
            ))}
            {other.length > 0 && (
                <div className="ws-unpictured">
                    {other.map(row => <LinkRow key={row.id} row={row} act={act} />)}
                </div>
            )}
        </div>
    );
}

function Caption({ row }: { row: SettingRow }) {
    return <span>{row.label}{row.hint && <small>{row.hint}</small>}</span>;
}

function LinkRow({ row, act }: { row: SettingRow; act: Act }) {
    const option = row.kind === 'option';
    return (
        <button type="button" className="ws-link" aria-pressed={option ? row.value === 'true' : undefined}
            onClick={() => act(row.id, '')}>
            <Caption row={row} />
            {option ? row.value === 'true' && mark : (
                <>
                    {row.value && <small>{row.value}</small>}
                    <ChevronRight size={17} aria-hidden />
                </>
            )}
        </button>
    );
}

function Detail({ page, act }: Pick<Props, 'page' | 'act'>) {
    const [expanded, setExpanded] = useState('');
    function control(row: SettingRow) {
        const change = (value: string) => act(row.id, value);
        const checked = row.value === 'true';
        if (row.kind === 'toggle') {
            return (
                <label className="ws-link">
                    <Caption row={row} />
                    <Toggle checked={checked} onChange={next => change(String(next))} />
                </label>
            );
        }
        if (row.kind === 'slider') {
            return (
                <Row label={row.label} hint={row.hint}>
                    <Slider stacked min={row.min ?? 0} max={row.max ?? 100} step={row.step}
                        value={Number(row.value)} format={value => value + '%'} onChange={next => change(String(next))} />
                </Row>
            );
        }
        if (row.kind !== 'choice') return <LinkRow row={row} act={act} />;
        const options = row.options ?? [];
        if (options.length >= 2 && options.length <= 4 && options.every(item => item.label.length * options.length <= 16)) {
            return (
                <Row label={row.label} hint={row.hint} below={
                    <div className="lt-options" role="group" aria-label={row.label}>
                        {options.map(item => (
                            <button type="button" key={item.id} aria-pressed={item.id === row.value}
                                onClick={() => { if (item.id !== row.value) change(item.id); }}>
                                {item.label}
                            </button>
                        ))}
                    </div>
                } />
            );
        }
        const open = expanded === row.id;
        return (
            <>
                <button type="button" className="ws-link" aria-expanded={open} onClick={() => setExpanded(open ? '' : row.id)}>
                    <Caption row={row} />
                    <small>{options.find(item => item.id === row.value)?.label}</small>
                    <ChevronRight size={17} aria-hidden />
                </button>
                <div className="ws-choices" inert={!open}>
                    <div>
                        {options.map(item => (
                            <button key={item.id} type="button" className="ws-link" aria-pressed={item.id === row.value}
                                onClick={() => { setExpanded(''); change(item.id); }}>
                                <span>{item.label}</span>{item.id === row.value && mark}
                            </button>
                        ))}
                    </div>
                </div>
            </>
        );
    }
    return page.rows.map(row => row.kind === 'section'
        ? <h3 key={row.id}>{row.label}</h3>
        : <div key={row.id} className="ws-control" data-target={row.id === page.focus || undefined}>{control(row)}</div>);
}

export default function LiteWebSettings({ page, act, query, back }: Props) {
    const { t } = useTranslation();
    const list = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const homeTop = useRef(0);
    const home = page.id === 'home';
    const targetPresent = !!page.focus && page.rows.some(row => row.id === page.focus);
    useLayoutEffect(() => {
        const host = list.current;
        if (!host) return;
        const target = host.querySelector<HTMLElement>('[data-target]');
        host.scrollTop = home ? homeTop.current : target?.offsetTop ?? 0;
    }, [home, page.id, page.revision, page.focus, targetPresent, query]);

    return (
        <div className="ws-panel" data-reduced={page.reduced || undefined}>
            {home ? (
                <div className="ws-head ws-main-head">
                    <h2>{page.title}</h2>
                    {page.rows.filter(row => ['language', 'search', 'close'].includes(row.id)).map(row => {
                        const Icon = icons[row.id];
                        return (
                            <button key={row.id} type="button" data-tool={row.id} aria-label={row.label}
                                title={row.value || row.label} onClick={() => act(row.id, '')}>
                                <Icon size={21} strokeWidth={1.75} aria-hidden />
                            </button>
                        );
                    })}
                </div>
            ) : (
                <div className="ws-head">
                    <button type="button" aria-label={t('ui.back')} onClick={back}><ChevronLeft size={21} aria-hidden /></button>
                    {page.id === 'search' ? (
                        <div className="ws-search">
                            <Search size={17} aria-hidden />
                            <input ref={input} autoFocus type="search" value={query} aria-label={page.title} placeholder={page.title}
                                onChange={e => act('query', e.currentTarget.value)}
                                onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur(); }} />
                            {query && (
                                <button type="button" aria-label={t('ui.clear')} onClick={() => { act('query', ''); input.current?.focus(); }}>
                                    <X size={17} aria-hidden />
                                </button>
                            )}
                        </div>
                    ) : <h2>{page.title}</h2>}
                </div>
            )}
            <div key={page.id} className="ws-scroll" ref={list} onScroll={e => { if (home) homeTop.current = e.currentTarget.scrollTop; }}>
                {home ? <Home rows={page.rows} backdrop={page.backdrop} act={act} />
                    : page.id === 'style' ? <StyleChoices rows={page.rows} backdrop={page.backdrop} act={act} />
                        : <Detail page={page} act={act} />}
            </div>
        </div>
    );
}
