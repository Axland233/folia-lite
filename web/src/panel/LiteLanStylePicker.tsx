import { createPortal } from 'react-dom';
import { Check, Palette, X } from 'lucide-react';
import { setLanBackground, setLanStyle, type LanStyleItem, type LanStyles } from '../bridge';
import { useAndroidBack } from '../app/androidBack';

// src/panel/LiteLanStylePicker.tsx
// 电脑版联动：把电脑上所有歌词样式/背景列出来，点一下就让电脑切过去。
// 列表和当前选中项都来自模组（folium.visualizer.listModes / listBackgrounds），
// 手机只负责显示和发命令，不猜、也不自己生成。

type Props = {
    styles: LanStyles;
    onClose: () => void;
};

const StyleGrid = ({
    items,
    current,
    onPick,
}: {
    items: LanStyleItem[];
    current: string;
    onPick: (id: string) => void;
}) => (
    <div className="grid grid-cols-2 gap-2">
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
    const hasModes = styles.modes.length > 0;
    const hasBackgrounds = styles.backgrounds.length > 0;

    return createPortal(
        <div className="fixed inset-0 z-[240] flex items-center justify-center bg-black/50 px-5" onClick={onClose}>
            <div
                className="flex max-h-[78vh] w-full max-w-[360px] flex-col rounded-2xl border border-white/10 bg-[#17171a] p-5 text-white shadow-2xl"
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
                    点一下，电脑上的歌词动画 / 背景立刻切换；这里显示的是电脑当前的选择。
                </p>

                <div className="mt-4 min-h-0 flex-1 overflow-y-auto custom-scrollbar pr-1">
                    <div className="mb-1.5 text-[11px] font-medium text-white/60">歌词样式</div>
                    {hasModes ? (
                        <StyleGrid items={styles.modes} current={styles.mode} onPick={id => setLanStyle(id)} />
                    ) : (
                        <div className="rounded-xl bg-white/5 px-3 py-2 text-[11px] text-white/40">
                            电脑端没有返回歌词样式列表。
                        </div>
                    )}

                    <div className="mb-1.5 mt-4 text-[11px] font-medium text-white/60">背景</div>
                    {hasBackgrounds ? (
                        <StyleGrid items={styles.backgrounds} current={styles.background} onPick={id => setLanBackground(id)} />
                    ) : (
                        <div className="rounded-xl bg-white/5 px-3 py-2 text-[11px] text-white/40">
                            电脑端没有返回背景列表。
                        </div>
                    )}

                    {!hasModes && !hasBackgrounds && (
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
