// 由设置菜单静态扫描生成，不是运行时扫描。新增设置后请更新本表（见 SETTINGS_INDEX.md）。
export type StaticSettingEntry = {
    id: string;
    labelKey: string;
    label: string;
    sectionKey: string;
    section: string;
    kind: string;
};

export const LITE_SETTINGS: StaticSettingEntry[] = [
  {
    "id": "language",
    "labelKey": "lite.language.title",
    "label": "语言",
    "sectionKey": "",
    "section": "",
    "kind": "select"
  },
  {
    "id": "scene",
    "labelKey": "ui.scene",
    "label": "场景",
    "sectionKey": "",
    "section": "",
    "kind": "stepper"
  },
  {
    "id": "scene-settings",
    "labelKey": "ui.sceneSettings",
    "label": "场景设置",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "lyric-style",
    "labelKey": "ui.animationMode",
    "label": "歌词样式",
    "sectionKey": "",
    "section": "",
    "kind": "stepper"
  },
  {
    "id": "background-type",
    "labelKey": "options.visualizerBackgroundMode",
    "label": "背景类型",
    "sectionKey": "",
    "section": "",
    "kind": "stepper"
  },
  {
    "id": "subtitle",
    "labelKey": "lite.settings.subtitles",
    "label": "字幕设置",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "hud",
    "labelKey": "lite.settings.hud",
    "label": "HUD 投影",
    "sectionKey": "",
    "section": "",
    "kind": "button"
  },
  {
    "id": "full-mode",
    "labelKey": "lite.settings.fullMode",
    "label": "全量模式",
    "sectionKey": "",
    "section": "",
    "kind": "button"
  },
  {
    "id": "section-playback",
    "labelKey": "lite.settings.playbackSection",
    "label": "播放与屏幕",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "keep-awake",
    "labelKey": "lite.settings.keepAwake",
    "label": "保持屏幕常亮",
    "sectionKey": "lite.settings.playbackSection",
    "section": "播放与屏幕",
    "kind": "toggle"
  },
  {
    "id": "start-in-player",
    "labelKey": "lite.settings.startInPlayer",
    "label": "启动直接进入歌词动画",
    "sectionKey": "lite.settings.playbackSection",
    "section": "播放与屏幕",
    "kind": "toggle"
  },
  {
    "id": "lock-screen-visualizer",
    "labelKey": "lite.settings.lockVisualizer",
    "label": "锁屏显示可视化",
    "sectionKey": "lite.settings.playbackSection",
    "section": "播放与屏幕",
    "kind": "toggle"
  },
  {
    "id": "double-tap-pause",
    "labelKey": "lite.settings.doubleTap",
    "label": "双击暂停/播放",
    "sectionKey": "lite.settings.playbackSection",
    "section": "播放与屏幕",
    "kind": "toggle"
  },
  {
    "id": "swipe-to-skip",
    "labelKey": "lite.settings.swipe",
    "label": "左右滑动切歌",
    "sectionKey": "lite.settings.playbackSection",
    "section": "播放与屏幕",
    "kind": "toggle"
  },
  {
    "id": "section-folia-link",
    "labelKey": "lite.link.title",
    "label": "Folia 联动",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "folia-link-switch",
    "labelKey": "lite.link.switch",
    "label": "Folia 专属遥控器",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "toggle"
  },
  {
    "id": "folia-link-target",
    "labelKey": "lite.link.target",
    "label": "联动目标",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "select"
  },
  {
    "id": "folia-link-network",
    "labelKey": "lite.link.network",
    "label": "局域网",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "row"
  },
  {
    "id": "folia-link-scan",
    "labelKey": "lite.link.scan",
    "label": "扫描",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-scan-qr",
    "labelKey": "lite.link.scanQr",
    "label": "相册扫码",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-pair-code",
    "labelKey": "lite.link.pairCode",
    "label": "配对码",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "row"
  },
  {
    "id": "folia-link-connect",
    "labelKey": "lite.link.connect",
    "label": "连接",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-connected",
    "labelKey": "lite.link.connected",
    "label": "已连接",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "row"
  },
  {
    "id": "folia-link-disconnect",
    "labelKey": "lite.link.disconnect",
    "label": "断开",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-remote-style",
    "labelKey": "ui.animationMode",
    "label": "歌词样式",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "stepper"
  },
  {
    "id": "folia-link-remote-intensity",
    "labelKey": "ui.animationIntensity",
    "label": "动画强度",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-remote-background",
    "labelKey": "options.visualizerBackgroundMode",
    "label": "背景类型",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "stepper"
  },
  {
    "id": "folia-link-remote-reset",
    "labelKey": "lite.common.reset",
    "label": "恢复默认",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-volume",
    "labelKey": "lite.link.volume",
    "label": "Folia 音量",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "slider"
  },
  {
    "id": "folia-link-mute",
    "labelKey": "lite.link.mute",
    "label": "静音",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-open",
    "labelKey": "auto.7a68345a03",
    "label": "打开 Folia",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "button"
  },
  {
    "id": "folia-link-smart-beat",
    "labelKey": "auto.5334113a6b",
    "label": "随拍律动",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "toggle"
  },
  {
    "id": "folia-link-beat-strength",
    "labelKey": "auto.dae713bc7d",
    "label": "轻拍强度",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "slider"
  },
  {
    "id": "folia-link-downbeat-strength",
    "labelKey": "auto.f0335307a0",
    "label": "重拍强度",
    "sectionKey": "lite.link.title",
    "section": "Folia 联动",
    "kind": "slider"
  },
  {
    "id": "section-remote-window",
    "labelKey": "auto.fe9567beee",
    "label": "妙控窗与显示",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "remote-window",
    "labelKey": "auto.4acf1a0a47",
    "label": "妙控窗",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "toggle"
  },
  {
    "id": "remote-filter",
    "labelKey": "auto.954c5db889",
    "label": "仅在指定应用显示",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "row"
  },
  {
    "id": "remote-filter-mode",
    "labelKey": "auto.8f74cd015b",
    "label": "白名单",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "button"
  },
  {
    "id": "remote-app-picker",
    "labelKey": "auto.9ec480c1e4",
    "label": "选择应用",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "modal"
  },
  {
    "id": "remote-opacity",
    "labelKey": "auto.a99520dcf0",
    "label": "妙控窗透明度",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "slider"
  },
  {
    "id": "remote-color",
    "labelKey": "auto.5ee9e65833",
    "label": "妙控窗颜色",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "row"
  },
  {
    "id": "remote-scale",
    "labelKey": "auto.ef409d15fc",
    "label": "妙控窗大小",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "slider"
  },
  {
    "id": "remote-background",
    "labelKey": "auto.32c6aac05f",
    "label": "妙控窗背景",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "select"
  },
  {
    "id": "remote-next-line",
    "labelKey": "auto.b8f6f88f90",
    "label": "下一行内容",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "select"
  },
  {
    "id": "remote-lock",
    "labelKey": "auto.371aff3576",
    "label": "锁定妙控窗",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "toggle"
  },
  {
    "id": "remote-expand-cover",
    "labelKey": "auto.30a241f800",
    "label": "展开封面",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "toggle"
  },
  {
    "id": "remote-text-shade",
    "labelKey": "auto.cdee449a5d",
    "label": "文字底衬",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "toggle"
  },
  {
    "id": "system-bars",
    "labelKey": "auto.4082810b96",
    "label": "始终显示状态栏和导航栏",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "toggle"
  },
  {
    "id": "ui-scale",
    "labelKey": "auto.7fec9db5d2",
    "label": "界面缩放",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "slider"
  },
  {
    "id": "bottom-bar-position",
    "labelKey": "auto.bd0f957da9",
    "label": "播放条位置",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "button"
  },
  {
    "id": "queue",
    "labelKey": "auto.d319af5a70",
    "label": "播放队列",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "modal"
  },
  {
    "id": "force-landscape",
    "labelKey": "auto.61b70867d6",
    "label": "强制横屏",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "toggle"
  },
  {
    "id": "force-landscape-targets",
    "labelKey": "auto.ae43d3746a",
    "label": "应用到",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "row"
  },
  {
    "id": "sleep-timer",
    "labelKey": "auto.d0530780e5",
    "label": "睡眠定时",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "row"
  },
  {
    "id": "sleep-timer-duration",
    "labelKey": "auto.29d0552d2e",
    "label": "时长",
    "sectionKey": "auto.fe9567beee",
    "section": "妙控窗与显示",
    "kind": "button"
  },
  {
    "id": "section-overlay",
    "labelKey": "auto.192d9f2d9a",
    "label": "悬浮窗与唤醒",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "overlay",
    "labelKey": "auto.1727a144e2",
    "label": "悬浮窗",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "toggle"
  },
  {
    "id": "overlay-filter",
    "labelKey": "auto.954c5db889",
    "label": "仅在指定应用显示",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "row"
  },
  {
    "id": "overlay-filter-mode",
    "labelKey": "auto.8f74cd015b",
    "label": "白名单",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "button"
  },
  {
    "id": "overlay-app-picker",
    "labelKey": "auto.9ec480c1e4",
    "label": "选择应用",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "modal"
  },
  {
    "id": "overlay-all-apps",
    "labelKey": "auto.90d030871f",
    "label": "在所有应用上显示",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "toggle"
  },
  {
    "id": "overlay-opacity",
    "labelKey": "auto.ee57a11285",
    "label": "悬浮窗透明度",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "slider"
  },
  {
    "id": "fixed-wake",
    "labelKey": "auto.48f51d41cf",
    "label": "固定唤醒平台",
    "sectionKey": "auto.192d9f2d9a",
    "section": "悬浮窗与唤醒",
    "kind": "toggle"
  },
  {
    "id": "section-performance",
    "labelKey": "auto.b0c4b91e68",
    "label": "性能与歌词",
    "sectionKey": "",
    "section": "",
    "kind": "modal"
  },
  {
    "id": "spectrum",
    "labelKey": "auto.75c6d62b5d",
    "label": "频谱",
    "sectionKey": "auto.b0c4b91e68",
    "section": "性能与歌词",
    "kind": "modal"
  },
  {
    "id": "frame-rate-limit",
    "labelKey": "auto.0eec16c845",
    "label": "限制帧率",
    "sectionKey": "auto.b0c4b91e68",
    "section": "性能与歌词",
    "kind": "toggle"
  },
  {
    "id": "frame-rate-cap",
    "labelKey": "auto.dc812f3998",
    "label": "帧率上限",
    "sectionKey": "auto.b0c4b91e68",
    "section": "性能与歌词",
    "kind": "select"
  },
  {
    "id": "lyric-cache",
    "labelKey": "auto.c84dabe1f2",
    "label": "歌词缓存",
    "sectionKey": "auto.b0c4b91e68",
    "section": "性能与歌词",
    "kind": "button"
  },
  {
    "id": "lyric-font",
    "labelKey": "auto.21b2f078f8",
    "label": "歌词字体",
    "sectionKey": "auto.b0c4b91e68",
    "section": "性能与歌词",
    "kind": "modal"
  },
  {
    "id": "lyric-font-size",
    "labelKey": "auto.6638e3e98c",
    "label": "歌词字号",
    "sectionKey": "auto.b0c4b91e68",
    "section": "性能与歌词",
    "kind": "slider"
  },
  {
    "id": "style-params-reset",
    "labelKey": "lite.common.reset",
    "label": "恢复默认",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "button"
  },
  {
    "id": "random-pool",
    "labelKey": "auto.2cd0556c6f",
    "label": "随机动画池",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "row"
  },
  {
    "id": "segmentation",
    "labelKey": "auto.39c3d975f3",
    "label": "拆词",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "modal"
  },
  {
    "id": "cappella-avatar-source",
    "labelKey": "auto.820e418e70",
    "label": "头像来源",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "select"
  },
  {
    "id": "cappella-avatar-upload",
    "labelKey": "auto.b791813dd2",
    "label": "上传自定义头像",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "button"
  },
  {
    "id": "cappella-avatar-clear",
    "labelKey": "auto.84fcd70d42",
    "label": "清空",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "button"
  },
  {
    "id": "cappella-emoji-show",
    "labelKey": "auto.edd122154b",
    "label": "显示表情包",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "toggle"
  },
  {
    "id": "cappella-emoji-source",
    "labelKey": "auto.bff589c7aa",
    "label": "表情包来源",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "select"
  },
  {
    "id": "cappella-emoji-upload",
    "labelKey": "auto.f659bc5c52",
    "label": "上传自定义表情包",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "button"
  },
  {
    "id": "cappella-emoji-clear",
    "labelKey": "auto.84fcd70d42",
    "label": "清空",
    "sectionKey": "",
    "section": "歌词样式参数",
    "kind": "button"
  },
  {
    "id": "background-params-reset",
    "labelKey": "lite.common.reset",
    "label": "恢复默认",
    "sectionKey": "",
    "section": "背景参数",
    "kind": "button"
  },
  {
    "id": "subtitle-hide",
    "labelKey": "options.hidePlayerTranslationSubtitle",
    "label": "隐藏底部字幕层",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "toggle"
  },
  {
    "id": "subtitle-rows",
    "labelKey": "options.subtitleOverlayRows",
    "label": "底部字幕行数",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "select"
  },
  {
    "id": "subtitle-row-1",
    "labelKey": "options.subtitleOverlayRow1",
    "label": "第一行",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "select"
  },
  {
    "id": "subtitle-row-2",
    "labelKey": "options.subtitleOverlayRow2",
    "label": "第二行",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "select"
  },
  {
    "id": "subtitle-row-3",
    "labelKey": "options.subtitleOverlayRow3",
    "label": "第三行",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "select"
  },
  {
    "id": "subtitle-opacity",
    "labelKey": "options.subtitleOverlayOpacity",
    "label": "字幕透明度",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "slider"
  },
  {
    "id": "subtitle-background",
    "labelKey": "options.subtitleOverlayBackground",
    "label": "字幕背景",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "toggle"
  },
  {
    "id": "subtitle-upcoming-blur",
    "labelKey": "options.subtitleUpcomingLyricsBlur",
    "label": "下一句歌词添加模糊效果",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "toggle"
  },
  {
    "id": "subtitle-font-scale",
    "labelKey": "options.subtitleFontScale",
    "label": "字幕缩放",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "slider"
  },
  {
    "id": "subtitle-content-mode",
    "labelKey": "options.subtitleContentMode",
    "label": "副字幕内容",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "select"
  },
  {
    "id": "subtitle-more",
    "labelKey": "commandPalette.subtitleSettingsMore",
    "label": "更多选项",
    "sectionKey": "auto.140a1e618f",
    "section": "字幕设置",
    "kind": "button"
  },
  {
    "id": "sleep-timer-enabled",
    "labelKey": "commandPalette.sleepTimerTitle",
    "label": "睡眠定时",
    "sectionKey": "commandPalette.sleepTimerTitle",
    "section": "睡眠定时",
    "kind": "toggle"
  },
  {
    "id": "sleep-timer-hours",
    "labelKey": "commandPalette.sleepTimerHoursLabel",
    "label": "小时",
    "sectionKey": "commandPalette.sleepTimerTitle",
    "section": "睡眠定时",
    "kind": "row"
  },
  {
    "id": "sleep-timer-minutes",
    "labelKey": "commandPalette.sleepTimerMinutesLabel",
    "label": "分钟",
    "sectionKey": "commandPalette.sleepTimerTitle",
    "section": "睡眠定时",
    "kind": "row"
  },
  {
    "id": "font-follow-system",
    "labelKey": "auto.f4bbd91f79",
    "label": "跟随系统",
    "sectionKey": "auto.21b2f078f8",
    "section": "歌词字体",
    "kind": "button"
  },
  {
    "id": "font-sans",
    "labelKey": "auto.bb5a848bbe",
    "label": "无衬线",
    "sectionKey": "auto.21b2f078f8",
    "section": "歌词字体",
    "kind": "button"
  },
  {
    "id": "font-serif",
    "labelKey": "auto.ccf2a47918",
    "label": "衬线",
    "sectionKey": "auto.21b2f078f8",
    "section": "歌词字体",
    "kind": "button"
  },
  {
    "id": "font-mono",
    "labelKey": "auto.c49fc647ae",
    "label": "等宽",
    "sectionKey": "auto.21b2f078f8",
    "section": "歌词字体",
    "kind": "button"
  },
  {
    "id": "font-upload",
    "labelKey": "auto.f8a3605668",
    "label": "上传自定义字体",
    "sectionKey": "auto.21b2f078f8",
    "section": "歌词字体",
    "kind": "button"
  },
  {
    "id": "font-clear",
    "labelKey": "auto.7b15e5e8e7",
    "label": "清除",
    "sectionKey": "auto.21b2f078f8",
    "section": "歌词字体",
    "kind": "button"
  },
  {
    "id": "spectrum-enabled",
    "labelKey": "auto.7e0a1903b2",
    "label": "启用频谱",
    "sectionKey": "auto.75c6d62b5d",
    "section": "频谱",
    "kind": "toggle"
  },
  {
    "id": "spectrum-source",
    "labelKey": "auto.dae2e94cda",
    "label": "来源（任选一种）",
    "sectionKey": "auto.75c6d62b5d",
    "section": "频谱",
    "kind": "select"
  },
  {
    "id": "spectrum-file",
    "labelKey": "auto.21a6f5a8d9",
    "label": "选择文件",
    "sectionKey": "auto.75c6d62b5d",
    "section": "频谱",
    "kind": "button"
  },
  {
    "id": "spectrum-reauthorize",
    "labelKey": "auto.203ccc8c45",
    "label": "重新授权",
    "sectionKey": "auto.75c6d62b5d",
    "section": "频谱",
    "kind": "button"
  },
  {
    "id": "spectrum-gain",
    "labelKey": "auto.b8793a3e9f",
    "label": "频谱增益",
    "sectionKey": "auto.75c6d62b5d",
    "section": "频谱",
    "kind": "slider"
  },
  {
    "id": "segmentation-import",
    "labelKey": "auto.26261fddaf",
    "label": "粘贴用 / 分隔的分词结果，每行一句歌词",
    "sectionKey": "auto.9e2d5718bb",
    "section": "歌词分词",
    "kind": "row"
  },
  {
    "id": "segmentation-import-save",
    "labelKey": "auto.851cadb116",
    "label": "导入并保存",
    "sectionKey": "auto.9e2d5718bb",
    "section": "歌词分词",
    "kind": "button"
  },
  {
    "id": "app-filter-mode",
    "labelKey": "auto.8f74cd015b",
    "label": "白名单",
    "sectionKey": "auto.9ec480c1e4",
    "section": "选择应用",
    "kind": "button"
  },
  {
    "id": "app-filter-search",
    "labelKey": "auto.897fdfef89",
    "label": "搜索应用",
    "sectionKey": "auto.9ec480c1e4",
    "section": "选择应用",
    "kind": "row"
  },
  {
    "id": "app-filter-save",
    "labelKey": "auto.fadf24dbc5",
    "label": "保存",
    "sectionKey": "auto.9ec480c1e4",
    "section": "选择应用",
    "kind": "button"
  },
  {
    "id": "ai-theme-editor",
    "labelKey": "auto.8e4883d644",
    "label": "打开主题乐园",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "button"
  },
  {
    "id": "ai-generate-theme",
    "labelKey": "auto.cce21adc16",
    "label": "用 AI 生成主题",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "button"
  },
  {
    "id": "ai-request-settings",
    "labelKey": "auto.9b372a2f5c",
    "label": "AI 请求设置",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "modal"
  },
  {
    "id": "ai-lyric-match",
    "labelKey": "auto.143903b881",
    "label": "AI 歌词匹配",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "toggle"
  },
  {
    "id": "ai-lyric-platforms",
    "labelKey": "auto.1f67852396",
    "label": "生效平台（通知来源）",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "row"
  },
  {
    "id": "ai-cloud-cache",
    "labelKey": "auto.eec8625aee",
    "label": "云缓存",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "toggle"
  },
  {
    "id": "ai-cloud-ping",
    "labelKey": "auto.b3ff0c7392",
    "label": "检测",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "button"
  },
  {
    "id": "ai-key",
    "labelKey": "auto.4b09e00091",
    "label": "AI 密钥",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "row"
  },
  {
    "id": "ai-auto-switch",
    "labelKey": "auto.f073390a24",
    "label": "自动切换主题",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "toggle"
  },
  {
    "id": "ai-auto-generate",
    "labelKey": "auto.288a487ad2",
    "label": "自动生成主题",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "toggle"
  },
  {
    "id": "ai-generation-source",
    "labelKey": "auto.12ad86925c",
    "label": "生成来源",
    "sectionKey": "lite.tab.ai",
    "section": "AI",
    "kind": "select"
  },
  {
    "id": "ai-base-url",
    "labelKey": "auto.a01993ff68",
    "label": "Base URL（OpenAI 兼容）",
    "sectionKey": "auto.9b372a2f5c",
    "section": "AI 请求设置",
    "kind": "row"
  },
  {
    "id": "ai-model",
    "labelKey": "auto.98fd0cbd9c",
    "label": "模型",
    "sectionKey": "auto.9b372a2f5c",
    "section": "AI 请求设置",
    "kind": "row"
  },
  {
    "id": "ai-api-key",
    "labelKey": "",
    "label": "API Key",
    "sectionKey": "auto.9b372a2f5c",
    "section": "AI 请求设置",
    "kind": "row"
  },
  {
    "id": "ai-save-request",
    "labelKey": "auto.3e4d78d551",
    "label": "保存请求设置",
    "sectionKey": "auto.9b372a2f5c",
    "section": "AI 请求设置",
    "kind": "button"
  },
  {
    "id": "lyrics-source",
    "labelKey": "localMusic.lyrics",
    "label": "歌词",
    "sectionKey": "lite.tab.lyrics",
    "section": "歌词",
    "kind": "row"
  },
  {
    "id": "lyrics-restore-auto",
    "labelKey": "auto.c28214a1b6",
    "label": "恢复自动匹配",
    "sectionKey": "lite.tab.lyrics",
    "section": "歌词",
    "kind": "button"
  },
  {
    "id": "lyrics-offset",
    "labelKey": "localMusic.lyricTimelineOffset",
    "label": "时间轴偏移",
    "sectionKey": "lite.tab.lyrics",
    "section": "歌词",
    "kind": "stepper"
  },
  {
    "id": "lyrics-manual-match",
    "labelKey": "auto.c764ec09d8",
    "label": "手动匹配歌词",
    "sectionKey": "lite.tab.lyrics",
    "section": "歌词",
    "kind": "modal"
  },
  {
    "id": "mods-file-manager",
    "labelKey": "auto.3f2244c98f",
    "label": "文件管理",
    "sectionKey": "lite.tab.mods",
    "section": "模组",
    "kind": "modal"
  },
  {
    "id": "mods-market",
    "labelKey": "auto.b068ec5449",
    "label": "模组市场",
    "sectionKey": "lite.tab.mods",
    "section": "模组",
    "kind": "modal"
  },
  {
    "id": "mods-import",
    "labelKey": "auto.1838167ae8",
    "label": "导入 zip",
    "sectionKey": "lite.tab.mods",
    "section": "模组",
    "kind": "button"
  },
  {
    "id": "mods-uninstall",
    "labelKey": "auto.200cf1550d",
    "label": "卸载",
    "sectionKey": "lite.tab.mods",
    "section": "模组",
    "kind": "button"
  },
  {
    "id": "market-refresh",
    "labelKey": "auto.968f198d53",
    "label": "刷新模组市场",
    "sectionKey": "auto.b068ec5449",
    "section": "模组市场",
    "kind": "button"
  },
  {
    "id": "market-back",
    "labelKey": "auto.3000dda0db",
    "label": "返回模组",
    "sectionKey": "auto.b068ec5449",
    "section": "模组市场",
    "kind": "button"
  },
  {
    "id": "market-install",
    "labelKey": "auto.087db63ab1",
    "label": "安装",
    "sectionKey": "auto.b068ec5449",
    "section": "模组市场",
    "kind": "button"
  },
  {
    "id": "market-uninstall",
    "labelKey": "auto.200cf1550d",
    "label": "卸载",
    "sectionKey": "auto.b068ec5449",
    "section": "模组市场",
    "kind": "button"
  },
  {
    "id": "file-manager-refresh",
    "labelKey": "auto.38108eaa1d",
    "label": "刷新",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-up",
    "labelKey": "auto.53addb32d4",
    "label": "上一级",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-copy",
    "labelKey": "auto.5aaea46c43",
    "label": "复制到对面",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-move",
    "labelKey": "auto.f32ed3aae7",
    "label": "移动到对面",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-export",
    "labelKey": "auto.cbb4a8c211",
    "label": "导出 ZIP 到对面",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-delete",
    "labelKey": "auto.3755f56f2f",
    "label": "删除",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-extract",
    "labelKey": "auto.8fe8a1ec62",
    "label": "解压到模组目录",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "file-manager-authorize",
    "labelKey": "auto.762ec4b3a1",
    "label": "去授权",
    "sectionKey": "auto.3f2244c98f",
    "section": "文件管理",
    "kind": "button"
  },
  {
    "id": "about-check-update",
    "labelKey": "auto.a6df38586d",
    "label": "检查更新",
    "sectionKey": "lite.tab.about",
    "section": "关于",
    "kind": "button"
  },
  {
    "id": "about-download",
    "labelKey": "auto.d1bf0f4018",
    "label": "下载页",
    "sectionKey": "lite.tab.about",
    "section": "关于",
    "kind": "button"
  },
  {
    "id": "about-repo",
    "labelKey": "auto.d59f6e2837",
    "label": "本版本仓库",
    "sectionKey": "lite.tab.about",
    "section": "关于",
    "kind": "button"
  },
  {
    "id": "about-join-group",
    "labelKey": "about.joinGroup",
    "label": "加入 QQ 群",
    "sectionKey": "lite.tab.about",
    "section": "关于",
    "kind": "modal"
  },
  {
    "id": "group-copy",
    "labelKey": "auto.f596ae9e05",
    "label": "复制群号",
    "sectionKey": "auto.37f93489f1",
    "section": "加入 Folia 交流群",
    "kind": "button"
  }
];
