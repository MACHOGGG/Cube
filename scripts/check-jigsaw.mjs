/**
 * 拼图（主菜单《更多游戏》那一栏，public/jigsaw/index.html ＋ src/ui/moreGames.ts）。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8823 dist &
 *   node scripts/check-jigsaw.mjs http://localhost:8823/
 *
 * 拼图是另一个会话做好、照《交接说明：拼图游戏接入 play-slides.com》交过来的一张静态页。说明里写死了两条，这道门
 * 就是为它们建的：
 *
 *   · **玩法、规则、拼图片形状和判定一律不改**（3.4：EDGES、mate、edgeAt、fits、check、内嵌的 25 张形状图 IMG、PAL
 *     每套的颜色数）。接入时能动的只有外观、界面文字的语言、接入网站要的那几样。所以第 ① 节不逐个函数比：把页面里
 *     「界面文字」那一段拿掉、把那五处换过的字句换回原样，剩下的整段脚本要和交来的那一份**逐字节相同**（SHA-256 记在
 *     下面）。哪天有人「顺手」改了一个判定、一个数，这一节当场红，不用等到有人拼不上才发现。
 *   · **第八节的验收清单**：入口看得到、点得进；两种模式都开得了、回得了首页；每局随机转角和配色、两局不一样；放
 *     不进的格子闪红；单片拖、多选整组拖、不合规整组退回；照 5.5 的解拼完出「拼图完成」和烟花；手机上没有横向滚动；
 *     控制台没有报错。第 ③–⑨ 节一条一条量。真机（iPhone Safari、Android Chrome）那一条量不了，见 CLAUDE.md。
 *
 * 另外几样是接入这一头自己定的（理由在 src/ui/moreGames.ts 和页面开头那段注释）：网址 /jigsaw/、第 5 步才出现、跟
 * 网站的语言和明暗、不从 Google 拉字体、老浏览器的颜色垫底。第 ①② 节守着。
 */
import { chromium } from 'playwright';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { UNLOCK_ALL } from './lib/unlockAll.mjs';

const BASE = (process.argv[2] || 'http://localhost:8823/').replace(/\/?$/, '/');
let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};
const sha = (s) => createHash('sha256').update(s).digest('hex');

// ── ① 交来的脚本一个字没动（静态，不开浏览器）──────────────────────────────────────────────
/**
 * 交来那份 index.html（205,163 字节，SHA-256 86f61d43…a184）里唯一那段 <script> 的内容（<script> 和 </script> 之间，
 * 原样）。
 */
const ORIG_SCRIPT_SHA = '9a53215ef56b0b1180ba92b4e23c26e12c520f3b3f35898a1f29a6c934265436';
const ORIG_SCRIPT_LEN = 197232;
/** 换过的那五处：[交来的原文, 现在页面里的样子]。前四处是仅有的四句界面文字，第五处是烟花第一发的颜色。 */
const SUBS = [
  ["$('gt').textContent=S.n===3?'9 片':'16 片';", "$('gt').textContent=S.n===3?TXT.m9:TXT.m16;"],
  ["$('say').textContent='这里放不下';", "$('say').textContent=TXT.nofit;"],
  ["aria-label=\"第${r+1}行第${c+1}格${p?'，已放置，点击取回':''}\"", "aria-label=\"${TXT.cell(r+1,c+1)}${p?TXT.placed:''}\""],
  ['aria-label="拼图片"', 'aria-label="${TXT.piece}"'],
  ["const cols=['#ec2f14',", "const cols=['#c05b5c',"],
];
const PRE_A = '/* ── slides：界面文字（四种语言）。check-jigsaw 认这两行标记，中间这一段不算「交来的那份脚本」 ── */\n';
const PRE_B = '/* ── slides：界面文字到此为止 ── */\n';

