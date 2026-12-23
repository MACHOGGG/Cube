/**
 * 主菜单的鱼眼轴（手机竖屏）。
 *
 *   node scripts/dev-server.mjs 8958 dist
 *   node scripts/check-mode-axis.mjs http://localhost:8958/
 *
 * 形变的数学本身有 check-fisheye 守着（纯函数，不开浏览器）。这道门量的是**摆到
 * 真实 DOM 上之后**才会出错的那几件事：
 *
 *   · **每一站等高，而且相邻两张不相撞。** 轴上有两张画布不是正方形的卡（炸弹是
 *     195×452 的竖板、V 型三角是 2:1 的横板）。照各自比例摆，站高就不再统一，相
 *     邻两张会叠上——叠的后果不是难看，是**点错**：两张卡的热区叠在一起，他按到
 *     的不是他看到的那一张。
 *   · **被聚焦的那张正对着选中线。** 形变把位置也挪了，算错一点就是「选中框没对
 *     准图标」。
 *   · **点一下就开，滑一下不开。** 从前网格上点一下就开局；轴上要是变成「先点一
 *     下聚焦、再点一下开」，全站最常用的那一下就变成两下。反过来，滑动的尾巴被
 *     当成点击就会把人扔进一个他没想玩的玩法。
 *   · **滑不出两端。** 不循环是玩家定的，所以最后一张之后不能再滑出新东西。
 *   · **第几步摆几张**（10-31 方案推12：主菜单一步一步出现）。第 5 步 CARDS 张（这道门默认铺 unlockAll）；第 3 步 6 张
 *     4 排，第 6 节量那一条轴。第 1、2 步根本不上轴。
 *   · **法务那五条链接和底排导航都不被压住。** 轴占满整屏，卡片从底排底下滑过
 *     ——所以量的不是「轴够不着底排」，是底排那两颗照样点得着、照样画在上面。
 *   · **轴从屏幕最顶铺到最底。** 玩家第四轮点名的（「鱼眼转盘的范围一直从头到尾
 *     延伸」）。上一版停在底排上沿，两头各空一条带子，在他眼里就是「被挡住」。
 *   · **力道分档。** 同样的位移，快甩要比慢拖走得远（第四轮：「根据力道会有不同
 *     速度」「现在的 0.75 倍作为正常滑动的灵敏度」）。
 *   · **触屏慢拖拖得动**（4o，11-01 补充方案推15A）。别的节全用 page.mouse，鼠标没有「隐式捕获」，所以「卡片交出捕获
 *     被当成松手、慢拖在第 10px 就断」那个毛病在这道门里一直是绿的；4o 用 CDP 真触点量。
 */
import { chromium } from 'playwright';
import { UNLOCK_ALL } from './lib/unlockAll.mjs';
const BASE = process.argv[2] || 'http://localhost:8958/';
/**
 * 轴上一共几站。
 *
 * 2026-09（《侵蚀阶梯》v1.2 PR-6）从 14 收到 12：三角那副基础棋盘和 V 形三角都删了。
 * 写成一个常量而不是散在二十几处字面量里——从前就是散着的，删两副棋盘之后这道门有
 * 十四条一起红，每一条都要人去认「这个 14 是张数还是别的什么」。
 *
 * 张数本身仍然**钉死**（不是从页面上数出来的）：数出来的话，哪天有一张卡悄悄不见了，
 * 这道门只会跟着变小，一声不响。
 */
/**
 * 轴上几张卡：最上面那一站是《每日挑战》（第 19 推：**独占一排、居中**——方案原话「第一行只
 * 放这一张，居中，在基础方块、基础小球那一行上面」），下面才是一排两张的十二个玩法，最后是《更多游戏》（拼图，
 * 2026-12，ui/moreGames.ts）——它也占轴上一张，单独一排、居中（axis-col--solo，和最上面那站对称）。
 */
const LEAD = 1;
const MODES = 13; // 十二个玩法 + 《更多游戏》那一张
const CARDS = LEAD + MODES;
/**
 * 一排两张，所以十二个玩法是 6 **站**，不是 12 站（E18：「两列鱼眼滚轴（对齐排，聚焦一排
 * 两张同倍率）」）；再加上头那一站每日挑战、尾那一站《更多游戏》，一共 8 站。
 *
 * 这道门里凡是「第几项 / 相邻两项 / 一项一颗点」说的都是**排**；只有图的格子、溢出、
 * 小字那几条说的是**卡**。两个单位在这儿分家，别处不许再换算一次——混用过的后果在
 * modeAxis.ts 的 COLS 那一段。
 */
const COLS = 2;
const ROWS = LEAD + Math.ceil(MODES / COLS);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const errs = [];
ctx.on('page', (p) => p.on('pageerror', (e) => errs.push(e.message)));

/**
 * 一台什么都解锁了的手机（主菜单第 5 步，CARDS 张卡都在轴上；scripts/lib/unlockAll.mjs 那一份）。`base` 换成别的一份
 * 就是别的一步（第 6 节给第 3 步）。
 */
async function menuPage(extra = {}, base = UNLOCK_ALL) {
  const page = await ctx.newPage();
  await page.addInitScript((ex) => {
    if (sessionStorage.getItem('gate_primed') === '1') return;
    sessionStorage.setItem('gate_primed', '1');
    localStorage.clear();
    localStorage.setItem('slides_lang', 'zhHans');
    localStorage.setItem('slides_intro_seen', '1');
    for (const [k, v] of Object.entries(ex)) localStorage.setItem(k, v);
  }, { ...base, ...extra });
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await page.waitForTimeout(500);
  return page;
}

/**
 * 把「上次停在哪一项」那一格抹掉，让下一次载入回到第一张。
 *
 * 轴的位置现在记在 sessionStorage 里（玩家定的「停在你上次看的那一项」，见
 * menu.ts 的 axisFocus）——刷新**不再**是回到第一项，所以凡是「先回到第一项再
 * 量」的那几段，都得自己先抹一下。不抹的话，第二把手势从上一把停的地方接着走，
 * 一路撞到轴的端点，两把量出来一样远（4g 那条倍率就是这么红的）。
 */
const forgetAxis = (pg) => pg.evaluate(() => {
  try {
    sessionStorage.removeItem('slides_axis_focus');
  } catch {
    /* 无痕模式：本来就没存 */
  }
});

/** 轴上每张卡的实测矩形，按渲染位置从上往下排。 */
const shot = (page) =>
  page.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    // **直接子元素**，不是后代：炸弹那张卡里嵌着一整块「预览图」，那块里的九颗
    // 小片也顶着 .home-icon-btn（但 pointer-events: none，是画不是控件）。用后代
    // 选择器会把它们也算成轴上的站，于是数出 21 张、量出 32.9px 的「站高」。
    const cards = [...host.children].filter((e) => e.classList.contains('home-icon-btn')).map((el, i) => {
      const r = el.getBoundingClientRect();
      return {
        i,
        name: (el.getAttribute('aria-label') || '').split(' ·')[0],
        top: r.top, bottom: r.bottom, h: r.height, w: r.width,
        cy: r.top + r.height / 2,
        // 轴外的卡是用 opacity 藏的（不能用 visibility：那样键盘聚焦不到）。
        vis: Number(getComputedStyle(el).opacity) > 0.01,
        // 「墨」——真正画出来的那块（图格里那个 svg 或面板）的实测矩形。
        ink: (() => {
          const art = el.querySelector(':scope > .home-icon-art');
          const kid = art && art.firstElementChild;
          if (!art || !kid) return null;
          const a = art.getBoundingClientRect();
          const k = kid.getBoundingClientRect();
          return { dw: k.width - a.width, dh: k.height - a.height };
        })(),
        scale: Number((el.style.transform.match(/scale\(([\d.]+)\)/) || [0, '1'])[1]),
      };
    });
    /*
     * 「选中线」不再是轴盒子的正中。
     *
     * 玩家 2026-09 第十二轮把整条轴（卡片 + 两侧点点 + 中线）往上挪了屏高的 1/5，具体
     * 像素数在 `--axis-shift` 里（modeAxis 的 measure 喝进去的）。这道门里凡是「哪一张
     * 对着选中线」的量法都要减它。**读变量而不写死 1/5**：写死的话，改了那一个
     * 数的那天这道门会红在**尺子**上而不是代码上。
     */
    const SH = (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);
    /**
     * 按**排**归一份（E18）。
     *
     * 一排两张拿的是逐字相同的 transform，所以按 cy 分组就是分排——这比按 DOM 下标
     * 除以二更值钱：它量的是**画出来的结果**。哪天两张卡真的没对齐（「对齐排」破
     * 功），这儿会多分出一排来，下面那些「6 站」的断言当场红，而不是悄悄按下标把它
     * 们算成一排。
     */
    const byRow = new Map();
    for (const c of cards) {
      const key = Math.round(c.cy * 2) / 2;
      if (!byRow.has(key)) byRow.set(key, []);
      byRow.get(key).push(c);
    }
    const rows = [...byRow.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([cy, cs], i) => ({
        i,
        cy,
        top: Math.min(...cs.map((c) => c.top)),
        bottom: Math.max(...cs.map((c) => c.bottom)),
        h: Math.max(...cs.map((c) => c.h)),
        scale: Math.max(...cs.map((c) => c.scale)),
        vis: cs.some((c) => c.vis),
        names: cs.map((c) => c.name),
        cards: cs,
      }));
    return { host: { top: hr.top, bottom: hr.bottom, h: hr.height, cy: hr.top + hr.height / 2 - SH, shift: SH }, cards, rows };
  });

/**
 * 往页面里装一个**连续的焦点读数** `window.__focus()`：哪一项的中心正落在选中线
 * 上（跨线的两张之间线性插值）。刷新会清掉，所以每次 reload 之后都要重装。
 *
 * 量的是**画出来的位置**，所以它同时也是「画面追到哪儿了」的读数（第十三轮之后
 * 画面和手指是两个数，见 modeAxis 的 aimFocus）。
 */
const installFocus = (pg) => pg.evaluate(() => {
  /**
   * 每一**排**的中心 y，从上往下（E18）。
   *
   * 一排两张的 cy 一模一样，所以去重就是分排。好几处量「一项有多高」的地方要用它：
   * 按卡取「头两张的间距」会取到同一排的那两张，差是 0，于是算出来是 Infinity——
   * 量法坏了而断言照样跑，正是这道门最怕的那种红。
   */
  window.__rowCys = () => {
    const host = document.querySelector('.mode-axis');
    const seen = new Set();
    const out = [];
    for (const el of [...host.children].filter((e) => e.classList.contains('home-icon-btn'))) {
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      const key = Math.round(cy * 2) / 2;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cy);
    }
    return out.sort((a, b) => a - b);
  };
  window.__focus = () => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);
    // 按**排**读（E18）：一排两张的 cy 一模一样，去重之后 i 就是排号。
    const seen = new Map();
    for (const el of [...host.children].filter((e) => e.classList.contains('home-icon-btn'))) {
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      const key = Math.round(cy * 2) / 2;
      if (!seen.has(key)) seen.set(key, cy - mid);
    }
    const cs = [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([, d], i) => ({ i, d }));
    for (let k = 1; k < cs.length; k++) {
      const a = cs[k - 1], b = cs[k];
      if (a.d <= 0 && b.d >= 0) return a.i + (a.d === b.d ? 0 : -a.d / (b.d - a.d));
    }
    return cs[0] && cs[0].d > 0 ? cs[0].i : cs.length - 1;
  };
});

/**
 * 盯住每一帧写进卡片 transform 里的那个 skewY，记下全程最大的绝对值。
 *
 * 倾斜是**瞬时**的（速度一衰减它就回零），事后再去问 DOM 永远是 0——那正是这类
 * 断言最容易写成假绿的地方。所以开一条自己的 rAF，在手势进行中一帧一帧地录。
 */
const recordSkew = (pg) => pg.evaluate(() => {
  window.__maxSkew = 0;
  const tick = () => {
    for (const el of document.querySelectorAll('.mode-axis > .home-icon-btn')) {
      const m = /skewY\(([-\d.]+)deg\)/.exec(el.style.transform || '');
      if (m) window.__maxSkew = Math.max(window.__maxSkew, Math.abs(+m[1]));
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});

// ── 1. 轴立起来了，13 张卡都在上面 ───────────────────────────────────
let page = await menuPage({ slides_played_square: '1' });
{
  const s = await shot(page);
  check(`轴上有 ${CARDS} 张卡`, s.cards.length === CARDS, `${s.cards.length} 张：${s.cards.map((c) => c.name).join(' ')}`);
  /**
   * 卡片底下那行小字缩过一档（玩家第九轮：「主菜单的文字整体缩小字号」）。
   *
   * 量出来的数而不是 CSS 里那行 clamp()：clamp 有三个值，只改中间那个在 390 的
   * 屏上看不出来。12.5px 是改之前的，所以门设在 11——回到旧值立刻红。
   */
  const tagPx = await page.evaluate(() => {
    const t = document.querySelector('.mode-axis .home-icon-tag');
    return t ? parseFloat(getComputedStyle(t).fontSize) : -1;
  });
  check('卡片底下那行小字缩了一档（≤ 11px，原先 12.5）', tagPx > 0 && tagPx <= 11, `${tagPx}px`);
  /**
   * 轴占**整块屏幕**：上沿贴视口顶，下沿贴视口底。
   *
   * 玩家第四轮原话：「鱼眼转盘的范围一直从头到尾延伸」。上一版量的是「高度 > 300
   * 且底边不超出屏幕」——那条断言在「轴只有半屏高」的时候照样是绿的，正是它让
   * 「两头各空一条带子」一路活到玩家手里。所以这儿改成逐边对齐视口，留 1px 的
   * 取整余量。
   */
  check(
    '轴从屏幕最顶铺到最底（上沿 0、下沿 = 屏高）',
    Math.abs(s.host.top) <= 1 && Math.abs(s.host.bottom - 844) <= 1,
    `上沿 ${s.host.top.toFixed(1)} / 下沿 ${s.host.bottom.toFixed(1)} / 屏高 844`,
  );

  /**
   * 每一站等高——量的是**版面高度**（屏幕上那一份除掉这一帧的 scale），十四张
   * 全查，不挑「未形变」的那几张。
   *
   * 从前挑 `scale < 1.02` 的来比，是因为那时候 minScale 就是 1，远处的卡都恰好
   * 原大。第三轮把鱼眼拉开（0.8 → 1.4，玩家要「放大缩小更明显」）之后，离焦点
   * 两三格的卡各是 0.85、0.80……屏幕上的高度本来就不一样，那条断言于是红了——
   * 红的不是版式，是这把尺子。
   *
   * 版面高度才是那个不变量：一站 = 图 100 + 小字一行。它一旦不齐，相邻两站的
   * 间距就算不准，下面「永不相撞」那条也跟着失去意义。
   */
  const hs = s.cards.filter((c) => c.h > 0).map((c) => c.h / (c.scale || 1));
  const spread = Math.max(...hs) - Math.min(...hs);
  check(`每一站等高（${CARDS} 张的版面高度一致，差 < 2px）`, spread < 2, `${Math.min(...hs).toFixed(1)}–${Math.max(...hs).toFixed(1)}px，共 ${hs.length} 张`);

  // 聚焦那张：正对选中线（容器正中），而且是最大的一张。
  const focused = s.cards.reduce((a, b) => (b.scale > a.scale ? b : a));
  check('聚焦那张正对着选中线（偏差 < 2px）', Math.abs(focused.cy - s.host.cy) < 2, `${focused.name}：中心 ${focused.cy.toFixed(1)} / 选中线 ${s.host.cy.toFixed(1)}`);
  check('聚焦那张是最大的一张', focused.scale > 1.2, `scale ${focused.scale}`);

  // **量墨，不量盒。** 这一条是补的：前一版只量按钮的矩形，于是炸弹那块板
  // （从宽度算高度，撑成 157×175）和三张宽画布的图（svg 宽到 200，图格只有
  // 157）全都「盒子合格、画出来的东西溢出去压住邻居」，门一片绿、屏幕上一塌
  // 糊涂。盒子量不出溢出，得去量图格和它里面那块画的差。
  const spill = s.cards.filter((c) => c.ink && (c.ink.dw > 1.5 || c.ink.dh > 1.5));
  check(
    '画出来的东西不溢出自己的格子（量墨不量盒）',
    spill.length === 0,
    spill.length ? spill.map((c) => `${c.name} 溢出 ${c.ink.dw.toFixed(0)}×${c.ink.dh.toFixed(0)}`).join('；') : `${CARDS} 张全部在格子里`,
  );
}

// ── 2. 逐对量「不相撞」：焦点扫过整条轴 ──────────────────────────────
//
// 量的是**排与排**之间（E18）。按卡量的话同一排那两张会被当成「相邻两项」，而它们
// 本来就并排、纵向完全重叠——第一次跑出来是 −155.7px，看着像天塌了，其实是尺子拿错
// 了单位。排与排的间距才是鱼眼要守的那个数。
{
  let worst = { gap: 999, at: '' };
  for (let target = 0; target < CARDS; target += COLS) {
    // 直接把焦点设过去（不经手势），一次一项地量。
    await page.evaluate((i) => {
      const cards = [...document.querySelector('.mode-axis').children].filter((e) =>
        e.classList.contains('home-icon-btn'),
      );
      cards[i]?.focus();
    }, target);
    await page.waitForTimeout(420);
    const s = await shot(page);
    const vis = s.rows.filter((r) => r.vis).sort((a, b) => a.top - b.top);
    for (let k = 0; k + 1 < vis.length; k++) {
      const gap = vis[k + 1].top - vis[k].bottom;
      if (gap < worst.gap) {
        worst = { gap, at: `焦点在第 ${target / COLS} 排时，${vis[k].names.join('/')} 与 ${vis[k + 1].names.join('/')} 之间` };
      }
    }
  }
  check('相邻两排永不相撞（整条轴扫一遍）', worst.gap > 0, `最紧一对剩 ${worst.gap.toFixed(1)}px —— ${worst.at}`);
  check('最紧的一对也还留得下缝（> 4px）', worst.gap > 4, `${worst.gap.toFixed(1)}px`);
}

// ── 3. 拖动：跟手、松手定格在整项上 ──────────────────────────────────
{
  await page.evaluate(() => {
    const c = document.querySelector('.mode-axis .home-icon-btn');
    c?.blur();
  });
  await page.evaluate(() => {
    [...document.querySelector('.mode-axis').children].filter((e) => e.classList.contains('home-icon-btn'))[0]?.focus();
  });
  await page.waitForTimeout(450);
  const before = (await shot(page)).cards.reduce((a, b) => (b.scale > a.scale ? b : a)).name;
  // 往上拖两站多一点，松手应当定格在整项上（不停在两项中间）。
  const box = await page.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) await page.mouse.move(box.x, box.y - (k * 320) / 12);
  await page.mouse.up();
  await page.waitForTimeout(700);
  const s = await shot(page);
  const focused = s.cards.reduce((a, b) => (b.scale > a.scale ? b : a));
  check('拖动换得了聚焦项', focused.name !== before, `${before} → ${focused.name}`);
  check('松手定格在整项上（聚焦那张正对选中线）', Math.abs(focused.cy - s.host.cy) < 2, `偏差 ${Math.abs(focused.cy - s.host.cy).toFixed(2)}px`);
  // 「放大的那一档」跟着 maxScale 走（两列之后是 1.22，见 modeAxis 的 PARAMS）：门槛
  // 取邻居那一档（约 0.98）和焦点之间，1.1 两边都够远。按**排**数，不按卡——一排两张
  // 同倍率，按卡数永远是 2。
  check('松手后只有一排是放大的（没停在两排中间）', s.rows.filter((r) => r.scale > 1.1).length === 1, `${s.rows.filter((r) => r.scale > 1.1).length} 排`);
}

// ── 4. 滑到底就停，两头各留一点空白 ────────────────────────────────
//
// 口径来回改过两轮，这是第三轮定的（玩家原话：「不要循环的，滑动到底（留有一点
// 空白）就停止」）：第二轮做成了环，用了一轮就撤。所以这一节量回「到头就停」，
// 外加那点空白——拉得出去、松手弹回来，滑到头的手感是「到边了」，不是撞墙。
{
  const box = await page.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  // 先回到第 0 项
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let k = 1; k <= 20; k++) await page.mouse.move(box.x, box.y + k * 160);
  await page.mouse.up();
  await page.waitForTimeout(800);
  let s = await shot(page);
  let focused = s.cards.reduce((a, b) => (b.scale > a.scale ? b : a));
  check('往上滑到头就停在第一张（不绕回最后一张）', focused.i === 0, `停在 ${focused.name}`);
  // 「留一点空白」：拉过头的那一瞬间，第一张会被拖到选中线**下面**去（回弹区），
  // 松手才弹回来。量的就是这个中间态——不量它，「到头就停」和「到头钉死」分不开。
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let k = 1; k <= 6; k++) await page.mouse.move(box.x, box.y + k * 40);
  // 等画面追上手指再量。第十三轮之后画面是**每帧往目标追一截**的（modeAxis 的
  // aimFocus / damp），而上面那六下 move 是一口气发完、中间一帧都不给——不等的
  // 话量到的是「手指已经拉到了、画面还没动」那一瞬间（实测 1px），红的是尺子。
  // 250ms：手指停住 80ms 之后转成追齐档（AXIS_SETTLE_LAMBDA），剩下的 170ms 足够。
  await page.waitForTimeout(250);
  const pulled = await page.evaluate(() => {
    const el = document.querySelector('.mode-axis');
    const host = el.getBoundingClientRect();
    const first = document.querySelector('.mode-axis > .home-icon-btn').getBoundingClientRect();
    // 选中线往上挪了 --axis-shift（见 shot 里那段）。
    const mid = host.top + host.height / 2 - (parseFloat(getComputedStyle(el).getPropertyValue('--axis-shift')) || 0);
    return { gap: first.top + first.height / 2 - mid };
  });
  await page.mouse.up();
  await page.waitForTimeout(900);
  const back = await page.evaluate(() => {
    const el = document.querySelector('.mode-axis');
    const host = el.getBoundingClientRect();
    const first = document.querySelector('.mode-axis > .home-icon-btn').getBoundingClientRect();
    // 选中线往上挪了 --axis-shift（见 shot 里那段）。
    const mid = host.top + host.height / 2 - (parseFloat(getComputedStyle(el).getPropertyValue('--axis-shift')) || 0);
    return { gap: first.top + first.height / 2 - mid };
  });
  check('到头了还能再拉出一点空白', pulled.gap > 20, `拉出 ${pulled.gap.toFixed(0)}px`);
  check('松手弹回来，第一张回到选中线', Math.abs(back.gap) < 2, `偏差 ${Math.abs(back.gap).toFixed(1)}px`);
  // 另一头：往下猛拖，停在最后一张
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let k = 1; k <= 20; k++) await page.mouse.move(box.x, box.y - k * 160);
  await page.mouse.up();
  await page.waitForTimeout(900);
  s = await shot(page);
  const lastRow = s.rows.reduce((a, b) => (b.scale > a.scale ? b : a));
  check('往下滑到头就停在最后一排', lastRow.i === ROWS - 1, `停在 ${lastRow.names.join('/')}`);
}

