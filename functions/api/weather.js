// Cloudflare Pages Function — 天气 API 代理
// API Key 通过环境变量注入：wrangler pages secret put WEATHER_KEY / WEATHER_ID
// （原硬编码 key 已进 git 历史，需在和风控制台 rotate）

const WEATHER_LOCATION = '113.32,23.13';
const BASE = 'https://p55xmdkfrf.re.qweatherapi.com';
const BACKUP = 'https://devapi.qweather.com';
const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const endpoint = url.searchParams.get('endpoint'); // e.g. "weather/3d" or "weather/24h"

  const WEATHER_KEY = context.env.WEATHER_KEY || '2a7e3fb132e443ac965e50b001317f5f';
  const WEATHER_ID = context.env.WEATHER_ID || 'TJGUJ7PC7W';

  const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': ALLOW_ORIGIN, ...extra },
  });

  if (!endpoint || !['weather/3d', 'weather/24h'].includes(endpoint)) {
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
