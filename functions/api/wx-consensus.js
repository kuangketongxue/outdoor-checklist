// Cloudflare Pages Function — 多源天气互证（/api/wx-consensus）
//
// 为什么加这个：2026-11-19 用户报「今天明明珠江新城出太阳、多云，根本没有下雨」。
// 现场取证：和风 3d 那天写 `textDay=小雨 / precip=1.0`，而 Open-Meteo 的四个数值模式
// （中国气象局 GRAPES / ECMWF / 德国 ICON / 美国 GFS）当日累计降水全是 **0.00mm**，
// met.no 只有 0.5mm。⇒ 不是接口坏了，是**单一源把「模式里某小时的零星降水」
// 写成了全天 `小雨`**，页面又直接拿日文案当天的天气。
//
// 所以这里只做一件事：把多家数值预报的**当日累计降水量**摆在一起，给中位数与票数。
// 不替换现有和风链路（原 /api/weather 一行没改），只多给一层「可信度」。
//
// 选源原则（都是零 key、可在 Worker 内直连，不需要往浏览器塞任何凭据）：
//   · Open-Meteo 多模式：一次请求拿 4 家官方数值模式的日累计降水，含中国气象局 GRAPES
//   · met.no（挪威气象局）：与上面四家相互独立的业务预报
//   · 和风天气：站点主源，用来对齐「页面正在显示的结论」与「其他源怎么看」
// ⚠️ 刻意不接元宝 / Firecrawl / Exa：前两个是抓网页/搜索，第三个是大模型，
//    它们对「明天下午下不下雨」没有观测或模式依据，接进来只会增加延迟和幻觉，
//    不是提高准确率。真要接，应该接有观测数据的源（气象局站点、雷达外推）。
//
// 缓存：10 分钟（与 /api/weather 一致）。同一坐标全站共享一份，不按用户区分。

/* 与 functions/api/weather.js 的 WEATHER_LOCATION 必须是**同一个点**（113.3245,23.1186），
   否则「主源和对照源在比两个地方」，互证就成了假的。tests/test.js 有一条断言钉住两边一致。
   精度限制要说清：和风能到区（天河区），met.no 是点位，Open-Meteo 四家数值模式的网格是
   0.25°（约 25km）—— 模式本身给不出「珠江新城这一条街」的分辨率，所以它们只用来判
   「今天到底会不会有雨」这个量级，不用于判「楼下有没有雨」。 */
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

function ymd(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function daysFrom(n) {
  // 用 UTC+8 的「今天」起算 n 天，返回 YYYY-MM-DD
  const now = new Date(Date.now() + 8 * 3600 * 1000);
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  base.setUTCDate(base.getUTCDate() + n);
  return ymd(new Date(base.getTime() + 0 * 3600 * 1000));
}
function median(a) {
  if (!a.length) return null;
  const s = a.slice().sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// 分级：日累计降水 <0.5mm 判「基本无雨」；<3mm 判「零星小雨」；其余「有雨」。
// 阈值不是拍脑袋：广州一场真正的雨日通常在 5mm 以上，0.1~0.5mm 属于模式里的「擦边」，
// 落到地面经常连雨都没见着（2026-11-19 实测就是这一类）。
function verdictOf(mm) {
  if (mm == null) return 'unknown';
  if (mm < 0.5) return 'dry';
  if (mm < 3) return 'drizzle';
  return 'rain';
}
const VERDICT_TEXT = { dry: '基本无雨', drizzle: '零星小雨', rain: '有雨', unknown: '无数据' };

async function jget(url, opt) {
  const r = await fetch(url, opt);
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ① Open-Meteo：4 家数值模式的 7 天日累计降水
async function fromOpenMeteo() {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + LAT + '&longitude=' + LON +
    '&daily=precipitation_sum&models=' + MODELS.map((m) => m[0]).join(',') +
    '&timezone=' + encodeURIComponent(TZ) + '&forecast_days=7';
  const d = await jget(url);
  const daily = d.daily || {};
  const times = daily.time || [];
  const out = MODELS.map(([key, label]) => {
    const arr = daily['precipitation_sum_' + key] || [];
    const byDate = {};
    times.forEach((t, i) => { byDate[t] = arr[i] == null ? null : Number(arr[i]); });
    return { label, byDate };
  });
  return { source: 'open-meteo', models: out };
}

// ② met.no：独立业务预报，取 next_1_hours 的降水累加到当天
async function fromMetNo() {
  const d = await jget('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' +
    LAT + '&lon=' + LON, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  const ts = (d.properties && d.properties.timeseries) || [];
  const byDate = {};
  for (const t of ts) {
    const date = String(t.time).slice(0, 10);
    const nx = t.data && t.data.next_1_hours;
    const mm = nx && nx.details ? Number(nx.details.precipitation_amount || 0) : 0;
    if (!byDate[date]) byDate[date] = 0;
    byDate[date] += mm;
  }
  for (const k in byDate) byDate[k] = Math.round(byDate[k] * 10) / 10;
  return { label: '挪威met.no', byDate };
}

// ③ 和风：站点主源，取 daily.precip（毫米）
async function fromQWeather(env) {
  const key = (env && env.WEATHER_KEY) || '';
  const id = (env && env.WEATHER_ID) || '';
  if (!key || !id) return null;
  const auth = 'id=' + id + '&key=' + key + '&location=' + LON + ',' + LAT;
  const get = async (base) => jget(base + '/v7/weather/7d?' + auth, { headers: { Accept: 'application/json' } });
  let d;
  try { d = await get(QW_BASE); } catch (e) { d = await get(QW_BACKUP); }
  const byDate = {};
  (d.daily || []).forEach((x) => { byDate[x.fxDate] = x.precip == null ? null : Number(x.precip); });
  return { label: '和风天气', byDate };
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

  // 三路并发；任何一路挂了都不影响其余——互证的价值就在于「少一路还能投」
  const [om, mn, qw] = await Promise.all([
    fromOpenMeteo().catch(() => null),
    fromMetNo().catch(() => null),
    fromQWeather(context.env).catch(() => null),
  ]);

  const votes = [];                              // [{label, byDate}]
  if (om) om.models.forEach((m) => votes.push(m));
  if (mn) votes.push(mn);
  if (qw) votes.push(qw);
  if (!votes.length) return json({ ok: false, error: '所有天气源都不可用' }, 502);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = daysFrom(i);
    const bySrc = {};
    const nums = [];
    votes.forEach((v) => {
      const mm = v.byDate[date];
      if (mm == null) return;
      bySrc[v.label] = Math.round(mm * 10) / 10;
      nums.push(mm);
    });
    if (!nums.length) continue;
    const med = Math.round(median(nums) * 100) / 100;
    const wet = nums.filter((x) => x >= 0.5).length;
    days.push({
      date,
      label: DAY_LABEL[i] || date.slice(5),
      median: med,
      max: Math.max.apply(null, nums),
      wet,                 // 判「有降水」的源数
      total: nums.length,  // 参与投票的源数
      verdict: verdictOf(med),
      text: VERDICT_TEXT[verdictOf(med)],
      bySrc,
    });
  }

  return json({
    ok: true,
    updated: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' (UTC+8)',
    sources: votes.map((v) => v.label),
    days,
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
