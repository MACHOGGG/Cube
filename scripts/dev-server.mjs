/**
 * The built site plus the api/ functions, in one process.
 *
 *   node scripts/dev-server.mjs [port] [dir]
 *
 * `vercel dev` is the real thing; this exists so the multiplayer and redeem
 * flows can be driven end to end — by a browser, or by the Playwright checks
 * — without an account anywhere. It sets ALLOW_MEMORY_STORE, so rooms and
 * codes live in this process's memory and vanish with it. One process means
 * that memory really is shared, which is exactly what a deployment cannot
 * promise and why the store refuses to use it there.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

process.env.ALLOW_MEMORY_STORE = '1';

const port = Number(process.argv[2]) || 8815;
const root = process.argv[3] || 'dist';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

/** The api/ handlers are written against Vercel's res, which has .status(). */
function vercelify(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  return res;
}

const handlers = new Map();
async function handlerFor(name) {
  if (!handlers.has(name)) {
    try {
      handlers.set(name, (await import(`../api/${name}.js`)).default);
    } catch {
      handlers.set(name, null);
    }
  }
  return handlers.get(name);
}

const readBody = (req) =>
  new Promise((resolve) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => resolve(raw));
  });

/**
 * Two known codes, so the redeem and room flows can be driven without
 * minting any. They exist only because the store is the in-memory one; a
 * deployment reaches neither this file nor that store.
 */
const { set } = await import('../api/_store.js');
await set('code:TESTMONTH', { plan: 'month' });
await set('code:TESTYEAR', { plan: 'year' });
// check-bind-race 每跑一轮要花掉三张码，而每张码都是一次性的。给它自己的
// 三张，check-multiplayer 的 TESTMONTH 就不会被它吃掉。
await set('code:TESTHALF', { plan: 'half' });
await set('code:TESTLIFE', { plan: 'life' });
console.log('test redeem codes: TESTMONTH, TESTYEAR, TESTHALF, TESTLIFE');

/**
 * 一个本机用的管理口令，好让 check-passcode-change 那类门能读回账号（发码页
 * 的 list 是唯一看得到 news / createdAt 的地方）。
 *
 * 和上面那几张测试码是同一类东西：这个文件配的是那个内存里的 store，部署上
 * 去的东西既到不了这个文件，也到不了那个 store。真要自己设一个就设，这儿只
 * 在空着的时候兜底。
 *
 * 兜底的这一把要够 32 位（10-11 方案 A-11）：服务器上那把短于 32 位，管理接口一律答 503
 * （api/mint.js 的 adminToken）。原先这儿是 `dev-admin`，那之后本机的发码页就整个开不了了。
 */
if (!process.env.ADMIN_TOKEN) process.env.ADMIN_TOKEN = 'dev-admin-local-only-0123456789abcdef';
console.log('admin token (local only): ' + process.env.ADMIN_TOKEN);

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname.startsWith('/api/')) {
    const name = url.pathname.slice(5).replace(/[^a-z0-9_-]/gi, '');
    const handler = await handlerFor(name);
    if (!handler) {
      res.writeHead(404).end('{"error":"noSuchEndpoint"}');
      return;
    }
    req.body = await readBody(req);
    await handler(req, vercelify(res));
    return;
  }

  // 目录一律发它底下的 index.html：拼图那一页是 dist/jigsaw/index.html，主菜单跳的是 /jigsaw/（Vercel 上 /jigsaw 和
  // /jigsaw/ 都发它）。不照做的话 /jigsaw/ 在本地读到的是个目录、再试 /jigsaw/.html 也没有，门里是 404 而线上是好的。
  // 不带斜杠的 /jigsaw：下面先试 /jigsaw.html，没有再当目录试它底下的 index.html。
  const wanted = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
  const path = join(root, normalize(wanted).replace(/^(\.\.[/\\])+/, ''));
  try {
    const file = await readFile(path);
    res.writeHead(200, { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' });
    res.end(file);
  } catch {
    // 没这个文件，就再试一次 `.html`——Vercel 的 cleanUrls 就是这么把 /terms
    // 发成 terms.html 的（见 vercel.json）。本地不照做的话，那五份法务页在
    // 门里全是 404，而线上是好的：两边不一样，门就白跑了。
    try {
      const alt = await readFile(path + '.html').catch(() => readFile(join(path, 'index.html')));
      res.writeHead(200, { 'Content-Type': TYPES['.html'] });
      res.end(alt);
    } catch {
      res.writeHead(404).end('not found');
    }
  }
}).listen(port, () => console.log(`serving ${root} + api/ on http://localhost:${port}`));
