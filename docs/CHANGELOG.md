# 更新日志

## v2.14.0 · 2026-12-25

视觉升级主题：**通关文牒 · 朱砂绢本**（不改清单数据契约、不碰勾选 key 与云端 KV 格式）。

- **状态分层**：未勾「必带」从「红底红字」改为暖金渐变底 + 朱砂内嵌左棱 + 亮象牙粗字 + 右侧竖排白文「必带」朱砂印；已勾项收敛为暖墨低饱和底 + 柔删除线。未勾重点最醒目、已完成安静退场。
- **去叠字与杂讯**：星期格 `.badge` 改 `position:static` 同行排列，不再压在「周三/周六」字上；`今/明` 标留独立底部位置；分区标题去掉 `"○" counter` 方块，改朱砂短棱 + 宋体标题；固定 24px 图标栏让标签左基线完全一致。
- **印章与材质**：容器顶部封口「印」骑线落章；全部完成印章由圆贴纸改为 9px 圆角方形朱砂「放行」印；所有组件边框由 1.5px 收敛到 1px；背景书架加柔焦压暗退为氛围层。
- **令牌纠偏**：`--blue` 恢复为真蓝 `#86b4e4`（修回 `--blue` 与 `--gold` 同值丢雨/冷语义的旧问题）；清除 `.day-grid` / `.seg` / `.bg-image::after` 回潮的冷蓝硬编码；`theme-color` 与 `manifest.json` 的 `theme_color`/`background_color` 统一为 `#13100d`。
- **同步项**：版本号 `2.14.0` 全量对齐（`ANN_VERSION` / 徽章 / `aboutVer` / `package.json` / `package-lock.json` / `manifest.json` / `sw.js` CACHE_NAME）；程序内 `CHANGELOG` 数组规整为最近 6 版；`tests/test.js` 同步更新版本断言、徽章 DOM 断言与新增视觉契约断言。

## v2.11.1 · 2026-11-05

修复天气模块两处「显示出来就是错的」缺陷，并把写死的和风凭据从源码里移除。

### 严重修复

| 问题 | 根因 | 修复 |
|---|---|---|
| **同一屏温度自相矛盾**：「全天详情」表格里 24 小时实测 23~31°，底部汇总却写「最高 29° / 最低 18°」；卡片大标题也跟着写 18~29 | 卡片与汇总行取 `weather/7d`（日预报），表格取 `weather/168h`（逐小时）。这是和风的两套**不同数据产品**，预报期越长差得越多（实测 11-08 相差 6°）。旧实现把两套并排展示且不做任何调和 | 整日 24 条齐全 → 卡片 / 表格 / 汇总**一律用逐小时实算**，单一口径；不完整日（今天剩余时段、预报窗口首尾）→ 卡片用日预报并标「全天」标签，汇总行改为描述「本表区间」并注明非整日 |
| **23:00 后逐小时错位到次日**：卡片显示今天的日预报，逐小时表却是明天的数据 | 旧实现用 `order[wxSelectedDayIdx]` 取「第 N 个出现过的日期」，隐含依赖 168h 窗口首条落在今天。23:00 之后窗口从「次日 00:00」开始，`order[0]` 就成了明天 | 改为按日预报的 `fxDate` **精确匹配**分组，不再依赖数组下标；`fxDate` 存在但该日无逐小时时不再回退到下一天 |

### 体验改进

- 逐小时全空时不再说「暂无数据 / 请重试」（那是把接口正常行为说成故障），改为「今天的时段已过 · 逐小时预报从明天 0 点起」
- 「未来6小时」跨日标签按真实日期差判断，跨两天以上不再一律叫「次日」

### 安全

- `functions/api/weather.js` 删除写死的 `WEATHER_KEY` / `WEATHER_ID` 兜底，改为只读环境变量，缺配置时返回 500 并给出提示
- `deploy.yml` 新增「Sync weather secrets to Pages」步骤（`wrangler pages secret bulk`）；**缺 secret 直接 `exit 1` 拒绝部署**，避免把天气全挂的版本发上线
- ⚠️ 原凭据已进 git 历史无法撤销，**需去和风控制台 rotate 一次**，再把新值填入 GitHub Secrets

### 测试

- 从 89 条增至 **93 条**，新增 4 条：整日口径一致、不完整日标注、23:00 跨日不错位、代理无硬编码凭据

## v2.11.0 · 2026-10-30

周二 / 周五的平板充电器标为必带，另做一次全面扫描（数据恢复 / 进度分母 / 无障碍 / 窄屏 / 路径规范化）。

### 需求变更

| 变更 | 内容 |
|---|---|
| **周二/周五平板充电器必带** | v2.0 方案 `lib` 清单（周二/周五共用）的「🔌 平板充电器」加 `important`，渲染朱砂左粗条 + 印泥底 + 加粗 + 「必带」印章徽章。周六 `gymLib` 的同名项保持普通项；进度分母与勾选 key 不变 |

#### 为什么只改一处

`lib` 清单**只有周二/周五用**（`schedule: {2:'lib',5:'lib'}`），周六 `gymLib` 是另一个 DOM 容器。
所以只给 `lib` 里那一处加 `important`，周六天然不受影响，**不需要 `data-day-only`**。
加 `important` 只加 class，不改进度分母，也不改物品文案（`dayStates` 的 key 不变）。

### 扫描修复

| 问题 | 根因 | 修复 |
|---|---|---|
| v1.0 平板电量开关「没电」后，隐藏的平板/充电器仍被算进进度分母 | `toggleTablePower` 用 inline `display:none` 隐藏，`updateProgress` 只按 `.item:not(.hidden)` 计数 | 可见性同时排除 `.hidden` 与 inline `display:none`；没电时同时清掉隐藏项的 `checked`/`aria-checked`，并保存状态 |
| 云端数据加载完成时总是恢复「启动那天」的清单 | `_loadFromAPI().then()` 用的是 `_initDay`；加载期间切日会恢复错日期 | 改为恢复 `_currentDay` |
| 按天隐藏的手机/平板/`data-day-only` 项只移除 `checked`，`aria-checked` 仍是 true | 三处隐藏分支都漏了 aria 同步 | 统一在隐藏时置 `aria-checked="false"`；并补「隐藏项 aria 与 class 一致」回归 |
| 窄屏（≤768px）品牌与版本徽章换行挤压 | 品牌 letter-spacing 6px、徽章内长更新说明在 310px 内容宽内放不下 | 徽章说明拆进 `.badge-note` 并在 ≤480px 隐藏；品牌/徽章 `nowrap`，≤360px 再降一档字阶；`day-grid` 改用 `minmax(0,1fr)` |
| 天气刷新控件是 `<span>`，只能鼠标点 | 无 `role`/`tabindex` | 改为 `<button type="button" aria-label="刷新天气">`，并按 32px 触控目标补样式 |
| 天气警报/完成提示不是 live region；物品前的 ✓ 和 emoji 会被读屏念出来 | 缺少 `role="status" aria-live="polite"`；装饰性节点未 `aria-hidden` | 两处补 live region；`.check`/`.icon`/`.rain-check`/`.rain-icon` 加 `aria-hidden` |
| `/%252FCLAUDE.md`、`/assets/%252e%252f..%252fCLAUDE.md` 返回 200（CF 回退首页） | 中间件只 `decodeURIComponent` 一次，且不折叠 `.`/`..` 段 | 连续解码最多 3 次到稳定，再折叠点段；线上验证这些路径恢复 404 |
| 切换日程方案会立即清空勾选，没有确认 | `switchScheme` 直接调 `restoreVersion` | 切换前 `confirm`，文案说明会先存快照、可回滚 |
| `/api/data` 响应没有缓存指令；SW 会把失败响应也写进缓存 | `json()` 只设 Content-Type / ACAO；`networkFirst` / `staleWhileRevalidate` 无条件 `cache.put` | 统一加 `Cache-Control: no-store`；SW 只在 `r.ok` 时写缓存 |

