# 出门清单助手 (Outdoor Checklist Helper)

> 选周几 → 逐项打勾 → 出发。含天气、学习统计、学习日历。

## 项目结构

```
outdoor-checklist/
├── index.html          # 主文件（单文件 HTML 应用）
├── CLAUDE.md           # 本文件
├── .gitignore
├── assets/
│   ├── gym.jpg         # 健身房背景图
│   ├── library.jpg     # 图书馆背景图
│   ├── hero.svg        # README 首图
│   └── screenshot.png  # 应用截图
├── docs/
│   ├── CHANGELOG.md    # 更新日志（与程序内版本同步）
│   └── self-improve.md # 开发教训记录
├── functions/
│   └── api/
│       ├── data.js     # 跨设备数据同步（Cloudflare KV）
│       └── weather.js  # 天气 API 代理（和风天气）
├── sw.js               # Service Worker 离线缓存
└── tests/
    └── test.js         # 自动化测试（14 个测试）
```

## 技术栈

- 纯 HTML + CSS + JS（无构建工具、无依赖）
- 部署在 Cloudflare Pages，支持 PWA 离线访问
- 数据存 Cloudflare KV（通过 API 跨设备同步），localStorage 无直接使用

## 核心功能

1. **日期选择** — 7 个按钮对应周一到周日，每天对应不同日程（健身/图书馆/在家）
2. **动态清单** — 根据日程生成不同的物品清单，可打勾
3. **天气卡片** — 和风天气 API（广州天河），含温度/湿度/风速/逐小时降水
4. **暴雨建议** — 持续大雨时建议居家、穿洞洞鞋
5. **学习统计** — 手动录入学习时长，支持周/日/月视图 + 热力图
6. **学习日历** — 2026.8→2027.6 完整排程，含节假日标注、台风季提醒、路费统计
7. **版本控制** — 内置 v1.0/v2.0 两套日程方案，可一键切换
8. **跨设备同步** — Cloudflare KV 存储，平板/手机/电脑数据一致

## 日程版本

### v2.0（2026-07-23）
| 周几 | 日程 |
|------|------|
| 周一/四/日 | 广州市图书馆 |
| 周二/五 | 广州市图书馆（全天） |
| 周三 | 上午健身房 + 下午东山口图书馆 |
| 周六 | 9:00 图书馆占位 → 9:30 健身房 → 中午回图书馆 |

### v1.0（旧版，2026-07-22）
周二/周五为"在家学习"，周六下午为广州市图书馆。

## 学习日历（AHP 决策结果）

基于 AHP 加权决策矩阵（CR=0.1065），从 2026-08-01 到 2027-06-06 的完整排程：

| 周几 | 目的地 | 路费 | 备注 |
|------|--------|------|------|
| 周一/二/四/五/日 | 📚 广州市图书馆 | 14元 | 12h·美女·氛围 |
| 周三 | 💪→🏖 健身+东山口 | 16元 | 无插座·平板 |
| 周六 | 💪→📚 健身+市图占座 | 18元 | 先占座再健身 |
| 节假日 | 📚 市图（缩短） | 14元 | 9:00-16:00 |

**月均路费**：约 350 元
**数据来源**：`study-location-data.json`

## 开发规则

### 修改代码时
1. 改完后主动验证（跑测试/开浏览器看效果）

### 修改代码后
1. `git add` + `git commit`（写清楚改了什么）
2. `git push` 推送到 GitHub 私有仓库
3. 更新 docs/CHANGELOG.md

### 调试策略
- 遇到 JS 错误 → 先用 `node -e` + jsdom 跑一遍定位，不要盲改
- 遇到样式问题 → 用浏览器 DevTools 看实际渲染
- 每次修复后验证完整功能（不要只验证你改的那一点）

## 数据持久化

| Key | 用途 |
|-----|------|
| `checklist_user_id` | 用户唯一 ID（crypto.randomUUID） |
| `/api/data` (KV) | 跨设备同步：勾选状态 + 学习历史 |

## 外部依赖

- **Cloudflare Pages** — 部署 + KV 存储 + Pages Functions
- **和风天气 API** — `p55xmdkfrf.re.qweatherapi.com`（免费版 5 万次/月），通过 `/api/weather` 代理
- API 失败时 graceful degradation（显示错误提示，不崩溃）

## 已知陷阱

- Unsplash 图片在中国被墙 → 背景图用本地 assets/
- Google Fonts 在中国被墙 → 用系统字体（PingFang SC / 微软雅黑）
- jsdom 测试时 localStorage 需设 `url: 'http://localhost/'`（否则 opaque origin 报错）
- 文件被误删代码时 → 用 `git checkout` 恢复，不要手动重写
- 市图周三闭馆 → 周三安排健身房+东山口
- 东山口无插座 → 只能带平板，电脑用不了

---
