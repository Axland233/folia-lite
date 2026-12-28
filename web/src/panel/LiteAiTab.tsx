import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Gauge, Loader2, Settings2, Sparkles, Wand2, X } from 'lucide-react';
import { LiteCollapse } from './LiteCollapse';
import { PanelRow } from '@/components/panelTab/shell/PanelRow';
import { Toggle } from '@/components/modal/settings/kit/Toggle';
import type { LiteThemeController } from '../app/useLiteTheme';
import type { LiteModel } from '../app/useLiteModel';
import type { ThemeGenerationSource } from '@/services/themePreferences';
import { aiSettings, setAiSettings, setAiLyricMatch, aiCloudPingNative } from '../bridge';
import { CLOUD_CACHE_TOGGLE_KEY, isCloudCacheEnabled } from '../app/useLiteTheme';
import { useLiteOverlayClose } from './useLiteOverlayClose';
import { useAndroidBack } from '../app/androidBack';
import { LiteAiLyricWarning, acknowledgeAiLyricWarning } from '../app/LiteAiLyricWarning';

import { lt } from '../i18n/liteT';
import { action, check, note, useNativeRows, type PlayerRow } from './nativeRows';
type Props = {
    controller: LiteThemeController;
    model: LiteModel;
};

// 播放页面板的 AI 页：AI 主题编辑器入口、主题缓存、自动切换/生成设置。
export default function LiteAiTab({ controller, model }: Props) {
    const sourceHeading = useId();
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [cloudEnabled, setCloudEnabled] = useState(isCloudCacheEnabled);
    const [pingBusy, setPingBusy] = useState(false);
    const [pingText, setPingText] = useState('');
    // 每次打开面板/改完设置都从原生读一次，避免「填过但界面不知道」。
    const [hasKey, setHasKey] = useState(() => aiSettings()?.hasKey === true);
    useEffect(() => {
        setHasKey(aiSettings()?.hasKey === true);
    }, [settingsOpen]);

    /* 云缓存开关：写 localStorage，useLiteTheme 每次查询前读一次，关掉就完全不碰网络。 */
    const changeCloudEnabled = (value: boolean) => {
        setCloudEnabled(value);
        try {
            window.localStorage.setItem(CLOUD_CACHE_TOGGLE_KEY, value ? '1' : '0');
        } catch {
            // ignore
        }
    };

    const runPing = async () => {
        setPingBusy(true);
        setPingText('');
        const failure = lt("auto.77948ab816", "连不上（超时或被拦住了）");
        try {
            const result = await aiCloudPingNative();
            setPingText(result.ok ? `${result.ms} ms` : failure);
        } catch {
            setPingText(failure);
        } finally {
            setPingBusy(false);
        }
    };
    const [aiLyricEnabled, setAiLyricEnabled] = useState(Boolean(model.state.aiLyricMatchEnabled));
    const [aiWarningOpen, setAiWarningOpen] = useState(false);
    const [aiLyricPackages, setAiLyricPackages] = useState<string[]>(() => {
        try {
            const parsed = JSON.parse(model.state.aiLyricPackages ?? '[]');
            return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
        } catch {
            return [];
        }
    });
    useEffect(() => {
        setAiLyricEnabled(Boolean(model.state.aiLyricMatchEnabled));
        try {
            const parsed = JSON.parse(model.state.aiLyricPackages ?? '[]');
            if (Array.isArray(parsed)) {
                setAiLyricPackages(parsed.filter((item): item is string => typeof item === 'string'));
            }
        } catch {
            // keep current
        }
    }, [model.state.aiLyricMatchEnabled, model.state.aiLyricPackages]);
    const { theme } = model;
    const sourceOptions: { value: ThemeGenerationSource; label: string }[] = [
        { value: 'ai', label: lt("auto.cf2ef064bd", "AI 主题") },
        { value: 'cover', label: lt("auto.592202ca11", "按封面取色") },
    ];
    const apps = model.state.knownMusicApps ?? [];
    const applyAiLyric = (enabled: boolean, packages: string[]) => {
        setAiLyricEnabled(enabled);
        setAiLyricPackages(packages);
        setAiLyricMatch(enabled, packages);
    };

    const requestTitle = lt('auto.9b372a2f5c', 'AI 请求设置');
    const rows: PlayerRow[] = [
        { id: 'theme', kind: 'sample', label: lt('auto.c3b14cfbae', '当前主题'),
            value: theme.name || controller.cachedName || (controller.hasTheme ? lt('auto.d59b2c34aa', '已缓存') : ''),
            hint: controller.hasTheme ? theme.description || '' : lt('auto.e0ab802e10', '还没有主题，先用上次缓存或默认主题') },
        action('edit', lt('auto.8e4883d644', '打开主题乐园'), 'palette', controller.openEditor),
        action('generate', controller.generating ? lt('auto.3a98deb05d', '正在生成…') : lt('auto.cce21adc16', '用 AI 生成主题'),
            'ai', () => void controller.generateTheme(), controller.aiError || undefined, controller.generating),
        check('automatic', lt('auto.f073390a24', '自动换主题'), controller.autoSwitchEnabled, controller.changeAutoSwitch,
            lt('auto.2619695cd1', '切歌时优先用这首歌上次缓存的 AI 主题')),
        check('generate-auto', lt('auto.288a487ad2', '自动生成主题'), controller.autoGenerateEnabled, controller.changeAutoGenerate),
        { id: 'source', kind: 'choice', label: lt('auto.12ad86925c', '来源'), value: controller.generationSource,
            options: sourceOptions.map(({ value, label }) => ({ id: value, label })),
            run: value => {
                const selected = sourceOptions.find(item => item.value === value);
                if (selected && selected.value !== controller.generationSource) controller.changeGenerationSource(selected.value);
            } },
        check('match', lt('auto.143903b881', 'AI 搜歌词'), aiLyricEnabled,
            value => value ? setAiWarningOpen(true) : applyAiLyric(false, aiLyricPackages),
            lt('auto.ab237aefd7', '只对勾上的平台生效，AI 会先清理歌名再挑歌词')),
    ];
    if (aiLyricEnabled) {
        rows.push({ id: 'platforms', kind: 'section', label: lt('auto.1f67852396', '生效平台') });
        if (!apps.length) rows.push(note('none', lt('auto.8782ddfee6', '还没检测到音乐 App，先放首歌试试')));
        for (const app of apps) rows.push(check('pkg/' + app.package, app.label || app.package, aiLyricPackages.includes(app.package),
            enable => applyAiLyric(true, enable ? [...new Set([...aiLyricPackages, app.package])] : aiLyricPackages.filter(pkg => pkg !== app.package))));
    }
    rows.push(check('cloud', lt('auto.eec8625aee', '云缓存'), cloudEnabled, changeCloudEnabled,
        lt('auto.34f260df0a', '先查云端缓存；别人生成过就直接用，不填密钥也能用')),
        action('ping', pingBusy ? lt('auto.f2f55d7401', '正在检测…') : lt('auto.06fa982ca5', '测延迟'), 'timer',
            () => void runPing(), pingText || lt('auto.b37a56a93d', '（走一次云端）'), pingBusy || !cloudEnabled),
        action('settings', requestTitle, 'settings', () => setSettingsOpen(true), lt('auto.4b09e00091', 'AI 密钥') + '  ' +
            (hasKey ? lt('auto.cdfab96f75', '已保存') : lt('auto.f4b1eae255', '还没填；云端没命中时没法现算'))),
        note('cache', lt('auto.8d0a67227f', '主题会缓存在本机，悬浮窗没主题时就用上次的缓存')));
    const initial = settingsOpen ? aiSettings() : null;
    const form: PlayerRow[] = settingsOpen ? [
        action('back', lt('auto.6c14bd7f6f', '关闭'), 'back', () => setSettingsOpen(false)),
        { id: 'url', label: lt('auto.a01993ff68', 'Base URL（兼容 OpenAI）'), kind: 'field', value: initial?.baseUrl ?? 'https://api.openai.com/v1' },
        { id: 'model', label: lt('auto.98fd0cbd9c', '模型'), kind: 'field', value: initial?.model ?? 'gpt-4o-mini' },
        { id: 'key', label: 'API Key', kind: 'secret', hint: initial?.hasKey ? lt('auto.888cf50b3e', '（留空就接着用已存的 Key）') : '' },
        { id: 'submit', label: lt('auto.3e4d78d551', '保存请求设置'), kind: 'action', icon: 'check', run: raw => {
            const data = JSON.parse(raw);
            if ([data.url, data.key, data.model].every(item => typeof item === 'string')) {
                setAiSettings(data.url, data.key, data.model);
                setSettingsOpen(false);
            }
        } },
    ] : [];
    const native = useNativeRows('ai', settingsOpen ? requestTitle : lt('auto.cf2ef064bd', 'AI 主题'), settingsOpen ? form : rows,
        { colors: [theme.backgroundColor, theme.primaryColor, theme.accentColor, theme.secondaryColor] }, settingsOpen ? 'ai-form' : 'ai');
    useAndroidBack(native && settingsOpen, () => setSettingsOpen(false));
    if (native) return aiWarningOpen ? <LiteAiLyricWarning mode="enable" onCancel={() => setAiWarningOpen(false)}
        onConfirm={() => { acknowledgeAiLyricWarning(); setAiWarningOpen(false); applyAiLyric(true, aiLyricPackages); }} /> : null;
    return (
        <div className="lt-section lt-ai">
            <div className="lt-heading">
                <h2>{lt("auto.cf2ef064bd", "AI 主题")}</h2>
                <button type="button" className="lt-icon" aria-label={lt("auto.9b372a2f5c", "AI 请求设置")}
                    onClick={() => setSettingsOpen(true)}>
                    <Settings2 size={19} />
                </button>
            </div>
            <section className="lt-ai-theme">
                <div className="lt-theme-sample" style={{ backgroundColor: theme.backgroundColor, color: theme.primaryColor }}>
                    <div className="lt-theme-caption">
                        {lt("auto.c3b14cfbae", "当前主题")}
                        <span className="lt-theme-palette" aria-hidden="true">
                            {[theme.primaryColor, theme.accentColor, theme.secondaryColor].map((color, index) =>
                                <span key={index} style={{ backgroundColor: color }} />)}
                        </span>
                    </div>
                    <strong>{theme.name || controller.cachedName || (controller.hasTheme && lt("auto.d59b2c34aa", "已缓存"))}</strong>
                    {controller.hasTheme
                        ? theme.description && <p>{theme.description}</p>
                        : <p>{lt("auto.e0ab802e10", "还没有主题，先用上次缓存或默认主题")}</p>}
                </div>
                <div className="lt-theme-actions">
                    <button type="button" className="lt-action" onClick={controller.openEditor}>
                        <Wand2 aria-hidden size={17} /><span>{lt("auto.8e4883d644", "打开主题乐园")}</span>
                    </button>
                    <button type="button" className="lt-action" disabled={controller.generating} aria-busy={controller.generating}
                        onClick={() => void controller.generateTheme()}>
                        {controller.generating ? <Loader2 aria-hidden size={17} className="animate-spin" /> : <Sparkles aria-hidden size={17} />}
                        <span>{controller.generating ? lt("auto.3a98deb05d", "正在生成…") : lt("auto.cce21adc16", "用 AI 生成主题")}</span>
                    </button>
                </div>
                {controller.aiError && <div role="alert" className="lt-warning">{controller.aiError}</div>}
            </section>

            <section className="lt-block">
                <PanelRow label={lt("auto.f073390a24", "自动换主题")} hint={lt("auto.2619695cd1", "切歌时优先用这首歌上次缓存的 AI 主题")}>
                    <Toggle checked={controller.autoSwitchEnabled} onChange={controller.changeAutoSwitch} />
                </PanelRow>
                <PanelRow label={lt("auto.288a487ad2", "自动生成主题")}>
                    <Toggle checked={controller.autoGenerateEnabled} onChange={controller.changeAutoGenerate} />
                </PanelRow>
                <div className="lt-generation" role="group" aria-labelledby={sourceHeading}>
                    <span id={sourceHeading}>{lt("auto.12ad86925c", "来源")}</span>
                    <div className="lt-options">
                        {sourceOptions.map(({ label, value }) => (
                            <button key={value} type="button" aria-pressed={controller.generationSource === value}
                                onClick={() => {
                                    if (controller.generationSource !== value) controller.changeGenerationSource(value);
                                }}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            <section className="lt-block">
                <PanelRow label={lt("auto.143903b881", "AI 搜歌词")}
                    hint={lt("auto.ab237aefd7", "只对勾上的平台生效，AI 会先清理歌名再挑歌词")}>
                    <Toggle
                        checked={aiLyricEnabled}
                        onChange={value => {
                            if (value) setAiWarningOpen(true);
                            else applyAiLyric(false, aiLyricPackages);
                        }}
                    />
                </PanelRow>
                <LiteCollapse open={aiLyricEnabled}>
                    <h3>{lt("auto.1f67852396", "生效平台")}</h3>
                    {apps.length === 0 ? (
                        <p className="lt-note">{lt("auto.8782ddfee6", "还没检测到音乐 App，先放首歌试试")}</p>
                    ) : (
                        <div className="lt-platforms">
                            {apps.map(app => {
                                const selected = aiLyricPackages.includes(app.package);
                                return (
                                    <button key={app.package} type="button" className="lt-small" aria-pressed={selected}
                                        onClick={() => applyAiLyric(true, selected
                                            ? aiLyricPackages.filter(pkg => pkg !== app.package)
                                            : [...aiLyricPackages, app.package])}>
                                        {app.label || app.package}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </LiteCollapse>
            </section>

            <section className="lt-block">
                <PanelRow label={lt("auto.eec8625aee", "云缓存")}
                    hint={lt("auto.34f260df0a", "先查云端缓存；别人生成过就直接用，不填密钥也能用")}>
                    <Toggle checked={cloudEnabled} onChange={changeCloudEnabled} />
                </PanelRow>
                <PanelRow label={lt("auto.06fa982ca5", "测延迟")} hint={pingText || lt("auto.b37a56a93d", "（走一次云端）")}>
                    <button type="button" className="lt-small" disabled={pingBusy || !cloudEnabled} onClick={() => void runPing()}>
                        {pingBusy ? <Loader2 size={15} className="animate-spin" /> : <Gauge size={15} />}
                        {pingBusy ? lt("auto.f2f55d7401", "正在检测…") : lt("auto.b3ff0c7392", "检测")}
                    </button>
                </PanelRow>
                <PanelRow label={lt("auto.4b09e00091", "AI 密钥")}
                    hint={hasKey ? lt("auto.cdfab96f75", "已保存") : lt("auto.f4b1eae255", "还没填；云端没命中时没法现算")}>
                    <button type="button" className="lt-small" onClick={() => setSettingsOpen(true)}>
                        {hasKey ? lt("auto.c9c77517fe", "改一下") : lt("auto.a2272f4d48", "去填")}
                    </button>
                </PanelRow>
            </section>
            <p className="lt-note">{lt("auto.8d0a67227f", "主题会缓存在本机，悬浮窗没主题时就用上次的缓存")}</p>
            {settingsOpen && <AiSettingsModal onClose={() => setSettingsOpen(false)} />}
            {aiWarningOpen && (
                <LiteAiLyricWarning
                    mode="enable"
                    onCancel={() => setAiWarningOpen(false)}
                    onConfirm={() => {
                        acknowledgeAiLyricWarning();
                        setAiWarningOpen(false);
                        applyAiLyric(true, aiLyricPackages);
                    }}
                />
            )}
        </div>
    );
}

function AiSettingsModal({ onClose }: { onClose: () => void }) {
    const { closing, close } = useLiteOverlayClose(onClose);
    useAndroidBack(true, close);
    const [initial] = useState(aiSettings);
    const heading = useId();
    const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? 'https://api.openai.com/v1');
    const [model, setModel] = useState(initial?.model ?? 'gpt-4o-mini');
    const [apiKey, setApiKey] = useState('');
    return createPortal(
        <div className={`lite-overlay lt-scrim${closing ? ' lite-overlay-out' : ''}`} onClick={close}>
            <section className="lt-sheet lite-ui-zoom lt-ai-dialog" role="dialog" aria-modal="true"
                aria-labelledby={heading} onClick={event => event.stopPropagation()}>
                <header className="lt-sheet-heading">
                    <h2 id={heading}>{lt("auto.9b372a2f5c", "AI 请求设置")}</h2>
                    <button type="button" className="lt-icon" aria-label={lt("auto.6c14bd7f6f", "关闭")} onClick={close}>
                        <X size={19} />
                    </button>
                </header>
                <form className="lt-sheet-body" onSubmit={event => {
                    event.preventDefault();
                    if (closing) return;
                    setAiSettings(baseUrl, apiKey, model);
                    close();
                }}>
                    <label>
                        {lt("auto.a01993ff68", "Base URL（兼容 OpenAI）")}
                        <input value={baseUrl} inputMode="url" autoCapitalize="off" spellCheck={false}
                            onChange={event => setBaseUrl(event.target.value)} placeholder="https://api.openai.com/v1" />
                    </label>
                    <label>
                        {lt("auto.98fd0cbd9c", "模型")}
                        <input value={model} autoCapitalize="off" spellCheck={false}
                            onChange={event => setModel(event.target.value)} placeholder="gpt-4o-mini" />
                    </label>
                    <label>
                        API Key {initial?.hasKey ? lt("auto.888cf50b3e", "（留空就接着用已存的 Key）") : ''}
                        <input value={apiKey} type="password" autoComplete="off"
                            onChange={event => setApiKey(event.target.value)}
                            placeholder={initial?.hasKey ? '••••••••' : 'sk-...'} />
                    </label>
                    <button type="submit" disabled={closing}>{lt("auto.3e4d78d551", "保存请求设置")}</button>
                    <p>{lt("auto.c8a1f27ea2", "请求由 App 发出，同样的 prompt 只发一次")}</p>
                </form>
            </section>
        </div>,
        document.body,
    );
}
