import React from 'react';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Theme } from '@/types';
import { type SubtitleField, useSubtitleForm } from './useSubtitleControls';
import { Reveal, Row, Segmented, Select, Toggle } from '@/components/modal/settings/kit';
import { GROUP_CARD_CLASS } from '@/components/modal/settings/kit/Group';
import { settingsTokens } from '@/components/modal/settings/kit/kitTheme';
import { kitMotionTokens, useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import { percent, SliderRow } from '@/components/visualizer/panelRows';

type Props = { isDaylight: boolean; theme: Theme; onOpenMoreSettings: () => void };

const renderField = (field: SubtitleField) => {
    const { id, label, hint } = field;
    if (field.kind === 'slider') {
        return <SliderRow key={id} label={label} value={field.value} min={field.min} max={field.max} step={field.step} format={percent} onChange={field.change} />;
    }
    if (field.kind === 'toggle') {
        return (
            <Row key={id} label={label} note={hint}>
                <Toggle checked={field.value} onChange={field.change} />
            </Row>
        );
    }
    const Picker = field.segmented ? Segmented : Select;
    return (
        <Row key={id} sub={field.sub} label={label} note={hint}>
            <Picker value={field.value} options={field.options} onChange={field.change} />
        </Row>
    );
};

/** 原版字幕设置页的 Lite 版：布局、配色、控件全部沿用 settings kit。 */
export default function LiteSubtitleSurface({ isDaylight, theme, onOpenMoreSettings }: Props) {
    const { t } = useTranslation();
    const reducedMotion = useKitReducedMotion();
    const subtitles = useSubtitleForm();
    return (
        <div
            className="st-window flex h-full justify-center overflow-y-auto px-4 py-6 text-[color:var(--st-t1)]"
            style={{ ...settingsTokens(isDaylight, theme), ...kitMotionTokens(reducedMotion) }}
            data-testid="subtitle-settings-surface"
        >
            <div className="w-full max-w-lg self-start">
                <div className={GROUP_CARD_CLASS}>
                    {renderField(subtitles.hide)}
                    <Reveal when={!subtitles.hide.value}>
                        {subtitles.overlay.map(renderField)}
                    </Reveal>
                    {subtitles.common.map(renderField)}
                </div>
                <div className="mt-2 flex justify-end">
                    <button type="button" onClick={onOpenMoreSettings} className="st-t-fast inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-xs text-[color:var(--st-t3)] transition-colors hover:text-[color:var(--st-t1)]">
                        {t('commandPalette.subtitleSettingsMore')}
                        <ChevronRight size={14} />
                    </button>
                </div>
            </div>
        </div>
    );
}