### 测试

81 → **89 条**（新增 8 条 v2.11.0 回归：周二/五充电器必带且仅一处、v1.0 电量开关分母、隐藏项 aria 同步、
加载完成恢复当前日、窄屏/刷新按钮、live region、中间件多重解码与 no-store、切换方案确认；改写「必带」契约 1 条）。
v2.10.0 的「81 → 84 条」是旧文档误写，实际为 77 → 81，本次一并校正。

## v2.10.0 · 2026-10-17

周六的笔袋标为必带，附带一次全面扫描（死代码 / 版本同步 / 显隐实测 / 线上安全 / 文档校正）。

### 需求变更

| 变更 | 内容 |
|---|---|
| **周六笔袋标必带** | v2.0 方案 `gymLib` 清单（仅周六用）的「✏️ 笔袋」加 `important`，渲染朱砂左粗条 + 印泥底 + 加粗 + 「必带」印章徽章。周六必带项由 3 增至 4（家里钥匙 / 手机（签到）/ 耳机 / 笔袋） |

#### 为什么只改一处

`gymLib` 清单**只有周六用**（`schedule: {6:'gymLib'}`），而 `lib`（周二/五）与 `libBook`（周一/四/日）里各有一个同名的「笔袋」——
它们分属不同 DOM 容器，是彼此独立的节点。所以只给 `gymLib` 里那一处加 `important`，其余天天然不受影响，
**不需要 `data-day-only`**（那是给「同一份清单里按天区分」用的机制，这里是跨清单）。

#### 两个不变

- **进度分母不变**：`updateProgress` 按 `.item:not(.hidden)` 计数，`important` 只加 class，周六仍是 `0 / 17`。
- **勾选key 不变**：物品文案与图标都没改，`dayStates` 里存的key 仍是「笔袋」，历史勾选不会对不上。

### 冲突断言的处理

测试里有一条反向断言 `必带标记只有「家里钥匙」「手机」「耳机」`，逐天断言 7 次。
按项目惯例，**与需求反向的既存断言 = 用户改主意了的最可靠信号**，不是「测试写错了」。
v2.10.0 改写为 `必带标记 = 家里钥匙/手机/耳机（v2.10.0 起周六额外含笔袋）`，
并在断言体内加了「周六含笔袋、其余天不含」的双向校验，版本沿革写进测试名。

### 扫描结果

| 类别 | 发现 | 处置 |
|---|---|---|
| 死代码 | `.btn-primary` 全文件仅定义处 1 次引用，无任何 HTML/JS 使用 | 删除（连带唯一用到它的 `--border-warm` 令牌一并复核） |
| 死函数 | 无（逐个函数数引用，全部 ≥ 2） | 无需处理 |
| 版本同步 | 六处版本号 + swCACHE_NAME + 程序内 CHANGELOG 全部需同步；CHANGELOG 新增后变 7 条 | 同步六处，删最旧的 v2.7.0 回到 6 条 |
| 显隐实测 | jsdom 冻结时间跑 v2.0/v1.0 × 7 天 = 14 个组合：进度分母、`data-phone`/`data-dev`/`data-day-only` 显隐、容器 class 复位、`aria-checked` 一致性 **全部正常** | 无需处理 |
| 线上安全 | 11 条敏感路径（`/CLAUDE.md`、`/docs`、`/tests`、`/wrangler.toml`、`/functions/api/data.js`、`/.github/...` 等）**全部 404** | 无需处理 |
| API 健康 | `/api/weather` 缺 endpoint 返回 400（白名单生效）；`/api/data` 无 `X-User-Id` 返回 400（门禁生效） | 无需处理 |
| 文档过时 | README 写「66 个测试」（实为 77）；CLAUDE.md 周三/六清单描述与「平板带带日」自相矛盾且停留在 v2.7.1 旧规则 | 校正 |
| 线上/本地一致性 | 线上 `index.html` 与仓库 main字节完全相同（154832） | 无需处理 |

### 测试

77 → **81 条**（新增 4 条 v2.10.0 回归：周六笔袋必带且仅周六、图标与文案未变、
必带数 3→4 且分母仍 17、`.btn-primary` 已删除；改写 2 条既有断言）。
版本同步用例加了「程序内 CHANGELOG 恰好 6 条」的计数断言，防再次漏删最旧条目。

## v2.9.0 · 2026-10-06

周一清单新增两件随身物品，另加一条按天专属的显隐机制。

### 需求变更

| 变更 | 内容 |
|---|---|
| **周一加「牙刷牙杯」** | v2.0 方案 `libBook` 清单（周一 / 周四 / 周日共用）在「出门必带物品」段首加入 🪥 牙刷牙杯 |
| **周一加「英语一轮复习书」** | 同一份 `libBook` 清单加入 📖 英语一轮复习书。⚠️ 这一件与v2.6.0~v2.8.1 的规则**相反** —— 当时是「全周都不带」，本次按需求改为**仅周一带** |
| **按天专属显隐机制** | 新增 `data-day-only="N"` 属性（`_bItem` 解析 + `selectDay` 显隐），与既有 `data-phone` / `data-dev` 同机制：加/去 `.hidden` + 隐藏时 `remove('checked')`，且插在 `_restoreDayState()` **之后**。`updateProgress` 仍按 `.item:not(.hidden)` 计数 ⇒ 周四 / 周日分母不变 |

###实现要点

