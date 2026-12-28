import type { Theme } from '@/types';
import LiteQuickSheet from './LiteQuickSheet';
import LiteSubtitleSurface from './LiteSubtitleSurface';
import { lt } from '../i18n/liteT';

type Props = { theme: Theme; onClose: () => void };

export default function LiteSubtitleSettings({ theme, onClose }: Props) {
    return (
        <LiteQuickSheet
            id="subtitle-settings-panel" theme={theme}
            title={lt("auto.140a1e618f", "字幕设置")}
            closeLabel={lt("auto.694dbd9ec6", "关掉字幕设置")} onClose={onClose}
        >
            <div className="lite-subtitle-settings lt-sheet-body">
                <LiteSubtitleSurface isDaylight={false} theme={theme} onOpenMoreSettings={onClose} />
            </div>
        </LiteQuickSheet>
    );
}
