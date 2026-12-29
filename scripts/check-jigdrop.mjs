/**
 * JigDrop（暂名）网页模拟：play-slides.com/jigsaw/（public/jigsaw/）。2026-12-29 起是第 2 版关卡（站长交来的《JigDrop_关卡设计_v2》）：
 * 七章、每章十关（A–J）——三角 4 片、三角一列（5–9 格）、方块 2×2、方块一列（5–8 格）、大三角 1-3-5、大三角 + 红色小球、方块 3×3。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8872 dist &
 *   node scripts/check-jigdrop.mjs http://localhost:8872/        # 全跑（约 4 分钟）
 *   node scripts/check-jigdrop.mjs http://localhost:8872/ 1      # 只跑第一半：① ② ③ 第一章 ⑦ ⑧ ⑩ 第二、三章（CI 的 h 片）
 *   node scripts/check-jigdrop.mjs http://localhost:8872/ 2      # 只跑第二半：第四到七章、⑭ ⑱（CI 的 b 片）
 *
 * 这一页是另一款游戏（以后打包成 App），和 Slides 无关。原来那张拼图测试页挪到了 /jigsaw-old/（check-jigsaw 守着它）。
 *
 *   ① 纯 node：引擎对七章数据——每片的整片轮廓按顺序经过片的顶点、凸凹的方向对；有固定片的关只有 1 种解（同一片转了看起来
 *     一样的不重复算），没固定片的两关（1-B、3-B）= 答案 + 整块板转过的几种；固定片拿掉任何一片答案就不唯一；干扰片用不上；
 *     拼好之后每条接缝两边画出来的那一段重合；同一关不同时有大三角和圆弧；三角片上的圆弧只在第六章小球四周；小球是正圆。
 *   ② 页面文件：相对路径、不连外部网址、没有起点边、片所在的层不裁。
 *   ③ 首页八条章节条（第 8 章制作中）、章节页十条关卡照设计图。
 *   ④⑤⑥ 第一章从首页一路真拖真点玩通十关：固定片拖不走；B 关整块转过 120° 的解也算；放片只有对、错两种（站长 12-27）——角度
 *     不对 / 格子有片 / 和邻居对不上都放不进，场上已有那一片对不上的边亮红线；撤销 / 恢复、暂停菜单、保存、重开；第一次玩跳
 *     「点击旋转拼图」，点一下转 60°。
 *   ⑦ 几种手机尺寸：没有横向滚动、触屏拖得动。⑧ 开发者模式。⑩ 小烟花。
 *   ⑪ 第二章（一列，板在左、手牌区在右）：板上没有起点边；直边压在接缝上放不进、亮红线；直边片放在一列中间（直边朝外）放得进。
 *   ⑫ 第三章（方块 2×2，转 90°）；⑬ 第四章（方块一列，倒着从最上面一格拼）；⑮ 第五章；⑯ 第六章（小球：颜色固定、点它不转、
 *     放进尖朝下的格子也放得进）；⑰ 第七章（方块 3×3）。每章都从章节页一关关解锁着玩通。
 *   ⑭ 七十关：头一个放的是最后一格的片（不先放直边片），放得进——「先放哪一片都行」（站长 12-28）。
 *   ⑱ 七十关 × 两种屏幕：开局手牌区里每片（连干扰片）都整片在手牌区里、互不相碰；拼好之后连凸起都在屏幕里、在暂停键下面、
 *     在两颗键上面、（一列那两章）在手牌区左边（v2 修改说明第五节：片被裁、压住按钮、手牌区被屏幕底边切掉）。
 *   ⑨ 控制台没有报错。
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://localhost:8872/').replace(/\/?$/, '/');
const PART = process.argv[3] || 'all';
const ONE = PART !== '2', TWO = PART !== '1';
const JD = BASE + 'jigsaw/';
let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};

// ── ① 引擎 × 七章数据（纯 node）──────────────────────────────────────────────
const E = await import(new URL('../public/jigsaw/js/engine.js', import.meta.url));
const readJSON = (f) => JSON.parse(readFileSync(new URL('../public/jigsaw/chapters/' + f, import.meta.url), 'utf8'));
const MAN = readJSON('index.json');
const RAW = [1, 2, 3, 4, 5, 6, 7].map((n) => readJSON(`chapter${n}.json`));
const CHS = RAW.map((r) => E.buildChapter(r));
const [ch, ch2, ch3, ch4, ch5, ch6, ch7] = CHS;
const same = (a, b) => a.every((c, i) => c.piece === b[i].piece && c.r === b[i].r);
if (ONE) {
  check('①a 清单：第 1–7 章指向 chapter1–7.json，第 8 章还没有内容；付费从第 9 章 A 关开始（第 1–8 章免费）',
    [1, 2, 3, 4, 5, 6, 7].every((n) => MAN.chapters[n - 1].number === n && MAN.chapters[n - 1].file === `chapter${n}.json`) &&
    MAN.chapters.length === 8 && MAN.chapters[7].number === 8 && !MAN.chapters[7].file &&
    MAN.paywall && MAN.paywall.chapter === 9 && MAN.paywall.level === 'A');
  const KINDS = [/^tri2$/, /^strip[5-9]$/, /^sq2$/, /^col[5-8]$/, /^tri3$/, /^tri3$/, /^sq3$/];
  check('①b 七章各 10 关（A–J），板面照章：三角 4 格、三角一列 5–9 格、方块 2×2、方块一列 5–8 格、大三角 9 格（两章）、方块 3×3',
    CHS.every((C, i) => C.levels.length === 10 && C.levels.map((L) => L.letter).join('') === 'ABCDEFGHIJ' && RAW[i].levels.every((L) => KINDS[i].test(L.board.kind))),
    CHS.map((C) => C.levels.length).join());
  check('①b2 第 2 版数据里没有起点边（start_edges）；每关至少一片带直边的片',
    RAW.every((r) => r.levels.every((L) => !('start_edges' in L.board) && L.pieces.some((p) => p.edges.some((e) => e.label === '直边')))));
  // ①c 轮廓：每片都按顺序经过 BASE_POLY 的几个顶点（splitOutline 不抛错）；凸的边真往外凸、凹的真往里凹。
  {
    let worst = 0, signBad = [], n = 0;
    for (const r of RAW) for (const L of r.levels) for (const p of L.pieces) {
      const base = E.BASE_POLY[p.edges.length];
      for (const v of base) worst = Math.max(worst, Math.min(...p.outline.map((q) => Math.hypot(q[0] - v[0], q[1] - v[1]))));
      n++;
    }
    CHS.forEach((C) => C.levels.forEach((L) => L.pieces.forEach((p) => p.edges.forEach((e, k) => {
      const vs = e.curve.map(([, v]) => v);
      if (e.sign === '凸' && !(Math.max(...vs) > 0.02)) signBad.push(`${C.number}-${L.letter}${p.id}#${k}`);
      if (e.sign === '凹' && !(Math.min(...vs) < -0.02)) signBad.push(`${C.number}-${L.letter}${p.id}#${k}`);
    }))));
    check(`①c ${n} 片的整片轮廓都按顺序经过片的几个顶点（最远差 ${worst.toFixed(4)} 条边长，挨着圆弧凹的角数据削掉了一点）`, worst <= 0.01);
    check('①c2 标着「凸」的边真往外凸、标着「凹」的真往里凹', signBad.length === 0, signBad.join(' '));
    const kinds = CHS.map((C) => Object.entries(C.shapes).map(([k, s]) => `${k}${s.name}:${s.kind}`).join(' '));
    check('①c3 契合种类由数据推出：直边（8）不和谁契合，S 形（7）自配，其余凸凹配对；七章一致',
      CHS.every((C) => Object.entries(C.shapes).every(([k, s]) => s.kind === (k === '8' ? 'flat' : k === '7' ? 'self' : 'pair'))), kinds[0]);
  }
  // 解：同一片转一下、边按 (形状, 凸凹) 看还是一模一样的两种摆法，算同一种（第六章的小球、三条边一样的片）。
  const key = (L, s) => s.map((c) => { const p = L.pieces[L.pieceIndex[c.piece]], n = p.edges.length; return c.piece + ':' + Array.from({ length: n }, (_, k) => { const e = p.edges[(k + c.r) % n]; return e.shape + (e.sign || ''); }).join(','); }).join(' ');
  const distinct = (L, sols) => [...new Map(sols.map((s) => [key(L, s), s])).values()];
  const segAt = (B, place, L, si, ei) => { const s = B.slots[si], P = s.vs[ei], Q = s.vs[(ei + 1) % s.n]; return [P, ...E.edgePoints(P, Q, E.edgeCurve(E.edgeOf(null, L, place[si], si, ei)))]; };
  const segD = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
  const toLine = (q, pl) => Math.min(...pl.slice(1).map((r, i) => segD(q, pl[i], r)));
  let geoMax = 0;
  const bad = { uniq: [], need: [], decoy: [], seam: [], geo: [], mix: [], turn: [] };
  for (const C of CHS) for (const L of C.levels) {
    const tag = `${C.number}-${L.letter}`, B = L.board;
    const sols = distinct(L, E.solve(C, L)), ans = E.answerPlace(C, L);
    if (L.accepts_whole_board_turn) {
      // 解 = 答案 + 整块板转过的那几种：答案里第 i 格的片挪到 perm[i] 格，边号整体差一个常数 d。
      const rots = E.boardRotations(B), n = B.slots[0].n;
      const turned = rots.every(({ perm }) => sols.some((s) => Array.from({ length: n }, (_, d) => d).some((d) =>
        key(L, perm.map((_, i) => null).map((_, j) => s[perm[j]])) === key(L, ans.map((c) => ({ piece: c.piece, r: (c.r + d) % n }))))));
      if (!(!L.prefilled.length && sols.length === rots.length + 1 && sols.some((s) => key(L, s) === key(L, ans)) && turned)) bad.turn.push(`${tag}:${sols.length}`);
    } else if (!(sols.length === 1 && key(L, sols[0]) === key(L, ans))) bad.uniq.push(`${tag}:${sols.length}`);
    const fx = L.prefilled || [];
    for (let i = 0; i < fx.length; i++) {
      const n = distinct(L, E.solve(C, L, { fixed: fx.filter((_, j) => j !== i) })).length;
      if (n <= 1) bad.need.push(`${tag} 拿掉 ${fx[i].slot}:${n}`);
    }
    const decoys = L.pieces.filter((p) => p.is_decoy).map((p) => p.id);
    if (sols.some((s) => s.some((c) => decoys.includes(c.piece)))) bad.decoy.push(tag);
    if (!(B.seams.length === (L.seams || []).length && E.seamStatus(C, L, ans).every((s) => s.ok) && E.isComplete(C, L, ans))) bad.seam.push(tag);
    // 接缝两边画出来的那一段重合（A 那一边顺着走 = B 那一边倒着走）：拼好之后不叠、不留缝。
    // 两边的点数不一样（各自的轮廓采样），所以量「这一边每个点离那一边的折线多远」，两个方向都量。
    let dev = 0;
    for (const sm of B.seams) {
      const a = segAt(B, ans, L, ...sm.a), b = segAt(B, ans, L, ...sm.b);
      dev = Math.max(dev, ...a.map((q) => toLine(q, b)), ...b.map((q) => toLine(q, a)));
    }
    geoMax = Math.max(geoMax, dev);
    if (!(dev < 0.005)) bad.geo.push(`${tag}:${dev.toFixed(4)}`);
    const names = new Set(L.pieces.flatMap((p) => p.edges.map((e) => C.shapes[e.shape].name)));
    if (names.has('大三角') && names.has('圆弧')) bad.mix.push(tag);
  }
  check('①d 有固定片的关：按规则搜只有 1 种解，就是标准答案（同一片转了看起来一样的不重复算）', bad.uniq.length === 0, bad.uniq.join(' '));
  check('①d2 没有固定片的关（accepts_whole_board_turn）：解 = 答案 + 整块板转过的几种（1-B 三角 3 种、3-B 方块 4 种）', bad.turn.length === 0 && CHS.flatMap((C) => C.levels.filter((L) => L.accepts_whole_board_turn).map((L) => `${C.number}-${L.letter}`)).join() === '1-B,3-B', bad.turn.join(' '));
  check('①e 固定片都是必要的：拿掉任何一片，答案就不再唯一', bad.need.length === 0, bad.need.join(' '));
  check('①f 干扰片用不进任何解', bad.decoy.length === 0, bad.decoy.join(' '));
  check('①g 标准答案的接缝条数对得上、每条都契合、判过关', bad.seam.length === 0, bad.seam.join(' '));
  check(`①h 拼好之后每条接缝两边画出来的那一段重合（不叠、不留缝；最远差 ${geoMax.toFixed(4)} 条边长）`, bad.geo.length === 0, bad.geo.join(' '));
  check('①i 同一关里不同时出现大三角和圆弧（v2 修改报告 2.1 版）', bad.mix.length === 0, bad.mix.join(' '));
  // ①j 三角那几章：圆弧只在第六章、只在小球四周——圆弧凸只长在小球上，圆弧凹在答案里都挨着小球。
  {
    const tri = CHS.filter((C) => C.levels[0].pieces[0].edges.length === 3);
    const arcElse = [], arcNotBall = [];
    for (const C of tri) for (const L of C.levels) {
      const ans = E.answerPlace(C, L), B = L.board;
      L.pieces.forEach((p) => p.edges.forEach((e) => { if (C.shapes[e.shape].name === '圆弧' && C.number !== 6) arcElse.push(`${C.number}-${L.letter}${p.id}`); if (C.shapes[e.shape].name === '圆弧' && e.sign === '凸' && !p.is_ball) arcNotBall.push(`${C.number}-${L.letter}${p.id}`); }));
      if (C.number !== 6) continue;
      B.slots.forEach((s, i) => s.nb.forEach((x, e) => {
        const ed = E.edgeOf(C, L, ans[i], i, e);
        if (C.shapes[ed.shape].name === '圆弧' && ed.sign === '凹' && !(x && ans[x.slot].piece === 'BALL')) arcNotBall.push(`${C.number}-${L.letter}${ans[i].piece}#${e}`);
      }));
    }
    check('①j 三角那几章：圆弧只在第六章小球四周（圆弧凸只长在小球上、圆弧凹在答案里都挨着小球）', arcElse.length === 0 && arcNotBall.length === 0, arcElse.concat(arcNotBall).join(' '));
  }
  // ①k 第六章：每关一个小球（id BALL），三条边都是圆弧凸，画出来正好是外接圆。
  {
    const C = CHS[5], bad6 = [];
    for (const L of C.levels) {
      const balls = L.pieces.filter((p) => p.is_ball);
      if (balls.length !== 1 || balls[0].id !== 'BALL' || !balls[0].edges.every((e) => C.shapes[e.shape].name === '圆弧' && e.sign === '凸')) { bad6.push(L.letter + '球'); continue; }
      const poly = E.pieceOutline(L.canon[3], balls[0].edges, 0), R = 0.5 / Math.sin(Math.PI / 3);
      const ds = poly.map(([x, y]) => Math.hypot(x, y));
      if (!ds.every((d) => Math.abs(d - R) < 2e-3)) bad6.push(`${L.letter}:${Math.min(...ds).toFixed(4)}–${Math.max(...ds).toFixed(4)}`);
    }
    check('①k 第六章每关一个小球：三条边都是圆弧凸，画出来正好是外接圆（半径 0.5774）', bad6.length === 0, bad6.join(' '));
    check('①k2 别的章没有小球', CHS.filter((x) => x.number !== 6).every((x) => x.levels.every((L) => L.pieces.every((p) => !p.is_ball))));
  }
  check('①m 方块点一下转 90°；三角 60°', E.rotStep(4) === 90 && E.rotStep(3) === 60);
  check('①n 整块板能转的：三角 4 格 120° / 240°，方块 2×2 90° / 180° / 270°',
    E.boardRotations(CHS[0].levels[1].board).map((r) => r.angle).join() === '120,240' && E.boardRotations(CHS[2].levels[1].board).map((r) => r.angle).sort((a, b) => a - b).join() === '90,180,270');
}

// ── ② 页面文件 ──────────────────────────────────────────────────────────────────
{
  const html = readFileSync(new URL('../public/jigsaw/index.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../public/jigsaw/style.css', import.meta.url), 'utf8');
  const js = ['main.js', 'engine.js', 'dev.js', 'store.js', 'i18n.js'].map((f) => readFileSync(new URL('../public/jigsaw/js/' + f, import.meta.url), 'utf8')).join('\n');
  check('②a 资源一律相对路径（js/main.js、style.css），以后打包成 App 原样搬', /src: 'js\/main\.js'/.test(html) && /href: 'style\.css'/.test(html) && !/(src|href)(="|: ')\//.test(html));
  check('②b 不连外部网址（不拉 Google 字体之类；小图标里那句 SVG 命名空间不算）', !/https?:\/\//.test(html.replace(/xmlns='http:\/\/www\.w3\.org\/2000\/svg'/g, '') + css + js.replace(/\/\/.*$/gm, '')));
  check('②c 设计图的六个色号都在样式里', ['#F5C68B', '#555555', '#3C4D8B', '#3D7846', '#C2C2C2', '#868A9A'].every((c) => css.includes(c)));
  check('②d 数字 / 字母用 Chalkboard SE（别的系统退到随附的开源字体）', /--round:\s*"Chalkboard SE"/.test(css) && /fonts\/ComicNeue-Bold\.woff2/.test(css));
  check('②f 板上不再有起点边：样式和脚本里都没有 startln（v2 修改说明第二节）', !/startln|start_edges|startPlacement|flatMisplaced/.test(css + js.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')));
  check('②g 片所在的那几层不裁（不写 overflow: hidden；v2 修改说明第五节第 1 条）', !/\.(game|layer|pc|hand)\b[^{]*\{[^}]*overflow:\s*hidden/.test(css));
  check('②e engine.js 不碰 DOM（node 里能直接跑，门 ① 就是这么跑的）', !/\b(document|window|localStorage)\./.test(readFileSync(new URL('../public/jigsaw/js/engine.js', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
}

// ── 浏览器 ──────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const errs = [];
const PHONE = { viewport: { width: 402, height: 874 }, hasTouch: true, deviceScaleFactor: 1 };
async function ctxOf(opts = PHONE, ls = { slides_lang: 'zhHans' }) {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', ...opts });
  await ctx.addInitScript((kv) => {
    if (sessionStorage.getItem('gate_primed') === '1') return;
    sessionStorage.setItem('gate_primed', '1');
    localStorage.clear();
    for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
  }, ls);
  return ctx;
}
function watch(p, tag) {
  p.on('pageerror', (e) => errs.push(`${tag}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(`${tag} console: ${m.text()} @ ${m.location().url}`); });
  return p;
}
const rect = (p, sel) => p.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map((v) => Math.round(v * 10) / 10); });
const near = (a, b, tol = 1) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

/** 这一局的状态（main.js 挂在 window.__jd.game 上，只读）。 */
const G = (p, fn, arg) => p.evaluate(([f, a]) => { const g = window.__jd.game; return g ? new Function('g', 'a', 'E', `return (${f})(g, a, E)`)(g, a, window.__jd.E) : null; }, [fn.toString(), arg]);
// 游戏里的坐标从 #game 的左上角量起（main.js gpt()）；屏幕比设计图宽时 #game 摆在中间，鼠标要按窗口坐标点，所以加上它的左、上。
// 原先没加：手机尺寸下差十来个像素还点得中，电脑尺寸下（1280 宽，差四百多）点到空白处——第三章的 ⑦e 才拖到电脑尺寸上，露出来。
const centerOf = (p, id) => G(p, (g, id) => { const r = g.el.getBoundingClientRect(), c = g.target(id).c; return [c[0] + r.left, c[1] + r.top]; }, id);
const placeArr = (p) => G(p, (g) => g.place());
const slotC = (p, i) => G(p, (g, i) => { const r = g.el.getBoundingClientRect(), c = g.slotPx[i].c; return [c[0] + r.left, c[1] + r.top]; }, i);
async function waitStill(p) { await p.waitForTimeout(80); }
async function tapPiece(p, id) {
  const c = await centerOf(p, id);
  await p.mouse.click(c[0], c[1]);
  await waitStill(p);
}
async function dragTo(p, id, to) {
  const c = await centerOf(p, id);
  await p.mouse.move(c[0], c[1]);
  await p.mouse.down();
  const steps = 8;
  for (let i = 1; i <= steps; i++) await p.mouse.move(c[0] + ((to[0] - c[0]) * i) / steps, c[1] + ((to[1] - c[1]) * i) / steps);
  await p.mouse.up();
  await waitStill(p);
}
/** 等到这一关真的开出来了。route() 先 await 读章节清单才换页，所以网址变了、屏幕上有 .pc 的时候，上一关那一局的 DOM 和
 *  __jd.game 可能还在——CI 机器慢，D 关头一片就拖到了 C 关那一局上，⑤j 存进去一个空盘（2026-12-27 CI 第一跑红在这儿）。 */
