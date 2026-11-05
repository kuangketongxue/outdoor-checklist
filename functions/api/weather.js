// Cloudflare Pages Function — 天气 API 代理
// 凭据只从环境变量读：WEATHER_KEY / WEATHER_ID 由 CI 用
//   wrangler pages secret bulk
// 注入（见 .github/workflows/deploy.yml「Sync weather secrets」一步）。
//
// 🔴 v2.11.1：删掉了写死的兜底 key/ID。原兜底已进 git 历史无法撤销，
//    必须去和风控制台 rotate 一次；漏配环境变量时本函数返回 500 而非静默降级，
//    CI 侧另有闸门会直接拒绝部署，不会把「天气全挂」的版本发上线。

const WEATHER_LOCATION = '113.32,23.13';
const BASE = 'https://p55xmdkfrf.re.qweatherapi.com';
const BACKUP = 'https://devapi.qweather.com';
const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const endpoint = url.searchParams.get('endpoint'); // e.g. "weather/3d" or "weather/24h"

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
    return json({
      error: 'Weather credentials not configured',
      hint: 'Run: wrangler pages secret put WEATHER_KEY / WEATHER_ID --project-name=outdoor-checklist',
    }, 500);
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
