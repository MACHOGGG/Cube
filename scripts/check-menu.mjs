/**
 * 主菜单和它弹出来的那几个选择窗口。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8815 dist
 *   node scripts/check-menu.mjs http://localhost:8815/
 *
 * 三件都是「不会报错，只会长得不对」的那种毛病，所以逐条量：
 *   · 换进来的 SVG 文件带着自己的 width/height，会压过 CSS 的 aspect-ratio，
 *     图标被拉成竖长条、选项散得满屏——放一个新文件进去就可能复发。
 *   · 窗口开着的时候，点在不是选项的地方应该是「我不选了」，不是开一局。
 *   · 从游戏里退回主菜单，位置应该还在刚才那儿。
 */
import { chromium } from 'playwright';
import { unlockAll } from './lib/unlockAll.mjs';

const BASE = process.argv[2] || 'http://localhost:8815/';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await unlockAll(ctx);
await ctx.addInitScript(() => {
  // 最后那一把是「打完过一局」：10-08 方案 3-D-1 起《每日挑战》只给打完过一局的人摆。
  for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle', 'slides_tutorial_seen_triangle', 'slides_played_finished'])
    localStorage.setItem(k, '1');
  localStorage.setItem('slides_lang', 'zhHans');
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log(`  [page error] ${e.message}`));
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('.home-icon-btn', { timeout: 20000 });
await page.waitForTimeout(400);

// ---- 1. 尺寸由 CSS 定的那些图标，自己不许带 width/height -------------------
//
// 只查这几处的直接子 svg：它们的 CSS 只写了宽 + aspect-ratio，高度是算出来
// 的，所以文件上多一个 height 属性就会把比例顶掉。天才招牌不在此列——它的
// svg 宽高由 .genius-logo svg 那条 CSS 接管，文件上的属性压根轮不上。
const SIZED_BY_CSS = '.home-icon-art > svg, .center-pick-opt > svg, .start-mark > svg, .start-mark-art > svg';
const sized = await page.$$eval(SIZED_BY_CSS, (els) =>
  els.filter((e) => e.hasAttribute('width') || e.hasAttribute('height'))
     .map((e) => e.getAttribute('width') + '×' + e.getAttribute('height')),
);
check('图标的尺寸交给 CSS，SVG 自己不带 width/height', sized.length === 0, sized.join(', '));

// ---- 1b. 每颗图标都得真的画出东西来 ---------------------------------------
//
// 「图标一片空白」是不会报错的：文件在、元素在、尺寸也对，就是什么都没画。
// 基础方块那颗就这么消失过——设计软件把颜色导成了 color(display-p3 …)，旧
// 浏览器不认这个函数，而 SVG 的 fill 是表现属性，值非法时整条作废、去继承
// 父层，导出的文件父层恰好写着 fill="none"。刷新也没用，因为不是没加载。
//
// 所以不查「文件在不在」，查「有没有一块地方真的上了色」：每颗图标里至少要
// 有一个既不是 none 也不是全透明的填充或描边。顺带禁掉 color(…) 本身——
// customIcons.ts 会把 display-p3 换成十六进制，这条就是那道换算的哨兵。
const blank = await page.$$eval('.home-icon-btn', (btns) =>
  btns
    .map((btn) => {
      const painted = [...btn.querySelectorAll('rect, circle, path, polygon, ellipse, line')].some((el) => {
        const cs = getComputedStyle(el);
        const has = (v) => v && v !== 'none' && !/rgba\(0,\s*0,\s*0,\s*0\)/.test(v);
        return has(cs.fill) || has(cs.stroke);
      });
      const raw = /color\(/.test(btn.innerHTML);
      return painted && !raw ? null : `${btn.getAttribute('aria-label')}${raw ? '(还有 color() 没换)' : '(全空)'}`;
    })
    .filter(Boolean),
);
check('主菜单每颗图标都真的画出了东西', blank.length === 0, blank.join(' / '));

// ---- 2. 计时：一整页，两张图 + 一句「方块 100 秒 · 小球 60 秒」（10-31 方案推14 Z-B05；原先「100s 挑战」）--------
//
// 2026-09 之前这儿是一个居中的挑选窗（沙漏飞到屏幕中间、落定时裂成几只），量的
// 是 `.center-pick-opt`。玩家定了改成一整页，和《无限反转》《老虎机模式》同一
// 套，那段动效不再保留——所以这一节整节重写，量的是那一整页。
//
// 两张图不是三张：三角那副基础棋盘 2026-09 删了（《侵蚀阶梯》v1.2 PR-6），基础
// 玩法就剩方块和小球，menu.ts 的 SHAPES 是同一个事实。
await page.$$eval('.home-icon-btn--timed', (els) => els[0].click());
await page.waitForSelector('.timed-page', { timeout: 8000 });
await page.waitForTimeout(700); // 等换屏那一拍走完
const timed = await page.evaluate(() => {
  const opts = [...document.querySelectorAll('.timed-page .slot-pick-opt')].map((e) => {
    const r = e.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left + r.width / 2) };
  });
  const tag = document.querySelector('.timed-page .slot-tagline');
  const row = document.querySelector('.timed-page .slot-pick-row');
  const rr = row?.getBoundingClientRect();
  const tr = tag?.getBoundingClientRect();
  return {
    opts,
    mid: Math.round(document.documentElement.clientWidth / 2),
    rowMid: rr ? Math.round(rr.left + rr.width / 2) : null,
    tagText: tag?.textContent.trim() || '',
    tagLines: tr && tag ? Math.round(tr.height / parseFloat(getComputedStyle(tag).fontSize)) : 0,
    tagBelowRow: tr && rr ? Math.round(tr.top - rr.bottom) : null,
    // 第 18 推起底下那颗是全站统一的《退出》（.page-exit），不再是 .start-act。
    acts: document.querySelectorAll('.timed-page .page-exit').length,
    nav: getComputedStyle(document.querySelector('.home-nav')).display,
    lock: document.querySelectorAll('.timed-page .slot-pick-lock').length,
    wide: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  };
});
check('计时是一整页，两张图', timed.opts.length === 2, `${timed.opts.length} 张`);
check('两张一样宽，整排左右居中',
  timed.opts.every((o) => o.w === timed.opts[0].w) && Math.abs(timed.rowMid - timed.mid) <= 1,
  JSON.stringify(timed.opts) + ` 行中 ${timed.rowMid} / 屏中 ${timed.mid}`);
