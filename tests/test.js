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
window.confirm = () => true;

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

test('周三为上午健身房+下午回家，清单只带运动装备，不带平板与图书馆物品（v2.8.0）', () => {
    window.__setTestToday && window.__setTestToday(3); window.selectDay(3);  // 周三
    const activeList = doc.querySelector('.checklist.visible');
    assert(activeList, 'visible checklist should exist for Wednesday');
    const labels = Array.from(activeList.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    assert(labels.indexOf('运动袋') >= 0, 'Wednesday list should include 运动袋 (morning gym)');
    assert(labels.indexOf('大毛巾') >= 0, 'Wednesday list should include 大毛巾');
    assert(labels.indexOf('紧身衣') >= 0, 'Wednesday list should include 紧身衣');
    assert(labels.indexOf('手机（签到）') >= 0, 'Wednesday list should include 手机（签到） (gym sign-in)');
    assert(labels.indexOf('羊城通') >= 0, 'Wednesday list should include 羊城通');
    assert(labels.indexOf('家里钥匙') >= 0, 'Wednesday list should include 家里钥匙');
    assert(labels.indexOf('耳机') >= 0, 'Wednesday list should include 耳机');
    // v2.8.0：周三下午回家，不再带图书馆那套东西
    ['平板', '平板充电器', '笔袋', '水杯', '纸巾', '雨伞'].forEach(t =>
        assert(labels.indexOf(t) < 0, 'Wednesday should NOT include ' + t + ' (v2.8.0 下午回家), got ' + JSON.stringify(labels)));
    assert(activeList.textContent.indexOf('东山口') < 0, 'Wednesday list should NOT mention 东山口 (v2.8.0)');
    assert(activeList.textContent.indexOf('英语一轮复习书') < 0, 'Wednesday list should NOT include 英语一轮复习书 (v2.6.0)');
    const title = doc.getElementById('destCard').textContent;
    assert(title.indexOf('下午回家') >= 0, 'Wednesday dest should include 下午回家, got ' + title);
    assert(title.indexOf('东山口') < 0, 'Wednesday dest should NOT include 东山口 (v2.8.0), got ' + title);
    assert(title.indexOf('图书馆') < 0, 'Wednesday dest should NOT include 图书馆 (v2.8.0), got ' + title);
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

test('平板 + 平板充电器只有周二/周五/周六带（v2.8.0 起，周三不再带）', () => {
    const shown = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    };
    [2, 5, 6].forEach(d => {
        const labels = shown(d);
        assert(labels.indexOf('平板') >= 0, 'day ' + d + ' should include 平板 (v2.8.0)');
        assert(labels.indexOf('平板充电器') >= 0, 'day ' + d + ' should include 平板充电器 (v2.8.0)');
    });
    [1, 3, 4, 0].forEach(d => {
        const labels = shown(d);
        assert(labels.indexOf('平板') < 0, 'day ' + d + ' should NOT show 平板 (v2.8.0), got ' + JSON.stringify(labels));
        assert(labels.indexOf('平板充电器') < 0, 'day ' + d + ' should NOT show 平板充电器 (v2.8.0)');
    });
});

test('切到 v1.0 方案后平板规则同样是周二/周五/周六显示', () => {
    window.restoreVersion(1);
    const shown = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    };
    assert(shown(6).indexOf('平板') >= 0, 'v1.0 Saturday (gymLib) should include 平板');
    assert(shown(6).indexOf('平板充电器') >= 0, 'v1.0 Saturday (gymLib) should include 平板充电器 (v2.8.0)');
    [1, 3, 4, 0].forEach(d => {
        assert(shown(d).indexOf('平板') < 0, 'v1.0 day ' + d + ' should NOT show 平板 (v2.8.0)');
        assert(shown(d).indexOf('平板充电器') < 0, 'v1.0 day ' + d + ' should NOT show 平板充电器 (v2.8.0)');
    });
    window.restoreVersion(0);
});

test('v2.8.0：周三不再带图书馆物品，进度分母同步变小', () => {
    window.__setTestToday(3); window.selectDay(3);
    const visible = doc.querySelector('.checklist.visible');
    const labels = Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    ['平板', '平板充电器', '笔袋', '水杯', '纸巾', '雨伞'].forEach(t =>
        assert(labels.indexOf(t) < 0, '周三不该带 ' + t + '（v2.8.0）'));
    const total = visible.querySelectorAll('.item:not(.hidden)').length;
    eq(total, labels.length, '周三可见项数与 label 数应一致');
    const st = doc.getElementById('progressLabel').textContent;
    eq(st.split('/')[1].trim(), String(total), '进度分母应等于可见项数 ' + total);
});

test('v2.8.0：周六仍保留平板与笔袋（下午广图），与周三不再混淆', () => {
    window.__setTestToday(6); window.selectDay(6);
    const satLabels = Array.from(doc.querySelector('.checklist.visible')
        .querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    assert(satLabels.indexOf('平板') >= 0, '周六仍应带平板');
    assert(satLabels.indexOf('笔袋') >= 0, '周六仍应带笔袋');
    window.__setTestToday(3); window.selectDay(3);
    const wedLabels = Array.from(doc.querySelector('.checklist.visible')
        .querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    assert(wedLabels.indexOf('平板') < 0, '周三不应带平板');
    assert(wedLabels.indexOf('笔袋') < 0, '周三不应带笔袋');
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

test('必带标记 = 家里钥匙/手机/耳机 + 周二/五平板充电器 + 周六笔袋（v2.11.0）', () => {
    [1, 2, 3, 4, 5, 6, 0].forEach(day => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        const imp = Array.from(visible.querySelectorAll('.item.item-important .label')).map(l => l.textContent);
        assert(imp.includes('家里钥匙'), `day ${day} 必带 should include 家里钥匙`);
        assert(imp.some(t => t.indexOf('手机（') === 0), `day ${day} 必带 should include 手机`);
        assert(!imp.includes('羊城通'), `day ${day} 羊城通 should NOT be 必带`);
        // v2.10.0：周六（gymLib）新增「笔袋」必带；v2.11.0：周二/五（lib）新增「平板充电器」必带
        const allowed = ['家里钥匙', '耳机', '笔袋', '平板充电器'];
        imp.forEach(t => assert(allowed.includes(t) || t.indexOf('手机（') === 0,
            `day ${day} 必带只能是 家里钥匙/手机/耳机（周二/五另有平板充电器，周六另有笔袋），got ${t}`));
        if (day === 6) assert(imp.includes('笔袋'), 'day 6 笔袋 should be marked 必带（v2.10.0 起）');
        else assert(!imp.includes('笔袋'), 'day ' + day + ' 笔袋 should NOT be 必带（只有周六）');
        if (day === 2 || day === 5) assert(imp.includes('平板充电器'), `day ${day} 平板充电器 should be marked 必带（v2.11.0）`);
        else assert(!imp.includes('平板充电器'), 'day ' + day + ' 平板充电器 should NOT be 必带（只有周二/五）');
    });
    // 收尾复位：DOM 状态跨用例共享
    doc.querySelectorAll('.item.checked').forEach(it => {
        it.classList.remove('checked');
        it.setAttribute('aria-checked', 'false');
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

test('英语一轮复习书改成「仅周一带」（v2.9.0，v2.6.0~v2.8.1 为全周都不带）', () => {
    const has = (day) => {
        window.__setTestToday && window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        // 断言「某天不含 X」必须用 :not(.hidden)——否则周四/日被隐藏的项仍会被读出来
        return Array.from(visible.querySelectorAll('.item:not(.hidden) .label'))
            .map(l => l.textContent).includes('英语一轮复习书');
    };
    assert(has(1), '周一应带英语一轮复习书');
    [0, 2, 3, 4, 5, 6].forEach(d => assert(!has(d), `day ${d} should NOT 带英语一轮复习书`));
});

// ═══ v2.9.0 回归测试（周一专属物品）═══
console.log('\n【v2.9.0 · 周一专属物品】');

test('v2.9.0：周一可见清单含「牙刷牙杯」与「英语一轮复习书」，且带 data-day-only="1"', () => {
    window.__setTestToday(1); window.selectDay(1);
    const visible = doc.querySelector('.checklist.visible');
    const labels = Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
    assert(labels.includes('牙刷牙杯'), '周一应带牙刷牙杯');
    assert(labels.includes('英语一轮复习书'), '周一应带英语一轮复习书');
    ['牙刷牙杯', '英语一轮复习书'].forEach(t => {
        const el = Array.from(visible.querySelectorAll('.item:not(.hidden)'))
            .find(i => i.querySelector('.label').textContent === t);
        eq(el.getAttribute('data-day-only'), '1', `${t} 应带 data-day-only="1"`);
    });
});

test('v2.9.0：周四/周日同为 libBook，但不含这两件（走显隐而非独立清单）', () => {
    [4, 0].forEach(d => {
        window.__setTestToday(d); window.selectDay(d);
        const visible = doc.querySelector('.checklist.visible');
        eq(visible.id, 'libBookChecklist', `day ${d} 仍应复用 libBookChecklist（不新建独立清单）`);
        const labels = Array.from(visible.querySelectorAll('.item:not(.hidden) .label')).map(l => l.textContent);
        ['牙刷牙杯', '英语一轮复习书'].forEach(t =>
            assert(labels.indexOf(t) < 0, `day ${d} 不应带 ${t}`));
    });
});

test('v2.9.0：周一专属物品的勾选不跨天残留（隐藏时清 checked）', () => {
    window.__setTestToday(1); window.selectDay(1);
    const visible = doc.querySelector('.checklist.visible');
    const brush = Array.from(visible.querySelectorAll('.item:not(.hidden)'))
        .find(i => i.querySelector('.label').textContent === '牙刷牙杯');
    window.toggle(brush);
    assert(brush.classList.contains('checked'), '周一应能勾上牙刷牙杯');
    window.__setTestToday(4); window.selectDay(4);
    assert(!brush.classList.contains('checked'), '切到周四后牙刷牙杯的勾选应被清掉');
    window.__setTestToday(1); window.selectDay(1);
    const total = doc.querySelector('.checklist.visible').querySelectorAll('.item:not(.hidden)').length;
    const st = doc.getElementById('progressLabel').textContent;
    eq(st.split('/')[1].trim(), String(total), '进度分母应等于周一可见项数 ' + total);
    // ⚠️ 收尾必须清干净：本用例勾过「牙刷牙杯」，若不清，后面的 dayStates 用例会因
    // toggle 把已勾项取消而拿到空数组（DOM 状态在本套件里是跨用例共享的）。
    window.resetAll();
    delete window.__getAppState().dayStates['1'];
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

test('今天显示未来6小时逐小时天气（6个小时点）', () => {
    withFixedHour(8, function() {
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
        eq(hourEls.length, 6, 'today should render 6 hour points (current+next5), got ' + hourEls.length);
    });
});

test('明天起显示三时段(6~7/12~15/20~22)逐小时', () => {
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
    eq(groupEls.length, 3, 'should render 3 period groups, got ' + groupEls.length);
    var labels = Array.from(groupEls).map(function(g){ return g.querySelector('.wx-period-group-label').textContent; });
    assert(labels.indexOf('6~7点') >= 0, 'should have 6~7点 group');
    assert(labels.indexOf('12~15点') >= 0, 'should have 12~15点 group');
    assert(labels.indexOf('20~22点') >= 0, 'should have 20~22点 group');
    // 逐小时：6,7 + 12,13,14,15 + 20,21,22 = 9 个小时卡片
    var hourEls = doc.querySelectorAll('.wx-hour');
    eq(hourEls.length, 9, 'should render 9 hour cards (2+4+3), got ' + hourEls.length);
    // 12~15点含阵雨，该分组应有 rain-group 类
    var rainGroup = doc.querySelector('.wx-period-group.rain-group');
    assert(rainGroup, 'group with rain (12~15点 阵雨) should have rain-group class');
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

test('更新日志面板渲染出 v2.11.1 与最近 6 版', () => {
    window.openSheet('changelog');
    const txt = doc.getElementById('changelogBody').textContent;
    assert(txt.indexOf('v2.11.1') >= 0, 'changelog should include v2.11.1');
    assert(txt.indexOf('温度口径') >= 0, 'changelog 应提到本版「温度口径」修复');
    assert(txt.indexOf('笔袋') >= 0, 'changelog 应提到本周的「笔袋」必带');
    assert(txt.indexOf('牙刷牙杯') >= 0, 'changelog 应提到「牙刷牙杯」');
    assert(txt.indexOf('全天详情') >= 0, 'changelog should mention 全天详情');
    assert(txt.indexOf('下午回家') >= 0, 'changelog should mention 下午回家');
    assert(txt.indexOf('跨设备') >= 0 || txt.indexOf('离线') >= 0 || txt.indexOf('焦点') >= 0, 'changelog 应含历史版本关键词');
    ['v2.11.1','v2.11.0','v2.10.0','v2.9.0','v2.8.1','v2.8.0'].forEach(v =>
        assert(txt.indexOf(v) >= 0, 'changelog panel should include ' + v));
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
    eq(mf.version, '2.11.1', 'manifest 版本应为 2.11.1');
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
    assert(sw.includes("CACHE_NAME = 'checklist-v2.11.1'"), 'sw CACHE_NAME 必须升到 v2.11.1');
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

test('版本同步：ANN_VERSION / 徽章 / package.json 一致为 2.11.1', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes("var ANN_VERSION = '2.11.1'"), 'ANN_VERSION 应为 2.11.1');
    assert(html.includes('v2.11.1') && html.includes('badge-note') && html.includes('天气温度口径统一'), 'version-badge 应更新');
    assert(html.includes('id="aboutVer"') && /id="aboutVer"[^>]*>v2\.11\.1</.test(html), '关于区版本应更新');
    eq(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version, '2.11.1', 'package.json 版本');
    eq(JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).version, '2.11.1', 'manifest 版本');
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    assert(sw.includes("checklist-v2.11.1"), 'sw.js CACHE_NAME 应为 checklist-v2.11.1');
    // 程序内 CHANGELOG 只保留最近 6 版
    ['v2.11.1','v2.11.0','v2.10.0','v2.9.0','v2.8.1','v2.8.0'].forEach(v =>
        assert(html.includes("v: '" + v + "'"), '程序内 CHANGELOG 应含 ' + v));
    assert(!html.includes("v: 'v2.7.2'") && !html.includes("v: 'v2.7.1'") && !html.includes("v: 'v2.7.0'"),
        '程序内 CHANGELOG 只保留最近 6 版（v2.7.2/v2.7.1/v2.7.0 应已删除）');
    // 条数必须恰好 6（防误删中段 / 忘删最旧）
    eq((html.match(/\{ v: 'v2\./g) || []).length, 6, '程序内 CHANGELOG 应恰好 6 条');
});

test('v2.8.0：manifest 启动色与 index.html 的 theme-color 同为 #0a0a0a', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const mf = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
    assert(html.includes('<meta name="theme-color" content="#0a0a0a">'), 'index.html theme-color 应为 #0a0a0a');
    eq(mf.theme_color, '#0a0a0a', 'manifest theme_color 应为 #0a0a0a（v2.6.0 换暖调时漏改）');
    eq(mf.background_color, '#0a0a0a', 'manifest background_color 应为 #0a0a0a');
    assert(!html.includes('#0b0f16'), '不应再残留旧冷蓝 #0b0f16');
});

// ═══ v2.10.0 回归测试（周六笔袋标必带 + 死代码清理）═══
console.log('\n【v2.10.0 · 周六笔袋标必带】');

test('v2.10.0：周六（gymLib）笔袋标记为必带，且只有周六', () => {
    const impOf = (day) => {
        window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item.item-important .label')).map(l => l.textContent);
    };
    assert(impOf(6).includes('笔袋'), '周六笔袋应为必带');
    [1, 2, 3, 4, 5, 0].forEach(d =>
        assert(!impOf(d).includes('笔袋'), 'day ' + d + ' 笔袋不应为必带'));
    // 收尾复位：DOM 状态跨用例共享
    doc.querySelectorAll('.item.checked').forEach(it => {
        it.classList.remove('checked');
        it.setAttribute('aria-checked', 'false');
    });
});

test('v2.10.0：周六笔袋仍带 ✏️ 图标且文案未变（勾选 key 不受影响）', () => {
    window.__setTestToday(6); window.selectDay(6);
    const visible = doc.querySelector('.checklist.visible');
    const el = Array.from(visible.querySelectorAll('.item:not(.hidden)'))
        .find(i => i.querySelector('.label').textContent === '笔袋');
    assert(el, '周六应可见笔袋');
    eq(el.querySelector('.icon').textContent, '✏️', '笔袋图标');
    assert(el.classList.contains('item-important'), '笔袋应有 item-important 类');
    assert(el.getAttribute('aria-checked') === 'false', '新渲染项 aria-checked 应为 false');
});

test('v2.10.0：周六必带数由 3 增至 4，进度分母不变（17 项）', () => {
    window.__setTestToday(6); window.selectDay(6);
    const visible = doc.querySelector('.checklist.visible');
    const imp = visible.querySelectorAll('.item.item-important').length;
    eq(imp, 4, '周六必带应为 4 项（钥匙/手机/耳机/笔袋）');
    const total = visible.querySelectorAll('.item:not(.hidden)').length;
    eq(total, 17, '周六可见项数应仍为 17（加 important 不改分母）');
    assert(/0 \/ 17/.test(doc.getElementById('progressLabel').textContent),
        '进度应显示 0 / 17，实际 ' + doc.getElementById('progressLabel').textContent);
});

test('v2.10.0：死代码 .btn-primary 的样式定义与用法都已删除', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(!/\.btn-primary\s*\{/.test(html), '.btn-primary 的 CSS 定义应已删除');
    // 用法（作为 class 出现）应为零；CHANGELOG / changes 数组里的文字提及不算用法
    const asClass = (html.match(/class="[^"]*\bbtn-primary\b/g) || []).length;
    eq(asClass, 0, 'btn-primary 不应出现在任何 class 属性里');
    // 剥掉 CHANGELOG 与 VERSIONS[0].changes 两处日志文本后再数 JS 字符串字面量用法
    const code = html
        .replace(/var CHANGELOG = \[[\s\S]*?\n        \];/, '')
        .replace(/changes: \[[^\]]*\]/, '');
    eq((code.match(/btn-primary/g) || []).length, 0, '日志文本之外不应再有 btn-primary');
    // 反向确认：日志文本里应留有本次删除的记录（说明确实删过而不是本来就没有）
    assert(html.indexOf('btn-primary') >= 0, '日志文本里应留有本次删除的记录');
});

// ═══ v2.7.2 回归测试（本次修复项）═══

test('v2.7.2 修复：清除数据不再把 v1.0 清单偷换成 v2.0', () => {
    // _initChecklists 必须认当前方案 _curScheme，而不是硬编码 VERSIONS[0]
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const fn = html.match(/function _initChecklists\(idx\)[\s\S]*?\n        }/);
    assert(fn, '应能定位 _initChecklists 函数');
    const body = fn[0];
    assert(!/VERSIONS\[0\]\.lists/.test(body), '_initChecklists 不应硬编码 VERSIONS[0].lists');
    assert(/vi\s*=\s*\(idx === undefined \|\| idx === null\) \? \(_curScheme \|\| 0\) : idx/.test(body)
        || /_curScheme/.test(body), '_initChecklists 应按 idx 或 _curScheme 取方案');

    // 行为级：v1.0 下清数据，home 清单内容不变
    const dom = buildEnv();
    const w = dom.window, doc = w.document;
    w.confirm = () => true;
    w.__setTestToday(2);
    w.switchScheme(1);
    w.selectDay(2);
    const before = [...doc.querySelectorAll('#homeChecklist .item .label')].map(e => e.textContent.trim());
    assert(before.includes('早上跑 5 公里'), `v1.0 周二 home 应含「早上跑 5 公里」，实际=${JSON.stringify(before)}`);
    w.confirm = () => true;
    w.clearAllData();
    const after = [...doc.querySelectorAll('#homeChecklist .item .label')].map(e => e.textContent.trim());
    eq(JSON.stringify(after), JSON.stringify(before), '清除数据后 v1.0 清单内容不应被替换');
    eq(w.localStorage.getItem('oc_scheme_idx'), '1', '清除数据不应改动日程方案');
});

test('v2.7.2 修复：切换日期后 is-not-today / is-tomorrow 不跨容器残留', () => {
    const dom = buildEnv();
    const w = dom.window, doc = w.document;
    w.__setTestToday(2); // 今天=周二
    // 先看一个「非今明」的清单，让它带上 is-not-today
    w.selectDay(1);
    const libBook = doc.getElementById('libBookChecklist');
    assert(libBook.classList.contains('is-not-today'), '选周一(非今明)时 libBook 应有 is-not-today');
    // 切到今天 → 所有容器都不该再有 is-not-today
    w.selectDay(2);
    ['gymChecklist','gymLibChecklist','homeChecklist','gzLibChecklist','libBookChecklist'].forEach(id => {
        const el = doc.getElementById(id);
        assert(!el.classList.contains('is-not-today'), `${id} 不应残留 is-not-today`);
    });
    // 明天应有且仅有 is-tomorrow
    w.selectDay(3);
    const gym = doc.getElementById('gymChecklist');
    assert(gym.classList.contains('is-tomorrow'), '选周三(明天)时 gym 应有 is-tomorrow');
    assert(!gym.classList.contains('is-not-today'), '明天不应同时有 is-not-today');
    // 切回非今明 → 旧容器必须清掉 is-tomorrow
    w.selectDay(1);
    assert(!gym.classList.contains('is-tomorrow'), 'gymChecklist 不应残留 is-tomorrow');
    assert(libBook.classList.contains('is-not-today'), 'libBook 重新成为非今天，应恢复 is-not-today');
});

test('v2.7.2 修复：云端恢复勾选同步 aria-checked', () => {
    // 直接查源码：所有恢复分支都必须经 _setChecked 写 class 与 aria
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const fn = html.match(/function _restoreDayState\(type, day\)[\s\S]*?\n        }/);
    assert(fn, '应能定位 _restoreDayState 函数');
    assert(/function _setChecked\(it,on\)\{[^}]*aria-checked/.test(fn[0]),
        '_restoreDayState 应有 _setChecked 辅助函数同时写 class 与 aria-checked');
    // 不应再有裸的 classList.remove('checked') 恢复分支
    const bare = (fn[0].match(/classList\.remove\('checked'\)/g) || []).length;
    eq(bare, 0, '_restoreDayState 不应再有未同步 aria 的裸 remove(\'checked\')');

    // 行为级：勾选后 aria 与 class 一致
    const dom = buildEnv();
    const w = dom.window, doc = w.document;
    w.__setTestToday(2);
    w.selectDay(2);
    const cl = doc.getElementById('gzLibChecklist');
    const first = cl.querySelector('.item');
    first.click();
    eq(first.getAttribute('aria-checked'), 'true', '点击后 aria-checked 应为 true');
    // 全量扫描：可见清单里不允许出现 class/aria 不一致的项
    ['gymChecklist','gymLibChecklist','homeChecklist','gzLibChecklist','libBookChecklist'].forEach(id => {
        doc.querySelectorAll('#' + id + ' .item').forEach(it => {
            const aria = it.getAttribute('aria-checked');
            if (aria === null) return; // power 开关等无 aria 的跳过
            eq(aria, it.classList.contains('checked') ? 'true' : 'false',
                `${id} 中「${it.querySelector('.label').textContent.trim()}」aria 与 class 不一致`);
        });
    });
});

test('v2.7.2 修复：中间件对目录路径与编码路径也返回 404', () => {
    const mw = fs.readFileSync(path.join(ROOT, 'functions', '_middleware.js'), 'utf8');
    // 应有路径规范化函数
    assert(/function normalize\(pathname\)/.test(mw), '_middleware 应有 normalize() 规范化路径');
    assert(/decodeURIComponent/.test(mw), 'normalize 应解码 %xx 编码');
    // 目录形式（/docs、/tests）也要命中：用 (\/|$) 而不是要求后跟斜杠
    assert(mw.includes('/docs(\\/|$)'), '_middleware 的 docs 规则应匹配目录本身');
    assert(mw.includes('/tests(\\/|$)'), '_middleware 的 tests 规则应匹配目录本身');
    // 原始与规范化两条路径都要判
    assert(/re\.test\(raw\)/.test(mw) && /re\.test\(norm\)/.test(mw),
        '_middleware 应同时对原始路径与规范化路径匹配');
});

test('v2.7.2 修复：冷蓝残留色已清理并统一语义色', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    // v2.6.0 重写令牌时漏改的冷蓝硬编码
    ['rgba(11,15,22', 'rgba(18,23,34', 'rgba(10,13,24'].forEach(c =>
        assert(!html.includes(c), `不应再残留冷蓝硬编码 ${c}`));
    // theme-color 应与 --ink-900 一致
    assert(html.includes('<meta name="theme-color" content="#0a0a0a">'), 'theme-color 应为 #0a0a0a');
    // 冷/雨语义蓝应是真正的蓝，不能与品牌古铜金同色
    const m = html.match(/--blue:\s*(#[0-9a-fA-F]{6})/);
    assert(m, '应有 --blue 令牌');
    assert(m[1].toLowerCase() !== '#b8993e', '--blue 不应等于品牌古铜金 #b8993e（否则冷/雨语义丢失）');
    // --coral / --lib 保持古铜金（品牌色不变）
    assert(/--coral:\s*#b8993e/.test(html), '--coral 应保持古铜金');
});

test('v2.7.2：无障碍补齐（焦点陷阱 / 读屏语义）', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    // 抽屉焦点陷阱与焦点移交
    assert(/function _sheetFocusables\(root\)/.test(html), '应有 _sheetFocusables 辅助函数');
    assert(/_lastFocus = document\.activeElement/.test(html), 'openSheet 应记录打开前的焦点');
    assert(/if \(_lastFocus && document\.body\.contains\(_lastFocus\)\)/.test(html), 'closeSheet 应归还焦点');
    assert(/if \(e\.key === 'Tab' && openSheetEl\)/.test(html), 'keydown 应处理抽屉内 Tab 循环');
    // 读屏语义
    assert(/role="statusbar"|role="progressbar"/.test(html), '进度条应有 progressbar 语义');
    assert(/aria-valuenow/.test(html), '进度条应同步 aria-valuenow');
    assert(/role="status" aria-live="polite"/.test(html), '公告/倒计时应有 live region');
    assert(/role="alert"/.test(html), '天气错误应有 alert 语义');
    // 开关类可交互元素补 role=checkbox
    assert(/class="rain-toggle" role="checkbox"/.test(html), 'rain-toggle 应有 role=checkbox');
    assert(/data-tabletpower-toggle role="checkbox"/.test(html), '平板电量开关应有 role=checkbox');
    // 星期按钮 aria-pressed
    const dayBtns = (html.match(/class="day-btn" data-day="\d"[^>]*aria-pressed="false"/g) || []).length;
    eq(dayBtns, 7, '7 个星期按钮都应有 aria-pressed');
    // section-title::before 不应重复定义
    const beforeDefs = (html.match(/\.section-title::before\s*\{/g) || []).length;
    eq(beforeDefs, 1, '.section-title::before 只应定义一次（避免前者被静默覆盖）');
});

// ═══ v2.8.0 回归测试 ═══
console.log('\n【v2.8.0 · 周三只带运动 + 天气全天详情】');

test('v2.8.0 修复：天气警报改读结构化标记，不再用正则刮渲染后的天气 HTML', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const fn = html.match(/function wxAlert\(\)\{[\s\S]*?\n  \}/);
    assert(fn, '应能定位 wxAlert 函数');
    assert(/dataset\.wxFlags/.test(fn[0]), 'wxAlert 应读 weatherContent.dataset.wxFlags');
    assert(/JSON\.parse\(wc\.dataset\.wxFlags/.test(fn[0]), 'wxAlert 应解析结构化标记');
    // 旧的两个正则判据不应还在
    assert(!/var\s+hiNum/.test(fn[0]), 'wxAlert 不应再从文本刮最高温');
    assert(!/中雨\|大雨\|阵雨/.test(fn[0]), 'wxAlert 不应再用 /中雨|大雨|阵雨/ 扫全文判雨');
    // 写侧：renderWeather 必须把标记写进 dataset
    assert(/content\.dataset\.wxFlags = JSON\.stringify\(content_wxFlags\)/.test(html),
        'renderWeather 应把结构化标记写入 dataset');
    // v2.11.0：暴雨 banner 让位也得读结构化标记，不能再用 textContent 扫「暴雨预警」
    assert(!/wc\.textContent/.test(fn[0]), 'wxAlert 不应再扫渲染文本判断暴雨 banner');
    assert(/content\.dataset\.stormBanner/.test(html), 'renderWeather 应写 stormBanner 标记');
});

test('v2.8.0：wxAlert 行为级 —— 结构化标记驱动警报的显示与切换', () => {
    const dom3 = buildEnv();
    const w = dom3.window, d3 = dom3.window.document;
    // 逐小时全晴（否则逐小时有雨会正确地触发雨警报，测的就不是高温分支了）
    const hourly = buildHours(TY, TM, TD, [
        {h:6, text:'晴', pop:0, temp:25}, {h:7, text:'晴', pop:0, temp:26},
        {h:8, text:'晴', pop:0, temp:27}, {h:9, text:'晴', pop:0, temp:28}
    ]);
    const cache = {
        daily: [{ tempMax:'38', tempMin:'24', textDay:'晴', textNight:'晴', iconDay:'100', humidity:'50', windDirDay:'东', windScaleDay:'2' }],
        hourly168: hourly, fromCache: false, t: Date.now()
    };
    w.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
    const al = d3.getElementById('weatherAlert');
    assert(al.className.indexOf('wx-alert--hot') >= 0, '38°C 应显示高温警报，got ' + al.className);
    cache.daily[0].textDay = '暴雨';
    w.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
    assert(al.className.indexOf('wx-alert--typhoon') >= 0, '暴雨应切到红橙警示类，got ' + al.className);
    cache.daily[0].textDay = '晴';
    cache.daily[0].tempMax = '30';
    w.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
    assert(al.style.display === 'none', '晴天 30°C 应隐藏警报，got ' + al.className + ' / ' + al.style.display);
});

test('v2.8.0：天气卡有「全天详情」按钮，点击打开抽屉并渲染 24 小时表格', () => {
    const dom4 = buildEnv();
    const w = dom4.window, d4 = dom4.window.document;
    const list = [];
    for (let h = 0; h < 24; h++) list.push({ h: h, text: h % 4 === 0 ? '阵雨' : '多云', pop: h % 4 === 0 ? 70 : 0, temp: 24 + (h % 6) });
    const hours = buildHours(TY, TM, TD, list);
    const cache = {
        daily: [
            { tempMax:'31', tempMin:'23', textDay:'多云', textNight:'晴', iconDay:'101', humidity:'70', windDirDay:'南', windScaleDay:'2' },
            { tempMax:'30', tempMin:'23', textDay:'晴', textNight:'晴', iconDay:'100', humidity:'60', windDirDay:'南', windScaleDay:'2' }
        ],
        hourly168: hours, fromCache: false, t: Date.now()
    };
    w.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
    const btn = d4.querySelector('.wx-detail-btn');
    assert(btn, '天气卡应有「全天详情」按钮');
    assert(btn.getAttribute('onclick').indexOf("openSheet('weatherDetail')") >= 0, '按钮应调用 openSheet weatherDetail');
    btn.click();
    assert(d4.getElementById('weatherDetailSheet').classList.contains('open'), '抽屉应打开');
    assert(d4.querySelector('#wxDetailBody .wx-dtable'), '详情应渲染 wx-dtable 表格');
    const rows = d4.querySelectorAll('#wxDetailBody .wx-dtable tbody tr');
    eq(rows.length, 24, '详情应渲染当天 24 个小时行，got ' + rows.length);
    const ths = Array.from(d4.querySelectorAll('#wxDetailBody .wx-dtable th')).map(t => t.textContent);
    eq(ths.join(','), '时,天气,温度,降水概率,风,湿度', '表头应为 时/天气/温度/降水概率/风/湿度');
    const firstRow = rows[0].textContent;
    assert(firstRow.indexOf('00:00') >= 0, '第一行应为 00:00，got ' + firstRow);
    assert(firstRow.indexOf('阵雨') >= 0, '00:00 阵雨应显示在表格里');
    assert(firstRow.indexOf('70%') >= 0, '降水概率 70% 应显示');
    assert(rows[0].classList.contains('rain-row'), '有雨的时段行应有 rain-row 类');
    assert(!rows[1].classList.contains('rain-row'), '无雨的时段行不应有 rain-row 类');
    w.closeSheet();
    assert(!d4.getElementById('weatherDetailSheet').classList.contains('open'), 'closeSheet 应能关闭详情抽屉');
});

test('v2.8.0：详情抽屉跟随切换日期，数据随选中日切换', () => {
    const dom5 = buildEnv();
    const w = dom5.window, d5 = dom5.window.document;
    const t = new Date(); t.setDate(t.getDate() + 1);
    const MY = t.getFullYear(), MM = t.getMonth(), MD = t.getDate();
    const todayH = buildHours(TY, TM, TD, [{h:8, text:'晴', pop:0, temp:26}]);
    const tmrH = buildHours(MY, MM, MD, [{h:9, text:'雷阵雨', pop:88, temp:27}]);
    const cache = {
        daily: [
            { tempMax:'31', tempMin:'23', textDay:'晴', textNight:'晴', iconDay:'100', humidity:'60', windDirDay:'东', windScaleDay:'2' },
            { tempMax:'29', tempMin:'22', textDay:'雷阵雨', textNight:'晴', iconDay:'302', humidity:'75', windDirDay:'北', windScaleDay:'3' }
        ],
        hourly168: todayH.concat(tmrH), fromCache: false, t: Date.now()
    };
    w.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
    w.openSheet('weatherDetail');
    let body = d5.getElementById('wxDetailBody').textContent;
    assert(body.indexOf('雷阵雨') < 0, '今天详情不应出现明天的天气');
    const tomorrowDow = new Date(MY, MM, MD).getDay();
    w.__wxSetForTest({ idx: 1, cache: cache, currentDay: tomorrowDow });
    w.openSheet('weatherDetail');
    body = d5.getElementById('wxDetailBody').textContent;
    assert(body.indexOf('雷阵雨') >= 0, '明天详情应出现雷阵雨');
    assert(d5.getElementById('wxDetailTitle').textContent.indexOf('全天逐小时') >= 0, '标题应含「全天逐小时」');
});

test('v2.8.0 修复：清除全部数据后重新勾满会重新计入完成次数', () => {
    const dom6 = buildEnv();
    const w = dom6.window, d6 = dom6.window.document;
    w.__setTestToday(1); w.selectDay(1);
    const checkAll = () => d6.querySelectorAll('.checklist.visible .item:not(.hidden)').forEach(it => {
        if (!it.classList.contains('checked')) w.toggle(it);
    });
    checkAll();
    assert(w.__getAppState().history.length >= 1, '全勾后应记录完成次数');
    w.confirm = () => true;
    w.clearAllData();
    // clearAllData 会 selectDay 重选今天，清完再勾一遍
    checkAll();
    assert(w.__getAppState().history.length >= 1,
        '清数据后重新勾满应再次计入完成次数（was-complete 未清会导致永远不再计入）');
});

test('v2.8.0 修复：导入 JSON 会清洗 dayStates 的非法键', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(/function _cleanDayStates\(o\)/.test(html), '应有 _cleanDayStates 清洗函数');
    assert(/dayStates: _cleanDayStates\(d\.dayStates\)/.test(html),
        'importData 应用 _cleanDayStates 清洗 dayStates');
    assert(/\^\[0-6\]\$/.test(html), '_cleanDayStates 应只接受 0-6 键');
});

test('v2.8.0：死代码已清理（三时段 CSS / 弹窗 CSS / 未用令牌 / 死 DOM 引用 / 无调用函数）', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    ['.wx-periods {', '.wx-period {', '.wx-period-label', '.modal-input {', '.time-preset {',
     '--indigo:', 'clearDataBtn:', 'rainToggle: document.getElementById',
     'function _isToday(', 'function _summarizePeriod('].forEach(dead =>
        assert(!html.includes(dead), '死代码应已删除：' + dead));
    assert(!/rgba\(91,127,212/.test(html), '图书馆卡片不应残留冷蓝边框');
    ['.wx-period-group {', '.wx-detail-btn {', 'function _renderWxDetail()', 'id="weatherDetailSheet"']
        .forEach(live => assert(html.includes(live), '活代码不应被误删：' + live));
});

// ═══ v2.8.1 回归测试 ═══
console.log('\n【v2.8.1 · 天气警报口径 + 键盘可访问性】');

test('v2.8.1 修复：天气警报跟着选中日期走，无该日期数据时静默不弹', () => {
    const dom7 = buildEnv();
    const w = dom7.window, d7 = dom7.window.document;
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const t2 = new Date(t); t2.setDate(t2.getDate() + 1);
    const hoursOf = (dd, txt) => {
        const o = [];
        for (let h = 0; h < 24; h++) {
            o.push({
                fxTime: dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0') + '-' +
                       String(dd.getDate()).padStart(2, '0') + 'T' + String(h).padStart(2, '0') + ':00:00+08:00',
                text: (txt && txt[h]) || '晴', pop: 0, temp: 25, icon: '100'
            });
        }
        return o;
    };
    const cache = {
        daily: [
            { tempMax:'31', tempMin:'23', textDay:'暴雨', textNight:'晴', iconDay:'301', humidity:'70', windDirDay:'南', windScaleDay:'2' },
            { tempMax:'29', tempMin:'22', textDay:'晴', textNight:'晴', iconDay:'100', humidity:'60', windDirDay:'北', windScaleDay:'3' }
        ],
        hourly168: hoursOf(t, { 6: '暴雨' }).concat(hoursOf(t2)),
        fromCache: false, t: Date.now()
    };
    const al = d7.getElementById('weatherAlert');
    // 今天暴雨 → 警报应显示
    w.__wxSetForTest({ idx: 0, cache: cache, currentDay: t.getDay() });
    eq(al.style.display, 'block', '今天有暴雨时应显示警报，got ' + al.style.display);
    assert(al.textContent.indexOf('暴雨') >= 0, '警报文案应提到暴雨，got ' + al.textContent);
    // 切到明天（晴天）→ 警报必须跟着切，不能留着今天的暴雨
    w.__wxSetForTest({ idx: 1, cache: cache, currentDay: t2.getDay() });
    eq(al.style.display, 'none',
        '切到无降水的选中日期后不应继续显示上一个日期的警报（旧实现会残留「暴雨来袭」）');
    // 切到预报没覆盖的日期 → 静默不弹，且不冒用别的日期的数据
    w.__wxSetForTest({ idx: 8, cache: cache, currentDay: t.getDay() });
    eq(al.style.display, 'none', '选中日期无天气数据时应静默不弹警报，绝不用别的日期冒充');
    // renderWeather 早退时必须撤掉陈旧标记，否则 15 秒一次的 tick 会把旧警报重新点亮
    assert(!d7.getElementById('weatherContent').dataset.wxFlags,
        '该日期无数据时 weatherContent 上的 wxFlags 应被撤掉，而不是留着上一个日期的');
    w.__countdownTick();
    eq(al.style.display, 'none', '无数据时再跑一次 tick（15 秒定时器）警报也不应复活');
});

test('v2.8.1 修复：属于别的日期的天气标记会被丢弃（跨午夜/手改DOM 都不会冒名顶替）', () => {
    // 这条覆盖 wxAlert 的日期戳校验分支：标记在，但戳对不上当前选中日 ⇒ 必须静默。
    // 少了它，「拿今天的警报冒充别的日期」这个 P0 症状就没人守着了。
    const domStale = buildEnv();
    const wS = domStale.window, dS = domStale.window.document;
    const WC = dS.getElementById('weatherContent');
    const al = dS.getElementById('weatherAlert');
    // 造一份「有暴雨」的标记，但日期戳写成别的日期
    WC.dataset.wxFlags = JSON.stringify({
        storm: true, typhoon: false, thunder: false, wind: false, rain: true, hourRain: true, hourThunder: false, hi: 31
    });
    WC.dataset.wxFlagsKey = '1999-1-1#0';
    wS.__wxAlert();
    eq(al.style.display, 'none', '日期戳对不上时不应显示警报（否则就是拿别的日期的天气冒充）');
    // 戳对了就必须显示 —— 证明上面不是「一律静默」
    WC.dataset.wxFlagsKey = wS.__wxFlagsKey();
    wS.__wxAlert();
    eq(al.style.display, 'block', '日期戳对得上时应正常显示警报');
    assert(al.textContent.indexOf('暴雨') >= 0, '应显示暴雨警报，got ' + al.textContent);
});

test('v2.8.1 修复：平板电量开关用键盘触发时，副作用跟着执行（不只翻 checked）', () => {
    const dom8 = buildEnv();
    const w = dom8.window, d8 = dom8.window.document;
    w.confirm = () => true;
    w.restoreVersion(1);              // 平板电量开关在 v1.0 方案里
    w.__setTestToday(6); w.selectDay(6);
    const list = d8.querySelector('.checklist.visible');
    const pw = list.querySelector('[data-tabletpower-toggle]');
    assert(pw, 'v1.0 周六清单应含平板电量开关');
    const state = () => {
        const warn = list.querySelector('[data-tabletpower-warn]');
        const tablet = list.querySelector('[data-dev="tablet"]');
        const charger = list.querySelector('[data-dev="tablet-charger"]');
        return {
            checked: pw.classList.contains('checked'),
            aria: pw.getAttribute('aria-checked'),
            warnShown: !!warn && (warn.style.display === '' || warn.style.display === 'block'),
            warnText: warn ? warn.textContent : '',
            tabletHidden: tablet ? tablet.style.display === 'none' : false,
            chargerHidden: charger ? charger.style.display === 'none' : false
        };
    };
    const before = state();
    pw.dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    const on = state();
    assert(!before.checked && on.checked, '空格应切换 checked');
    eq(on.aria, 'true', 'aria-checked 应同步为 true');
    assert(!on.warnShown, '标记「已充满」时警告条应隐藏，旧实现只翻 checked 不执行副作用');
    // 再按一次空格 = 没电，警告条与平板显隐都要变
    pw.dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    const off = state();
    assert(!off.checked, '再按一次空格应回到未充满');
    assert(off.warnShown, '标记「没电」时警告条应显示');
    assert(off.warnText.length > 0, '警告条应有文案');
    assert(off.tabletHidden && off.chargerHidden,
        '没电时平板与平板充电器都应隐藏 —— 这是旧实现漏掉的副作用');
});

test('v2.8.1 修复：下雨开关可以用空格 / 回车操作', () => {
    const dom9 = buildEnv();
    const w = dom9.window, d9 = dom9.window.document;
    w.__setTestToday(2); w.selectDay(2);
    const list = d9.querySelector('.checklist.visible');
    const rt = list.querySelector('.rain-toggle');
    const ri = list.querySelector('.rain-item');
    assert(rt, '周二图书馆清单应含下雨开关');
    assert(rt.hasAttribute('data-rain-toggle'), '下雨开关应有 data-rain-toggle 标记供键盘分派');
    eq(rt.tabIndex, 0, '下雨开关应在 Tab 序里');
    const before = { active: rt.classList.contains('active'), hidden: ri.classList.contains('hidden') };
    rt.dispatchEvent(new w.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    const on = { active: rt.classList.contains('active'), aria: rt.getAttribute('aria-checked'), hidden: ri.classList.contains('hidden') };
    assert(!before.active && on.active, '空格应能打开下雨开关（旧实现完全无反应）');
    eq(on.aria, 'true', 'aria-checked 应同步为 true');
    assert(!on.hidden, '下雨时「洞洞鞋」条件项应显示');
    rt.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    const off = { active: rt.classList.contains('active'), hidden: ri.classList.contains('hidden') };
    assert(on.active && !off.active, '回车应能关闭下雨开关');
    assert(off.hidden, '关掉后洞洞鞋条件项应重新隐藏');
});

test('v2.8.1 修复：关闭态抽屉内的控件离开 Tab 序', () => {
    const dom10 = buildEnv();
    const w = dom10.window, d10 = dom10.window.document;
    const SHEETS = ['settingsSheet', 'changelogSheet', 'historySheet', 'weatherDetailSheet'];
    SHEETS.forEach(id => {
        const el = d10.getElementById(id);
        assert(el, 'missing sheet: ' + id);
        eq(el.getAttribute('aria-hidden'), 'true', id + ' 关闭时应有 aria-hidden=true');
        eq(w.getComputedStyle(el).visibility, 'hidden',
            id + ' 关闭时应有 visibility:hidden，否则里面的按钮仍在 Tab 序里（含「清除全部数据」）');
        // 逐个按钮看计算样式：visibility 会继承，浏览器据此判定不可聚焦
        const btns = el.querySelectorAll('button, a[href], input, select, textarea, [tabindex]');
        btns.forEach(b => {
            eq(w.getComputedStyle(b).visibility, 'hidden',
                id + ' 内的控件在关闭态应继承 visibility:hidden');
        });
    });
    // 打开后必须恢复可见，且焦点仍要移交进去（v2.7.2 的行为不能被破坏）
    w.openSheet('settings');
    const st = d10.getElementById('settingsSheet');
    eq(w.getComputedStyle(st).visibility, 'visible', '打开后抽屉应可见');
    eq(d10.activeElement.tagName, 'BUTTON', '打开后焦点应移入抽屉');
    w.closeSheet();
    eq(w.getComputedStyle(st).visibility, 'hidden', '关闭后应重新隐藏');
});

test('v2.8.1：sw.js 预缓存清单里的文件都真实存在，且安装失败会报出来', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    // 关键：断言「ASSETS 列出的文件都存在」，而不是断言某个文件不存在。
    // addAll 是原子的 —— 任一 URL 取不到就整体 reject ⇒ SW 装不上、离线缓存永不建立。
    // 以前这里写的是 assert(!existsSync('favicon.png'))，那是把「本地按需拉的副本里没有」
    // 误当成「仓库里没有」，本地给假绿灯、CI 上必然红。已改成自洽的正向断言。
    const m = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
    assert(m, '应能解析出 sw.js 的 ASSETS 数组');
    const assets = (m[1].match(/'([^']+)'/g) || []).map(s => s.replace(/'/g, ''));
    assert(assets.length > 0, 'ASSETS 不应为空');
    assets.forEach(function (a) {
        const rel = a === '/' ? 'index.html' : a.replace(/^\//, '');
        assert(fs.existsSync(path.join(ROOT, rel)),
            `ASSETS 列了 /${rel}，但仓库里没有这个文件 —— addAll 会整体 reject 导致 SW 安装失败`);
    });
    assert(/precache failed/.test(sw),
        'install 应捕获 addAll 的失败并打日志，否则异常被 register().catch(function(){}) 静默吞掉');
    assert((sw.match(/if \(r\.ok\)/g) || []).length >= 2, '网络请求失败/非 2xx 时不应写入缓存');
    // CACHE_NAME 必须随版本升级：改了等于全量重缓存，不改则用户一直拿旧版本
    assert(/CACHE_NAME\s*=\s*'checklist-v2\.11\.1'/.test(sw), 'CACHE_NAME 应随版本升级到 v2.11.1');
});

test('v2.8.1 修复：--lib 不再与 --coral 同值，图书馆卡片边框改用令牌', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    const lib = (html.match(/--lib:\s*(#[0-9a-fA-F]{6})/) || [])[1];
    const coral = (html.match(/--coral:\s*(#[0-9a-fA-F]{6})/) || [])[1];
    assert(lib, '应有 --lib 令牌');
    assert(coral, '应有 --coral 令牌');
    assert(lib.toLowerCase() !== coral.toLowerCase(),
        `--lib(${lib}) 不应等于 --coral(${coral})，同色令牌会让语义丢失（CLAUDE.md 陷阱第 10 条）`);
    // 图书馆卡片不该再有硬编码边框色
    const rule = (html.match(/\.dest-card\.library \{[^}]*\}/) || [])[0];
    assert(rule, '应有 .dest-card.library 规则');
    assert(/border-color:\s*var\(--lib-border\)/.test(rule), '图书馆卡片边框应改用 --lib-border 令牌');
    assert(!/rgba\(184,153,62,0\.34\)/.test(rule), '图书馆卡片不应残留硬编码边框色');
    // --border 被引用二十多处，本轮不许动
    assert(/--border:\s*rgba\(184,153,62,0\.14\)/.test(html), '--border 本轮不许改');
    // --lib-glow 换成同色系，图书馆卡片与健身房卡片才拉得开
    assert(/--lib-glow:\s*rgba\(143,168,154,0\.14\)/.test(html), '--lib-glow 应与 --lib 同色系');
});

test('v2.8.1：__wxFlagsKey 必须挂在 localhost 测试钩子守卫之外', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    // 挂进守卫里会在线上拿到 undefined，wxAlert 恒判为陈旧 ⇒ 所有天气警报被静默（功能倒退）
    const guardIdx = html.indexOf("location.hostname === 'localhost'");
    assert(guardIdx > 0, '应能找到 localhost 测试钩子守卫');
    const hookIdx = html.indexOf('window.__wxFlagsKey = function');
    assert(hookIdx > 0, '应能找到 __wxFlagsKey 定义');
    const guardEnd = html.indexOf('\n        }\n', guardIdx);
    assert(guardEnd > 0, '应能找到守卫的闭合');
    assert(hookIdx > guardEnd,
        '__wxFlagsKey 必须在守卫之外，否则线上 wxAlert 拿不到它会把所有警报静默掉');
    // 线上（非 localhost）也要能拿到非空 key
    const dom11 = new (require('jsdom').JSDOM)(html, {
        runScripts: 'dangerously', url: 'https://outdoor-checklist.pages.dev/', pretendToBeVisual: true,
        beforeParse(win) { win.fetch = function() { return Promise.reject(new Error('x')); }; }
    });
    const w11 = dom11.window;
    assert(typeof w11.__wxFlagsKey === 'function', '线上环境也必须能拿到 __wxFlagsKey');
    assert(String(w11.__wxFlagsKey()).length > 0, '__wxFlagsKey 必须返回非空值');
    assert(typeof w11.__wxSetForTest === 'undefined', '测试钩子仍应只在 localhost 暴露');
    assert(typeof w11.__setTestCountdownBar === 'undefined', '倒计时测试钩子也只在 localhost 暴露');
    assert(typeof w11.__countdownTick === 'undefined', '倒计时 tick 钩子也只在 localhost 暴露');
});

// ═══ v2.11.0 回归测试（平板充电器必带 + 扫描修复）═══
console.log('\n【v2.11.0 · 周二/周五平板充电器必带】');

test('v2.11.0：周二/周五平板充电器标记为必带，周六同款保持普通项', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    eq((html.match(/'dev:tablet-charger important'/g) || []).length, 1,
        'important 只应加在 v2.0 lib（周二/五）那一处');
    const impOf = (day) => {
        window.restoreVersion(0);
        window.__setTestToday(day); window.selectDay(day);
        const visible = doc.querySelector('.checklist.visible');
        return Array.from(visible.querySelectorAll('.item.item-important .label')).map(l => l.textContent.trim());
    };
    [2, 5].forEach(d => {
        const imp = impOf(d);
        assert(imp.includes('平板充电器'), `day ${d} 平板充电器应为必带，got ${JSON.stringify(imp)}`);
    });
    [1, 3, 4, 6, 0].forEach(d => {
        const imp = impOf(d);
        assert(!imp.includes('平板充电器'), `day ${d} 平板充电器不应为必带，got ${JSON.stringify(imp)}`);
    });
    window.restoreVersion(0);
});

test('v2.11.0 修复：v1.0 平板电量开关「没电」后，进度分母不含隐藏的平板/充电器', () => {
    window.restoreVersion(1);
    window.__setTestToday(6); window.selectDay(6);
    const visible = doc.querySelector('.checklist.visible');
    const pw = visible.querySelector('[data-tabletpower-toggle]');
    const tablet = visible.querySelector('[data-dev="tablet"]');
    const charger = visible.querySelector('[data-dev="tablet-charger"]');
    assert(pw && tablet && charger, 'v1.0 周六应含电量开关/平板/充电器');
    const totalBefore = visible.querySelectorAll('.item:not(.hidden)').length;
    window.toggleTablePower(pw); // 「已充满」= 显示平板
    window.toggleTablePower(pw); // 「没电」= 隐藏平板与充电器
    const total = parseInt(doc.getElementById('progressLabel').textContent.split('/')[1].trim(), 10);
    eq(total, totalBefore - 2, '没电时平板/充电器不应计入进度分母');
    assert(tablet.style.display === 'none' && charger.style.display === 'none', '没电时平板/充电器应隐藏');
    eq(tablet.getAttribute('aria-checked'), 'false', '隐藏的平板 aria-checked 应为 false');
    eq(charger.getAttribute('aria-checked'), 'false', '隐藏的充电器 aria-checked 应为 false');
    window.restoreVersion(0);
    doc.querySelectorAll('.item.checked').forEach(it => {
        it.classList.remove('checked'); it.setAttribute('aria-checked', 'false');
    });
});

test('v2.11.0 修复：按天隐藏的手机/平板/专属项同步 aria-checked=false', () => {
    window.restoreVersion(0);
    window.__setTestToday(2); window.selectDay(2);
    const visible = doc.querySelector('.checklist.visible');
    const tablet = visible.querySelector('[data-dev="tablet"]');
    const phone = visible.querySelector('[data-phone="library"]');
    window.toggle(tablet); window.toggle(phone);
    eq(tablet.getAttribute('aria-checked'), 'true', '勾选后 aria 应为 true');
    window.__setTestToday(3); window.selectDay(3);
    [tablet, phone].forEach(it => {
        assert(it.classList.contains('hidden'), '隐藏项应带 .hidden');
        assert(!it.classList.contains('checked'), '隐藏项不应保留 checked');
        eq(it.getAttribute('aria-checked'), 'false', '隐藏项 aria-checked 应为 false');
    });
    // data-day-only：周一勾选的牙刷牙杯在周二隐藏时也要同步 aria
    window.__setTestToday(1); window.selectDay(1);
    const mondayList = doc.querySelector('.checklist.visible');
    const tooth = Array.from(mondayList.querySelectorAll('.item')).find(it => {
        const l = it.querySelector('.label');
        return l && l.textContent.trim() === '牙刷牙杯';
    });
    assert(tooth, '周一清单应有牙刷牙杯');
    window.toggle(tooth);
    eq(tooth.getAttribute('aria-checked'), 'true', '勾选牙刷牙杯后 aria 应为 true');
    window.__setTestToday(2); window.selectDay(2);
    eq(tooth.getAttribute('aria-checked'), 'false', '周二隐藏牙刷牙杯时 aria 应为 false');
    window.restoreVersion(0);
});

test('v2.11.0 修复：云端加载完成后恢复当前选中日（不是启动日）', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes('_restoreDayState(_t, _currentDay)'), '加载完成应恢复 _currentDay');
    assert(!html.includes('_restoreDayState(_t, _initDay)'), '不应再恢复 _initDay');
});

test('v2.11.0：窄屏标题/版本徽章不挤压，天气刷新可键盘操作', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes('<meta name="mobile-web-app-capable" content="yes">'), '应补 mobile-web-app-capable');
    assert(html.includes('.header .version-badge .badge-note { display: none; }'), '窄屏应隐藏版本徽章长注释');
    assert(html.includes('.header .brand { font-size: 0.92rem; letter-spacing: 3px; white-space: nowrap; }'), '窄屏品牌应单行显示');
    const btn = doc.getElementById('wxRefresh');
    eq(btn.tagName, 'BUTTON', '天气刷新应为 button');
    eq(btn.getAttribute('aria-label'), '刷新天气', '天气刷新应有 aria-label');
});

test('v2.11.0：天气警报/完成提示为 live region，装饰元素对读屏隐藏', () => {
    eq(doc.getElementById('weatherAlert').getAttribute('role'), 'status', 'weatherAlert 应有 role=status');
    eq(doc.getElementById('weatherAlert').getAttribute('aria-live'), 'polite', 'weatherAlert 应有 aria-live');
    eq(doc.getElementById('completeMsg').getAttribute('role'), 'status', 'completeMsg 应有 role=status');
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(html.includes('<div class="check" aria-hidden="true">✓</div>'), '勾选圈应对读屏隐藏');
    assert(html.includes('<span class="icon" aria-hidden="true">'), '物品图标应对读屏隐藏');
});

test('v2.11.0：中间件多重解码/点段折叠，数据 API 禁止缓存', () => {
    const mw = fs.readFileSync(path.join(ROOT, 'functions', '_middleware.js'), 'utf8');
    assert(/for \(let i = 0; i < 3/.test(mw), '应循环解码到稳定');
    assert(/seg === '\.\.'/.test(mw), '应折叠 .. 段');
    const api = fs.readFileSync(path.join(ROOT, 'functions', 'api', 'data.js'), 'utf8');
    assert(/'Cache-Control': 'no-store'/.test(api), 'data API 应带 no-store');
});

test('v2.11.0：切换日程方案前有确认，避免误清空勾选', () => {
    const html = fs.readFileSync(HTML_PATH, 'utf8');
    assert(/function switchScheme\(idx\) \{[\s\S]*?confirm\(/.test(html), 'switchScheme 应先确认');
});


// ═══ v2.11.1 回归测试（天气温度口径统一 + 跨日分组）═══
console.log('\n【v2.11.1 · 天气温度口径统一 + 跨日分组】');

function _ymd(d) {
    return d.getFullYear() + '-' + (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1)
         + '-' + (d.getDate() < 10 ? '0' : '') + d.getDate();
}
function _fullDayHours(y, m, d, tempFn) {
    var list = [];
    for (var h = 0; h < 24; h++) list.push({ h: h, text: '晴', pop: 0, temp: tempFn(h) });
    return buildHours(y, m, d, list);
}

test('v2.11.1：整日 24 条齐全时，卡片区间改用逐小时实算（与详情表格同源）', () => {
    withFixedHour(8, function () {
        // 逐小时实算 20~33；日预报故意写成 24~30 —— 必须采信逐小时
        var hs = _fullDayHours(TY, TM, TD, function (h) { return h < 12 ? 20 : 33; });
        var cache = {
            daily: [{ fxDate: _ymd(todayReal), tempMax: '30', tempMin: '24', textDay: '晴', textNight: '晴',
                      iconDay: '100', humidity: '60', windDirDay: '东', windScaleDay: '2' }],
            hourly168: hs, fromCache: false, t: Date.now()
        };
        window.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
        var range = doc.querySelector('.wx-temp-range');
        assert(range, '天气卡应有温度区间');
        assert(range.textContent.indexOf('20° ~ 33°C') >= 0,
            '整日应取逐小时实算 20~33，实际: ' + range.textContent);
        assert(!doc.querySelector('.wx-range-all'), '整日不应出现「全天」标签');

        window.openSheet('weatherDetail');
        var temps = [];
        doc.querySelectorAll('#weatherDetailSheet .wx-dtable tbody tr').forEach(function (tr) {
            var tds = tr.querySelectorAll('td');
            if (tds.length >= 4) temps.push(parseInt(tds[3].textContent));
        });
        eq(Math.min.apply(null, temps), 20, '表格最低温应为 20');
        eq(Math.max.apply(null, temps), 33, '表格最高温应为 33');
        var note = doc.querySelector('#weatherDetailSheet .wx-detail-note');
        assert(note && note.textContent.indexOf('本表区间 20°~33°') >= 0,
            '汇总行应与表格同口径，实际: ' + (note ? note.textContent : '(无)'));
        assert(note.textContent.indexOf('非整日') < 0, '整日不应标「非整日」');
        window.closeSheet();
    });
});

test('v2.11.1：不完整日卡片保留日预报区间并标「全天」，汇总行只描述表格自身', () => {
    withFixedHour(18, function () {
        var hs = buildHours(TY, TM, TD, [
            { h: 18, text: '晴', pop: 0, temp: 25 }, { h: 19, text: '晴', pop: 0, temp: 24 },
            { h: 20, text: '晴', pop: 0, temp: 24 }, { h: 21, text: '晴', pop: 0, temp: 24 }
        ]);
        var cache = {
            daily: [{ fxDate: _ymd(todayReal), tempMax: '29', tempMin: '22', textDay: '晴', textNight: '晴',
                      iconDay: '100', humidity: '60', windDirDay: '东', windScaleDay: '2' }],
            hourly168: hs, fromCache: false, t: Date.now()
        };
        window.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
        var range = doc.querySelector('.wx-temp-range');
        assert(range.textContent.indexOf('22° ~ 29°C') >= 0,
            '不完整日卡片应取日预报 22~29，实际: ' + range.textContent);
        assert(doc.querySelector('.wx-range-all'), '不完整日应出现「全天」标签');

        window.openSheet('weatherDetail');
        var note = doc.querySelector('#weatherDetailSheet .wx-detail-note');
        assert(note, '详情应有汇总行');
        assert(note.textContent.indexOf('本表区间 24°~25°') >= 0,
            '汇总行应写表格自身实算区间，实际: ' + note.textContent);
        assert(note.textContent.indexOf('最高') < 0 && note.textContent.indexOf('最低') < 0,
            '汇总行不得再用「最高/最低」冒充全天极值（v2.11.1 前此处与表格打架）');
        assert(note.textContent.indexOf('非整日') >= 0, '应显式标注非整日');
        window.closeSheet();
    });
});

test('v2.11.1：23:00 后 168h 从次日开始，今天不得显示明天的逐小时', () => {
    withFixedHour(23, function () {
        var tmr = new Date(TY, TM, TD + 1);
        // 168h 窗口已从明天 00:00 开始，今天一条都没有
        var hs = _fullDayHours(tmr.getFullYear(), tmr.getMonth(), tmr.getDate(), function () { return 26; });
        var cache = {
            daily: [
                { fxDate: _ymd(todayReal), tempMax: '29', tempMin: '22', textDay: '晴', textNight: '晴',
                  iconDay: '100', humidity: '60', windDirDay: '东', windScaleDay: '2' },
                { fxDate: _ymd(tmr), tempMax: '28', tempMin: '21', textDay: '晴', textNight: '晴',
                  iconDay: '100', humidity: '60', windDirDay: '东', windScaleDay: '2' }
            ],
            hourly168: hs, fromCache: false, t: Date.now()
        };
        window.__wxSetForTest({ idx: 0, cache: cache, currentDay: todayDayOfWeek });
        var range = doc.querySelector('.wx-temp-range');
        assert(range.textContent.indexOf('22° ~ 29°C') >= 0,
            '今天必须显示今天的日预报，实际: ' + range.textContent);

        window.openSheet('weatherDetail');
        var rows = doc.querySelectorAll('#weatherDetailSheet .wx-dtable tbody tr');
        eq(rows.length, 0, '今天已无逐小时，详情不应列出明天的 24 行（v2.11.1 前会错列）');
        var hint = doc.querySelector('#weatherDetailSheet .empty-hint');
        assert(hint && hint.textContent.indexOf('今天的时段已过') >= 0,
            '空态应如实说明而非「请重试」，实际: ' + (hint ? hint.textContent : '(无)'));
        window.closeSheet();
    });
});

test('v2.11.1：天气代理不得再硬编码凭据，且缺环境变量时明确报错', () => {
    const wj = fs.readFileSync(path.join(ROOT, 'functions', 'api', 'weather.js'), 'utf8');
    assert(!/2a7e3fb132e443ac965e50b001317f5f/.test(wj), '源码里不得再出现写死的 WEATHER_KEY');
    assert(!/TJGUJ7PC7W/.test(wj), '源码里不得再出现写死的 WEATHER_ID');
    assert(!/context\.env\.WEATHER_KEY\s*\|\|/.test(wj), '不得保留 || 写死兜底');
    assert(/context\.env\.WEATHER_KEY/.test(wj) && /context\.env\.WEATHER_ID/.test(wj), '应从环境变量读取凭据');
    assert(/Weather credentials not configured/.test(wj), '缺凭据时应返回明确错误而非静默降级');

    const wf = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'deploy.yml'), 'utf8');
    assert(/pages secret bulk/.test(wf), '部署流水线应把凭据同步到 Pages');
    assert(/缺少 GitHub Secrets/.test(wf), '缺 secret 时应拒绝部署，而不是发出天气全挂的版本');
    const syncIdx = wf.indexOf('Sync weather secrets');
    const deployIdx = wf.indexOf('Deploy to Cloudflare Pages');
    assert(syncIdx > 0 && deployIdx > syncIdx, '同步 secret 必须排在 deploy 之前');
});

// ═══ 总结 ═══
console.log(`\n${'='.repeat(40)}`);
console.log(`测试完成：通过 ${passed} / 失败 ${failed}`);
console.log('='.repeat(40) + '\n');

// 清理定时器，让进程正常退出
if (window._wxTimer) window.clearTimeout(window._wxTimer);

if (failed > 0) process.exit(1);
process.exit(0);
