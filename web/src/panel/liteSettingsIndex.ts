// 设置索引：搜索必须能找到“只有打开分区后才出现”的设置，所以索引时会把各分区依次打开扫描一遍。
// 新设置只要能渲染出一个 label / aria-label，就会被自动收进索引；有稳定的 data-lite-setting 更好。

import i18n from 'i18next';

export type LiteSettingEntry = {
    id: string;
    label: string;
    section: string;
    keywords: string[];
};

const ATTR = 'data-lite-setting';
const cache = new Map<string, LiteSettingEntry[]>();
const wait = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));
const languages = ['en', 'zh-CN', 'zh-TW', 'in', 'vi'];
let translationMap: Map<string, string[]> | null = null;

const buildTranslationMap = (): Map<string, string[]> => {
    if (translationMap) return translationMap;
    const map = new Map<string, Set<string>>();
    for (const language of languages) {
        const bundle = i18n.getResourceBundle(language, 'translation');
        if (!bundle) continue;
        const walk = (value: unknown, prefix: string): void => {
            if (!value || typeof value !== 'object') return;
            for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
                const path = prefix ? `${prefix}.${key}` : key;
                if (item && typeof item === 'object') walk(item, path);
                else if (typeof item === 'string' && item.trim()) {
                    const translations = languages
                        .map(lang => i18n.getResource(lang, 'translation', path))
                        .filter((text): text is string => typeof text === 'string' && Boolean(text.trim()));
                    const set = map.get(item) ?? new Set<string>();
                    for (const text of translations) set.add(text);
                    map.set(item, set);
                }
            }
        };
        walk(bundle, '');
    }
    translationMap = new Map([...map].map(([label, values]) => [label, [...values]]));
    return translationMap;
};

const keywordsFor = (label: string): string[] => {
    const translations = buildTranslationMap().get(label) ?? [];
    return [...new Set([label, ...translations])];
};

const labelOf = (element: HTMLElement): string => {
    const aria = (element.getAttribute('aria-label') || '').trim();
    if (aria) return aria;
    return (element.innerText || '').split('\n')[0].trim();
};

const isInteractive = (element: HTMLElement): boolean => (
    element.matches('button, input, select, [role="button"], [aria-haspopup="true"]')
    || element.querySelector('button, input, select, [role="button"], [aria-haspopup="true"]') !== null
);

const hash = (text: string): string => {
    let value = 0;
    for (let i = 0; i < text.length; i += 1) value = (value * 31 + text.charCodeAt(i)) | 0;
    return Math.abs(value).toString(36);
};

const scan = (root: ParentNode, section: string, entries: Map<string, LiteSettingEntry>) => {
    const controls = [
        ...Array.from(root.querySelectorAll<HTMLElement>('[role="group"]')),
        ...Array.from(root.querySelectorAll<HTMLElement>('[aria-label]')),
    ];
    for (const element of controls) {
        const label = labelOf(element);
        if (!label || label.length > 80) continue;
        if (/^[+−-]$/.test(label) || /[+−-]\s*$/.test(label)) continue;
        if (!isInteractive(element) && element.getAttribute('role') !== 'group') continue;
        const id = element.getAttribute(ATTR) || element.dataset.liteSettingId || `s-${hash(`${section}|${label}`)}`;
        element.setAttribute(ATTR, id);
        const existing = entries.get(id);
        if (existing) {
            for (const keyword of keywordsFor(label)) {
                if (!existing.keywords.includes(keyword)) existing.keywords.push(keyword);
            }
            continue;
        }
        entries.set(id, { id, label, section, keywords: keywordsFor(label) });
    }
};

const settingsPanel = () => document.querySelector<HTMLElement>('.lite-panel');

const sectionOpenButtons = (): { button: HTMLButtonElement; label: string }[] => {
    const panel = settingsPanel();
    if (!panel) return [];
    return Array.from(panel.querySelectorAll<HTMLButtonElement>('[role="group"] button'))
        .filter(button => /^(open|打开|開啟|打开设置)$/i.test((button.textContent || '').trim()))
        .map(button => ({
            button,
            label: labelOf(button.closest<HTMLElement>('[role="group"]') ?? button),
        }));
};

/** 打开所有设置分区扫一遍；结果按语言缓存，搜索时只做过滤。 */
export async function buildSettingsIndex(language: string, force = false): Promise<LiteSettingEntry[]> {
    const cached = cache.get(language);
    if (cached && !force) return cached;
    const panel = settingsPanel();
    if (!panel) return [];
    const entries = new Map<string, LiteSettingEntry>();
    scan(panel, '', entries);
    for (const { button, label } of sectionOpenButtons()) {
        button.click();
        await wait(240);
        const modal = document.querySelector<HTMLElement>('.lite-modal-in') ?? panel;
        scan(modal, label, entries);
        document.querySelector<HTMLElement>('.lite-modal-in')?.click();
        await wait(140);
    }
    const result = [...entries.values()];
    cache.set(language, result);
    return result;
}

/** 打开目标设置所在的分区，滚动到它并高亮。 */
export async function openIndexedSetting(entry: LiteSettingEntry): Promise<boolean> {
    let root: ParentNode = settingsPanel() ?? document;
    if (entry.section) {
        const section = sectionOpenButtons().find(item => item.label === entry.section);
        if (section) {
            section.button.click();
            await wait(260);
            root = document.querySelector<HTMLElement>('.lite-modal-in') ?? root;
        }
    }
    const target = root.querySelector<HTMLElement>(`[${ATTR}="${entry.id}"]`)
        ?? Array.from(root.querySelectorAll<HTMLElement>('[role="group"], [aria-label]'))
            .find(element => labelOf(element) === entry.label);
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.add('lite-setting-flash');
    window.setTimeout(() => target.classList.remove('lite-setting-flash'), 1200);
    const trigger = target.matches('[aria-haspopup="true"]')
        ? target
        : target.querySelector<HTMLElement>('[aria-haspopup="true"]');
    trigger?.click();
    return true;
}
