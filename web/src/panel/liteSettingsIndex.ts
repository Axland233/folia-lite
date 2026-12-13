// 静态设置索引：由设置菜单扫描生成（liteSettingsStatic.ts），搜索不再依赖运行时扫描。
// 点击时按 section 先打开对应分区/弹层，再滚动并高亮具体设置。

import i18n from 'i18next';
import { LITE_SETTINGS, type StaticSettingEntry } from './liteSettingsStatic';

export type LiteSettingEntry = StaticSettingEntry & {
    keywords: string[];
    displayLabel: string;
    displaySection: string;
};

const LANGUAGES = ['en', 'zh-CN', 'zh-TW', 'in', 'vi'];
const wait = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms));

type Translate = (key: string, fallback: string) => string;

const text = (entry: StaticSettingEntry, translate: Translate) => (
    entry.labelKey ? translate(entry.labelKey, entry.label) : entry.label
);

const sectionText = (entry: StaticSettingEntry, translate: Translate) => (
    entry.sectionKey ? translate(entry.sectionKey, entry.section) : entry.section
);

const keywords = (entry: StaticSettingEntry, translate: Translate): string[] => {
    const values = new Set<string>([text(entry, translate), entry.label]);
    if (entry.labelKey) {
        for (const language of LANGUAGES) {
            const value = i18n.getResource(language, 'translation', entry.labelKey);
            if (typeof value === 'string' && value.trim()) values.add(value);
        }
    }
    return [...values].filter(Boolean);
};

export function searchSettings(query: string, translate: Translate): LiteSettingEntry[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return LITE_SETTINGS
        .map(entry => ({
            ...entry,
            keywords: keywords(entry, translate),
            displayLabel: text(entry, translate),
            displaySection: sectionText(entry, translate),
        }))
        .filter(entry => entry.keywords.some(value => value.toLowerCase().includes(needle)))
        .sort((a, b) => {
            const aStart = a.displayLabel.toLowerCase().startsWith(needle) ? 0 : 1;
            const bStart = b.displayLabel.toLowerCase().startsWith(needle) ? 0 : 1;
            return aStart - bStart || a.displayLabel.localeCompare(b.displayLabel);
        })
        .slice(0, 12);
}

const settingsPanel = () => document.querySelector<HTMLElement>('.lite-panel');

const rowLabel = (element: HTMLElement): string => (
    (element.getAttribute('aria-label') || '').trim()
    || (element.innerText || '').split('\n')[0].trim()
);

const findControl = (root: ParentNode, label: string): HTMLElement | null => {
    const candidates = [
        ...Array.from(root.querySelectorAll<HTMLElement>('[role="group"]')),
        ...Array.from(root.querySelectorAll<HTMLElement>('[aria-label]')),
    ];
    return candidates.find(element => rowLabel(element) === label)
        ?? candidates.find(element => rowLabel(element).startsWith(label))
        ?? (() => {
            const leaf = Array.from(root.querySelectorAll<HTMLElement>('div, span'))
                .find(element => element.children.length === 0 && (element.textContent || '').trim() === label);
            return leaf?.closest<HTMLElement>('[role="group"]') ?? leaf ?? null;
        })();
};

const clickRowAction = (row: HTMLElement | null) => {
    if (!row) return;
    if (row.matches('button, [role="button"]')) {
        row.click();
        return;
    }
    const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>('button'));
    const button = buttons
        .find(item => /^(open|settings|打开|设置|设置…|開啟)$/i.test((item.textContent || '').trim()))
        ?? buttons[buttons.length - 1];
    const popover = row.matches('[aria-haspopup="true"]') ? row : row.querySelector<HTMLElement>('[aria-haspopup="true"]');
    if (button) button.click();
    else popover?.click();
};

const openSection = async (entry: LiteSettingEntry, translate: Translate): Promise<ParentNode> => {
    const panel = settingsPanel() ?? document;
    if (!entry.section) return panel;
    const section = entry.displaySection || entry.section;
    const stripped = section.replace(/(settings|options|parameters|display|设置|設定|参数|參數|选项|選項|与.*|與.*)$/gi, '').trim();
    // 分区标题可能和入口行不同名（例如「字幕设置」对「Subtitles」）；用顶层索引项反查入口。
    const triggerEntry = LITE_SETTINGS.find(item => !item.section && (
        section.includes(item.label) || (stripped && item.label.includes(stripped))
    ));
    const triggerLabel = triggerEntry
        ? (triggerEntry.labelKey ? translate(triggerEntry.labelKey, triggerEntry.label) : triggerEntry.label)
        : section;
    let row = findControl(panel, triggerLabel) ?? findControl(panel, section);
    if (!row && stripped) row = findControl(panel, stripped);
    if (!row) {
        // 分区入口可能叫「更多」「设置」；按关键字找最近的带按钮的行。
        row = Array.from(panel.querySelectorAll<HTMLElement>('[role="group"]'))
            .find(item => item.innerText.includes(section) || (stripped && item.innerText.includes(stripped))) ?? null;
    }
    if (!row) {
        // 有些分区其实是另一个页签（AI / 歌词 / 模组 / 关于）；先切过去。
        const tab = Array.from(panel.querySelectorAll<HTMLButtonElement>('button'))
            .find(button => {
                const label = (button.textContent || '').trim();
                return label === section || label === stripped || label.includes(section);
            });
        if (tab) {
            tab.click();
            await wait(260);
            return settingsPanel() ?? panel;
        }
    }
    if (!row) return panel;
    clickRowAction(row);
    await wait(280);
    let root: ParentNode = document.querySelector<HTMLElement>('.lite-modal-in') ?? panel;
    if (/(参数|參數)/.test(section)) {
        const more = Array.from(root.querySelectorAll<HTMLButtonElement>('button'))
            .find(item => /^(more settings|更多设置|更多設定|设置|設定)$/i.test((item.textContent || '').trim()));
        more?.click();
        await wait(220);
        root = document.querySelector<HTMLElement>('.lite-modal-in') ?? panel;
    }
    return root;
};

/** 打开设置所属分区并定位、高亮。返回是否找到目标。 */
export async function openSetting(entry: LiteSettingEntry, translate: Translate): Promise<boolean> {
    const root = await openSection(entry, translate);
    let target = findControl(root, entry.displayLabel || entry.label);
    if (!target) {
        // 目标可能不在分区弹层里，再回整个文档找一次（字幕、字体等弹层不一定是 .lite-modal-in）。
        target = findControl(document, entry.displayLabel || entry.label);
    }
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.classList.add('lite-setting-flash');
    window.setTimeout(() => target.classList.remove('lite-setting-flash'), 1200);
    if (entry.kind === 'modal' || entry.kind === 'button') clickRowAction(target);
    return true;
}