async function inLevel(p, letter, n = 1) {
  await p.waitForFunction((k) => { const g = window.__jd.game; return !!(g && g.key === k && g.el && g.el.isConnected && !g.done && g.el.querySelector('.pc')); }, `${n}-${letter}`, { timeout: 10000 });
  await p.waitForTimeout(100);
}
/** 手牌区里点着转，转到「原样放进第 i 格、旋转值正好是 r」的那个角度（放片时不再替玩家转，所以得先转好）。 */
async function turnTo(p, id, i, r) {
  if (await G(p, (g, id) => !!g.piece(id).is_ball, id)) return true; // 小球点它不转（看不出来），放的时候替它对齐（main.js drop）
  const want = await G(p, (g, [i, r], E) => E.slotAngle(g.B, g.canon, i, r), [i, r]);
  for (let k = 0; k < 6; k++) { // 60° 一下，转一圈最多 6 下
    if (Math.abs(E.normAngle((await G(p, (g, id) => g.pos[id].A, id)) - want)) < 1) return true;
    await tapPiece(p, id);
  }
  return Math.abs(E.normAngle((await G(p, (g, id) => g.pos[id].A, id)) - want)) < 1;
}
/** 把片放进第 i 格、旋转值 r：先在手牌区转好，再拖进去。 */
async function putPiece(p, id, i, r) {
  await turnTo(p, id, i, r);
  await dragTo(p, id, await slotC(p, i));
  const pl = await placeArr(p);
  const ball = await G(p, (g, id) => !!g.piece(id).is_ball, id);
  return !!(pl[i] && pl[i].piece === id && (pl[i].r === r || ball)); // 小球三条边一样，哪个旋转值都是同一种摆法
}
/** 放不进那一下：片停一下（650 毫秒）就落回去。 */
const settled = (p) => p.waitForFunction(() => !window.__jd.game.held, null, { timeout: 3000 });
/** 照一种解把手牌区的片一片片放上去（固定片跳过）。order：按哪几格的次序放（默认 0, 1, 2, …）。 */
async function solveWith(p, sol, order = sol.map((_, i) => i)) {
  let ok = true;
  const fixed = await G(p, (g) => [...g.fixed]);
  for (const i of order) if (!fixed.includes(sol[i].piece)) ok = (await putPiece(p, sol[i].piece, i, sol[i].r)) && ok;
  return ok;
}
const won = (p) => p.waitForSelector('.ov.win', { timeout: 3000 }).then(() => true).catch(() => false);
const decoysLeft = (p) => G(p, (g) => g.lv.pieces.filter((x) => x.is_decoy).map((x) => g.pos[x.id].slot));
const freshLS = { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) };
/**
 * 一章从章节页一关一关玩通：每关照标准答案（或 pick 给的那一种解）放，拼完点「下一关」。每关拼完量干扰片留在手牌区。
 * each(Lv, i)：每关开局之后、动手之前，给那一章自己要量的东西（返回之后再拼）。
 */
