// Cloudflare Pages Function — 跨设备数据同步（KV 存储）
// GET /api/data → 加载用户数据；POST /api/data → 保存
// 注意：X-User-Id 由客户端控制、无认证，存在越权风险（TODO：加 auth token 或 Cloudflare Access）

const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': ALLOW_ORIGIN },
});

export async function onRequest(context) {
  const userId = context.request.headers.get('X-User-Id');
  if (!userId || userId.length > 128) {
    return json({ error: 'Missing or invalid X-User-Id' }, 400);
  }

  const KV = context.env.USER_DATA;
  if (!KV) {
    return json({ error: 'KV not configured' }, 500);
  }

  const key = `user:${userId}`;

  if (context.request.method === 'GET') {
    const data = await KV.get(key, { type: 'json' });
    return json(data || { dayStates: {}, studyHistory: [] }, 200);
  }

  if (context.request.method === 'POST') {
    let body;
    try {
      body = await context.request.json();
    } catch (e) {
      return json({ error: 'Invalid JSON' }, 400);
    }
    // 校验 body 结构，防止存入恶意数据导致前端渲染崩溃
    if (typeof body !== 'object' || body === null) {
      return json({ error: 'Invalid body' }, 400);
    }
    const safe = {};
    safe.dayStates = (body.dayStates && typeof body.dayStates === 'object') ? body.dayStates : {};
    safe.studyHistory = Array.isArray(body.studyHistory) ? body.studyHistory : [];
    await KV.put(key, JSON.stringify(safe), { expirationTtl: 60 * 60 * 24 * 365 });
    return json({ ok: true });
  }

  return json({ error: 'Method not allowed' }, 405);
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': ALLOW_ORIGIN,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-User-Id',
      'Access-Control-Max-Age': '86400',
    },
  });
}
