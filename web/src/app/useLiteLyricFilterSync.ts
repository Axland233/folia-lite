import { useEffect } from 'react';
import { useLyricSettingsStore } from '@/stores/useLyricSettingsStore';
import { setLyricFilter } from '../bridge';

// src/app/useLiteLyricFilterSync.ts
// 歌词过滤在原生做（LyricRepo + LyricFilter），这样播放页、悬浮窗、锁屏、联动拿到的是同一份
// 过滤后的歌词。网页这边只负责把设置里的规则推过去；规则一变原生就重新过滤并广播版本号。

export function useLiteLyricFilterSync(): void {
    const rules = useLyricSettingsStore(state => state.lyricLineRules);
    const staffPolicy = useLyricSettingsStore(state => state.lyricStaffPolicy);
    const staffMinDwellSeconds = useLyricSettingsStore(state => state.lyricStaffMinDwellSeconds);
    const staffAbsorbMode = useLyricSettingsStore(state => state.lyricStaffAbsorbMode);
    const staffPattern = useLyricSettingsStore(state => state.lyricStaffPattern);

    useEffect(() => {
        const payload = {
            rules: rules.map(rule => ({ shape: rule.shape, words: rule.text, on: rule.on })),
            staffPolicy,
            staffMinDwellSeconds,
            staffAbsorbMode,
            staffPattern,
        };
        setLyricFilter(JSON.stringify(payload));
    }, [rules, staffPolicy, staffMinDwellSeconds, staffAbsorbMode, staffPattern]);
}
