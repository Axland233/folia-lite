import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * 弹层关闭时先播退场动画再真正卸载。
 *
 * 这些弹层都是父组件 `{open && <X onClose=.../>}` 直接挂载/卸载的，没有 framer-motion 的
 * presence 可以等 exit；如果 close 直接调 onClose，DOM 立刻消失，退场动画根本没机会播。
 * 这里把卸载推迟一个动画时长，期间给根节点加 `lite-overlay-out`，样式在 lite.css 里。
 */
export const LITE_OVERLAY_MS = 170;

export const useLiteOverlayClose = (onClose: () => void) => {
    const [closing, setClosing] = useState(false);
    const closingRef = useRef(false);
    const timerRef = useRef(0);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    const close = useCallback(() => {
        if (closingRef.current) return;
        closingRef.current = true;
        setClosing(true);
        timerRef.current = window.setTimeout(() => onCloseRef.current(), LITE_OVERLAY_MS);
    }, []);

    useEffect(() => () => window.clearTimeout(timerRef.current), []);

    /** 同一个组件里开关多次的弹层（详情、操作菜单）再打开时用它复位，否则第二次打开一上来就是退场态。 */
    const reset = useCallback(() => {
        window.clearTimeout(timerRef.current);
        closingRef.current = false;
        setClosing(false);
    }, []);

    return { closing, close, reset };
};
