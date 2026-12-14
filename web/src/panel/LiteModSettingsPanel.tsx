import { useEffect, useRef } from 'react';
import { getLiteModValues, liteModFieldLabel, setLiteModValue, subscribeLiteModSettings, useLiteModValues, type LiteModSettingField } from '../app/liteModSettings';
import type { LiteModRegistration } from '../app/liteMods';

import { ColorField } from '@/components/modal/settings/kit/ColorField';
import { lt } from '../i18n/liteT';
type Props = { registration: LiteModRegistration };

/** 模组给的颜色值：只认 #rgb / #rrggbb，别的（transparent、空）当成黑色给取色器用。 */
const colorOf = (value: unknown): string => {
    const text = String(value ?? '').trim();
    return /^#[0-9a-f]{3}$/i.test(text) || /^#[0-9a-f]{6}$/i.test(text) ? text : '#000000';
};

/** Minimal renderer for a mod's declared settings schema (number / boolean / select / text). */
export default function LiteModSettingsPanel({ registration }: Props) {
    const rawFields = registration.def.settings;
    const fields = Array.isArray(rawFields) ? rawFields as LiteModSettingField[] : [];
    const values = useLiteModValues(registration.mode, fields);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const customPanel = typeof registration.def.settingsPanel === 'function';
    const resetAll = () => fields.forEach(field => setLiteModValue(registration.mode, fields, field.key, field.defaultValue));
    useEffect(() => {
        const container = panelRef.current;
        if (!customPanel || !container) return undefined;
        container.replaceChildren();
        let dispose: void | (() => void);
        try {
        dispose = (registration.def.settingsPanel as (container: HTMLElement, ctx: unknown) => void | (() => void))(
            container,
            {
                settings: {
                    get: () => getLiteModValues(registration.mode, fields),
                    set: (key: string, value: unknown) => setLiteModValue(registration.mode, fields, key, value),
                    reset: () => fields.forEach(field => setLiteModValue(registration.mode, fields, field.key, field.defaultValue)),
                    onChange: (listener: () => void) => subscribeLiteModSettings(listener),
                },
                t: (key: string) => key,
                theme: {},
                isDaylight: false,
            },
        );
        } catch (error) {
            console.warn('[LiteMod] settingsPanel failed', error);
            container.textContent = '模组设置加载失败';
        }
        return () => { container.replaceChildren(); if (typeof dispose === 'function') dispose(); };
    }, [customPanel, registration.mode, fields.length]);
    if (customPanel) {
        return (
            <div className="mt-2 rounded-xl border border-[var(--st-line)] bg-[var(--st-fill)] px-3 py-2">
                {fields.length > 0 && (
                    <div className="mb-1 flex items-center justify-between">
                        <div className="text-[10px] text-[color:var(--st-t2)]">{registration.label}{lt("auto.7debf9cb03", "设置")}</div>
                        <button type="button" onClick={resetAll} className="text-[10px] text-[color:var(--st-t3)] hover:text-[color:var(--st-t1)]">{lt("auto.a191935bc6", "恢复默认")}</button>
                    </div>
                )}
                <div ref={panelRef} />
            </div>
        );
    }
    if (fields.length === 0) return null;
    return (
        <div className="mt-2 rounded-xl border border-[var(--st-line)] bg-[var(--st-fill)] px-3 py-2">
            <div className="mb-1 flex items-center justify-between gap-2">
                <div className="text-[10px] text-[color:var(--st-t2)]">{registration.label}{lt("auto.7debf9cb03", "设置")}</div>
                <button type="button" onClick={resetAll} className="text-[10px] text-[color:var(--st-t3)] hover:text-[color:var(--st-t1)]">{lt("auto.a191935bc6", "恢复默认")}</button>
            </div>
            {fields.map(field => {
                const value = values[field.key];
                const label = liteModFieldLabel(field.label, field.key);
                return (
                    <div key={field.key} className="flex items-center justify-between gap-2 py-1.5">
                        <div className="min-w-0 truncate text-[11px] text-[color:var(--st-t1)]">{label}</div>
                        {field.type === 'boolean' ? (
                            <button
                                type="button"
                                aria-pressed={Boolean(value)}
                                onClick={() => setLiteModValue(registration.mode, fields, field.key, !value)}
                                className={`h-5 w-9 shrink-0 rounded-full ${value ? 'bg-[var(--st-accent)]' : 'bg-[var(--st-track)]'}`}
                            >
                                <span className={`block h-3.5 w-3.5 rounded-full bg-[var(--st-knob)] transition-transform ${value ? 'translate-x-[18px]' : 'translate-x-[3px]'}`} />
                            </button>
                        ) : field.type === 'number' ? (
                            <input
                                type="range"
                                min={field.min ?? 0}
                                max={field.max ?? 1}
                                step={field.step ?? 0.01}
                                value={Number(value) || 0}
                                onChange={event => setLiteModValue(registration.mode, fields, field.key, Number(event.target.value))}
                                className="w-[130px] shrink-0 accent-[var(--st-accent)]"
                            />
                        ) : field.options?.length ? (
                            <select
                                value={String(value ?? '')}
                                onChange={event => setLiteModValue(registration.mode, fields, field.key, event.target.value)}
                                className="max-w-[150px] shrink-0 rounded-md bg-[var(--st-fill2)] px-2 py-1 text-[10px] text-[color:var(--st-t1)]"
                            >
                                {field.options.map(option => (
                                    <option key={String(option.value)} value={String(option.value)}>
                                        {liteModFieldLabel(option.label, String(option.value))}
                                    </option>
                                ))}
                            </select>
                        ) : field.type === 'color' ? (
                            <div className="flex shrink-0 items-center gap-1.5">
                                <input
                                    value={String(value ?? '')}
                                    onChange={event => setLiteModValue(registration.mode, fields, field.key, event.target.value)}
                                    aria-label={label}
                                    className="w-[86px] rounded-md bg-[var(--st-fill2)] px-2 py-1 text-[10px] text-[color:var(--st-t1)]"
                                />
                                {/* 和设置页同一个取色器：点色块弹出调色盘，拖的时候实时预览，选好就写值。 */}
                                <ColorField
                                    value={colorOf(value)}
                                    onChange={color => setLiteModValue(registration.mode, fields, field.key, color)}
                                    label={label}
                                />
                            </div>
                        ) : (
                            <input
                                value={String(value ?? '')}
                                onChange={event => setLiteModValue(registration.mode, fields, field.key, event.target.value)}
                                className="w-[150px] shrink-0 rounded-md bg-[var(--st-fill2)] px-2 py-1 text-[10px] text-[color:var(--st-t1)]"
                            />
                        )}
                    </div>
                );
            })}
        </div>
    );
}