check('图底下那句是「方块 100 秒 · 小球 60 秒」', timed.tagText === '方块 100 秒 · 小球 60 秒', timed.tagText);
check('那一句在图正下方、不折行', timed.tagBelowRow > 0 && timed.tagLines <= 1,
  `底下 ${timed.tagBelowRow}px · ${timed.tagLines} 行`);
// 计时是免费的（主菜单上它走 iconButton，不是 geniusCard），所以这一页不该有锁。
check('这一页没有锁（计时不是天才特供）', timed.lock === 0, `${timed.lock} 枚`);
check('底下只有一颗键', timed.acts === 1, `${timed.acts} 颗`);
check('这一屏不留底排导航', timed.nav === 'none', timed.nav);
check('整页不横向溢出', !timed.wide);

// ---- 3. 按《退出》回主菜单 -------------------------------------------------
//
// 从前这儿量的是「点空白处窗口关掉」——整页上没有「窗外」这个东西，改成量那颗
// 《退出》。
await page.click('.timed-page .page-exit');
await page.waitForTimeout(700);
const afterTap = await page.evaluate(() => ({
  page: !!document.querySelector('.timed-page'),
  menu: !!document.querySelector('.home-page'),
  game: !!document.querySelector('.app--game'),
  dimmed: !!document.querySelector('.home-dimmed'),
}));
check('按《退出》回到主菜单', afterTap.page === false && afterTap.menu === true, JSON.stringify(afterTap));
check('而且没有顺手开起一局来', afterTap.game === false);
check('背景的淡化也一并撤掉', afterTap.dimmed === false);