// ── 4b. 上下两头**什么都不盖**：从招牌和底排底下滑过去 ──────────────
//
// 玩家第三轮原话：「上方和下方仍然有渐变的覆盖，完全去除，就让这一列 icon 在
// slides title 板块、个人主页和记录排名的板块下面滑过」。前两轮两次都走岔了：
// 第一轮一刀切在轴的边上，第二轮改成渐变遮罩——玩家说那还是「覆盖」。
//
// 所以这一节现在量四件事，缺一条都能让它变成假绿：
//   ① 一张都不淡（看得见的卡全是实的）；
//   ② 容器上没有遮罩；
//   ③ 卡片**真的画到了轴的盒子外面**，而且是从招牌底下过去的——拿招牌上一个点
//      去打，打到的必须是招牌，不是卡片；
//   ④ 画出去不撑大页面（overflow: clip 那一截）。
{
  await page.goto(BASE, { waitUntil: 'load' });
  /**
   * 先把选中项摆回**中间**再量。
   *
   * 上一节末尾把轴拖到了最后一张，而选中项记在 sessionStorage 的
   * `slides_axis_focus` 里（menu.ts 那个 AXIS_KEY），同一个标签页里 goto 一次
   * 不会清掉它——于是这一节一进来就停在第 14 张：线以上堆着十三张，线以下一张
   * 都没有。这一节要量的偏偏是「上下两头」，少了一头就只剩半条路。
   *
   * 第十二轮整体上移屏幕 1/5 之后这件事才露出来：线从 422 挪到 253，线底下空
   * 出 591px，停在最后一张时那一大片全是空的，屏幕上只剩两张卡，
   * 「一张都不淡」和「靠边的卡是虚的」双双变红——红的是量法，不是代码。
   */
  await page.evaluate(() => sessionStorage.setItem('slides_axis_focus', '6'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('.home-icon-btn', { timeout: 20000 });
  await page.waitForTimeout(700);
  const look = await page.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const cards = [...host.children].filter((e) => e.classList.contains('home-icon-btn'));
    const rects = cards.map((c) => c.getBoundingClientRect());
    // 看得见的＝矩形和视口有交集的那几张
    const onScreen = rects
      .map((r, i) => ({ i, r }))
      .filter((x) => x.r.bottom > 0 && x.r.top < window.innerHeight);
    const css = getComputedStyle(host);
    const head = document.querySelector('.home-head-glass').getBoundingClientRect();
    // 招牌正中偏下那一点：轴的卡片正从这一带底下走
    const hit = document.elementFromPoint(head.left + head.width / 2, head.bottom - 6);
    return {
      op: onScreen.map((x) => +(+getComputedStyle(cards[x.i]).opacity).toFixed(3)),
      mask: (css.webkitMaskImage || css.maskImage || 'none').slice(0, 30),
      overflow: css.overflow,
      // 有没有卡片探出盒子（上或下）
      outside: rects.some((r) => r.top < hr.top - 2 || r.bottom > hr.bottom + 2),
      hitTag: hit ? hit.className || hit.tagName : '',
      docH: document.documentElement.scrollHeight,
      vh: window.innerHeight,
    };
  });
  check(
    '一张都不淡（看得见的卡全是实的）',
    look.op.length >= 3 && look.op.every((v) => v >= 0.999),
    `${look.op.length} 张在屏幕上：${look.op.join(' / ')}`,
  );
  check('容器上没有遮罩了', !/gradient/.test(look.mask), look.mask);
  check('卡片画得出轴的盒子（要从两块板子底下过去）', look.outside);
  check(
    '招牌压在卡片上面（是卡从底下滑过，不是卡盖住招牌）',
    /home-head|home-title|home-sub/.test(String(look.hitTag)),
    String(look.hitTag),
  );
  // 画出去**不撑大页面**：探出去的卡如果算进可滚动区，文档会凭空高出几百像素，
  // 法务那五条就被推得更远。页面总高应该到法务链接那一排为止（加上 .app 的
  // 底部留白，给 140px 的余量）。
  /**
   * 画出去**不撑大页面**，而且这一页正好一屏。
   *
   * 轴是 overflow: clip + 一圈 220px 的 clip-margin：卡片画得到招牌和底排那两带
   * 去，但不该把文档撑高。第五轮法务那五条从主菜单挪走之后，轴底下什么都没有
   * 了——于是「不撑大」可以量得更死：整页高度就该等于一屏（留 8px 取整余量）。
   * 多出来的那一截会让人以为下面还有东西，其实是空白。
   */
  check(
    '画出去不撑大页面，整页正好一屏',
    look.docH <= look.vh + 8,
    `文档高 ${look.docH} / 屏高 ${look.vh}`,
  );
  /**
   * 两头那一点**虚**。
   *
   * 玩家第四轮：「可以在上下两端有点轻微的模糊处理」。这是「不盖任何东西」之后
   * 唯一剩下的交代方式——不是淡出、不是遮罩（那两样他都否过），是景深。
   *
   * 三条一起量，缺一条都能成假绿：
   *   ① 靠边的那几张真的虚了；
   *   ② 正中那张一点都不虚（整条都糊 = 另一种事故）；
   *   ③ 虚的量是**量化过**的（0.5px 一档）——逐帧改 filter 要软件光栅化，量化是
   *      那条性能红线的实现手段，写进断言才不会被后来人顺手改掉。
   */
  const blur = await page.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);  // 选中线，见 shot 里那段
    return [...host.children]
      .filter((e) => e.classList.contains('home-icon-btn'))
      .map((e) => {
        const r = e.getBoundingClientRect();
        const cy = r.top + r.height / 2;
        const m = /blur\(([\d.]+)px\)/.exec(e.style.filter || '');
        // room＝这张卡的中心离**最近那条屏幕边**还有多远，和 modeAxis.ts 里
        // `edgeOf(at) - far` 算的是同一件事。
        const room = Math.min(cy, window.innerHeight - cy);
        return { cy, room, d: Math.abs(cy - mid), px: m ? +m[1] : 0, on: cy > -100 && cy < window.innerHeight + 100 };
      })
      .filter((c) => c.on);
  });
  /**
   * 「靠边」原先写成「离选中线 > 300px」。那是个**代理量**，只在选中线正好在
   * 屏幕正中时才等于「靠近屏幕边」——第十二轮把整条轴上移屏幕 1/5 之后，线挪到
   * 了 253，线底下 300px 处是 553，离底边还有 291px，一点都不该虚，于是这条断言
   * 找不到「靠边的卡」直接红了。
   *
   * 改成量**离最近那条屏幕边的距离**，门槛照抄代码里的 BLUR_EDGE（150px）——量
   * 的和判的从此是同一件事，中线再挪也不用回来改这个数。
   */
  const BLUR_EDGE = 150; // 和 src/ui/modeAxis.ts 里那个常量对齐
  const nearEdge = blur.filter((c) => c.room < BLUR_EDGE);
  const atLine = blur.filter((c) => c.d < 60);
  check('靠近屏幕两端的卡是虚的', nearEdge.length > 0 && nearEdge.every((c) => c.px > 0),
    nearEdge.map((c) => `${c.cy.toFixed(0)}(边距${c.room.toFixed(0)})→${c.px}px`).join(' ') || '屏幕上没有靠边的卡');
  check('正中那张一点都不虚', atLine.length > 0 && atLine.every((c) => c.px === 0),
    atLine.map((c) => `${c.cy.toFixed(0)}→${c.px}px`).join(' '));
  check('虚的量是 0.5px 一档（量化过，不逐帧改 filter）',
    blur.every((c) => Math.abs(c.px * 2 - Math.round(c.px * 2)) < 1e-6),
    [...new Set(blur.map((c) => c.px))].sort((a, b) => a - b).join(' / '));
}

// ── 4c. 两侧的点点轴 ────────────────────────────────────────────────
//
// 效果图上左右两边各一列小圆点，中间那几颗大而亮。它是「我在这 14 项的哪儿」的
// 唯一提示——轴上一次只看得见四五张卡，没有它玩家不知道自己滑到了第几项。
{
  const rail = await page.evaluate(() => {
    const rails = [...document.querySelectorAll('.axis-rail')];
    const dots = rails.map((r) =>
      [...r.querySelectorAll('.axis-dot')].map((d) => {
        const cs = getComputedStyle(d);
        const b = d.getBoundingClientRect();
        // 量**画出来的**那个矩形，不是 computed width：点子的大小现在由
        // transform: scale() 给（逐帧改宽高太贵，见 modeAxis 的 paint），
        // computed width 十四颗全是 9px，照它量等于没量。
        return { w: +b.width.toFixed(1), o: +(+cs.opacity).toFixed(3), cy: b.top + b.height / 2 };
      }),
    );
    const el = document.querySelector('.mode-axis');
    const host = el.getBoundingClientRect();
    // 选中的那张：按**写出来的 scale** 认，和 shot() 一个认法。
    const cards = [...el.children].filter((e) => e.classList.contains('home-icon-btn'));
    const scaleOf = (e) => {
      const m = /scale\(([\d.]+)\)/.exec(e.style.transform || '');
      return m ? +m[1] : 0;
    };
    const fr = cards.reduce((a, b) => (scaleOf(b) > scaleOf(a) ? b : a)).getBoundingClientRect();
    const dv = document.querySelector('.mode-axis > .axis-divider');
    const dvr = dv && dv.getBoundingClientRect();
    return {
      rails: rails.length, dots,
      // 选中线往上挪了 --axis-shift（见 shot 里那段）。
      hostCy: host.top + host.height / 2 - (parseFloat(getComputedStyle(el).getPropertyValue('--axis-shift')) || 0),
      pe: rails[0] && getComputedStyle(rails[0]).pointerEvents,
      vh: window.innerHeight,
      cardCy: fr.top + fr.height / 2,
      dividerCy: dvr ? dvr.top + dvr.height / 2 : null,
    };
  });
  check('左右各一条点点轴', rail.rails === 2, `${rail.rails} 条`);
  // 一**排**一颗（E18）。按卡给点的话 12 颗对着 6 排，拨一格走两颗——这条轨存在的
  // 全部意义就是「我在第几排」，读不出来就等于没有。
  check('每条轴上一排一颗点', rail.dots.every((d) => d.length === ROWS), rail.dots.map((d) => d.length).join(' / '));
  const widest = rail.dots[0].reduce((a, b) => (b.w > a.w ? b : a));
  const smallest = rail.dots[0].reduce((a, b) => (b.w < a.w ? b : a));
  check('最大那颗明显比最小那颗大（有大小梯度）', widest.w - smallest.w > 2, `${smallest.w} → ${widest.w}px`);
  check('最大那颗对着选中线（± 6px）', Math.abs(widest.cy - rail.hostCy) < 6, `${widest.cy.toFixed(0)} / ${rail.hostCy.toFixed(0)}`);
  // 它是路标不是控件：按在点子上那一下要能照常拖轴。
  check('点点轴不吃手势（pointer-events: none）', rail.pe === 'none', String(rail.pe));
  /**
   * 第十二轮：**整条轴上移屏幕的 1/5**。玩家原话「把主菜单中的两侧的点点快捷
   * 滑动（包括中线）和鱼眼转盘整体上移屏幕的 1/5 大概」——三样东西挂在同一条线
   * 上，一起挪才叫「整体」，挪了卡片没挪点点就是错位。
   *
   * 量的是**画出来的绝对位置**，不是 `--axis-shift` 这个变量本身：照着那个变量量等于
   * 拿尺子量尺子——SHIFT_FRAC 改回 0，上面那几条用 hostCy 的断言会跟着一起挪、照样全
   * 绿，只有这一条会红。
   *
   * 那一轮拍的是 1/5（0.2），后来玩家在调参模拟台上把它调到了 **0.05**——中线落在屏高
   * 45%，比正中略高一点点。0.2 那一版顶得太高，轴的下半截空了一大块。
   */
  const SHIFT = 0.05;
  const wantCy = rail.vh / 2 - rail.vh * SHIFT;
  const movedAll =
    Math.abs(rail.cardCy - wantCy) < 6 &&
    rail.dots.every((d) => Math.abs(d.reduce((a, b) => (b.w > a.w ? b : a)).cy - wantCy) < 6) &&
    (rail.dividerCy === null || Math.abs(rail.dividerCy - wantCy) < 6);
  check(
    `卡片、两侧点点、中线一起上移了屏高的 ${SHIFT}（该在 ${wantCy.toFixed(0)}px）`,
    movedAll,
    `卡 ${rail.cardCy.toFixed(0)} / 点 ${rail.dots.map((d) => d.reduce((a, b) => (b.w > a.w ? b : a)).cy.toFixed(0)).join(' ')} / 中线 ${rail.dividerCy === null ? '无' : rail.dividerCy.toFixed(0)}`,
  );
}

// ── 4d. 图层不再逐帧建了又拆 ────────────────────────────────────────
//
// 玩家原话：「没有丝滑顺畅的快速的感觉，现在很卡都很慢」。原先 paint() 每帧按
// 「离焦点近不近」设/清每张卡的 willChange——反复建图层再拆图层，正好发生在最忙
// 的那几帧里。现在 will-change 由 CSS 常设，JS 一帧只写变了的 transform/opacity。
// 这儿量的是成效：拖完之后每张卡的 will-change 还在，没被逐帧清掉。
{
  const wc = await page.evaluate(() =>
    [...document.querySelectorAll('.mode-axis > .home-icon-btn')].map((c) => getComputedStyle(c).willChange),
  );
  check(
    '卡片的 will-change 是常设的（不再逐帧开关）',
    wc.length > 0 && wc.every((v) => /transform/.test(v)),
    [...new Set(wc)].join(' | '),
  );
}

// ── 4e. 力道分档：同样的位移，快甩走得比慢拖远 ──────────────────────
//
// 玩家第四轮原话：「我希望滑动鱼眼转盘是根据力道会有不同速度的……现在的 0.75 倍
// 作为正常滑动的灵敏度，然后但用户上下滑动点点快速滑动的时候是现在这样的灵敏
// 度」。所以慢拖打 0.75 折、快甩不打折（modeAxis 的 SLOW_K / V_SLOW / V_FAST）。
//
// 量法：同一段 200px 的位移走两遍——一遍分 20 小步、每步停 30ms（慢），一遍分 5
// 大步、不停（快）——比走过了几项。每遍之前都先回到第一项：不回的话第二遍会撞上
// 轴的端点，走不动，量出来的是「一样远」（写这道门的时候就先掉进过这个坑）。
{
  const p5 = await menuPage({ slides_played_square: '1' });
  const box = await p5.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  // 哪一**排**对着选中线（E18：按卡数出来的数是它的两倍，「走了几项」于是全错一倍）。
  const focusedIndex = () => p5.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);  // 选中线，见 shot 里那段
    const seen = new Map();
    for (const el of [...host.children].filter((e) => e.classList.contains('home-icon-btn'))) {
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      const key = Math.round(cy * 2) / 2;
      if (!seen.has(key)) seen.set(key, cy);
    }
    const cys = [...seen.values()].sort((a, b) => a - b);
    let best = -1, bd = 1e9;
    cys.forEach((cy, i) => { const d = Math.abs(cy - mid); if (d < bd) { bd = d; best = i; } });
    return best;
  });
  const toFirst = async () => {
    for (let i = 0; i < 3; i++) {
      await p5.mouse.move(box.x, box.y);
      await p5.mouse.down();
      for (let k = 1; k <= 10; k++) await p5.mouse.move(box.x, box.y + k * 60);
      await p5.mouse.up();
      await p5.waitForTimeout(220);
    }
    await p5.waitForTimeout(300);
  };
  const stroke = async (steps, pause) => {
    await toFirst();
    const from = await focusedIndex();
    await p5.mouse.move(box.x, box.y);
    await p5.mouse.down();
    for (let k = 1; k <= steps; k++) {
      await p5.mouse.move(box.x, box.y - (k * 200) / steps);
      if (pause) await p5.waitForTimeout(pause);
    }
    await p5.mouse.up();
    await p5.waitForTimeout(450);
    return (await focusedIndex()) - from;
  };
  const slow = await stroke(20, 30);
  const fast = await stroke(5, 0);
  /**
   * 玩家 2026-09 在调参模拟台上把灵敏度整体调低了一档：gain 2 → 0.9、slowK 0.75 →
   * 0.45。慢拖 200px 从前走两三项，现在走一项——**这是调定的手感**，不是回归。
   *
   * 所以这一条守的是它**没有变成推不动**（≥1 项），以及下面那一条「快甩比慢拖远」。
   * 两档灵敏度这件事由后者量，不由绝对项数量。
   */
  check('慢拖也走得动（不是推不动）', slow >= 1, `慢拖 200px 走了 ${slow} 项`);
  check('同样 200px，快甩走得比慢拖远', fast > slow, `慢 ${slow} 项 / 快 ${fast} 项`);
  check('快甩也没飞到底（还停得住）', fast < ROWS - 1, `${fast} 排`);
  await p5.close();
}

// ── 4f. 每滑过一项，震一下 ──────────────────────────────────────────
//
// 玩家第四轮：「每一经过一个玩法都有一点经过每一小卡的感觉」。声音本来就有（滑过
// 一项一声 scan），这一轮补上震动。桌面浏览器没有振动马达，所以这儿把
// navigator.vibrate 换成一个记账的桩——量的是「叫了几次、每次多长」，不是真的震。
{
  const p6 = await menuPage({ slides_played_square: '1' });
  await p6.evaluate(() => {
    window.__vib = [];
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (ms) => { window.__vib.push(ms); return true; },
    });
  });
  const box = await p6.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await p6.mouse.move(box.x, box.y);
  await p6.mouse.down();
  for (let k = 1; k <= 20; k++) { await p6.mouse.move(box.x, box.y - k * 12); await p6.waitForTimeout(16); }
  await p6.mouse.up();
  await p6.waitForTimeout(500);
  const vib = await p6.evaluate(() => window.__vib);
  /**
   * **这条轴上不许有震动。**
   *
   * 曾经有过：第三轮玩家要「每一经过一个玩法都有一点经过每一小卡的感觉」，于是在声音旁
   * 边补了一记 8ms 的震动。第五轮他在调参模拟台上把震动两档（拖动中、定格时）都调成了
   * 0——「轴上零震动」是调定的结论。
   *
   * 这一条从「震了几下」翻成「一下都不许震」。翻过来而不是删掉：一条被删掉的断言拦不住
   * 「哪天有人顺手把 vibrate 加回来」，而那一下不报错、不白屏，只是每滑一项手机就抖一
   * 记——恰恰是玩家调掉的那件事。
   */
  check('轴上一下都不震（玩家调定「零震动」）', vib.length === 0, `震了 ${vib.length} 下：${[...new Set(vib)].join('/')}`);
  // 尺子：这一段真的滑动过、也真的换过聚焦项——不然「没震」只是因为什么都没发生。
  const passed = await p6.evaluate(() => document.querySelectorAll('.mode-axis > .home-icon-btn').length);
  check(`尺子：这一段真的在轴上滑过（${CARDS} 张卡都在）`, passed === CARDS, `${passed} 张`);
  await p6.close();
}