async function playChapter(p, C, tag, { each, pick, order } = {}) {
  await p.goto(JD + '#/c/' + C.number, { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  const st = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check(`${tag}a 第 ${C.number} 章：十条关卡（A–J），A 能玩、其余没解锁`, st.length === 10 && st[0] === 'open' && st.slice(1).every((x) => x === 'locked'), st.join());
  await p.click('.lvl[data-i="0"]');
  const done = [];
  for (let i = 0; i < C.levels.length; i++) {
    const Lv = C.levels[i];
    if (i) { await p.click('#wNext'); await p.waitForFunction((L) => location.hash.endsWith('/' + L), Lv.letter); }
    await inLevel(p, Lv.letter, C.number);
    if (each) await each(Lv, i);
    const sol = pick ? pick(Lv, i) : E.answerPlace(C, Lv);
    const ok = (await solveWith(p, sol, order ? order(Lv, i) : undefined)) && (await won(p));
    if (!ok) { check(`${tag}b ${C.number}-${Lv.letter}（${Lv.title}）：拼完`, false); return false; }
    done.push(Lv.letter);
    if (Lv.pieces.some((x) => x.is_decoy)) {
      const left = await decoysLeft(p);
      if (!left.every((x) => x === null)) check(`${tag}c ${C.number}-${Lv.letter}：干扰片拼完都留在手牌区`, false, JSON.stringify(left));
    }
  }
  check(`${tag}b 第 ${C.number} 章十关一路解锁着玩通（${done.join('')}）；有干扰片的关拼完干扰片都留在手牌区`, done.length === 10);
  check(`${tag}d 最后一关：过关画面没有「下一关」`, (await p.$('#wNext')) === null);
  return true;
}
/** 屏幕上片的真实轮廓（沿 path 取点；getBoundingClientRect 量的是转过之后的外框，三角片转 60° 时比片本身大一圈）。 */
const outlines = (p, sel) => p.evaluate((sel) => [...document.querySelectorAll(sel)].map((el) => {
  const L = el.getTotalLength(), M = el.getScreenCTM(), pts = [];
  for (let i = 0; i < 160; i++) { const q = el.getPointAtLength((L * i) / 160); const d = new DOMPoint(q.x, q.y).matrixTransform(M); pts.push([d.x, d.y]); }
  return { id: el.closest('.pc').dataset.id, pts };
}), sel);
const boxOf = (pts) => ({ x0: Math.min(...pts.map((q) => q[0])), x1: Math.max(...pts.map((q) => q[0])), y0: Math.min(...pts.map((q) => q[1])), y1: Math.max(...pts.map((q) => q[1])) });

if (ONE) {
// ③ 首页、章节页、信息页
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '首页');
  await p.goto(JD, { waitUntil: 'load' });
  await p.waitForSelector('.chap');
  const bars = await p.$$eval('.chap', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
  check('③a 首页：八条章节条（第 1–8 章），367 × 125、左 17.5、从 76 开始每条隔 150（设计图）', bars.length === 8 && bars.every((b, i) => near(b, [17.5, 76 + 150 * i, 367, 125])), JSON.stringify(bars.slice(0, 2)));
  const fills = await p.$$eval('.chap rect', (els) => els.map((e) => e.getAttribute('class')));
  check('③b 第 1 章（当前章节）深蓝，其余灰', fills[0] === 'f-blue' && fills.slice(1).every((f) => f === 'f-gray'), fills.join());
  check('③c 右上角 i 键：54 × 54，在 (318, 13)', near(await rect(p, '#infoBtn'), [318, 13, 54, 54]));
  const num = await p.$eval('.chap text', (e) => [e.getAttribute('x'), e.getAttribute('y'), e.getAttribute('font-size'), getComputedStyle(e).fontFamily]);
  check('③d 章节号：95 号 Chalkboard SE，基线照设计图（x 24 / y 92）', num[0] === '24' && num[1] === '92' && num[2] === '95' && /Chalkboard SE/.test(num[3]), num.join(' | '));
  await p.click('.chap[data-n="8"]');
  await p.waitForTimeout(200);
  check('③e 第 8 章还没有内容：点了不进去，提示「制作中」', (await p.evaluate(() => location.hash)) === '' && (await p.$eval('.toast', (e) => e.textContent)) === '制作中');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('#infoBtn');
  await p.waitForSelector('.info');
  const rows = await p.$$eval('.panel', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }));
  check('③f 信息页：简介、色盲友好、触觉反馈、更多配色、语言，自上而下', rows.length === 5 && rows[0][1] === 201 && rows.slice(1).every((r, i) => r[0] > rows[i][0]), JSON.stringify(rows));
  await p.click('#row-lang');
  check('③g 语言切到繁體', (await p.$eval('#row-lang .val', (e) => e.textContent)) === '繁體中文' && (await p.evaluate(() => document.documentElement.lang)) === 'zh-Hant');
  for (let i = 0; i < 3; i++) await p.click('#row-lang');
  await p.click('#bigI');
  await p.waitForSelector('.home');
  await p.click('.chap[data-n="1"]');
  await p.waitForSelector('.lvl');
  const lv = await p.$$eval('.lvl', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.state, Math.round(r.left * 10) / 10, Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }));
  check('③h 章节页：A–J 十条，346 × 74，从 202 开始每条隔 87；A 能玩，其余没解锁', lv.length === 10 && lv.every((l, i) => l[2] === 202 + 87 * i && l[3] === 346 && l[4] === 74) && lv[0][0] === 'open' && lv.slice(1).every((l) => l[0] === 'locked'), JSON.stringify(lv.slice(0, 2)));
  check('③i 章节页：深蓝底板 367 宽、从 76 开始、十条都在里面', near(await rect(p, '.cpanel'), [17.5, 76, 367, 1023]), JSON.stringify(await rect(p, '.cpanel')));
  await p.click('.lvl[data-i="1"]', { force: true });
  await p.waitForTimeout(150);
  check('③j 没解锁的 B 点了不进去', (await p.evaluate(() => location.hash)) === '#/c/1');
  await ctx.close();
}