// ---- 4. 主菜单记得刚才翻到哪儿了 -------------------------------------------
await page.evaluate(() => window.scrollTo(0, 420));
await page.waitForTimeout(300);
const before = await page.evaluate(() => window.scrollY);
// 跳过最上面那张《每日挑战》（第 19 推）：这儿按下标点的是玩法卡，下标从方块数起。
await page.$$eval('.home-icon-btn:not(.home-icon-btn--daily)', (els) => els[0].click());
await page.waitForSelector('#startOverlay.show', { timeout: 15000 });
await page.waitForTimeout(250);
await page.click('#startBackBtn');
await page.waitForSelector('.home-page', { timeout: 8000 });
await page.waitForTimeout(600);
const after = await page.evaluate(() => window.scrollY);
check('从一局里退出来，主菜单还停在刚才那儿', Math.abs(after - before) <= 4, `${before} → ${after}`);

// ---- 5. 锁着的玩法：锁在正当中，没有天才招牌，点了出登录窗 -----------------
//
// 10-31 方案推12 起天才层取消：第 5 步没登录的人在主菜单上看见四张锁着的卡（更多布局那四副）——老虎机、无限反转、
// 步步为营不再锁。锁要正正地压在图形中心、四把一样大；原先右下角那块天才招牌（.center-pick-genius）撤了。点一张锁着
// 的卡开的是登录窗（#authMailForm，ui/subscribe.ts）。卡片的大小随屏幕变——手机竖着两列、横过来是电脑那套版式但一张
// 只剩 96px、电脑上二百多——三种都量一遍。
async function lockedCards(width, height) {
  const c = await browser.newContext({ viewport: { width, height } });
  await unlockAll(c);
  await c.addInitScript(() => {
    // 最后那一把是「打完过一局」：10-08 方案 3-D-1 起《每日挑战》只给打完过一局的人摆。
    for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle', 'slides_tutorial_seen_triangle', 'slides_played_finished'])
      localStorage.setItem(k, '1');
    localStorage.setItem('slides_lang', 'zhHans');
  });
  const p = await c.newPage();
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('.home-icon-btn--locked', { timeout: 20000 });
  await p.waitForTimeout(400);
  /*
   * 手机竖屏的主菜单是那条鱼眼轴（.mode-axis），卡是它的**直接子元素**——炸弹那
   * 张卡里还嵌着一块缩图，里面九颗小片也顶着 .home-icon-btn（是画不是控件），
   * 用后代选择器会把它们一起数进来。宽屏那一路还是一排一排的，照旧全取。
   *
   * （带子那一版内容摆了两份、第二份是克隆，所以这儿曾经要挑「真身那一份」。
   * 换回轴之后没有克隆了，那一段连同 .marquee-copy 一起撤掉。）
   */
  const sel = (await p.$('.mode-axis'))
    ? '.mode-axis > .home-icon-btn--locked'
    : '.home-icon-btn--locked';
  const cards = await p.$$eval(sel, (btns) =>
    btns.map((b) => {
      const box = (el) => {
        const q = el.getBoundingClientRect();
        return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height };
      };
      // 量的是「图」那一格，不是整张卡：窄屏上卡底下还有一行小字，卡的正中
      // 早就不是图的正中了，锁该对齐的是图。
      const card = box(b.querySelector('.home-icon-art') ?? b);
      const lock = box(b.querySelector('.center-pick-lock'));
      const lockEl = b.querySelector('.center-pick-lock');
      return {
        name: (b.getAttribute('aria-label') || '').split(' ·')[0],
        card: `${Math.round(card.w)}×${Math.round(card.h)}`,
        // 锁的大小量的是**版面盒子**（offsetWidth/Height），不是屏幕上的矩形。
        // 竖屏的主菜单是那条鱼眼轴，卡片按「离焦点多远」被 scale 过——同一把
        // 34px 的锁，在焦点旁边那张上量出来是 39，隔两张是 35。那不是锁变大了，
        // 是整张卡被放大了，而 getBoundingClientRect 算的是变换之后的数。
        // 版面盒子不吃 transform，三种排法下都是同一个数。
        lock: `${Math.round(lockEl.offsetWidth)}×${Math.round(lockEl.offsetHeight)}`,
        off: [
          Math.round(lock.l + lock.w / 2 - card.l - card.w / 2),
          Math.round(lock.t + lock.h / 2 - card.t - card.h / 2),
        ],
        genius: !!b.querySelector('.center-pick-genius'),
      };
    }),
  );
  // 点一张锁着的卡：开的是登录窗。画过的这一步没有新卡要演（shown = stage）。
  const extra = await p.evaluate(() => ({
    arrive: document.querySelectorAll('.home-icon-btn--arrive').length,
  }));
  await p.$eval(sel, (e) => e.click());
  extra.auth = await p.waitForSelector('#authMailForm', { timeout: 8000 }).then(() => true).catch(() => false);
  await c.close();
  return Object.assign(cards, { extra });
}
/**
 * 主菜单上摆了些什么、什么次序。
 *
 * 两种排法，所以两条路：
 *  · **宽屏**（电脑、手机横屏）还是一排一排的 `.home-row`，返回二维。
 *  · **手机竖屏** 是那条鱼眼轴（`.mode-axis`，见 ui/modeAxis.ts）——没有「排」这
 *    回事，十四张卡是一条链，返回一维。
 *
 * 这道门原先只认 `.home-row`：轴上线之后，竖屏那一轮在这儿等 20 秒然后抛异常，
 * **后面十几条一条都没跑**（而整个进程还是 exit 0，看着像跑完了）。所以这儿两
 * 条路都写死，找不到就红，不写成「找不到就跳过」。
 */