// ── 4g. 第六轮：两档灵敏度、松手的那点惯性、炸弹缩图 ───────────────
//
// 玩家 2026-09 第六轮原话：「滑动侧边的点点快捷上下滑动滚轮按照现在的灵敏度，整体
// 滑动的动画更丝滑有轻微的物理动感，然后灵敏度调稍微低一点，明显要能感受到上下滑
// 动点点要比上下滑动主菜单内容要更快速便捷」。
//
// 这一段量四件事，每一件都是真出过的事故：
//
//   · **两档灵敏度**：同一段位移，靠边那一带（拨点点）要比中间（拖卡片）走得明显
//     更远。「明显」得有个数：这儿要求 ≥ 1.2 倍（代码里是 1 ÷ CARD_K ≈ 1.39）。
//   · **屏幕最边上那一条也要拖得动**。轴从前只占 `.home-page` 的内容宽（390 的屏
//     上是 22–368），屏幕最边上那两条 22px 宽的带子按下去打到的是页面，轴一动不
//     动——而那正是拇指从边上摸过来时最常落的地方，点点就画在旁边。
//   · **点点不许跟着挪**。上面那条是靠「盒子撑到视口、点点往回缩」做的，缩错了点
//     点就会贴到屏幕边上去。所以这儿按**页面内容框**对一遍位置。
//   · **松手那点惯性**：手指还在动的时候松开，要比「停下来再松」多走一点（但只多
//     走一点）。两遍手势的轨迹一模一样，差别只有「松手前停没停」，所以量到的差就
//     是惯性本身，不掺别的。
{
  const p7 = await menuPage({ slides_played_square: '1' });
  /**
   * 每次刷新之后都要重装一遍（刷新会把这两样一起清掉）。
   *
   * **`__focus` 用上面那一份（installFocus），不在这儿再抄一遍。** 这儿原先抄过一份
   * 按**卡**插值的——两列之后同一排那两张的 cy 一模一样，那份插值跨的是「同一排的左
   * 张和右张」，读出来的数既不是排也不是卡（实测松手时读成 1.43，而画面在第 0.43
   * 排）。于是「停下来再松手就停在眼睛看着的那一项」红了一条，红的是这把尺子。
   * 两份一样的东西放两处，迟早只改一处——所以这儿只留 __atUp 那个监听。
   */
  const install = async () => {
    await installFocus(p7);
    await p7.evaluate(() => {
      // 松手**那一刻**的焦点：拿 window 的捕获阶段记，它比轴自己的 pointerup 先到。
      // 事后再用 evaluate 去问就晚了——那会儿弹簧已经在走，量到的是终点不是起点。
      addEventListener('pointerup', () => { window.__atUp = window.__focus(); }, true);
    });
  };
  await install();
  /**
   * 从头上拖一把：x 决定走哪一档（靠边＝拨点点），hold 是松手前停多久。
   *
   * 每把之前先刷新回第一项——不回的话第二把会撞上轴的端点，两把都「走到底」，
   * 量出来的是「一样远」（4e 那一段就先掉进过这个坑）。
   */
  const swipe = async (x, { dist = 240, steps = 8, wait = 12, hold = 0 } = {}) => {
    await forgetAxis(p7);
    await p7.reload({ waitUntil: 'load' });
    await p7.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
    await p7.waitForTimeout(500);
    await install();
    const y0 = 620;
    const from = await p7.evaluate(() => window.__focus());
    await p7.mouse.move(x, y0);
    await p7.mouse.down();
    for (let k = 1; k <= steps; k++) {
      await p7.mouse.move(x, y0 - Math.round((dist * k) / steps));
      if (wait) await p7.waitForTimeout(wait);
    }
    if (hold) await p7.waitForTimeout(hold);
    await p7.mouse.up();
    await p7.waitForTimeout(900);
    const r = await p7.evaluate(() => ({ atUp: window.__atUp, final: window.__focus() }));
    return { from, atUp: r.atUp, final: r.final, went: r.final - from };
  };
  const mid = await p7.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return r.left + r.width / 2;
  });
  /**
   * 两条路各量各的，最后比的是**每走一项要多少手指位移**，不是「同样位移走了
   * 几项」。
   *
   * 后者在这儿会说谎：滚轮 240px 能翻十八项，可轴上一共才十四项——量出来是「到
   * 头了」（13），再拿它去除卡片的 7，得到 1.86，看着两者差不多。换成 px/项就
   * 没有这回事：滚轮拿一把不会到头的 120px 量，卡片拿 240px 量，各自算各自的斜
   * 率。
   */
  const card = await swipe(mid, { dist: 240 });
  const rail = await swipe(6, { dist: 120 });
  // 先立住尺子：两边本身都得真走得动，不然下面那条是拿 0 做除数。
  check('拖卡片：240px 真的走得动（下面那条才有意义）', card.went >= 3, `走了 ${card.went.toFixed(2)} 项`);
  check(
    '屏幕最边上那一条也拖得动（拇指从边上摸过来那一下）',
    rail.went >= 3,
    `x=6，120px 走了 ${rail.went.toFixed(2)} 项`,
  );
  const cardPer = 240 / card.went;
  const railPer = 120 / rail.went;
  check(
    '拨点点和拖卡片是两个灵敏度，而且差得出来（每项的手指位移差一倍以上）',
    railPer * 2 <= cardPer,
    `卡片 ${cardPer.toFixed(1)}px/项　点点 ${railPer.toFixed(1)}px/项　＝ 快 ${(cardPer / railPer).toFixed(1)} 倍`,
  );
  /**
   * 滚轮是**位置映射**：手指原路退回去，轴也原路退回来。
   *
   * 这一条把「两个控件」钉死了——卡片那条带加速度，原路退回去是回不到原点的
   * （快拨出去、慢拨回来，净走一段）。只有位置映射的滚轮才严格可逆，所以它一
   * 旦被改回「同一条路乘个数」，这一条立刻红。
   */
  // 先忘掉「上次停在哪一项」：不抹的话这一把从上一段停的地方（多半已经到底）开
  // 始，拨出去就撞在端点上，「原路退回来」量的是橡皮筋不是映射。
  await forgetAxis(p7);
  await p7.reload({ waitUntil: 'load' });
  await p7.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await p7.waitForTimeout(500);
  await install();
  const trip = await (async () => {
    const y0 = 620;
    const from = await p7.evaluate(() => window.__focus());
    /**
     * 一把 52px ＝ 四排（点点那条是一比一，一排 13px，见 4j）。
     *
     * E18 之前这儿是 120px：那时候轴有 12 站，拨九项还在轴上。两列之后只有 6 站，同样
     * 120px 拨到第九排——轴上没有第九排，于是整把手势落在**橡皮筋**里，而橡皮筋当然不
     * 可逆（拉出去 0.9 项、退回来只收 0.9 项的一部分）。量出来是「退回来差一项」，看着
     * 像位置映射坏了，其实是这把手势根本没在量位置映射。
     */
    await p7.mouse.move(6, y0);
    await p7.mouse.down();
    for (let k = 1; k <= 10; k++) { await p7.mouse.move(6, y0 - Math.round(k * 5.2)); await p7.waitForTimeout(16); }
    const far = await p7.evaluate(() => window.__focus());
    const lit = await p7.evaluate(() => document.querySelector('.mode-axis').classList.contains('mode-axis--rail'));
    for (let k = 9; k >= 0; k--) { await p7.mouse.move(6, y0 - Math.round(k * 5.2)); await p7.waitForTimeout(16); }
    const home = await p7.evaluate(() => window.__focus());
    await p7.mouse.up();
    await p7.waitForTimeout(500);
    const off = await p7.evaluate(() => document.querySelector('.mode-axis').classList.contains('mode-axis--rail'));
    return { from, far, home, lit, off };
  })();
  check('滚轮拨得出去（下面那条才有意义）', trip.far - trip.from >= 3, `从 ${trip.from.toFixed(2)} 拨到 ${trip.far.toFixed(2)} 排`);
  check(
    '滚轮是位置映射：手指原路退回去，轴也回到原处',
    Math.abs(trip.home - trip.from) < 0.05,
    `出发 ${trip.from.toFixed(2)} → 退回来 ${trip.home.toFixed(2)} 项`,
  );
  check('拨的时候那一列点子亮着（看得见自己抓住了哪一个）', trip.lit === true);
  check('松手就灭（不会一直亮着）', trip.off === false);
  // 反证：拖中间的卡片不该点亮点点——不然「亮」就不是在说「你抓住的是滚轮」。
  await forgetAxis(p7);
  await p7.reload({ waitUntil: 'load' });
  await p7.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await p7.waitForTimeout(500);
  const cardLit = await (async () => {
    const y0 = 620;
    await p7.mouse.move(mid, y0);
    await p7.mouse.down();
    for (let k = 1; k <= 6; k++) { await p7.mouse.move(mid, y0 - k * 20); await p7.waitForTimeout(16); }
    const lit = await p7.evaluate(() => document.querySelector('.mode-axis').classList.contains('mode-axis--rail'));
    await p7.mouse.up();
    return lit;
  })();
  check('拖中间的卡片不点亮点点（亮着就是「你抓的是滚轮」）', cardLit === false);
  /**
   * 点点贴**屏幕边**：离视口 6（轨）+ 7（半个轨宽）＝ 13px。
   *
   * E18 之前这一条量的是另一个位置——「`.home-page` 内容框左边 + 13」（390 的屏上 35）：
   * 轴为了「屏幕最边上那两条也能拖」横向撑到视口，点点再用 `--axis-bleed-*` 缩回来，于
   * 是画在正文那一栏的边上。一排两张之后那个位置被左右两列占了（左列的图放大到 1.22
   * 倍从 x 26.6 起，360 的屏），点子只能退到真正的屏幕边。见 style.css 的 `.axis-rail--l`。
   *
   * 两条一起量：位置对，而且**没有因此撑出横向滚动**。
   */
  const dots = await p7.evaluate(() => {
    const dl = document.querySelector('.axis-rail--l .axis-dot').getBoundingClientRect();
    const dr = document.querySelector('.axis-rail--r .axis-dot').getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    return {
      left: dl.left + dl.width / 2, want: 13,
      right: dr.left + dr.width / 2, wantR: vw - 13,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    };
  });
  check(
    '点点退到屏幕边上，给两列让出地方（E18）',
    Math.abs(dots.left - dots.want) <= 1.5 && Math.abs(dots.right - dots.wantR) <= 1.5,
    `左 ${dots.left.toFixed(1)}（该在 ${dots.want.toFixed(1)}）/ 右 ${dots.right.toFixed(1)}（该在 ${dots.wantR.toFixed(1)}）`,
  );
  check('轴撑到视口也没撑出横向滚动', dots.overflow === 0, `多出 ${dots.overflow}px`);

  /**
   * 惯性：同一把手势，一遍松手时手还在动，一遍停 150ms 再松。
   *
   * 行程从 240px（默认）缩到 180px，因为两列之后轴只有 6 站。实测这四档：
   *
   *   120px → 甩 1 / 放 0（差 1，顶着下面那条的门槛，亚像素噪声就能让它红）
   *   180px → 甩 3 / 放 2（差 1，都没到端点 —— 用这一档）
   *   240px → 甩 5 / 放 3（甩**撞在最后一排上**：差看着是 2，其实是橡皮筋夹出来的。
   *            封顶那条于是变成假绿 —— 闸没了也照样停在 5）
   *   300px → 甩 5 / 放 5（两遍都到底，差 0）
   *
   * 所以挑的是「两遍都没碰到端点」的那一档：量到的差才真的是惯性本身。
   */
  const fling = await swipe(mid, { dist: 180, steps: 6, wait: 6 });
  const put = await swipe(mid, { dist: 180, steps: 6, wait: 6, hold: 150 });
  check(
    '手还在动的时候松开，会比「停下来再松」多滑一点（这就是那点物理动感）',
    // 0.95 不是 1：两个读数都是按**真实像素位置**插出来的，停在同一排上也可能差出
    // 几个千分位（亚像素）。门槛卡在整数上，等于让它掷硬币。
    fling.final - put.final >= 0.95,
    `甩 ${fling.final.toFixed(0)} / 放 ${put.final.toFixed(0)}（松手时都在 ${fling.atUp.toFixed(2)}）`,
  );
  /**
   * 滑行的封顶。玩家把 FLING_MS 从 18 调到了 **56**（松手那一下多滑三倍远），于是它现在
   * 稳稳地顶在 FLING_MAX（2 项）上——从前是顶不到的。
   *
   * 所以这一条钉的是 **FLING_MAX 那道闸还在**，而不是「多走了不到两项」：闸没了的话一
   * 甩就飞过半条轴，而那正是玩家早先点名修掉的事。容差给 0.05 项：`put.final` 落在整项
   * 上、`fling.final` 也落在整项上，但两者之间还隔着一次锁定（lockRadius）的取整。
   */
  check(
    '但也只多滑一点，不会自己飞走好几项（顶在 FLING_MAX = 2 项上）',
    fling.final - put.final <= 2.05,
    `多走 ${(fling.final - put.final).toFixed(2)} 项`,
  );
  check(
    '停下来再松手，就停在眼睛看着的那一项（不会凭空跳一格）',
    Math.abs(put.final - Math.round(put.atUp)) < 0.01,
    `出发 ${put.from.toFixed(2)} 松手时 ${put.atUp.toFixed(2)} → 停在 ${put.final.toFixed(2)}；甩那把 出发 ${fling.from.toFixed(2)} 松手 ${fling.atUp.toFixed(2)} → ${fling.final.toFixed(2)}`,
  );
  await p7.close();
}

// ── 4h. 炸弹那张卡：轴上是那枚炸弹图标，不再是整块面板缩小 ──────────
//
// 第 18 推第 3 条：手机主菜单上那张炸弹卡换成玩家给的图标（src/assets/icons/bomb-badge.svg：
// 砖红圆角方块里一颗白色星芒）。从前这一格画的是整块炸弹面板缩小（.home-bomb-mini 里一块
// .bomb-panel，六枚小片挤在一格里，每枚不到 20px），这一节量的是那块缩图「三层等高、整个
// 装得进格子」——玩家 2026-09 报过最下面那层被卡掉一半。缩图撤了，那几条一起撤；换成量这
// 张卡现在画的是不是那枚图标：
//   · 格子里是一枚 svg，不是 .bomb-panel，里面也没有一颗 .bomb-chip（按下去开的是挑选窗，
//     卡上不该有能单独被按到的小片）；
//   · 是玩家那一枚：一个圆角方块（rect 带 rx）＋ 一颗星，两个颜色——白和砖红 #BE411A（文件
//     里写的是 display-p3，customIcons 的 sRGBOnly 换算出来正是这个值）；
//   · 没有 <title>（不然悬停会冒出「编组」两个字，读屏也念它）。
// 10-09 补充方案 7-17 起这一枚换成玩家指定的 bomb-menu.svg（1026 见方，星角是圆的）：星从 polygon
// 变成了 path，所以「一颗星」数的是 polygon 和 path 合起来一个；别的几条照旧。
{
  const p8 = await menuPage({ slides_played_square: '1' });
  const m = await p8.evaluate(() => {
    const mini = document.querySelector('.mode-axis .home-bomb-mini');
    if (!mini) return null;
    const art = mini.querySelector(':scope > .home-icon-art');
    const kid = art && art.firstElementChild;
    const fills = kid ? [...kid.querySelectorAll('[fill]')].map((e) => e.getAttribute('fill').toLowerCase()).filter((f) => f !== 'none') : [];
    return {
      kind: kid ? kid.tagName.toLowerCase() : '（空）',
      panels: mini.querySelectorAll('.bomb-panel').length,
      chips: mini.querySelectorAll('.bomb-chip').length,
      roundRect: kid ? [...kid.querySelectorAll('rect')].some((r) => Number(r.getAttribute('rx')) > 0) : false,
      star: kid ? kid.querySelectorAll('polygon, path').length : 0,
      fills: [...new Set(fills)],
      title: kid ? kid.querySelectorAll('title').length : -1,
      label: mini.getAttribute('aria-label') || '',
    };
  });
  check('炸弹那张卡找得到（下面几条才有意义）', !!m, m ? m.kind : '没找到');
  if (m) {
    check('卡里画的是一枚 svg（不再是整块面板缩小）', m.kind === 'svg' && m.panels === 0, `${m.kind}，面板 ${m.panels} 块`);
    check('卡上没有能单独被按到的小片', m.chips === 0, `${m.chips} 枚`);
    check('是玩家给的那一枚：圆角方块 ＋ 一颗星', m.roundRect && m.star === 1, `圆角方块 ${m.roundRect}，星 ${m.star} 颗`);
    check('两个颜色：白和砖红 #BE411A（p3 换算之后）',
      m.fills.length === 2 && m.fills.includes('#ffffff') && m.fills.includes('#be411a'), m.fills.join(' / '));
    check('没有 <title>（悬停不冒「编组」，读屏不念它）', m.title === 0, String(m.title));
    check('读屏名照旧是「基础炸弹」那一档的名字', m.label.length > 0, m.label);
  }
  await p8.close();
}

