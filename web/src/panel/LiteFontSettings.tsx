import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Type, Upload, X } from 'lucide-react';
import { useTypographySettingsStore } from '@/stores/useTypographySettingsStore';
import type { Theme } from '@/types';
import { clearNativeFont, pickNativeFont } from '../bridge';
import { applyNativeFont, removeNativeFont } from '../app/nativeFont';
import { useAndroidBack } from '../app/androidBack';
import { useLiteOverlayClose } from './useLiteOverlayClose';

import { lt } from '../i18n/liteT';
type Props = {
    onClose: () => void;
};

const SYSTEM_FONT_FAMILY = 'system-ui';

/** 「跟随系统」用 CSS 的 system-ui；WebView 会落到手机上真正的默认字体（MIUI/HyperOS 是系统字体）。 */
// 原版歌词字体的精简入口：内置字体样式 + 跟随系统 + 上传自定义字体文件。
export default function LiteFontSettings({ onClose }: Props) {
    const { closing, close } = useLiteOverlayClose(onClose);
    useAndroidBack(true, close);
    const styles: { value: Theme['fontStyle']; label: string }[] = [
        { value: 'sans', label: lt("auto.bb5a848bbe", "无衬线") },
        { value: 'serif', label: lt("auto.ccf2a47918", "衬线") },
        { value: 'mono', label: lt("auto.c49fc647ae", "等宽") },
    ];
    const fontStyle = useTypographySettingsStore(state => state.lyricsFontStyle);
    const customFont = useTypographySettingsStore(state => state.lyricsCustomFont);
    const setFontStyle = useTypographySettingsStore(state => state.handleSetLyricsFontStyle);
    const setCustomFont = useTypographySettingsStore(state => state.handleSetLyricsCustomFont);
    const [error, setError] = useState('');
    const [uploading, setUploading] = useState(false);

    const followSystem = customFont?.source === 'system' && customFont.family === SYSTEM_FONT_FAMILY;

    /** 切回内置样式/跟随系统：先把上传字体的激活标记和 @font-face 撤掉。 */
    const clearActiveFont = () => {
        localStorage.removeItem('lite_native_font_active');
        removeNativeFont();
    };

    const chooseStyle = (style: Theme['fontStyle']) => {
        clearActiveFont();
        setFontStyle(style);
        close();
    };

    /** 跟随系统：主题里放 system-ui，歌词和字幕都按系统默认字体渲染。 */
    const chooseSystem = () => {
        clearActiveFont();
        setCustomFont({ source: 'system', family: SYSTEM_FONT_FAMILY, label: lt("auto.f4bbd91f79", "跟随系统") });
        close();
    };

    const upload = async () => {
        setUploading(true);
        setError('');
        try {
            const asset = await pickNativeFont();
            applyNativeFont(asset);
            close();
        } catch (uploadError) {
            setError(uploadError instanceof Error ? uploadError.message : lt("auto.de257e9f6a", "字体加载失败"));
        } finally {
            setUploading(false);
        }
    };

    const clear = () => {
        // 只有当前真的是上传字体时才删原生字体文件；选中「跟随系统」时别把之前上传的那份删掉。
        if (customFont?.family === 'FoliaLiteNativeFont') clearNativeFont();
        removeNativeFont();
        setCustomFont(null);
        close();
    };

    return createPortal(
        <div className={`lite-overlay fixed inset-0 z-[240] flex items-center justify-center bg-black/50 px-5${closing ? ' lite-overlay-out' : ''}`} onClick={close}>
            <div
                className="w-full max-w-[340px] rounded-2xl border border-white/10 bg-[#17171a] p-5 text-white shadow-2xl"
                onClick={event => event.stopPropagation()}
            >
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-[15px] font-semibold"><Type size={16} />{lt("auto.21b2f078f8", "歌词字体")}</div>
                    <button type="button" aria-label={lt("auto.6c14bd7f6f", "关闭")} onClick={close} className="rounded-lg p-1 text-white/45 hover:bg-white/10">
                        <X size={16} />
                    </button>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={chooseSystem}
                        className={`h-16 rounded-xl border text-[12px] ${
                            followSystem
                                ? 'border-white/40 bg-white/15'
                                : 'border-white/10 bg-white/5'
                        }`}
                        style={{ fontFamily: SYSTEM_FONT_FAMILY }}
                    >{lt("auto.adba9bf2ba", "Aa 字体")}<span className="mt-1 block text-[10px] text-white/45">{lt("auto.f4bbd91f79", "跟随系统")}</span>
                    </button>
                    {styles.map(style => (
                        <button
                            key={style.value}
                            type="button"
                            onClick={() => chooseStyle(style.value)}
                            className={`h-16 rounded-xl border text-[12px] ${
                                !customFont && fontStyle === style.value
                                    ? 'border-white/40 bg-white/15'
                                    : 'border-white/10 bg-white/5'
                            }`}
                            style={{
                                fontFamily: style.value === 'serif' ? 'serif' : style.value === 'mono' ? 'monospace' : 'sans-serif',
                            }}
                        >{lt("auto.adba9bf2ba", "Aa 字体")}<span className="mt-1 block text-[10px] text-white/45">{style.label}</span>
                        </button>
                    ))}
                </div>

                <button
                    type="button"
                    onClick={() => void upload()}
                    className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white text-[13px] font-medium text-black disabled:opacity-50"
                    disabled={uploading}
                >
                    <Upload size={15} />
                    {uploading ? lt("auto.e5db8e08c6", "正在加载字体…") : lt("auto.f8a3605668", "上传自定义字体")}
                </button>
                {customFont && (
                    <div className="mt-2 flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-[11px] text-white/70">
                        <span className="truncate">{lt("auto.23ef9f06ba", "当前：")}{customFont.label || customFont.family}</span>
                        <button type="button" onClick={clear} className="ml-2 shrink-0 text-white/45 hover:text-white">{lt("auto.7b15e5e8e7", "清除")}</button>
                    </div>
                )}
                {error && <div className="mt-2 rounded-lg bg-red-500/15 px-3 py-2 text-[11px] text-red-300">{error}</div>}
                <p className="mt-3 text-[10px] leading-4 text-white/35">{lt("auto.9bb8271f1f", "自定义字体只用于歌词舞台，切换后悬浮窗会自动重新加载。")}</p>
            </div>
        </div>,
        document.body,
    );
}