- **没有为周一新建独立清单**。周一 / 周四 / 周日共用 `libBookChecklist`，靠 `data-day-only` 显隐区分 —— 新建清单要同时改 `_EL_IDS` +新 DOM 容器 + 全部测试，且会让「周四和周一长得一样但物品不同」这件事变得难以维护。
- **勾选不跨天残留**：`_restoreDayState` 按物品名恢复勾选，若显隐逻辑插在它之前，周四打开时会把「牙刷牙杯」重新勾上。故显隐必须在其后（与平板/手机两段同一位置）。
- **断言必须用 `.item:not(.hidden) .label`**：测试里 `querySelectorAll('.item .label')` 不排除隐藏项，否则周四断言会读到被隐藏的「英语一轮复习书」而假红。

### 测试

74 → **78 条**。改写 1 条（v2.6.0「英语一轮复习书全周都不带」→「仅周一带」）+ 新增 3 条（周一含两件且带 `data-day-only="1"` / 周四周日复用同一容器且不含 / 勾选不跨天残留且进度分母跟上）。

## v2.8.0 · 2026-10-02

周三改为「上午健身房 + 下午回家」，天气卡新增全天逐小时详情，扫描修掉 6 个问题并清理一批死代码。

### 需求变更

| 变更 | 内容 |
|---|---|
| **周三下午回家** | v2.0 / v1.0 的 `gym` 清单删掉整个「下午图书馆」段（平板、平板充电器、笔袋、水杯、纸巾、雨伞），只留健身房装备 + 通用必备。可见项从 16 降到 10，进度分母自动跟着变小 |
| **周三目的地文案** | 「💪 上午健身房 + 📚 下午东山口图书馆」→「💪 上午健身房 + 🏠 下午回家」。v1.0 方案的 dest 本来就写「下午回家」却挂着东山口清单段，属自相矛盾，一并修掉 |
| **平板规则回调** | 平板 + 平板充电器从周二/三/五/六改为 **周二/五/六**（周三不再带）。周六下午广图仍带平板刷小鹅通 + 请辨文章，不受影响 |
| **天气全天详情** | 天气卡标题栏右侧新增「全天详情 ›」按钮，点开是底部抽屉（复用既有 sheet 组件 + 焦点陷阱），表格展示当天 0~23 点逐小时的天气、温度、降水概率、风向风力、湿度。当天有雨的行整行变蓝，当前小时行高亮，底部标注时段数与最高/最低温 |

### 修复的真实 bug

| 问题 | 影响 | 根因 |
|---|---|---|
| **PWA 启动闪旧冷蓝** | 装成 App 打开时启动色是冷蓝 `#0b0f16`，与站内的暖调绢纸体系割裂 | v2.7.2 只改了 `index.html` 的 `<meta name="theme-color">`，漏了 `manifest.json` 的 `theme_color` / `background_color`（两处独立配置，改一处不会同步另一处） |
| **天气警报靠刮 HTML 误判** | 每 15 秒的 `tick()` 用正则从已渲染的天气 HTML 里刮最高温与天气文案来判断警报（`/暴雨/`、`/~\s*(\d+)°/`）。天气文案一改就误判，且新增任何含「雨」「高温」字样的文案都会被扫进去 | 读渲染产物而非数据源。改为在 `renderWeather` 里一次算清结构化标记（storm/typhoon/thunder/wind/rain/hi + 逐小时的 hourRain/hourThunder），写进 `weatherContent.dataset.wxFlags`，读侧只读 JSON |
| **跨 IIFE 调不到 wxAlert** | 结构化标记写好了但警报不刷新 | `wxAlert` 定义在文件末尾倒计时那个 IIFE 里，`renderWeather` 所在 IIFE 作用域内不可见，`typeof wxAlert` 恒为 `'undefined'`。改走 `window.__wxAlert` 钩子 |
| **清除数据后完成次数不再计入** | 清除全部数据后再重新勾满，进度到 100% 但「完成次数」不增加 | `clearAllData` 没清 `.checklist.was-complete`，`updateProgress` 靠这个标记去重，于是永远认为「已完成过」 |
| **清除数据时跳回真实今天** | 正看着「明天」时点清除数据，会被硬拽回今天；若测试钩子冻结了今天（`_todayOverride`），重建出来的是明天清单但灰化成「非今明·不可勾选」，与「明天·可预勾选」标记同时出现，自相矛盾 | `clearAllData` 末尾硬写 `selectDay(new Date().getDay())`。改为读当前 active 按钮，与 `_guardEditable` 的口径对齐 |
| **导入 JSON 不清洗 dayStates** | 导入一个键名不合法的文件，非法键会被写进云端，`/api/data` 白名单静默过滤 → 表现为「同步没报错但数据永远对不上」（v2.6.0 修过同一个坑，那次只洗了 `dsDates`） | `importData` 直接用 `d.dayStates`。新增 `_cleanDayStates()`，与 `_cleanDsDates` 并列 |
| **图书馆目的地卡片冷蓝边框** | `.dest-card.library` 边框是冷蓝 `rgba(91,127,212,.32)`，背景与文字却是金色 | v2.6.0 换暖调时漏改。统一走金色边框 |

### 死代码清理

- **CSS**：整组 `.wx-periods` / `.wx-period*`（v2.6.x 三时段综合卡片遗留，v2.7.0 已改为 `.wx-period-group` 逐小时）、`.modal-input` / `.modal-btn` / `.time-preset` / `.time-custom-toggle`（v2.4.x 弹窗遗留，DOM 里零引用）、未使用令牌 `--indigo`
- **JS**：`_summarizePeriod()`（三时段综合卡片配套函数，已无调用点）、`_isToday()`（无调用点）
- **死 DOM 引用**：`$.clearDataBtn` / `$.rainToggle` / `$.rainItem` 三个 id 在 HTML 里早已不存在，缓存它们纯属误导
- **冗余**：`parseInt(t)`（`t` 已是 number）

---

## v2.7.2 · 2026-09-29

扫描修复（对抗性审计 + jsdom 实测复验，非推测）。

### 修复的真实 bug

| 问题 | 影响 | 根因 |
|---|---|---|
| **清除数据把 v1.0 清单偷换成 v2.0** | v1.0 用户点「清除全部数据」后，行程清单内容被替换成另一套方案的（实测 home 清单从「早上跑5公里/抢票」变成「羊城通/钥匙/耳机」），且历史勾选按物品名匹配会全部对不上 | `clearAllData()` 调 `_initChecklists()` 重建 DOM，而该函数硬编码 `VERSIONS[0]` |
| **`is-not-today` 灰化样式跨容器残留** | 切过非今天的日期后，该容器永久保留灰化 + 「非今明·仅供参考」标记；再切回今天时今天的清单仍可能是灰的 | `selectDay` 只给当前容器 toggle class，隐藏的旧容器不复位 |
| **云端恢复勾选后 `aria-checked` 不同步** | 跨设备恢复勾选后，读屏软件仍播报「未勾选」 | `_restoreDayState` 直接 `classList.add/remove('checked')`，未同步 aria |
| **中间件对目录路径不生效** | `/docs`、`/tests`、`/CLAUDE.md/` 返回 200（CF 回退到 index.html，非文件泄露但语义错误，且依赖 CF 回退行为） | 正则要求路径后必须跟斜杠，未处理目录本身与 `%xx` 编码 |