// ── 4i. 回到主菜单，停在他离开时那一项 ──────────────────────────────
//
// 玩家 2026-09 定的：「停在你上次看的那一项」。主菜单每次都是**重画**的（轴活不
// 到下一次），所以位置记在 menu.ts 的 axisFocus 里，再存一份到 sessionStorage。
//
// 存那一份是给 iPhone 的：Safari 切到后台过一会儿会把整个标签页丢掉重新载入——玩
// 家自己什么都没做，回来却从第一张开始。只记在模块变量里的话，这道门的「退回来
// 还在」是绿的，而真机上那条路是红的。所以这儿**刷新一次再量一遍**。
//
// 同时也量反面：**新开一个标签页要从第一张开始**。用 sessionStorage 不用
// localStorage 就是为了这个——隔天再来还停在第九张上是另一种「意料之外的界面」。
{
  const p9 = await menuPage({ slides_played_square: '1' });
  // 停在**哪一排**（E18）。一排两张都在焦点上，所以顺带把这一排的名字一起报出来。
  const focusedNow = () => p9.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    if (!host) return null;
    const hr = host.getBoundingClientRect();
    const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);  // 选中线，见 shot 里那段
    const byRow = new Map();
    for (const el of [...host.children]) {
      if (!el.classList.contains('home-icon-btn')) continue;
      const r = el.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      const key = Math.round(cy * 2) / 2;
      if (!byRow.has(key)) byRow.set(key, { cy, names: [] });
      byRow.get(key).names.push(el.getAttribute('aria-label'));
    }
    const rows = [...byRow.values()].sort((a, b) => a.cy - b.cy);
    let best = -1, bd = 1e9;
    rows.forEach((r, i) => { const d = Math.abs(r.cy - mid); if (d < bd) { bd = d; best = i; } });
    return { i: best, name: rows[best] ? rows[best].names.join(' / ') : null };
  });
  /**
   * 这一段要滑到哪一项：**第一张「按下去真的会换一页」的卡**（下标 ≥ 1）。
   *
   * 不是随便滑几项就行。轴上的卡按下去分三种去处，只有一种会离开主菜单：
   *   · 基础棋盘 / 多人游玩 / 布局 / 计时 / 炸弹 → 换一页（这一段要的就是它）；
   *   · 从前计时、炸弹是就地弹一个居中的选择窗（`data-reopen`），主菜单还在——计时 2026-09、
   *     炸弹 10-08 方案 3-G 都改成了整页，下面那句 `!el.dataset.reopen` 如今谁也不拦，留着给
   *     哪天再有就地弹窗的卡；
   *   · 锁着的那几张 → 弹订阅窗，主菜单也还在。
   * 从前这儿是「滑 42px，点焦点上那一张」，落在下标 3 上，而那时候下标 3 恰好是
   * 多人游玩。2026-09 删了三角那副基础棋盘（《侵蚀阶梯》v1.2 PR-6），整条链往前挪
   * 了一位，下标 3 变成计时挑战——点下去弹的是选择窗，「离开了主菜单」当场红，红的
   * 是尺子不是代码。所以改成**按去处找**，不按下标数。
   */
  //
  // 两列之后还多一条（E18）：这张卡得在**第 0 排以外**（`i >= COLS`）。轴一开始就停在
  // 第 0 排，挑中同一排的卡就等于没挪——下面「退回来还在原处」于是自己成立（停在第 0
  // 排怎么退都在第 0 排），一条空绿。
  const navIdx = await p9.evaluate((cols) => {
    const cards = [...document.querySelectorAll('.mode-axis > .home-icon-btn')];
    return cards.findIndex(
      (el, i) => i >= cols && !el.classList.contains('home-icon-btn--locked') && !el.dataset.reopen,
    );
  }, COLS);
  const navRow = Math.floor(navIdx / COLS);
  check('第 0 排之外找得到一张「按下去会换一页」的卡（下面几条才有意义）', navIdx >= COLS, `第 ${navIdx} 张，第 ${navRow} 排`);
  /**
   * 往下挪到它：**拨侧边那条点点**，不是拖中间的卡片。
   *
   * 从前这儿拖的是卡片，一把 54px、拨三把。第七轮把两条路分开之后，卡片那条
   * 明显钝了（玩家要的「灵敏度稍微低一点」），54px 一项都不走——这一段于是停在
   * 第 0 项，后面「退回来还在原处」就成了空话（停在 0 怎么退都在 0）。
   * 点点那条是一比一的（一项 13px，见 4j 那一节），所以直接按项数算像素。
   */
  const RAIL_PITCH = 13;
  await p9.mouse.move(6, 620);
  await p9.mouse.down();
  const px = navRow * RAIL_PITCH;
  for (let k = 1; k <= 6; k++) { await p9.mouse.move(6, 620 - (k * px) / 6); await p9.waitForTimeout(30); }
  await p9.waitForTimeout(160);
  await p9.mouse.up();
  await p9.waitForTimeout(600);
  const left = await focusedNow();
  // 先立前提：真的挪开了，而且停在那张会换页的卡上。停在第 0 项的话，下面两条
  // 「还在原处」自己就成立了。
  check('先滑到那一排（下面几条才有意义）', left && left.i === navRow,
    `停在第 ${left?.i} 排 ${left?.name}（该是第 ${navRow} 排）`);
  // 点**那一张**，不是「离选中线最近的那张」：一排两张离选中线一样近，取最近的会挑到
  // 同排的另一张——而那一张可能是弹选择窗的（计时、炸弹），于是「离开了主菜单」当场红。
  await p9.evaluate((i) => {
    [...document.querySelectorAll('.mode-axis > .home-icon-btn')][i].click();
  }, navIdx);
  await p9.waitForTimeout(1200);
  check('点进去了（离开了主菜单）', !(await p9.$('.mode-axis')));
  await p9.evaluate(() => history.back());
  await p9.waitForSelector('.mode-axis .home-icon-btn', { timeout: 15000 });
  await p9.waitForTimeout(700);
  const back = await focusedNow();
  check(
    '退回主菜单：还停在他离开时那一排',
    back && left && back.i === left.i,
    `走的时候 ${left?.name}（第 ${left?.i} 排）/ 回来 ${back?.name}（第 ${back?.i} 排）`,
  );
  // iPhone 把标签页丢掉重载的那条路。
  await p9.reload({ waitUntil: 'load' });
  await p9.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await p9.waitForTimeout(700);
  const reloaded = await focusedNow();
  check(
    '刷新之后也还在那一项（iPhone 会自己把标签页丢掉重载）',
    reloaded && left && reloaded.i === left.i,
    `${reloaded?.name}（第 ${reloaded?.i} 项）`,
  );
  await p9.close();
  // 反面：另开一个标签页，从第一张开始。
  const p10 = await menuPage({ slides_played_square: '1' });
  const fresh = await p10.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);  // 选中线，见 shot 里那段
    let bd = 1e9, idx = -1, i = -1, name = '';
    for (const el of [...host.children]) {
      if (!el.classList.contains('home-icon-btn')) continue;
      i++;
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top + r.height / 2 - mid);
      if (d < bd) { bd = d; idx = i; name = el.getAttribute('aria-label'); }
    }
    return { i: idx, name };
  });
  // 第一张从第 19 推起是《每日挑战》（独占第 0 站），从前是基础方块。
  check('新开一个标签页还是从第一张（每日挑战）开始', fresh.i === 0, `${fresh.name}（第 ${fresh.i} 项）`);
  await p10.close();
}

// ── 4j. 慢半拍不等于选不准 ──────────────────────────────────────────
//
// 玩家第十三轮把拖动改成了「手指移动一个目标值，画面每帧追它」（modeAxis 的
// aimFocus + engine/axisMotion 的 damp）。这一节守的是那件事**唯一的风险**：
//
//   · **落点不许跟着慢。** 松手时 round 的是目标值，不是还落后着的画面值。慢慢
//     拖到某一张、停住、松手，停的必须还是那一张——这是玩家最怕的「选不准」。
//   · **点点那条路一点都不许慢。** 「那一列点子贴着手指走」是他第七轮点名要的，
//     追赶只给中间那一大片。
//
// 两条都配了反证，免得写成假绿：精度那条量的是「停住之后画面在哪、松手停在
// 哪」，两个数一起打出来；点点那条旁边紧跟着同样手法量卡片那条路——它要是也
// 「一帧之内就到位」，说明追赶根本没生效，上面那条就白绿了。
{
  const p10 = await menuPage({ slides_played_square: '1' });
  const install = () => installFocus(p10);
  const midX = await p10.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return r.left + r.width / 2;
  });
  /** 从第 from 项开始重新载入（轴记着上次停在哪，见 menu.ts 的 AXIS_KEY）。 */
  const startAt = async (from) => {
    await p10.evaluate((i) => {
      try { sessionStorage.setItem('slides_axis_focus', String(i)); } catch { /* 无痕 */ }
    }, from);
    await p10.reload({ waitUntil: 'load' });
    await p10.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
    await p10.waitForTimeout(500);
    await install();
    // 数轴收到了哪些指针事件、按下去的是谁、焦点在谁身上——一个行为都不改，红的时候
    // 打印出来。第 19 推上线后 CI 的 Chrome 151 上「拖回第一排」卡在第 2 排（本机 141
    // 从来不卡），就是靠它看出来的：第一把之后每按一次都只来两条 move 就是一条
    // pointercancel——浏览器把这一把收走、改成拖字了（见下面那两条和 style.css 的
    // .mode-axis）。cancel 那个数现在也是一条断言。
    await p10.evaluate(() => {
      const host = document.querySelector('.mode-axis');
      const n = { down: 0, move: 0, up: 0, cancel: 0, lost: 0, got: 0 };
      window.__ptr = { n, lastDown: '', downs: [] };
      const tag = (t) => (t && t.className && typeof t.className === 'string' ? t.className.split(' ').slice(0, 2).join('.') : t?.tagName || '?');
      host.addEventListener('pointerdown', (e) => { n.down++; window.__ptr.lastDown = tag(e.target) + '@' + Math.round(e.clientX) + ',' + Math.round(e.clientY) + '/' + e.pointerType + '#' + e.pointerId; }, true);
      host.addEventListener('pointermove', () => { n.move++; }, true);
      host.addEventListener('pointerup', () => { n.up++; }, true);
      host.addEventListener('pointercancel', () => { n.cancel++; }, true);
      host.addEventListener('lostpointercapture', () => { n.lost++; }, true);
      host.addEventListener('gotpointercapture', () => { n.got++; }, true);
    });
  };
  /** 诊断：此刻轴收到过的指针事件、最后一次按下去落在谁身上、焦点在谁身上。 */
  const ptrNow = () => p10.evaluate(() => {
    const a = document.activeElement;
    const ae = a ? (a.getAttribute && a.getAttribute('aria-label')) || a.className || a.tagName : '';
    return { ...window.__ptr?.n, lastDown: window.__ptr?.lastDown, active: String(ae).slice(0, 40) };
  });
  /**
   * **慢慢**拖到第 k 项，停住，松手。
   *
   * 一步 20px、每步停 120ms ＝ 0.17 px/ms，比「慢拖」那一档的判定线还慢。每一步
   * 之后都给足时间让画面追齐再看走到哪儿了——这才叫「拖到第 k 张」：屏幕上那一张
   * 真的落在选中线上，不是手指已经过去了而画面还在后头。
   *
   * 手指走到屏幕顶上就松一次手再从下面重新抓（松手前已经停了 120ms，按
   * FLING_STALE 算作「放下」，不投影，所以中途重抓不会把落点带偏）。
   */
  const slowTo = async (from, k) => {
    await startAt(from);
    // 起手点和上下边界都躲开招牌和底排：那两块板子画在轴**上面**（玩家第三轮
    // 要的「卡从它们底下滑过」），手指落在它们身上，pointerdown 根本到不了轴。
    // 头一版把起手点写在 760，正好压在底排（顶在 744）上——量出来是「一步都没
    // 走」，红的是尺子不是代码。
    const y0 = 450;
    const dir = k > from ? -1 : 1; // 手指往上 ＝ 索引变大
    let y = y0;
    await p10.mouse.move(midX, y);
    await p10.mouse.down();
    let f = await p10.evaluate(() => window.__focus());
    const trail = [`起手 ${f.toFixed(2)}`];
    /**
     * 步数上限。玩家 2026-09 把灵敏度调低了一档（gain 2 → 0.9、slowK 0.75 → 0.45），
     * 同样一步 20px 走的项数只有从前的四成左右——160 步到不了最后一项了（实测差一项，
     * 于是这一条红，红的是尺子不是代码）。
     *
     * 每一步带 120ms 等待，所以这个数直接决定这一段的墙上时间。到了目标就 break，所以
     * 抬高它只在真的需要的时候才花时间。
     */
    for (let guard = 0; guard < 420; guard++) {
      if (dir < 0 ? f >= k - 0.12 : f <= k + 0.12) break;
      y += dir * 20;
      if (y < 210 || y > 700) {
        // 到屏幕边了：松一次手，从头再抓一把（见上面那段）。
        const before = f;
        await p10.mouse.up();
        await p10.waitForTimeout(700);
        if (trail.length < 12) {
          const after = await p10.evaluate(() => window.__focus());
          trail.push(`松手前 ${before.toFixed(2)} → 定格 ${after.toFixed(2)} ${JSON.stringify(await ptrNow())}`);
        }
        y = y0;
        await p10.mouse.move(midX, y);
        await p10.mouse.down();
      } else {
        await p10.mouse.move(midX, y);
      }
      await p10.waitForTimeout(120);
      f = await p10.evaluate(() => window.__focus());
    }
    await p10.waitForTimeout(150); // 停住：画面追齐（AXIS_SETTLE_LAMBDA）
    const seen = await p10.evaluate(() => window.__focus());
    await p10.mouse.up();
    await p10.waitForTimeout(900);
    const final = await p10.evaluate(() => window.__focus());
    return { seen, final, trail, cancel: (await ptrNow()).cancel ?? 0 };
  };
  // 单位是**排**（E18）：__focus 读的是排，目标也得按排给，不然「拖到第 11 项」在一条
  // 只有 6 排的轴上永远到不了，红的是尺子不是代码。
  const LAST = ROWS - 1;
  let cancels = 0;
  for (const [from, k, label] of [[0, Math.floor(ROWS / 2), '中间那排'], [0, LAST, '最后一排'], [LAST, 0, '第一排']]) {
    const r = await slowTo(from, k);
    cancels += r.cancel;
    const ok = Math.abs(r.final - k) < 0.01 && Math.abs(r.seen - k) < 0.35;
    check(
      `慢慢拖到${label}（第 ${k} 排）、停住、松手，就停在那一排`,
      ok,
      `松手时画面在 ${r.seen.toFixed(2)} → 停在 ${r.final.toFixed(2)}`,
    );
    if (!ok) for (const line of r.trail) console.log('      诊断  ' + line);
  }
  /**
   * 上面三把为什么到得了：鼠标拖轴不会顺手选中字。
   *
   * 第 19 推上线后 CI 上红过一次：Chrome 151 上往下拖一把，把每日挑战那张卡底下的
   * 「每日挑战」四个字选中了；之后每一把都按在选区上，浏览器改成「拖字」、派一条
   * pointercancel，轴再也拖不动。本机的 141 只留一个光标，所以那一条在本机一直是绿
   * 的——**第一条不看浏览器版本**，CSS 那一句被删掉在哪儿都红；第二条量的是后果，
   * 哪个版本把手势收走都算。
   */
  const axisUserSelect = await p10.evaluate(() => getComputedStyle(document.querySelector('.mode-axis')).userSelect);
  check('轴上选不了字（user-select: none——不然鼠标拖一把就选中卡底下的字，下一把成了拖字）', axisUserSelect === 'none', axisUserSelect);
  check('鼠标在轴上拖了这么多把，浏览器一次都没把手势收走（pointercancel 0 次）', cancels === 0, `${cancels} 次`);
  /**
   * 点点那条路：**没有阻尼，但一帧也跨不过一排**（10-08 方案 3-D-4）。
   *
   * 一口气挪四颗点的间距（4 × RAIL_PITCH ＝ 52px），一路逐帧录、追齐之后再量一次。从前（2026-09）
   * 这一条量的是「一帧之内就到位」——一帧跳四排，那正是方案 3-D-4 禁止的瞬时置位（「换行必须经
   * 过过渡动画」）。现在点点那条路照旧不阻尼（追齐之后正好挪四排，一点不少），只是每秒最多走
   * AXIS_VMAX_ROWS 排。
   *
   * **「每一帧走了多少」是逐帧录下来量的，不是「两帧之后看一眼」。** 头一版这么量过：等两帧，
   * 断言「不满一排」——本机量出来正好 1.00 排，红了。不是限速没生效：Playwright 那一条
   * mouse.move 回来、evaluate 再挂上两帧，中间其实已经过去三四帧；而画面上的位置还要过一道
   * 锁定（lockFocus：两排之间那一段斜率是 2.27，一越过去就贴到下一排上），读数于是正好停在 1。
   * 「几帧之后看一眼」量的是 CDP 往返有多快，不是轴，所以换成和 recordSkew 一样的录法：开一条自
   * 己的 rAF，从按下到追齐每一帧记一次画出来的位置，量相邻两帧差得最多的那一下。
   *
   * 为什么画面上也不会超过一排：锁定是单调的、每隔一排重复一次（g(f+1) = g(f)+1），所以原始焦
   * 点一帧走不满一排（chase 封着：每秒 15 排、一帧最长按 64ms 算，0.96 排），画出来的位置一帧
   * 也走不满一排。
   */
  const oneShot = async (x, px) => {
    await startAt(0);
    await p10.mouse.move(x, 450); // 同样躲开底排，见 slowTo 那段
    await p10.mouse.down();
    const before = await p10.evaluate(() => window.__focus());
    await p10.evaluate(() => {
      window.__trail = [window.__focus()];
      window.__trailOn = true;
      const tick = () => {
        if (!window.__trailOn) return;
        window.__trail.push(window.__focus());
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await p10.mouse.move(x, 450 - px);
    await p10.waitForTimeout(400); // 追齐之后再看一眼：这一把本来该走多远
    const settled = await p10.evaluate(() => window.__focus());
    const trail = await p10.evaluate(() => {
      window.__trailOn = false;
      return window.__trail;
    });
    await p10.mouse.up();
    await p10.waitForTimeout(900);
    let maxStep = 0;
    let moving = 0;
    for (let i = 1; i < trail.length; i++) {
      const d = Math.abs(trail[i] - trail[i - 1]);
      maxStep = Math.max(maxStep, d);
      if (d > 1e-3) moving++;
    }
    return { before, settled, maxStep, moving, frames: trail.length };
  };
  const railShot = await oneShot(6, 4 * 13);
  check(
    '拨点点：追齐之后正好挪了四排（这条路不阻尼）',
    Math.abs(railShot.settled - (railShot.before + 4)) < 0.15,
    `追齐之后 ${railShot.settled.toFixed(2)}（该 ${(railShot.before + 4).toFixed(2)}）`,
  );
  // 「不超一排」留 0.02 的余量：__focus 是按卡片中心线性插出来的读数，鱼眼下各排间距不等，
  // 插值本身有百分之一上下的出入。一帧跳四排（从前那样）是 4.00，差得远。
  check(
    '拨点点：逐帧录下来，没有哪一帧跳过一排（10-08 方案 3-D-4 禁止瞬时置位）',
    railShot.maxStep <= 1.02,
    `单帧最多走了 ${railShot.maxStep.toFixed(2)} 排（录了 ${railShot.frames} 帧）`,
  );
  // 尺子：四排是好几帧走完的，不是录漏了。一帧不超一排、一共走四排，至少要动四帧。
  check(
    '尺子：这四排是分好几帧走完的（录到的「在动」的帧 ≥ 4）',
    railShot.moving >= 4,
    `在动的帧 ${railShot.moving}`,
  );
  /**
   * 卡片那一把用 200px，不是上面那 52px。
   *
   * 52px 是照**点点**那条路量的：它是绝对映射，13px 就是一项，四颗点正好 52px。卡片那条
   * 路要过 gain / speedK 两道折（现在 0.9 × 0.45），52px 只值 0.14 项——而锁定半径是
   * 0.28，比它还大，所以画面一格都不动（头一版这么写，量出来「走了 0.00 项」）。
   *
   * 两条路的**像素→项**换算本来就不同，这一段量的也不是它：量的是**时间**——两帧之内到
   * 没到位。所以卡片这一把只要大到能过锁定半径就行。
   */
  const cardShot = await oneShot(midX, 200);
  /**
   * **卡片那条路：同样逐帧量，没有哪一帧跳过一排。**
   *
   * 这一条从前（第十三轮起）量的是「慢半拍」：同样一把，两帧之内只走一小截、追齐之后才到——卡
   * 片有追赶、点点没有，两条路不一样才说明追赶真的生效了。2026-09 玩家把 lerp 拉到 1，它翻成
   * 「两帧之内就到位」。10-08 方案 3-D-4 把 lerp 拉回 0.12，照理该翻回去——**可这一回翻不回去
   * 了**：同一个方案还加了每秒 15 排的速度封顶，这一把要走四排，两条路（有阻尼、没阻尼）头几
   * 帧都被封顶按着、走得一样快，「两帧之后还没到」在 lerp 1 下照样成立。量的东西分不出被测的
   * 那件事，这条门就是假绿。尾巴（阻尼那一段越走越慢）也看不见：最后那零点几排落在锁定死区
   * 里，画出来的位置一动不动。
   *
   * 所以这儿只量两条路共有的那条规矩（方案 3-D-4：「行切换由弹簧驱动、禁止瞬时置位」），和
   * 点点那一把同一个量法。**阻尼本身（lerp 是 0.12、λ 由它反推、帧率无关）由
   * check-axis-motion 钉住**——那儿是纯函数，量得出来。
   */
  check(
    '拖卡片：逐帧录下来，没有哪一帧跳过一排（10-08 方案 3-D-4 禁止瞬时置位）',
    cardShot.maxStep <= 1.02,
    `单帧最多走了 ${cardShot.maxStep.toFixed(2)} 排（录了 ${cardShot.frames} 帧）`,
  );
  check(
    '尺子：卡片那一把也是分好几帧走完的（录到的「在动」的帧 ≥ 4）',
    cardShot.moving >= 4,
    `在动的帧 ${cardShot.moving}`,
  );
  // 尺子：这一把真的把轴拖动了，不然上面那条在「两个都没动」时也是绿的。
  check(
    '尺子：这一把真的走了（不是两个都没动）',
    Math.abs(cardShot.settled - cardShot.before) > 0.3,
    `走了 ${(cardShot.settled - cardShot.before).toFixed(2)} 项`,
  );
  /**
   * 橡皮筋：越拉越难拉，但**没有墙**。
   *
   * 曲线本身有 check-axis-motion 守着（纯函数）。这儿量的是摆到真 DOM 上之后：
   *
   *   · **没有墙**——拉 2000px 要比拉 400px 露出得更多。旧那版线性打折 + 0.55
   *     一刀切，两者会**一模一样**（都顶在墙上），所以这一条正是那次改动的反证。
   *   · **但也有个头**——渐近线 RUBBER_D（1.2 项）永远到不了。
   *
   * 量的单位是「项」：拿当时最上面两张卡的间距当一项换算。轴上的间距本来就随
   * 鱼眼变，所以这一条留了余量，它防的是「拉到天上去」，不是量 1.2 这个数。
   */
  const pull = async (px) => {
    await startAt(0);
    await p10.mouse.move(midX, 300);
    await p10.mouse.down();
    for (let k = 1; k <= 10; k++) await p10.mouse.move(midX, 300 + Math.round((px * k) / 10));
    await p10.waitForTimeout(300); // 等画面追齐（见 AXIS_SETTLE_LAMBDA）
    const held = await p10.evaluate(() => {
      const host = document.querySelector('.mode-axis');
      const hr = host.getBoundingClientRect();
      const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);
      // 按**排**取（E18）：按卡取会取到同一排那两张，间距 0，算出来是 Infinity。
      const cs = window.__rowCys();
      // 「露出了几排」＝ 第一排离选中线多远，除以当时最上面两排的间距。
      return { out: (cs[0] - mid) / Math.abs(cs[1] - cs[0]) };
    });
    await p10.mouse.up();
    await p10.waitForTimeout(900);
    const back = await p10.evaluate(() => window.__focus());
    return { out: held.out, back };
  };
  const far = await pull(2000);
  const near = await pull(400);
  check(
    '用力拉和轻轻拉不一样远（没有墙——旧那版这两个数会一模一样）',
    far.out - near.out > 0.08,
    `拉 2000px 露出 ${far.out.toFixed(3)} 项，拉 400px 露出 ${near.out.toFixed(3)} 项`,
  );
  check(
    '但拉不过那条渐近线（1.2 项）',
    far.out > 0.6 && far.out < 1.45,
    `${far.out.toFixed(3)} 项`,
  );
  check('松手弹回第一张', Math.abs(far.back) < 0.01 && Math.abs(near.back) < 0.01,
    `${far.back.toFixed(3)} / ${near.back.toFixed(3)}`);
  await p10.close();
}

// ── 4k. 速度倾斜：慢挑不歪、快甩微歪、停下回正 ────────────────────
//
// 玩家第十三轮：轴要有「有重量、被甩动」的感觉。鱼眼的形变只跟**位置**走——甩得
// 再快，定格那一瞬和慢慢拖过去一模一样。倾斜是这条轴上速度的唯一出口
// （engine/axisMotion 的 skewFor，三个常数的出处在那儿）。
//
// 四条一起量，缺一条就能成假绿：真的歪了（没歪＝白做）、不超过封顶（歪过头是
// 另一种事故）、停下来回正（不回正就是整个菜单永远斜着）、死区以下不歪。
// reduced-motion 下「一度都不许有」那一条在第 8 节，那台设备的上下文在那儿。
{
  const p11 = await menuPage({ slides_played_square: '1' });
  await recordSkew(p11);
  const midX = await p11.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return r.left + r.width / 2;
  });
  const maxSkew = () => p11.evaluate(() => window.__maxSkew);
  const reset = () => p11.evaluate(() => { window.__maxSkew = 0; });
  /**
   * ① 比死区还慢地挑：一度都不歪。
   *
   * **一步只走 2px**（每 50ms 一条，合 40px/s，约 1.2 项/秒，在 SKEW_DEAD 的
   * 1.5 项/秒以下）。头一版写的是「8px / 200ms」——平均速度一样慢，量出来却有
   * 0.33°：8px 是**一口气跳过去的**，画面在随后那一两帧里补这一跳，瞬时速度并
   * 不慢。真手指不是这样动的（iOS 合并到 60Hz，40px/s 每条事件才 0.67px），所以
   * 那是造手势造得不像，不是代码歪了。
   */
  await reset();
  await p11.mouse.move(midX, 450);
  await p11.mouse.down();
  for (let k = 1; k <= 20; k++) {
    await p11.mouse.move(midX, 450 - k * 2);
    await p11.waitForTimeout(50);
  }
  const slowSkew = await maxSkew();
  await p11.mouse.up();
  await p11.waitForTimeout(900);
  check('慢到死区以下的时候一点都不歪', slowSkew === 0, `拖动全程最大 ${slowSkew}°`);
  // ② 一把快甩：真的歪了，但封得住。
  await reset();
  await p11.mouse.move(midX, 700);
  await p11.mouse.down();
  for (let k = 1; k <= 8; k++) await p11.mouse.move(midX, 700 - k * 60);
  await p11.mouse.up();
  await p11.waitForTimeout(1200);
  const flingSkew = await maxSkew();
  check('快甩的时候真的歪了（没歪＝这一整条白做）', flingSkew > 0.3, `全程最大 ${flingSkew.toFixed(2)}°`);
  check('但歪不过封顶的 3°', flingSkew <= 3.0001, `全程最大 ${flingSkew.toFixed(2)}°`);
  // ③ 停稳之后每张都回正。倾斜没有自己的回零动画——速度衰减到 0，它跟着回正
  //    （见 skewFor 上面那段）。这一条就是在量那件事真的发生了。
  const rest = await p11.evaluate(() =>
    [...document.querySelectorAll('.mode-axis > .home-icon-btn')].map((el) => {
      const m = /skewY\(([-\d.]+)deg\)/.exec(el.style.transform || '');
      return m ? +m[1] : null;
    }),
  );
  check(
    '停稳之后每张卡都回正了（skewY 全是 0）',
    rest.length > 0 && rest.every((v) => v === 0),
    `${rest.length} 张：${[...new Set(rest)].join(' / ')}`,
  );
  await p11.close();
}

