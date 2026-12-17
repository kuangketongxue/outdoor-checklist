// Cloudflare Pages Function — 天气 API 代理
// API Key 通过环境变量注入：wrangler pages secret put WEATHER_KEY / WEATHER_ID
// （原硬编码 key 已进 git 历史，需在和风控制台 rotate）

/* 位置：广州市天河区珠江新城（花城广场一带）。
   🔴 用户 2026-11-19 点名「只看广州市天河区珠江新城的天气」。
   旧值 113.32,23.13 在体育西路/天河北那一侧，比花城广场偏北约 1.3km —— 仍然是天河区，
   但雷阵雨这种几公里尺度的天气，1.3km 就够判反。现在的 113.3245,23.1186 就是花城广场中心。
   和风按 lon,lat 就近解析，实测落到「天河区 101280109」，这是它能给到的最细一级（没有街道级）。 */
const WEATHER_LOCATION = '113.3245,23.1186';
const BASE = 'https://p55xmdkfrf.re.qweatherapi.com';
const BACKUP = 'https://devapi.qweather.com';
const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const endpoint = url.searchParams.get('endpoint'); // e.g. "weather/3d" or "weather/24h"

  /* v2.12.1：删掉硬编码的备用 key（2026-12-17 公开仓库前清理）。
     线上凭据一律走 Pages 环境变量（GitHub Secrets 部署时同步），
     源码里不再出现任何 key。原写死的那个已失效（403），留着只会误导。 */
  const WEATHER_KEY = context.env.WEATHER_KEY;
  const WEATHER_ID = context.env.WEATHER_ID;

  const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': ALLOW_ORIGIN, ...extra },
  });

  // 白名单：支持 weather/3d(3天每日) / weather/24h(今天逐小时) / weather/7d(7天每日) / weather/168h(7天逐小时)
  if (!endpoint || !['weather/3d', 'weather/24h', 'weather/7d', 'weather/168h'].includes(endpoint)) {
    return json({ error: 'Invalid endpoint' }, 400);
  }
  if (!WEATHER_KEY || !WEATHER_ID) {
    return json({ error: 'Weather credentials not configured' }, 500);
  }

  const auth = `id=${WEATHER_ID}&key=${WEATHER_KEY}&location=${WEATHER_LOCATION}`;
  const tryFetch = async (base) => {
    const r = await fetch(`${base}/v7/${endpoint}?${auth}`, { headers: { 'Accept': 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };

  try {
    const data = await tryFetch(BASE);
    return json(data, 200, { 'Cache-Control': 's-maxage=600' });
  } catch (e) {
    try {
      const data = await tryFetch(BACKUP);
      return json(data, 200, { 'Cache-Control': 's-maxage=600' });
    } catch (e2) {
      return json({ error: 'Weather API unavailable' }, 502);
    }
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