const PAGE = readFileSync(new URL('../public/jigsaw/index.html', import.meta.url), 'utf8');
{
  const i = PAGE.lastIndexOf('<script>');
  const j = PAGE.lastIndexOf('</script>');
  let s = PAGE.slice(i + 8, j);
  const a = s.indexOf(PRE_A);
  const b = s.indexOf(PRE_B);
  check('①a 主脚本里有「界面文字」那一段的两行标记，各一次', a > 0 && b > a && s.indexOf(PRE_A, a + 1) < 0 && s.indexOf(PRE_B, b + 1) < 0);
  if (a > 0 && b > a) s = s.slice(0, a) + s.slice(b + PRE_B.length);
  let subsOk = true;
  for (const [orig, now] of SUBS) {
    const n = s.split(now).length - 1;
    if (n !== 1) {
      subsOk = false;
      console.log(`      这一处应当恰好一次，实际 ${n} 次：${now}`);
    }
    s = s.replace(now, () => orig);
  }
  check('①b 换过的五处各在、各一次', subsOk);
  check(
    '①c 去掉界面文字、换回那五处之后，和交来的脚本逐字节相同（EDGES / mate / edgeAt / fits / check / IMG / PAL / 手势一个字没动）',
    sha(s) === ORIG_SCRIPT_SHA,
    `长度 ${s.length}（应 ${ORIG_SCRIPT_LEN}）`,
  );
}
/** 页面里那几张表（①c 已经保证它们和交来的一字不差，这儿解出来给后面用）。 */
const grab = (name) => JSON.parse(PAGE.match(new RegExp(`const ${name} = (\\{.*?\\});`))[1]);
const EDGES = grab('EDGES');
const PAL = grab('PAL');
const IMG = grab('IMG');
check('①d PAL 两套各 9 / 16 种颜色（数量必须等于片数）', PAL['9'].length === 9 && PAL['16'].length === 16 && new Set(PAL['9']).size === 9 && new Set(PAL['16']).size === 16);
check('①e IMG 内嵌 9 + 16 = 25 张形状图，和 EDGES 的片号一一对上', ['9', '16'].every((k) => Object.keys(IMG[k]).sort().join() === Object.keys(EDGES[k]).sort().join()) && Object.keys(IMG['9']).length + Object.keys(IMG['16']).length === 25);

/** 规则照交接说明 5.2 自己实现一遍（不调页面里那份）——拿它验 5.5 那几张解，也给后面算「哪一格放不进」。 */
const mate = (a, b) => (a === '0' || b === '0' ? a === b : a[0] === '~' || b[0] === '~' ? a === b : a.slice(1) === b.slice(1) && a[0] !== b[0]);
const edgeAt = (key, id, rot, side) => EDGES[key][id][(((side - rot) % 4) + 4) % 4];
/** 一整盘（[片号, 转几次] 按行排）每一对相邻边都吻合吗。 */
function solved(key, n, grid) {
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n;
    const [id, rot] = grid[i];
    if (c + 1 < n) { const [o, or] = grid[i + 1]; if (!mate(edgeAt(key, id, rot, 1), edgeAt(key, o, or, 3))) return false; }
    if (r + 1 < n) { const [o, or] = grid[i + n]; if (!mate(edgeAt(key, id, rot, 2), edgeAt(key, o, or, 0))) return false; }
  }
  return true;
}
const parse = (rows) => rows.trim().split(/\s+/).map((t) => { const [id, r] = t.split(':'); return [id, Number(r)]; });
/** 交接说明 5.5：9 片唯一那一解；16 片的解 1、解 2（解 3、4 只在 01 / 06 / 15 三片上和它们不同）。 */
const SOL9 = parse('A1:0 B1:0 C1:0  A2:0 B2:0 C2:0  A3:0 B3:0 C3:0');
const SOL16_1 = parse('01:3 11:0 03:0 16:0  06:2 15:0 08:1 07:0  14:1 04:2 12:3 02:1  09:2 13:2 05:2 10:1');
const SOL16_2 = parse('09:3 14:2 06:3 15:1  13:3 04:3 01:0 11:1  05:3 12:0 08:2 03:1  10:2 02:2 07:1 16:1');
check('①f 交接说明 5.5 那几张解按 5.2 的规则确实都成立（门自己的表没抄错）', solved('9', 3, SOL9) && solved('16', 4, SOL16_1) && solved('16', 4, SOL16_2));