async function menuOrder(width, height) {
  const c = await browser.newContext({ viewport: { width, height } });
  await unlockAll(c);
  await c.addInitScript(() => {
    // 最后那一把是「打完过一局」：10-08 方案 3-D-1 起《每日挑战》只给打完过一局的人摆。
    for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle', 'slides_tutorial_seen_triangle', 'slides_played_finished'])
      localStorage.setItem(k, '1');
    localStorage.setItem('slides_lang', 'zhHans');
  });
  const p = await c.newPage();
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('.home-row .home-icon-btn, .mode-axis .home-icon-btn', { timeout: 20000 });
  await p.waitForTimeout(300);
  const out = await p.evaluate(() => {
    // 《每日挑战》那张（第 19 推）的读屏名带着日期（「每日挑战，10 月 3 日」），天天变，按类名认。
    const name = (e) =>
      e.classList.contains('home-icon-btn--daily') ? '每日挑战' : (e.getAttribute('aria-label') || '').split(' ·')[0];
    const rows = [...document.querySelectorAll('.home-row')];
    if (rows.length) return { kind: 'rows', items: rows.map((r) => [...r.children].map(name)) };
    // 轴上只取**直接子元素**里的卡：两条点点轴（.axis-rail）、分界线、《我会玩》
    // 都挂在同一个容器上，炸弹那张卡里还嵌着一块缩图（里面九颗小片也顶着
    // .home-icon-btn，是画不是控件）。
    const axis = document.querySelector('.mode-axis');
    return {
      kind: 'axis',
      items: [...(axis?.children ?? [])].filter((e) => e.classList.contains('home-icon-btn')).map(name),
    };
  });
  await c.close();
  return out;
}