### 视觉与语义色修复

- 清理 v2.6.0 重写设计令牌时漏改的 **4 处冷蓝硬编码**（`rgba(11,15,22)` / `rgba(18,23,34)` / `rgba(10,13,24)`），与暖调绢纸体系冲突 → 全部改走 `--ink-*` 令牌；`theme-color` 从 `#0b0f16` 对齐到 `--ink-900`
- `--blue` 原先与 `--coral` 同为 `#b8993e`，导致「冷/雨」语义渲染成金色 → 拆为真正的功能蓝；雨时段、降水概率、`.tip.info` 统一走 `--info` / `--danger` 令牌
- `dest-card.gym` 与 `dest-card.gym-lib` 原是同色且同为金色，与 `library` 无法区分 → gym/gymLib 改用 `--gold` + 明确边框
- 删除失效的 `.section-title::before` 第一次定义（`0N` 青蓝序号），保留生效的印章式 `○N`

### 无障碍补齐

- 底部抽屉加 **焦点陷阱**（Tab 在抽屉内循环）+ 打开时焦点移交 / 关闭时归还
- 进度条加 `role="progressbar"` + `aria-valuenow` 实时同步
- 公告 `role="status"`、天气错误 `role="alert"`、倒计时条 live region
- `rain-toggle` 与平板电量开关补 `role="checkbox"` + `tabindex` + `aria-checked`；7 个星期按钮补 `aria-pressed`
- 所有 `checked` 增删路径（恢复/重置/下雨开关/电量开关）统一同步 `aria-checked`

### 测试

- 50 → **56** 项，新增 6 条回归测试锁死上述修复（含行为级：v1.0 清数据后清单内容不变、class 不残留、aria 与 class 一致）

---
## v2.7.1 (2026-09-20)

### 平板 + 平板充电器改为周二 / 周三 / 周五 / 周六带

- **周五（lib）恢复显示** — 之前因周二/周五共用同一份 `lib` 清单，平板项靠 `.hidden` 在周五隐藏；现在规则包含周五，不再隐藏
- **周六（gymLib）恢复携带** — v2.6.2 曾从清单里删掉这两项，现重新加回「📚 下午图书馆」段（平板在前），与周六 tip「用平板刷小鹅通 + 请辨文章」重新自洽
- **周一 / 周四 / 周日（libBook）不变** — 仍不带平板与充电器
- **实现** — `selectDay()` 里 `data-dev` 显隐条件由 `day===2||day===3` 改为 `day===2||day===3||day===5||day===6`；`.hidden` 隐藏时仍同步 `remove('checked')`，`updateProgress` 用 `.item:not(.hidden)` 计数，进度分母不受影响
- **v1.0 方案** 同一规则自动生效：gym（周三）、gymLib（周六）显示，lib（周一/四/日）隐藏；v1.0 的周二/周五是「在家学习」，清单里本就没有平板项
- **测试同步** — 周六用例改为断言「含平板 + 平板充电器」（并改用 `.item:not(.hidden) .label` 读取）；「只有周二/周三」用例改为周二/三/五/六；v1.0 用例补周六 assertion。`node tests/test.js` 50/50 全绿

## v2.7.0 (2026-09-19)

### 全面扫描修复：数据过期、方案持久化、离线体验、资源体积与内部文件暴露

**数据正确性**
- **修复勾选跨周残留（重要）** — `dayStates` 按星期 0-6 为键、无日期维度：上周二的勾会原样出现在本周二，早上打开还因 100% 直接误记一条「完成」。新增 `dsDates`（各星期勾选的最近更新时间戳，随 `_appState` 一起同步，`/api/data` 白名单同步放行），恢复时超 48h 视同清空。「今晚预勾明天」（最长约 28h）不受影响；旧数据无时间戳按原样显示，下次保存自动补盖
- **日程方案选择持久化** — v2.6.0 加的 v2.0↔v1.0 切换刷新后就跳回 v2.0。现在写入 `localStorage.oc_scheme_idx`，初始化时经 `_applyVersion()`（只换清单/徽章，不动用户数据、不写快照）恢复
- **resetAll / clearAllData / 导入导出 / 镜像兜底** 全链路带上 `dsDates`

**天气与离线**
- **修复离线提示永远看不见** — fetchWeather 失败且有缓存时，先显示「⚠️ 离线模式 · 上次更新 …」再调 renderWeather，而后者立刻把错误区隐藏，提示（含诊断按钮）一闪即没。现在 renderWeather 后重新显示，与缓存天气并存
- **天气本地缓存加 48h 过期** — `wx_cache` 无 TTL，冷启动离线可能拿几周的预报当新的用
- **下雨开关 / 平板电量开关补上「仅今天/明天」限制** — 此前只有 `toggle()` 有守卫

**PWA 与性能**
- 背景图重压缩并换名（`assets/gym-270.jpg` 115KB / `assets/library-270.jpg` 186KB，原 1.26MB + 2.5MB；换名绕开 immutable 缓存）
- 新增 `icon-512.png` + `icon-maskable-512.png`，manifest 补齐 512/maskable（此前仅 192，影响安装面板与 Lighthouse）
- `sw.js`：`CACHE_NAME` 升 `checklist-v2.7.0`；networkFirst 不再缓存 POST 响应；兜底 fetch 失败返回 503 而非 reject

**安全 / 信息暴露**
- **仓库内部文件不再对外暴露** — `pages_build_output_dir="."` 使 CLAUDE.md、README、docs/（完整日程与教训）、tests/、wrangler.toml（KV namespace id）、.github workflow、2.8MB screenshot.png 全部可在 pages.dev 直接下载；实测 `.pagesignore` 未生效。新增 `functions/_middleware.js` 对这些路径硬 404，`.pagesignore` 同步扩充作为双保险
- 清单/交互守卫、跨午夜「今/明」标记自愈（tick 每 15s 重标）

**测试**
- 新增 12 条（dsDates 过期/新鲜/盖戳、方案持久化 + 新 DOM 恢复、下雨开关守卫、离线提示可见、wx_cache TTL、图标齐全、背景图压缩、middleware 拦截、版本同步）
- `node tests/test.js` 50/50 全绿