// ── 4l. 第二根手指不许打断拖动 ──────────────────────────────────────
//
// 三个手势函数（onDown / onMove / onUp）从前一个都不看 `pointerId`，于是屏幕上
// **任何**第二个触点都会插进正在进行的那一把里：
//
//   · 它的 pointerdown 会把 startY / startFocus / axisPx 全部重置，还按它自己
//     的横坐标重新判「拖的是卡片还是点点」（两档灵敏度差三倍）——于是第一根手
//     指接下来的位移是按**第二根手指**的起点算的，轴当场跳到一个玩家根本没滑到
//     的地方；
//   · 它的 pointerup 会直接把这一把手势结束掉并定格。
//
// 单手拿手机的人虎口、小指碰到屏幕是家常事。而这一处从前踩不太到，是因为轴只占
// 招牌底下一小块；第四轮玩家点名要「鱼眼转盘的范围一直从头到尾延伸」之后，可触
// 范围变成**整个屏幕**，踩中的概率就明显上去了。这正撞上仓库自己那条站点原则：
// 「不要让玩家出现意料之外的疏漏操作」。
//
// 量法：拿两个不同 pointerId 的真 PointerEvent 打在轴上——那就是「另一根手指」
// 在代码里的样子。第二根故意落在**靠边那一条**（拨点点那一档），这是最坏的情形。
{
  const p12 = await menuPage({ slides_played_square: '1' });
  await installFocus(p12);
  const out = await p12.evaluate(async () => {
    const host = document.querySelector('.mode-axis');
    const rect = host.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const ev = (type, o) =>
      host.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType: 'touch', button: 0, ...o,
      }));
    /**
     * 每一处量之前都等画面追上手指（250ms）。
     *
     * 第十三轮之后画面是每帧往手指那个目标追一截的（modeAxis 的 aimFocus/damp），
     * 手指停住 80ms 之后转成追齐档——等两帧远远不够：头一版只等两帧，量出「第一
     * 根手指只走了 0.16 项」，连尺子都立不住。
     */
    const settle = () => new Promise((r) => setTimeout(r, 250));
    const y0 = 600;
    /**
     * 一段 120px，两段合起来 240px。
     *
     * **「两段都留在 GAIN_KNEE（130px）以内」那条前提已经不成立了**，所以这一段的量法
     * 换了（见下面那两条断言）。原因是玩家 2026-09 调定的那组值：gain 2 → 0.9、
     * slowK 0.75 → 0.45、lockRadius 0.22 → **0.28**。拐点以内一共 130px，而这点像素现
     * 在只值 0.26 项——**比一个锁定半径还小**，于是画面上一格都不动（实测前半段恰好
     * 0.00 项）。一条量不到东西的断言不是「严格」，是假绿的温床。
     *
     * 换成两段各 120px：第二段跨过拐点，两段本来就**不该**一样远了，所以「同样输入同样
     * 输出」这条比较改成拿一次不被打扰的同样手势作对照（见下面）。
     */
    const seg = 20;
    const start = window.__focus();
    // 第一根手指：按住，往上拖 60px（分六小段，像真手指）
    ev('pointerdown', { pointerId: 1, isPrimary: true, clientX: x, clientY: y0 });
    for (let k = 1; k <= 6; k++) ev('pointermove', { pointerId: 1, isPrimary: true, clientX: x, clientY: y0 - k * seg });
    await settle();
    const before = window.__focus();
    const railBefore = host.classList.contains('mode-axis--rail');
    // 第二根手指（虎口）：在屏幕靠边那一条上碰一下就抬起
    ev('pointerdown', { pointerId: 2, isPrimary: false, clientX: rect.left + 20, clientY: 260 });
    await settle();
    const afterTouch = window.__focus();
    const railAfter = host.classList.contains('mode-axis--rail');
    ev('pointerup', { pointerId: 2, isPrimary: false, clientX: rect.left + 20, clientY: 260 });
    await settle();
    const afterTap = window.__focus();
    // 第一根手指接着往上拖同样的 60px
    for (let k = 7; k <= 12; k++) ev('pointermove', { pointerId: 1, isPrimary: true, clientX: x, clientY: y0 - k * seg });
    await settle();
    const afterMore = window.__focus();
    ev('pointerup', { pointerId: 1, isPrimary: true, clientX: x, clientY: y0 - 12 * seg });
    return { start, before, afterTouch, afterTap, afterMore, railBefore, railAfter };
  });
  // 先立住尺子：第一根手指那 120px 真的把轴拖动了，下面几条才有意义。
  const moved1 = out.before - out.start;
  check('第一根手指真的拖动了轴（下面几条才有意义）', moved1 > 0.3, `走了 ${moved1.toFixed(2)} 项`);
  check(
    '第二根手指落下，轴一动不动',
    Math.abs(out.afterTouch - out.before) < 0.05,
    `${out.before.toFixed(3)} → ${out.afterTouch.toFixed(3)}`,
  );
  check(
    '第二根手指也没把「拨点点」那一档切过去',
    out.railAfter === out.railBefore,
    `点点档 ${out.railBefore} → ${out.railAfter}`,
  );
  check(
    '第二根手指抬起，不算这一把手势结束',
    Math.abs(out.afterTap - out.afterTouch) < 0.05,
    `${out.afterTouch.toFixed(3)} → ${out.afterTap.toFixed(3)}`,
  );
  /**
   * 最要紧的一条：第二根手指碰那一下，**整把手势的结果一点没变**。
   *
   * 量法换了。从前是拿「后半段走了多远」和「前半段走了多远」比——那要求两段落在同一个
   * 增益档里，而调参之后一个档的宽度（130px）已经不值一个锁定半径（见上面 `seg` 那段）。
   *
   * 现在直接跑一次**不被打扰的同样手势**当对照：同样的起点、同样十二小段、同样的等待，
   * 只是中间不碰第二根手指。两次的终点必须一样——这比原来那条严格，而且不受灵敏度、
   * 拐点、锁定半径的影响（两次都走同一条路）。
   */
  const moved2 = out.afterMore - out.afterTap;
  // 对照那一把要从**同一个起点**跑，所以照 startAt 的做法：写一下 sessionStorage 再刷新
  // （那是这道门里唯一一条可靠的「把轴摆回第 0 项」）。
  await p12.evaluate(() => {
    try { sessionStorage.setItem('slides_axis_focus', '0'); } catch { /* 无痕 */ }
  });
  await p12.reload({ waitUntil: 'load' });
  await p12.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await p12.waitForTimeout(500);
  await installFocus(p12);
  const solo = await p12.evaluate(async () => {
    const host = document.querySelector('.mode-axis');
    const rect = host.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const ev = (t, d) => host.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerType: 'touch', button: 0, ...d }));
    const settle = () => new Promise((r) => setTimeout(r, 250));
    const y0 = 600;
    const seg = 20;
    const start = window.__focus();
    ev('pointerdown', { pointerId: 3, isPrimary: true, clientX: x, clientY: y0 });
    for (let k = 1; k <= 6; k++) ev('pointermove', { pointerId: 3, isPrimary: true, clientX: x, clientY: y0 - k * seg });
    // 这三段等待对着有干扰那一路的三次 settle()，一次不少：手速那一档（speedK）会认停
    // 顿，少等一次算出来的手速就不在同一档上，两次就不可比了。
    await settle();
    await settle();
    await settle();
    for (let k = 7; k <= 12; k++) ev('pointermove', { pointerId: 3, isPrimary: true, clientX: x, clientY: y0 - k * seg });
    await settle();
    const end = window.__focus();
    ev('pointerup', { pointerId: 3, isPrimary: true, clientX: x, clientY: y0 - 12 * seg });
    return end - start;
  });
  const withTap = out.afterMore - out.start;
  check(
    '第二根手指碰过一下，整把手势走的还是同样远（拿一次没被打扰的同样手势作对照）',
    Math.abs(withTap - solo) < 0.35,
    `被打扰 ${withTap.toFixed(2)} 项 / 没打扰 ${solo.toFixed(2)} 项（后半段 ${moved2.toFixed(2)}）`,
  );
  // 尺子：对照那一把真的走了，不然「两个一样」只是「两个都没动」。
  check('尺子：对照那一把真的走了', Math.abs(solo) > 0.5, `${solo.toFixed(2)} 项`);
  await p12.close();
}

// ── 4m. 松手丢了不卡死（10-31 方案推07 Z-H04 G12）──────────────────────
//
// 捕获失败（有的内核在某些时序下拒绝 setPointerCapture）之后在窗口外松手，pointerup 到不了轴：原先 `dragging` 一直
// 是真，之后按下都不理（新的一把接着按上一把的起点算，轴当场跳一截），不按键只移鼠标也拖着轴走。量法：拖一把、
// 不派那条 pointerup（就是「被吞掉了」）——
//   ① 再左键按下拖 120px：轴跟新的这一下往前走（原先先倒退一大截：位移按上一把最后那一点算）；
//   ② 再吞一次松手，然后不按键只移鼠标（buttons 0）：头一下就当松手收尾、定格，之后轴一动不动。
{
  const pm = await menuPage({ slides_played_square: '1' });
  await installFocus(pm);
  const out = await pm.evaluate(async () => {
    const host = document.querySelector('.mode-axis');
    const r = host.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const ev = (type, o) =>
      host.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerType: 'mouse', pointerId: 1, isPrimary: true, button: 0, buttons: 1, ...o,
      }));
    const settle = () => new Promise((res) => setTimeout(res, 450));
    const drag = (from, steps, dir = -1) => {
      ev('pointerdown', { clientX: x, clientY: from });
      for (let k = 1; k <= steps; k++) ev('pointermove', { clientX: x, clientY: from + dir * k * 20 });
    };
    // 第一把往上拖 120px，松手被吞掉。
    drag(560, 6);
    await settle();
    const down0 = window.__focus();
    // ① 新的一把：从更低的地方按下，往上拖 120px。
    drag(700, 6);
    await settle();
    const after1 = window.__focus();
    ev('pointerup', { clientX: x, clientY: 580, buttons: 0 });
    await settle();
    // ② 再拖一把、吞掉松手，然后只移鼠标不按键。
    drag(560, 6);
    await settle();
    ev('pointermove', { clientX: x, clientY: 500, buttons: 0 });
    await settle();
    const idle0 = window.__focus();
    for (let k = 1; k <= 8; k++) ev('pointermove', { clientX: x, clientY: 500 - k * 25, buttons: 0 });
    await settle();
    const idle1 = window.__focus();
    return { down0, after1, idle0, idle1, dragging: host.classList.contains('mode-axis--rail') };
  });
  check('4m ① 上一把的松手丢了，新按下的这一把照样往前拖（跟新的这一下走，不先倒退）',
    out.after1 - out.down0 > 0.2, `${out.down0.toFixed(2)} → ${out.after1.toFixed(2)}`);
  check('4m ② 松手丢了之后不按键只移鼠标：轴一动不动',
    Math.abs(out.idle1 - out.idle0) < 0.02, `${out.idle0.toFixed(3)} → ${out.idle1.toFixed(3)}`);
  await pm.close();
}

// ── 4n. 连点两张卡，停在后点的那一屏（10-31 方案推07 Z-H04 softSwap）──────────
//
// 计时、炸弹（还有老虎机那几张）按下去是整页，换页包一层 softSwap（旧页先淡 120ms 再画新页）。原先 120ms 里又按了一
// 下就当场画后一下，可第一下的定时器到点照样画它自己那一屏——最后停在先点的那一屏。在页面里自己 click()（淡出那 120ms
// 旧页是 pointer-events: none，真手指按不着；这儿量的是落幕时画哪一屏）。挑计时、炸弹这两张：没开通的人点老虎机弹的是
// 订阅窗，不走 softSwap。
{
  const ps = await menuPage({ slides_played_square: '1' });
  const out = await ps.evaluate(async () => {
    const card = (re) => [...document.querySelectorAll('.mode-axis > .home-icon-btn')].find((e) => re.test(e.getAttribute('aria-label') || ''));
    const timed = card(/^计时挑战/);
    const bomb = card(/^基础炸弹/);
    if (!timed || !bomb) return { ok: false, why: `卡没找到：计时 ${!!timed} 炸弹 ${!!bomb}` };
    timed.click();
    const leaving = !!document.querySelector('.app--leave');
    bomb.click();
    await new Promise((res) => setTimeout(res, 900));
    return { ok: true, leaving, timed: !!document.querySelector('.timed-page'), bomb: !!document.querySelector('.bomb-page') };
  });
  check('4n（尺子）点第一张那一下真的在淡出（softSwap 那一路，不是直接换）', out.ok && out.leaving, JSON.stringify(out));
  check('4n 120ms 里连点计时、炸弹两张：最后停在炸弹那一页（后点的）', out.ok && out.bomb && !out.timed, JSON.stringify(out));
  await ps.close();
}

// ── 4o. 触屏慢拖（11-01 补充方案推15A，严重，所有玩家）─────────────────────────
//
// 玩家：主菜单慢慢拖没反应。主因：推07 加的 onLostCapture 不看 e.target——触屏按下时浏览器把触点**隐式捕获**在卡片上，
// 手指走过 10px 轴调 setPointerCapture，卡片收到的 lostpointercapture 冒泡到轴上被当成松手，拖动在第 10px 就结束了。
// 这道门别的节全用 page.mouse（鼠标没有隐式捕获），所以一直绿。这一节用 CDP 的 Input.dispatchTouchEvent 发真触点，
// 按在对着选中线的那张卡上：
//   ① 40 / 80 / 120 / 200px × 100 / 200 / 400px/s 慢拖，每一组松手都换站（≥1 站，往手指的方向）——次因（慢拖倍率低，
//      不到约 160px 本来就不换站）由 engine/axisMotion 的 COMMIT_PX（36px）兜，那条另在 check-axis-motion 里回放；
//   ② touchEnd 之前，轴上收到的 target === host 的 lostpointercapture 是 0（卡片那一条冒泡上来的不算）；
//   ③ 第一站往上拖 40px 能换站；
//   ④ 第 3 步（slides_played_stage=3，4 排）也量一遍。
{
  const STAGE3_TOUCH = { slides_played_migrated_v1: '1', slides_played_stage: '3', slides_played_stage_shown: '3', slides_played_circle: '1', slides_played_square: '1', slides_played_finished: '1', slides_cvd_offer: '1' };
  /** 对着选中线的是第几排，和那一排第一张卡的正中（按在卡上，不按在空隙：空隙按下去隐式捕获就在轴上，量不到那个毛病）。 */
  const where = (pg) => pg.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const mid = hr.top + hr.height / 2 - (parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0);
    const rows = new Map();
    for (const el of [...host.children].filter((e) => e.classList.contains('home-icon-btn'))) {
      const r = el.getBoundingClientRect();
      const key = Math.round((r.top + r.height / 2) * 2) / 2;
      if (!rows.has(key)) rows.set(key, { cy: r.top + r.height / 2, x: r.left + r.width / 2 });
    }
    const list = [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
    let best = 0;
    list.forEach((v, i) => { if (Math.abs(v.cy - mid) < Math.abs(list[best].cy - mid)) best = i; });
    return { row: best, x: list[best].x, y: list[best].cy, rows: list.length, menu: !!document.querySelector('.mode-axis') };
  });
  const armLost = (pg) => pg.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    window.__lpcHost = 0;
    window.__lpcCard = 0;
    host.addEventListener('lostpointercapture', (e) => {
      if (e.target === host) window.__lpcHost++;
      else window.__lpcCard++;
    });
  });
  /** 真触点慢拖：dy 像素（负 = 往上）、speed px/s，16ms 一条 touchMove；松手前读一次 lostpointercapture 计数。 */
  const touchDrag = async (pg, cdp, x, y, dy, speed) => {
    // 每一把从 0 数起：上一把松手时轴自己 releasePointerCapture 那一条（正常的）不能算进这一把。
    await pg.evaluate(() => { window.__lpcHost = 0; window.__lpcCard = 0; });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    const t0 = Date.now();
    let done = 0;
    while (Math.abs(done) < Math.abs(dy)) {
      await pg.waitForTimeout(16);
      done = Math.sign(dy) * Math.min(Math.abs(dy), (speed * (Date.now() - t0)) / 1000);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + done, id: 1 }] });
    }
    const lost = await pg.evaluate(() => ({ host: window.__lpcHost, card: window.__lpcCard }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await pg.waitForTimeout(700);
    return lost;
  };
  const fresh = async (base) => {
    const pg = await menuPage({ slides_played_square: '1' }, base);
    await forgetAxis(pg);
    await pg.reload({ waitUntil: 'load' });
    await pg.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
    await pg.waitForTimeout(500);
    await armLost(pg);
    return { pg, cdp: await pg.context().newCDPSession(pg) };
  };
  for (const [tag, base] of [['第 5 步', UNLOCK_ALL], ['第 3 步（4 排）', STAGE3_TOUCH]]) {
    const { pg, cdp } = await fresh(base);
    const bad = [];
    let hostLost = 0;
    let cardLost = 0;
    let groups = 0;
    for (const dy of [40, 80, 120, 200]) {
      for (const speed of [100, 200, 400]) {
        // 从第 1 排起往上拖（往后走一站），再从那儿往下拖回来（往前走一站）：两个方向都量，而且不撞两头。
        for (const dir of [-1, 1]) {
          const a = await where(pg);
          if (dir === 1 && a.row === 0) continue;
          const lost = await touchDrag(pg, cdp, a.x, a.y, dir * dy, speed);
          const b = await where(pg);
          groups++;
          hostLost += lost.host;
          cardLost += lost.card;
          const moved = b.row - a.row;
          if (!b.menu || (dir === -1 ? moved < 1 : moved > -1)) bad.push(`${dir < 0 ? '↑' : '↓'}${dy}px@${speed}: ${a.row}→${b.row}`);
        }
      }
    }
    check(`4o ① ${tag}：触屏慢拖 40–200px × 100/200/400px/s，每一组松手都换站（往手指的方向）`, bad.length === 0, bad.join(' ') || `${groups} 组`);
    check(`4o ② ${tag}：松手之前轴上收到的 lostpointercapture（target 是轴自己）是 0`, hostLost === 0,
      `轴 ${hostLost} 次 · 卡片冒泡上来 ${cardLost} 次`);
    check(`4o ②（尺子）${tag}：卡片确实交出过隐式捕获（冒泡上来的那一条有）`, cardLost > 0, `${cardLost} 次`);
    await pg.close();
    // ③ 第一站往上拖 40px。
    const f = await fresh(base);
    const a = await where(f.pg);
    await touchDrag(f.pg, f.cdp, a.x, a.y, -40, 200);
    const b = await where(f.pg);
    check(`4o ③ ${tag}：第一站往上拖 40px 能换站`, a.row === 0 && b.row >= 1, `${a.row} → ${b.row}`);
    await f.pg.close();
  }
}

