<p align="center">
  <img src="assets/hero.svg" alt="出门清单助手" width="100%">
</p>

<p align="center">
  <strong>选周几 → 逐项打勾 → 出发</strong><br>
  <sub>一个为高中生设计的每周出行清单工具，含天气预报、学习统计和学习日历。</sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/版本-v2.2-a78bfa?style=flat-square" alt="版本">
  <img src="https://img.shields.io/badge/技术栈-纯HTML/CSS/JS-22d3ee?style=flat-square" alt="技术栈">
  <img src="https://img.shields.io/badge/部署-Cloudflare Pages-34d399?style=flat-square" alt="部署">
  <img src="https://img.shields.io/badge/数据存储-KV 跨设备同步-fbbf24?style=flat-square" alt="数据存储">
</p>

---

## 这是什么？

每周重复的出行安排——周一图书馆、周三健身房、周六占座——不需要每次都重新想。

**出门清单助手**把你的周计划变成可交互的清单：选日期 → 看天气 → 逐项打勾 → 出发。所有数据通过 Cloudflare KV 跨设备同步，手机/平板/电脑数据一致。

## 核心功能

| 功能 | 说明 |
|------|------|
| **📅 周计划切换** | 7 个按钮对应周一到周日，每天显示不同日程和物品清单 |
| **🌤️ 实时天气** | 和风天气 API（广州天河），含温度/湿度/逐小时降水预报，主域名失败自动切换备用 |
| **☔ 暴雨提醒** | 检测到下雨时自动提示穿洞洞鞋、带伞 |
| **✅ 可交互清单** | 每个物品可打勾，实时进度条，全部完成显示庆祝 |
| **📊 学习图表** | 周/日/月三种视图，月视图为 GitHub 风格热力图，含统计摘要 |
| **📚 学习日历** | 2026.8→2027.6 完整排程，含节假日标注、台风季提醒、路费统计 |
| **🔄 版本管理** | 内置 v1.0/v2.0 两套日程方案，可一键切换 |
| **☁️ 跨设备同步** | Cloudflare KV 存储，手机/平板/电脑数据一致 |

<p align="center">
  <img src="assets/screenshot.png" alt="出门清单助手截图" width="100%" style="max-width:480px;border-radius:16px;">
</p>

## 日程安排（v2.0）

| 周几 | 日程 | 类型 |
|------|------|------|
| 周一 / 周四 / 周日 | 📚 广州市图书馆 | 图书馆 |
| 周二 / 周五 | 📚 广州市图书馆（全天） | 图书馆 |
| 周三 | 💪 上午健身房 + 📚 下午东山口图书馆 | 健身+图书馆 |
| 周六 | 📚 9:00图书馆占位 → 💪 9:30健身房 → 📚 中午回图书馆 | 健身+图书馆 |

## 快速开始

```bash
# 方式 1：直接双击打开
# 双击 index.html 即可在浏览器中运行

# 方式 2：本地服务器（可选）
cd 出门清单助手
python -m http.server 8080
# 访问 http://localhost:8080
```

**零安装**：不需要 Node.js、npm 或任何构建工具。纯 HTML + CSS + JS，双击即用。

## 项目结构

```
出门清单助手/
├── index.html          # 主文件（单文件应用，1219行）
├── CLAUDE.md           # 项目规范与开发日志
├── study-location-data.json # AHP 决策数据（学习地点选择）
├── sw.js               # Service Worker 离线缓存
├── wrangler.toml       # Cloudflare Pages 配置
├── assets/
│   ├── gym.jpg         # 健身房背景图（3840×2560）
│   ├── library.jpg     # 图书馆背景图（3840×2252）
│   ├── hero.svg        # README 首图
│   └── screenshot.png  # 应用截图
├── docs/
│   ├── CHANGELOG.md    # 更新日志
│   └── self-improve.md # 开发教训记录
├── functions/
│   └── api/
│       ├── data.js     # 跨设备数据同步（Cloudflare KV）
│       └── weather.js  # 天气 API 代理（和风天气）
└── tests/
    └── test.js         # 自动化测试（14 个测试）
```

## 技术细节

### 数据存储

所有数据通过 Cloudflare KV 跨设备同步，刷新页面不丢失：

| Key | 用途 |
|-----|------|
| `checklist_user_id` | 用户唯一 ID（crypto.randomUUID） |
| `/api/data` (KV) | 跨设备同步：勾选状态 + 学习历史 |

### 天气 API

使用[和风天气](https://dev.qweather.com/)免费版（5 万次/月），通过 Cloudflare Pages Function 代理，隐藏 API Key。

API 失败时 graceful degradation：显示错误提示，不影响其他功能。

### 已知限制

- 天气预报只覆盖未来 3 天
- 历史数据最多保留 30 天
- 东山口无插座，只能用平板

## 更新日志

### v2.2 (2026-07-31)
- 删除 14h 学习计时器（用户有意删除）
- 添加学习日历（2026.8→2027.6 完整排程）
- AHP 加权决策矩阵（学习地点选择）
- CSS 结构修复 + 版本号统一
- 路费计算修正

### v2.1 (2026-07-31)
- 迁移到 Cloudflare Pages
- 跨设备数据同步（KV 存储）
- 天气 API 代理（隐藏 Key）
- PWA 离线支持（Service Worker）

### v2.0.5 (2026-07-27)
- 计时器 `_tSave` 节流优化
- 修复跨零时学习进度丢失
- 天气 API 指数退避重试
- 添加自动化测试（16 个测试）
- 添加"清除全部数据"按钮
- 添加 API Key 设置入口

### v2.0.3 (2026-07-26)
- 背景图升级为 4K 高清（本地 assets/）
- 新增未来 6 小时逐小时天气预报
- 图表新增 Y 轴刻度（0h/7h/14h）

### v2.0.2 (2026-07-26)
- 天气代码重构为 fetch + Promise.all 并行请求

### v2.0.1 (2026-07-26)
- 背景图改用 CSS 渐变（修复中国无法访问 Unsplash）
- 删除 Google Fonts（修复中国被墙）
- 重写 JS 修复计时器代码丢失

### v2.0 (2026-07-23)
- 周二/周五从"在家学习"改为"全天图书馆"
- 物品清单更新：电脑替代平板
- 周六流程更新：9:00图书馆占位→9:30健身房→中午回图书馆

[完整更新日志 →](docs/CHANGELOG.md)

## 开发背景

这个工具源自一个实际需求：每周固定的出行安排（图书馆、健身房）每次都要重新想该带什么。与其每次都花时间回忆，不如做一个工具自动提醒。

**设计原则**：
- **零依赖**：不引入任何框架或库，双击即用
- **本地优先**：所有数据存在浏览器，不需要服务器
- **中国可用**：所有外部资源（图片/字体）都考虑了墙的问题
- **渐进增强**：API 失败不影响核心功能

---

<p align="center">
  <sub>Made with ☕ by <a href="https://github.com/kuangketongxue">宾珑</a></sub>
</p>
