# 出门清单助手 (Outdoor Checklist Helper)

> 选周几 → 逐项打勾 → 出发。含天气。

## 项目结构

```
outdoor-checklist/
├── index.html          # 主文件（单文件 HTML 应用）
├── CLAUDE.md           # 本文件
├── .gitignore
├── .pagesignore        # CF Pages 部署排除（README 图保留、不上 CDN）
├── _headers            # CF Pages 响应头（CSP/HSTS + Cache-Control）
├── assets/
│   ├── gym.jpg         # 健身房背景图
│   ├── library.jpg     # 图书馆背景图
│   ├── hero.svg        # README 首图（.pagesignore 排除）
│   └── screenshot.png  # 应用截图（.pagesignore 排除）
├── docs/
│   ├── CHANGELOG.md    # 更新日志（与程序内版本同步）
│   └── self-improve.md # 开发教训记录
├── functions/
│   ├── _middleware.js  # 硬拦仓库内部文件（CLAUDE/docs/tests/wrangler.toml 等 404；.pagesignore 实测不生效）
│   └── api/
│       ├── data.js     # 跨设备数据同步（Cloudflare KV + ALLOWED_USER_ID 门禁 + dsDates 白名单）
│       └── weather.js  # 天气 API 代理（和风天气）
├── sw.js               # Service Worker 离线缓存（CI 每次部署注入 build hash 强制重装）
└── tests/
    └── test.js         # 自动化测试（89 个测试）
```

## 技术栈

- 纯 HTML + CSS + JS（无构建工具、无依赖）
- 部署在 Cloudflare Pages，支持 PWA 离线访问
- 数据存 Cloudflare KV（通过 API 跨设备同步）；localStorage 只用于镜像（`oc_state_mirror`，断网兜底）与快照（`oc_snapshots`，危险操作前回滚），业务真源仍是 KV

## 核心功能

1. **日期选择** — 7 个按钮对应周一到周日，每天对应不同日程（健身/图书馆）
2. **动态清单** — 根据日程生成不同的物品清单，可打勾
3. **天气卡片** — 和风天气 API（广州天河），含温度/湿度/风速/降水概率。展示分两态：**今天**显示从当前整点起未来 6 小时逐小时天气；**明天到第 6 天**每天展示三个重点时段（6~7点 / 12~15点 / 20~22点）的**逐小时卡片**（每小时独立：时间+图标+温度+降水%，下雨时段标题变蓝，不再合并综合卡片）。标题栏右侧有「全天详情 ›」按钮，打开底部抽屉看当天 0~23 点逐小时的天气/温度/降水概率/风/湿度
4. **暴雨提醒** — 今天 06:00~09:00 预报暴雨/大暴雨/特大暴雨时，天气区顶部弹出醒目 banner（红橙警示色，非朱砂红签名色）；持续大雨时建议居家、穿洞洞鞋
5. **版本控制** — 内置 v1.0/v2.0 两套日程方案，可一键切换
6. **跨设备同步** — Cloudflare KV 存储，平板/手机/电脑数据一致

## 日程版本

详见 `index.html` 中 `VERSIONS` 数组（v2.0 为 VERSIONS[0]，v1.0 为 VERSIONS[1]）。

## 开发规则

### 修改代码时
1. 改完后主动验证（跑测试/开浏览器看效果）

### 修改代码后
1. `git add` + `git commit`（写清楚改了什么）
2. `git push` 推送到 GitHub 私有仓库
3. 更新 docs/CHANGELOG.md
4. **部署到线上** — `git push origin main` 即触发 GitHub Actions 自动部署（`npm install` → `node tests/test.js` → 注入 sw.js build hash → `wrangler pages deploy`）。**无本地 wrangler 认证，不能本地 deploy**，只能走 push → CI。CI 红（测试挂）则不部署，线上保持旧版。
5. **线上验证** — 部署后必须 `curl` 检查线上版本号 + 具体代码特征（不要看版本号徽章，看实际内容），确认更新到位
6. **正确性红线** — 提交和部署前必须跑测试（`node tests/test.js`）且全部通过；测试不通过禁止 push、禁止部署。禁止把未验证的代码推送到线上，防止无法回退

