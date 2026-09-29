// Cloudflare Pages Function 中间件 —— 拦截仓库内部文件
// 背景：pages_build_output_dir="." 导致仓库根整个被部署，CLAUDE.md / docs / tests /
// wrangler.toml（含 KV namespace id）/ .github workflow 等全部公开可访问。
// .pagesignore 在实际部署中未生效（线上仍可取到 screenshot.png 等），故用中间件硬拦。
// 匹配的路径一律 404，其余原样放行（含 /api/*，由各自 function 处理）。
//
// v2.7.2 修复：原实现只做「原样正则匹配」，CF 会把 /docs /tests /CLAUDE.md/ 这类
// 路径当静态目录回退到 index.html 并返回 200 —— 虽然回的是首页而非真文件（不构成泄露），
// 但语义错误且依赖 CF 回退行为。改为：先规范化路径（去尾斜杠、解码 %xx、折叠 //），
// 再对「规范化后」和「原始」都做匹配，任一命中即 404。

const BLOCK_PATTERNS = [
  /^\/CLAUDE\.md$/i,
  /^\/README\.md$/i,
  /^\/docs(\/|$)/i,
  /^\/tests(\/|$)/i,
  /^\/functions(\/|$)/i,
  /^\/\.github(\/|$)/i,
  /^\/\.git(ignore|config|attributes|hooks)?$/i,
  /^\/\.pagesignore$/i,
  /^\/wrangler\.toml$/i,
  /^\/package(-lock)?\.json$/i,
  /^\/_headers$/i,
  /^\/assets\/(screenshot\.png|hero\.svg)$/i,
];

// 规范化：解码百分号编码 → 折叠重复斜杠 → 去掉除根以外的所有尾斜杠
function normalize(pathname) {
  let p;
  try {
    p = decodeURIComponent(pathname);
  } catch (e) {
    // 非法编码（如 %zz）——按原样处理即可，下面的正则仍会拦住已知路径
    p = pathname;
  }
  p = p.replace(/\/{2,}/g, '/');
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

export function onRequest(context) {
  const raw = new URL(context.request.url).pathname;
  const norm = normalize(raw);
  if (BLOCK_PATTERNS.some(re => re.test(raw) || re.test(norm))) {
    return new Response('Not found', { status: 404 });
  }
  return context.next();
}