### 遗留（需用户账号操作，未在本次代码内修复）
- 和风 API key 曾在 git 历史中（仓库为私有，风险有限）；建议到和风控制台 rotate 后在 CF Pages 配 `WEATHER_KEY`/`WEATHER_ID` secret，并删掉 weather.js 里的硬编码兜底
- `/api/data` 仅靠 X-User-Id（随机 UUID）识别用户；可在 CF Pages 环境变量设 `ALLOWED_USER_ID` 收紧（data.js 已支持）

## v2.6.2 (2026-09-19)

### 平板 + 平板充电器收窄为只在周二/周三带

- **周二（lib）新增** — 平板 + 平板充电器，全天广图用平板看小鹅通 + 请辨文章
- **周三（gym）保留** — 下午东山口图书馆照旧
- **周六（gymLib）移除** — 轻量清单只剩笔袋/水杯/纸巾/雨伞 + 通用必备，不再带平板与充电器
- **实现** — 周二与周五共用 `lib` 清单，故平板项由 `selectDay` 按 `day===2||day===3` 加 `.hidden` 控制显隐；`updateProgress` 用 `.item:not(.hidden)` 计数，周五进度分母不受影响。v1.0 方案同一规则自动生效（gym=周三显示；lib=周一/四、gymLib=周六自动隐藏）
- 其余物品、文案、日程不变

## v2.6.1 (2026-09-16)

### 所有日期必带耳机

- **v2.0 方案**：周一/四/日（libBook）、周二/五（lib）、周三（gym）、周六（gymLib）、在家（home）的清单全部新增「🎧 耳机」，标记为必带（朱砂左粗条 + 「必带」印章徽章）
- **v1.0 方案**：gym / gymLib / lib / home 四个清单同步新增，保持两套方案一致
- 其余物品、文案、日程均不变

## v2.6.0 (2026-09-15)

### 新增 · 设置中心 + 数据可追溯（全面扫描后的系统级改造）

**设置中心（⚙️ 右上角）** — 分区沿用腾讯 TDesign 的信息架构（通用 / 数据 / 关于）：
- **通用**：日程方案 v2.0 ↔ v1.0 一键切换（此前 `restoreVersion` 有函数但界面没有入口，用户根本切不了）、出门倒计时开关、减少动效开关
- **数据**：已勾选/完成次数/快照数三项统计、上次同步时间、立即同步、JSON 导出与导入、完成记录、清除数据（清除前自动存快照）
- **关于**：版本号、技术栈说明、内嵌更新日志（最近 6 版，不用再去翻仓库）

**数据留存可追溯**
- **修复跨设备同步一直为空（致命）** — 前端存的是 `daystate_1` 这类键，而 `/api/data` 的白名单只收 `'1'-'6','0'`，且值只收 string；结果每次保存都被服务端过滤成空对象，KV 里永远是 `{}`。改为键 `0-6` + 值存已勾选**物品名数组**（天然是 string，符合白名单）
- **勾选改为按物品名保存** — 旧逻辑按 DOM 位置存 boolean 数组，清单增删一项就会因长度不匹配整片清空。现在按物品名匹配，清单结构变化不再丢勾选
- **三层存储**（借鉴 cc-switch 的双层存储思路）：KV 云端（勾选 + 完成历史）/ localStorage 镜像（断网兜底）/ localStorage 快照（危险操作前自动备份，保留最近 10 份，可一键回滚）
- **完成记录** — 每次清单勾满 100% 留一条 `{星期, 时间, 项数}`，最近 20 条，同一天 6 小时内不重复计
- **导出 / 导入 JSON** — 换设备可恢复

**交互体验**
- 非今天/明天点清单不再「毫无反应」，改为 Toast 提示「只能勾选今天或明天哦」
- 清单项支持键盘 Tab 聚焦 + 空格/回车勾选，`role="checkbox"` + `aria-checked`，焦点有可见描边（此前 div 完全不可键盘操作）
- 「必带」印章徽章不再压住长文案（label 预留右侧空间）
- **修复天气刷新按钮永远看不见** — `#quotaWrap` 初始 `display:none` 且从未被置为可见，用户根本找不到刷新入口
- 补上 v2.5.x 遗留的 `.manual-entry-btn`（诊断按钮）样式
- 全部勾完时轻微震动反馈（支持的设备）

**设计体系（古典朱砂皮 + 大厂工程化骨架）**
- `:root` 重写为**单一真源**的设计令牌：中性底色 / 文字层级 1-2-3 / 品牌金 / 签名朱砂 / 语义色（info·danger·warning·success）/ 4px 间距栅格 / 统一圆角 / 字阶 / 动效曲线 / 阴影三级。旧变量名全部保留为别名，历史样式零改动继续工作
- 新增组件：底部抽屉、开关、分段控件、按钮、统计格、日志、历史行、Toast

### 清单修正
- **周三/周六不再带英语一轮复习书** — 从 gym（周三·下午东山口图书馆）与 gymLib（周六·下午图书馆）两处移除，现在全周都不带

### 测试
- 翻转周三/周六「含英语一轮复习书」为「不含」，新增「全周都不带」
- 新增 9 条：勾选按物品名保存（键 0-6 + 值 string）、清单结构变化不清空勾选、设置中心可开关且含三分区、更新日志渲染 v2.6.0、完成记录双区、两个设置开关、运维函数暴露、天气刷新按钮可见、必带徽章留白
- `node tests/test.js` 35/35 全绿

### 升级同步
- version-badge / 公告 / ANN_VERSION / VERSIONS[0].changes / package.json / manifest.json / sw.js CACHE_NAME / README / CHANGELOG 全同步 v2.6.0


## v2.5.8 (2026-09-13)

### 清单精简 · 手机文案分日 + 必带收窄 + 英语书改周三六
- **手机文案按日区分** — 周二/周五（lib/home）保留「手机（辅助电脑登录微信抢免费健身房票）」；周一/四/日（libBook）改为「手机（辅助电脑连上广州市图书馆网络）」；周三/周六仍是「手机（签到）」（健身房签到专用，当天不带电脑，保留原样）。
- **必带标记收窄为「家里钥匙 + 手机」** — v2.0 五个清单的羊城通去掉 `important`，「必带」印章徽章只出现在家里钥匙与手机（含手机（签到））上。（v2.5.7 曾为手机/羊城通/钥匙三项）
- **英语一轮复习书改周三/周六带** — 从 libBook（周一/四/日）移除，加入 gym（周三 · 下午东山口图书馆栏）与 gymLib（周六 · 下午图书馆栏）。
- version-badge / 公告 / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME / README / CHANGELOG 全同步 v2.5.8。

### 测试
- 翻转周三/周六「不含英语一轮复习书」断言为「含」；新增手机文案分日、必带仅钥匙+手机、英语书仅周三六 三类断言。`node tests/test.js` 全绿。

## v2.5.7 (2026-09-12)

