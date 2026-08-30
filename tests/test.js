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

test('周三为上午健身房+下午回家，清单含运动袋不含平板', () => {
    window.__setTestToday && window.__setTestToday(3); window.selectDay(3);  // 周三
    const activeList = doc.querySelector('.checklist.visible');
    assert(activeList, 'visible checklist should exist for Wednesday');
    const labels = Array.from(activeList.querySelectorAll('.item .label')).map(l => l.textContent);
    assert(labels.includes('运动袋'), 'Wednesday list should include 运动袋 (morning gym)');
    assert(labels.includes('羊城通'), 'Wednesday list should include 羊城通 (go home)');
    assert(!labels.includes('平板'), 'Wednesday (回家) should NOT include 平板');
    assert(!labels.includes('平板充电器'), 'Wednesday (回家) should NOT include 平板充电器');
    const title = doc.getElementById('destCard').textContent;
    assert(title.includes('回家'), 'Wednesday dest should include 回家');
});

test('周六为上午健身房+下午广州市图书馆，清单含运动袋/平板/英语一轮复习书/通用必备', () => {
    window.__setTestToday && window.__setTestToday(6); window.selectDay(6);  // 周六
    const activeList = doc.querySelector('.checklist.visible');
    assert(activeList, 'visible checklist should exist for Saturday');
    const labels = Array.from(activeList.querySelectorAll('.item .label')).map(l => l.textContent);
    assert(labels.includes('运动袋'), 'Saturday list should include 运动袋 (morning gym)');
    assert(labels.includes('平板'), 'Saturday list should include 平板 (afternoon library)');
    assert(labels.includes('英语一轮复习书'), 'Saturday list should include 英语一轮复习书 (library study)');
    assert(labels.includes('羊城通'), 'Saturday list should include 羊城通 (transit home)');
    assert(labels.includes('家里钥匙'), 'Saturday list should include 家里钥匙 (home key)');
    assert(!labels.includes('电脑'), 'Saturday (light library) should NOT include 电脑');
    assert(!labels.includes('鼠标备用电池'), 'Saturday should NOT include 鼠标备用电池');
    const title = doc.getElementById('destCard').textContent;
    assert(title.includes('上午健身房'), 'Saturday dest should include 上午健身房');
    assert(title.includes('广州市图书馆'), 'Saturday dest should include 广州市图书馆');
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

// ═══ 总结 ═══
console.log(`\n${'='.repeat(40)}`);
console.log(`测试完成：通过 ${passed} / 失败 ${failed}`);
console.log('='.repeat(40) + '\n');

// 清理定时器，让进程正常退出
if (window._wxTimer) window.clearTimeout(window._wxTimer);

if (failed > 0) process.exit(1);
process.exit(0);