// ── ② 页面本身：不往外拉东西、老浏览器垫底、和 dist 里那一份相同 ──────────────────────────
check('②a claude:search 那一行 meta 删了', !/<meta\s+name="claude:search"/.test(PAGE));
check('②b 一个外部地址都不连（没有 Google Fonts，隐私政策写着不点接受就不往 Google 发任何东西）', !/https?:\/\//.test(PAGE.replace(/<!--[\s\S]*?-->/g, '').replace(/xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g, '')));
{
  // 注释先剥掉：页面里那段注释本身就写着「原版的 light-dark() 为什么拿掉了」。
  const css = PAGE.slice(PAGE.indexOf('<style>'), PAGE.indexOf('</style>')).replace(/\/\*[\s\S]*?\*\//g, '');
  // 和 check-css-fallbacks 同一条规矩：自定义属性里写新函数，不认它的浏览器整个变量作废（底色就没了）。
  const young = /\b(color-mix|color|oklch|oklab|lab|lch|light-dark)\s*\(/;
  const badVars = [...css.matchAll(/(--[A-Za-z0-9_-]+)\s*:\s*([^;{}]+)/g)].filter((m) => young.test(m[2])).map((m) => m[1]);
  check('②c 自定义属性里没有 light-dark() / color-mix() 这类新函数', badVars.length === 0, badVars.join(' '));
  check('②d 没有 light-dark()', !/light-dark\s*\(/.test(css));
  // 普通属性上的 color-mix：同一条规则里它前面得先有一行同名属性的老写法。
  const mixNoFb = [...css.matchAll(/([a-z-]+):color-mix\(/g)].filter((m) => !css.slice(Math.max(0, m.index - 120), m.index).includes(`${m[1]}:var(--`)).length;
  check('②e 每一处 color-mix() 前面都垫着一行普通色值', mixNoFb === 0, `没垫的 ${mixNoFb} 处`);
  const bf = (css.match(/(?<!-webkit-)backdrop-filter:/g) || []).length;
  const wbf = (css.match(/-webkit-backdrop-filter:/g) || []).length;
  check('②f backdrop-filter 每一处都配了 -webkit- 那一份（Safari 18 以前只认带前缀的）', bf > 0 && bf === wbf, `${bf} / ${wbf}`);
}
{
  const dist = new URL('../dist/jigsaw/index.html', import.meta.url);
  check('②g dist/jigsaw/index.html 和 public 里那一份逐字节相同（vite 原样拷过去）', existsSync(dist) && readFileSync(dist, 'utf8') === PAGE, existsSync(dist) ? '' : '没有 dist：先 npm run build');
}

// ── 浏览器 ────────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const errs = [];
/** 每一页都盯着：页面脚本错误、控制台 error（验收第 8 条）。 */
function watch(page, tag) {
  page.on('pageerror', (e) => errs.push(`${tag}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag} console: ${m.text()}`); });
  return page;
}
/** 一个铺好本机存档的上下文。`ls` 只在这个上下文里头一次载入时铺（之后跳页、回首页都不再清）。 */
async function context(opts, ls) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...opts });
  await ctx.addInitScript((kv) => {
    if (sessionStorage.getItem('gate_primed') === '1') return;
    sessionStorage.setItem('gate_primed', '1');
    localStorage.clear();
    for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
  }, ls);
  return ctx;
}
const MENU = { slides_lang: 'zhHans', slides_intro_seen: '1' };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1280, height: 800 } };

