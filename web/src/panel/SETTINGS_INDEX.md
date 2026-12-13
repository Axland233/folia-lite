# 设置索引规范

设置搜索用**静态索引**，不在运行时打开菜单扫描：

- 数据：`web/src/panel/liteSettingsStatic.ts`
- 搜索/跳转：`web/src/panel/liteSettingsIndex.ts`
- 原始扫描结果：开发时由设置菜单扫描生成，不再随应用启动

## 新增设置时必须做

1. **在 `LITE_SETTINGS` 里加一条**：
   - `id`：kebab-case，唯一
   - `labelKey`：`t('...')` 的键；没有键时为 `''`
   - `label`：中文 fallback，和界面一致
   - `sectionKey` / `section`：在分区弹层里就填分区标题；顶层留空
   - `kind`：`row` / `select` / `toggle` / `button` / `modal` / `stepper` / `slider`
2. **label 必须和实际渲染文字一致**：搜索按当前语言的文案定位组件。
3. **分区入口必须能打开**：`section` 必须是设置页里能点开的行、页签或弹层标题。
4. 参数控件（滑杆、开关、下拉）也要单独建条目，不能只收录外层面板。

## 行为

- 搜索匹配 5 种语言：中文、繁中、English、Bahasa Indonesia、Tiếng Việt。
- 点结果：打开 `section` 对应的分区/页签/弹层，再滚动到目标并高亮闪一下。
- 是 `modal` / `button` 的项，会顺手点开它的入口。

## 禁止

- 不要恢复运行时扫描；扫描慢且会闪菜单。
- 不要新增一份和 `LITE_SETTINGS` 平行的搜索清单。