// ④⑤⑥ 第一章玩通十关
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '第一章');
  await p.goto(JD + '#/c/1', { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  await p.click('.lvl[data-i="0"]');
  await inLevel(p, 'A');
  await p.waitForTimeout(200);
  const tip = await p.$eval('.tip', (e) => e.textContent).catch(() => null);
  check('⑥a 第一次玩：跳出「点击旋转拼图」', tip === '点击旋转拼图', String(tip));
  const hand = await rect(p, '#hand');
  check('④a 游戏页：手牌区 367 × 260、在 573（设计图）', near(hand, [17.5, 573, 367, 260]), JSON.stringify(hand));
  check('④b 两颗键 109 × 56、在 499', near(await rect(p, '#undoBtn'), [64, 499, 109, 56], 1.5) && near(await rect(p, '#redoBtn'), [228, 499, 109, 56], 1.5), JSON.stringify([await rect(p, '#undoBtn'), await rect(p, '#redoBtn')]));
  const tri = await G(p, (g) => ({ side: g.k * 2, base: g.slotPx[1].vs[0][1], apex: g.slotPx[0].vs[1][1] }));
  // 设计图那张白三角底边在 458、尖在 131.5。第 2 版的片凸起深，往下伸会压到两颗键：那就只往上推到刚好放得下（1-C 正好在 458，
  // 别的关上推 3–14），不整块居中（居中那一版推了 31，板和暂停键之间空出一大块）。
  check('④c 三角板面：边长 377；底边在 458，凸起往下会压键时只往上推到刚好放得下（不超过 20）', Math.abs(tri.side - 377) < 1.5 && tri.base <= 458.5 && tri.base >= 438 && Math.abs(tri.base - tri.apex - 326.5) < 1, JSON.stringify(tri));
  const A = ch.levels[0], fxA = A.prefilled[0], iA = A.board.index[fxA.slot];
  const d0 = await placeArr(p);
  await dragTo(p, fxA.piece, [200, 700]);
  const d1 = await placeArr(p);
  check(`④d A 关：固定片 ${fxA.piece} 在 ${fxA.slot}、拖不走、片里画一圈虚线`, d0[iA]?.piece === fxA.piece && d1[iA]?.piece === fxA.piece && (await p.$$(`.pc.fixed[data-id="${fxA.piece}"] .inner`)).length === 1);
  check('⑥b 动过一下之后提示收起', (await p.$('.tip:not(.out)')) === null);
  const free0 = await G(p, (g) => g.handIds[0]);
  const a0 = await G(p, (g, id) => g.pos[id].A, free0);
  await tapPiece(p, free0);
  const a1 = await G(p, (g, id) => g.pos[id].A, free0);
  check('⑥c 手牌区点一下：顺时针转 60°', a1 - a0 === 60, `${a0} → ${a1}`);
  check('⑤a0 游戏页没有提示键', (await p.$('#hintBtn')) === null && (await p.$$('.cbtn')).length === 1);
  const ans = (L) => E.answerPlace(ch, L);
  check('④e A 关：照答案在手牌区转好、拖进去', await solveWith(p, ans(A)));
  await won(p);
  const winTxt = await p.$eval('.ov.win .tbadge text', (e) => e.textContent).catch(() => null);
  check('④f 过关：绿色用时牌', /^\d\d:\d\d$/.test(winTxt || ''), String(winTxt));
  check('④f2 过关画面：左边那颗叫「菜单」', (await p.$eval('#wMenu span', (e) => e.textContent).catch(() => null)) === '菜单');
  await p.click('#wMenu');
  await p.waitForSelector('.lvl');
  const st = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  const badge = await p.$eval('.lvl[data-i="0"] svg text:nth-of-type(2)', (e) => e.textContent).catch(() => null);
  check('④g 章节页：A 白底 + 绿色用时，B 解锁', st[0] === 'done' && st[1] === 'open' && /^\d\d:\d\d$/.test(badge || ''), st.join() + ' ' + badge);

  // B：没有固定片，整块板转过 120° 的那个解也算（accepts_whole_board_turn）
  await p.click('.lvl[data-i="1"]');
  await inLevel(p, 'B');
  check('⑥d 第二次进游戏：不再跳提示', (await p.$('.tip')) === null);
  const B = ch.levels[1], ansB = ans(B);
  const rotB = E.solve(ch, B).find((s) => s.some((c, i) => c.piece !== ansB[i].piece));
  check('④h B 关：按「整块转 120°」的那个解拼', !!rotB && await solveWith(p, rotB));
  check('④i B 关：转过的解也判过关', await won(p));
  await p.click('#wNext');
  await p.waitForFunction(() => location.hash === '#/p/1/C');
  await inLevel(p, 'C');
  await p.waitForTimeout(150);

  // C：放不进的三种、放对了不转、点板上的片退回、撤销 / 恢复。中心格 2-2 尖朝下，另外三格尖朝上；固定片占着一格。
  const C = ch.levels[2], ansC = ans(C);
  const fixedC = new Set(C.prefilled.map((f) => C.board.index[f.slot]));
  const iDown = C.board.index['2-2'];
  const iUp = ['1-1', '2-1', '2-3'].map((s) => C.board.index[s]).find((i) => !fixedC.has(i));
  const H0 = () => G(p, (g) => g.hist.length);
  const downId = ansC[iDown].piece;
  await turnTo(p, downId, iUp, 0);
  const upA = await G(p, (g, id) => g.pos[id].A, downId), histUp = await H0();
  await dragTo(p, downId, await slotC(p, iDown));
  const o1b = await G(p, (g, id) => ({ slot: g.pos[id].slot, held: !!g.held, nofit: document.querySelectorAll('.fx .nofit').length, hist: g.hist.length }), downId);
  check('⑤a 尖朝上的片拖进朝下的格子：放不进（那一格描红、片先停一下）、不算一步', o1b.slot === null && o1b.held && o1b.nofit === 1 && o1b.hist === histUp, JSON.stringify(o1b));
  await settled(p);
  check('⑤a2 停一下之后落回手牌区，角度没被改', (await G(p, (g, [id, a]) => g.pos[id].slot === null && g.pos[id].A === a, [downId, upA])) && (await p.$$('.fx .nofit')).length === 0);
  check(`⑤b 放对了：照屏幕上的角度原样放进 ${C.board.slots[iUp].id}`, await putPiece(p, ansC[iUp].piece, iUp, ansC[iUp].r) && (await H0()) >= 1);
  const pl1 = await placeArr(p);
  const angBefore = await G(p, (g, id) => g.pos[id].A, ansC[iUp].piece);
  check('⑤b2 放进去的那一下片没有转（角度和手牌区里一样）', Math.abs(E.normAngle(angBefore - (await G(p, (g, [i, r], E) => E.slotAngle(g.B, g.canon, i, r), [iUp, ansC[iUp].r])))) < 1);
  // 找一片「角度对、但和板上已有的片有一条边对不上」的，转好拖进中心格
  let bad = null;
  for (const q of C.pieces) {
    if (q.id === ansC[iUp].piece || C.prefilled.some((f) => f.piece === q.id)) continue;
    for (let r = 0; r < 3 && !bad; r++) {
      const cand = pl1.slice(); cand[iDown] = { piece: q.id, r };
      const n = E.seamStatus(ch, C, cand).filter((sm) => !sm.ok && (sm.a[0] === iDown || sm.b[0] === iDown)).length;
      if (n) bad = { id: q.id, r, n };
    }
    if (bad) break;
  }
  const histB = await H0();
  await turnTo(p, bad.id, iDown, bad.r);
  const histT = await H0();
  await dragTo(p, bad.id, await slotC(p, iDown));
  const c1 = await G(p, (g, id) => ({ slot: g.pos[id].slot, clash: document.querySelectorAll('.fx .clash').length, hist: g.hist.length }), bad.id);
  check('⑤c 角度对、和邻居有一条边对不上：放不进、不算一步，每条坏接缝亮一道红线', c1.slot === null && c1.clash === bad.n && c1.hist === histT && histT >= histB, `${JSON.stringify(c1)} · 坏接缝 ${bad.n}`);
  // 红线描在哪一边：只描场上已有那一片的边，新放上的那一片（中心格）不亮（站长 12-27）。按红线中点离两格中心谁近判。
  const side = await G(p, (g, iDown) => [...document.querySelectorAll('.fx .clash')].map((el) => {
    const L = el.getTotalLength(), m = el.getPointAtLength(L / 2);
    const d = (i) => Math.hypot(m.x - g.slotPx[i].c[0], m.y - g.slotPx[i].c[1]);
    const near = g.slotPx.map((_, i) => i).filter((i) => i !== iDown).sort((a, b) => d(a) - d(b))[0];
    return d(near) < d(iDown) ? 'old' : 'new';
  }), iDown);
  check('⑤c1 红线只在已有那一片的对应边上，新放上的不亮', side.length === bad.n && side.every((x) => x === 'old'), side.join());
  await settled(p);
  check('⑤c2 片落回手牌区、板上原来那片不动', (await G(p, (g, id) => g.pos[id].slot, bad.id)) === null && JSON.stringify(await placeArr(p)) === JSON.stringify(pl1));
  await p.waitForTimeout(2600);
  check('⑤c3 红线三秒左右自己收掉', (await p.$$('.fx .clash')).length === 0);
  const other = C.pieces.find((q) => q.id !== ansC[iUp].piece && !C.prefilled.some((f) => f.piece === q.id)).id;
  await turnTo(p, other, iUp, 0);
  await dragTo(p, other, await slotC(p, iUp));
  check('⑤d 拖到已经有片的格子：放不进，原来那片不动', (await G(p, (g, id) => g.pos[id].slot, other)) === null && JSON.stringify(await placeArr(p)) === JSON.stringify(pl1));
  await settled(p);
  const hB = await H0();
  await tapPiece(p, ansC[iUp].piece);
  const back1 = await G(p, (g, id) => ({ slot: g.pos[id].slot, A: g.pos[id].A, hist: g.hist.length }), ansC[iUp].piece);
  check('⑤e 板上的片点一下：退回手牌区，角度不变，算一步', back1.slot === null && back1.A === angBefore && back1.hist === hB + 1, JSON.stringify(back1));
  await p.click('#undoBtn'); await p.waitForTimeout(60);
  let pl = await placeArr(p);
  check('⑤f 撤销一步：那片回到原来那一格', pl[iUp] && pl[iUp].piece === ansC[iUp].piece && pl[iUp].r === ansC[iUp].r);
  const steps = await G(p, (g) => g.hist.length + g.fut.length);
  while ((await H0()) > 0) { await p.click('#undoBtn'); await p.waitForTimeout(30); }
  pl = await placeArr(p);
  check('⑤g 撤销到底：板上只剩固定片', pl.every((c, i) => (fixedC.has(i) ? !!c : !c)));
  await p.click('#redoBtn'); await p.waitForTimeout(60);
  const hf = await G(p, (g) => [g.hist.length, g.fut.length]);
  check('⑤h 恢复一步：回来一步，后面的还在恢复栈里', hf[0] === 1 && hf[1] === steps - 1, `${hf} / 共 ${steps} 步`);
  while ((await H0()) > 0) { await p.click('#undoBtn'); await p.waitForTimeout(30); }
  check('⑤i C 关：拼完', await solveWith(p, ansC) && await won(p));
  await p.click('#wNext');
  await p.waitForFunction(() => location.hash === '#/p/1/D');
  await inLevel(p, 'D');

  // D：暂停菜单（继续、色盲友好、保存）、再进来
  const D = ch.levels[3], ansD = ans(D);
  const iD = D.board.slots.findIndex((_, i) => !D.prefilled.some((f) => D.board.index[f.slot] === i));
  const putD = await putPiece(p, ansD[iD].piece, iD, ansD[iD].r);
  await p.click('#pauseBtn');
  await p.waitForSelector('.ov.pause');
  const pb = await p.$$eval('.ov.pause .pbtn span:not(.sw)', (e) => e.map((x) => x.textContent));
  check('⑤j 暂停菜单：顶上用时，三颗键「重开 / 色盲友好 / 保存」，底下圆键「继续」', /^\d\d:\d\d$/.test(await p.$eval('#pTime', (e) => e.textContent)) && pb.join() === '重开,色盲友好,保存' && (await p.$eval('#pResume span', (e) => e.textContent)) === '继续', pb.join());
  check('⑤k 暂停时计时停住', await (async () => { const a = await G(p, (g) => g.now()); await p.waitForTimeout(400); return Math.abs((await G(p, (g) => g.now())) - a) < 5; })());
  await p.click('#pResume');
  await p.waitForTimeout(100);
  check('⑤l 点「继续」：回到游戏、计时接着走', (await p.$('.ov.pause')) === null && (await G(p, (g) => !g.paused && !!g.since)));
  await p.click('#pauseBtn');
  await p.click('#pCb');
  const cbs = await G(p, (g) => ({ cb: g.el.classList.contains('cb'), letters: g.el.querySelectorAll('.pc text').length }));
  check('⑤m 色盲友好打开：板块上没有字母', cbs.cb && cbs.letters === 0, JSON.stringify(cbs));
  await p.click('#pCb');
  await p.mouse.click(201, 860);
  await p.waitForTimeout(100);
  check('⑤n 点浮层空白处：也是继续', (await p.$('.ov.pause')) === null);
  await p.click('#pauseBtn');
  const savedMs = await G(p, (g) => g.now());
  await p.click('#pSave');
  await p.waitForSelector('.lvl');
  check('⑤o 保存：存下来、回到章节页', (await p.evaluate(() => location.hash)) === '#/c/1');
  await p.click('.lvl[data-i="3"]');
  await inLevel(p, 'D');
  const back = await G(p, (g) => ({ pl: g.place(), ms: g.now() }));
  check('⑤p 保存过：再进来盘面和用时都在', back.pl[iD] && back.pl[iD].piece === ansD[iD].piece && back.pl[iD].r === ansD[iD].r && back.ms >= savedMs - 5, (putD ? '' : '存之前头一片就没放进去 · ') + JSON.stringify(back));
  await p.click('#pauseBtn');
  await p.click('#pRestart');
  await p.waitForTimeout(100);
  const rs = await G(p, (g) => ({ pl: g.place(), ms: g.now(), fixed: [...g.fixedSlots] }));
  check('⑤q 重开：板上只剩固定片、计时从 0 开始', rs.pl.every((c, i) => (rs.fixed.includes(i) ? !!c : !c)) && rs.ms < 1000, JSON.stringify(rs));
  check('④j D 关：拼完', await solveWith(p, ansD) && await won(p));
  const rest = [];
  for (let i = 4; i < 10; i++) {
    await p.click('#wNext');
    await p.waitForFunction((L) => location.hash === '#/p/1/' + L, ch.levels[i].letter);
    await inLevel(p, ch.levels[i].letter);
    await p.waitForTimeout(100);
    const Lv = ch.levels[i];
    if (await solveWith(p, ans(Lv)) && await won(p)) rest.push(Lv.letter);
    const left = await decoysLeft(p);
    if (left.length && !left.every((x) => x === null)) check(`④l 1-${Lv.letter}：干扰片拼完留在手牌区`, false, JSON.stringify(left));
  }
  check(`④k E–J 六关拼完（${rest.join('')}），干扰片都留在手牌区`, rest.length === 6);
  check('④m 最后一关：过关画面没有「下一关」', (await p.$('#wNext')) === null);
  await p.click('#wMenu');
  await p.waitForSelector('.lvl');
  const all = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check('④n 十关都过了：章节页全是白底 + 用时', all.length === 10 && all.every((s) => s === 'done'), all.join());
  await ctx.close();
}

// ⑦ 几种手机尺寸 + 触屏拖
for (const [w, h] of [[390, 844], [375, 667], [360, 640], [430, 932], [1280, 800]]) {
  const ctx = await ctxOf({ viewport: { width: w, height: h }, hasTouch: w < 800, deviceScaleFactor: 1 });
  const p = watch(await ctx.newPage(), `${w}×${h}`);
  await p.goto(JD + '#/p/1/A', { waitUntil: 'load' });
  await p.waitForSelector('.pc');
  await p.waitForTimeout(150);
  const m = await p.evaluate(() => {
    const g = window.__jd.game, hr = document.getElementById('hand').getBoundingClientRect();
    const ys = g.slotPx.flatMap((s) => s.vs.map((v) => v[1]));
    return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, handBottom: hr.bottom, ih: innerHeight, top: Math.min(...ys), boardBottom: Math.max(...ys), ctl: document.getElementById('undoBtn').getBoundingClientRect().top };
  });
  check(`⑦a ${w}×${h}：没有横向滚动，板面、两颗键、手牌区上下排开都在屏幕里`, m.sw <= m.cw && m.handBottom <= m.ih + 0.5 && m.top > 60 && m.boardBottom < m.ctl, JSON.stringify(m));
  if (w === 375) {
    const cdp = await ctx.newCDPSession(p);
    const A = ch.levels[0], ansA = E.answerPlace(ch, A);
    const i = A.board.slots.findIndex((_, k) => !A.prefilled.some((f) => A.board.index[f.slot] === k));
    await turnTo(p, ansA[i].piece, i, ansA[i].r); // 开局角度是随机的，先转到放得进那一格的角度
    const c = await centerOf(p, ansA[i].piece), to = await slotC(p, i);
    const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await tp('touchStart', c[0], c[1]);
    for (let k = 1; k <= 8; k++) await tp('touchMove', c[0] + ((to[0] - c[0]) * k) / 8, c[1] + ((to[1] - c[1]) * k) / 8);
    await tp('touchEnd');
    await p.waitForTimeout(100);
    const pl = await placeArr(p);
    check('⑦b 触屏：手指按住拼图区的片拖进格子', pl[i] && pl[i].piece === ansA[i].piece, JSON.stringify(pl));
  }
  // 第二章最长那几关（9 格，2-F）：整列都在屏幕里、不压住手牌区和两颗键，片别小得点不准。
  await p.goto(JD + '?dev=1#/p/2/F', { waitUntil: 'load' });
  await inLevel(p, 'F', 2);
  const m2 = await p.evaluate(() => {
    const g = window.__jd.game, hr = document.getElementById('hand').getBoundingClientRect();
    const xs = g.slotPx.flatMap((s) => s.vs.map((v) => v[0])), ys = g.slotPx.flatMap((s) => s.vs.map((v) => v[1]));
    return { n: g.N, side: Math.round(g.k), top: Math.min(...ys), bottom: Math.max(...ys), right: Math.max(...xs), left: Math.min(...xs), handL: hr.left, handB: hr.bottom, ctl: document.getElementById('undoBtn').getBoundingClientRect().top, ih: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
  });
  check(`⑦c ${w}×${h}：第二章 9 格那一列整列在屏幕里、在手牌区左边、在两颗键上面，片的边长 ≥ 80`, m2.n === 9 && m2.sw <= m2.cw && m2.top > 60 && m2.bottom < m2.ctl && m2.left >= 0 && m2.right < m2.handL && m2.handB <= m2.ih + 0.5 && m2.side >= 80, JSON.stringify(m2));
  await ctx.close();
}

// ⑧ 开发者模式、不带斜杠、旧页面
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), 'dev');
  await p.goto(JD + '?dev=1#/p/1/A', { waitUntil: 'load' });
  await p.waitForSelector('#devBtn');
  await p.waitForSelector('.pc');
  check('⑧a ?dev=1：左下角有 DEV 键', true);
  await p.click('#devBtn');
  await p.waitForSelector('.dev-panel #dSolve');
  check('⑧b 开发者面板：跳关（第 1–7 章各 A–J，七十个）、看推理', (await p.$$eval('.dev-panel [data-go]', (e) => e.length)) === 70 && (await p.$$eval('.dev-reason li', (e) => e.length)) === ch.levels[0].intended_reasoning.length);
  await p.click('#dSolve');
  check('⑧c 一键摆好：过关', await won(p));
  const log = await p.evaluate(() => JSON.parse(localStorage.getItem('jigdrop.devlog') || '[]'));
  check('⑧d 操作记录：这一局记下来了（结果、用时、步骤）', log.length === 1 && log[0].result === 'done' && typeof log[0].totalMs === 'number' && log[0].moves.length >= 1, JSON.stringify(log[0] || {}).slice(0, 200));
  await p.goto(JD + '#/c/1', { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  check('⑧e 不带 ?dev=1：没有 DEV 键、也不记录', (await p.$('#devBtn')) === null);
  await p.goto(BASE + 'jigsaw', { waitUntil: 'load' });
  await p.waitForSelector('.chap');
  check('⑧f /jigsaw（不带斜杠）补成 /jigsaw/、页面照常', new URL(p.url()).pathname === '/jigsaw/');
  const old = await p.goto(BASE + 'jigsaw-old/', { waitUntil: 'load' });
  check('⑧g 原来那张拼图测试页在 /jigsaw-old/', old.ok() && (await p.$('h1')) !== null);
  await ctx.close();
}

// ⑩ 小烟花：不减弱动态效果，真开动画
{
  const ctx = await ctxOf({ ...PHONE, reducedMotion: 'no-preference' });
  const p = watch(await ctx.newPage(), '烟花');
  const A = ch.levels[0], ansA = E.answerPlace(ch, A);
  const inked = () => p.evaluate(() => { const c = document.getElementById('fw'); if (!c || !c.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
  const run = async (waitMs) => {
    await p.goto(JD + '#/c/1', { waitUntil: 'load' });
    await p.waitForSelector('.lvl');
    await p.click('.lvl[data-i="0"]');
    await inLevel(p, 'A');
    await p.waitForTimeout(waitMs);
    const fixed = A.prefilled.map((f) => A.board.index[f.slot]);
    for (let i = 0; i < ansA.length; i++) if (!fixed.includes(i)) { await putPiece(p, ansA[i].piece, i, ansA[i].r); await p.waitForTimeout(250); }
    await p.waitForFunction(() => window.__jd.game && window.__jd.game.done, null, { timeout: 3000 });
    await p.waitForTimeout(900);
    return { fw: await G(p, (g) => g.celebrated), ink: await inked(), ms: await G(p, (g) => g.now()) };
  };
  const r1 = await run(2500);
  check('⑩a 头一回过关：放烟花（画布上真画了东西）', r1.fw === true && r1.ink > 50, JSON.stringify(r1));
  const r2 = await run(0);
  check('⑩b 再过一次、比最佳用时快：也放', r2.fw === true && r2.ink > 50 && r2.ms < r1.ms, JSON.stringify(r2));
  const r3 = await run(r2.ms + 2000);
  check('⑩c 再过一次、没更快：不放', r3.fw === false && r3.ink === 0, JSON.stringify(r3));
  await ctx.close();
}

// ⑪ 第二章：竖长的一列、板上没有起点边、直边压在接缝上放不进、十关玩通
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第二章');
  await playChapter(p, ch2, '⑪', {
    each: async (Lv, i) => {
      if (i === 0) {
        const lay = await p.evaluate(() => {
          const g = window.__jd.game, hr = document.getElementById('hand').getBoundingClientRect();
          const xs = g.slotPx.flatMap((s) => s.vs.map((v) => v[0]));
          return { col: g.col, colmode: g.el.classList.contains('colmode'), right: Math.max(...xs), handL: hr.left, handW: hr.width, k: g.k };
        });
        check('⑪e 板面在左、手牌区在右（又高又窄的板换排法）', lay.col && lay.colmode && lay.right < lay.handL && lay.handW > 120, JSON.stringify(lay));
        check('⑪f 板上没有起点边（不画黑线、白虚线）', (await p.$$('.startln')).length === 0 && (await p.$$('#boardSvg line')).length === 0);
        const fills = await p.$$eval('.pc .body', (els) => els.map((e) => e.style.fill));
        check('⑪g 颜色：每片一种颜色、互不相同', new Set(fills).size === fills.length && fills.every(Boolean), fills.join(' '));
        // 直边压在接缝上（挨着固定片的那一条）：放不进，固定片那一条边亮红线。找一片带直边的、一格、一个旋转值：直边正对固定片。
        const ans = E.answerPlace(ch2, Lv), fixed = new Set(Lv.prefilled.map((f) => Lv.board.index[f.slot]));
        let hit = null;
        for (const q of Lv.pieces) {
          if (Lv.prefilled.some((f) => f.piece === q.id)) continue;
          for (let s = 0; s < Lv.board.slots.length && !hit; s++) {
            if (fixed.has(s)) continue;
            for (let r = 0; r < 3 && !hit; r++) {
              const cand = Array(ans.length).fill(null); fixed.forEach((f) => { cand[f] = ans[f]; }); cand[s] = { piece: q.id, r };
              const bad = E.seamStatus(ch2, Lv, cand).filter((sm) => !sm.ok);
              const flatInto = bad.filter((sm) => { const [si, ei] = sm.a[0] === s ? sm.a : sm.b; return E.isFlat(ch2.shapes, E.edgeOf(ch2, Lv, cand[si], si, ei)); });
              if (flatInto.length && flatInto.length === bad.length) hit = { id: q.id, s, r, n: bad.length };
            }
          }
          if (hit) break;
        }
        await turnTo(p, hit.id, hit.s, hit.r);
        const h1 = await G(p, (g) => g.hist.length);
        await dragTo(p, hit.id, await slotC(p, hit.s));
        const r1 = await G(p, (g, id) => ({ slot: g.pos[id].slot, held: !!g.held, clash: document.querySelectorAll('.fx .clash').length, hist: g.hist.length }), hit.id);
        check('⑪h 直边压在接缝上：放不进（和别的对不上一样，已有那一片的边亮红线）、不算一步', r1.slot === null && r1.held && r1.clash === hit.n && r1.hist === h1, JSON.stringify({ hit, r1 }));
        await settled(p);
        const flatId = Lv.pieces.find((q) => q.edges.some((e) => E.isFlat(ch2.shapes, e))).id;
        const flatLn = await p.$$eval(`.pc[data-id="${flatId}"] line`, (els) => els.map((e) => e.getAttribute('class') + ' ' + getComputedStyle(e).stroke));
        check('⑪i 直边：一道淡黄色的实线、不加光（站长 12-27：白光不行，光效怪就用普通的边）', flatLn.length >= 1 && flatLn.every((x) => x === 'flat rgb(255, 224, 122)') && (await p.$$('.pc filter, .pc .flat-glow')).length === 0, flatLn.join());
      }
      if (i === 1) {
        const ang = await G(p, (g) => Object.fromEntries(g.handIds.map((id) => [id, g.pos[id].A])));
        const ok = E.placeableAngles(Lv.board, Lv.canon)[3];
        check('⑪j 开局每片随机转在一个放得进某一格的角度上（不再有「起始片开局就转好」）', Object.values(ang).every((a) => ok.includes(a)), `${JSON.stringify(ang)} 可放 ${ok.join()}`);
      }
      if (i === 3) {
        const ans = E.answerPlace(ch2, Lv), N = ans.length;
        const fi = ans.findIndex((c) => Lv.pieces[Lv.pieceIndex[c.piece]].edges.some((e) => E.isFlat(ch2.shapes, e)));
        check(`⑪k 2-D：直边片的答案在一列中间（第 ${fi + 1} 格 / 共 ${N} 格，直边朝外）——放得进（下面照答案拼完）`, fi > 0 && fi < N - 1);
      }
      if (i === 5) check('⑪l 2-F：固定片里画一圈虚线', (await p.$$('.pc.fixed .inner')).length === Lv.prefilled.length && Lv.prefilled.length === 3);
    },
  });
  // 颜色每次打开一关重新发
  const deals = [];
  for (let t = 0; t < 5; t++) {
    await p.goto(JD + '#/c/2', { waitUntil: 'load' });
    await p.waitForSelector('.lvl');
    await p.click('.lvl[data-i="0"]');
    await inLevel(p, 'A', 2);
    deals.push((await p.$$eval('.pc .body', (els) => els.map((e) => e.style.fill))).join());
  }
  check('⑪m 颜色每次打开一关随机重新发', new Set(deals).size > 1, `${new Set(deals).size} 种`);
  // 过关画面在手牌区那一栏
  await p.goto(JD + '?dev=1#/p/2/A', { waitUntil: 'load' });
  await inLevel(p, 'A', 2);
  await p.click('#devBtn'); await p.click('#dSolve');
  await won(p);
  const wo = await p.evaluate(() => {
    const g = window.__jd.game, xs = g.slotPx.flatMap((s) => s.vs.map((v) => v[0]));
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { col: document.querySelector('.ov.win').classList.contains('col'), boardR: Math.max(...xs), badgeL: r('.ov.win .tbadge').left, menuL: r('#wMenu').left, nextL: r('#wNext').left, badgeR: r('.ov.win .tbadge').right, vw: innerWidth };
  });
  check('⑪n 过关画面在手牌区那一栏：不挡住拼好的那一列', wo.col && wo.badgeL > wo.boardR && wo.menuL > wo.boardR && wo.nextL > wo.boardR && wo.badgeR <= wo.vw, JSON.stringify(wo));
  await ctx.close();
}

// ⑫ 第三章：方块 2×2，点一下转 90°、固定片、整块转了的答案也算、十关玩通
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第三章');
  await playChapter(p, ch3, '⑫', {
    pick: (Lv, i) => (Lv.accepts_whole_board_turn ? E.solve(ch3, Lv).find((x) => x.some((c, k) => c.piece !== E.answerPlace(ch3, Lv)[k].piece)) : E.answerPlace(ch3, Lv)),
    each: async (Lv, i) => {
      if (i !== 0) return;
      const a0 = await p.evaluate(() => { const g = window.__jd.game; return { col: g.col, slots: g.slotPx.length, sides: g.slotPx[0].vs.length }; });
      check('⑫e 3-A：2×2 四个方格、板在上手牌在下（不是第二章那种左右排）', !a0.col && a0.slots === 4 && a0.sides === 4, JSON.stringify(a0));
      const fx = Lv.prefilled[0];
      check(`⑫f 3-A：固定片在 ${fx.slot}、片里画一圈虚线`, (await placeArr(p))[Lv.board.index[fx.slot]]?.piece === fx.piece && (await p.$$(`.pc.fixed[data-id="${fx.piece}"] .inner`)).length === 1);
      const free = await G(p, (g) => g.handIds[0]);
      const before = await G(p, (g, id) => g.pos[id].A, free);
      await tapPiece(p, free);
      const turned = await G(p, (g, id) => g.pos[id].A, free);
      check('⑫g 点一下顺时针转 90°', turned - before === 90, `${before} → ${turned}`);
      await p.click('#undoBtn'); await p.waitForTimeout(60);
    },
  });
  check('⑫h 3-B（没有固定片）拿整块转过的那一种解拼，也判过关', true);
  await ctx.close();
}
}

if (TWO) {
// ⑬ 第四章：方块连成一列（竖着，第 1 格在最下面）。每关从最上面那一格倒着往下拼——
// 站长 12-28：「玩家可以第一片放任意的，只要拼放正确并且最后拼满即可」，不许要求先放直边片。
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第四章');
  await playChapter(p, ch4, '⑬', {
    order: (Lv) => Lv.board.slots.map((_, i) => i).reverse(),
    each: async (Lv, i) => {
      if (i !== 2) return; // 4-C：最长的一列（8 格）
      const lay = await p.evaluate(() => {
        const g = window.__jd.game, r = g.el.getBoundingClientRect(), xs = [], ys = [];
        for (const s of g.slotPx) for (const v of s.vs) { xs.push(v[0] + r.left); ys.push(v[1] + r.top); }
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const s0 = g.slotPx[0].vs, side = Math.hypot(s0[1][0] - s0[0][0], s0[1][1] - s0[0][1]);
        return { col: g.col, n: g.slotPx.length, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), side, pause: box('#pauseBtn').bottom, keys: Math.min(box('#undoBtn').top, box('#redoBtn').top), hand: box('#hand').left };
      });
      check('⑬e 4-C：八格一列、板在左手牌在右，整列在屏幕里、在暂停键下面、在两颗键上面，每格边长 ≥ 60',
        lay.col && lay.n === 8 && lay.minX >= 0 && lay.maxX <= lay.hand && lay.minY >= lay.pause && lay.maxY <= lay.keys && lay.side >= 60, JSON.stringify(lay));
    },
  });
  check('⑬f 第四章每关都是从最上面那一格倒着拼完的（不先放直边片）', true);
  await ctx.close();
}

