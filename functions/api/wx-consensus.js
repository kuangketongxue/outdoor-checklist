// Cloudflare Pages Function — 多源天气互证（/api/wx-consensus）
//
// 为什么加这个：2026-11-19 用户报「今天明明珠江新城出太阳、多云，根本没有下雨」。
// 现场取证：和风 3d 那天写 `textDay=小雨 / precip=1.0`，而 Open-Meteo 的四个数值模式
// （中国气象局 GRAPES / ECMWF / 德国 ICON / 美国 GFS）当日累计降水全是 **0.00mm**，
// met.no 只有 0.5mm。⇒ 不是接口坏了，是**单一源把「模式里某小时的零星降水」
// 写成了全天 `小雨`**，页面又直接拿日文案当天的天气。
//
// 2026-11-21 用户再提：「为什么多源核验只看而不是全部天气情况呢？」
//   ⇒ 原来只比「日累计降水」，现在**每家源都给：降水量 + 最高温 / 最低温 + 天气现象**。
// 2026-11-21 深夜用户发来逐小时条截图：「这个也要多源核验哦」
//   ⇒ 逐小时条原来只读和风 168h 一家（24 小时全是 14°）。现在**逐小时也 6 源互证**：
//     每家源按北京时间整点归桶，温度取中位、降水取中位并数「几家报雨」，
//     同时把每小时的各家原值一并吐出，页面可展开看明细。
//
// 选源原则（都是零 key、可在 Worker 内直连；和风用 Pages 环境变量里的 key）：
//   · Open-Meteo 多模式：一次请求拿 4 家官方数值模式的逐日 + 逐小时数据，含中国气象局 GRAPES
//   · met.no（挪威气象局）：独立业务预报，逐小时序列自己归桶
//   · 和风天气：站点主源（168h 有 temp / precip / pop），对齐「页面正在显示的结论」与其他源
//
// 缓存：10 分钟。同一坐标全站共享一份。

const LAT = 23.1186, LON = 113.3245;
const TZ = 'Asia/Shanghai';
const QW_BASE = 'https://p55xmdkfrf.re.qweatherapi.com';
const QW_BACKUP = 'https://devapi.qweather.com';
const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';
const UA = 'outdoor-checklist/1.0 (personal study checklist; contact via site)';

const MODELS = [
  ['cma_grapes_global', '中国气象局'],
  ['ecmwf_ifs025', 'ECMWF'],
  ['icon_seamless', '德国ICON'],
  ['gfs_seamless', '美国GFS'],
];
const DAY_LABEL = ['今天', '明天', '后天'];

function p2(n) { return String(n).padStart(2, '0'); }
function ymd(d) {
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
}
function daysFrom(n) {
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  base.setUTCDate(base.getUTCDate() + n);
  return ymd(new Date(base.getTime()));
}
function median(a) {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
function r1(x) { return x == null ? null : Math.round(x * 10) / 10; }
function r2(x) { return x == null ? null : Math.round(x * 100) / 100; }
function verdictOf(mm) {
  if (mm == null) return 'unknown';
  if (mm < 0.5) return 'dry';
  if (mm < 3) return 'drizzle';
  return 'rain';
}
const VERDICT_TEXT = { dry: '基本无雨', drizzle: '零星小雨', rain: '有雨', unknown: '无数据' };

// WMO weather code → 中文大类（Open-Meteo 用 WMO 标准码）
function wmoText(c) {
  if (c == null) return '';
  const n = Number(c);
  if (n === 0) return '晴';
  if (n === 1) return '少云';
  if (n === 2) return '多云';
  if (n === 3) return '阴';
  if (n === 45 || n === 48) return '雾';
  if (n >= 51 && n <= 57) return '毛毛雨';
  if (n >= 61 && n <= 67) return '雨';
  if (n >= 71 && n <= 77) return '雪';
  if (n >= 80 && n <= 82) return '阵雨';
  if (n === 85 || n === 86) return '阵雪';
  if (n >= 95) return '雷雨';
  return '';
}
// met.no symbol_code → 中文大类
function metText(sym) {
  if (!sym) return '';
  const s = String(sym);
  if (/thunder/.test(s)) return '雷雨';
  if (/snow/.test(s)) return '雪';
  if (/sleet/.test(s)) return '雨夹雪';
  if (/rain|showers/.test(s)) return '雨';
  if (/fog/.test(s)) return '雾';
  if (/cloudy/.test(s)) return '阴';
  if (/partlycloudy/.test(s)) return '多云';
  if (/fair/.test(s)) return '少云';
  if (/clear/.test(s)) return '晴';
  return '';
}

/* 统一成北京时间的整点桶，键固定 13 字符 `YYYY-MM-DDTHH`。
   ⚠️ 三种源的时刻写法各不相同，混在一起会错开 8 小时：
     · Open-Meteo 带 `timezone=Asia/Shanghai` ⇒ `2026-11-21T00:00`（无偏移，已是本地时刻）
     · met.no ⇒ `2026-11-20T16:00:00Z`（UTC）
     · 和风 168h ⇒ `2026-11-21T00:00+08:00`（带偏移）
   无偏移的**不能**再走 Date 解析（Worker 跑在 UTC，会被当成本地再 +8 就变成次日）。 */
function bjHourKey(s) {
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(s))) return String(s).slice(0, 13);
  const d = new Date(s);
  if (isNaN(d.getTime())) return null;
  const b = new Date(d.getTime() + 8 * 3600 * 1000);
  return b.getUTCFullYear() + '-' + p2(b.getUTCMonth() + 1) + '-' + p2(b.getUTCDate()) +
    'T' + p2(b.getUTCHours());
}