/** 主菜单上每张图标有多宽——用来核对「十四张一样大」。 */
async function cardWidths(width, height) {
  const c = await browser.newContext({ viewport: { width, height } });
  await unlockAll(c);
  await c.addInitScript(() => {
    // 最后那一把是「打完过一局」：10-08 方案 3-D-1 起《每日挑战》只给打完过一局的人摆。
    for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle', 'slides_tutorial_seen_triangle', 'slides_played_finished'])
      localStorage.setItem(k, '1');
    localStorage.setItem('slides_lang', 'zhHans');
  });
  const p = await c.newPage();
  await p.goto(BASE, { waitUntil: 'load' });
  await p.waitForSelector('.home-row .home-icon-btn', { timeout: 20000 });
  await p.waitForTimeout(300);
  const out = await p.$$eval('.home-row > *', (els) => els.map((e) => Math.round(e.getBoundingClientRect().width)));
  await c.close();
  return out;
}

for (const [w, h, label] of [[390, 844, '手机竖屏'], [844, 390, '手机横屏'], [1280, 800, '电脑']]) {
  const cards = await lockedCards(w, h);
  const brief = cards.map((c) => `${c.name} 卡${c.card} 锁${c.lock}@${c.off.join(',')}`).join(' / ');
  /*
   * 锁着的四张：更多布局那四副（菱形方块、六边形小球、菱形小球、六边形三角），没登录才锁（10-31 方案推12：老虎机、
   * 无限反转、步步为营原先也锁着，天才层取消之后不锁了）。按名字比，不只比张数：张数对、锁错了人，屏幕上看着一样。
   */
  const LOCKED = ['菱形方块', '六边形小球', '菱形小球', '六边形三角'];
  const names = cards.map((c) => c.name);
  check(`${label}：四张锁着的卡都在，就是这四张`,
    cards.length === LOCKED.length && LOCKED.every((n) => names.includes(n)), brief);
  // 玩家点名的顺序，宽屏三排、窄屏几排——同一条链，断在不同的地方。
  const wide = w >= 720 || (w > h && w >= 560);
  const got = await menuOrder(w, h);
  // 《每日挑战》（第 19 推）：窄屏是轴上的第一站；宽屏从前是最上面单独一排，10-09 补充方案 7-12 起并
  // 进基础那一排的最左边（三张同尺寸、等距、整排居中，见 check-daily ⑥）——宽屏又是三排。
  const WANT = wide
    ? [
        // 基础只剩两张（三角那一副删了），左边加上每日挑战。第二排还是六张，所以 --home-card-cap
        // 那道公式的除数一个字没动。
        ['每日挑战', '经典方块', '经典小球'],
        ['计时挑战', '基础炸弹', '多人游玩', '老虎机模式', '无限反转', '步步为营'],
        // 《更多布局》四张：三角那一栏只剩六边蜂窝（大三角）一张。
        // ⚠️ 这一条同时守着一个真出过的 bug：《更多布局》那一圈要走三族
        // （menu.ts 的 LAYOUT_SHAPES），走两族的话大三角会凭空消失，而且不报错。
        // 最后是《更多游戏》（拼图，2026-12，ui/moreGames.ts）：另一款游戏，跟在这一排四副布局后面、前面多隔一道缝（缝宽
        // 由 check-jigsaw ③h 量）。读屏名是「更多游戏：拼图」，没有 ` · `，切出来就是全名。
        ['菱形方块', '六边形小球', '菱形小球', '六边形三角', '更多游戏：拼图'],
      ]
    : [
        // 窄屏：一排两张摆完为止。最后两排是《更多布局》那四副，挨在一起（10-08 方案 3-D-2：
        // 「squareDiamond、circleHex 移到倒数第 4、第 3，与其他更多布局放一起」）。从前菱形方
        // 块、六边圆球不要天才，跟在炸弹后面；七色圆球、大三角跟老虎机那三张一起收在最后——同
        // 一组棋盘被拆在两处。
        ['每日挑战'],
        ['经典方块', '经典小球'],
        ['多人游玩', '计时挑战'],
        ['基础炸弹', '老虎机模式'],
        ['无限反转', '步步为营'],
        ['菱形方块', '六边形小球'],
        ['菱形小球', '六边形三角'],
        // 轴上最后一站：《更多游戏》单独一张、居中（和最上面每日挑战那站对称）。
        ['更多游戏：拼图'],
      ];
  if (got.kind === 'rows') {
    const rows = got.items;
    check(`${label}：${WANT.length} 排，各 ${WANT.map((r) => r.length).join(' / ')} 张`,
      rows.length === WANT.length && rows.every((r, i) => r.length === WANT[i].length),
      rows.map((r) => r.length).join(' / '));
    check(`${label}：每一排的顺序都对`,
      JSON.stringify(rows) === JSON.stringify(WANT),
      rows.map((r) => r.join(' · ')).join('  |  '));
    // 十二张一样大：张数少的那几排不能因为人少就长得比别人大。
    // ⚠️ 宽屏第二排是六张（menu.ts 的 WIDE_PER_ROW），这一条是 --home-card-cap
    // 那道公式的岗哨：公式里少了「一排站得下几张」那一项，第二排的六张就会被挤
    // 得比别的排窄，这里立刻红。
    const sizes = await cardWidths(w, h);
    const span = Math.max(...sizes) - Math.min(...sizes);
    check(`${label}：${WANT.flat().length} 张图标一样大`, span <= 2,
      `${Math.min(...sizes)}–${Math.max(...sizes)}px`);
  } else {
    // 轴上没有「排」，只有一条链。摆的次序还是窄屏那一条（玩家点名的顺序），
    // 所以把 WANT 摊平了比——次序要是散了，这儿立刻红。
    //
    // 不在这儿量「每张一样大」：轴上的卡是被鱼眼缩放过的，本来就不一样大。
    // 「每一站等高、相邻两张不相撞」由 check-mode-axis 逐条量，那是它的活。
    const want = WANT.flat();
    check(`${label}：轴上 ${want.length} 站`, got.items.length === want.length, `${got.items.length} 张`);
    check(`${label}：轴上的次序就是窄屏那一条链`,
      JSON.stringify(got.items) === JSON.stringify(want),
      got.items.join(' · '));
  }
  check(`${label}：锁都在图形正当中`, cards.every((c) => Math.abs(c.off[0]) <= 1 && Math.abs(c.off[1]) <= 1));
  check(`${label}：四把锁一样大（34×34）`, cards.every((c) => c.lock === '34×34'));
  check(`${label}：没有天才招牌（.center-pick-genius）`, cards.every((c) => !c.genius));
  check(`${label}：点锁着的卡，出登录窗`, cards.extra.auth === true);
  check(`${label}：画过的这一步（shown = stage）没有任何 --arrive`, cards.extra.arrive === 0, String(cards.extra.arrive));
}