### 调试策略
- 遇到 JS 错误 → 先用 `node -e` + jsdom 跑一遍定位，不要盲改
- 遇到样式问题 → 用浏览器 DevTools 看实际渲染
- 每次修复后验证完整功能（不要只验证你改的那一点）

### 部署与发版
1. **部署命令**：`wrangler pages deploy . --project-name=outdoor-checklist --branch=main`（必须带 `--branch=main`，否则进 Preview 不更新主域名）
2. **静态资源缓存**：HTML 已 stale-while-revalidate 自动更新（秒开+后台刷新），发版不用改；但静态资源（`assets/*.jpg`、`manifest.json`）仍 cache-first，改动它们后必须升级 `sw.js` 的 `CACHE_NAME`（如 v2.3.1 → v2.4.0）强制清缓存
3. **部署后验证**：`curl -s https://outdoor-checklist.pages.dev/ | grep -oE '<div class="announcement[^"]*"'` 检查**具体代码特征**（不要看版本号徽章，那是硬编码文本不可靠）
4. **推送即部署**：`git push origin main` → GitHub Actions 跑测试并部署（本地无 wrangler 认证，不要试图本地 deploy）

## 数据持久化

| Key | 用途 |
|-----|------|
| `checklist_user_id` | 用户唯一 ID（crypto.randomUUID） |
| `/api/data` (KV) | 跨设备同步：勾选状态 |

## 外部依赖

- **Cloudflare Pages** — 部署 + KV 存储 + Pages Functions
- **和风天气 API** — `p55xmdkfrf.re.qweatherapi.com`（免费版 5 万次/月），通过 `/api/weather` 代理
  - 🔴 凭据只从环境变量读（`WEATHER_KEY` / `WEATHER_ID`），**源码里不许再写死**。
    由 `deploy.yml` 的 `wrangler pages secret bulk` 从 GitHub Secrets 注入；缺 secret 时 CI 直接 `exit 1` 不部署
  - 和风的 `weather/7d`（日预报）与 `weather/168h`（逐小时）是**两套独立产品**，数值会差几度。
    任何「取当天温度上下限」的地方只能从其中一套算，**不许混用**（v2.11.1 的严重 bug 就是这么来的）
- API 失败时 graceful degradation（显示错误提示，不崩溃）

## 设计令牌与视觉不变量（v2.14.0 定版，优先级高于旧视觉段）

- 视觉方向 = **玄墨绢本 + 古铜金细线 + 朱砂印章**。禁止出现冷蓝硬编码 `rgba(10,13,24` / `rgba(11,15,22` / `rgba(18,23,34`；`--blue` 必须保持真蓝 `#86b4e4`（雨/冷语义），不许再与 `--gold` 同值。
- 清单项三种状态层级不可合并：**未勾必带**（暖金微底 + `box-shadow:inset 3px 0 0` 朱砂棱 + 右侧竖排「必带」印章 `content:"必\A 带"`）> 未勾普通 > 已勾选（安静退场）。`label` 右侧 `padding-right ≥ 56px` 防印章压字。
- 星期格 `.badge` 用 `position:static` 跟文字同行，**禁止**改回绝对定位右上角（会压周三/周六的字）；`.day-btn` 底部预留 padding 给 `今/明`。
- 分区标题用 3px 朱砂短棱（`.section-title::before{content:""}`），不要用 `"○" counter` 方块（会渲染成 `○1` 乱码感）。
- `theme-color`（index.html）与 `manifest.json` 的 `theme_color` / `background_color` 三处统一 `#13100d`。

## 已知陷阱

