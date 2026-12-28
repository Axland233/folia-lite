import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ListMusic, Music2, Shuffle } from 'lucide-react';
import type { LiteModel } from '../app/useLiteModel';
import { selectQueueItem, shuffleFoliaQueue } from '../bridge';
import { isLanControlLinked } from '../app/lanSync';
import { action, note, useNativeRows, type PlayerRow } from './nativeRows';

import { lt } from '../i18n/liteT';
// src/panel/LiteQueueTab.tsx
// 播放队列页签：数据来自 Kotlin 的 PlaybackQueue，点歌交给原生逐格切换和落点校验。
// 专属遥控器模式下，队列由 Folia 的真实队列提供，「打乱」也直接下发给它。
export default function LiteQueueTab({ model }: { model: LiteModel }) {
    const entries = model.state.queue?.entries ?? [];
    // 专属遥控器（本机 Folia）和控制端（连接被控端）都有「真实队列」，都能直接下发给对方打乱。
    // 被控端模式下本机就是数据源，不能被旧的「外部源」逻辑接管。
    const exclusive = model.state.folia?.exclusive === true || isLanControlLinked(model.state.lan);
    // 打乱是跨进程动作，队列要几百毫秒才回来：这段时间里把按钮按住，
    // 免得连点几次把队列打乱三遍。
    const [shuffling, setShuffling] = useState(false);
    useEffect(() => {
        if (!shuffling) return undefined;
        const timer = setTimeout(() => setShuffling(false), 1200);
        return () => clearTimeout(timer);
    }, [shuffling]);

    const { t } = useTranslation();
    const cursor = model.state.queue?.cursor ?? -1;
    // The remote cursor is authoritative, even with duplicate tracks.
    const current = cursor >= 0 && cursor < entries.length
        ? cursor : entries.findIndex(entry => entry.key === model.song?.id);

    const rows: PlayerRow[] = [];
    if (exclusive && entries.length > 1) rows.push(action('shuffle',
        shuffling ? lt('auto.501e0fb072', '正在打乱…') : lt('auto.ccd6892021', '打乱'),
        'shuffle', () => { setShuffling(true); shuffleFoliaQueue(); }, undefined, shuffling));
    if (!entries.length) rows.push({ id: 'empty', kind: 'empty', icon: 'queue', label: lt('auto.1afb4f8666', '播放队列里还没有歌') });
    entries.forEach((entry, index) => {
        const active = current === index;
        rows.push({
            id: index + '/' + entry.key, kind: 'queue', image: entry.cover,
            label: entry.title || lt('settings.unknownSong', '未知歌曲'), hint: entry.artist || '',
            value: String(index + 1), tag: active ? lt('auto.99854c7cb9', '正在播放') : '',
            run: () => { if (!active) selectQueueItem(entry.key); },
        });
    });
    if (model.state.queue?.error) rows.push(note('error', model.state.queue.error));
    const native = useNativeRows('queue', t('lite.menu.queue'), rows, {
        counter: (current >= 0 ? (current + 1) + ' / ' : '') + entries.length,
    });
    if (native) return null;
    return (
        <div className="lt-section lt-queue">
            <div className="lt-heading">
                <h2>{t('lite.menu.queue')}</h2>
                <span className="lt-count">
                    {current >= 0 && <><b>{current + 1}</b> / </>}
                    {entries.length}
                </span>
                {exclusive && entries.length > 1 && (
                    <button
                        type="button" disabled={shuffling} aria-busy={shuffling} className="lt-small"
                        onClick={() => { setShuffling(true); shuffleFoliaQueue(); }}
                    >
                        <Shuffle aria-hidden size={16} />
                        {shuffling ? lt("auto.501e0fb072", "正在打乱…") : lt("auto.ccd6892021", "打乱")}
                    </button>
                )}
            </div>
            {entries.length ? (
                <ol className="lt-queue-list">
                    {entries.map((entry, index) => {
                        const active = current === index;
                        return (
                            <li key={`${entry.key}-${index}`}>
                                <button
                                    type="button" aria-current={active ? 'true' : undefined}
                                    onClick={() => { if (!active) selectQueueItem(entry.key); }}
                                >
                                    <span className="lt-queue-art">
                                        {entry.cover
                                            ? <img src={entry.cover} alt="" loading="lazy" decoding="async" />
                                            : <Music2 aria-hidden size={17} />}
                                    </span>
                                    <span className="lt-queue-info">
                                        <strong>{entry.title || lt('settings.unknownSong', '未知歌曲')}</strong>
                                        {(active || entry.artist) && (
                                            <span className="lt-queue-meta">
                                                {active && <span className="lt-playing">{lt("auto.99854c7cb9", "正在播放")}</span>}
                                                {entry.artist && <span>{entry.artist}</span>}
                                            </span>
                                        )}
                                    </span>
                                    <span className="lt-queue-no">{index + 1}</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
            ) : (
                <div className="lt-empty" role="status">
                    <ListMusic size={28} aria-hidden />
                    {lt("auto.1afb4f8666", "播放队列里还没有歌")}
                </div>
            )}
            {model.state.queue?.error && <div role="status" className="lt-warning">{model.state.queue.error}</div>}
        </div>
    );
}