// ⑮ 第五章：大三角 1-3-5（九格，板在上手牌在下），十关玩通
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第五章');
  await playChapter(p, ch5, '⑮', {
    each: async (Lv, i) => {
      if (i) return;
      const a0 = await p.evaluate(() => { const g = window.__jd.game; return { col: g.col, slots: g.slotPx.length, sides: g.slotPx.every((x) => x.vs.length === 3) }; });
      check('⑮e 5-A：九个三角格、板在上手牌在下（不是第二、四章那种左右排）', !a0.col && a0.slots === 9 && a0.sides, JSON.stringify(a0));
    },
  });
  await ctx.close();
}

// ⑯ 第六章：大三角 1-3-5 加一个红色小球。小球颜色固定、点它不转（转了也看不出来）、放进尖朝下的格子也放得进（替它对齐）。
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第六章');
  await playChapter(p, ch6, '⑯', {
    each: async (Lv, i) => {
      const fill = await p.$eval('.pc[data-id="BALL"] .body', (e) => e.style.fill);
      if (fill !== 'rgb(229, 57, 53)' && fill !== '#e53935' && fill !== '#E53935') check(`⑯e 6-${Lv.letter}：小球是固定的红色（#E53935）`, false, fill);
      if (i !== 0) return;
      check('⑯e 小球是固定的红色（#E53935），不跟着随机配色', /229, 57, 53|e53935/i.test(fill), fill);
      const others = await p.$$eval('.pc:not([data-id="BALL"]) .body', (els) => els.map((e) => e.style.fill));
      check('⑯f 别的片不发这个红', others.every((f) => !/229, 57, 53|e53935/i.test(f)), others.join(' '));
      const b0 = await G(p, (g) => ({ A: g.pos.BALL.A, h: g.hist.length }));
      await tapPiece(p, 'BALL');
      const b1 = await G(p, (g) => ({ A: g.pos.BALL.A, h: g.hist.length }));
      check('⑯g 点小球：不转、不算一步', b1.A === b0.A && b1.h === b0.h, JSON.stringify([b0, b1]));
      // 答案里小球在哪一格；那一格尖朝上就另找一关拼的时候验——这里直接拖进去，开局角度是尖朝上的那几个之一
      const ans = E.answerPlace(ch6, Lv), bi = ans.findIndex((c) => c.piece === 'BALL');
      const okAt = E.rAt(Lv.board, Lv.canon, bi, b1.A) >= 0;
      await dragTo(p, 'BALL', await slotC(p, bi));
      const pl = await placeArr(p);
      check(`⑯h 小球拖进第 ${bi + 1} 格（${Lv.board.slots[bi].id}）：开局角度${okAt ? '本来就对得上' : '对不上（尖朝向不同），替它对齐'}，放得进`, pl[bi]?.piece === 'BALL', JSON.stringify(pl[bi]));
      if (pl[bi]) { await p.click('#undoBtn'); await p.waitForTimeout(80); }
    },
  });
  // 小球转在一个对不上它那一格的角度上，也放得进
  {
    // 尖朝上、尖朝下的格子要的角度差 60°：0° 和 60° 里总有一个对不上小球那一格。
    const L6 = ch6.levels[1], ballDown = { L: L6, i: E.answerPlace(ch6, L6).findIndex((c) => c.piece === 'BALL') };
    await p.goto(JD + `?dev=1#/p/6/${ballDown.L.letter}`, { waitUntil: 'load' });
    await inLevel(p, ballDown.L.letter, 6);
    const wrong = [0, 60].find((a) => E.rAt(ballDown.L.board, ballDown.L.canon, ballDown.i, a) < 0);
    await p.evaluate((a) => { const g = window.__jd.game; g.pos.BALL.A = a; g.render(false); }, wrong);
    await p.waitForTimeout(60);
    await dragTo(p, 'BALL', await slotC(p, ballDown.i));
    const pl = await placeArr(p);
    check(`⑯i 6-${ballDown.L.letter}：小球转在对不上那一格的角度（${wrong}°）拖进去，也放得进（小球没有方向）`, pl[ballDown.i]?.piece === 'BALL', JSON.stringify(pl[ballDown.i]));
  }
  await ctx.close();
}

