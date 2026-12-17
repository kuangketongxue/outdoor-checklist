// Cloudflare Pages Function — 微信天气四时段出行判据（/api/wx-windows）
//
// 为什么加这个（2026-12-17 用户报「明明出太阳却显示当天下雨」+「天气只看
// 7:00~9:00、12:00~15:00、16:00~18:00、21:00~22:00」）：
//   旧判据的错在「全天累计降水量」—— 数值模式把凌晨/夜里的零星降水加总，
//   于是白天出太阳的一天也被判成「零星小雨」，页面顶部写「要穿洞洞鞋」。
//   用户实际只在四个时段在户外，判定「下不下雨」就该只看这四个时段的现象。
//
// 数据源：微信内置天气同源的腾讯天气公共接口 wis.qq.com/weather/common
//   （用户原话「我看过最准确的是微信里面的#天气」）。零 key、服务端代理无跨域。
//   · observe      —— 实况（当前天气 / 降水 / 温度）
//   · forecast_1h  —— 逐小时天气现象（未来 48h，覆盖今天剩余 + 明天全天）
//   · forecast_24h —— 逐日白天/夜间文案（补齐第 3~7 天）
//
// 判据（核心）：
//   对每一天，只取四个时段内的逐小时 weather_code 判是否有雨；
//   逐小时缺该天时，退回逐日文案（今天用白天+夜间、其余看白天）。
//   同时给出数值模式（/api/wx-consensus）当日中位降水作为交叉参考，
//   但最终 verdict 以「四时段现象」为准 —— 这正是用户要的口径。

const LAT = 23.1186, LON = 113.3245;
const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';
const WX_BASE = 'https://wis.qq.com/weather/common';
const GEO = 'province=%E5%B9%BF%E4%B8%9C%E7%9C%81&city=%E5%B9%BF%E5%B7%9E%E5%B8%82&county=%E5%A4%A9%E6%B2%B3%E5%8C%BA';

// 用户指定的四个出行时段（北京时间，含起不含止）
const WINDOWS = [
  { key: 'morning',   label: '早上出门', from: 7,  to: 9  },  // 7:00~8:59
  { key: 'noon',      label: '中午',     from: 12, to: 15 },  // 12:00~14:59
  { key: 'afternoon', label: '下午',     from: 16, to: 18 },  // 16:00~17:59
  { key: 'night',     label: '晚上回家', from: 21, to: 22 },  // 21:00~21:59
];

function p2(n) { return String(n).padStart(2, '0'); }
function bjToday() {
  const n = new Date(Date.now() + 8 * 3600 * 1000);
  return n.getUTCFullYear() + '-' + p2(n.getUTCMonth() + 1) + '-' + p2(n.getUTCDate());
}
function datePlus(base, days) {
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.getUTCFullYear() + '-' + p2(dt.getUTCMonth() + 1) + '-' + p2(dt.getUTCDate());
}
const DAY_LABEL = ['今天', '明天', '后天'];

