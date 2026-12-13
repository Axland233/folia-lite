/**
 * 可滚动面板里的滑杆会抢竖直拖动：手指从进度条上划过就把值改了。
 *
 * 触摸/触控笔下先把滑杆的 `input` 事件扣住（React 的 onChange 收不到），按手势决定：
 * - 竖直为主（在滚动）→ 一直扣住，松手或 pointercancel 时把值退回起点；
 * - 横向为主 → 把缓冲的值补交给 React，之后正常跟随；
 * - 只点一下没移动 → 当作点轨道改值，松手时补交。
 *
 * 鼠标不拦：桌面端点轨道改值是预期行为。
 */
const DIRECTION_SLOP_PX = 6;

type Gesture = {
    input: HTMLInputElement;
    startX: number;
    startY: number;
    startValue: string;
    lastValue: string;
    horizontal: boolean;
    blocked: boolean;
    changed: boolean;
};

const nativeValueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;

const setNativeValue = (input: HTMLInputElement, value: string) => {
    try {
        nativeValueSetter?.call(input, value);
    } catch (_) {
        input.value = value;
    }
};

export const installLiteRangeGuard = () => {
    if (typeof window === 'undefined') return;
    let gesture: Gesture | null = null;
    let replaying = false;

    const replay = () => {
        if (!gesture) return;
        setNativeValue(gesture.input, gesture.lastValue);
        replaying = true;
        try {
            gesture.input.dispatchEvent(new Event('input', { bubbles: true }));
        } finally {
            replaying = false;
        }
    };

    window.addEventListener('pointerdown', event => {
        if (event.pointerType === 'mouse') return;
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || target.type !== 'range') return;
        gesture = {
            input: target,
            startX: event.clientX,
            startY: event.clientY,
            startValue: target.value,
            lastValue: target.value,
            horizontal: false,
            blocked: false,
            changed: false,
        };
    }, true);

    window.addEventListener('pointermove', event => {
        if (!gesture) return;
        const dx = Math.abs(event.clientX - gesture.startX);
        const dy = Math.abs(event.clientY - gesture.startY);
        if (!gesture.horizontal && !gesture.blocked && dx > DIRECTION_SLOP_PX && dx >= dy) {
            gesture.horizontal = true;
            // 起手那一下被扣住了：这时才把值补回去，滑杆开始跟手。
            if (gesture.changed) replay();
        } else if (!gesture.horizontal && dy > DIRECTION_SLOP_PX && dy > dx) {
            gesture.blocked = true;
        }
    }, true);

    const settle = (replayTap: boolean) => {
        const current = gesture;
        gesture = null;
        if (!current || !current.changed) return;
        if (current.blocked) {
            setNativeValue(current.input, current.startValue);
            return;
        }
        if (replayTap && !current.horizontal) replay();
    };

    window.addEventListener('pointerup', () => settle(true), true);
    window.addEventListener('pointercancel', () => settle(false), true);

    window.addEventListener('input', event => {
        if (replaying || !gesture) return;
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || target !== gesture.input) return;
        if (gesture.horizontal) return;
        // 扣住这次改动：React 的 onChange 看不到，滑杆位置先退回起点。
        event.stopImmediatePropagation();
        gesture.changed = true;
        gesture.lastValue = target.value;
        setNativeValue(target, gesture.startValue);
    }, true);
};