async function jget(url, opt) {
  const r = await fetch(url, opt);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ① Open-Meteo：4 家数值模式的 7 天 降水 / 最高温 / 最低温 / 天气码
async function fromOpenMeteo() {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
    '&daily=precipitation_sum,temperature_2m_max,temperature_2m_min,weather_code' +
    '&models=' + MODELS.map((m) => m[0]).join(',') +
    '&timezone=' + encodeURIComponent(TZ) + '&forecast_days=7';
  const d = await jget(url);
  const daily = d.daily || {};
  const times = daily.time || [];
  const out = MODELS.map(([key, label]) => {
    const pArr = daily['precipitation_sum_' + key] || [];
    const mxArr = daily['temperature_2m_max_' + key] || [];
    const mnArr = daily['temperature_2m_min_' + key] || [];
    const wcArr = daily['weather_code_' + key] || [];
    const byDate = {}, tempByDate = {}, wxByDate = {};
    times.forEach((t, i) => {
      byDate[t] = pArr[i] == null ? null : Number(pArr[i]);
      tempByDate[t] = {
        max: mxArr[i] == null ? null : Number(mxArr[i]),
        min: mnArr[i] == null ? null : Number(mnArr[i]),
      };
      wxByDate[t] = wmoText(wcArr[i]);
    });
    return { label, byDate, tempByDate, wxByDate };
  });
  return { source: 'open-meteo', models: out };
}

// ①b Open-Meteo 逐小时：同一批模式的逐时温度 / 降水（2026-11-21 用户要求逐小时也互证）
async function fromOpenMeteoHourly() {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
    '&hourly=temperature_2m,precipitation' +
    '&models=' + MODELS.map((m) => m[0]).join(',') +
    '&timezone=' + encodeURIComponent(TZ) + '&forecast_days=7';
  const d = await jget(url);
  const h = d.hourly || {};
  const times = h.time || [];
  return MODELS.map(([key, label]) => {
    const ta = h['temperature_2m_' + key] || [];
    const pa = h['precipitation_' + key] || [];
    const t = {}, p = {};
    for (let i = 0; i < times.length; i++) {
      const k = bjHourKey(times[i]);
      if (!k) continue;
      if (ta[i] != null) t[k] = Number(ta[i]);
      if (pa[i] != null) p[k] = Number(pa[i]);
    }
    return { label, t, p };
  });
}

// ② met.no：独立业务预报，逐小时累加降水 + 取当天最高/最低温 + 主导天气（并保留逐小时）
async function fromMetNo() {
  const d = await jget('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' +
    LAT + '&lon=' + LON, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  const ts = (d.properties && d.properties.timeseries) || [];
  const agg = {}; // date -> {mm, tmax, tmin, symCount}
  const tH = {}, pH = {};
  for (const t of ts) {
    const date = String(t.time).slice(0, 10);
    const det = (t.data && t.data.instant && t.data.instant.details) || {};
    const nx = t.data && (t.data.next_1_hours || t.data.next_6_hours);
    const mm = nx && nx.details ? Number(nx.details.precipitation_amount || 0) : 0;
    const sym = nx && nx.summary ? nx.summary.symbol_code : '';
    if (!agg[date]) agg[date] = { mm: 0, tmax: -999, tmin: 999, symCount: {} };
    const a = agg[date];
    a.mm += mm;
    if (typeof det.air_temperature === 'number') {
      a.tmax = Math.max(a.tmax, det.air_temperature);
      a.tmin = Math.min(a.tmin, det.air_temperature);
    }
    if (sym) a.symCount[sym] = (a.symCount[sym] || 0) + 1;
    /* 逐小时：只在 next_1_hours 存在时记 —— next_6_hours 的降水量是 6 小时合计，
       按小时入桶会把 6 小时的雨记到某一小时头上（夜间尤其容易虚报）。 */
    const hk = bjHourKey(t.time);
    if (hk && t.data && t.data.next_1_hours) {
      if (typeof det.air_temperature === 'number') tH[hk] = det.air_temperature;
      pH[hk] = mm;
    }
  }
  const byDate = {}, tempByDate = {}, wxByDate = {};
  for (const date in agg) {
    const a = agg[date];
    byDate[date] = r1(a.mm);
    tempByDate[date] = {
      max: a.tmax === -999 ? null : a.tmax,
      min: a.tmin === 999 ? null : a.tmin,
    };
    let best = '', bc = 0;
    for (const s in a.symCount) if (a.symCount[s] > bc) { bc = a.symCount[s]; best = s; }
    wxByDate[date] = metText(best);
  }
  return { label: '挪威met.no', byDate, tempByDate, wxByDate, tH, pH };
}

// ③ 和风：站点主源（7d 日预报 + 168h 逐小时）
async function fromQWeather(env) {
  const key = (env && env.WEATHER_KEY) || '';
  const id = (env && env.WEATHER_ID) || '';
  if (!key || !id) return null;
  const auth = 'id=' + id + '&key=' + key + '&location=' + LON + ',' + LAT;
  const get = async (path) => {
    try { return await jget(QW_BASE + path + '?' + auth, { headers: { Accept: 'application/json' } }); }
    catch (e) { return await jget(QW_BACKUP + path + '?' + auth, { headers: { Accept: 'application/json' } }); }
  };
  const [d7, d168] = await Promise.all([
    get('/v7/weather/7d').catch(() => null),
    get('/v7/weather/168h').catch(() => null),
  ]);
  if (!d7) throw new Error('和风 7d 不可用');
  const byDate = {}, tempByDate = {}, wxByDate = {};
  (d7.daily || []).forEach((x) => {
    byDate[x.fxDate] = x.precip == null ? null : Number(x.precip);
    tempByDate[x.fxDate] = {
      max: x.tempMax == null ? null : Number(x.tempMax),
      min: x.tempMin == null ? null : Number(x.tempMin),
    };
    wxByDate[x.fxDate] = x.textDay || '';
  });
  const tH = {}, pH = {}, popH = {}, textH = {};
  ((d168 && d168.hourly) || []).forEach((x) => {
    const k = bjHourKey(x.fxTime);
    if (!k) return;
    if (x.temp != null) tH[k] = Number(x.temp);
    if (x.precip != null) pH[k] = Number(x.precip);
    if (x.pop != null) popH[k] = Number(x.pop);
    if (x.text) textH[k] = x.text;
  });
  return { label: '和风天气', byDate, tempByDate, wxByDate, tH, pH, popH, textH };
}

export async function onRequestGet(context) {
  const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': ALLOW_ORIGIN,
      'Cache-Control': 's-maxage=600',
      ...extra,
    },
  });

  const [om, omh, mn, qw] = await Promise.all([
    fromOpenMeteo().catch(() => null),
    fromOpenMeteoHourly().catch(() => null),
    fromMetNo().catch(() => null),
    fromQWeather(context.env).catch(() => null),
  ]);

  const votes = [];
  if (om) om.models.forEach((m) => votes.push(m));
  if (mn) votes.push(mn);
  if (qw) votes.push(qw);
  if (!votes.length) return json({ ok: false, error: '所有天气源都不可用' }, 502);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = daysFrom(i);
    const bySrc = {}, byTemp = {}, byWx = {};
    const nums = [];
    const maxes = [], mins = [];
    votes.forEach((v) => {
      const mm = v.byDate[date];
      if (mm != null) { bySrc[v.label] = r1(mm); nums.push(mm); }
      const tp = v.tempByDate && v.tempByDate[date];
      if (tp && (tp.max != null || tp.min != null)) {
        byTemp[v.label] = { max: r1(tp.max), min: r1(tp.min) };
        if (tp.max != null) maxes.push(tp.max);
        if (tp.min != null) mins.push(tp.min);
      }
      const wx = v.wxByDate && v.wxByDate[date];
      if (wx) byWx[v.label] = wx;
    });
    if (!nums.length && !maxes.length && !mins.length) continue;
    const med = nums.length ? r2(median(nums)) : null;
    const wet = nums.filter((x) => x >= 0.5).length;
    days.push({
      date,
      label: DAY_LABEL[i] || date.slice(5),
      median: med,
      max: nums.length ? Math.max.apply(null, nums) : null,
      wet,
      total: nums.length,
      verdict: verdictOf(med),
      text: VERDICT_TEXT[verdictOf(med)],
      bySrc,
      temp: byTemp,
      wx: byWx,
      tempRange: {
        max: maxes.length ? r1(Math.max.apply(null, maxes)) : null,
        min: mins.length ? r1(Math.min.apply(null, mins)) : null,
      },
    });
  }

  /* ── 逐小时互证 ────────────────────────────────────────────────────────
     参与「温度 / 降水(mm)」的源：4 个数值模式 + met.no + 和风（和风 168h 有 precip）。
     每小时的输出用**定长数组**、顺序与 srcs 一致，别写成对象 —— 168 小时 × 6 家，
     对象键名重复 1000 多次，光键就多出十几 KB。 */
  const hourlySrc = [];
  if (omh) omh.forEach((x) => hourlySrc.push(x));
  if (mn && mn.tH) hourlySrc.push({ label: mn.label, t: mn.tH, p: mn.pH });
  /* ⚠️ 和风这里必须把 popH / textH 一起带上：只传 t / p 会让下面的 qp / qt 永远是 null，
     页面上「和风报 70% 概率」这条唯一的单源证据就凭空消失了（第一版就栽在这）。 */
  if (qw && qw.tH) hourlySrc.push({ label: qw.label, t: qw.tH, p: qw.pH, popH: qw.popH, textH: qw.textH });
  const srcs = hourlySrc.map((s) => s.label);

  const hourly = {};
  if (srcs.length >= 2) {
    for (let i = 0; i < 7; i++) {
      const date = daysFrom(i);
      const hours = [];
      for (let h = 0; h < 24; h++) {
        const key = date + 'T' + p2(h);
        const tt = [], pp = [];
        let qp = null, qt = '';
        for (let si = 0; si < hourlySrc.length; si++) {
          const s = hourlySrc[si];
          const tv = s.t ? s.t[key] : null;
          const pv = s.p ? s.p[key] : null;
          tt.push(tv == null ? null : r1(tv));
          pp.push(pv == null ? null : r2(pv));
          if (s.label === '和风天气') {
            if (s.popH && s.popH[key] != null) qp = s.popH[key];
            if (s.textH && s.textH[key]) qt = s.textH[key];
          }
        }
        const tn = tt.filter((x) => x != null);
        const pn = pp.filter((x) => x != null);
        if (!tn.length && !pn.length) continue;
        const tm = tn.length ? r1(median(tn)) : null;
        hours.push({
          h,
          tt,
          pp,
          tm,
          pm: pn.length ? r2(median(pn)) : null,
          wet: pn.filter((x) => x >= 0.1).length,   // 逐小时阈值用 0.1mm（可测到的最小量）
          n: pn.length,
          spread: tn.length > 1 ? r1(Math.max.apply(null, tn) - Math.min.apply(null, tn)) : 0,
          qp,
          qt,
        });
      }
      if (hours.length) hourly[date] = hours;
    }
  }

  return json({
    ok: true,
    updated: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' (UTC+8)',
    sources: votes.map((v) => v.label),
    fields: ['降水(mm)', '最高温', '最低温', '天气'],
    days,
    hourly,          // date -> [{h,tt,pp,tm,pm,wet,n,spread,qp,qt}]
    hourlySrc: srcs, // 与 tt/pp 数组下标一一对应的源名
  });
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': ALLOW_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    },
  });
}