- Unsplash 图片在中国被墙 → 背景图用本地 assets/
- Google Fonts 在中国被墙 → 用系统字体（PingFang SC / 微软雅黑）
- jsdom 测试时 localStorage 需设 `url: 'http://localhost/'`（否则 opaque origin 报错）
- 文件被误删代码时 → 用 `git checkout` 恢复，不要手动重写
- **周三 = 上午健身房 + 下午回家**（v2.8.0 改回，v2.5.4~v2.7.2 为下午东山口图书馆，v2.4.7~v2.5.3 曾为下午回家）——只带健身房装备：运动袋/大毛巾/紧身衣/换洗衣服/手表/洞洞鞋/手机（签到）+通用必备羊城通/钥匙/耳机，**不带平板/平板充电器/笔袋/水杯/纸巾/雨伞**；**周六 = 上午健身房 + 下午广州市图书馆负一层自修区**（v2.5.2 起改）——上午健身房签到用手机（签到）连麦当劳 WiFi 截图二维码给工作人员扫。周六下午去广州市图书馆（gymLib 清单：健身装备+手机（签到）+平板+平板充电器+笔袋（v2.10.0 起必带）/水杯/纸巾/雨伞+通用必备羊城通/钥匙，不带电脑/鼠标/普通手机）。**手机文案按日区分（v2.5.8 起）**——周二/五（lib/home）「手机（辅助电脑登录微信抢免费健身房票）」，周一/四/日（libBook）「手机（辅助电脑连上广州市图书馆网络）」；周三/六保留手机（签到）用于健身房签到；平板用途=登录小鹅通+传请辨文章（**平板 + 平板充电器 = 周二 / 周五 / 周六带，这是v2.8.0 起的现役规则**；沿革见下一条。周六下午清单：健身装备+手机（签到）+平板+平板充电器+笔袋/水杯/纸巾/雨伞+通用必备羊城通/钥匙，不带电脑/鼠标/普通手机）
- 周一/二/四/五 = 广州市图书馆负一层自修区（libBook 带书 / lib 全天；v2.15.0 起目的地统一写「负一层自修区」，不再写东山口/北楼6楼），必带电脑+鼠标+鼠标垫+鼠标备用电池（v2.4.7 起非周三六加；周二/周五另加平板+平板充电器，v2.7.1 起；libBook 的周一/四/日仍不带平板），带手机（v2.5.8 起分日：周二/五抢票文案、周一/四/日连广图网络文案）；英语一轮复习书**仅周一带**（v2.9.0 改，此前 v2.6.0~v2.8.1 为全周都不带）
- **必带物品加粗标记**（v2.5.7 引入，v2.5.8 收窄，v2.6.1 扩，v2.10.0 加周六笔袋，v2.11.0 加周二/五平板充电器）— 「家里钥匙」+「手机」（含手机（签到））+「耳机」（v2.6.1 起，所有日期含 v1.0 方案）加 `important`；羊城通 v2.5.7 曾标，v2.5.8 起取消。**v2.10.0 起周六（`gymLib`）的「笔袋」也标必带；v2.11.0 起周二/周五（`lib`）的「平板充电器」标必带（周六同款不标）**。⚠️ 只改 `gymLib` 里那一处即可 —— `lib`/`libBook` 里的同名「笔袋」是各自容器内的独立 DOM 节点，加 `important` 不会串到别的天；但测试里那条「必带只能是家里钥匙/手机/耳机」的反向断言必须同步改写（已在v2.10.0 改掉并写明沿革）。加 `important` **不改进度分母**（`updateProgress` 按 `.item:not(.hidden)` 计数），也不改物品文案（勾选按物品名存，改文案才换 key）
- **英语一轮复习书仅周一带（v2.9.0）** — v2.5.8 曾改到周三/六，v2.6.0~v2.8.1 全周都不带，v2.9.0 按用户要求改为**仅周一带**（`libBook` 内 + `data-day-only="1"`）。这条与测试「英语一轮复习书仅周一带」是同一条契约，改一处必须改另一处
- **按天专属物品走 `data-day-only`（v2.9.0 定版）** — 想给某一天单独加物品，**不要新建独立清单**，给该物品的 type 加 `day:1`（`_bItem` 解析成 `data-day-only="1"`），显隐在 `selectDay` 里按 `indexOf(String(day))>=0` 判。插入位置固定在平板段之后、`_prevDay` 之前（即 `_restoreDayState` 之后）—— 插早了会被恢复逻辑把隐藏项重新勾上
- **平板 + 平板充电器 = 周二 / 周五 / 周六带（v2.8.0 起的现役规则）** — 沿革：v2.6.2 仅周二/周三 → v2.7.1~v2.7.2 周二/三/五/六 → **v2.8.0 起周二/五/六**（周三改下午回家故不再带）。周二/周五共用同一份 `lib` 清单，周六 `gymLib` 清单内含平板项，故平板项在 DOM 里常驻、由 `selectDay` 按 `day===2||day===5||day===6` 加/去 `.hidden`，隐藏时同步 `remove("checked")`；`updateProgress` 用 `.item:not(.hidden)` 计数，周一/四/日分母不受影响。v1.0 方案同一规则自动生效（gym=周三、gymLib=周六显示，lib=周一/四/日隐藏；v1.0 的周二/周五是 home，清单里本就没有平板项）。**不要为周二或周六复制独立清单，也不要动 `data-dev` 元素的 inline display**
- **`dayStates` 键名与类型不能乱改** — 前端键必须是 `'0'`-`'6'`（不是 `daystate_3`），值必须是**已勾选物品名的 string 数组**（不是 boolean 位置数组）。`/api/data` 白名单只收这两样，写错就会静默被过滤成空，表现为「跨设备同步没坏但永远同步不到数据」（v2.6.0 修的就是这个）
- **`dsDates` 防跨周残留（v2.7.0 起）** — dayStates 按星期为键没有日期维度，必须靠 `_appState.dsDates`（`{'0'-'6': epoch-ms}`，随 state 同步、后端白名单已放行）判过期：恢复时超 48h 视同清空（今晚预勾明天最长 ~28h 不受影响）。**任何写 dayStates 的路径都要同步盖 dsDates**（_savePrevDayState 是唯一写点）；清空 dayStates 处（resetAll/restoreVersion/clearAllData）要一并清 dsDates
- **日程方案持久化（v2.7.0 起）** — `oc_scheme_idx`（localStorage）记住 v2.0/v1.0；初始化经 `_applyVersion(idx)` 恢复（只换清单，**不清用户数据、不写快照**——那是 `restoreVersion` 的语义，别混用）
- **内部文件 404 靠 `functions/_middleware.js`** — `.pagesignore` 在本部署链路实测无效；新增敏感路径要同步更新 middleware 的 BLOCK_PATTERNS
- **勾选恢复按物品名匹配** — `_restoreDayState` 兼容旧的 boolean 位置数组，新数据走 label 集合。新增/改名清单项不会清空用户勾选，但**改文案等于换 key**（旧勾选对不上），改文案要知会用户
- **设置中心是唯一入口** — `restoreVersion`（日程方案切换）、`clearAllData`、导出导入都只在设置面板里有入口；`clearAllData` 与 `restoreVersion` 会先写快照到 `oc_snapshots`（最多 10 份），回滚在「完成记录」面板
- **程序内更新日志只保留最近 6 版** — `index.html` 的 `CHANGELOG` 数组新增版本时要**删最旧一条**（v2.6.1 时删的是 v2.5.4），别删中间条目；完整历史在 `docs/CHANGELOG.md`。编辑该数组后必须审计（Edit 有静默删掉相邻行的记录，v2.6.1 时误删过 v2.5.6）
- **`_initChecklists()` 必须认 `_curScheme`，不能硬编码 `VERSIONS[0]`**（v2.7.2 修）— `clearAllData()` 靠它重建 DOM，硬编码会把 v1.0 用户的清单偷换成 v2.0 的内容，且历史勾选按物品名匹配会全部对不上。改这个函数前先想清楚谁在调用
- **`is-not-today` / `is-tomorrow` 要先全量复位再给当前容器打标**（v2.7.2 修）— 只 toggle 当前容器会让旧容器永久保留灰化样式（表现为「今天的清单也是灰的」）。任何给清单加/删 class 的逻辑都要考虑其他容器残留
- **`checked` 的增删必须同步 `aria-checked`**（v2.7.2 修）— 云端恢复走 `_restoreDayState`、重置走 `resetAll`/`clearAllData`、开关走 `toggleRain`/`toggleTablePower`，任一漏同步都会让读屏软件播报「未勾选」。恢复逻辑统一走 `_setChecked(it, on)` 辅助函数；**按天隐藏手机/平板/`data-day-only` 的分支也必须同步 `aria-checked="false"`（v2.11.0 修）**
- **`updateProgress` 的可见性口径（v2.11.0）** — 同时排除 `.item.hidden` 与元素 inline `display:none`。v1.0 平板电量开关用 inline display 隐藏平板/充电器，只按 `.hidden` 计数会让「没电」时分母仍含两项，永远到不了 100%
- **`_loadFromAPI()` 完成后要恢复当前选中日（v2.11.0）** — 原用启动时的 `_initDay`；加载期间用户切到别的星期会恢复错清单。任何「异步加载后补 restore」都要读 `_currentDay`
- **`_middleware.normalize()` 要连续解码并折叠点段（v2.11.0）** — 单次 `decodeURIComponent` 挡不住 `%252FCLAUDE.md` / `assets/%252e%252f..`；CF 回退 index.html 返回 200。现在解码最多 3 次到稳定 + 折叠 `.`/`..`
- **窄屏头部（v2.11.0）** — 版本徽章的长更新说明放 `.badge-note`，≤768px 隐藏；品牌 `white-space:nowrap`，否则 320~390px 会挤成三行
- **中间件拦截要处理目录路径与 %xx 编码**（v2.7.2 修）— 正则写成 `^/docs/` 时，`/docs`（无尾斜杠）不命中，CF 会回退到 index.html 返回 200。现在先 `normalize()`（解码 + 折叠斜杠 + 去尾斜杠），原始与规范化两条路径都匹配
- **设计令牌改版要全文搜旧色值**（v2.7.2 修）— v2.6.0 把整体换成暖调绢纸后，漏改了 4 处冷蓝硬编码（`rgba(11,15,22)` / `rgba(18,23,34)` / `rgba(10,13,24)`）和 `theme-color`。改令牌后必须 `grep` 一遍旧色值；同色令牌（如 `--blue` 与 `--coral` 同值）会让语义丢失
- **`.section-title::before` 这类伪元素不要定义两次**（v2.7.2 修）— 后者静默覆盖前者，看起来生效的是最后一个，很容易误判。同一选择器的重复定义要合并
- **底部抽屉需要焦点陷阱**（v2.7.2 加）— `role="dialog"` + `aria-modal` 不够，Tab 仍会跑到背景页。已加 `_sheetFocusables()` + keydown 里的 Tab 循环 + 打开时焦点移交/关闭时归还，新增抽屉要沿用
- ⚠️ **「基线测试全绿」不等于仓库状态正确**（v2.8.1 教训）— 本机`orig/` 是用 GitHub contents API
  **按需拉文件**的，没拉的文件本地就不存在 ⇒ 任何 `fs.existsSync(...)` 断言在本地会给出**假绿灯**。
  实例：曾断言「仓库里没有 favicon.png」（实际仓库**有**，154字节 PNG），本地绿、CI 上必然红。
  ⇒涉及「某文件存在 / 不存在」的断言，**必须在完整克隆上验证**，或改写成
  **「`ASSETS` 列出的文件都存在」** 这种**自洽**的形式（既不依赖前提、又能抓住真删文件）。
  ⇒ 判断「仓库里有没有某文件」必须用 `gh api repos/…/contents/<path>` 核实，不能只看本地副本。
- **🚨 SW cache 更新必须手动改版本号** — 改完代码、部署后必须同时改 `sw.js` 里的 `CACHE_NAME`（如 `v2.4.0`→`v2.4.1`），否则 stale-while-revalidate 会让用户看到旧版本。以后每次部署**主动**改 SW cache 版本，**不要等用户提醒**。（2026-08-08 教训）

---
