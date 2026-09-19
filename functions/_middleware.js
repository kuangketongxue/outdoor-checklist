// Cloudflare Pages Function 中间件 —— 拦截仓库内部文件
// 背景：pages_build_output_dir="." 导致仓库根整个被部署，CLAUDE.md / docs / tests /
// wrangler.toml（含 KV namespace id）/ .github workflow 等全部公开可访问。
// .pagesignore 在实际部署中未生效（线上仍可取到 screenshot.png 等），故用中间件硬拦。
// 匹配的路径一律 404，其余原样放行（含 /api/*，由各自 function 处理）。

const BLOCK_PATTERNS = [
  /^\/CLAUDE\.md$/i,
  /^\/README\.md$/i,
  /^\/docs\//i,
  /^\/tests\//i,
  /^\/functions\//i,
  /^\/\.github\//i,
  /^\/\.git(ignore|config|attributes|hooks)?$/i,
  /^\/\.pagesignore$/i,
  /^\/wrangler\.toml$/i,
  /^\/package(-lock)?\.json$/i,
  /^\/_headers$/i,
  /^\/assets\/(screenshot\.png|hero\.svg)$/i,
];

export function onRequest(context) {
  const path = new URL(context.request.url).pathname;
  if (BLOCK_PATTERNS.some(re => re.test(path))) {
    return new Response('Not found', { status: 404 });
  }
  return context.next();
}
