import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LyricData } from '@/types';
import LyricFilterSettingsModal from '@/components/modal/LyricFilterSettingsModal';
import { useLyricSettingsStore } from '@/stores/useLyricSettingsStore';
import { setStatusMessage } from '@/stores/useStatusMessageStore';
import { lt } from '../i18n/liteT';

// src/panel/LiteLyricFilterHost.tsx
// 上游的「歌词过滤」窗口（规则 + 制作人员信息策略 + 实时预览）。精简版直接复用：设置里开
// 一行入口，打开后用的就是原版那份规则存储（useLyricSettingsStore）和预览。

type Listener = (open: boolean) => void;
const listeners = new Set<Listener>();

/** 从设置行打开歌词过滤窗口。 */
export const openLiteLyricFilter = () => { listeners.forEach(listener => listener(true)); };

export default function LiteLyricFilterHost({ lyrics, songTitle }: { lyrics: LyricData | null; songTitle?: string | null }) {
    const [open, setOpen] = useState(false);

    useEffect(() => {
        const listener: Listener = value => setOpen(value);
        listeners.add(listener);
        return () => { listeners.delete(listener); };
    }, []);

    const lineRules = useLyricSettingsStore(state => state.lyricLineRules);
    const staffPolicy = useLyricSettingsStore(state => state.lyricStaffPolicy);
    const staffMinDwellSeconds = useLyricSettingsStore(state => state.lyricStaffMinDwellSeconds);
    const staffAbsorbMode = useLyricSettingsStore(state => state.lyricStaffAbsorbMode);
    const staffPattern = useLyricSettingsStore(state => state.lyricStaffPattern);
    const setLineRules = useLyricSettingsStore(state => state.handleSetLyricLineRules);
    const setStaffPolicy = useLyricSettingsStore(state => state.handleSetLyricStaffPolicy);
    const setStaffMinDwellSeconds = useLyricSettingsStore(state => state.handleSetLyricStaffMinDwellSeconds);
    const setStaffAbsorbMode = useLyricSettingsStore(state => state.handleSetLyricStaffAbsorbMode);
    const setStaffPattern = useLyricSettingsStore(state => state.handleSetLyricStaffPattern);

    if (!open) return null;

    return createPortal(
        <LyricFilterSettingsModal
            isOpen={open}
            isDaylight={false}
            currentSongTitle={songTitle ?? null}
            initialRules={lineRules}
            initialStaffPolicy={staffPolicy}
            initialStaffMinDwellSeconds={staffMinDwellSeconds}
            initialStaffAbsorbMode={staffAbsorbMode}
            initialStaffPattern={staffPattern}
            loadPreviewLyrics={async () => lyrics}
            onClose={() => setOpen(false)}
            onSave={async draft => {
                setLineRules(draft.rules);
                setStaffPolicy(draft.staffPolicy);
                setStaffMinDwellSeconds(draft.staffMinDwellSeconds);
                setStaffAbsorbMode(draft.staffAbsorbMode);
                setStaffPattern(draft.staffPattern);
                setStatusMessage({ type: 'success', text: lt('toast.lyricFilterUpdated', '歌词过滤规则已更新') });
                setOpen(false);
            }}
        />,
        document.body,
    );
}