### 手机显隐 + 必带加粗
- **非周三周六都带手机** — `data-phone="library"` 显隐条件从「仅周二/五抢票日」改为「非周三周六每天都带」（`day !== 3 && day !== 6`）。周一/四/日/二/五图书馆日全带手机。
- **必带物品加粗标记** — 全 5 清单的手机/羊城通/钥匙统一加 `important` 标记，渲染朱砂左粗条+印泥底+加粗朱砂字+「必带」印章徽章：
  - gym: 手机（签到）+ 羊城通 + 钥匙
  - gymLib: 手机（签到）+ 羊城通 + 钥匙
  - lib: 手机（抢票）+ 羊城通 + 钥匙
  - libBook: 手机（抢票）+ 羊城通 + 钥匙
  - home: 手机（抢票）+ 羊城通 + 钥匙
- version-badge / 公告 / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME / README 一并升至 v2.5.7

### 测试
- `node tests/test.js` 全绿（23 个，未变）。

### 升级同步
- version-badge / 公告 / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME / README / CHANGELOG 全同步 v2.5.7。


## v2.5.6 (2026-09-11)

### 内容更新 · 广图占座+平板改手机
- **广图占座攻略更新** — 北楼6楼从「上扶手电梯最里面最左边的位置最好」改为「做观光电梯到最左边的位置最好」
- **带平板提示改为必须带手机** — 广州市图书馆只有手机+电脑才能使用网络，「带平板+充电器：防止电脑用不了就立刻用平板继续学习」提示改为「必须带手机」
- **抢健身房票改用手机** — 「平板（抢免费健身房票）」改为「手机（辅助电脑登录微信抢免费健身房票）」（lib/libBook/home 三清单同步）；同时删除「平板充电器」项（平板不再需要）
- version-badge / 公告 / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.6

### 增量 (2026-09-11)
- **手机加必带标记** — lib/libBook/home 三清单的「手机（辅助电脑登录微信抢免费健身房票）」加  标记（），渲染朱砂左粗条+印泥底+加粗朱砂字+「必带」印章徽章（勾选后徽章消失）。 函数改为  支持空格分隔多 tag，向后兼容（、 等单 tag 不变）。
- 测试 23/23 全绿。未 bump 版本号（功能增量非发版）；index.html 单 commit 推送（d201fbf）。

## v2.5.5 (2026-09-08)

### 修复 · 离线缓存 + 更新生效 + 数据权限 + 安全头
- **修复离线时清单打不开** — `sw.js` 的 `networkFirst` 与 `staleWhileRevalidate` 都有同一 bug：`r.clone()` 在 `return r` 之后异步执行，响应体已被页面消费，clone 抛 `TypeError` 被 `.catch(()=>{})` 静默吞，导致缓存永远写不进。改为在 `return r` 前**同步**取 `snap = r.clone()` 快照再异步入库。修好后离线时 `/api/data` 与页面缓存真正可用。
- **修复「只改 index.html 不动 sw.js 时用户永久停在旧版」** — 上述 SWR 修复让后台刷新重新生效；再加 CI 每次部署给 `sw.js` 注入 `// build:<timestamp>` 强制字节变化，触发 SW 重装，双保险。
- **`/api/data` 加 env 门禁** — 设了 `ALLOWED_USER_ID` 环境变量时只放行该 ID，挡住 `curl -H "X-User-Id: 任意值"` 的越权探测。env 未设维持现状。**彻底锁死需开 Cloudflare Access**（dashboard 动作，用户自行配置），本次未做。
- **`/api/data` body 白名单校验** — `dayStates` key 限 `['1'-'6','0']`、值过滤为 string 且 len<100；`studyHistory` 过滤非对象元素并限 1000 条。防止存入恶意数据致前端渲染崩溃。
- **新增 `_headers`** — CSP / HSTS / X-Frame-Options / Referrer-Policy / nosniff + 路径级 Cache-Control（`/index.html` max-age=0 must-revalidate、`/assets/*` immutable、`/api/*` no-store）。`script-src` 含 `'unsafe-inline'` 因本应用是单文件内联 `<script>`（拆外部+nonce 列为 follow-up）。敏感文件（CLAUDE.md/wrangler.toml/tests/.gitignore）加 `X-Robots-Tag: noindex`，彻底不上线需 `pages_build_output_dir` 重构到 `public/`（follow-up）。
- **`ASSETS` 去重** — 删 `'/index.html'`，只留 `'/'`（两者原是重复 cache entry，各占 ~92KB）。
- **测试钩子加守卫** — `window.__wxSetForTest` / `window.__setTestToday` 仅在 `localhost`/`127.0.0.1` 暴露，生产环境不再泄露测试入口。jsdom 测试环境 `url:'http://localhost/'` 仍可用。
- **favicon** — 从 32×32 全黑 `favicon.png` 改指 `icon-192.png`。
- **manifest `purpose`** — `"any maskable"` → `"any"`（原 192 图 maskable 安全区不足 8.3% < 10%，回退方形免边缘被切；真 maskable 待重出图加边距）。
- **CI** — `.github/workflows/deploy.yml` 加 `concurrency` group（部署不中断）、`wrangler@latest` → pin `wrangler@4.129.1`、加 build-hash 注入步骤。

### 未做（deferred）
- #3 和风天气 key 硬编码 — 用户认定私有仓不会泄露，保留；key 轮换为用户 dashboard 动作。
- #12 weather.js `|| '...'` fallback 死代码 — 与 #3 同处，连带不动。
- #5 敏感文件彻底不上线 — 需 `pages_build_output_dir` 重构到 `public/` 子目录，结构性大改，列为 follow-up。
- #16 manifest `version` 非标准字段 — 无功能影响，保留。
- CSP `script-src` 收严到 `'self'`+nonce — 需把内联 `<script>` 拆成外部 `app.js`，结构性改造，列为 follow-up。
- 彻底鉴权（Cloudflare Access） — dashboard 动作，用户自行配置。

### 测试
- `node tests/test.js` 全绿（23 个，未变）。

### 升级同步
- version-badge / 公告 / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.5

### 增量 (2026-09-10)
- **天气未来日期改三时段逐小时** — 明天起从「三时段合并综合卡片」(06-09/13-15/21-22) 改为「三时段逐小时」(6~7/12~15/20~22点)，每小时独立卡片（时间+图标+温度+降水%），下雨时段标题变蓝。今天不变（未来6小时逐小时）。
- **钥匙加重点标记** — `['🔑','家里钥匙']` 加 `important` 标记，渲染朱砂左粗条+印泥底+加粗朱砂字+「必带」印章徽章（勾选后徽章消失）。
- 测试同步：明天测试断言改 3 时段分组 + 9 逐小时卡片 + rain-group；23/0 全绿。未 bump 版本号（功能增量非发版）；index.html + tests/test.js 单 commit 推送（b91e72d）。

