/**
 * 本机看 Piece、跑门用的小服务器，不用先出 Slides 的包。
 *   node scripts/serve.mjs [端口]   →  http://localhost:8872/piece-test/
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const port = Number(process.argv[2]) || 8872;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  const path = normalize(new URL(req.url, 'http://localhost').pathname);
  // 不带斜杠的 /piece-test 也发首页（Vercel 就是这样），页面自己补上斜杠。
  const file = path === '/piece-privacy' ? 'privacy.html'
    : path === '/piece-test' || path === '/piece-test/' ? 'web/index.html'
      : path.startsWith('/piece-test/') ? join('web', path.slice('/piece-test/'.length)) : null;
  try {
    const body = await readFile(join(root, file));
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, () => console.log(`http://localhost:${port}/piece-test/`));
