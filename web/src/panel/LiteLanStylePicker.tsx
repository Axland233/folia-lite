import { useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { Check, Palette, RotateCcw, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { VisualizerBackgroundMode, VisualizerMode } from '@/types';
import ModeStepperRow from '@/components/panelTab/controls/ModeStepperRow';
import { drawLyricStyleChoiceGlyph, drawRandomPoolChoice } from '@/components/visualizer/random/lyricStyleChoices';
import { BackgroundModeGlyph } from '@/components/visualizer/modeGlyphs';
import { QuickControlChip } from '@/components/shared/QuickControlChip';
import { resetLanStyle, setLanBackground, setLanIntensity, setLanStyle, type LanStyleItem, type LanStyles } from '../bridge';
import { useAndroidBack } from '../app/androidBack';

// src/panel/LiteLanStylePicker.tsx
// 电脑版联动：把电脑上所有歌词样式/背景列出来，点一下就让电脑切过去。
// 列表、当前项和动画强度都来自模组（folium.visualizer.*），手机只负责显示和发命令。
// 行本身直接复用电脑播放页「外观」区的 ModeStepperRow：同样的箭头、当前项、下拉选择器、
// 动画强度胶囊和「更多设置」位置，不再另画一套。格子里的图用样式字形（drawRandomPoolChoice），
// 因为电脑上那个样式的实时预览在这个进程里画不出来。

type Props = {
    styles: LanStyles;
    onClose: () => void;
};

const INTENSITIES: { value: 'calm' | 'normal' | 'chaotic'; labelKey: string }[] = [
    { value: 'calm', labelKey: 'animation.calm' },
    { value: 'normal', labelKey: 'animation.normal' },
    { value: 'chaotic', labelKey: 'animation.chaotic' },
];

/** ModeStepperRow 的 ‹ › 只在列表里按顺序走，和电脑那一行一致。 */
const stepId = (items: { id: string }[], current: string, direction: -1 | 1): string | null => {
    if (items.length < 2) return null;
    const index = items.findIndex(item => item.id === current);
    const next = ((index < 0 ? 0 : index) + direction + items.length) % items.length;
    return items[next]?.id ?? null;
};

/** 点开行后展开的全部选项：名字 + 当前项打勾，模组样式带徽标。 */
const StyleGrid = ({
    items,
    current,
    onPick,
}: {
    items: LanStyleItem[];
    current: string;
    onPick: (id: string) => void;
}) => (
    <div className="mt-1 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-black/20 p-2">
        {items.map(item => {
            const active = item.id === current;
            return (
                <button
                    key={item.id}
                    type="button"
                    onClick={() => onPick(item.id)}
                    className={`flex min-h-10 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[12px] ${
                        active ? 'border-white/40 bg-white/15' : 'border-white/10 bg-white/5'
                    }`}
                >
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {item.kind === 'mod' && (
                        <span className="shrink-0 rounded bg-white/10 px-1 text-[9px] text-white/50">模组</span>
                    )}
                    {active && <Check size={13} className="shrink-0 text-white/80" />}
                </button>
            );
        })}
    </div>
);

export default function LiteLanStylePicker({ styles, onClose }: Props) {
    useAndroidBack(true, onClose);
    const { t } = useTranslation();
    const [openList, setOpenList] = useState<'mode' | 'background' | null>(null);
    const intensity = styles.intensity || 'normal';
    const intensityLabel = INTENSITIES.find(item => item.value === intensity)?.labelKey ?? 'animation.normal';
    const modeOptions = styles.modes.map(item => ({ value: item.id as VisualizerMode, label: item.label }));
    const backgroundOptions = styles.backgrounds.map(item => ({ value: item.id as VisualizerBackgroundMode, label: item.label }));
    const currentMode = styles.modes.find(item => item.id === styles.mode);
    const tuningCount = currentMode?.tuningCount ?? 0;
    const cycleIntensity = () => {
        const index = INTENSITIES.findIndex(item => item.value === intensity);
        const next = INTENSITIES[(index + 1) % INTENSITIES.length];
        setLanIntensity(next.value);
    };
    // ModeStepperRow 读的是 .lite-panel 里的 --st-* 变量；这个窗口挂在 body 上，自己补一份深色值。
    const panelVars = {
        '--st-t1': '#f5f5f7',
        '--st-t2': 'rgba(245,245,247,0.66)',
        '--st-t3': 'rgba(245,245,247,0.44)',
        '--st-line': 'rgba(255,255,255,0.12)',
        '--st-line2': 'rgba(255,255,255,0.2)',
        '--st-fill': 'rgba(255,255,255,0.08)',
        '--st-fill2': 'rgba(255,255,255,0.14)',
        '--st-card': 'rgba(255,255,255,0.05)',
        '--st-accent': '#8b7bff',
        '--st-on-accent': '#fff',
    } as CSSProperties;

    return createPortal(
        <div className="fixed inset-0 z-[700] flex items-center justify-center bg-black/50 px-5" data-testid="lite-lan-style" onClick={onClose}>
            <div
                className="flex max-h-[82vh] w-full max-w-[360px] flex-col rounded-2xl border border-white/10 bg-[#17171a] p-5 text-white shadow-2xl"
                style={panelVars}
                onClick={event => event.stopPropagation()}
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[15px] font-semibold">
                        <Palette size={16} />
                        电脑样式
                    </div>
                    <button type="button" aria-label="关闭" onClick={onClose} className="rounded-lg p-1 text-white/45 hover:bg-white/10">
                        <X size={16} />
                    </button>
                </div>
                <p className="mt-1 text-[10px] leading-4 text-white/40">
                    和电脑播放页的「外观」同一套控件：左右箭头换样式，点中间展开全部；改完电脑立刻生效。
                </p>

                <div className="mt-2 min-h-0 flex-1 overflow-y-auto custom-scrollbar pr-1">
                    <ModeStepperRow<VisualizerMode>
                        value={styles.mode as VisualizerMode}
                        options={modeOptions}
                        onSelect={mode => setLanStyle(mode)}
                        onStep={direction => {
                            const next = stepId(styles.modes, styles.mode, direction);
                            if (next) setLanStyle(next);
                        }}
                        renderGlyph={mode => drawLyricStyleChoiceGlyph(mode)}
                        renderPicture={mode => drawRandomPoolChoice(mode)}
                        caption={t('ui.animationMode')}
                        moreLabel={t('ui.moreSettings')}
                        onOpenMore={() => resetLanStyle()}
                        open={false}
                        onOpenChange={open => setOpenList(open ? 'mode' : null)}
                        aside={(
                            <QuickControlChip
                                label={t(intensityLabel)}
                                title={`${t('ui.animationIntensity')}: ${t(intensityLabel)}`}
                                onClick={cycleIntensity}
                            />
                        )}
                        params={currentMode?.kind === 'builtin' && tuningCount > 0 ? (
                            <span className="rounded-lg bg-[var(--st-fill)] px-2 py-1 text-[10px] text-[color:var(--st-t2)]">
                                {tuningCount} 项参数
                            </span>
                        ) : null}
                    />
                    {openList === 'mode' && (
                        <StyleGrid
                            items={styles.modes}
                            current={styles.mode}
                            onPick={id => {
                                setLanStyle(id);
                                setOpenList(null);
                            }}
                        />
                    )}
                    <ModeStepperRow<VisualizerBackgroundMode>
                        value={styles.background as VisualizerBackgroundMode}
                        options={backgroundOptions}
                        onSelect={mode => setLanBackground(mode)}
                        onStep={direction => {
                            const next = stepId(styles.backgrounds, styles.background, direction);
                            if (next) setLanBackground(next);
                        }}
                        renderGlyph={mode => <BackgroundModeGlyph mode={mode} size={18} />}
                        renderPicture={mode => (
                            <span className="grid h-full w-full place-items-center text-[color:var(--st-t2)]">
                                <BackgroundModeGlyph mode={mode} size={22} />
                            </span>
                        )}
                        caption={t('options.visualizerBackgroundMode')}
                        moreLabel={t('ui.moreSettings')}
                        onOpenMore={() => resetLanStyle()}
                        open={false}
                        onOpenChange={open => setOpenList(open ? 'background' : null)}
                    />
                    {openList === 'background' && (
                        <StyleGrid
                            items={styles.backgrounds}
                            current={styles.background}
                            onPick={id => {
                                setLanBackground(id);
                                setOpenList(null);
                            }}
                        />
                    )}

                    <button
                        type="button"
                        onClick={() => resetLanStyle()}
                        className="mt-2 flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 text-[12px] text-white/70"
                    >
                        <RotateCcw size={14} />
                        恢复默认
                    </button>
                    <p className="mt-1.5 text-[10px] leading-4 text-white/35">
                        {currentMode?.kind === 'mod'
                            ? '模组样式自己的参数在电脑的模组设置里改；这里只把动画强度调回「标准」。'
                            : `恢复当前样式的全部参数${tuningCount > 0 ? `（${tuningCount} 项）` : ''}，动画强度回到「标准」。`}
                    </p>

                    {styles.modes.length === 0 && styles.backgrounds.length === 0 && (
                        <div className="mt-3 rounded-xl bg-orange-500/10 px-3 py-2 text-[11px] leading-4 text-orange-200/80">
                            电脑上的「安卓遥控器」模组太旧，没有样式接口。更新模组后重连即可。
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body,
    );
}