## v2.5.4 (2026-09-08)

### 调整 · 周三改去东山口图书馆 + 全周不带手机
- **周三下午从「回家」改为「东山口图书馆」** — `dests.gym` 文案与 `lists.gym` 改造：删「回家必带」段，新增「下午东山口图书馆」段（平板+平板充电器+笔袋+水杯+纸巾+雨伞，与周六图书馆段同构，不含英语一轮复习书/普通手机）+「通用必备」段（羊城通+家里钥匙）。上午健身房段不变（含手机（签到））。
- **所有日期删除普通手机** — lib（周二/五）、libBook（周一/四/日）清单删 `📱手机` 项；周六图书馆段删 `📱手机`。周三/周六健身房段的「手机（签到）」（麦当劳 WiFi 截图签到）保留。
- **周六图书馆段去掉英语一轮复习书** — gymLib 下午图书馆段删 `英语一轮复习书`；提示文案「一边刷英语一轮复习书一边等」改为「一边用平板刷小鹅通+请辨文章一边等」。周一/四/日（libBook）的英语一轮复习书保留。
- **平板用途**：登录小鹅通 + 传请辨文章。

### 测试
- 重写「周三」测试：含运动袋/平板/平板充电器/手机（签到），不含英语一轮复习书；dest 含「东山口」不含「回家」。
- 重写「周六」测试：含运动袋/平板/平板充电器/手机（签到），不含英语一轮复习书/普通手机。
- 新增「所有日期不含普通手机（周三六签到手机除外）」测试。测试总数 22 → 23。

### 升级同步
- version-badge / 公告 / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.4

## v2.5.3 (2026-08-30)

### 新增 · 天气三时段展示 + 暴雨预警
- **今天**改为显示从当前时刻起未来 6 小时逐小时天气（当前小时 + 往后 5 小时，跨日不足时从次日补足 6 个），标题为"今日 · 未来6小时"。
- **明天到第 6 天**每天只展示三个重点时段（06:00~09:00 / 13:00~15:00 / 21:00~22:00）的综合天气卡片，每张卡片显示该时段的温度区间、代表天气现象、降水概率；时段内含雨时卡片底色以蓝色功能性警示区分。标题为"XXX · 重点时段"。
- **暴雨预警 banner**：若今天 06:00~09:00 预报出现暴雨/大暴雨/特大暴雨，在天气区顶部弹出醒目横幅（红橙警示色 + 脉冲动画），内容为"⚠️ {等级}预警：今天 06:00~09:00 预报{等级}，出门务必带伞穿洞洞鞋！"；暴雨等级按 特大暴雨 > 大暴雨 > 暴雨 优先级判定。已过该时段或无对应预报则不显示。

### 升级同步
- version-badge / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.3

## v2.5.2 (2026-08-30)

### 调整 · 周六下午改去广州市图书馆
- **周六日程从「上午健身房+下午回家」改为「上午健身房+下午广州市图书馆」** — `VERSIONS[0].schedule` 的 `6` 由 `'gym'` 改为 `'gymLib'`（与 v1.0 一致）。上午健身房流程不变；下午由回家学习改为去广州市图书馆。周三（上午健身房+下午回家）保持不变。
- **补 gymLib 清单缺失的通用必备** — gymLib 清单原缺 `羊城通`/`家里钥匙`（v2.0 后周六切走导致 gymLib 搁置旧内容），新增「🎒 通用必备」段补齐。gymLib 仍为轻量图书馆清单（平板+英语一轮复习书，不带电脑/鼠标），与既有「周六不含鼠标备用电池」测试一致。
- **新增测试** — 「周六为上午健身房+下午广州市图书馆，清单含运动袋/平板/英语一轮复习书/羊城通/家里钥匙」，下雨开关测试中周六注释由 (gym) 更正为 (gymLib)。

### 升级同步
- version-badge / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.2

## v2.5.1 (2026-08-27)

### 修复 · 下雨开关完全失效（全面扫描发现）
- **下雨开关点不开（致命 bug）** — rain-toggle/rain-item 在多个 checklist 里重复使用相同 id（gym/gymLib/lib/libBook 共 4 份），`getElementById('rainToggle')` 永远只命中 DOM 第一个（gym 的），而 gym 的清单是隐藏的。结果：图书馆日（lib/libBook）的下雨开关从不显示，洞洞鞋条件项永远无法勾选。修复：去掉重复 id，改用 `cl.querySelector('.rain-toggle')` / `t.closest('.checklist').querySelector('.rain-item')` 按可见清单定位。
- **`_resetRain` 完全失效** — `$.rainToggle`/`$.rainItem` 在 IIFE 初始化时（`_initChecklists` 前）被捕获为 null（元素是动态 innerHTML 生成的），切日时雨伞状态从不重置，active 状态和洞洞鞋勾选会跨天残留。修复：`_resetRain` 改为 `querySelectorAll('.rain-toggle'/.rain-item')` 全量重置。
- **libBook 日（周一/四/日）不显示下雨开关** — `selectDay` 原只在 `type==='lib'` 显示，周一/四/日（libBook）看不见。修复：`type==='lib'||type==='libBook'` 都显示（健身房日 gym/gymLib 洞洞鞋已在必带区，无需开关）。
- **公告文案可读化** — v2.5.0 公告用开发者术语（is-not-today/daystate/time-highlight），改为用户可读描述。
- **测试补全** — 新增「下雨开关仅在图书馆日显示」「点击显示洞洞鞋+切日重置」两条用例，容器检查补上 libBookChecklist（4→5）。

### 升级同步
- version-badge / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.1

## v2.5.0 (2026-08-27)

### 修复 · 预勾明天视觉误导（用户报告"20:30~20:50 点不动明天"）
- **删 tick 误伤明天** — `tick()` 倒计时每 15 秒给所有非今天 checklist 叠 `is-not-today`（灰+`cursor:not-allowed`），覆盖 `selectDay` 刚设的 `is-tomorrow`（金色可勾）。实测 `toggle` 其实能勾（`_isEditableDay(明天)=true` 不拦截、CSS 无 `pointer-events:none`），但灰显+禁止光标让用户以为点不动。修复：tick 加 `&& !cl.classList.contains('is-tomorrow')`，不再误伤明天。
- **_restoreDayState 状态丢失** — 原 `if(!_isToday(day))` 对非今天直接清空勾选，导致明天预勾后切走再切回状态丢失。修复：去掉该早退，统一走 daystate 长度校验（无数据才清空）。
- **time-highlight 双层嵌套** — `<strong class="time-highlight"><strong class="time-highlight">8:50</strong></strong>` 合并为单层（v2.0/v1.0 共 7 处）。
- **版本号统一** — manifest.json 从 2.4.4、index/sw/package 从 2.4.8 一并升至 2.5.0。