// ---- 连点两下不放大 -------------------------------------------------------
//
// 手机浏览器默认「同一个地方连点两下 = 放大」。这个网站上连点是常事（连着按
// 同一个玩法、在选择窗口里改主意），每一次都可能被当成放大手势，页面毫无预
// 兆地涨一截。touch-action: manipulation 只关这一个手势，滚动和两指捏合都还
// 在——捏合是无障碍功能，拿掉了才是问题。
//
// 查的是「算出来的值」而不是「CSS 里写没写」：touch-action 不继承，所以按钮
// 和空白得各自算过才算数。棋盘那块要的是 none（手指在上面拖不该滚页面），
// 那一条不能被这一条盖掉，也一起查。
await ctx.close();
const tctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await unlockAll(tctx);
await tctx.addInitScript(() => {
  // 最后那一把是「打完过一局」：10-08 方案 3-D-1 起《每日挑战》只给打完过一局的人摆。
  for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle', 'slides_tutorial_seen_triangle', 'slides_played_finished'])
    localStorage.setItem(k, '1');
  localStorage.setItem('slides_lang', 'zhHans');
});
const tap = await tctx.newPage();
await tap.goto(BASE, { waitUntil: 'load' });
await tap.waitForSelector('.home-icon-btn', { timeout: 20000 });
// `.home-grid` 挑掉带 .mode-axis 的那一个：竖屏主菜单那条轴自己要吃竖向手势
// （不吃的话手指一滑页面跟着滚，轴只走一半），和棋盘一样是 touch-action: none。
// 它不是漏网的，下面单列一条量它——挑出去而不量，才是把洞留在门上。
const zoomy = await tap.$$eval(
  'body, .app, .home-grid:not(.mode-axis), .home-row, .home-icon-btn, .home-head, .home-nav, .home-nav button',
  (els) =>
    els
      .map((e) => (getComputedStyle(e).touchAction === 'manipulation' ? null : `${e.className || e.tagName}=${getComputedStyle(e).touchAction}`))
      .filter(Boolean),
);
check('连点两下不放大：按钮和空白都算', zoomy.length === 0, zoomy.join(' / '));
/* 轴是竖着走的，竖向手势归它。不写的话手指一滑页面跟着滚，轴只走一半
   （style.css 的 .mode-axis 上那条 touch-action: none）。 */