// ── 4h. 点点轨：十四颗全程都看得见 ──────────────────────────────────
//
// 玩家 2026-09：两侧那条点点轨「只展示了几个很莫名其妙」。根因是一个**可见窗口**——
// 不透明度上乘着 `(RAIL_SPAN − |k|) / 1.6`，RAIL_SPAN 是 4.6 项，于是离焦点超过四五项
// 的点被淡到 0，整条轨任何时刻只看得见焦点附近八九颗。
//
// 这条轨存在的全部意义是「我在这十四项的哪儿、后面还有多少」，而一条只显示一段的进度条
// 答不了后半个问题。窗口因子和 RAIL_SPAN 一起删掉了，不透明度改成 `0.25 + 0.75 × inf`
// ——最淡的也有四分之一，看得见。
//
// 量三个焦点位置（头、中、尾）：窗口是**跟着焦点走**的，只量一处的话把窗口改小一半也照
// 样绿。
{
  const p13 = await menuPage({ slides_played_square: '1' });
  const worst = [];
  for (const at of [0, 6, 13]) {
    await p13.evaluate((i) => {
      try { sessionStorage.setItem('slides_axis_focus', String(i)); } catch { /* 无痕 */ }
    }, at);
    await p13.reload({ waitUntil: 'load' });
    await p13.waitForSelector('.axis-rail--l .axis-dot', { timeout: 20000 });
    await p13.waitForTimeout(600); // 等停稳：不透明度是 paint 里写的
    const got = await p13.evaluate(() => {
      const dots = [...document.querySelectorAll('.axis-rail--l .axis-dot')];
      return {
        n: dots.length,
        a: dots.map((d) => Number(getComputedStyle(d).opacity)),
        // 位置也量一下：十四颗的总跨度 (n−1)×13 ≈ 169px，两头都该落在屏内（容器是
        // overflow: clip 的，切掉就白做了）。
        top: Math.min(...dots.map((d) => d.getBoundingClientRect().top)),
        bottom: Math.max(...dots.map((d) => d.getBoundingClientRect().bottom)),
        vh: innerHeight,
      };
    });
    worst.push({ at, min: Math.min(...got.a), n: got.n, top: got.top, bottom: got.bottom, vh: got.vh });
  }
  check(`两条轨各 ${ROWS} 颗点（下面几条才有意义）`, worst.every((w) => w.n === ROWS), worst.map((w) => w.n).join('/'));
  check(
    `任意焦点下，${ROWS} 颗点的不透明度都 ≥ 0.25（可见窗口确已删除）`,
    worst.every((w) => w.min >= 0.24),
    worst.map((w) => `焦点 ${w.at}：最淡 ${w.min.toFixed(3)}`).join(' / '),
  );
  check(
    `${ROWS} 颗全在屏内（容器没把远端那几颗切掉）`,
    worst.every((w) => w.top >= -1 && w.bottom <= w.vh + 1),
    worst.map((w) => `焦点 ${w.at}：${w.top.toFixed(0)}–${w.bottom.toFixed(0)} / 屏高 ${w.vh}`).join(' / '),
  );
  await p13.close();
}

// ── 5. 点一下就开，滑一下不开 ────────────────────────────────────────
{
  // 从第一张开始：这一段要点的是**滑到哪儿就是哪儿**的那张卡，从上一段停的位置
  // 接着滑会落到天才那几张锁着的上面——点锁着的开的是订阅窗，不是玩法。
  await forgetAxis(page);
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await page.waitForTimeout(500);
  const box = await page.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  // ① 滑一下（大位移）不该开局
  await page.mouse.move(box.x, box.y);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(box.x, box.y - k * 20);
  await page.mouse.up();
  await page.waitForTimeout(900);
  check('滑一下不会误开玩法', await page.evaluate(() => !!document.querySelector('.mode-axis')));
  /*
   * ② 点聚焦那张：一下就进。
   *
   * 点的是**那张图的正中**，不是屏幕中线。2026-10 第二轮之前这儿写的是 `box.x`（轴盒子
   * 的横向正中），而那一点落在两张图之间那条缝里——热区改成「跟着画出来的图走」之后那儿
   * 什么都没有（见 style.css 那段 `pointer-events`）。它从前能过，靠的恰恰是要修掉的那件
   * 事：两张卡的版面盒子在中线上叠着六十来像素，这一按被右边那张收了下去。
   *
   * 顺手先用 `elementFromPoint` 问一句「这一点属于谁」——点不中的时候这句话会说出是谁收
   * 了，不然下面那条只会报「没进玩法」，查起来得从头量一遍。
   */
  await page.waitForTimeout(400);
  const s = await shot(page);
  const focused = s.cards.reduce((a, b) => (b.scale > a.scale ? b : a));
  const aim = await page.evaluate((idx) => {
    const host = document.querySelector('.mode-axis');
    const el = [...host.children].filter((e) => e.classList.contains('home-icon-btn'))[idx];
    const a = el && el.querySelector(':scope > .home-icon-art');
    if (!a) return null;
    const r = a.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const hit = document.elementFromPoint(x, y);
    const owner = hit && hit.closest('.mode-axis > .home-icon-btn');
    return {
      x, y, own: owner === el,
      got: owner ? (owner.getAttribute('aria-label') || '').split(' ·')[0] : (hit ? '（不是卡）' : '（空）'),
    };
  }, focused.i);
  check(
    '按在聚焦那张图的正中，收下这一按的就是它自己',
    !!aim && aim.own,
    aim ? `图心 (${aim.x.toFixed(0)}, ${aim.y.toFixed(0)}) → ${aim.got}，该是 ${focused.name}` : '（没量到图）',
  );
  await page.mouse.click(aim.x, aim.y);
  await page.waitForTimeout(1200);
  const gone = await page.evaluate(
    () => !document.querySelector('.mode-axis') || !!document.querySelector('#startBtn') || !!document.querySelector('.center-pick'),
  );
  check('点一下就进那个玩法（不用点两下）', gone, `点的是 ${focused.name}`);
}
await page.close();

// ── 6. 第 3 步：4 排（10-31 方案推12 Z-J02）──────────────────────────────────────
//
// 原先这一节量的是首玩期那一套：十二张全摆、除两张基础卡都挂锁，中间夹一条《我会玩》分界线，点锁着的卡两张基础卡抖一下。
// 站长 10-30 改成没到的卡根本不摆（engine/menuStage.ts），那一套连同分界线一起删了。现在量第 3 步那一条轴：6 张 4 排
// （每日挑战｜方块·小球｜多人·计时｜炸弹落单居中），橡皮筋的端点停在第 3 排（最后一排），慢慢拖到第一排 / 最后一排松手停得准，
// 没有分界线。轴对卡少不用特别处理（rows = max(1, rowCards.length)、橡皮筋按排号夹）——这一节就是那句话的门。
{
  const STAGE3 = { slides_played_migrated_v1: '1', slides_played_stage: '3', slides_played_stage_shown: '3', slides_played_circle: '1', slides_played_square: '1', slides_played_finished: '1', slides_cvd_offer: '1' };
  const p6 = await menuPage({}, STAGE3);
  const s = await shot(p6);
  check('第 3 步：轴上 6 张、4 排', s.cards.length === 6 && s.rows.length === 4, `${s.cards.length} 张 · ${s.rows.length} 排`);
  check('第 3 步：最后一排是落单的炸弹', s.rows[3]?.names.join() === '基础炸弹', s.rows.map((r) => r.names.join('/')).join(' | '));
  const solo = await p6.evaluate(() => {
    const b = document.querySelector('.mode-axis > [data-card="bomb"]');
    const r = b.getBoundingClientRect();
    return { cx: r.left + r.width / 2, vw: document.documentElement.clientWidth, solo: b.classList.contains('axis-col--solo') };
  });
  check('落单的炸弹摆在正中', solo.solo && Math.abs(solo.cx - solo.vw / 2) <= 2, JSON.stringify(solo));
  check('没有分界线（.axis-divider）', !(await p6.$('.axis-divider')));
  const box = await p6.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  // 往下猛拖：橡皮筋的端点是第 3 排（不是按卡数夹出来的第 5 张），松手停在最后一排。
  await p6.mouse.move(box.x, box.y);
  await p6.mouse.down();
  for (let k = 1; k <= 20; k++) await p6.mouse.move(box.x, box.y - k * 160);
  await p6.mouse.up();
  await p6.waitForTimeout(900);
  let r = (await shot(p6)).rows.reduce((a, b) => (b.scale > a.scale ? b : a));
  check('往下滑到头：停在第 3 排（炸弹那一排），不多拉出空白', r.i === 3, `停在第 ${r.i} 排 ${r.names.join('/')}`);
  // 慢慢拖回第一排、再慢慢拖到最后一排：一步一小截，松手停得准。
  for (const [dir, want, name] of [[1, 0, '第一排'], [-1, 3, '最后一排']]) {
    await p6.mouse.move(box.x, box.y);
    await p6.mouse.down();
    for (let k = 1; k <= 60; k++) {
      await p6.mouse.move(box.x, box.y + dir * k * 14);
      await p6.waitForTimeout(16);
    }
    await p6.waitForTimeout(150);
    await p6.mouse.up();
    await p6.waitForTimeout(1000);
    r = (await shot(p6)).rows.reduce((a, b) => (b.scale > a.scale ? b : a));
    check(`慢慢拖到${name}松手：停得准`, r.i === want, `停在第 ${r.i} 排 ${r.names.join('/')}`);
  }
  await p6.close();
}

// ── 7. 轴从底排底下过去，但底排照样点得着 ──────────────────────────
{
  const p3 = await menuPage({ slides_played_square: '1' });
  const geo = await p3.evaluate(() => {
    const host = document.querySelector('.mode-axis').getBoundingClientRect();
    // 底排那一条叫 `.home-nav`（bottomNav.ts 挂在 <body> 上的 <nav>）。这儿原先
    // 猜的是 `.bottom-nav`，全站没有这个类名，于是 navTop 恒为 -1，下面那条
    // 「底排不被压住」被 if 整条跳过——门是绿的，量的是空气。同一个错的类名当时
    // 也写进了 modeAxis.ts 的 measure()，轴因此一路铺到屏幕最底、压在底排底下。
    const navEl = document.querySelector('.home-nav');
    const nav = navEl?.getBoundingClientRect() ?? null;
    const dockHits = [...document.querySelectorAll('.home-nav-btn')].map((b) => {
      const r = b.getBoundingClientRect();
      const el = document.elementFromPoint(r.left + r.width / 2, r.bottom - 8);
      return { label: b.getAttribute('aria-label') || '', hit: !!el && (el === b || b.contains(el)) };
    });
    // 底排那块圆角面板正中打一下：打到的必须是底排自己，不能是从底下滑过去的卡。
    const dockEl = document.querySelector('.home-nav-dock');
    const dr = dockEl?.getBoundingClientRect() ?? null;
    const overDock = dr
      ? (() => {
          const t = document.elementFromPoint(dr.left + dr.width / 2, dr.top + dr.height / 2);
          return t ? (t.className || t.tagName) : '';
        })()
      : '';
    const cards = [...document.querySelector('.mode-axis').children]
      .filter((e) => e.classList.contains('home-icon-btn') && Number(getComputedStyle(e).opacity) > 0.01)
      .map((e) => e.getBoundingClientRect());
    return {
      hostBottom: host.bottom,
      hasLegal: !!document.querySelector('.home-legal'),
      navTop: nav?.top ?? -1,
      navH: nav?.height ?? 0,
      dockBlocked: dockHits.filter((h) => !h.hit).map((h) => h.label),
      dockN: dockHits.length,
      overDock: String(overDock),
      lowestCard: Math.max(...cards.map((r) => r.bottom)),
      clipped: getComputedStyle(document.querySelector('.mode-axis')).overflow,
      vh: window.innerHeight,
      vw: window.innerWidth,
    };
  });
  /**
   * 主菜单上**不再有**法务那五条链接。
   *
   * 玩家 2026-09 第五轮：「主页省略下方的价格、法律等部分，只留在个人主页的部
   * 分」。（宽版本来就不摆，所以这一改之后宽窄一个样。）它们没有消失：个人主页
   * 最底下那五行、以及 /pricing /terms /refund /privacy /contact 五个真网址都还
   * 在——那一半由 check-legal-pages 和 check-creem-review 守着，不在这道门里。
   *
   * 这儿只量「主菜单上没有了」，外加下面那条「整页正好一屏」——两条合起来才是
   * 玩家要的那个样子：滑到底也没有多出来的一截。
   */
  check('主菜单上没有法务那五条了', geo.hasLegal === false);
  /**
   * 轴现在是 `overflow: clip` + 一圈 clip-margin：**画得出去**（卡片要从招牌和
   * 底排底下滑过），但不建滚动容器、不撑大页面。
   *
   * 这一条从前写的是 `=== 'hidden'`——那是第一轮一刀切在边上的做法，第三轮改掉
   * 了。老内核（Chrome 61）不认 clip，整条声明丢掉之后退回前面那行 hidden，所以
   * 两个值都算合格；真正不合格的是 `visible`：那样横竖都不裁，文档被探出去的卡
   * 撑大，手机上整页被缩小塞进屏幕（实测 390→413 宽），按视口居中的弹窗就和卡
   * 片列差出十几个像素——玩家看到的「炸弹那一屏没居中」就是这么来的。
   */
  check(
    '轴是 clip（能画出去但不撑大页面；老内核退回 hidden）',
    geo.clipped === 'clip' || geo.clipped === 'hidden',
    geo.clipped,
  );
  // 上面那条只看轴自己。横向那一截是 `.home-page` 兜的（clip-margin 四面都给，
  // 横向会撑宽文档），所以这儿连着量：视口宽必须还是 390，不是被缩放过的 413。
  check('页面没有被撑宽（视口还是 390）', geo.vw === 390, `innerWidth ${geo.vw}`);
  /**
   * 底排：先量「找得到」，再量「没被压住」。
   *
   * 少了第一条就是上面那个事故的翻版——类名一写错，第二条自动变成真空。
   *
   * 「没被压住」这一条第四轮换了口径。从前量的是「轴的底边在底排上沿之上」——
   * 那是上一版的排法（轴停在底排那儿）。现在轴铺满整屏，卡片**本来就要从底排底
   * 下滑过去**（玩家原话：「就让这一列 icon 在……个人主页和记录排名的板块下面滑
   * 过」），再量那个反而是逼着人把玩家要的效果改回去。
   *
   * 所以改量两件真正要紧的事：
   *   · 底排那两颗**真的点得着**（elementFromPoint 打它们的下半截——最靠近轴的那
   *     一侧）。这一条是「卡片不许截走底排的手势」。
   *   · 底排**画在卡片上面**（打中的是底排自己，不是某张卡）。只量点得着不够：
   *     真出事的时候是两颗键叠在一张卡上面，点还是点得着，画面却是错的。
   * 再加上第一条「底排找得到」——类名一写错，后面两条自动变成真空（`.bottom-nav`
   * 那次就是这么绿了一整轮的）。
   */
  check('底排找得到（.home-nav，类名没写错）', geo.navTop > 0 && geo.navH > 0, `top ${geo.navTop.toFixed(0)} / 高 ${geo.navH.toFixed(0)}`);
  check('轴一直铺到底排底下（第四轮：从头到尾）', geo.hostBottom >= geo.navTop + 10, `轴底 ${geo.hostBottom.toFixed(0)} / 底排顶 ${geo.navTop.toFixed(0)}`);
  check(
    '底排那两颗点得着',
    geo.dockN === 2 && geo.dockBlocked.length === 0,
    geo.dockBlocked.length ? `点不着：${geo.dockBlocked.join(' ')}` : `${geo.dockN} 颗都点得着`,
  );
  check(
    '底排画在卡片上面（是卡从底下滑过，不是卡盖住底排）',
    /home-nav/.test(geo.overDock),
    geo.overDock,
  );
  await p3.close();
}