### 升级同步
- version-badge / ANN_VERSION / package.json / manifest.json / sw.js CACHE_NAME 一并升至 v2.5.0

## v2.4.8 (2026-08-22)

### 视觉改版 · 朱砂印泥风
- **签名字色由绿改朱砂红** — 勾选项、进度条、「放行」完成戳、当日按钮、雨伞开关一律统一为印泥红 #c8443a，与既有古铜金＋象牙米形成古典印章/匾额四色（此前硬编码绿色 #45d198 与奢侈古风调性冲突）
- **勾选即盖印** — 勾选项左侧出现朱砂印泥条、勾选圆章以「盖印」动画落定（sealPress），完成「放行」戳叠加印泥渗透纹理
- **新增视觉元素** — 绢纹纸底（.silk-overlay）、容器顶部双线封线＋居中「印」字（.container::before/after）、品牌下印章式分隔（.brand-rule）、序号印章化（.section-title::before 朱砂方框）、岁次落款「丙午年 · 出门清单助手」（.colophon）

### 升级同步
- version-badge / ANN_VERSION / package.json / sw.js CACHE_NAME 一并升至 v2.4.8

## v2.4.7 (2026-08-22)

### 变更
- **周三/六改为上午健身房+下午回家** — `schedule` 周六由 `gymLib` 改指 `gym`；`gym` 清单重写：删去「下午东山口图书馆」整段（平板/平板充电器/笔袋/英语一轮复习书/眼镜盒全部移除），改为「💪 上午健身房 + 🏠 回家必带」（运动袋/大毛巾/紧身衣/换洗衣服/手表/洞洞鞋/手机签到 + 羊城通/家里钥匙/水杯/纸巾/雨伞）；目的地卡片同步改为「💪 上午健身房 + 🏠 下午回家」。`gymLib` 清单/卡片保留未用（v1.0 回退仍可用）
- **鼠标备用电池** — lib（周二/五）与 libBook（周一/四/日）清单在鼠标垫后新增「🔋 鼠标备用电池」（非周三六日带）

### 测试
- 更新周三用例：断言回家清单含运动袋+羊城通、不含平板/平板充电器、目的地含「回家」
- 新增用例：鼠标备用电池仅出现在非周三六清单

### 升级同步
- version-badge / ANN_VERSION / package.json / sw.js CACHE_NAME 一并升至 v2.4.7

## v2.4.6 (2026-08-21)

### 变更
- **平板去重** — lib 清单（周二/五）删除裸「平板」项；「平板（抢免费健身房票）」就是平板本体，二者合并为一项，同一天不再重复出现
- **每天都要带手机** — lib 清单（周二/五）与 libBook 清单（周一/四/日）各新增「📱 手机」普通项；周三/六已有「手机（签到）」，七天全覆盖

### 升级同步
- version-badge / ANN_VERSION / package.json / sw.js CACHE_NAME 一并升至 v2.4.6

## v2.4.5 (2026-08-20)

### 变更
- **周六改广州市图书馆** — `schedule` 将周六从 `gym` 改指 `gymLib`，周六不再提示"无电脑位"，改为上午健身房 + 下午广州市图书馆
- **8:50 签到时间高亮** — 周三/周六清单的"8:50 去全民健身中心附近健身房麦当劳连网签到"提示文字加粗黄色高亮
- **背景图修复** — `resetAll()` / `clearAllData()` 不再移除 `bgImage.visible` 类；container 改半透明确保背景图持续显示

## v2.4.4 (2026-08-16)

### 变更
- **签到说明更新** — "在家用家里WiFi签到截图" 改为 "8:30去全民健身中心附近健身房的麦当劳连网签到截图"（gym/gymLib 段共 4 处）
- **周三周六清单统一** — 周六日程由 gymLib 改为 gym，复用周三清单（上午健身房 + 下午东山口图书馆）

### 修复
- **进度 100% bug** — 手机项（phone:library/phone:gym）原用 inline `style.display='none'` 隐藏，但进度计算用 `:not(.hidden)` 选择器只认 `.hidden` 类，隐藏项被计入总数却无法勾选，永远到不了 100%（周一/四/日等图书馆日触发）。改用 `.hidden` 类隐藏，与 rainItem 一致
- **日程切换状态错位** — 清单变更后旧勾选状态按位置索引恢复会错位；`_restoreDayState` 加长度校验，不一致则丢弃旧状态
- **版本标记统一** — sw.js CACHE_NAME 已为 v2.4.4，本次将 version-badge / ANN_VERSION / package.json 一并升至 v2.4.4

## v2.4.2 (2026-08-09)

### 修复
- **手机显示逻辑修复** — 之前手机项使用了错误的数据格式（`data-phone="xxx"` 字面字符串），导致 `data-phone` 属性未被正确生成到 DOM，JS 过滤逻辑失效，手机项每天都显示。现在改用 `phone:library` / `phone:gym` 格式，`_bItem` 能正确生成属性，过滤逻辑正常工作
- **周二/周五在家清单加手机** — home 清单新增「手机（电脑登微信抢免费健身房票）」，仅在周二、周五显示
- **周三/六健身房手机项修复** — gym/gymLib 清单的手机签到项格式修正，周三/六才显示

## v2.4.1 (2026-08-08)

### 变更
- **图书馆清单加「手机」** — v2.0 lib/gymLib 清单加入 📱 手机（电脑登微信抢免费健身房票），每次去广州市图书馆必带
- **周六占座策略更新** — gymLib 从 gym 拆成独立清单，新增 tip：午饭后早点去图书馆逛一圈物色好位置，一边刷英语一轮复习书一边等座位
- **gymLib 副标题修正** — "平板"改为"中午早点去物色好位置"

## v2.4.0 (2026-08-07)

### 变更
- **周三/周六清单统一** — 都用平板（周三东山口无电脑位、周六广图中午去无位置），gymLib 复用 gym 清单，周三周六带的东西完全一致
- **周六流程更新** — 不再"9:00占位→9:30健身→中午回图书馆"，改为"直接去全民健身中心9:00准时进入，下午去广图"
- **Service Worker 缓存升级** — CACHE_NAME 从 v2.3.1 升到 v2.4.0，强制清除旧缓存，解决纸巾选项看不到的问题

### 变更
- **全部清单加纸巾** — v2.0 和 v1.0 共 8 个清单（gym/gymLib/lib/home × 2 版本）全部加入 🧻 纸巾
- **广州市图书馆加「不要关机」提示** — 涉及广州市图书馆的清单（v2.0 gymLib/lib、v1.0 gymLib/lib）增加 ⚠️ 电脑尽量不要关机，防止连不上网络！

## v2.3.6 (2026-08-06)