const axisTA = await tap.$eval('.mode-axis', (e) => getComputedStyle(e).touchAction).catch(() => '没有轴');
check('轴是 none（竖向手势它自己吃）', axisTA === 'none', axisTA);
// 开一局，确认棋盘那块还是 none。
// 跳过最上面那张《每日挑战》（第 19 推）：这儿按下标点的是玩法卡，下标从方块数起。
await tap.$$eval('.home-icon-btn:not(.home-icon-btn--daily)', (els) => els[0].click());
await tap.waitForSelector('.start-go, .board-wrap', { timeout: 8000 });
const goBtn = await tap.$('.start-go');
if (goBtn) {
  await goBtn.click();
  await tap.waitForSelector('.board-wrap', { timeout: 15000 });
}
const boardTA = await tap.$eval('.board-wrap', (e) => getComputedStyle(e).touchAction);
check('棋盘那块还是 none（手指在上面拖不滚页面）', boardTA === 'none', boardTA);
await tctx.close();

/**
 * 老虎机 / 无限反转 / 步步为营 / 计时：按下去不是硬切。
 *
 * 玩家 2026-09 第七轮：「这几个版本，在点击主菜单 icon 到进入选择图形的过程做一
 * 个轻微的转化，而不是直接硬生生地切到下一个画面」。炸弹本来就有（开的是居中挑
 * 选窗，从按到的那张卡飞到屏幕正中）；这几个进的是整页，整页从前是一次 DOM 替换
 * ——上一帧主菜单，下一帧另一屏。
 *
 * 计时 2026-09 也从那个居中挑选窗改成了一整页，所以它现在归这一条管：整页那条路
 * 要经过 softSwap，不然它会是这四个里唯一一个硬切的。
 *
 * 量的是**过场真的演了**：旧页先挂上退场那一拍（.app--leave），新页带着入场那一
 * 拍（.app--enter）出来，然后两个类都撤掉。逐帧记下来，不是事后看一眼——事后那
 * 会儿动画早演完了，什么都看不见，那样的断言永远是绿的。
 *
 * 还量两件同样要紧的：退场那一拍**不接受点击**（免得那 120ms 里他又按开第二
 * 页），以及 reduced-motion 下一拍都不等。
 */
{
  const sctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await sctx.addInitScript(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('slides_lang', 'zhHans');
    localStorage.setItem('slides_intro_seen', '1');
    localStorage.setItem('slides_played_square', '1');
    localStorage.setItem('slides_played_finished', '1');
    // 这三张是天才特供，没权限按下去开的是订阅窗，不是那一页。
    localStorage.setItem(
      'slides_genius',
      JSON.stringify({ active: true, period: 'year', until: Date.now() + 30 * 864e5, channel: 'code', code: 'GATEUNLOCK' }),
    );
  });
  await unlockAll(sctx);
  const watch = () => {
    window.__tl = [];
    const tick = () => {
      const el = document.querySelector('#app > *');
      if (el) {
        const tag = el.classList.contains('app--leave') ? 'leave' : el.classList.contains('app--enter') ? 'enter' : '-';
        const page = el.className.split(' ').filter((c) => c.endsWith('-page')).join(',');
        const line = `${tag}|${page}`;
        if (window.__tl[window.__tl.length - 1] !== line) window.__tl.push(line);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  for (const label of ['老虎机', '无限反转', '步步为营', '计时']) {
    const sp = await sctx.newPage();
    await sp.addInitScript(watch);
    await sp.goto(BASE, { waitUntil: 'load' });
    await sp.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
    await sp.waitForTimeout(600);
    const found = await sp.evaluate((l) => {
      const btn = [...document.querySelectorAll('.mode-axis > .home-icon-btn')]
        .find((b) => (b.getAttribute('aria-label') || '').startsWith(l));
      if (!btn) return false;
      btn.click();
      return true;
    }, label);
    check(`${label}：这张卡在轴上找得到（下面几条才有意义）`, found);
    await sp.waitForTimeout(1400);
    const tl = await sp.evaluate(() => window.__tl);
    const left = tl.some((t) => t.startsWith('leave|home-page'));
    const entered = tl.some((t) => t.startsWith('enter|') && !t.includes('home-page'));
    const settled = /^-\|/.test(tl[tl.length - 1] || '') && !(tl[tl.length - 1] || '').includes('home-page');
    check(`${label}：主菜单先淡出去（不是硬切）`, left, tl.join(' → '));
    check(`${label}：新那一屏带着入场那一拍出来`, entered, tl.join(' → '));
    check(`${label}：演完两个类都撤了（不会留在页面上）`, settled, tl[tl.length - 1] || '（什么都没记到）');
    await sp.close();
  }
  // 退场那 120ms 里按不动
  {
    const sp = await sctx.newPage();
    await sp.goto(BASE, { waitUntil: 'load' });
    await sp.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
    await sp.waitForTimeout(600);
    await sp.evaluate(() => {
      const btn = [...document.querySelectorAll('.mode-axis > .home-icon-btn')]
        .find((b) => (b.getAttribute('aria-label') || '').startsWith('老虎机'));
      btn.click();
    });
    await sp.waitForTimeout(40);
    const pe = await sp.evaluate(() => {
      const el = document.querySelector('#app > *');
      return el ? getComputedStyle(el).pointerEvents : '没有页';
    });
    check('退场那一拍里整页按不动（不会再开出第二页）', pe === 'none', pe);
    await sp.close();
  }
  // reduced-motion：一拍都不等
  {
    const sp = await sctx.newPage();
    await sp.emulateMedia({ reducedMotion: 'reduce' });
    await sp.addInitScript(watch);
    await sp.goto(BASE, { waitUntil: 'load' });
    await sp.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
    await sp.waitForTimeout(600);
    await sp.evaluate(() => {
      const btn = [...document.querySelectorAll('.mode-axis > .home-icon-btn')]
        .find((b) => (b.getAttribute('aria-label') || '').startsWith('老虎机'));
      btn.click();
    });
    await sp.waitForTimeout(900);
    const tl = await sp.evaluate(() => window.__tl);
    check(
      'reduced-motion 下直接换，一拍都不等',
      !tl.some((t) => t.startsWith('leave') || t.startsWith('enter')),
      tl.join(' → '),
    );
    await sp.close();
  }
  await sctx.close();
}

await browser.close();
console.log(fail ? `\n${fail} 项没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