// ⑰ 第七章：方块 3×3（九格），十关玩通
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第七章');
  await playChapter(p, ch7, '⑰', {
    each: async (Lv, i) => {
      if (i) return;
      const a0 = await p.evaluate(() => { const g = window.__jd.game; return { col: g.col, slots: g.slotPx.length, sides: g.slotPx.every((x) => x.vs.length === 4) }; });
      check('⑰e 7-A：3×3 九个方格、板在上手牌在下', !a0.col && a0.slots === 9 && a0.sides, JSON.stringify(a0));
    },
  });
  await ctx.close();
}

// ⑭ 七十关：一开局头一个放的是最后那一格的片（不是直边片），放得进。和 ⑬ 一起守着「第一片放哪一片都行」。
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '先放哪一片都行');
  const bad = [];
  for (const C of CHS) for (const Lv of C.levels) {
    await p.goto(JD + `?dev=1#/p/${C.number}/${Lv.letter}`, { waitUntil: 'load' }); // 只换 # 后面：同一页里 route() 换一关
    await inLevel(p, Lv.letter, C.number);
    const ans = E.answerPlace(C, Lv);
    const fixed = await G(p, (g) => [...g.fixed]);
    let k = ans.length - 1;
    while (k > 0 && fixed.includes(ans[k].piece)) k--;
    if (!(await putPiece(p, ans[k].piece, k, ans[k].r))) bad.push(`${C.number}-${Lv.letter}`);
  }
  check(`⑭ ${CHS.length} 章 ${CHS.reduce((s, C) => s + C.levels.length, 0)} 关：头一个放最后那一格的片（不先放直边片）都放得进`, bad.length === 0, bad.join(' '));
  await ctx.close();
}