async function jget(url) {
  const r = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
function wx(type) { return jget(WX_BASE + '?source=pc&weather_type=' + type + '&' + GEO); }

// 腾讯 weather_code：01 多云/02 阴/07 小雨/08 中雨/... 只需判断"是不是雨/雪/雷"。
// 00 晴 01 多云 02 阴 03~06 雾/霾  07 小雨 08 中雨 09 大雨 10 暴雨 11 雷阵雨
// 12~15 阵雨类  17~18 雪  19 冰雹 ... 40 晴 41 多云 42 阴 43 雾 47 小雨 48 中雨...
function codeIsWet(code) {
  if (code == null) return false;
  const c = Number(code);
  if (!Number.isFinite(c)) return false;
  // 腾讯码段：07~19 为降水（雨/雪/雷/冰雹）；47~53 为夜间降水变体
  if (c >= 7 && c <= 19) return true;
  if (c >= 47 && c <= 53) return true;
  return false;
}
function textIsWet(t) { return /雨|雪|雷|冰雹/.test(String(t || '')); }

// 从 48h 逐小时里按北京时间归桶： { 'YYYY-MM-DD': { hour: {weather, code, temp} } }
function bucketHourly(fh) {
  const out = {};
  Object.keys(fh || {}).forEach((k) => {
    const v = fh[k];
    const ut = String(v.update_time || '');
    if (ut.length < 12) return;
    const day = ut.slice(0, 4) + '-' + ut.slice(4, 6) + '-' + ut.slice(6, 8);
    const hh = parseInt(ut.slice(8, 10), 10);
    if (!out[day]) out[day] = {};
    out[day][hh] = { weather: v.weather || '', code: v.weather_code || '', temp: v.degree || '' };
  });
  return out;
}

// 汇总某天四个时段：每时段给「是否下雨 + 逐小时原值」，整天 verdict = 任一时段有雨
function judgeDay(date, hourlyBuckets, dailyMap) {
  const hours = hourlyBuckets[date] || {};
  const win = WINDOWS.map((w) => {
    const cells = [];
    for (let h = w.from; h < w.to; h++) {
      if (hours[h]) cells.push({ h, ...hours[h] });
    }
    const wet = cells.some((c) => codeIsWet(c.code) || textIsWet(c.weather));
    const anyData = cells.length > 0;
    const weathers = cells.map((c) => c.weather);
    const temps = cells.map((c) => parseInt(c.temp, 10)).filter((n) => Number.isFinite(n));
    return {
      key: w.key, label: w.label, span: w.from + ':00~' + w.to + ':00',
      wet, anyData,
      representative: weathers[0] || '',
      weathers: [...new Set(weathers)],
      tempMin: temps.length ? Math.min(...temps) : null,
      tempMax: temps.length ? Math.max(...temps) : null,
    };
  });
  const covered = win.filter((w) => w.anyData);
  const wetWins = covered.filter((w) => w.wet).map((w) => w.label);

  // 逐小时没覆盖到的时段（第 3~7 天）用逐日文案补：任一日段文案有雨即算有雨
  let fallbackUsed = false;
  if (covered.length === 0 && dailyMap[date]) {
    fallbackUsed = true;
    const d = dailyMap[date];
    const dayWet = textIsWet(d.day_weather) || textIsWet(d.night_weather);
    win.forEach((w) => { w.anyData = true; w.wet = dayWet; w.representative = d.day_weather || ''; w.weathers = [d.day_weather, d.night_weather].filter(Boolean); });
  }
  const wet = wetWins.length > 0 || (fallbackUsed && win.some((w) => w.wet));
  return {
    date,
    verdict: wet ? 'rain' : (covered.length || fallbackUsed ? 'dry' : 'unknown'),
    text: wet ? ('有雨（' + (wetWins.length ? wetWins.join('、') : '全天）') + '）') : (covered.length || fallbackUsed ? '四时段无雨' : '无数据'),
    wetWindows: wetWins,
    windows: win,
    fallbackUsed,
    coveredHours: covered.length,
  };
}

export async function onRequestGet(context) {
  const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': ALLOW_ORIGIN,
      'Cache-Control': 's-maxage=900',
    },
  });

  try {
    const [obsR, fhR, d24R] = await Promise.all([
      wx('observe').catch(() => null),
      wx('forecast_1h').catch(() => null),
      wx('forecast_24h').catch(() => null),
    ]);
    if (!fhR || !fhR.data || !d24R || !d24R.data) return json({ ok: false, error: '微信天气数据不可用' }, 502);

    const observe = (obsR && obsR.data && obsR.data.observe) || null;
    const hourlyBuckets = bucketHourly(fhR.data.forecast_1h);
    const d24 = d24R.data.forecast_24h || {};
    const dailyMap = {};
    Object.keys(d24).forEach((k) => {
      const v = d24[k];
      if (v.time) dailyMap[v.time] = v;
    });

    const today = bjToday();
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = datePlus(today, i);
      days.push({
        date,
        label: DAY_LABEL[i] || date.slice(5),
        dayWeather: dailyMap[date] ? dailyMap[date].day_weather : '',
        nightWeather: dailyMap[date] ? dailyMap[date].night_weather : '',
        tempMax: dailyMap[date] ? dailyMap[date].max_degree : '',
        tempMin: dailyMap[date] ? dailyMap[date].min_degree : '',
        ...judgeDay(date, hourlyBuckets, dailyMap),
      });
    }

    return json({
      ok: true,
      source: '腾讯天气（微信同源）wis.qq.com',
      updated: new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' (UTC+8)',
      windows: WINDOWS.map((w) => ({ key: w.key, label: w.label, span: w.from + ':00~' + w.to + ':00' })),
      observe: observe ? {
        weather: observe.weather, weather_code: observe.weather_code,
        degree: observe.degree, precipitation: observe.precipitation,
        humidity: observe.humidity, update_time: observe.update_time,
      } : null,
      days,
    });
  } catch (e) {
    return json({ ok: false, error: '微信天气请求失败: ' + (e && e.message ? e.message : String(e)) }, 502);
  }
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
