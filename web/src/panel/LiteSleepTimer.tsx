import { useTranslation } from 'react-i18next';
import LiteQuickSheet from './LiteQuickSheet';
import { useShallow } from 'zustand/react/shallow';
import SleepTimerControl from '@/components/command-palette/SleepTimerControl';
import { selectSleepTimerSnapshot, useSleepTimerStore } from '@/stores/useSleepTimerStore';
import type { Theme } from '@/types';

import { lt } from '../i18n/liteT';
// src/panel/LiteSleepTimer.tsx
// 胶囊快捷行的「睡眠定时」按钮打开的原版面板：时长输入、开关和倒计时都在原版 SleepTimerControl 里。
// 到点由 LiteApp 里的 useSleepTimer 调原生 pause；外部播放器只能暂停，不能关掉别的 App。

type Props = {
    theme: Theme;
    onClose: () => void;
};

export default function LiteSleepTimer({ theme, onClose }: Props) {
    const { t } = useTranslation();
    const sleep = useSleepTimerStore(useShallow(selectSleepTimerSnapshot));

    return (
        <LiteQuickSheet
            id="sleep-timer-panel" theme={theme} onClose={onClose}
            dialogLabel={t('commandPalette.sleepTimerTitle')}
            closeLabel={lt("auto.7955b3ee1b", "关掉睡眠定时")}
        >
            <div className="lt-sheet-body">
                <SleepTimerControl
                    isDaylight={false}
                    theme={theme}
                    enabled={sleep.sleepTimerEnabled}
                    hours={sleep.sleepTimerHours}
                    minutes={sleep.sleepTimerMinutes}
                    deadlineMs={sleep.sleepTimerDeadlineMs}
                    queryFeedback={null}
                    onEnabledChange={sleep.handleToggleSleepTimer}
                    onHoursChange={sleep.handleSetSleepTimerHours}
                    onMinutesChange={sleep.handleSetSleepTimerMinutes}
                />
            </div>
        </LiteQuickSheet>
    );
}
