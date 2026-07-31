// Cloudflare Pages Function — 天气 API 代理
// 隐藏 API Key，前端只需请求 /api/weather?endpoint=weather/3d

const WEATHER_KEY = '2a7e3fb132e443ac965e50b001317f5f';
const WEATHER_ID = 'TJGUJ7PC7W';
const WEATHER_LOCATION = '113.32,23.13';
const BASE = 'https://p55xmdkfrf.re.qweatherapi.com';
const BACKUP = 'https://devapi.qweather.com';

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const endpoint = url.searchParams.get('endpoint'); // e.g. "weather/3d" or "weather/24h"

  if (!endpoint || !['weather/3d', 'weather/24h'].includes(endpoint)) {
    return new Response(JSON.stringify({ error: 'Invalid endpoint' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  const auth = `id=${WEATHER_ID}&key=${WEATHER_KEY}&location=${WEATHER_LOCATION}`;
  const tryFetch = async (base) => {
    const r = await fetch(`${base}/v7/${endpoint}?${auth}`, { headers: { 'Accept': 'application/json' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };

  try {
    const data = await tryFetch(BASE);
    return new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 's-maxage=600' },
    });
  } catch (e) {
    // 主域名失败，尝试备用
    try {
      const data = await tryFetch(BACKUP);
      return new Response(JSON.stringify(data), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 's-maxage=600' },
      });
    } catch (e2) {
      return new Response(JSON.stringify({ error: 'Weather API unavailable' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }
  }
}
