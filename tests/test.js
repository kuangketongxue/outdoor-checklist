/**
 * 出门清单助手 — 自动化测试
 * 运行: node tests/test.js
 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const HTML_PATH = path.join(ROOT, 'index.html');

let passed = 0, failed = 0;
function test(name, fn) {
    try { fn(); passed++; console.log(`  ✓ ${name}`); }
    catch (e) { failed++; console.log(`  ✗ ${name}\n      ${e.message}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error(msg || `expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); }

// 提取 HTML 中的 JS（仅用于独立测试纯函数）
function extractScript() {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const m = html.match(/<script>([\s\S]*?)<\/script>/);
    if (!m) throw new Error('no script tag found');
    return m[1];
}

// 构建带 jsdom 的运行环境
function buildEnv() {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const dom = new JSDOM(html, {
        runScripts: 'dangerously',
        url: 'http://localhost/',
        pretendToBeVisual: true,
        beforeParse(window) {
            // Polyfill fetch：返回失败 Promise，避免初始化中断
            window.fetch = function() {
                return Promise.reject(new Error('fetch disabled in test'));
            };
        }
    });
    return dom;
}

console.log('\n出门清单助手 — 测试\n');

// ═══ 1. 语法与结构测试 ═══
console.log('【语法与结构】');

test('HTML 文件存在且可读', () => {
    assert(fs.existsSync(HTML_PATH), 'index.html not found');
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes('<title>出门清单助手</title>'), 'missing title');
});

test('JS 语法正确（new Function 解析）', () => {
    const js = extractScript();
    new Function(js);  // 语法错误会抛出
});

test('CSS 中定义的类在 HTML/JS 中被使用', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const classes = ['container', 'day-grid', 'checklist', 'weather-card'];
    classes.forEach(c => assert(html.includes(c), `missing class: ${c}`));
});

// ═══ 2. DOM 初始化测试 ═══
console.log('\n【DOM 初始化】');

const dom = buildEnv();
const { window } = dom;
const doc = window.document;

test('7 个星期按钮都存在', () => {
    const btns = doc.querySelectorAll('.day-btn');
    eq(btns.length, 7, `expected 7 day buttons, got ${btns.length}`);
});

test('5 个清单容器都存在', () => {
    ['gymChecklist', 'gymLibChecklist', 'homeChecklist', 'gzLibChecklist', 'libBookChecklist'].forEach(id => {
        assert(doc.getElementById(id), `missing checklist: ${id}`);
    });
});

test('天气卡片元素都存在', () => {
    ['weatherCard', 'weatherError', 'weatherContent'].forEach(id => {
        assert(doc.getElementById(id), `missing weather element: ${id}`);
    });
});

// ═══ 3. 核心功能测试（通过 window 暴露的函数） ═══
console.log('\n【核心功能】');

test('默认选中今天', () => {
    const today = new Date().getDay();
    const active = doc.querySelector('.day-btn.active');
    assert(active, 'no active day button');
    eq(parseInt(active.dataset.day), today, 'active day should be today');
});

test('selectDay 切换后更新 active 状态', () => {
    window.__setTestToday && window.__setTestToday(3); window.selectDay(3);  // 周三
    const active = doc.querySelector('.day-btn.active');
    eq(parseInt(active.dataset.day), 3, 'after selectDay(3), active should be 3');
    assert(window.cur !== null, 'cur should be set after selectDay');
});

test('toggle 切换 checked 状态', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);  // 周一图书馆
    const activeList = doc.querySelector('.checklist.visible');
    assert(activeList, 'visible checklist should exist after selectDay');
    const items = activeList.querySelectorAll('.item');
    if (items.length > 0) {
        const first = items[0];
        const wasChecked = first.classList.contains('checked');
        window.toggle(first);
        eq(first.classList.contains('checked'), !wasChecked, 'toggle should flip checked');
        window.toggle(first);  // 还原
        eq(first.classList.contains('checked'), wasChecked, 'double toggle should restore');
    }
});

test('resetAll 清空所有 checked', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const activeList = doc.querySelector('.checklist.visible');
    const items = activeList.querySelectorAll('.item');
    if (items.length > 0) window.toggle(items[0]);  // 勾一个
    window.resetAll();
    const checked = doc.querySelectorAll('.item.checked');
    eq(checked.length, 0, 'after resetAll, no items should be checked');
});

// ═══ 4. 数据持久化测试 ═══
console.log('\n【数据持久化】');

test('勾选状态存入 _appState.dayStates', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const activeList = doc.querySelector('.checklist.visible');
    const items = activeList.querySelectorAll('.item');
    if (items.length > 0) window.toggle(items[0]);
    // 切日时触发保存（_savePrevDayState）
    window.__setTestToday && window.__setTestToday(2); window.selectDay(2);
    // 新架构：数据存在 _appState.dayStates 而非 localStorage
    // 通过 API 同步，jsdom 中 fetch 会失败，但 _appState 应该有数据
    // 验证方式：检查 _appState 内部状态（通过检查 daystate 的保存行为）
    // 由于 IIFE 内部变量不可直接访问，用间接方式验证：
    // toggle 后 _savePrevDayState 会保存，切日后恢复应该保持 checked
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const listAfterRestore = doc.querySelector('.checklist.visible');
    if (listAfterRestore && items.length > 0) {
        const firstItem = listAfterRestore.querySelectorAll('.item')[0];
        assert(firstItem.classList.contains('checked'), 'first item should be checked after restore from _appState');
    }
});

test('版本切换会清空 daystate', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const activeList = doc.querySelector('.checklist.visible');
    const items = activeList.querySelectorAll('.item');
    if (items.length > 0) window.toggle(items[0]);
    window.__setTestToday && window.__setTestToday(2); window.selectDay(2);
    window.restoreVersion(0);  // 切到 v2.0（应该清空）
    // 验证：重新选周一，勾选状态应该被清空
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const listAfter = doc.querySelector('.checklist.visible');
    if (listAfter) {
        const checked = listAfter.querySelectorAll('.item.checked');
        eq(checked.length, 0, 'after version switch, no items should be checked');
    }
    window.restoreVersion(0);  // 确保切回 v2.0
});

test('周三为上午健身房+下午回家，清单只含运动装备+通用必备（v2.15.0：不再含平板与图书馆物品）', () => {
    window.__setTestToday && window.__setTestToday(3); window.selectDay(3);  // 周三
    const activeList = doc.querySelector('.checklist.visible');
    assert(activeList, 'visible checklist should exist for Wednesday');
    const labels = Array.from(activeList.querySelectorAll('.item .label')).map(l => l.textContent);
    assert(labels.includes('运动袋'), 'Wednesday list should include 运动袋 (morning gym)');
    assert(!labels.includes('平板'), 'Wednesday list should NOT include 平板 (v2.15.0: 下午回家)');
    assert(!labels.includes('平板充电器'), 'Wednesday list should NOT include 平板充电器 (v2.15.0)');
    assert(!labels.includes('笔袋'), 'Wednesday list should NOT include 笔袋 (v2.15.0: 图书馆物品)');
    assert(labels.includes('手机（签到）'), 'Wednesday list should include 手机（签到） (gym sign-in)');
    assert(!labels.includes('英语一轮复习书'), 'Wednesday list should NOT include 英语一轮复习书 (v2.6.0)');
    assert(labels.includes('羊城通'), 'Wednesday list should include 羊城通');
    const title = doc.getElementById('destCard').textContent;
    assert(title.includes('回家'), 'Wednesday dest should include 回家 (v2.15.0)');
    assert(!title.includes('东山口'), 'Wednesday dest should NOT include 东山口 (v2.15.0)');
});

test('周六为上午健身房+下午广州市图书馆，清单含运动袋/平板/平板充电器/手机（签到），不含电脑与普通手机', () => {
    window.__setTestToday && window.__setTestToday(6); window.selectDay(6);  // 周六
    const activeList = doc.querySelector('.checklist.visible');
    assert(activeList, 'visible checklist should exist for Saturday');
    const labels = Array.from(activeList.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    assert(labels.includes('运动袋'), 'Saturday list should include 运动袋 (morning gym)');
    assert(labels.includes('平板'), 'Saturday list should include 平板 (v2.7.1: 平板在周二/三/五/六)');
    assert(labels.includes('平板充电器'), 'Saturday list should include 平板充电器 (v2.7.1)');
    assert(labels.includes('手机（签到）'), 'Saturday list should include 手机（签到） (gym sign-in)');
    assert(!labels.includes('英语一轮复习书'), 'Saturday list should NOT include 英语一轮复习书 (v2.6.0)');
    assert(!labels.includes('手机'), 'Saturday list should NOT include standalone 手机 (only 手机（签到）)');
    assert(labels.includes('羊城通'), 'Saturday list should include 羊城通 (transit home)');
    assert(labels.includes('家里钥匙'), 'Saturday list should include 家里钥匙 (home key)');
    assert(!labels.includes('电脑'), 'Saturday (light library) should NOT include 电脑');
    assert(!labels.includes('鼠标备用电池'), 'Saturday should NOT include 鼠标备用电池');
    const title = doc.getElementById('destCard').textContent;
    assert(title.includes('上午健身房'), 'Saturday dest should include 上午健身房');
    assert(title.includes('广州市图书馆'), 'Saturday dest should include 广州市图书馆');
});

test('平板 + 平板充电器只有周二/周五/周六带（v2.15.0 起：周三下午回家不再带）', () => {
    const shown = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    };
    [2, 5, 6].forEach(d => {
        const labels = shown(d);
        assert(labels.includes('平板'), `day ${d} should include 平板 (v2.15.0)`);
        assert(labels.includes('平板充电器'), `day ${d} should include 平板充电器 (v2.15.0)`);
    });
    [1, 3, 4, 0].forEach(d => {
        const labels = shown(d);
        assert(!labels.includes('平板'), `day ${d} should NOT show 平板 (v2.15.0), got ${JSON.stringify(labels)}`);
        assert(!labels.includes('平板充电器'), `day ${d} should NOT show 平板充电器 (v2.15.0)`);
    });
});

test('切到 v1.0 方案后平板规则同样是周二/周五/周六显示（v2.15.0）', () => {
    window.restoreVersion(1);
    const shown = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    };
    assert(!shown(3).includes('平板'), 'v1.0 Wednesday (gym) should NOT include 平板 (v2.15.0)');
    assert(!shown(3).includes('平板充电器'), 'v1.0 Wednesday (gym) should NOT include 平板充电器 (v2.15.0)');
    assert(shown(6).includes('平板'), 'v1.0 Saturday (gymLib) should include 平板 (v2.15.0)');
    assert(shown(6).includes('平板充电器'), 'v1.0 Saturday (gymLib) should include 平板充电器 (v2.15.0)');
    [1, 3, 4, 0].forEach(d => {
        assert(!shown(d).includes('平板'), `v1.0 day ${d} should NOT show 平板 (v2.15.0)`);
        assert(!shown(d).includes('平板充电器'), `v1.0 day ${d} should NOT show 平板充电器 (v2.15.0)`);
    });
    window.restoreVersion(0);
});

test('所有日期不含普通手机（周三六签到手机除外）', () => {
    [1,2,3,4,5,6,0].forEach(day => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const activeList = doc.querySelector('.checklist.visible');
        const labels = Array.from(activeList.querySelectorAll('.item .label')).map(l => l.textContent);
        assert(!labels.includes('手机'), `day ${day} should NOT include standalone 手机`);
    });
});

test('手机文案按日区分：周二/五抢票、周一/四/日连广图网络、周三/六签到', () => {
    const phoneLabels = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item .label'))
            .map(l => l.textContent)
            .filter(t => t.indexOf('手机（') === 0);
    };
    [2, 5].forEach(d => {
        const labels = phoneLabels(d);
        assert(labels.includes('手机（辅助电脑登录微信抢免费健身房票）'),
            `day ${d} phone should be 抢免费健身房票, got ${JSON.stringify(labels)}`);
    });
    [1, 4, 0].forEach(d => {
        const labels = phoneLabels(d);
        assert(labels.includes('手机（辅助电脑连上广州市图书馆网络）'),
            `day ${d} phone should be 连上广州市图书馆网络, got ${JSON.stringify(labels)}`);
    });
    [3, 6].forEach(d => {
        const labels = phoneLabels(d);
        assert(labels.includes('手机（签到）'), `day ${d} phone should be 手机（签到）, got ${JSON.stringify(labels)}`);
    });
});

test('必带标记只有「家里钥匙」「手机」「耳机」', () => {
    [1, 2, 3, 4, 5, 6, 0].forEach(day => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        const imp = Array.from(visible.querySelectorAll('.item.item-important .label')).map(l => l.textContent);
        assert(imp.includes('家里钥匙'), `day ${day} 必带 should include 家里钥匙`);
        assert(imp.some(t => t.indexOf('手机（') === 0), `day ${day} 必带 should include 手机`);
        assert(!imp.includes('羊城通'), `day ${day} 羊城通 should NOT be 必带`);
        imp.forEach(t => assert(t === '家里钥匙' || t.indexOf('手机（') === 0 || t === '耳机',
            `day ${day} 必带只能是家里钥匙/手机/耳机，got ${t}`));
    });
});

test('所有日期清单都含「耳机」且为必带（v2.6.1 起）', () => {
    [1, 2, 3, 4, 5, 6, 0].forEach(day => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        const labels = Array.from(visible.querySelectorAll('.item .label')).map(l => l.textContent);
        assert(labels.includes('耳机'), `day ${day} should include 耳机`);
        const imp = Array.from(visible.querySelectorAll('.item.item-important .label')).map(l => l.textContent);
        assert(imp.includes('耳机'), `day ${day} 耳机 should be marked 必带`);
    });
});

test('英语一轮复习书全周都不带（v2.6.0 起）', () => {
    const has = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item .label'))
            .map(l => l.textContent).includes('英语一轮复习书');
    };
    [1, 2, 3, 4, 5, 6, 0].forEach(d => assert(!has(d), `day ${d} should NOT include 英语一轮复习书`));
});

// ═══ 5. 天气功能测试 ═══
console.log('\n【天气功能】');

test('鼠标备用电池仅出现在非周三六清单', () => {
    const has = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const activeList = doc.querySelector('.checklist.visible');
        const labels = Array.from(activeList.querySelectorAll('.item .label')).map(l => l.textContent);
        return labels.includes('鼠标备用电池');
    };
    [1,2,4,5,0].forEach(d => assert(has(d), `day ${d} should include 鼠标备用电池`));
    assert(!has(3), '周三 should NOT include 鼠标备用电池');
    assert(!has(6), '周六 should NOT include 鼠标备用电池');
});

test('下雨开关仅在图书馆日（lib/libBook）显示', () => {
    const rainShown = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        const rt = visible.querySelector('.rain-toggle');
        return rt && rt.style.display === 'flex';
    };
    [1,2,4,5,0].forEach(d => assert(rainShown(d), `day ${d} (lib/libBook) should show rain toggle`));
    assert(!rainShown(3), '周三 (gym) should NOT show rain toggle');
    assert(!rainShown(6), '周六 (gymLib) should NOT show rain toggle');
});

test('点击下雨开关显示洞洞鞋，切日后自动重置', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1); // 周一 libBook
    const visible = doc.querySelector('.checklist.visible');
    const rt = visible.querySelector('.rain-toggle');
    rt.click();
    const ri = visible.querySelector('.rain-item');
    assert(!ri.classList.contains('hidden'), 'rain-item should be visible after toggle');
    assert(rt.classList.contains('active'), 'rain-toggle should be active after click');
    // 切到周三 gym：全部重置
    window.__setTestToday && window.__setTestToday(3); window.selectDay(3);
    const anyActive = Array.from(doc.querySelectorAll('.rain-toggle')).some(t => t.classList.contains('active'));
    const anyShown = Array.from(doc.querySelectorAll('.rain-item')).some(i => !i.classList.contains('hidden'));
    assert(!anyActive, 'rain toggles should reset on day switch');
    assert(!anyShown, 'rain items should hide on day switch');
});

test('天气 API 配置已设置', () => {
    // WX_BASE 等是 IIFE 内部变量，通过行为验证：fetchWeather 存在且可调用
    assert(typeof window.fetchWeather === 'function', 'fetchWeather should be exposed on window for testability');
    // 验证天气卡片被创建
    assert(doc.getElementById('weatherCard') !== null, 'weatherCard exists');
});

// ═══ 6. 天气三时段 + 暴雨预警测试 ═══
console.log('\n【天气三时段 + 暴雨预警】');

// 辅助：固定 window.Date 到今天指定小时（仅无参 new Date()/Date.now() 返回固定时间，
// 有参调用转发真实 Date，保证 new Date(fxTime) 解析正常）。finally 恢复。
function withFixedHour(hour, fn) {
    var RealDate = window.Date;
    var fixed = new RealDate();
    fixed.setHours(hour, 0, 0, 0);
    var fixedTs = fixed.getTime();
    window.Date = function() {
        var a = Array.prototype.slice.call(arguments);
        if (a.length === 0) return new RealDate(fixedTs);
        return new (Function.prototype.bind.apply(RealDate, [null].concat(a)))();
    };
    window.Date.now = function() { return fixedTs; };
    window.Date.prototype = RealDate.prototype;
    try { fn(); } finally { window.Date = RealDate; }
}

// 构造某日 hourly 数据
function buildHours(year, month, date, hourList) {
    return hourList.map(function(o){
        var dt = new Date(year, month, date, o.h, 0, 0);
        return { fxTime: dt.toISOString(), temp: String(o.temp), icon: '104', text: o.text, pop: String(o.pop) };
    });
}

var todayReal = new Date();
var TY = todayReal.getFullYear(), TM = todayReal.getMonth(), TD = todayReal.getDate();
var todayDayOfWeek = todayReal.getDay();

test('今天06-09点预报暴雨时显示暴雨预警banner', () => {
    withFixedHour(8, function() {
        // 7点预报大暴雨
        var hours = buildHours(TY, TM, TD, [
            {h:6, text:'阴', pop:10, temp:25}, {h:7, text:'大暴雨', pop:95, temp:24},
            {h:8, text:'阵雨', pop:80, temp:25}, {h:9, text:'多云', pop:5, temp:26},
            {h:10, text:'晴', pop:0, temp:28}, {h:11, text:'晴', pop:0, temp:30},
            {h:12, text:'晴', pop:0, temp:31}, {h:13, text:'晴', pop:0, temp:32}
        ]);
        var cache = {
            daily: [{ tempMax:'32', tempMin:'24', textDay:'大暴雨', textNight:'阵雨', iconDay:'104', humidity:'80', windDirDay:'东', windScaleDay:'4' }],
            hourly168: hours, fromCache: false, t: Date.now()
        };
        window.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
        var banner = doc.querySelector('.wx-storm-banner');
        assert(banner, 'storm banner should appear when 06-09 forecast has 大暴雨');
        assert(banner.textContent.indexOf('大暴雨') >= 0, 'banner should mention 大暴雨');
    });
});

test('今天06-09点无暴雨时不显示预警banner', () => {
    withFixedHour(8, function() {
        var hours = buildHours(TY, TM, TD, [
            {h:6, text:'阴', pop:10, temp:25}, {h:7, text:'多云', pop:5, temp:24},
            {h:8, text:'阵雨', pop:40, temp:25}, {h:9, text:'多云', pop:5, temp:26},
            {h:10, text:'晴', pop:0, temp:28}
        ]);
        var cache = {
            daily: [{ tempMax:'32', tempMin:'24', textDay:'阵雨', textNight:'多云', iconDay:'104', humidity:'80', windDirDay:'东', windScaleDay:'4' }],
            hourly168: hours, fromCache: false, t: Date.now()
        };
        window.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
        var banner = doc.querySelector('.wx-storm-banner');
        assert(!banner, 'no storm banner when 06-09 has no 暴雨');
    });
});

test('今天四个时段常驻（已过时段标「已过」，不再整块消失）', () => {
    withFixedHour(8, function() {
        // v2.13.0 起四个时段永远齐全：7-9 正在走（含 7、8 两点）、12-15 未到（12、13），
        // 16-18 / 21-22 无数据但时段本身仍渲染（不再整块消失，避免被误读成加载失败）。
        var hours = buildHours(TY, TM, TD, [
            {h:6, text:'阴', pop:0, temp:24}, {h:7, text:'多云', pop:0, temp:24},
            {h:8, text:'晴', pop:0, temp:25}, {h:9, text:'晴', pop:0, temp:26},
            {h:10, text:'晴', pop:0, temp:28}, {h:11, text:'晴', pop:0, temp:30},
            {h:12, text:'晴', pop:0, temp:31}, {h:13, text:'晴', pop:0, temp:32}
        ]);
        var cache = {
            daily: [{ tempMax:'32', tempMin:'24', textDay:'晴', textNight:'晴', iconDay:'100', humidity:'60', windDirDay:'东', windScaleDay:'2' }],
            hourly168: hours, fromCache: false, t: Date.now()
        };
        window.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
        var hourEls = doc.querySelectorAll('.wx-hour');
        eq(hourEls.length, 4, 'today should render 4 hour points (7/8 在 7-9 窗口内、12/13 在 12-15), got ' + hourEls.length);
        var groups = doc.querySelectorAll('.wx-period-group');
        assert(groups.length >= 4, '四个时段应全部渲染，got ' + groups.length);
        assert(doc.querySelector('.wx-period-group.live'), '当前时段应标「现在」');
    });
});

test('明天起只显示四时段(7-9/12-15/16-18/21-22)逐小时', () => {
    // 明天日期（Date 构造器自动处理跨月进位）
    var tomorrow = new Date(TY, TM, TD + 1);
    var MY = tomorrow.getFullYear(), MM = tomorrow.getMonth(), MD = tomorrow.getDate();
    var mDayOfWeek = tomorrow.getDay();
    // hourly168 需同时含今天与明天的数据：renderWeather 按 fxTime 日期分组，
    // order[0]=今天、order[1]=明天，只给明天会导致 order[1] 为空、时段不渲染
    var todayHours = buildHours(TY, TM, TD, [
        {h:0, text:'晴', pop:0, temp:24}, {h:12, text:'晴', pop:0, temp:31}
    ]);
    var tomorrowHours = buildHours(MY, MM, MD, [
        {h:6, text:'阴', pop:20, temp:24}, {h:7, text:'多云', pop:10, temp:24},
        {h:12, text:'晴', pop:0, temp:31}, {h:13, text:'阵雨', pop:60, temp:30}, {h:14, text:'阵雨', pop:55, temp:30}, {h:15, text:'多云', pop:20, temp:29},
        {h:20, text:'晴', pop:0, temp:27}, {h:21, text:'晴', pop:0, temp:26}, {h:22, text:'晴', pop:0, temp:25}
    ]);
    var cache = {
        daily: [
            { tempMax:'32', tempMin:'24', textDay:'晴', textNight:'晴', iconDay:'100', humidity:'60', windDirDay:'东', windScaleDay:'2' },
            { tempMax:'30', tempMin:'24', textDay:'阵雨', textNight:'晴', iconDay:'302', humidity:'70', windDirDay:'南', windScaleDay:'3' }
        ],
        hourly168: todayHours.concat(tomorrowHours), fromCache: false, t: Date.now()
    };
    window.__wxSetForTest({ idx: 1, cache: cache, currentDay: mDayOfWeek });
    var groupEls = doc.querySelectorAll('.wx-period-group');
    // 四时段里，明天数据命中的：7(早上) / 12-15(中午) / 21-22(晚上) → 3 组（16-18 无数据）
    eq(groupEls.length, 3, 'should render 3 four-window groups, got ' + groupEls.length);
    var labels = Array.from(groupEls).map(function(g){ return g.querySelector('.wx-period-group-label').textContent; });
    assert(labels.some(function(l){ return l.indexOf('7-9点') >= 0; }), 'should have 7-9点 morning group');
    assert(labels.some(function(l){ return l.indexOf('12-15点') >= 0; }), 'should have 12-15点 noon group');
    assert(labels.some(function(l){ return l.indexOf('21-22点') >= 0; }), 'should have 21-22点 night group');
    // 四时段左闭右开：7(7-9) + 12,13,14(12-15) + 21(21-22) = 5 个小时卡片
    // 6/20 不在窗口，15 属于 16 点档边界外、22 属于 22-23 档，均排除
    var hourEls = doc.querySelectorAll('.wx-hour');
    eq(hourEls.length, 5, 'should render 5 hour cards in four windows (1+3+1), got ' + hourEls.length);
    // 12~15点含阵雨，该分组应有 rain-group 类
    var rainGroup = doc.querySelector('.wx-period-group.rain-group');
    assert(rainGroup, 'group with rain (12-15点 阵雨) should have rain-group class');
});


// ═══ 7. v2.6.0 数据层与设置中心 ═══
console.log('\n【数据层 · 设置中心】');

test('勾选以「物品名数组」保存：键 0-6、值字符串（API 白名单只收 string）', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const st = window.__getAppState();
    delete st.dayStates['1'];
    const list = doc.querySelector('.checklist.visible');
    const first = list.querySelectorAll('.item')[0];
    window.toggle(first);
    const saved = window.__getAppState().dayStates['1'];
    assert(Array.isArray(saved), 'dayStates["1"] should be an array');
    assert(saved.length === 1 && typeof saved[0] === 'string',
        'saved entry should be label string, got ' + JSON.stringify(saved));
    assert(saved[0] === first.querySelector('.label').textContent.trim(), 'saved label should match item text');
    Object.keys(window.__getAppState().dayStates).forEach(k =>
        assert(['0', '1', '2', '3', '4', '5', '6'].includes(k), `dayStates key must be 0-6, got ${k}`));
});

test('清单结构变化不清空勾选（按物品名恢复）', () => {
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const st = window.__getAppState();
    delete st.dayStates['1'];
    const list = doc.querySelector('.checklist.visible');
    const target = list.querySelectorAll('.item')[2];
    const label = target.querySelector('.label').textContent.trim();
    window.toggle(target);
    // 模拟清单结构变化：插入一项
    const extra = doc.createElement('div');
    extra.className = 'item';
    extra.innerHTML = '<div class="check">✓</div><span class="icon">🆕</span><span class="label">新增项</span>';
    list.insertBefore(extra, list.firstChild);
    window.__setTestToday && window.__setTestToday(2); window.selectDay(2);
    window.__setTestToday && window.__setTestToday(1); window.selectDay(1);
    const restored = doc.querySelector('.checklist.visible');
    const labels = Array.from(restored.querySelectorAll('.item.checked .label')).map(l => l.textContent.trim());
    assert(labels.includes(label), `勾选应随物品名保留，got ${JSON.stringify(labels)}`);
    if (extra.parentNode) extra.parentNode.removeChild(extra);
});

test('设置中心：可开可关，含通用/数据/关于三分区', () => {
    assert(doc.getElementById('settingsSheet'), 'settings sheet should exist');
    window.openSheet('settings');
    assert(doc.getElementById('settingsSheet').classList.contains('open'), 'sheet should be open');
    assert(doc.getElementById('sheetMask').classList.contains('open'), 'mask should be open');
    ['schemeSeg', 'dataStats', 'syncDesc', 'statChecked', 'statDone', 'statSnap', 'countdownSwitch', 'motionSwitch']
        .forEach(id => assert(doc.getElementById(id), `missing settings element: ${id}`));
    const groups = Array.from(doc.querySelectorAll('#settingsSheet .set-group-title')).map(e => e.textContent.replace(/\s/g, ''));
    assert(groups.includes('通用') && groups.includes('数据') && groups.includes('关于'),
        'settings should have 通用/数据/关于, got ' + JSON.stringify(groups));
    window.closeSheet();
    assert(!doc.getElementById('settingsSheet').classList.contains('open'), 'sheet should be closed');
});

test('更新日志面板渲染最新 6 版（v2.14.0 起只留最近 6 版，v2.6.0 等早期版移出内嵌数组）', () => {
    window.openSheet('changelog');
    const txt = doc.getElementById('changelogBody').textContent;
    assert(txt.includes('v2.15.0'), 'changelog should include v2.15.0');
    assert(txt.includes('负一层'), 'changelog should describe v2.15.0 负一层自修区');
    eq(doc.querySelectorAll('#changelogBody .log-item').length, 6, '更新日志面板应渲染 6 条');
    window.closeSheet();
});

test('完成记录面板含「完成记录 + 本地快照」两区', () => {
    window.openSheet('history');
    const txt = doc.getElementById('historyBody').textContent.replace(/\s/g, '');
    assert(txt.includes('完成记录'), 'history sheet should have 完成记录');
    assert(txt.includes('本地快照'), 'history sheet should have 本地快照');
    window.closeSheet();
});

test('设置开关：减少动效 / 出门倒计时 可切换', () => {
    window.toggleSetting('reduceMotion');
    assert(doc.body.classList.contains('reduce-motion'), 'body should get reduce-motion class');
    window.toggleSetting('reduceMotion');
    assert(!doc.body.classList.contains('reduce-motion'), 'reduce-motion should be removed');
    window.toggleSetting('showCountdown');
    assert(window.__countdownEnabled === false, 'countdown should be disabled');
    window.toggleSetting('showCountdown');
    assert(window.__countdownEnabled === true, 'countdown should be enabled again');
});

test('数据运维函数已暴露（导出/导入/同步/回滚/提示）', () => {
    ['exportData', 'importData', 'syncNow', 'rollbackSnapshot', 'toast', 'switchScheme']
        .forEach(f => assert(typeof window[f] === 'function', `${f} should be exposed on window`));
});

test('天气渲染后刷新按钮可见（v2.6.0 前恒为 display:none）', () => {
    window.__wxSetForTest({
        idx: 0,
        cache: {
            daily: [{ tempMax: '30', tempMin: '24', textDay: '晴', textNight: '晴', iconDay: '100', humidity: '60', windDirDay: '东', windScaleDay: '2' }],
            hourly168: [], fromCache: false, t: Date.now()
        },
        currentDay: todayDayOfWeek
    });
    const q = doc.getElementById('quotaWrap');
    assert(q.style.display === 'flex', 'quotaWrap should be flex after render, got "' + q.style.display + '"');
});

test('「必带」徽章不遮长文案（label 预留右侧空间）', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(/\.item-important \.label\s*\{[^}]*padding-right/.test(html),
        '.item-important .label should reserve right padding for the 必带 badge');
});

// ═══ 8. v2.7.0 修复项 ═══
console.log('\n【v2.7.0 · 数据过期与方案持久化】');

test('勾选跨周残留防护：dsDates 超 48h 的勾选恢复时被清空', () => {
    const st = window.__getAppState();
    window.__setTestToday(4); window.selectDay(4);          // 先停在别的日子
    st.dayStates['1'] = ['羊城通'];
    st.dsDates['1'] = Date.now() - 100 * 3600 * 1000;       // 100 小时前的勾选
    window.__setTestToday(1); window.selectDay(1);
    const visible = doc.querySelector('.checklist.visible');
    const checked = Array.from(visible.querySelectorAll('.item.checked .label')).map(l => l.textContent.trim());
    assert(!checked.includes('羊城通'), `过期勾选不应恢复，got ${JSON.stringify(checked)}`);
});

test('勾选新鲜度：dsDates 在 48h 内正常恢复（今晚预勾明天不受影响）', () => {
    const st = window.__getAppState();
    window.__setTestToday(4); window.selectDay(4);
    st.dayStates['1'] = ['羊城通'];
    st.dsDates['1'] = Date.now() - 2 * 3600 * 1000;         // 2 小时前
    window.__setTestToday(1); window.selectDay(1);
    const visible = doc.querySelector('.checklist.visible');
    const checked = Array.from(visible.querySelectorAll('.item.checked .label')).map(l => l.textContent.trim());
    assert(checked.includes('羊城通'), `新鲜勾选应恢复，got ${JSON.stringify(checked)}`);
});

test('保存勾选时同步写入 dsDates 时间戳', () => {
    window.__setTestToday(1); window.selectDay(1);
    const visible = doc.querySelector('.checklist.visible');
    const first = visible.querySelectorAll('.item')[0];
    if (!first.classList.contains('checked')) window.toggle(first);
    window.__setTestToday(2); window.selectDay(2);          // 切日触发 _savePrevDayState
    const st = window.__getAppState();
    assert(typeof st.dsDates['1'] === 'number' && Date.now() - st.dsDates['1'] < 5000,
        'dayStates["1"] 保存时 dsDates["1"] 应盖时间戳，got ' + st.dsDates['1']);
});

test('日程方案选择持久化：switchScheme 写入 localStorage', () => {
    window.switchScheme(1);
    eq(window.localStorage.getItem('oc_scheme_idx'), '1', 'switchScheme(1) 应记住 v1.0');
    assert(doc.getElementById('schemeDesc').textContent.includes('v1.0'), 'schemeDesc 应显示 v1.0');
    window.switchScheme(0);
    eq(window.localStorage.getItem('oc_scheme_idx'), '0', 'switchScheme(0) 应记住 v2.0');
});

test('刷新后恢复上次选择的日程方案（新 DOM 预置 oc_scheme_idx=1）', () => {
    const dom2 = new JSDOM(fs.readFileSync(HTML_PATH, 'utf8'), {
        runScripts: 'dangerously', url: 'http://localhost/', pretendToBeVisual: true,
        beforeParse(w) {
            w.fetch = () => Promise.reject(new Error('fetch disabled in test'));
            w.localStorage.setItem('oc_scheme_idx', '1');
        }
    });
    try {
        const d2 = dom2.window.document;
        assert(d2.getElementById('schemeDesc').textContent.includes('v1.0'), 'init 应按 localStorage 恢复 v1.0');
        assert(d2.getElementById('gzLibChecklist').innerHTML.includes('物理卷子一张 + 答案'), 'v1.0 清单应已渲染');
        assert(!d2.getElementById('gzLibChecklist').innerHTML.includes('鼠标备用电池'), '不应是 v2.0 清单');
    } finally { dom2.window.close(); }
});

console.log('\n【v2.7.0 · 交互与离线】');

test('下雨开关同样只能操作今天/明天', () => {
    window.__setTestToday(1); window.selectDay(5);           // 周五（明天是周二，周五不可编辑）
    const visible = doc.querySelector('.checklist.visible');
    const rt = visible.querySelector('.rain-toggle');
    assert(rt && rt.style.display === 'flex', '周五应显示下雨开关');
    rt.click();
    assert(!rt.classList.contains('active'), '非可编辑日不应能激活下雨开关');
    window.__setTestToday(5); window.selectDay(5);           // 周五=今天 → 可操作
    rt.click();
    assert(rt.classList.contains('active'), '当天应能激活下雨开关');
    rt.click();                                              // 还原
});

test('离线有缓存时「离线模式」提示保持可见（不被 renderWeather 覆盖）', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const m = html.match(/if \(wxCache\) \{[\s\S]*?renderWeather\(\);[\s\S]*?return;\s*\}/);
    assert(m, 'fetchWeather 缓存回退分支应存在');
    assert(/err\.style\.display = 'block'/.test(m[0]), '缓存分支 renderWeather 后应重新显示 err 提示');
});

test('天气本地缓存超 48h 不再使用', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(/wx_cache[\s\S]{0,200}?48 \* 3600 \* 1000/.test(html), '读取 wx_cache 应有 48h 过期判断');
});

console.log('\n【v2.7.0 · 资源与部署】');

test('PWA 图标齐全：192/512/maskable 存在且 manifest 引用', () => {
    ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png'].forEach(f =>
        assert(fs.existsSync(path.join(ROOT, f)), `missing ${f}`));
    const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    const srcs = mf.icons.map(i => i.src);
    assert(srcs.includes('/icon-512.png'), 'manifest 应含 512 图标');
    assert(mf.icons.some(i => i.purpose === 'maskable'), 'manifest 应含 maskable 图标');
    eq(mf.version, '2.15.0', 'manifest 版本应为 2.15.0');
});

test('背景图已压缩（新文件名、单张 < 400KB）', () => {
    ['assets/gym-270.jpg', 'assets/library-270.jpg'].forEach(f => {
        const p = path.join(ROOT, f);
        assert(fs.existsSync(p), `missing ${f}`);
        assert(fs.statSync(p).size < 400 * 1024, `${f} 应 < 400KB，got ${Math.round(fs.statSync(p).size / 1024)}KB`);
    });
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes('assets/gym-270.jpg') && html.includes('assets/library-270.jpg'), 'index.html 应引用新图');
    assert(!/url\(assets\/(gym|library)\.jpg\)/.test(html), '不应再引用旧大图文件名');
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert(sw.includes("CACHE_NAME = 'checklist-v2.15.0'"), 'sw CACHE_NAME 必须升到 v2.15.0');
    assert(sw.includes('/icon-512.png'), 'sw 应预缓存 512 图标');
    assert(!sw.includes('/assets/gym.jpg'), 'sw 不应再缓存旧背景图');
});

test('内部文件拦截：functions/_middleware.js 存在且覆盖关键路径', () => {
    const mwPath = path.join(ROOT, 'functions', '_middleware.js');
    assert(fs.existsSync(mwPath), 'functions/_middleware.js 必须存在');
    const mw = fs.readFileSync(mwPath, 'utf8');
    ['CLAUDE\\.md', 'README\\.md', 'docs', 'tests', 'wrangler\\.toml', 'package(-lock)?\\.json', '_headers', '\\.github']
        .forEach(p => assert(mw.includes(p), `_middleware 应拦截 ${p}`));
    assert(/status:\s*404/.test(mw), '拦截应返回 404');
});

test('版本同步：ANN_VERSION / 徽章 / package.json / manifest 一致为 2.15.0', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes("var ANN_VERSION = '2.15.0'"), 'ANN_VERSION 应为 2.15.0');
    // 直接量 DOM textContent（旧版 html.includes 只匹配到 CSS 注释，属于假绿）
    eq(doc.getElementById('versionBadge').textContent.trim(), 'v2.15.0 · 位置锁定珠江新城', 'version-badge DOM 文本应更新');
    assert(html.includes('id="aboutVer"') && /id="aboutVer"[^>]*>v2\.15\.0</.test(html), '关于区版本应更新');
    eq(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version, '2.15.0', 'package.json 版本');
    eq(JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8')).version, '2.15.0', 'package-lock 版本');
    assert(html.includes("v: 'v2.15.0'"), '程序内 CHANGELOG 数组应含 v2.15.0');
    assert(!html.includes("v: 'v2.7.0'"), '最旧的 v2.7.0 应已移出程序内数组');
    const c0 = html.indexOf('var CHANGELOG = [');
    const c1 = html.indexOf('        ];', c0);
    const block = html.slice(c0, c1);
    eq((block.match(/\{ v: 'v/g) || []).length, 6, '程序内 CHANGELOG 必须恰好保留最近 6 版');
    assert(!html.includes("v: 'v2.5.6'"), '旧版 v2.5.6 不应在 CHANGELOG 数组中');
});

test('v2.14.0 朱砂绢本视觉契约：令牌、防叠字与状态分层', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'));
    ['rgba(10,13,24', 'rgba(11,15,22', 'rgba(18,23,34'].forEach(s =>
        assert(!css.includes(s), 'CSS 不应残留冷蓝硬编码 ' + s));
    const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    eq(mf.theme_color, '#13100d', 'manifest theme_color 应为暖墨 #13100d');
    eq(mf.background_color, '#13100d', 'manifest background_color 应与主题一致');
    assert(html.includes('content="#13100d"'), 'meta theme-color 应与 manifest 同步');
    assert(css.includes('--blue: #86b4e4'), '--blue 应为真蓝');
    assert(css.includes('content: "必\\A 带"') && css.includes('white-space: pre'), '必带应为竖排印章');
    assert(css.includes('.day-btn .badge { position: static'), '星期徽标应同行排列防叠字');
});

// ═══ v2.8.1 · 位置锁定珠江新城 ═══
console.log('\n【v2.8.1 · 位置锁定珠江新城】');

test('降水分级阈值：<0.5 基本无雨 / <3 零星 / 其余有雨', () => {
    const v = dom.window._wxVerdict;
    assert(typeof v === 'function', '_wxVerdict 应暴露');
    eq(v(0), 'dry'); eq(v(0.4), 'dry'); eq(v(0.5), 'drizzle');
    eq(v(2.9), 'drizzle'); eq(v(3), 'rain');
    eq(v(null), 'unknown'); eq(v(''), 'unknown'); eq(v('abc'), 'unknown');
});

test('互证块：和风说小雨而多数源 0mm 时必须标「不一致」', () => {
    const set = dom.window._wxSetConsensus, html = dom.window._wxConsensusHtml;
    assert(typeof set === 'function' && typeof html === 'function', '函数应暴露');
    // 2026-11-19 的真实数据：和风 1.0mm(小雨)，五源中位 0mm
    set({ ok: true, days: [{ date: '2026-11-19', label: '今天', median: 0, max: 0.5,
        wet: 1, total: 5, verdict: 'dry', text: '基本无雨',
        bySrc: { '中国气象局': 0, 'ECMWF': 0, '德国ICON': 0, '美国GFS': 0, '挪威met.no': 0.5 } }] });
    const out = html({ fxDate: '2026-11-19', precip: '1.0', textDay: '小雨' });
    assert(out.indexOf('和风与多数源不一致') >= 0, '应标出分歧，实际: ' + out.slice(0, 80));
    assert(out.indexOf('基本无雨') >= 0, '应写出多数结论');
    assert(out.indexOf('挪威met.no 0.5mm') >= 0, '应列出各源数值');
    assert(/wx-consensus warn/.test(out), '分歧时应带 warn 样式');
});

test('互证块：和风与多数源一致时不报警、非当天返回空', () => {
    const set = dom.window._wxSetConsensus, html = dom.window._wxConsensusHtml;
    set({ ok: true, days: [{ date: '2026-11-20', median: 3.4, max: 14.2, wet: 5, total: 5,
        verdict: 'rain', text: '有雨', bySrc: { '和风天气': 3.4 } }] });
    const ok = html({ fxDate: '2026-11-20', precip: '3.4', textDay: '小雨' });
    assert(ok.indexOf('多源核验') >= 0 && ok.indexOf('不一致') < 0, '一致时不该报警');
    assert(!/warn/.test(ok), '一致时不该带 warn');
    eq(html({ fxDate: '2026-12-31', precip: '1' }), '', '没有对应日期应返回空串');
    set(null);
    eq(html({ fxDate: '2026-11-20', precip: '1' }), '', '没有互证数据时返回空串');
});

test('标题修正：跨两档且 ≥4 源才改写，原判留在括号里', () => {
    const set = dom.window._wxSetConsensus, hl = dom.window._wxHeadline;
    const mk = (total, verdict, text) => ({ ok: true, days: [{ date: '2026-11-19', total,
        median: 0, max: 0.5, wet: 1, verdict, text, bySrc: {} }] });
    // dry ↔ rain，5 源 → 改写，且必须保留和风原话
    set(mk(5, 'dry', '基本无雨'));
    const a = hl({ fxDate: '2026-11-19', precip: '1.0', textDay: '小雨', textNight: '小雨' });
    assert(a.fixed === true, '跨两档应改写');
    eq(a.text, '基本无雨（和风报小雨）');
    // 同档 → 不改
    set(mk(5, 'rain', '有雨'));
    const b = hl({ fxDate: '2026-11-19', precip: '5.0', textDay: '中雨', textNight: '小雨' });
    assert(b.fixed === false && b.text.indexOf('中雨') === 0, '一致时不该改写');
    // dry ↔ drizzle 只差一档 → 不改，交给备注（文案说多云、量只有 1mm 的那种）
    set(mk(5, 'dry', '基本无雨'));
    const c = hl({ fxDate: '2026-11-19', precip: '1.0', textDay: '多云', textNight: '多云' });
    assert(c.fixed === false, 'dry ↔ drizzle 只差一档，不该改标题');
    // 但文案写「小雨」时按文案算有雨（两档）—— 2026-11-19 实测就是这一格，必须改写
    const c2 = hl({ fxDate: '2026-11-19', precip: '1.0', textDay: '小雨', textNight: '小雨' });
    assert(c2.fixed === true, '"小雨"文案 + 1mm 应判有雨并改写');
    // 票数不足 4 家 → 不改（不能被两三家压过主源）
    set(mk(3, 'dry', '基本无雨'));
    const d = hl({ fxDate: '2026-11-19', precip: '9.0', textDay: '大雨', textNight: '大雨' });
    assert(d.fixed === false, '少于 4 源不改写');
    // 没互证数据 → 原样
    set(null);
    eq(hl({ fxDate: '2026-11-19', precip: '1', textDay: '小雨', textNight: '小雨' }).text, '小雨 → 小雨');
});

test('互证是旁路：主天气不依赖它，接口挂掉只少一块', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes("fetch('/api/wx-consensus')"), '应单独请求互证接口');
    assert(!/if \(!wxConsensus\)[^}]*return;/.test(html), '不许因为缺互证就中断天气渲染');
});

// ═══ v2.8.1 · 位置锁定「天河区珠江新城」 ═══
console.log('\n【v2.8.1 · 位置】');

test('天气坐标锁定珠江新城，且主源与互证源是同一个点', () => {
    const w = fs.readFileSync(path.join(ROOT, 'functions/api/weather.js'), 'utf8');
    const c = fs.readFileSync(path.join(ROOT, 'functions/api/wx-consensus.js'), 'utf8');
    const mw = w.match(/WEATHER_LOCATION = '([\d.]+),([\d.]+)'/);
    assert(mw, 'weather.js 里应能取到 WEATHER_LOCATION');
    const lon = parseFloat(mw[1]), lat = parseFloat(mw[2]);
    // 珠江新城 bbox（花城广场 ~23.118,113.324）：落到这儿才算对
    assert(lat > 23.108 && lat < 23.130, `纬度 ${lat} 不在珠江新城范围`);
    assert(lon > 113.315 && lon < 113.338, `经度 ${lon} 不在珠江新城范围`);
    const mc = c.match(/const LAT = ([\d.]+), LON = ([\d.]+)/);
    assert(mc, 'wx-consensus.js 里应能取到 LAT/LON');
    eq(parseFloat(mc[1]), lat, '互证源的纬度必须与主源一致');
    eq(parseFloat(mc[2]), lon, '互证源的经度必须与主源一致');
});

test('卡片上写明地点，别让人猜是哪个城市', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes('📍 珠江新城'), '天气卡应标出「珠江新城」');
    assert(html.includes('和风天气（珠江新城）'), '设置里的数据源说明也要写珠江新城，不能还写「广州天河」');
});

// ═══ 总结 ═══
console.log(`\n${'='.repeat(40)}`);
console.log(`测试完成：通过 ${passed} / 失败 ${failed}`);
console.log('='.repeat(40) + '\n');

// 清理定时器，让进程正常退出
if (window._wxTimer) window.clearTimeout(window._wxTimer);

if (failed > 0) process.exit(1);
process.exit(0);