// ── ③ 主菜单上的入口（验收 1）─────────────────────────────────────────────────────────
{
  // 手机鱼眼轴：最后一站、单独一张、居中；卡底下写「更多游戏」，读屏念「更多游戏：拼图」；点下去整页跳到 /jigsaw/。
  const ctx = await context(PHONE, { ...MENU, ...UNLOCK_ALL });
  const p = watch(await ctx.newPage(), '主菜单·手机');
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  const cards = await p.$$eval('.mode-axis [data-card]', (els) => els.map((e) => e.dataset.card));
  check('③a 手机：轴上最后一张是《更多游戏》（第 5 步 14 张）', cards.length === 14 && cards.at(-1) === 'jigsaw', `${cards.length} · 最后 ${cards.at(-1)}`);
  const info = await p.$eval('[data-card="jigsaw"]', (b) => ({
    solo: b.classList.contains('axis-col--solo'),
    tag: b.querySelector('.home-icon-tag')?.textContent,
    aria: b.getAttribute('aria-label'),
    svg: !!b.querySelector('.home-icon-art svg path'),
  }));
  check('③b 手机：单独一排、居中（axis-col--solo）', info.solo);
  check('③c 卡底下写「更多游戏」、读屏念「更多游戏：拼图」、图在', info.tag === '更多游戏' && info.aria === '更多游戏：拼图' && info.svg, JSON.stringify(info));
  await p.focus('[data-card="jigsaw"]');
  await p.waitForTimeout(800);
  const box = await p.$eval('[data-card="jigsaw"] .home-icon-art', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: r.top, bottom: r.bottom }; });
  const dock = await p.$eval('.home-nav-dock', (e) => e.getBoundingClientRect().top);
  check('③d 手机：轴停到它那一站时整张图在屏幕里、不压底排', box.top >= 0 && box.bottom <= dock, `图 ${Math.round(box.top)}–${Math.round(box.bottom)}，底排 ${Math.round(dock)}`);
  await Promise.all([p.waitForURL(/\/jigsaw\/$/, { timeout: 10000 }).catch(() => {}), p.touchscreen.tap(box.x, box.y)]);
  check('③e 手机：点它整页跳到 /jigsaw/', new URL(p.url()).pathname === '/jigsaw/', p.url());
  await ctx.close();
}
{
  // 电脑：第三排（四副布局）的末尾，和那几张一样大，前面多隔一道缝；整页仍然一屏放得下、不压底排。
  const ctx = await context({ viewport: { width: 1440, height: 900 } }, { ...MENU, ...UNLOCK_ALL });
  const p = watch(await ctx.newPage(), '主菜单·电脑');
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('[data-card="jigsaw"]', { timeout: 20000 });
  await p.waitForTimeout(400);
  const m = await p.evaluate(() => {
    const row = document.querySelector('[data-card="jigsaw"]').parentElement;
    const kids = [...row.children].map((e) => ({ card: e.dataset.card, r: e.getBoundingClientRect() }));
    const dock = document.querySelector('.home-nav-dock').getBoundingClientRect().top;
    return {
      cards: kids.map((k) => k.card),
      widths: kids.map((k) => Math.round(k.r.width)),
      gaps: kids.slice(1).map((k, i) => Math.round(k.r.left - kids[i].r.right)),
      bottom: Math.round(kids.at(-1).r.bottom),
      dock: Math.round(dock),
      scroll: [document.documentElement.scrollWidth, document.documentElement.clientWidth, document.documentElement.scrollHeight, innerHeight],
    };
  });
  check('③f 电脑：排在四副布局那一排的最后', m.cards.join() === 'squareDiamond,circleHex,circleSeven,triangleBig,jigsaw', m.cards.join());
  check('③g 电脑：和那四张一样大', new Set(m.widths).size === 1, m.widths.join());
  check('③h 电脑：它前面那道缝比布局之间的缝宽（看得出是另一栏）', m.gaps.at(-1) > Math.max(...m.gaps.slice(0, -1)) + 8, m.gaps.join());
  check('③i 电脑：整页一屏放得下、它不压底排、没有横向滚动', m.bottom <= m.dock && m.scroll[0] <= m.scroll[1] && m.scroll[2] <= m.scroll[3], JSON.stringify(m));
  await Promise.all([p.waitForURL(/\/jigsaw\/$/, { timeout: 10000 }).catch(() => {}), p.click('[data-card="jigsaw"]')]);
  check('③j 电脑：点它整页跳到 /jigsaw/', new URL(p.url()).pathname === '/jigsaw/', p.url());
  await ctx.close();
}
{
  // 第 4 步还没有它；第 4 步升到第 5 步那一次，它跟着四副布局一起浮出来，读屏那一句也念到它。
  const s4 = { ...UNLOCK_ALL, slides_played_stage: '4', slides_played_stage_shown: '4' };
  delete s4.slides_played_tier4;
  for (const [tag, opts] of [['手机', PHONE], ['电脑', DESK]]) {
    const ctx = await context(opts, { ...MENU, ...s4 });
    const p = watch(await ctx.newPage(), `第4步·${tag}`);
    await p.goto(BASE, { waitUntil: 'load' });
    await p.waitForSelector('[data-card="puzzle"]', { timeout: 20000 });
    check(`③k 第 4 步（${tag}）：还没有《更多游戏》`, (await p.$$('[data-card="jigsaw"]')).length === 0);
    await ctx.close();
  }
  const ctx = await context(PHONE, { ...MENU, ...UNLOCK_ALL, slides_played_stage_shown: '4' });
  const p = watch(await ctx.newPage(), '第4→5步');
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('[data-card="jigsaw"]', { timeout: 20000 });
  await p.waitForTimeout(300);
  const arrive = await p.$eval('[data-card="jigsaw"]', (b) => b.classList.contains('home-icon-btn--arrive'));
  const said = await p.$eval('.home-page [role="status"]', (e) => e.textContent).catch(() => '');
  check('③l 升到第 5 步那一次：它跟着浮出来，读屏那一句念到「更多游戏」', arrive && said.includes('更多游戏'), said);
  await ctx.close();
}

