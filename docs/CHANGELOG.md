# 更新日志

## v2.2.0 (2026-07-31)

### 修复
- **HTML 结构修复** — 多余的 `</div>` 闭合标签和缩进错误，导致 DOM 树异常
- **14h 计时器模块恢复** — 计时器的 start/pause/tick/localStorage 持久化全部恢复，修复跨设备同步迁移时丢失的核心功能
- **`restoreVersion` localStorage 泄漏** — 切换日程版本时旧的 `daystate_` key 未清理
- **CSS 清除按钮 inline style** — `clearDataBtn` 的 inline style 提取为 `.reset-btn.danger` 类
- **`_restoreTimerFromStorage` 缺失** — 页面加载时不再从 localStorage 恢复计时器状态

### 清理
- **手动录入弹窗 inline style** — 保留不变（结构简单，提取类无实际收益）

## v2.0.4 (2026-07-26)

### 修复
- **`closeChangelog()` 未定义** — `restoreVersion()` 调用该函数但从未声明，切换版本时会报错崩溃，已添加空函数
- **逐小时天气 CSS 缺失** — JS 生成的 `.wx-hourly`/`.wx-hours`/`.wx-hour` 等类无对应样式，天气预报排版错乱，已补充完整样式
- **低温提示无颜色** — `.wx-tip.cold` 无 CSS 定义，已添加蓝色样式

### 清理
- **删除重复文件** — 移除与 `index.html` 完全相同的 `出门清单助手.html`
- **删除未使用函数** — 移除从未调用的 `wxRainLevel()`

## v2.0.3 (2026-07-26)

### 修复
- **背景图 4K 高清** — 下载 3840x2560(健身房) 和 3840x2252(图书馆) 高清图片到本地 `assets/`
- **天气 6 小时预报** — 显示未来 6 小时逐小时天气（温度/降水概率/图标）
- **图表 Y 轴** — 纵轴标注学习时长刻度（0h / 7h / 14h）

### 重构
- **更新日志从 HTML 移入 CLAUDE.md** — 移除更新日志按钮和模态框，所有版本记录在 CLAUDE.md 中管理
- **移除重复文件** — 桌面只保留项目文件夹，不再有单独的 HTML 文件

## v2.0.2 (2026-07-26)

### 重构
- 天气代码改用 `fetch` + `Promise.all` 并行请求，延迟减半
- 提取 `WX_BASE`/`WX_AUTH`/`WX_LOC` 为模块常量
- 简化错误处理为单行 `.catch()`

## v2.0.1 (2026-07-26)

### 修复
- **背景图不显示** — Unsplash 在中国被墙，改用 CSS 径向渐变（健身日暖紫/图书馆日深蓝）
- **Google Fonts 被墙** — 删除 @import，改用系统字体（PingFang SC / 微软雅黑）
- **JS 语法错误** — `_tSave()` 后有无主代码导致整个脚本无法执行，已删除
- **计时器代码丢失** — 修复过程中误删整个计时器模块（`_T_KEY`/`_T_TOTAL`/`_tToday` 等），已恢复

### 教训
- 修改代码前先建 Git 仓库，否则误删无法恢复
- 每次修改后验证完整功能，不要只看改的那一点
- 遇到 JS 错误先用 jsdom 定位，不要盲改