// ── 8. reduced-motion：不形变、直接定格 ─────────────────────────────
{
  const ctx2 = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  const p4 = await ctx2.newPage();
  p4.on('pageerror', (e) => errs.push('reduce: ' + e.message));
  await p4.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('slides_lang', 'zhHans');
    localStorage.setItem('slides_intro_seen', '1');
    localStorage.setItem('slides_played_square', '1');
    localStorage.setItem('slides_played_finished', '1');
    // 推12（10-31 Z-J02）起主菜单一步一步出现：只记打过方块是第 2 步（只有两张小卡、没有轴）。这一节量轴，铺到第 5 步。
    for (const [k, v] of [['slides_played_circle', '1'], ['slides_played_tier3', '1'], ['slides_played_tier4', '1'],
      ['slides_played_stage', '5'], ['slides_played_stage_shown', '5'], ['slides_played_migrated_v1', '1']]) localStorage.setItem(k, v);
  });
  await p4.goto(BASE, { waitUntil: 'load' });
  await p4.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await p4.waitForTimeout(500);
  await recordSkew(p4);
  const s = await shot(p4);
  const scales = s.cards.map((c) => c.scale);
  check('reduced-motion 下一张都不放大（§5.1 退化成离散翻页）', Math.max(...scales) <= 1.001, `最大 scale ${Math.max(...scales)}`);
  // 按**排**量（E18）：按卡量的话同一排那两张的 cy 一模一样，间距里混进一堆 0，
  // 「均匀」永远不成立——而那不是不均匀，是尺子拿错了单位。
  check('reduced-motion 下排距均匀', (() => {
    const vis = s.rows.filter((r) => r.vis).sort((a, b) => a.cy - b.cy);
    const gaps = vis.slice(1).map((r, i) => r.cy - vis[i].cy);
    return gaps.length >= 2 && Math.max(...gaps) - Math.min(...gaps) < 1;
  })(), `${s.rows.length} 排`);
  // 拖完立刻就位，不等弹簧
  const box = await p4.evaluate(() => {
    const r = document.querySelector('.mode-axis').getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  await p4.mouse.move(box.x, box.y);
  await p4.mouse.down();
  for (let k = 1; k <= 6; k++) await p4.mouse.move(box.x, box.y - (k * 300) / 6);
  await p4.mouse.up();
  await p4.waitForTimeout(80); // 只等 80ms：有过渡的话这时候还在路上
  const s2 = await shot(p4);
  const vis = s2.cards.filter((c) => c.vis);
  const onLine = vis.some((c) => Math.abs(c.cy - s2.host.cy) < 2);
  check('reduced-motion 下松手立刻就位（80ms 内已经对准选中线）', onLine, '');
  /**
   * 速度倾斜在这台设备上**一度都不许有**。
   *
   * 它是纯粹锦上添花的东西（见 engine/axisMotion 的 skewFor），而这台设备说了
   * 不要动画。量的是上面那把 300px 快拖**期间**写进去的每一帧——不是量停下来之
   * 后，那时候本来就是 0，量了等于没量。
   */
  const skewSeen = await p4.evaluate(() => window.__maxSkew ?? -1);
  check('reduced-motion 下拖动也一度都不歪', skewSeen === 0, `拖动全程最大 ${skewSeen}°`);
  await ctx2.close();
}

// ── 9. 每张图的尺寸和位置 ────────────────────────────────────────────
/**
 * **这一节守的是「图标本身」，前面八节一条都没管到。**
 *
 *   1. **每张图的格子都正好是 --axis-art × --axis-art。** style.css 里那段注释记
 *      着：窄屏那条
 *      `.home-page:not(.home-page--wide) .home-icon-btn { max-width: min(165px, …) }`
 *      特指度 0,3,0，压得过 `.mode-axis > .home-icon-btn` 的 0,2,0——轴上的卡于是
 *      被按在 157px 宽，宽画布的那几张图溢出去压住左右。**当时要是有这一条，那件
 *      事不会发生第二次。**
 *   2. **图完整落在格子里，四边都不越界。** 这一条专门抓炸弹：它那张的「图」不是
 *      svg 而是一块 `.bomb-panel`（block + aspect-ratio），在「宽度 auto」的盒子里
 *      `width:auto` 是一道循环，Chromium 解成 112、**Safari 解成整幅可用宽**——同
 *      一份代码两个内核算出不同的数，iPhone 上那块红板子于是撑成三百多像素宽。
 *      玩家为这个 bug 报过两轮。
 *   3. **每张卡的水平中心都对准轴的中线。** 排布歪了在截图上看着像「没对齐」，
 *      实际是热区和眼睛看到的位置对不上。
 *
 * **量的是版面盒子（offsetWidth/offsetHeight），不是屏幕上的矩形。** 轴上的卡被
 * 鱼眼 scale 过，getBoundingClientRect 算的是变换之后的数——同一把 112px 的格子，
 * 在焦点那张上量出来是 179，隔两张是 81。那不是格子变了，是整张卡被放大了。
 * （溢出那一条例外：图和格子被同一个 scale 缩过，两者相减仍然是有意义的。）
 *
 * **`--axis-art` 是读出来的，不写死 112。** 写死的话，改 token 的那天这道门会红在
 * 「尺子」上而不是代码上；读出来则两边永远一致，而「被外面压住」照样抓得住。
 *
 * 三种视口都过一遍。568×320 走的是宽版排布（没有轴），那一台会明说跳过——
 * **跳过要说出来**，免得「没量」被当成「量过了，没问题」。
 */
for (const [vw, vh, label] of [[390, 844, '390×844'], [360, 640, '360×640'], [320, 568, '320×568'], [568, 320, '568×320']]) {
  const c = await browser.newContext({ viewport: { width: vw, height: vh }, isMobile: true, hasTouch: true });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errs.push(`${label}: ${e.message}`));
  await pg.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('slides_lang', 'zhHans');
    localStorage.setItem('slides_intro_seen', '1');
    localStorage.setItem('slides_played_square', '1');
    localStorage.setItem('slides_played_circle', '1');
    localStorage.setItem('slides_played_finished', '1');
    // 推12（10-31 Z-J02）起主菜单一步一步出现：只记打过方块、小球是第 3 步（6 张卡）。这一节量 13 张卡排成几排，铺到第 5 步。
    for (const [k, v] of [['slides_played_tier3', '1'], ['slides_played_tier4', '1'],
      ['slides_played_stage', '5'], ['slides_played_stage_shown', '5'], ['slides_played_migrated_v1', '1']]) localStorage.setItem(k, v);
    /*
     * 这一节量的是「聚焦那一排**两张**」（会不会过中线、会不会压点点、热区归谁）。第 19 推起打
     * 开菜单默认停在《每日挑战》那一站——它独占一排，两列那几笔账在它身上根本不存在，照默认
     * 焦点量的话下面那几条「两张」全成了空话。所以先把焦点停在第 1 张卡那一排（方块、小球），
     * 和第 19 推之前一模一样的那一幕；每日挑战那一站在下面第 10 节另量。
     */
    sessionStorage.setItem('slides_axis_focus', '1');
  });
  await pg.goto(BASE, { waitUntil: 'load' });
  const onAxis = await pg.waitForSelector('.mode-axis .home-icon-btn', { timeout: 15000 }).then(() => true).catch(() => false);
  if (!onAxis) {
    check(`${label}：这台不走鱼眼轴（宽版排布），本节跳过`, true, '');
    await c.close();
    continue;
  }
  await pg.waitForTimeout(500);

  const art = await pg.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const token = parseFloat(getComputedStyle(host).getPropertyValue('--axis-art')) || 0;
    // 两列各往里挪多少（2026-10 那一轮加的，见 style.css 的 --axis-pinch）。写成百分比，
    // 所以要拿 host 的宽换算成 px。读不到就当 0——那是这一条加进来之前的样子。
    const pinchRaw = getComputedStyle(host).getPropertyValue('--axis-pinch').trim();
    const hr = host.getBoundingClientRect();
    const midX = hr.left + hr.width / 2;
    // 直接子元素，不是后代：炸弹那张卡里嵌着九颗也顶着 .home-icon-btn 的小片
    // （pointer-events: none，是画不是控件），用后代选择器会把它们也算成轴上的站。
    const rows = [...host.children]
      .filter((e) => e.classList.contains('home-icon-btn'))
      .map((el) => {
        const a = el.querySelector(':scope > .home-icon-art');
        const kid = a && a.firstElementChild;
        const ar = a && a.getBoundingClientRect();
        const kr = kid && kid.getBoundingClientRect();
        const er = el.getBoundingClientRect();
        return {
          name: (el.getAttribute('aria-label') || '').split(' ·')[0],
          // 版面盒子：不受 scale 影响，这才是「格子有多大」。
          boxW: a ? a.offsetWidth : -1,
          boxH: a ? a.offsetHeight : -1,
          cardW: el.offsetWidth,
          cardMaxW: getComputedStyle(el).maxWidth,
          kind: kid
            ? (kid.tagName.toLowerCase() === 'svg' ? 'svg' : (kid.className || '').toString().trim() || kid.tagName.toLowerCase())
            : '（空）',
          // 有没有图。没有的话下面两条会自动通过——那是在量空气，所以要报出来。
          hasArt: !!(a && kid),
          // 图比格子多出来多少（正数=溢出）。四边取最大的那一边。
          over: ar && kr
            ? Math.max(ar.left - kr.left, kr.right - ar.right, ar.top - kr.top, kr.bottom - ar.bottom)
            : 0,
          offX: er.left + er.width / 2 - midX,
          // 两列那几条要用的（E18）
          col: (el.className.match(/axis-col--(\S+)/) || [, '?'])[1],
          cy: +(er.top + er.height / 2).toFixed(1),
          scale: +(er.width / (el.offsetWidth || 1)).toFixed(3),
          // 图**画出来**的左右沿（带 scale），不是版面盒子。
          artL: ar ? ar.left : 0,
          artR: ar ? ar.right : 0,
        };
      });
    // 轴上还有没有面板缩图（见下面 ⑤）：第 18 推之后一块都不该有。
    const axisPanels = host.querySelectorAll('.bomb-panel').length;
    // 两条点点轨的内沿：左边那颗的右沿、右边那颗的左沿。图不许压过去（见下面 ⑥）。
    const dl = document.querySelector('.axis-rail--l .axis-dot');
    const dr = document.querySelector('.axis-rail--r .axis-dot');
    return {
      token, rows, hostW: host.clientWidth, axisPanels,
      pinch: pinchRaw.endsWith('%')
        ? (parseFloat(pinchRaw) / 100) * host.clientWidth
        : parseFloat(pinchRaw) || 0,
      midX, vw: document.documentElement.clientWidth,
      dotIn: dl && dr ? { l: dl.getBoundingClientRect().right, r: dr.getBoundingClientRect().left } : null,
    };
  });

  // ④ 一张表：出问题时一眼看得见是哪张，不用猜
  console.log(`\n  ${label}  --axis-art = ${art.token}px`);
  console.log('  ' + '卡'.padEnd(14) + '格子'.padEnd(12) + '图'.padEnd(14) + '溢出'.padEnd(8) + '卡宽'.padEnd(8) + '偏中线');
  for (const r of art.rows) {
    console.log(
      '  ' + String(r.name).padEnd(14) +
      `${r.boxW}×${r.boxH}`.padEnd(14) + String(r.kind).padEnd(16) +
      `${r.over.toFixed(1)}`.padEnd(9) + `${r.cardW}`.padEnd(9) + `${r.offX.toFixed(1)}`,
    );
  }

  const withArt = art.rows.filter((r) => r.hasArt);
  check(
    `${label}：${CARDS} 张卡都量到图了（下面三条才有意义）`,
    art.rows.length === CARDS && withArt.length === CARDS && art.token > 0,
    `${art.rows.length} 张卡 / ${withArt.length} 张有图 / token ${art.token}px`,
  );

  // ① 格子正好是 token × token
  const wrong = art.rows.filter((r) => Math.abs(r.boxW - art.token) > 1 || Math.abs(r.boxH - art.token) > 1);
  check(
    `${label}：每张图的格子都是 ${art.token}×${art.token}（容差 1px）`,
    wrong.length === 0,
    wrong.length
      ? wrong.map((r) => `${r.name} ${r.boxW}×${r.boxH}（卡宽 ${r.cardW}，max-width ${r.cardMaxW}）`).join(' / ')
      : '',
  );

  /**
   * ①b **每张卡本身正好是半幅宽**（E18 之前是整幅）。
   *
   * 这一条才是真正抳住 157px 那次事故的。反向验过：把
   * `.home-page:not(.home-page--wide) .home-icon-btn { max-width: 157px }` 注回去，
   * **上面那两条纹丝不动**——因为这一版的格子是 `width/height: var(--axis-art)`
   * 写死的，卡变窄根本不影响格子（当年那个 bug 就是从这一层堆死的）。但卡
   * 本身会被压成 157，而它应该是半幅宽——图在卡里自己居中靠的就是这一点。
   * 所以量卡宽：压回去立刻红。
   *
   * ⚠️ **「半幅」不等于「热区不重叠」，别再把这两件事写成一件。** 这一行从前就是那么注的，
   * 而它是错的：卡连盒子一起被 maxScale 放大，半幅的盒子放大之后在屏幕中间叠出六十来像素
   * ——于是 2026-10 第一轮把图放大之后，左边那张图右边的 21px 被右边那张收了，看着点的是
   * 「经典方块」，开出来的是圆球。热区现在跟着**画出来的图**走（style.css 那段
   * `pointer-events`），由下面 ⑦ 按一遍来量。这一条量的只是「卡没被外面那条 max-width 压
   * 窄」——图在卡里自己居中靠的是这一点。
   */
  const want = art.hostW / COLS;
  const narrow = art.rows.filter((r) => Math.abs(r.cardW - want) > 1);
  check(
    `${label}：每张卡正好半幅宽（没被外面那条 max-width 压窄）`,
    narrow.length === 0,
    narrow.length
      ? narrow.map((r) => `${r.name} 卡宽 ${r.cardW} ≠ 半幅 ${want}（max-width ${r.cardMaxW}）`).join(' / ')
      : `卡宽 ${want}`,
  );

  // ② 图完整落在格子里（炸弹那张就靠这条）
  const spill = art.rows.filter((r) => r.over > 0.6);
  check(
    `${label}：每张图都完整落在格子里`,
    spill.length === 0,
    spill.length ? spill.map((r) => `${r.name}（${r.kind}）溢出 ${r.over.toFixed(1)}px`).join(' / ') : '',
  );

  /**
   * ③ 两列：左列在中线左边、右列在右边，**偏移量一模一样**（E18「对齐排」）。
   *
   * 从前这一条是「每张卡都对准中线」——那是一列时代的写法，两列之后它必红。换成对称。
   *
   * 偏多少**不写死**，按 `--axis-pinch` 现算：`hostW/4 − pinch`。
   *
   * ⚠️ 2026-10 之前这儿写死的是 `hostW/4`（半幅的正中）。玩家那一轮要「整体两列再靠近，
   * 然后 icon 再放大」，两列各往里挪了 2.3%，这一条当场红——**它红得对**，可要是照着现象
   * 把容差放大到 80px，这一条就再也拦不住「两列偷偷跑偏」了。所以改成读同一个自定义属性：
   * CSS 改一个数，门跟着走；而「左右对称」「落单那张在正中」两件事照旧钉死。
   */
  const pinchPx = art.pinch;
  const half = art.hostW / 4 - pinchPx;
  const badCol = art.rows.filter((r) => {
    if (r.col === 'solo') return Math.abs(r.offX) > 1;
    const sign = r.col === '0' ? -1 : 1;
    return Math.abs(r.offX - sign * half) > 1;
  });
  check(
    `${label}：左列偏 −${half.toFixed(1)}、右列偏 +${half.toFixed(1)}（pinch ${pinchPx.toFixed(1)}px，容差 1px）`,
    badCol.length === 0,
    badCol.length ? badCol.map((r) => `${r.name}（${r.col}）偏 ${r.offX.toFixed(1)}px`).join(' / ') : '',
  );
  /*
   * 「两张图会不会叠在一起」**不在这儿再写一遍**：下面 ⑥ 已经按画出来的图逐张量过中线
   * （每一张都要离中线 6px，于是两列之间至少 12px），而且它量的是**所有**排，不只聚焦那
   * 一排。2026-10 这一轮差点在这儿补一条一模一样的——两份一样的东西放两处，迟早只改一
   * 处，这个文件上面那段注释刚为同一件事写过（见 install 里 `__focus` 那一段）。
   */

  /**
   * ⑤ **一排两张：同一条水平线、同一个倍率。**
   *
   * E18 的原话是「对齐排，聚焦一排两张同倍率」，这一条就是那半句。按 cy 分组之后，每
   * 组该正好两张（卡片数是奇数时最后一组一张），而且两张的 scale 要相等。
   *
   * 它拦的是「横向用 translateX 摆」那条路：那样两张卡各自算各自的 transform，哪天有人
   * 把 col 也喂进鱼眼（比如按卡片序号算 inf），同一排两张就会一大一小——屏幕上像是
   * 「右边那张没选中」，而实际上两张都在焦点上。
   */
  const rowMap = new Map();
  for (const r of art.rows) {
    const key = Math.round(r.cy * 2) / 2;
    if (!rowMap.has(key)) rowMap.set(key, []);
    rowMap.get(key).push(r);
  }
  const grouped = [...rowMap.values()];
  check(
    `${label}：${CARDS} 张卡正好排成 ${ROWS} 排`,
    grouped.length === ROWS,
    `${grouped.length} 排：${grouped.map((g) => g.length).join('+')}`,
  );
  // 第一排只有每日挑战一张（第 19 推）；后面每一排两张；最后一排是《更多游戏》单独一张（十三张是单数，见 MODES）。
  const badPair = grouped.filter((g, i) => {
    if (i < LEAD) return g.length !== 1 || !/每日挑战/.test(g[0].name);
    const lastSolo = i === ROWS - 1 && MODES % COLS === 1;
    return lastSolo ? g.length !== 1 : g.length !== COLS;
  });
  check(
    `${label}：第一排只有每日挑战一张，其余每一排都是两张（最后一排可以落单）`,
    badPair.length === 0,
    badPair.map((g) => g.map((r) => r.name).join('/')).join(' | '),
  );
  const badScale = grouped.filter((g) => Math.max(...g.map((r) => r.scale)) - Math.min(...g.map((r) => r.scale)) > 0.005);
  check(
    `${label}：同一排两张同倍率（E18 的「同倍率」）`,
    badScale.length === 0,
    badScale.map((g) => g.map((r) => `${r.name} ${r.scale}`).join(' vs ')).join(' | '),
  );

  /**
   * ⑥ **放大之后也不过中线、也不压点点轨。**
   *
   * 两列最容易坏的就是这一样，而它坏了不报错：
   *   · 过中线 → 左右两张图叠在一起，两张卡的热区重合，点错；
   *   · 压点点 → 卡片 z-index 10–100、轨是 2，图直接盖掉那六颗点，而那是「我在第几排」
   *     的唯一提示（玩家为这件事提过两轮）。
   *
   * 这两件事的账算在 modeAxis 的 PARAMS（maxScale 1.22）和 style.css 的两档
   * `--axis-art` 上。这一条按**画出来的图**量，所以哪一头被改动了它都认得出来。
   */
  // 落单的那一张（第一排的每日挑战）本来就摆在正中，中线归它——只量两列那几排。
  const over = art.rows.filter((r) => r.col !== 'solo' && (r.col === '0' ? r.artR > art.midX - 6 : r.artL < art.midX + 6));
  check(
    `${label}：放大到头也不过中线（两列之间留得下 12px）`,
    over.length === 0,
    over.length
      ? over.map((r) => `${r.name} 图 ${r.artL.toFixed(1)}..${r.artR.toFixed(1)}，中线 ${art.midX}`).join(' / ')
      : `中线 ${art.midX}`,
  );
  //
  // 留 **6px** 而不是 4px，是为了让它拦得住「把 `--axis-art` 那两档窄屏步进撤掉」：撤掉
  // 之后 360 的屏上图从 21.7 起、点子内沿 17.5，只差 4.2px——4px 的门槛放它过去（差
  // 0.2px），6px 当场红。门槛要比「坏掉之后的值」宽出一截，才拦得住那件事本身。
  const onRail = art.dotIn
    ? art.rows.filter((r) => r.artL < art.dotIn.l + 6 || r.artR > art.dotIn.r - 6)
    : [];
  check(
    `${label}：放大到头也不压两侧的点点轨（留得下 6px）`,
    !!art.dotIn && onRail.length === 0,
    art.dotIn
      ? (onRail.length
        ? onRail.map((r) => `${r.name} 图 ${r.artL.toFixed(1)}..${r.artR.toFixed(1)}`).join(' / ')
        : `点子内沿 ${art.dotIn.l.toFixed(1)} / ${art.dotIn.r.toFixed(1)}`)
      : '（没找到点点）',
  );
  /**
   * ⑦ **热区 ≡ 画出来的那张图（加底下那行小字）。**
   *
   * 上面 ⑥ 量的是「图画在哪儿」，这一条量的是「按下去谁收」。**两件事从前不是一件，而第
   * 二件没有门，所以坏了整整一个版本没人发现。**
   *
   * 怎么坏的：卡片的版面盒子是半幅宽，聚焦时整张卡连盒子一起被 maxScale 放大，于是两张卡
   * 的盒子在屏幕中间叠出一条六十来像素宽的带（两张**图**之间明明还留着十几像素的缝）。那
   * 条带里两张的 z-index 都是 100，听 DOM 次序，右边那张永远赢。2026-10 第一轮把图从 112
   * 放到 130，这条带就吃进了左边那张图右边的 21px——手指按在「经典方块」那张图上，开出来
   * 的是圆球。⑥ 一条都不红：图画在哪儿是对的。
   *
   * 所以这一条按**画出来的东西**取点，再问 `elementFromPoint`「这一点属于谁」：图的正中、
   * 四条边各往里 2%、小字的正中，一张卡六个点。判定只有一条——**绝不许落到另一张卡上**。
   *
   * 落到「不是卡」的东西上不算错，而且必须允许：轴从 Slides 招牌和底排那两块板子**底下**
   * 滑过去（玩家 2026-09 第三轮定的），所以靠上靠下那几排的点本来就被板子收着；离轴中心远
   * 的那几排整排在屏外。两样都记成状态打出来，不当失败。
   *
   * **非空尺子**：聚焦那一排（最宽、也正是会叠的那一排）两张卡的**每一个点**都要落在自己
   * 身上。只写「没有落到别人身上」是一句空话——十二张卡全滚出屏幕它也成立。
   */
  const hit = await pg.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const cards = [...host.children].filter((e) => e.classList.contains('home-icon-btn'));
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    const hostRect = host.getBoundingClientRect();
    const out = [];
    cards.forEach((el, i) => {
      const name = (el.getAttribute('aria-label') || '').split(' ·')[0];
      const art = el.querySelector(':scope > .home-icon-art');
      const tag = el.querySelector(':scope > .home-icon-tag');
      const scale = Number((el.style.transform.match(/scale\(([\d.]+)\)/) || [0, '1'])[1]);
      const pts = [
        ['图心', art, 0.5, 0.5], ['图左', art, 0.02, 0.5], ['图右', art, 0.98, 0.5],
        ['图上', art, 0.5, 0.02], ['图下', art, 0.5, 0.98], ['小字', tag, 0.5, 0.5],
      ];
      for (const [what, node, fx, fy] of pts) {
        if (!node) { out.push({ i, name, scale, what, state: '没有这一块' }); continue; }
        const r = node.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) { out.push({ i, name, scale, what, state: '没有这一块' }); continue; }
        const x = r.left + r.width * fx;
        const y = r.top + r.height * fy;
        if (x < 1 || y < 1 || x > vw - 1 || y > vh - 1) { out.push({ i, name, scale, what, state: '屏外' }); continue; }
        const got = document.elementFromPoint(x, y);
        // `.mode-axis > .home-icon-btn` 而不是 `.home-icon-btn`：炸弹那张卡里嵌着九颗也顶着
        // .home-icon-btn 的小片（pointer-events: none，是画不是控件），用后一个会把那九颗
        // 当成「另一张卡」。
        const owner = got && got.closest('.mode-axis > .home-icon-btn');
        out.push({
          i, name, scale, what,
          state: !got ? '空' : owner === el ? '自己' : owner ? '别人' : '被别的东西盖着',
          other: owner && owner !== el ? (owner.getAttribute('aria-label') || '').split(' ·')[0] : '',
          cover: got && !owner ? (got.className || got.tagName || '').toString().trim().slice(0, 40) : '',
        });
      }
    });
    const top = cards.length ? Math.max(...cards.map((el) => Number((el.style.transform.match(/scale\(([\d.]+)\)/) || [0, '1'])[1]))) : 0;
    /*
     * 还要反过来问一遍：**中线上那条线，一张卡都不许收下。**
     *
     * 上面那六个点是「按在我的东西上，收下的是我」；这一条是「两边都不该伸到中线上来」。
     * 少了它，上面那六个点是**量不出小字那一层的**：`.home-icon-tag` 从前是 `display:
     * block`，盒子半幅宽、伸过中线，可它的**正中**仍然是自己那张卡的正中——取点取在正中，
     * 两种写法答案一模一样。反向验证时就是这么发现的（撤掉 `display: inline-block`，上面
     * 那六个点一个都不红）。
     *
     * 落单那张（卡片数为奇数时）本来就摆在正中，中线归它——那一排整排跳过。
     */
    const mid = hostRect.left + hostRect.width / 2;
    const cross = [];
    const byRow = new Map();
    for (const el of cards) {
      const r = el.getBoundingClientRect();
      const key = Math.round((r.top + r.height / 2) * 2) / 2;
      if (!byRow.has(key)) byRow.set(key, []);
      byRow.get(key).push({ el, r });
    }
    for (const [, group] of byRow) {
      if (group.some((g) => g.el.classList.contains('axis-col--solo'))) continue;
      const t = Math.min(...group.map((g) => g.r.top));
      const b = Math.max(...group.map((g) => g.r.bottom));
      for (const f of [0.08, 0.25, 0.5, 0.75, 0.92]) {
        const y = t + (b - t) * f;
        if (y < 1 || y > vh - 1) continue;
        const got = document.elementFromPoint(mid, y);
        const owner = got && got.closest('.mode-axis > .home-icon-btn');
        cross.push({
          y: +y.toFixed(1),
          who: owner ? (owner.getAttribute('aria-label') || '').split(' ·')[0] : '',
          scale: owner ? Number((owner.style.transform.match(/scale\(([\d.]+)\)/) || [0, '1'])[1]) : 0,
        });
      }
    }
    return { out, top, cross };
  });

  const stolen = hit.out.filter((h) => h.state === '别人');
  check(
    `${label}：没有一个点落到另一张卡上（热区 ≡ 画出来的图）`,
    stolen.length === 0,
    stolen.length
      ? stolen.map((h) => `${h.name} 的「${h.what}」被 ${h.other} 收了`).join(' / ')
      : `量了 ${hit.out.length} 个点：自己 ${hit.out.filter((h) => h.state === '自己').length}，` +
        `被板子盖着 ${hit.out.filter((h) => h.state === '被别的东西盖着').length}，` +
        `屏外 ${hit.out.filter((h) => h.state === '屏外').length}`,
  );
  const crossed = hit.cross.filter((c) => c.who);
  check(
    `${label}：中线上一条线从上按到下，一张卡都没收下（没有一张伸过中线）`,
    hit.cross.length >= 5 && crossed.length === 0,
    crossed.length
      ? crossed.slice(0, 4).map((c) => `y=${c.y} 被 ${c.who}（scale ${c.scale}）收了`).join(' / ')
      : `按了 ${hit.cross.length} 下`,
  );
  // 非空尺子：聚焦那一排两张，六个点一个不少都要落在自己身上。
  const focusHits = hit.out.filter((h) => Math.abs(h.scale - hit.top) < 0.005);
  const focusBad = focusHits.filter((h) => h.state !== '自己');
  check(
    `${label}：聚焦那一排（scale ${hit.top.toFixed(3)}）每一个点都落在自己身上`,
    focusHits.length >= 2 * 6 && focusBad.length === 0,
    focusBad.length
      ? focusBad.map((h) => `${h.name}「${h.what}」→ ${h.state}${h.other || h.cover}`).join(' / ')
      : `${focusHits.length} 个点`,
  );

  /**
   * ⑤ **轴上没有 `.bomb-panel`，炸弹那张画的是一枚 svg。**
   *
   * 这一条从前是「轴上那条 `.bomb-panel` 规则里，宽高一个 auto 都不能留」：炸弹那张的「图」
   * 那时不是 svg，是一块 `.bomb-panel`（block + aspect-ratio），给它 `width: auto` 的话，块
   * 级元素的 `width: auto` 在「收缩到内容」的盒子里是一道循环——Chromium 按 aspect-ratio 解
   * 成 112，**Safari 解成整幅可用宽**，那块红板子撑成三百多像素宽、从格子里往左溢出去半个
   * 屏幕。玩家为这个 bug 报过两轮。这道门跑的是 Chromium，看不见 Safari 那个解法，所以当
   * 年量的是「源码里还有没有留下那个循环」。
   *
   * 第 18 推第 3 条把那块缩图换成了炸弹图标（一枚 svg，和别的卡一样铺满格子），那道循环
   * 连同那条规则一起没了。这一条改守**它别回来**：轴上一块 `.bomb-panel` 都不许有、炸弹那
   * 张画的是 svg。哪天有人把面板缩图放回轴上，这一条先红——那时候要连 Safari 那道防线一起
   * 补回来。
   */
  const bombRow = art.rows.find((r) => r.name === '基础炸弹');
  check(
    `${label}：轴上没有面板缩图，炸弹那张画的是一枚 svg（Safari 那道循环不会回来）`,
    !!bombRow && bombRow.kind === 'svg' && art.axisPanels === 0,
    bombRow ? `炸弹那张：${bombRow.kind}；轴上面板 ${art.axisPanels} 块` : '（没找到炸弹那张）',
  );
  await c.close();
}