// ── ④ 拼图那一页：语言、明暗、回首页（验收 2）──────────────────────────────────────────
const JIG = BASE + 'jigsaw/';
{
  const WANT = {
    zhHans: { lang: 'zh-Hans', title: '拼图', m9: '9 片', doc: '拼图 · Slides', pause: '暂停' },
    zhHant: { lang: 'zh-Hant', title: '拼圖', m9: '9 片', doc: '拼圖 · Slides', pause: '暫停' },
    en: { lang: 'en', title: 'Jigsaw', m9: '9 pieces', doc: 'Jigsaw · Slides', pause: 'Pause' },
    fr: { lang: 'fr', title: 'Puzzle', m9: '9 pi\u00e8ces', doc: 'Puzzle · Slides', pause: 'Pause' },
  };
  for (const [lang, w] of Object.entries(WANT)) {
    const ctx = await context(DESK, { slides_lang: lang });
    const p = watch(await ctx.newPage(), `拼图·${lang}`);
    await p.goto(JIG, { waitUntil: 'load' });
    const got = await p.evaluate(() => ({
      lang: document.documentElement.lang,
      title: document.querySelector('h1').textContent,
      m9: document.querySelector('#m9 b').textContent,
      doc: document.title,
      pause: document.querySelector('#pause').getAttribute('aria-label'),
    }));
    check(`④a ${lang}：跟着网站那把 slides_lang 走（标题、模式名、读屏、<html lang>）`, JSON.stringify(got) === JSON.stringify(w), JSON.stringify(got));
    await ctx.close();
  }
  // 没存过语言：照浏览器猜，和网站 detectLang 同一套（zh-TW → 繁体）。
  const ctx = await context({ ...DESK, locale: 'zh-TW' }, {});
  const p = watch(await ctx.newPage(), '拼图·zh-TW');
  await p.goto(JIG, { waitUntil: 'load' });
  check('④b 没存过语言、浏览器是 zh-TW：用繁体', (await p.textContent('h1')) === '拼圖');
  await ctx.close();
}
{
  for (const [tag, ls, bg] of [['默认', {}, 'rgb(245, 237, 218)'], ['挑了深紫', { slides_theme_paint: 'dark' }, 'rgb(30, 24, 32)']]) {
    const ctx = await context({ ...DESK, colorScheme: tag === '默认' ? 'dark' : 'light' }, { slides_lang: 'zhHans', ...ls });
    const p = watch(await ctx.newPage(), `拼图·${tag}`);
    await p.goto(JIG, { waitUntil: 'load' });
    const got = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(`④c 明暗跟网站：${tag} → ${bg}（不跟系统的深色模式）`, got === bg, got);
    await ctx.close();
  }
}
{
  const ctx = await context(PHONE, { ...MENU, ...UNLOCK_ALL });
  const p = watch(await ctx.newPage(), '回首页');
  await p.goto(JIG, { waitUntil: 'load' });
  const back = await p.$eval('.home-back', (a) => ({ href: a.getAttribute('href'), aria: a.getAttribute('aria-label'), r: a.getBoundingClientRect().toJSON() }));
  check('④d 拼图首页左上角那颗返回键：回 /、读屏念「返回 Slides 首页」、整颗在屏幕里', back.href === '/' && back.aria === '返回 Slides 首页' && back.r.left >= 0 && back.r.top >= 0 && back.r.width >= 44, JSON.stringify(back));
  await Promise.all([p.waitForURL((u) => new URL(u).pathname === '/', { timeout: 10000 }).catch(() => {}), p.tap('.home-back')]);
  await p.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 }).catch(() => {});
  check('④e 点它回到 Slides 主菜单', new URL(p.url()).pathname === '/' && (await p.$$('[data-card="jigsaw"]')).length === 1, p.url());
  await ctx.close();
}

