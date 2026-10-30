// Cloudflare Pages Function — 跨设备数据同步（KV 存储）
// GET /api/data → 加载用户数据；POST /api/data → 保存
// 鉴权：X-User-Id 仍由客户端控制，但若设了 env.ALLOWED_USER_ID 则只放行该 ID，挡住任意探测。
//       真要彻底锁死得开 Cloudflare Access（dashboard 动作，见 CHANGELOG v2.5.5）。

const ALLOW_ORIGIN = 'https://outdoor-checklist.pages.dev';
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': ALLOW_ORIGIN, 'Cache-Control': 'no-store' },
});

export async function onRequest(context) {
  const userId = context.request.headers.get('X-User-Id');
  if (!userId || userId.length > 128) {
    return json({ error: 'Missing or invalid X-User-Id' }, 400);
  }
  // env 门禁：设了 ALLOWED_USER_ID 就只放行该 ID，未设则维持现状（不破坏现有行为）
  const ALLOWED = context.env.ALLOWED_USER_ID;
  if (ALLOWED && userId !== ALLOWED) {
    return json({ error: 'forbidden' }, 403);
  }

  const KV = context.env.USER_DATA;
  if (!KV) {
    return json({ error: 'KV not configured' }, 500);
  }

  const key = `user:${userId}`;

  if (context.request.method === 'GET') {
    const data = await KV.get(key, { type: 'json' });
    return json(data || { dayStates: {}, dsDates: {}, studyHistory: [], history: [], settings: {} }, 200);
  }

  if (context.request.method === 'POST') {
    let body;
    try {
      body = await context.request.json();
    } catch (e) {
      return json({ error: 'Invalid JSON' }, 400);
    }
    // 校验 body 结构 + 值白名单，防止存入恶意数据导致前端渲染崩溃或 XSS
    if (typeof body !== 'object' || body === null) {
      return json({ error: 'Invalid body' }, 400);
    }
    const ALLOWED_DAY_KEYS = ['1', '2', '3', '4', '5', '6', '0'];
    const cleanStates = {};
    if (body.dayStates && typeof body.dayStates === 'object') {
      for (const k of Object.keys(body.dayStates)) {
        if (ALLOWED_DAY_KEYS.includes(k) && Array.isArray(body.dayStates[k])) {
          cleanStates[k] = body.dayStates[k].filter(v => typeof v === 'string' && v.length < 100).slice(0, 200);
        }
      }
    }
    // 勾选时间戳（v2.7.0）：{ '0'-'6': epoch-ms }，前端据此判断勾选是否跨周过期
    const cleanDsDates = {};
    if (body.dsDates && typeof body.dsDates === 'object' && !Array.isArray(body.dsDates)) {
      for (const k of Object.keys(body.dsDates)) {
        const v = body.dsDates[k];
        if (ALLOWED_DAY_KEYS.includes(k) && typeof v === 'number' && isFinite(v) && v > 0) {
          cleanDsDates[k] = v;
        }
      }
    }
    // 完成历史（可追溯）：只存 {d:星期, ts:时间戳, n:项数} 形状，限 500 条
    const cleanHistory = Array.isArray(body.history)
      ? body.history
          .filter(h => h && typeof h === 'object' && !Array.isArray(h))
          .slice(0, 500)
          .map(h => ({
            d: String(h.d == null ? '' : h.d).slice(0, 4),
            ts: Number(h.ts) || 0,
            n: Number(h.n) || 0,
          }))
      : [];
    // 用户偏好：只放行白名单键，避免把任意结构写进 KV
    const ALLOWED_SETTINGS = ['version', 'reduceMotion', 'showCountdown', 'lastSyncAt', 'updatedAt'];
    const cleanSettings = {};
    if (body.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)) {
      for (const k of ALLOWED_SETTINGS) {
        const v = body.settings[k];
        if (typeof v === 'string' && v.length < 40) cleanSettings[k] = v;
        else if (typeof v === 'boolean') cleanSettings[k] = v;
        else if (typeof v === 'number' && isFinite(v)) cleanSettings[k] = v;
      }
    }
    const safe = {};
    safe.dayStates = cleanStates;
    safe.dsDates = cleanDsDates;
    safe.studyHistory = Array.isArray(body.studyHistory)
      ? body.studyHistory.filter(h => h && typeof h === 'object' && !Array.isArray(h)).slice(0, 1000)
      : [];
    safe.history = cleanHistory;
    safe.settings = cleanSettings;
    safe.updatedAt = Date.now();
    await KV.put(key, JSON.stringify(safe), { expirationTtl: 60 * 60 * 24 * 365 });
    return json({ ok: true, updatedAt: safe.updatedAt });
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
