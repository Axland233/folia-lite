# Folia-Lite

Folia 的安卓精简版。

歌还是在网易云、QQ 音乐、酷狗这些播放器里放，Lite 通过系统的通知使用权读取当前播放的歌名、歌手、进度和封面，再用 Folia 原版的歌词动画、设置面板、悬浮窗和锁屏把画面显示出来。界面直接复用 Folia 的组件，没有另画一套，所以电脑版长什么样，手机这边基本就是什么样，只是把用不到的地方去掉了。

<p align="center">
  <img src="docs/screenshots/player.webp" width="250" alt="播放页">
  <img src="docs/screenshots/panel.webp" width="250" alt="设置面板">
</p>

<p align="center">
  <img src="docs/screenshots/landscape.webp" width="620" alt="横屏播放">
</p>

<p align="center">
  <img src="docs/screenshots/lyrics-match.webp" width="620" alt="歌词匹配">
</p>

## 悬浮窗

悬浮窗是一层独立的歌词舞台，直接叠在桌面或其他 App 上，触摸穿透，不会挡住下面的操作。歌词和媒体卡片两种样式都在；透明度、显示范围（所有应用 / 仅桌面）和黑白名单都能在设置里改。

<p align="center">
  <img src="docs/screenshots/overlay-lyrics.webp" width="250" alt="桌面上的悬浮歌词">
  <img src="docs/screenshots/overlay-card.webp" width="520" alt="悬浮窗媒体卡片">
</p>

## 能做什么

- **播放页**：打开 App 直接进播放页，没有电台墙；左上角返回就是退出。点空白可以把整套界面收起来，再点一下放回来。右上角的 HUD 投影会镜像画面、拉满亮度并隐藏所有 UI，双击退出。
- **播放胶囊**：上一首 / 下一首两个槽位，上方的快捷行放着字幕调节、歌词样式和睡眠定时；睡眠定时打开后，胶囊上方会显示剩余时间。
- **面板**：右下角的面板有封面、AI、设置、歌词、队列、关于、模组几个页签。设置里包括界面语言、字幕、HUD、歌词样式和背景（带预览选择器）、动画参数、帧率上限、歌词字体、UI 缩放、强制横屏、播放条位置、悬浮窗、妙控窗、Folia 联动、睡眠定时、歌词过滤、歌词缓存等。
- **歌词**：当前歌词来源、时间轴偏移、手动匹配和恢复自动匹配。手动匹配用的是原版窗口，可以按歌名、歌手搜索，右侧会预览歌词，逐字和翻译都有标记。
- **歌词过滤**：接入原版「歌词过滤」的窗口和规则，可以删掉歌词里的版权声明、制作人员信息，也可以按前奏长度决定开头那段留不留。
- **没有歌的时候**：顶部会挂原版的提示卡，10 秒没人操作就自动唤起系统播放器。打开「进入后自动拉起播放」后不再显示倒计时，直接进入加载并尝试唤起；要等音乐真的开始播放，才会把 Lite 拉回前台，避免播放器还没稳定时来回抢前台。
- **通知权限**：没有通知使用权时，先显示全屏的授权说明页，没授权进不去。去系统里打开 Folia-Lite 的开关，回来会自动继续。
- **悬浮窗**：在其他 App 上面只显示歌词舞台，触摸穿透。可以调透明度，选在所有应用或只在桌面显示，也能设置黑白名单。Lite 自己在前台时悬浮窗会藏起来，没歌词时 5 秒后淡出。需要悬浮窗权限；只显示在桌面时还需要「使用情况访问」。
- **锁屏可视化**：锁屏上也能显示歌词舞台，左上角退出，是否开启可以在设置里改。
- **Folia 联动**：可以连同一台手机上的 Folia，也可以连同网段的电脑版 Folia。连上后歌名、进度、歌词、封面和控制都来自 Folia，手机上也能改电脑的歌词样式、背景、动画强度和音量。具体能改哪些，看电脑那边装没装 `folia-link` 模组、是什么版本。
- **全量模式**：设置里的「全量模式」会把当前页面切到 B 站 Toy 上的完整版 Folia。这是单向入口，不写配置，进去之后重启 App 才能回到 Lite。
- **界面语言**：简体中文、繁體中文、English、Bahasa Indonesia、Tiếng Việt，默认跟随系统。
- **横屏**：手机横过来时，设置页会变成两列，播放条挂的控制面板也会铺成整块高度，不再只露一小截；右上角的关闭按钮可以直接收起面板。

