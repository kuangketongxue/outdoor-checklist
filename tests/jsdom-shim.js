// 本机 node_modules 里的 jsdom 缺 https-proxy-agent（局部安装残缺，与本项目无关）。
// 用法：node -r ./tests/jsdom-shim.js tests/test.js
// 作用：把 'jsdom' 的解析重定向到全局隔离工作区那份，不改 node_modules。
// 把 'jsdom' 解析重定向到全局隔离工作区那份，避免动 node_modules。
const Module = require('module');
const GLOBAL = 'C:/Users/kuang/.workbuddy/binaries/node/workspace/node_modules/jsdom';
const orig = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req === 'jsdom') return orig.call(this, GLOBAL, ...rest);
  return orig.call(this, req, ...rest);
};