// ── 拼图页里摆一盘用的几个小工具 ────────────────────────────────────────────────────────
/** 屏幕上这一局的样子：拼图区里每一片（片号、转了几次、颜色、次序），棋盘上每一格放的是哪一片。 */
async function readGame(p) {
  return p.evaluate(async () => {
    const colourOf = (src) => new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        c.width = im.naturalWidth; c.height = im.naturalHeight;
        const x = c.getContext('2d');
        x.drawImage(im, 0, 0);
        // 正中那一点永远在方形主体里（交接说明 5.1），是不透明的、正好是上的那个颜色。
        const d = x.getImageData(c.width >> 1, c.height >> 1, 1, 1).data;
        res('#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      };
      im.src = src;
    });
    const tray = [];
    for (const s of document.querySelectorAll('#tray .slot')) {
      const img = s.querySelector('img');
      const deg = Number((img.style.transform.match(/rotate\((-?\d+)deg\)/) || [])[1]);
      tray.push({ id: s.dataset.id, deg, src: img.src, colour: await colourOf(img.src), sel: s.classList.contains('sel') });
    }
    const board = [...document.querySelectorAll('#board img[data-c]')].map((e) => ({ c: Number(e.dataset.c), src: e.src }));
    return { tray, board };
  });
}
const turns = (deg) => ((Math.round(deg / 90) % 4) + 4) % 4;
/** 格子 i 的正中（屏幕坐标）。 */
const cellXY = (p, i) => p.$eval(`#board .hit[data-i="${i}"]`, (b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
/** 拼图区里选中 id，用 R 键转到 rot（顺时针几次，mod 4），再点格子 i。返回点完之后那一格是不是放上了。 */
async function put(p, id, rot, i, how = 'mouse') {
  const slot = `#tray .slot[data-id="${id}"]`;
  if (!(await p.$eval(slot, (s) => s.classList.contains('sel')))) await p.click(slot);
  const deg = await p.$eval(`${slot} img`, (im) => Number((im.style.transform.match(/rotate\((-?\d+)deg\)/) || [])[1]));
  for (let k = (rot - turns(deg) + 4) % 4; k > 0; k--) await p.keyboard.press('r');
  const { x, y } = await cellXY(p, i);
  if (how === 'touch') await p.touchscreen.tap(x, y);
  else await p.mouse.click(x, y);
  await p.waitForTimeout(60);
  return (await p.$$(`#board img[data-c="${i}"]`)).length === 1;
}
/** 鼠标从格子 a 拖到「a 加 (dr 行, dc 列)」那个位置（可以在棋盘外），分几步走。 */
async function drag(p, a, dr, dc) {
  const { x, y, w } = await cellXY(p, a);
  await p.mouse.move(x, y);
  await p.mouse.down();
  for (let k = 1; k <= 6; k++) await p.mouse.move(x + (dc * w * k) / 6, y + (dr * w * k) / 6);
  await p.mouse.up();
  await p.waitForTimeout(450); // 退回那一下 .25s 滑回去、260ms 后重画
}
const occupied = (p) => p.$$eval('#board img[data-c]', (els) => els.map((e) => Number(e.dataset.c)).sort((a, b) => a - b));
const picks = (p) => p.$$eval('#board .pick', (els) => els.length);

// ── ⑤ 开局：两种模式、随机转角 / 配色 / 次序、两局不一样（验收 2、3）────────────────────────
{
  const ctx = await context(DESK, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '开局');
  await p.goto(JIG, { waitUntil: 'load' });
  for (const [btn, key, n] of [['#m9', '9', 3], ['#m16', '16', 4]]) {
    const games = [];
    for (let g = 0; g < 2; g++) {
      await p.click(btn);
      await p.waitForSelector('#game.on #tray .slot');
      games.push(await readGame(p));
      await p.click('#pause');
      await p.click('#quit');
    }
    const [a, b] = games;
    const cells = n * n;
    check(`⑤a ${key} 片：${n}×${n} 个空格、拼图区 ${cells} 片`, a.tray.length === cells && a.board.length === 0 && (await p.$$eval('#board .cell', (e) => e.length)) === cells);
    check(`⑤b ${key} 片：每片转 0 / 90 / 180 / 270°，而且不是全部一个角度`, a.tray.every((t) => [0, 90, 180, 270].includes(t.deg)) && new Set(a.tray.map((t) => t.deg)).size > 1, a.tray.map((t) => t.deg).join(','));
    const pal = [...PAL[key]].sort().join();
    check(`⑤c ${key} 片：这一套颜色每种恰好用一次`, [...a.tray.map((t) => t.colour)].sort().join() === pal && [...b.tray.map((t) => t.colour)].sort().join() === pal, a.tray.map((t) => t.colour).join(' '));
    const colourMap = (g) => g.tray.map((t) => t.id + t.colour).sort().join();
    const rotMap = (g) => g.tray.map((t) => t.id + t.deg).sort().join();
    check(`⑤d ${key} 片：连开两局，形状和颜色的对应变了`, colourMap(a) !== colourMap(b));
    check(`⑤e ${key} 片：连开两局，转角和拼图区的次序也变了`, rotMap(a) !== rotMap(b) && a.tray.map((t) => t.id).join() !== b.tray.map((t) => t.id).join());
  }
  // 拼图区每一行几片（交接说明第四节：可用宽度 < 500 时 3 / 4，否则 5 / 6）。电脑上量 1100 高：layout() 算拼图片多大时
  // 还要顾着「棋盘底下还剩多高」，窗口矮了（例如 1280×844）每片就按高度缩小、一行站得下更多（9 片一行 6、16 片一行 9）
  // ——交来的那一份也是这样（接入时逐个尺寸比过，棋盘、每片大小、一行几片一模一样），不是接入改出来的。
  for (const [vw, vh, n, per] of [[1280, 1100, 3, 5], [1280, 1100, 4, 6], [390, 844, 3, 3], [390, 844, 4, 4]]) {
    await p.setViewportSize({ width: vw, height: vh });
    await p.click(n === 3 ? '#m9' : '#m16');
    await p.waitForSelector('#game.on #tray .slot');
    const tops = await p.$$eval('#tray .slot', (els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    const firstRow = tops.filter((t) => t === tops[0]).length;
    check(`⑤f ${vw}×${vh}、${n * n} 片：拼图区一行 ${per} 片`, firstRow === per, String(firstRow));
    await p.click('#pause');
    await p.click('#quit');
  }
  await ctx.close();
}

// ── ⑥ 放置规则：放不进闪红、照 5.5 的解拼完出「拼图完成」和烟花（验收 4、6）──────────────────
{
  // 这一节要看烟花，所以不开减弱动态效果。
  const ctx = await context({ ...DESK, reducedMotion: 'no-preference' }, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '放置');
  await p.goto(JIG, { waitUntil: 'load' });
  await p.click('#m9');
  await p.waitForSelector('#game.on #tray .slot');
  check('⑥a 选中 A1 转到 0° 放进左上角：放得进', await put(p, 'A1', 0, 0));
  // B1 放在 A1 右边：找一个让 B1 的左边和 A1 的右边（+2）对不上的角度。
  const bad = [0, 1, 2, 3].find((r) => !mate(edgeAt('9', 'A1', 0, 1), edgeAt('9', 'B1', r, 3)));
  const placed = await put(p, 'B1', bad, 1);
  const st = await p.evaluate(() => ({
    no: document.querySelectorAll('#board .cell')[1].classList.contains('no'),
    say: document.querySelector('#say').textContent,
    stillSel: document.querySelector('#tray .slot[data-id="B1"]')?.classList.contains('sel'),
  }));
  check('⑥b 边对不上：放不进、那一格闪红、读屏念「这里放不下」、那片还在手上', !placed && st.no && st.say === '这里放不下' && st.stillSel, `转 ${bad} 次 · ${JSON.stringify(st)}`);
  check('⑥c 转对了就放得进', await put(p, 'B1', 0, 1));
  for (let i = 2; i < 9; i++) await put(p, SOL9[i][0], SOL9[i][1], i);
  await p.waitForTimeout(700);
  const won = await p.evaluate(() => ({
    wv: document.querySelector('#wv').classList.contains('on'),
    h3: document.querySelector('#wv h3').textContent,
    done: document.querySelector('#board').classList.contains('done'),
    tray: document.querySelectorAll('#tray .slot').length,
    fx: (() => {
      const c = document.querySelector('#fx');
      if (!c.width) return 0;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let k = 3; k < d.length; k += 4) if (d[k]) n++;
      return n;
    })(),
  }));
  check('⑥d 9 片照 5.5 拼完：弹出「拼图完成」、虚线格子淡出、拼图区空了', won.wv && won.h3 === '拼图完成' && won.done && won.tray === 0, JSON.stringify(won));
  check('⑥e 同时放烟花（画布上有东西）', won.fx > 50, `${won.fx} 个点`);
  await p.click('#again');
  await p.waitForSelector('#game.on #tray .slot');
  check('⑥f 《再玩一次》：同一个模式重新开一局', (await p.textContent('#gt')) === '9 片' && (await occupied(p)).length === 0 && !(await p.$eval('#wv', (e) => e.classList.contains('on'))));
  await p.click('#pause');
  await p.click('#quit');
  // 16 片：解 1 和解 2 各拼一遍（解 2 是交来那一份原图以外的拼法——S 形边统一之后才成立）。
  for (const [name, sol] of [['解 1', SOL16_1], ['解 2', SOL16_2]]) {
    await p.click('#m16');
    await p.waitForSelector('#game.on #tray .slot');
    let ok = true;
    for (let i = 0; i < 16; i++) ok = (await put(p, sol[i][0], sol[i][1], i)) && ok;
    await p.waitForTimeout(500);
    const w = await p.evaluate(() => document.querySelector('#wv').classList.contains('on') && document.querySelector('#wv h3').textContent);
    check(`⑥g 16 片照 5.5 的${name}拼完：每片都放得进、弹出「拼图完成」`, ok && w === '拼图完成', String(w));
    await p.click('#home2');
  }
  check('⑥h 《返回》回到拼图首页', await p.$eval('#home', (e) => e.classList.contains('on')));
  await ctx.close();
}

// ── ⑦ 拖拽、多选、整组移动、退回、取回、Esc、暂停（验收 5）──────────────────────────────────
{
  const ctx = await context(DESK, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '拖拽');
  await p.goto(JIG, { waitUntil: 'load' });
  await p.click('#m9');
  await p.waitForSelector('#game.on #tray .slot');
  await put(p, 'A1', 0, 0);
  await drag(p, 0, 1, 1);
  check('⑦a 单片拖拽：左上角那片拖到正中', (await occupied(p)).join() === '4');
  await drag(p, 4, -1, -1);
  check('⑦b 再拖回左上角', (await occupied(p)).join() === '0');
  await drag(p, 0, 0, -2);
  check('⑦c 拖到棋盘外：退回原位', (await occupied(p)).join() === '0');
  await put(p, 'B1', 0, 1);
  await p.mouse.click((await cellXY(p, 0)).x, (await cellXY(p, 0)).y, { button: 'right' });
  await p.mouse.click((await cellXY(p, 1)).x, (await cellXY(p, 1)).y, { button: 'right' });
  check('⑦d 右键两片：两片都框上红虚线', (await picks(p)) === 2);
  await drag(p, 0, 1, 0);
  check('⑦e 拖其中一片：整组一起往下挪一行，挪完选择清空', (await occupied(p)).join() === '3,4' && (await picks(p)) === 0, (await occupied(p)).join());
  await p.mouse.click((await cellXY(p, 3)).x, (await cellXY(p, 3)).y, { button: 'right' });
  await p.mouse.click((await cellXY(p, 4)).x, (await cellXY(p, 4)).y, { button: 'right' });
  await drag(p, 4, 0, 2);
  check('⑦f 整组往右挪两格（右边那片出界）：整组退回、选择还在', (await occupied(p)).join() === '3,4' && (await picks(p)) === 2, (await occupied(p)).join());
  await p.keyboard.press('Escape');
  check('⑦g 有多选时按 Esc：先清空选择，不暂停', (await picks(p)) === 0 && !(await p.$eval('#pv', (e) => e.classList.contains('on'))));
  await drag(p, 4, 0, -1);
  check('⑦h 拖到别的拼图片上：退回', (await occupied(p)).join() === '3,4');
  await drag(p, 3, 0, 2);
  const flashed = await p.evaluate(() => document.querySelectorAll('#board .cell')[5].classList.contains('no'));
  check('⑦i 拖到边对不上的空格：退回，那一格闪红', (await occupied(p)).join() === '3,4' && flashed);
  const { x, y } = await cellXY(p, 3);
  await p.mouse.click(x, y);
  await p.waitForTimeout(100);
  const tray = await p.$$eval('#tray .slot', (els) => els.map((e) => e.dataset.id));
  check('⑦j 没有多选时轻点已放好的那片：取回到拼图区最后', (await occupied(p)).join() === '4' && tray.at(-1) === 'A1', tray.join());
  await p.keyboard.press('Escape');
  check('⑦k 没有多选时按 Esc：暂停', await p.$eval('#pv', (e) => e.classList.contains('on')));
  await p.keyboard.press('Escape');
  check('⑦l 再按一次：继续', !(await p.$eval('#pv', (e) => e.classList.contains('on'))));
  await p.click('#pause');
  check('⑦m 右上角暂停键：弹出「已暂停」', (await p.$eval('#pv', (e) => e.classList.contains('on'))) && (await p.textContent('#pv h3')) === '已暂停');
  await p.click('#quit');
  check('⑦n 《退出》回到拼图首页', await p.$eval('#home', (e) => e.classList.contains('on')));
  await ctx.close();
}
{
  // 触屏：长按 450ms 选中、再长按取消；Android 那种「长按途中还冒一个 contextmenu」只算一次（交接说明第九节）。
  const ctx = await context(PHONE, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '长按');
  const cdp = await ctx.newCDPSession(p);
  await p.goto(JIG, { waitUntil: 'load' });
  await p.tap('#m9');
  await p.waitForSelector('#game.on #tray .slot');
  await put(p, 'A1', 0, 0, 'touch');
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const { x, y } = await cellXY(p, 0);
  const longPress = async (androidMenuAt = 0) => {
    await touch('touchStart', x, y);
    if (androidMenuAt) {
      await p.waitForTimeout(androidMenuAt);
      await p.evaluate(([cx, cy]) => document.querySelector('#board').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: cx, clientY: cy })), [x, y]);
      await p.waitForTimeout(Math.max(0, 650 - androidMenuAt));
    } else await p.waitForTimeout(650);
    await touch('touchEnd', x, y);
    await p.waitForTimeout(80);
  };
  await longPress();
  check('⑦o 触屏长按：选中', (await picks(p)) === 1);
  await longPress();
  check('⑦p 再长按一次：取消', (await picks(p)) === 0);
  await longPress(380);
  check('⑦q 长按途中（380ms，计时器之前）冒一个 contextmenu：只选中一次', (await picks(p)) === 1);
  await longPress(600);
  check('⑦r 长按途中（600ms，计时器之后）冒一个 contextmenu：只取消一次', (await picks(p)) === 0);
  check('⑦s 触屏长按、放下都没有把那片拖走', (await occupied(p)).join() === '0');
  await ctx.close();
}

