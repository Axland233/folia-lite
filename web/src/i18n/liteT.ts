import i18n from 'i18next';

/** 自动扫出来的 Lite 文案：key 由中文原文哈希得到，fallback 是原文。 */
export const lt = (key: string, fallback: string): string => {
    const value = i18n.t(`lite.${key}`, { defaultValue: fallback });
    return typeof value === 'string' ? value : fallback;
};
