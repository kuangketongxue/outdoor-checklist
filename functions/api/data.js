// Cloudflare Pages Function — 跨设备数据同步（KV 存储）
// GET /api/data → 加载用户数据
// POST /api/data → 保存用户数据

export async function onRequest(context) {
  const userId = context.request.headers.get('X-User-Id');
  if (!userId) {
    return new Response(JSON.stringify({ error: 'Missing X-User-Id' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const KV = context.env.USER_DATA;
  if (!KV) {
    return new Response(JSON.stringify({ error: 'KV not configured' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const key = `user:${userId}`;

  if (context.request.method === 'GET') {
    const data = await KV.get(key, { type: 'json' });
    return new Response(JSON.stringify(data || { dayStates: {}, studyHistory: [] }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (context.request.method === 'POST') {
    const body = await context.request.json();
    await KV.put(key, JSON.stringify(body), {
      expirationTtl: 60 * 60 * 24 * 365, // 1 年过期
    });
    return new Response(JSON.stringify({ ok: true }), {
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  return new Response('Method not allowed', { status: 405 });
}

// Handle CORS preflight
export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-User-Id',
      'Access-Control-Max-Age': '86400',
    },
  });
}