// ── 10. 《每日挑战》那一站（第 19 推）────────────────────────────────
/**
 * 方案原话：「手机鱼眼：第一行只放这一张，居中，在基础方块、基础小球那一行上面；**打开菜单默
 * 认聚焦这一行**；聚焦时视觉尺寸等于普通两张一排时单张的大小（同一个 --axis-art、同一套鱼眼倍
 * 率）；行距沿用 minGap/maxGap；左侧导轨多一个点。」门：「默认聚焦第一行、居中 ≤1px、与下面卡
 * 同尺寸、各行等距、导轨不被盖、热区跟着图」。
 *
 * 六件事一件一条：
 *   ① 打开菜单（新会话，没有「上次停在哪」）默认停在第 0 站，而那一站上只有每日挑战一张；
 *   ② 它横着居中（≤1px），竖着正对选中线（≤1px）；
 *   ③ 聚焦时它画出来的图，和第 1 排聚焦时方块那张画出来的图一样大（≤0.5px）——同一个格子、同
 *      一个倍率；
 *   ④ 各行等距：焦点在第 0 站时第 0→1 站的间距，等于焦点在第 1 站时第 1→2 站的间距（≤1px）——
 *      它用的是同一套 minGap/maxGap，不是另算的一段；
 *   ⑤ 点点轨上多一颗（一站一颗：ROWS 颗），聚焦时图不压点点（留得下 6px）；
 *   ⑥ 热区跟着图：图心按下去收下的是它；图左右两边外面 12px 按下去不是它（卡的版面盒子半幅
 *      宽、放大之后会伸出图外，那一截不许收手）；真按一下，进的是每日挑战那一页。
 */
{
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errs.push(`§10: ${e.message}`));
  await pg.addInitScript(() => {
    if (sessionStorage.getItem('gate10') === '1') return;
    sessionStorage.setItem('gate10', '1');
    localStorage.clear();
    localStorage.setItem('slides_lang', 'zhHans');
    localStorage.setItem('slides_intro_seen', '1');
    localStorage.setItem('slides_played_square', '1');
    localStorage.setItem('slides_played_circle', '1');
    localStorage.setItem('slides_played_finished', '1');
    // 推12（10-31 Z-J02）起主菜单一步一步出现：只记打过方块、小球是第 3 步（6 张卡）。这一节量每日挑战那一站和 7 颗点点，铺到第 5 步。
    for (const [k, v] of [['slides_played_tier3', '1'], ['slides_played_tier4', '1'],
      ['slides_played_stage', '5'], ['slides_played_stage_shown', '5'], ['slides_played_migrated_v1', '1']]) localStorage.setItem(k, v);
  });
  await pg.goto(BASE, { waitUntil: 'load' });
  await pg.waitForSelector('.mode-axis .home-icon-btn--daily', { timeout: 15000 });
  await pg.waitForTimeout(800);
  await installFocus(pg);
  const at0 = await pg.evaluate(() => {
    const host = document.querySelector('.mode-axis');
    const hr = host.getBoundingClientRect();
    const SH = parseFloat(getComputedStyle(host).getPropertyValue('--axis-shift')) || 0;
    const d = document.querySelector('.mode-axis > .home-icon-btn--daily');
    const art = d.querySelector(':scope > .home-icon-art').getBoundingClientRect();
    const dr = d.getBoundingClientRect();
    const dots = [...document.querySelectorAll('.axis-rail--l .axis-dot')].map((e) => e.getBoundingClientRect());
    const dotsR = [...document.querySelectorAll('.axis-rail--r .axis-dot')].length;
    const cards = [...host.children].filter((e) => e.classList.contains('home-icon-btn'));
    const pick = (x, y) => document.elementFromPoint(x, y)?.closest('.mode-axis > .home-icon-btn') ?? null;
    const cy = art.top + art.height / 2;
    return {
      first: cards[0] === d,
      sameRow: cards.filter((e) => Math.abs((e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2) - (dr.top + dr.height / 2)) < 1).length,
      artCx: art.left + art.width / 2,
      // 竖着量的是**整张卡**（图 + 底下那行小字）的中心：轴把每一站的卡心摆在线上（别的站也
      // 一样，见上面 shot 的 cy），图自己比卡心高半行小字。
      cardCy: dr.top + dr.height / 2,
      artW: art.width,
      vwMid: document.documentElement.clientWidth / 2,
      lineY: hr.top + hr.height / 2 - SH,
      dotsL: dots.length,
      dotsR,
      dotIn: dots.length ? Math.max(...dots.map((r) => r.right)) : null,
      dotInR: (() => { const r = [...document.querySelectorAll('.axis-rail--r .axis-dot')].map((e) => e.getBoundingClientRect().left); return r.length ? Math.min(...r) : null; })(),
      artL: art.left, artR: art.right,
      hitMid: pick(art.left + art.width / 2, cy) === d,
      hitLeft: pick(art.left - 12, cy) === d,
      hitRight: pick(art.right + 12, cy) === d,
      boxL: dr.left, boxR: dr.right,
    };
  });
  const f0 = await pg.evaluate(() => window.__focus());
  check('§10 ① 打开菜单默认停在第 0 站', Math.abs(f0) < 0.02, `焦点 ${f0.toFixed(3)}`);
  check('§10 ① 第 0 站上只有每日挑战一张（它是轴上第一张卡）', at0.first && at0.sameRow === 1, `第一张=${at0.first} / 同一排 ${at0.sameRow} 张`);
  check('§10 ② 横着居中（≤1px）', Math.abs(at0.artCx - at0.vwMid) <= 1, `图心 ${at0.artCx.toFixed(2)} / 屏心 ${at0.vwMid}`);
  check('§10 ② 竖着正对选中线（卡心，≤1px）', Math.abs(at0.cardCy - at0.lineY) <= 1, `卡心 ${at0.cardCy.toFixed(2)} / 选中线 ${at0.lineY.toFixed(2)}`);
  check(`§10 ⑤ 点点轨一站一颗：两条各 ${ROWS} 颗（比十二个玩法那 6 颗多一颗）`, at0.dotsL === ROWS && at0.dotsR === ROWS, `${at0.dotsL}/${at0.dotsR}`);
  check('§10 ⑤ 聚焦时图不压两侧点点（留得下 6px）',
    at0.dotIn !== null && at0.artL >= at0.dotIn + 6 && at0.artR <= at0.dotInR - 6,
    `图 ${at0.artL.toFixed(1)}..${at0.artR.toFixed(1)} / 点子内沿 ${at0.dotIn?.toFixed(1)} / ${at0.dotInR?.toFixed(1)}`);
  check('§10 ⑥ 尺子：卡的版面盒子比图宽（不然「图外 12px」按到的本来就不是它，下面那条是空话）',
    at0.boxL < at0.artL - 12 && at0.boxR > at0.artR + 12, `盒子 ${at0.boxL.toFixed(0)}..${at0.boxR.toFixed(0)} / 图 ${at0.artL.toFixed(0)}..${at0.artR.toFixed(0)}`);
  check('§10 ⑥ 热区跟着图：图心按下去收下的是它，图左右外面 12px 不是它', at0.hitMid && !at0.hitLeft && !at0.hitRight,
    `图心=${at0.hitMid} 左=${at0.hitLeft} 右=${at0.hitRight}`);
  // ④ 焦点在第 0 站时第 0→1 站的间距。
  const gap01 = await pg.evaluate(() => { const ys = window.__rowCys(); return ys[1] - ys[0]; });

  // ③ ④ 换到第 1 站（方块、小球那一排）再量：拨点点，一站 13px（见 4j）——这儿直接用 Tab 把焦
  // 点交给方块那张卡（轴的 focusin 会把它那一排拉到中线上，见 modeAxis 的 onFocusIn）。
  await pg.evaluate(() => document.querySelectorAll('.mode-axis > .home-icon-btn')[1].focus());
  await pg.waitForTimeout(1600);
  const f1 = await pg.evaluate(() => window.__focus());
  const at1 = await pg.evaluate(() => {
    const sq = document.querySelectorAll('.mode-axis > .home-icon-btn')[1];
    const a = sq.querySelector(':scope > .home-icon-art').getBoundingClientRect();
    const ys = window.__rowCys();
    return { name: sq.getAttribute('aria-label'), w: a.width, gap12: ys[2] - ys[1] };
  });
  check('§10 尺子：焦点真的挪到了第 1 站', Math.abs(f1 - 1) < 0.02, `焦点 ${f1.toFixed(3)}（${at1.name}）`);
  check('§10 ③ 聚焦时和下面那排的卡一样大（同一个格子、同一个倍率，≤0.5px）', Math.abs(at0.artW - at1.w) <= 0.5,
    `每日挑战 ${at0.artW.toFixed(2)} / ${at1.name} ${at1.w.toFixed(2)}`);
  check('§10 ④ 各行等距：第 0→1 站（焦点在 0）＝ 第 1→2 站（焦点在 1）（≤1px）', Math.abs(gap01 - at1.gap12) <= 1,
    `${gap01.toFixed(2)} / ${at1.gap12.toFixed(2)}`);

  // ⑥ 真按一下：回到第 0 站（Tab 回每日挑战那张），点图心，进的是每日挑战那一页。
  await pg.evaluate(() => document.querySelector('.mode-axis > .home-icon-btn--daily').focus());
  await pg.waitForTimeout(1600);
  const p0 = await pg.evaluate(() => {
    const a = document.querySelector('.mode-axis > .home-icon-btn--daily > .home-icon-art').getBoundingClientRect();
    return { x: a.left + a.width / 2, y: a.top + a.height / 2 };
  });
  await pg.mouse.click(p0.x, p0.y);
  const opened = await pg.waitForSelector('.daily-page #dailyPlay', { timeout: 5000 }).then(() => true).catch(() => false);
  check('§10 ⑥ 按图心进的是每日挑战那一页', opened);
  await c.close();
}

// ── 11. 换屏之后轴不留在页面上（10-11 方案 B-1）────────────────────────────
//
// renderMenu 原先把 mountModeAxis 交出来的 destroy 丢了：主菜单和个人主页来回四趟，window 上的 resize
// 监听 2→5、盯着 body 的观察器 3→6；而且旧轴还活着——个人主页滚到 601 开关一扇窗，旧轴的 recenter 一句
// scrollTo(0, 0) 把整页滚回顶。这一节在页面里给 addEventListener('resize') 和 body 上的 observe 记账。
{
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const pg = await c.newPage();
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.addInitScript(() => {
    if (sessionStorage.getItem('gate_primed') !== '1') {
      sessionStorage.setItem('gate_primed', '1');
      localStorage.clear();
      localStorage.setItem('slides_lang', 'zhHans');
      localStorage.setItem('slides_intro_seen', '1');
      localStorage.setItem('slides_played_square', '1');
      localStorage.setItem('slides_played_finished', '1');
      // 推12（10-31 Z-J02）：只记打过方块是第 2 步（没有轴）。这一节量轴挂的监听，铺到第 5 步。
      for (const [k, v] of [['slides_played_circle', '1'], ['slides_played_tier3', '1'], ['slides_played_tier4', '1'],
        ['slides_played_stage', '5'], ['slides_played_stage_shown', '5'], ['slides_played_migrated_v1', '1']]) localStorage.setItem(k, v);
    }
    const resize = new Set();
    const addE = EventTarget.prototype.addEventListener;
    const remE = EventTarget.prototype.removeEventListener;
    EventTarget.prototype.addEventListener = function (type, fn, opt) {
      if (this === window && type === 'resize') resize.add(fn);
      return addE.call(this, type, fn, opt);
    };
    EventTarget.prototype.removeEventListener = function (type, fn, opt) {
      if (this === window && type === 'resize') resize.delete(fn);
      return remE.call(this, type, fn, opt);
    };
    const onBody = new Set();
    const obs = MutationObserver.prototype.observe;
    const disc = MutationObserver.prototype.disconnect;
    MutationObserver.prototype.observe = function (target, o) {
      if (target === document.body) onBody.add(this);
      return obs.call(this, target, o);
    };
    MutationObserver.prototype.disconnect = function () {
      onBody.delete(this);
      return disc.call(this);
    };
    window.__axisLeak = () => ({ resize: resize.size, body: onBody.size });
  });
  await pg.goto(BASE, { waitUntil: 'load' });
  await pg.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 });
  await pg.waitForTimeout(600);
  const before = await pg.evaluate(() => window.__axisLeak());
  check('§11（尺子）记账装上了：主菜单上 resize 监听、body 观察器各至少一个', before.resize >= 1 && before.body >= 1, JSON.stringify(before));
  for (let i = 0; i < 4; i++) {
    await pg.$eval('#navProfile', (e) => e.click());
    await pg.waitForSelector('.profile-page', { timeout: 8000 });
    await pg.waitForTimeout(300);
    await pg.$eval('#navProfile', (e) => e.click());
    await pg.waitForSelector('.mode-axis .home-icon-btn', { timeout: 8000 });
    await pg.waitForTimeout(300);
  }
  const after = await pg.evaluate(() => window.__axisLeak());
  check('§11 ① 主菜单 ↔ 个人主页来回四趟：resize 监听不涨', after.resize === before.resize, `${before.resize} → ${after.resize}`);
  check('§11 ① 来回四趟：盯着 body 的观察器不涨', after.body === before.body, `${before.body} → ${after.body}`);
  // ② 个人主页往下滚，开关一扇窗，页面不许被滚回顶
  await pg.$eval('#navProfile', (e) => e.click());
  await pg.waitForSelector('.profile-page', { timeout: 8000 });
  await pg.waitForTimeout(400);
  await pg.evaluate(() => window.scrollTo(0, 600));
  await pg.waitForTimeout(300);
  const y0 = await pg.evaluate(() => Math.round(window.scrollY));
  check('§11 ②（尺子）个人主页滚得下去（scrollY ≥ 300）', y0 >= 300, String(y0));
  await pg.$eval('[data-legal="privacy"]', (e) => e.click());
  await pg.waitForSelector('#legalClose', { timeout: 5000 });
  await pg.waitForTimeout(300);
  await pg.$eval('#legalClose', (e) => e.click());
  await pg.waitForTimeout(600);
  const y1 = await pg.evaluate(() => Math.round(window.scrollY));
  check('§11 ② 开关一扇窗之后，个人主页还停在原处（没被旧轴滚回顶）', Math.abs(y1 - y0) <= 2, `${y0} → ${y1}`);
  await c.close();
}

console.log(errs.length ? '\n页面报错：' + errs.slice(0, 3).join(' | ') : '\n全程零报错');
await browser.close();
process.exit(fail ? 1 : 0);