// ⑱ 七十关 × 两种屏幕：开局手牌区里每片（连干扰片）整片都在手牌区里、互不相碰；拼好之后连凸起都在屏幕里、在暂停键下面、
// 在两颗键上面、一列那两章在手牌区左边。v2 修改说明第五节：凸起被裁、板压住按钮、手牌区被屏幕底边切掉、干扰片看不全。
// 量的是片的真实轮廓（沿 path 取点），不是外框：三角片转 60° 时外框比片大一圈，方块的凸起从左右竖边伸出去。
{
  const inPoly = (q, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
  // 两片「相碰」：一片的轮廓点有一个落进另一片里面 1.5 像素以上（贴着不算）
  const shrink = (pts) => { const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length, cy = pts.reduce((s, q) => s + q[1], 0) / pts.length; return pts.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; return [x - ((x - cx) / d) * 1.5, y - ((y - cy) / d) * 1.5]; }); };
  for (const [w, h] of [[402, 874], [360, 640]]) {
    const ctx = await ctxOf({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 }, freshLS);
    const p = watch(await ctx.newPage(), `布局 ${w}×${h}`);
    const handBad = [], boardBad = [], tiny = [];
    let minSide = Infinity;
    for (const C of CHS) for (const Lv of C.levels) {
      const tag = `${C.number}-${Lv.letter}`;
      await p.goto(JD + `?dev=1#/p/${C.number}/${Lv.letter}`, { waitUntil: 'load' });
      await inLevel(p, Lv.letter, C.number);
      const hr = await p.$eval('#hand', (e) => { const r = e.getBoundingClientRect(); return { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom, ih: innerHeight }; });
      const hand = await outlines(p, '.pc:not(.onboard) .body');
      const out = hand.filter((o) => { const b = boxOf(o.pts); return b.x0 < hr.x0 - 1 || b.x1 > hr.x1 + 1 || b.y0 < hr.y0 - 1 || b.y1 > hr.y1 + 1; }).map((o) => o.id);
      const hit = [];
      for (let a = 0; a < hand.length; a++) for (let b = a + 1; b < hand.length; b++) {
        const A = shrink(hand[a].pts), B = shrink(hand[b].pts);
        if (A.some((q) => inPoly(q, hand[b].pts)) || B.some((q) => inPoly(q, hand[a].pts))) hit.push(hand[a].id + '×' + hand[b].id);
      }
      if (hand.length !== Lv.pieces.length - Lv.prefilled.length || out.length || hit.length || hr.y1 > hr.ih + 0.5) handBad.push(`${tag}:${hand.length}片${out.length ? ' 出界 ' + out : ''}${hit.length ? ' 相碰 ' + hit : ''}`);
      // 拼好：照答案摆上去（不经过拖，只量布局）
      await p.evaluate((ans) => { const g = window.__jd.game, E = window.__jd.E; ans.forEach((c, i) => { g.pos[c.piece] = { slot: i, A: E.slotAngle(g.B, g.canon, i, c.r) }; }); g.render(false); }, E.answerPlace(C, Lv));
      await p.waitForTimeout(40);
      const lim = await p.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(); return { W: innerWidth, pause: b('#pauseBtn').bottom, keys: Math.min(b('#undoBtn').top, b('#redoBtn').top), hand: b('#hand').left, col: window.__jd.game.col }; });
      const on = await outlines(p, '.pc.onboard .body');
      const bb = boxOf(on.flatMap((o) => o.pts));
      if (on.length !== Lv.board.slots.length || bb.x0 < -0.5 || bb.x1 > lim.W + 0.5 || bb.y0 < lim.pause - 0.5 || bb.y1 > lim.keys + 0.5 || (lim.col && bb.x1 > lim.hand + 0.5))
        boardBad.push(`${tag}:${JSON.stringify({ n: on.length, ...Object.fromEntries(Object.entries(bb).map(([k, v]) => [k, Math.round(v)])), ...lim })}`);
      // 格子的边长（三角 = 边长；方块 = 边长）：太小手指点不中
      const side = await G(p, (g) => { const v = g.slotPx[0].vs; return Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]); });
      minSide = Math.min(minSide, side);
      if (side < (w < 380 ? 50 : 70)) tiny.push(`${tag}:${Math.round(side)}`);
    }
    check(`⑱a ${w}×${h}：七十关开局，手牌区里每片（连干扰片）整片在手牌区里、互不相碰，手牌区在屏幕里`, handBad.length === 0, handBad.slice(0, 6).join(' / '));
    check(`⑱b ${w}×${h}：七十关拼好，连凸起都在屏幕里、暂停键下面、两颗键上面（一列那两章在手牌区左边）`, boardBad.length === 0, boardBad.slice(0, 4).join(' / '));
    check(`⑱c ${w}×${h}：每关格子边长 ≥ ${w < 380 ? 50 : 70}（最小 ${Math.round(minSide)}）`, tiny.length === 0, tiny.join(' '));
    await ctx.close();
  }
}
}

check('⑨ 控制台没有报错', errs.length === 0, errs.slice(0, 5).join(' / '));
await browser.close();
console.log(fail ? `\n${fail} 项没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