## 构建

前端组件直接来自 [`folia-major`](https://github.com/furry-maimai-fork/folia-major)，这个仓库不复制它们的源码。把 `folia-major` 检出到和本仓库同级的目录（也就是 `../folia-major`），保持只读，不要改它。

```bash
# 前端：src 里的 @ 别名指向 ../folia-major/src
cd web
npm install
npm run build        # 输出到 ../app/src/main/assets/webui

# 原生
# local.properties（不要提交）：
#   sdk.dir=D:/Android/sdk
#   folia.storeFile=D:/path/to/your-release.jks
#   folia.storePassword=...
#   folia.keyAlias=...
#   folia.keyPassword=...
./gradlew :app:assembleRelease        # 普通版（WebView）
./gradlew :app:assembleGeckoRelease   # Gecko 内核版
```

本地构建需要 JDK 17 和 Android SDK（compileSdk 36）。`local.properties` 里没有 `folia.*` 时 release 不签名；debug 会退回默认的 debug 签名。签名文件、口令和构建产物都不会进仓库。

普通版和 Gecko 版用的是同一个包名，不能同时装，换版本等于覆盖安装，数据会保留。

## 自动构建

`.github/workflows/android.yml` 会在推送到 `master`、推送 `v*` tag 或手动触发时构建 APK：

- `master` / 手动触发：生成本地 APK 并上传到 Actions artifact；
- `v*` tag：构建签名的普通版 APK，然后用 `softprops/action-gh-release` 建一个 draft Release；
- 版本名取 tag（例如 `v2.1.6` → `2.1.6`），versionCode 由版本名计算：`major * 10000 + minor * 100 + patch`。

仓库 Secrets 里需要配这些：

| Secret | 用途 |
| --- | --- |
| `FOLIA_MAJOR_TOKEN` | 读私有的 `furry-maimai-fork/folia-major`（PAT） |
| `KEYSTORE_BASE64` | 签名 keystore 的 base64（`base64 -w0 file.jks`） |
| `KEYSTORE_PASSWORD` / `KEY_ALIAS` / `KEY_PASSWORD` | 签名口令 |

没有签名 secrets 时，CI 只会出 debug APK，不会发 Release。

Release 里现在只有普通版，Gecko 版要本地跑 `assembleGeckoRelease` 再手动传上去。App 的关于页会读 GitHub Releases 的最新版本来比较版本，原生 `UpdateChecker` 负责这件事，启动时也会查一次。如果仓库是私有的，匿名读不到 Releases API，这时要么把仓库公开，要么用 `-PupdateManifestUrl=...` 指向一个公开的 JSON：

```json
{ "version": "2.1.6", "url": "https://example.com/Folia-Lite-2.1.6.apk" }
```

也可以用 `-PupdateRepo=owner/repo` 换一个 Release 仓库。

## 目录结构

```
app/                原生 Kotlin（通知监听、MediaSession、歌词来源、WebView 桥）
  src/main/java/com/folialite/
  src/main/res/     图标和主题

web/                WebView 前端（Vite，直接引用 ../folia-major 的组件）
  src/app/          桥数据 → 原版 store、整页外壳、权限页
  src/pages/        播放页、妙控窗
  src/panel/        面板各页签、歌词匹配、字幕、歌词动画、设置
  src/i18n/         Lite 自己新增的多语言文案
  src/lite.css      Lite 自己的布局和覆盖规则

docs/screenshots/   README 里用的截图
```

## 许可

本项目用 **GNU Affero General Public License v3.0**，全文见 [LICENSE](LICENSE)。

界面组件来自 [Folia](https://github.com/furry-maimai-fork/folia-major)，Folia 也是 AGPL-3.0；原生壳、桥接代码和 WebView 外壳同样按 AGPL-3.0 提供。分发修改版或者通过网络提供服务时，记得按协议把对应源码一起提供。

## 备注

- `app/src/main/assets/webui` 是前端构建产物，已经放进 `.gitignore`，克隆后先跑一次 `npm run build`。
- 需要 Android SDK（compileSdk 36）和 JDK 17。
- 原版 Folia 的仓库和版权归其作者所有，这个仓库只做 Lite 的壳和原生桥。
