/**
 * 把 Piece 放进一个网站目录里。Slides 的 `npm run build` 最后调它一次——这是两个游戏在代码上唯一的接头：
 *   <目录>/piece-test/          网页测试版（piece/web/ 原样拷，不锁付费章）
 *   <目录>/piece-privacy.html   隐私政策和法律信息（App Store 商品页上填的网址，别改）
 *   <目录>/jigsaw/index.html    旧网址：自动跳到 /piece-test/
 * 测试版的网址故意不叫 /piece/：隐私页的网址是公开的，照着它一猜就猜到不上锁的那一版了。
 *
 *   node piece/scripts/publish.mjs dist
 */
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
if (!process.argv[2]) throw new Error('要给一个目录：node piece/scripts/publish.mjs dist');
const out = resolve(process.argv[2]);
cpSync(join(root, 'web'), join(out, 'piece-test'), { recursive: true });
cpSync(join(root, 'privacy.html'), join(out, 'piece-privacy.html'));
mkdirSync(join(out, 'jigsaw'), { recursive: true });
writeFileSync(join(out, 'jigsaw/index.html'), `<!doctype html>
<meta charset="utf-8"><meta name="robots" content="noindex"><title>Piece</title>
<script>location.replace('/piece-test/' + location.search + location.hash)</script>
<a href="/piece-test/">Piece</a>
`);
console.log('Piece 放好了：/piece-test/、/piece-privacy、/jigsaw/（跳转）');