// ── ⑧ 手机、横屏、电脑：没有横向滚动（验收 7）───────────────────────────────────────────────
{
  const SIZES = [[360, 640, true], [390, 844, true], [667, 375, true], [844, 390, true], [1280, 800, false]];
  const bad = [];
  for (const [w, h, mob] of SIZES) {
    for (const lang of ['zhHans', 'fr', 'en']) {
      const ctx = await context({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob }, { slides_lang: lang });
      const p = watch(await ctx.newPage(), `尺寸 ${w}×${h} ${lang}`);
      await p.goto(JIG, { waitUntil: 'load' });
      const over = () => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if ((await over()) > 0) bad.push(`${w}×${h} ${lang} 首页`);
      for (const btn of ['#m9', '#m16']) {
        await p.click(btn);
        await p.waitForSelector('#game.on #tray .slot');
        await p.click('#tray .slot >> nth=0'); // 选中一片：两颗旋转键亮起来，最宽的样子
        if ((await over()) > 0) bad.push(`${w}×${h} ${lang} ${btn}`);
        await p.click('#pause');
        if ((await over()) > 0) bad.push(`${w}×${h} ${lang} ${btn} 暂停`);
        await p.click('#quit');
      }
      await ctx.close();
    }
  }
  check('⑧a 五个尺寸 × 三种语言 × 首页 / 9 片 / 16 片 / 暂停：一处横向滚动都没有', bad.length === 0, bad.join('；'));
}

check('⑨ 以上所有页面：没有脚本错误、控制台没有 error', errs.length === 0, errs.slice(0, 5).join(' | '));

await browser.close();
console.log(fail ? `\n${fail} 条没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
