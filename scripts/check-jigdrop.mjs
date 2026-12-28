/**
 * JigDrop（暂名）网页模拟：play-slides.com/jigsaw/（public/jigsaw/）。站长 2026-12-27 定的第一阶段：第一章（三角 4 片，A–G 七关）；
 * 同一天晚些时候换上「改改」那一版第一章、加了第二章（三角连成一列，5–9 格，A–G 七关）。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8872 dist &
 *   node scripts/check-jigdrop.mjs http://localhost:8872/
 *
 * 这一页是另一款游戏（以后打包成 App），和 Slides 无关。原来那张拼图测试页挪到了 /jigsaw-old/（check-jigsaw 守着它）。
 *
 *   ① 纯 node：引擎对两章数据——第一章每关按规则搜出来正好 3 种解（标准答案 + 整体转 120° / 240°，A 关有预填所以只剩 1 种）；
 *     第二章每关带上固定片只有 1 种解（直边要压在起点边上——拿掉这一条，第 5、7 关会多出「干扰片顶掉直边片」的拼法）；
 *     干扰片哪一种解都用不上、数据里写的接缝都判成契合、按形状数据画出来的轮廓和数据自带的轮廓一致、拼好之后相邻两片
 *     不重叠也不留缝（按网格撒点数）。
 *   ② 页面文件：相对路径（以后打包成 App 要能原样搬）、不连任何外部网址、/jigsaw 不带斜杠会补上。
 *   ③ 浏览器（402 × 874，设计图那个尺寸）：首页章节条、章节页关卡条的位置和尺寸照设计图；没内容的章节点了不进去。
 *   ④ 从首页一路真拖真点玩通七关：A 关预填片拖不走；B 关用整体转过 120° 的那个解也算过关；G 关干扰片拼完留在手牌区；
 *     过关后章节页出绿色用时、下一关解锁。
 *   ⑤ 放片只有对、错两种（站长 12-27）：角度不对 / 格子有片 / 和邻居对不上都放不进——片落回原处、不算一步，场上已有那一片
 *     对不上的边亮红线（新放上的不亮）、三秒后收掉；放对了照屏幕上的角度原样放进去，不替玩家转。板上的片点一下退回手牌区。没有提示键。撤销 / 恢复、暂停菜单
 *     （圆键「继续」、重开、色盲友好不加字母、保存之后回章节页），保存后再进来盘面和用时都在。过关画面的「菜单」。
 *   ⑥ 第一次玩跳「点击旋转拼图」，只跳一次。点一下顺时针转 60°（三角）。
 *   ⑩ 小烟花（不减弱动态效果）：头一回过关放、更快放、没更快不放，画布上真画了东西。
 *   ⑪ 第二章：板面在左、手牌区在右（一列太高，照第一章的排法片会小得点不准）；起点边的黑线 / 白虚线、放上片之后收起；直边
 *     没压在起点边上放不进；七关一路真拖真点玩通；固定片画内圈虚线；过关画面挪进手牌区那一栏。直边是一道淡黄色的实线、不加光。
 *     颜色每次打开一关随机发，每片不同色。
 *   ⑦ 几种手机尺寸：没有横向滚动，手牌区和板面都在屏幕里（第二章 9 格那一关也是）；触屏拖得动。
 *   ⑧ 开发者模式 ?dev=1：有那颗键，一键摆好能过关，操作记录记下来了。
 *   控制台没有报错。
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://localhost:8872/').replace(/\/?$/, '/');
const JD = BASE + 'jigsaw/';
let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};

// ── ① 引擎 × 两章数据（纯 node）──────────────────────────────────────────────
const E = await import(new URL('../public/jigsaw/js/engine.js', import.meta.url));
const readJSON = (f) => JSON.parse(readFileSync(new URL('../public/jigsaw/chapters/' + f, import.meta.url), 'utf8'));
const MAN = readJSON('index.json');
const ch = E.buildChapter(readJSON('chapter1.json'));
const ch2 = E.buildChapter(readJSON('chapter2.json'));
const ch3 = E.buildChapter(readJSON('chapter3.json'));
const ch4 = E.buildChapter(readJSON('chapter4.json'));
const ch5 = E.buildChapter(readJSON('chapter5.json'));
const CHS = [ch, ch2, ch3, ch4, ch5];
check('①a 清单里第 1–5 章指向 chapter1–5.json，其余还没有内容', [1, 2, 3, 4, 5].every((n) => MAN.chapters[n - 1].file === `chapter${n}.json`) && MAN.chapters.slice(5).every((c) => !c.file));
check('①b 第一章 7 关、板面 4 格（1-3 排列）、形状不再缩放', ch.levels.length === 7 && ch.board.slots.length === 4 && ch.board.seams.length === 3 && ch.scale === 1);
check('①b2 第二章 7 关、每关自己一张板：5 5 7 7 7 9 9 格；起点边前五关一条、后两关两条（都在第 1 格）',
  ch2.levels.length === 7 && ch2.levels.map((L) => L.board.slots.length).join() === '5,5,7,7,7,9,9' &&
  ch2.levels.map((L) => L.board.start.length).join() === '1,1,1,1,1,2,2' && ch2.levels.every((L) => L.board.start.every((s) => s.slot === 0)),
  ch2.levels.map((L) => L.board.slots.length + '/' + (L.board.start || []).length).join(' '));
const rots = E.boardRotations(ch.board);
check('①c 板面转 120° / 240° 和自己重合', rots.map((r) => r.angle).join() === '120,240', JSON.stringify(rots));
const area = (p) => p.reduce((s, [x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length]; return s + x0 * y1 - x1 * y0; }, 0) / 2;
const same = (a, b) => a.every((c, i) => c.piece === b[i].piece && c.r === b[i].r);
/** 两章都要量的：干扰片、接缝、轮廓、叠缝。 */
function shapeChecks(C, L, tag, free) {
  const ans = E.answerPlace(C, L);
  const decoys = L.pieces.filter((p) => p.is_decoy).map((p) => p.id);
  check(`①f ${tag}：干扰片（${decoys.join() || '无'}）哪一种解都用不上`, free.every((s) => s.every((c) => !decoys.includes(c.piece))));
  check(`①g ${tag}：标准答案的 ${L.board.seams.length} 条接缝都契合`, L.board.seams.length === (L.seams || []).length && E.seamStatus(C, L, ans).every((s) => s.ok) && E.isComplete(C, L, ans));
  // 画出来的轮廓 vs 数据自带的整片轮廓（三角那两章叫 outline_up_orientation、方块那一章叫 outline；面积和朝向无关，所以拿这一章的标准形直接比）。
  let dev = 0;
  for (const p of L.pieces) {
    const mine = E.pieceOutline(C.shapes, L.canon[p.edges.length], p.edges, 0, C.scale);
    dev = Math.max(dev, Math.abs(Math.abs(area(mine)) - Math.abs(area(p.outline_up_orientation || p.outline))));
  }
  check(`①h ${tag}：按形状数据画的轮廓和数据自带的整片轮廓面积一致`, dev < 2e-3, `最大差 ${dev.toExponential(1)}`);
  // 拼好之后撒点：每个点最多落在一片里（不叠）；接缝两边 0.2 之内的每个点都至少在一片里（不留缝）。
  // 只量接缝附近：外边本来就可以是凹的（外边不检查），那些凹口在板面轮廓里留着空，是设计如此。「改改」那一版起有占满整条边的
  // 凹口（圆弧、大三角，最深 0.29），挖到接缝的端点旁边——所以离任何一条外边比最深的凸起还近的点也不算（2-C、1-C 量出来的
  // 几百个「缝」全是这种，离外边都在 0.28 以内）。接缝中段真有缝照样数得到。
  const B = L.board;
  const deep = Math.max(...Object.values(C.shapes).flatMap((sh) => sh.curve.map(([, v]) => Math.abs(v) * C.scale))) + 0.01;
  const outer = B.slots.flatMap((sl) => sl.nb.map((nb, e) => (nb ? null : [sl.vs[e], sl.vs[(e + 1) % sl.n]])).filter(Boolean));
  const outs = ans.map((c, i) => E.pieceOutline(C.shapes, B.slots[i].vs, L.pieces[L.pieceIndex[c.piece]].edges, c.r, C.scale));
  let overlap = 0, holes = 0, total = 0;
  const segD = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy))); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
  const nearSeam = (q) => B.seams.some(({ a: [si, ei] }) => { const vs = B.slots[si].vs; return segD(q, vs[ei], vs[(ei + 1) % vs.length]) < 0.2; }) && outer.every(([a, b]) => segD(q, a, b) > deep);
  const bb = B.bbox;
  for (let x = bb.x - 0.3; x <= bb.x + bb.w + 0.3; x += 0.013) {
    for (let y = bb.y - 0.3; y <= bb.y + bb.h + 0.3; y += 0.013) {
      const k = outs.filter((o) => E.pointInPolygon([x, y], o)).length;
      if (k > 1) overlap++;
      if (k === 0 && E.pointInPolygon([x, y], B.outline) && nearSeam([x, y])) holes++;
      total++;
    }
  }
  check(`①i ${tag}：拼好之后相邻两片不叠、板面里不留缝`, overlap <= 3 && holes <= 3, `叠 ${overlap} / 缝 ${holes} / 共 ${total} 点`);
}
for (const L of ch.levels) {
  const tag = `1-${L.letter}（${L.title}）`;
  const free = E.solve(ch, L, { fixed: [] });
  const sols = E.solve(ch, L);
  const ans = E.answerPlace(ch, L);
  // 标准答案整体转一下：第 i 格的片挪到 perm[i]；每格的边号是各自从一处顺时针数起的，转过去之后旋转值整体差一个常数 d。
  const turned = rots.map(({ perm }) => (s) => [0, 1, 2].some((d) => ans.every((c, i) => s[perm[i]].piece === c.piece && s[perm[i]].r === (c.r + d) % 3)));
  check(`①d ${tag}：不看预填按规则搜，正好 3 种解 = 答案 + 整体转 120° / 240°`, free.length === 3 && free.some((s) => same(s, ans)) && turned.every((f) => free.some(f)), `${free.length} 种`);
  check(`①e ${tag}：带上预填还剩 ${L.prefilled.length ? 1 : 3} 种`, sols.length === (L.prefilled.length ? 1 : 3));
  shapeChecks(ch, L, tag, free);
}
for (const L of ch2.levels) {
  const tag = `2-${L.letter}（${L.title}）`;
  const sols = E.solve(ch2, L);
  const ans = E.answerPlace(ch2, L);
  check(`①j ${tag}：带上固定片按规则搜只有 1 种解，就是标准答案`, sols.length === 1 && same(sols[0], ans), `${sols.length} 种`);
  shapeChecks(ch2, L, tag, sols);
}
// 「起点边上要压着直边」这一条真的在起作用：拿掉它，有干扰片的两关（第 5、7 关）会多出解。
{
  const loose = (L) => E.solve(ch2, { ...L, board: { ...L.board, start: null } }).length;
  const n = [4, 6].map((i) => loose(ch2.levels[i]));
  check('①k 第二章 E、G 关：不管起点边就不止一种解（所以这一条规则不能省）', n.every((x) => x > 1), n.join(' / '));
}
// 第三章（方块 2×2）：制作说明第 3、4 节——没有固定片的 B、C、D 关正好 4 种解 = 答案 + 整体转 90° / 180° / 270°；有固定片的
// A、E、F、G 关只有 1 种解；E、F、G 的固定片是谜题的一部分：拿掉它分别有 8、8、12 种放法（说明原话）。
check('①m 方块点一下转 90°；三角 60°', E.rotStep(4) === 90 && E.rotStep(3) === 60);
{
  const rots3 = E.boardRotations(ch3.board);
  check('①n 第三章 2×2 板面能整体转 90° / 180° / 270°', rots3.map((r) => r.angle).sort((a, b) => a - b).join() === '90,180,270', rots3.map((r) => r.angle).join());
  const freeN = [];
  for (const L of ch3.levels) {
    const tag = `3-${L.letter}（${L.title}）`;
    const sols = E.solve(ch3, L), ans = E.answerPlace(ch3, L);
    const free = E.solve(ch3, L, { fixed: [] });
    freeN.push(free.length);
    if (L.prefilled.length) check(`①o ${tag}：带上固定片只有 1 种解，就是标准答案`, sols.length === 1 && same(sols[0], ans), `${sols.length} 种`);
    else {
      const turned = rots3.map(({ perm }) => (x) => [0, 1, 2, 3].some((d) => ans.every((c, i) => x[perm[i]].piece === c.piece && x[perm[i]].r === (c.r + d) % 4)));
      check(`①o ${tag}：没有固定片，正好 4 种解 = 答案 + 整体转 90° / 180° / 270°`, sols.length === 4 && sols.some((x) => same(x, ans)) && turned.every((f) => sols.some(f)), `${sols.length} 种`);
    }
    shapeChecks(ch3, L, tag, sols);
  }
  check('①p 第三章 E、F、G 拿掉固定片：8、8、12 种放法（固定片是谜题的一部分）', freeN.slice(4).join() === '8,8,12', freeN.join());
}
// 第四章（方块连成一列，竖着、第 1 格在最下面）：制作说明第 1、3、4 节——长度 5 6 7 7 8 9 9；起点边前五关一条（第 1 格底边）、
// 后两关三条（第 1 格底、左、右）；每关唯一解；第 4、5 关拿掉固定片不唯一，第 6、7 关两片固定片拿掉任何一片都不唯一；第 5、7 关
// 各一片干扰片。
{
  check('①r 第四章 7 关：5 6 7 7 8 9 9 格；起点边前五关一条（第 1 格底边）、后两关三条（第 1 格底、左、右）',
    ch4.levels.length === 7 && ch4.levels.map((L) => L.board.slots.length).join() === '5,6,7,7,8,9,9' &&
    ch4.levels.map((L) => L.board.start.length).join() === '1,1,1,1,1,3,3' &&
    ch4.levels.every((L) => L.board.start.every((x) => x.slot === 0) && L.board.start.some((x) => x.edge === 2)),
    ch4.levels.map((L) => L.board.slots.length + '/' + L.board.start.length).join(' '));
  for (const L of ch4.levels) {
    const tag = `4-${L.letter}（${L.title}）`;
    const sols = E.solve(ch4, L), ans = E.answerPlace(ch4, L);
    check(`①s ${tag}：带上固定片按规则搜只有 1 种解，就是标准答案`, sols.length === 1 && same(sols[0], ans), `${sols.length} 种`);
    shapeChecks(ch4, L, tag, sols);
    const fx = L.prefilled || [];
    if (fx.length) {
      const drop = fx.map((_, i) => E.solve(ch4, L, { fixed: fx.filter((__, j) => j !== i) }).length);
      check(`①t ${tag}：固定片是谜题的一部分——拿掉任何一片都不止一种解`, drop.every((x) => x > 1), drop.join(' / '));
    }
  }
  check('①u 第四章：第 4–7 关有固定片（一、一、二、二片），第 5、7 关各一片干扰片',
    ch4.levels.map((L) => (L.prefilled || []).length).join() === '0,0,0,1,1,2,2' &&
    ch4.levels.map((L) => L.pieces.length - L.board.slots.length).join() === '0,0,0,0,1,0,1');
  const sps = ch4.levels.map((L) => E.startPlacement(ch4, L));
  check('①v 第四章：第 1–5 关起始片只有一种摆法（开局就转好），第 6、7 关不止一种', sps.slice(0, 5).every(Boolean) && sps.slice(5).every((x) => x === null), JSON.stringify(sps));
}
// 第五章（大三角 1-3-5，9 片）：制作说明第 1、3、4 节——七关同一块板（边长 3 的大三角，9 格）；起点边都在左下角 3-1：前五关一条
// （底边）、后两关两条（左斜边、底边）；每关唯一解；第 4–7 关拿掉固定片不唯一；第 5、7 关各一片干扰片，不查「直边压在起点边上」
// 就会多出拿干扰片顶掉直边片的解（说明第 3 节的注意）。
{
  const i31 = ch5.levels[0].board.index['3-1'];
  check('①w 第五章 7 关：同一块 9 格大三角（1-3-5）；起点边都在 3-1——前五关底边一条、后两关左斜边和底边两条',
    ch5.levels.length === 7 && ch5.levels.every((L) => L.board.slots.length === 9 && L.board.slots.every((x) => x.n === 3)) &&
    ch5.levels.map((L) => L.board.start.length).join() === '1,1,1,1,1,2,2' &&
    ch5.levels.every((L) => L.board.start.every((x) => x.slot === i31)) &&
    ch5.levels.slice(5).every((L) => L.board.start.map((x) => x.edge).sort().join() === '0,2'),
    ch5.levels.map((L) => L.board.start.map((x) => x.slot + ':' + x.edge).join('+')).join(' '));
  for (const L of ch5.levels) {
    const tag = `5-${L.letter}（${L.title}）`;
    const sols = E.solve(ch5, L), ans = E.answerPlace(ch5, L);
    check(`①x ${tag}：带上固定片按规则搜只有 1 种解，就是标准答案`, sols.length === 1 && same(sols[0], ans), `${sols.length} 种`);
    shapeChecks(ch5, L, tag, sols);
  }
  const freeN = ch5.levels.slice(3).map((L) => E.solve(ch5, L, { fixed: [] }).length);
  check('①y 第五章第 4–7 关各一片固定片，拿掉它就不止一种解', ch5.levels.map((L) => (L.prefilled || []).length).join() === '0,0,0,1,1,1,1' && freeN.every((x) => x > 1), freeN.join(' / '));
  const loose = [4, 6].map((i) => E.solve(ch5, { ...ch5.levels[i], board: { ...ch5.levels[i].board, start: null } }).length);
  check('①z 第五章第 5、7 关各一片干扰片；不管起点边就不止一种解（所以这一条判定不能省）',
    ch5.levels.map((L) => L.pieces.length - 9).join() === '0,0,0,0,1,0,1' && loose.every((x) => x > 1), loose.join(' / '));
  const sps = ch5.levels.map((L) => E.startPlacement(ch5, L));
  check('①z2 第五章：第 1–5 关起始片只有一种摆法（开局就转好），第 6、7 关不止一种', sps.slice(0, 5).every((x) => x && x.slot === i31) && sps.slice(5).every((x) => x === null), JSON.stringify(sps));
}
// 圆弧（三章制作说明）：片的外接圆的一段，圆心在片的中心——一片的边全是圆弧凸，合起来正好一个正圆（三角 1/3、方块 1/4）。
for (const [C, n, tag] of [[ch, 3, '三角'], [ch3, 4, '方块']]) {
  const arc = Object.keys(C.shapes).find((k) => C.shapes[k].name === '圆弧');
  const poly = E.pieceOutline(C.shapes, C.levels[0].canon[n], Array(n).fill({ shape: Number(arc), sign: '凸' }), 0, C.scale);
  const c = poly.reduce((a, q) => [a[0] + q[0] / poly.length, a[1] + q[1] / poly.length], [0, 0]);
  const ds = poly.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])), R = 0.5 / Math.sin(Math.PI / n);
  check(`①q ${tag}：${n} 条边全是圆弧凸，画出来正好是外接圆（半径 ${R.toFixed(4)}）`, ds.every((d) => Math.abs(d - R) < 1e-3), `${Math.min(...ds).toFixed(4)}–${Math.max(...ds).toFixed(4)}`);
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
  return !!(pl[i] && pl[i].piece === id && pl[i].r === r);
}
/** 放不进那一下：片停一下（650 毫秒）就落回去。 */
const settled = (p) => p.waitForFunction(() => !window.__jd.game.held, null, { timeout: 3000 });
async function solveWith(p, sol) {
  let ok = true;
  const fixed = await G(p, (g) => [...g.fixed]);
  for (let i = 0; i < sol.length; i++) if (!fixed.includes(sol[i].piece)) ok = (await putPiece(p, sol[i].piece, i, sol[i].r)) && ok;
  return ok;
}

// ③ 首页、章节页、信息页
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '首页');
  await p.goto(JD, { waitUntil: 'load' });
  await p.waitForSelector('.chap');
  const bars = await p.$$eval('.chap', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
  check('③a 首页：六条章节条，367 × 125、左 17.5、从 76 开始每条隔 150（设计图）', bars.length === 6 && bars.every((b, i) => near(b, [17.5, 76 + 150 * i, 367, 125])), JSON.stringify(bars.slice(0, 2)));
  const fills = await p.$$eval('.chap rect', (els) => els.map((e) => e.getAttribute('class')));
  check('③b 第 1 章（当前章节）深蓝，其余灰', fills[0] === 'f-blue' && fills.slice(1).every((f) => f === 'f-gray'), fills.join());
  check('③c 右上角 i 键：54 × 54，在 (318, 13)', near(await rect(p, '#infoBtn'), [318, 13, 54, 54]));
  const num = await p.$eval('.chap text', (e) => [e.getAttribute('x'), e.getAttribute('y'), e.getAttribute('font-size'), getComputedStyle(e).fontFamily]);
  check('③d 章节号：95 号 Chalkboard SE，基线照设计图（x 24 / y 92）', num[0] === '24' && num[1] === '92' && num[2] === '95' && /Chalkboard SE/.test(num[3]), num.join(' | '));
  await p.click('.chap[data-n="6"]');
  await p.waitForTimeout(200);
  check('③e 第 6 章还没有内容：点了不进去，提示「制作中」', (await p.evaluate(() => location.hash)) === '' && (await p.$eval('.toast', (e) => e.textContent)) === '制作中');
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
  check('③h 章节页：A–G 七条，346 × 74，从 202 开始每条隔 87；A 能玩，其余没解锁', lv.length === 7 && lv.every((l, i) => l[2] === 202 + 87 * i && l[3] === 346 && l[4] === 74) && lv[0][0] === 'open' && lv.slice(1).every((l) => l[0] === 'locked'), JSON.stringify(lv.slice(0, 2)));
  check('③i 章节页：深蓝底板 367 宽、从 76 开始', near(await rect(p, '.cpanel'), [17.5, 76, 367, 762]));
  await p.click('.lvl[data-i="1"]', { force: true });
  await p.waitForTimeout(150);
  check('③j 没解锁的 B 点了不进去', (await p.evaluate(() => location.hash)) === '#/c/1');
  await ctx.close();
}

// ④⑤⑥ 玩通七关
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '七关');
  await p.goto(JD + '#/c/1', { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  await p.click('.lvl[data-i="0"]');
  await inLevel(p, 'A');
  await p.waitForTimeout(200);
  // ⑥ 第一次玩的提示
  const tip = await p.$eval('.tip', (e) => e.textContent).catch(() => null);
  check('⑥a 第一次玩：跳出「点击旋转拼图」', tip === '点击旋转拼图', String(tip));
  // 板面、手牌区、两颗键的位置（设计图：板框 113–462、键 499–555、手牌区 573–833）
  const hand = await rect(p, '#hand');
  check('④a 游戏页：手牌区 367 × 260、在 573（设计图）', near(hand, [17.5, 573, 367, 260]), JSON.stringify(hand));
  check('④b 两颗键 109 × 56、在 499', near(await rect(p, '#undoBtn'), [64, 499, 109, 56], 1.5) && near(await rect(p, '#redoBtn'), [228, 499, 109, 56], 1.5), JSON.stringify([await rect(p, '#undoBtn'), await rect(p, '#redoBtn')]));
  const tri = await G(p, (g) => ({ side: g.k * 2, base: g.slotPx[1].vs[0][1], apex: g.slotPx[0].vs[1][1] }));
  check('④c 三角板面：边长 377、底边在 458、尖在 131.5（设计图那张白三角）', Math.abs(tri.side - 377) < 1 && Math.abs(tri.base - 458) < 1 && Math.abs(tri.apex - 131.5) < 1, JSON.stringify(tri));
  // A：预填 D 拖不走
  const d0 = await placeArr(p);
  await dragTo(p, 'D', [200, 700]);
  const d1 = await placeArr(p);
  check('④d A 关：预填的直边片 D 固定在 1-1，拖不走', d0[0] && d0[0].piece === 'D' && d1[0] && d1[0].piece === 'D');
  check('⑥b 动过一下之后提示收起', (await p.$('.tip:not(.out)')) === null);
  // ⑥ 点一下转 60°，顺时针（站长 12-27：「三角形还是按照之前的 60 度旋转」）
  const a0 = await G(p, (g) => g.pos.A.A);
  await tapPiece(p, 'A');
  const a1 = await G(p, (g) => g.pos.A.A);
  check('⑥c 手牌区点一下：顺时针转 60°', a1 - a0 === 60, `${a0} → ${a1}`);
  check('⑤a0 游戏页没有提示键', (await p.$('#hintBtn')) === null && (await p.$$('.cbtn')).length === 1);
  const ans = (L) => E.answerPlace(ch, L);
  check('④e A 关：照答案在手牌区转好、拖进去', await solveWith(p, ans(ch.levels[0])));
  await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => {});
  const winTxt = await p.$eval('.ov.win .tbadge text', (e) => e.textContent).catch(() => null);
  check('④f 过关：绿色用时牌', /^\d\d:\d\d$/.test(winTxt || ''), String(winTxt));
  check('④f2 过关画面：左边那颗叫「菜单」', (await p.$eval('#wMenu span', (e) => e.textContent).catch(() => null)) === '菜单');
  await p.click('#wMenu');
  await p.waitForSelector('.lvl');
  const st = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  const badge = await p.$eval('.lvl[data-i="0"] svg text:nth-of-type(2)', (e) => e.textContent).catch(() => null);
  check('④g 章节页：A 白底 + 绿色用时，B 解锁', st[0] === 'done' && st[1] === 'open' && /^\d\d:\d\d$/.test(badge || ''), st.join() + ' ' + badge);

  // B：整体转 120° 的那个解
  await p.click('.lvl[data-i="1"]');
  await inLevel(p, 'B');
  check('⑥d 第二次进游戏：不再跳提示', (await p.$('.tip')) === null);
  const B = ch.levels[1];
  const ansB = ans(B);
  const rotB = E.solve(ch, B).find((s) => !s.every((c, i) => c.piece === ansB[i].piece && c.r === ansB[i].r));
  check('④h B 关：按「整体转 120°」的那个解拼', await solveWith(p, rotB));
  check('④i B 关：转过的解也判过关', !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
  await p.click('#wNext');
  await p.waitForFunction(() => location.hash === '#/p/1/C');
  await inLevel(p, 'C');
  await p.waitForTimeout(150);

  // C：放不进的三种、放对了不转、点板上的片退回、撤销 / 恢复
  const C = ch.levels[2];
  const ansC = ans(C);
  const H0 = () => G(p, (g) => g.hist.length);
  // 中心格 2-2 是朝下的格子；先把片转到尖朝上（放得进 2-1 的角度），原样拖进中心格：角度对不上，放不进
  const downId = ansC[2].piece;
  await turnTo(p, downId, 1, 0);
  const upA = await G(p, (g, id) => g.pos[id].A, downId), histUp = await H0(); // 转那几下各算一步，放不进那一下不算
  await dragTo(p, downId, await slotC(p, 2));
  const o1b = await G(p, (g, id) => ({ slot: g.pos[id].slot, held: !!g.held, nofit: document.querySelectorAll('.fx .nofit').length, hist: g.hist.length }), downId);
  check('⑤a 尖朝上的片拖进朝下的格子：放不进（那一格描红、片先停一下）、不算一步', o1b.slot === null && o1b.held && o1b.nofit === 1 && o1b.hist === histUp, JSON.stringify(o1b));
  await settled(p);
  check('⑤a2 停一下之后落回手牌区，角度没被改', (await G(p, (g, [id, a]) => g.pos[id].slot === null && g.pos[id].A === a, [downId, upA])) && (await p.$$('.fx .nofit')).length === 0);
  // 放对一片到 2-1；再找一片「角度对、但和 2-1 那一片对不上」的，转好拖进中心格
  check('⑤b 放对了：照屏幕上的角度原样放进去', await putPiece(p, ansC[1].piece, 1, ansC[1].r) && (await H0()) >= 1);
  const pl1 = await placeArr(p);
  const angBefore = await G(p, (g, id) => g.pos[id].A, ansC[1].piece);
  check('⑤b2 放进去的那一下片没有转（角度和手牌区里一样）', Math.abs(E.normAngle(angBefore - (await G(p, (g, [i, r], E) => E.slotAngle(g.B, g.canon, i, r), [1, ansC[1].r])))) < 1);
  let bad = null;
  for (const q of C.pieces) {
    if (q.id === ansC[1].piece) continue;
    for (let r = 0; r < 3 && !bad; r++) {
      const cand = pl1.slice(); cand[2] = { piece: q.id, r };
      const n = E.seamStatus(ch, C, cand).filter((sm) => !sm.ok).length;
      if (n) bad = { id: q.id, r, n };
    }
    if (bad) break;
  }
  const histB = await H0();
  await turnTo(p, bad.id, 2, bad.r);
  const histT = await H0();
  await dragTo(p, bad.id, await slotC(p, 2));
  const c1 = await G(p, (g, id) => ({ slot: g.pos[id].slot, clash: document.querySelectorAll('.fx .clash').length, hist: g.hist.length }), bad.id);
  check('⑤c 角度对、和邻居有一条边对不上：放不进、不算一步，每条坏接缝亮一道红线', c1.slot === null && c1.clash === bad.n && c1.hist === histT && histT >= histB, `${JSON.stringify(c1)} · 坏接缝 ${bad.n}`);
  // 红线描在哪一边：只描场上已有那一片（2-1）的边，新放上的那一片（2-2）不亮（站长 12-27）。按红线中点离两格中心谁近判。
  const side = await G(p, () => {
    const g = window.__jd.game;
    return [...document.querySelectorAll('.fx .clash')].map((el) => {
      const L = el.getTotalLength(), m = el.getPointAtLength(L / 2);
      const d = (i) => Math.hypot(m.x - g.slotPx[i].c[0], m.y - g.slotPx[i].c[1]);
      return d(1) < d(2) ? 'old' : 'new';
    });
  });
  check('⑤c1 红线只在已有那一片的对应边上，新放上的不亮', side.length === bad.n && side.every((x) => x === 'old'), side.join());
  await settled(p);
  check('⑤c2 片落回手牌区、板上原来那片不动', (await G(p, (g, id) => g.pos[id].slot, bad.id)) === null && JSON.stringify(await placeArr(p)) === JSON.stringify(pl1));
  await p.waitForTimeout(2600);
  check('⑤c3 红线三秒左右自己收掉', (await p.$$('.fx .clash')).length === 0);
  // 格子里已经有片：放不进
  const other = C.pieces.find((q) => q.id !== ansC[1].piece).id;
  await turnTo(p, other, 1, 0);
  await dragTo(p, other, await slotC(p, 1));
  check('⑤d 拖到已经有片的格子：放不进，原来那片不动', (await G(p, (g, id) => g.pos[id].slot, other)) === null && JSON.stringify(await placeArr(p)) === JSON.stringify(pl1));
  await settled(p);
  // 板上的片点一下：退回手牌区（不转）
  const hB = await H0();
  await tapPiece(p, ansC[1].piece);
  const back1 = await G(p, (g, id) => ({ slot: g.pos[id].slot, A: g.pos[id].A, hist: g.hist.length }), ansC[1].piece);
  check('⑤e 板上的片点一下：退回手牌区，角度不变，算一步', back1.slot === null && back1.A === angBefore && back1.hist === hB + 1, JSON.stringify(back1));
  await p.click('#undoBtn'); await p.waitForTimeout(60);
  let pl = await placeArr(p);
  check('⑤f 撤销一步：那片回到 2-1', pl[1] && pl[1].piece === ansC[1].piece && pl[1].r === ansC[1].r);
  const steps = await G(p, (g) => g.hist.length + g.fut.length);
  while ((await H0()) > 0) { await p.click('#undoBtn'); await p.waitForTimeout(30); }
  pl = await placeArr(p);
  check('⑤g 撤销到底：板上空了', pl.every((c) => !c));
  await p.click('#redoBtn'); await p.waitForTimeout(60);
  const hf = await G(p, (g) => [g.hist.length, g.fut.length]);
  check('⑤h 恢复一步：回来一步，后面的还在恢复栈里', hf[0] === 1 && hf[1] === steps - 1, `${hf} / 共 ${steps} 步`);
  while ((await H0()) > 0) { await p.click('#undoBtn'); await p.waitForTimeout(30); }
  check('⑤i C 关：拼完', await solveWith(p, ansC) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
  await p.click('#wNext');
  await p.waitForFunction(() => location.hash === '#/p/1/D');
  await inLevel(p, 'D');

  // D：暂停菜单（继续、色盲友好、保存）、再进来
  const D = ch.levels[3];
  const ansD = ans(D);
  const putD = await putPiece(p, ansD[0].piece, 0, ansD[0].r);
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
  check('⑤p 保存过：再进来盘面和用时都在', back.pl[0] && back.pl[0].piece === ansD[0].piece && back.pl[0].r === ansD[0].r && back.ms >= savedMs - 5, (putD ? '' : '存之前头一片就没放进去 · ') + JSON.stringify(back));
  await p.click('#pauseBtn');
  await p.click('#pRestart');
  await p.waitForTimeout(100);
  const rs = await G(p, (g) => ({ pl: g.place(), ms: g.now() }));
  check('⑤q 重开：板上空了、计时从 0 开始', rs.pl.every((c) => !c) && rs.ms < 1000, JSON.stringify(rs));
  check('④j D 关：拼完', await solveWith(p, ansD) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
  for (const i of [4, 5, 6]) {
    await p.click('#wNext');
    await p.waitForFunction((L) => location.hash === '#/p/1/' + L, ch.levels[i].letter);
    await inLevel(p, ch.levels[i].letter);
    await p.waitForTimeout(100);
    const Lv = ch.levels[i];
    check(`④k ${Lv.letter} 关：拼完`, await solveWith(p, ans(Lv)) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
    if (i === 6) {
      const decoy = await G(p, (g) => g.lv.pieces.filter((x) => x.is_decoy).map((x) => g.pos[x.id].slot));
      check('④l G 关：干扰片拼完留在手牌区', decoy.length === 1 && decoy[0] === null);
      check('④m 最后一关：过关画面没有「下一关」', (await p.$('#wNext')) === null);
    }
  }
  await p.click('#wMenu');
  await p.waitForSelector('.lvl');
  const all = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check('④n 七关都过了：章节页全是白底 + 用时', all.every((s) => s === 'done'), all.join());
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
    // 触屏拖：CDP 发触摸事件
    const cdp = await ctx.newCDPSession(p);
    await turnTo(p, 'A', 1, E.answerPlace(ch, ch.levels[0])[1].r); // 开局角度是随机的，先转到放得进 1-2 的那个
    const c = await centerOf(p, 'A'), to = await slotC(p, 1);
    const tp = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await tp('touchStart', c[0], c[1]);
    for (let i = 1; i <= 8; i++) await tp('touchMove', c[0] + ((to[0] - c[0]) * i) / 8, c[1] + ((to[1] - c[1]) * i) / 8);
    await tp('touchEnd');
    await p.waitForTimeout(100);
    const pl = await placeArr(p);
    check('⑦b 触屏：手指按住拼图区的片拖进格子', pl[1] && pl[1].piece === 'A', JSON.stringify(pl));
  }
  // 第二章最长那一关（9 格）：整列都在屏幕里、不压住手牌区和两颗键，片别小得点不准。
  await p.goto(JD + '?dev=1#/p/2/G', { waitUntil: 'load' }); // 开发者模式关关都开着，直接进最后一关
  await inLevel(p, 'G', 2);
  const m2 = await p.evaluate(() => {
    const g = window.__jd.game, hr = document.getElementById('hand').getBoundingClientRect();
    const xs = g.slotPx.flatMap((s) => s.vs.map((v) => v[0])), ys = g.slotPx.flatMap((s) => s.vs.map((v) => v[1]));
    return { side: Math.round(g.k), top: Math.min(...ys), bottom: Math.max(...ys), right: Math.max(...xs), left: Math.min(...xs), handL: hr.left, handB: hr.bottom, ctl: document.getElementById('undoBtn').getBoundingClientRect().top, ih: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
  });
  check(`⑦c ${w}×${h}：第二章 9 格那一列整列在屏幕里、在手牌区左边、在两颗键上面，片的边长 ≥ 80`, m2.sw <= m2.cw && m2.top > 60 && m2.bottom < m2.ctl && m2.left >= 0 && m2.right < m2.handL && m2.handB <= m2.ih + 0.5 && m2.side >= 80, JSON.stringify(m2));
  // 第三章：方块的凸起深（长方形 0.42 条边长），而且从左右两条竖边直着伸出去——拼好之后连凸起一起在屏幕里、不压暂停键和两颗键；
  // 3-F 拼好之后左右两边都伸出 0.42 条边长（七关里最宽），照设计图的大小摆会伸出屏幕；它也是六片（最挤）。
  await p.goto(JD + '?dev=1#/p/3/F', { waitUntil: 'load' });
  await inLevel(p, 'F', 3);
  const hand3 = await p.evaluate(() => {
    const g = window.__jd.game;
    const rs = g.handIds.filter((id) => g.pos[id].slot === null).map((id) => g.pels[id].body.getBoundingClientRect());
    let hit = 0;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) hit++; }
    const hr = document.getElementById('hand').getBoundingClientRect();
    return { n: rs.length, hit, out: rs.filter((r) => r.left < hr.left - 1 || r.right > hr.right + 1 || r.top < hr.top - 1 || r.bottom > hr.bottom + 1).length };
  });
  check(`⑦d ${w}×${h}：3-F 手牌区五片（除去固定片）互不相叠、都在手牌区里`, hand3.n === 5 && hand3.hit === 0 && hand3.out === 0, JSON.stringify(hand3));
  await solveWith(p, E.answerPlace(ch3, ch3.levels[5]));
  await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null);
  await p.waitForTimeout(600); // 最后一片落进格子的那一下动画走完再量
  const m3 = await p.evaluate(() => {
    const g = window.__jd.game, rs = g.ch.levels[5].answer.map((a) => g.pels[a.piece].body.getBoundingClientRect());
    return { left: Math.min(...rs.map((r) => r.left)), right: Math.max(...rs.map((r) => r.right)), top: Math.min(...rs.map((r) => r.top)), bottom: Math.max(...rs.map((r) => r.bottom)), vw: innerWidth, pause: document.getElementById('pauseBtn').getBoundingClientRect().bottom, ctl: document.getElementById('undoBtn').getBoundingClientRect().top, side: Math.round(g.k), off: g.ch.levels[5].answer.filter((a) => g.pos[a.piece].slot == null).map((a) => a.piece + '@' + JSON.stringify(g.pos[a.piece])) };
  });
  check(`⑦e ${w}×${h}：3-F 拼好之后连凸起一起在屏幕里、在暂停键下面、在两颗键上面`, m3.left >= 0 && m3.right <= m3.vw && m3.top > m3.pause && m3.bottom < m3.ctl && m3.side >= 100, JSON.stringify(m3));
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
  check('⑧b 开发者面板：跳关（第 1–5 章各 A–G）、看推理', (await p.$$eval('.dev-panel [data-go]', (e) => e.length)) === 35 && (await p.$$eval('.dev-reason li', (e) => e.length)) === ch.levels[0].intended_reasoning.length);
  await p.click('#dSolve');
  check('⑧c 一键摆好：过关', !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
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
    // 每一局从章节页点进去（同一个网址再 goto 一次不会重开那一页）。
    await p.goto(JD + '#/c/1', { waitUntil: 'load' });
    await p.waitForSelector('.lvl');
    await p.click('.lvl[data-i="0"]');
    await inLevel(p, 'A');
    await p.waitForTimeout(waitMs);
    for (let i = 1; i < 4; i++) { await putPiece(p, ansA[i].piece, i, ansA[i].r); await p.waitForTimeout(250); }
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

// ⑪ 第二章：竖长的一列、起点边、七关玩通
{
  const ctx = await ctxOf(PHONE, { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) });
  const p = watch(await ctx.newPage(), '第二章');
  await p.goto(JD, { waitUntil: 'load' });
  await p.waitForSelector('.chap');
  await p.click('.chap[data-n="2"]');
  await p.waitForSelector('.lvl');
  const st2 = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check('⑪a 第 2 章：点进来七条关卡，A 能玩、其余没解锁', st2.length === 7 && st2[0] === 'open' && st2.slice(1).every((x) => x === 'locked'), st2.join());
  await p.click('.lvl[data-i="0"]');
  await inLevel(p, 'A', 2);
  const lay = await p.evaluate(() => {
    const g = window.__jd.game, hr = document.getElementById('hand').getBoundingClientRect();
    const xs = g.slotPx.flatMap((s) => s.vs.map((v) => v[0]));
    return { col: g.col, colmode: g.el.classList.contains('colmode'), right: Math.max(...xs), handL: hr.left, handW: hr.width, k: g.k };
  });
  check('⑪b 板面在左、手牌区在右（又高又窄的板换排法）', lay.col && lay.colmode && lay.right < lay.handL && lay.handW > 120, JSON.stringify(lay));
  const sl = await p.$$eval('.startln', (els) => els.map((e) => e.getAttribute('class')));
  check('⑪c 起点边：A 关一条黑色实线', sl.length === 1 && !/maybe/.test(sl[0]) && (await p.$eval('.startln', (e) => getComputedStyle(e).stroke)) === 'rgb(30, 30, 30)', sl.join());
  // 颜色：每片一种、互不相同
  const fills = await p.$$eval('.pc .body', (els) => els.map((e) => e.style.fill));
  check('⑪d 颜色：每片一种颜色、互不相同', new Set(fills).size === fills.length && fills.every(Boolean), fills.join(' '));
  const A2 = ch2.levels[0], ansA2 = E.answerPlace(ch2, A2);
  const flatId = ansA2[0].piece;
  // 站长 12-27：起始片只有一种摆法时，一开局就转到能直接放进去的角度
  const spA = E.startPlacement(ch2, A2);
  const angA = await G(p, (g, id) => g.pos[id].A, flatId);
  check('⑪q 2-A：起始片只有一种摆法，开局就转到能直接放进第 1 格的角度', spA && spA.piece === flatId && spA.r === ansA2[0].r && Math.abs(E.normAngle(angA - E.slotAngle(A2.board, A2.canon, 0, spA.r))) < 1, `${JSON.stringify(spA)} ${angA}`);
  // 不是直边片的那几片：原样放进第 1 格（没邻居，不会对不上）——起点边上没压着直边，放不进
  const notFlat = A2.pieces.find((q) => q.id !== flatId).id;
  const h0 = await G(p, (g) => g.hist.length);
  await turnTo(p, notFlat, 0, 0);
  const h1 = await G(p, (g) => g.hist.length);
  await dragTo(p, notFlat, await slotC(p, 0));
  const r1 = await G(p, (g, id) => ({ slot: g.pos[id].slot, held: !!g.held, clash: document.querySelectorAll('.fx .clash').length, hist: g.hist.length }), notFlat);
  check('⑪e 不是直边片放进第 1 格：放不进（起点边亮红线）、不算一步', r1.slot === null && r1.held && r1.clash === 1 && r1.hist === h1 && h1 >= h0, JSON.stringify(r1));
  await settled(p);
  // 直边片转到「直边压在第 1 格另一条外边（第 2 条边）上」：也放不进
  const fp = A2.pieces[A2.pieceIndex[flatId]];
  const wrongR = [0, 1, 2].find((r) => E.isFlat(ch2.shapes, fp.edges[(2 + r) % 3]));
  if (wrongR != null) {
    await turnTo(p, flatId, 0, wrongR);
    await dragTo(p, flatId, await slotC(p, 0));
    check('⑪f 直边片的直边压在不是起点边的外边上：放不进', (await G(p, (g, id) => g.pos[id].slot, flatId)) === null);
    await settled(p);
  } else check('⑪f 直边片的直边压在不是起点边的外边上：放不进', false, '找不到那个角度');
  const flatLn = await p.$$eval(`.pc[data-id="${flatId}"] line`, (els) => els.map((e) => e.getAttribute('class') + ' ' + getComputedStyle(e).stroke));
  check('⑪g 直边：一道淡黄色的实线、不加光（站长 12-27：白光不行，光效怪就用普通的边）', flatLn.length === 1 && flatLn[0] === 'flat rgb(255, 224, 122)' && (await p.$$('.pc filter, .pc .flat-glow')).length === 0, flatLn.join());
  check('⑪h 直边片照答案放进第 1 格', await putPiece(p, flatId, 0, ansA2[0].r));
  const after = await p.evaluate(() => getComputedStyle(document.querySelector('.startln')).display);
  check('⑪i 放上之后：起点边的黑线收起来（不从黄边底下露出一道黑边）', after === 'none', after);
  for (let i = 1; i < ansA2.length; i++) await putPiece(p, ansA2[i].piece, i, ansA2[i].r);
  check('⑪j 2-A：拼完', !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
  const wo = await p.evaluate(() => {
    const g = window.__jd.game, xs = g.slotPx.flatMap((s) => s.vs.map((v) => v[0]));
    const r = (sel) => document.querySelector(sel).getBoundingClientRect();
    return { col: document.querySelector('.ov.win').classList.contains('col'), boardR: Math.max(...xs), badgeL: r('.ov.win .tbadge').left, menuL: r('#wMenu').left, nextL: r('#wNext').left, badgeR: r('.ov.win .tbadge').right, vw: innerWidth };
  });
  check('⑪k 过关画面在手牌区那一栏：不挡住拼好的那一列', wo.col && wo.badgeL > wo.boardR && wo.menuL > wo.boardR && wo.nextL > wo.boardR && wo.badgeR <= wo.vw, JSON.stringify(wo));
  for (const i of [1, 2, 3, 4, 5, 6]) {
    await p.click('#wNext');
    const Lv = ch2.levels[i];
    await p.waitForFunction((L) => location.hash === '#/p/2/' + L, Lv.letter);
    await inLevel(p, Lv.letter, 2);
    await p.waitForTimeout(100);
    {
      const sp = E.startPlacement(ch2, Lv), ang = await G(p, (g) => Object.fromEntries(g.handIds.map((id) => [id, g.pos[id].A])));
      if (i <= 4) {
        const c0 = await centerOf(p, sp.piece), t0 = await slotC(p, 0);
        await dragTo(p, sp.piece, t0);
        const ok = (await placeArr(p))[0]?.piece === sp.piece;
        check(`⑪q 2-${Lv.letter}：起始片开局就在能放进去的角度，不用点、直接拖进第 1 格`, !!sp && Math.abs(E.normAngle(ang[sp.piece] - E.slotAngle(Lv.board, Lv.canon, 0, sp.r))) < 1 && ok && c0[0] > t0[0], JSON.stringify({ sp, ang }));
        if (ok) await p.click('#undoBtn'), await p.waitForTimeout(250);
      } else {
        const ok = E.placeableAngles(Lv.board, Lv.canon)[3];
        check(`⑪q 2-${Lv.letter}：两条起点边、起始片有两种摆法，不替玩家转——片都随机转在一个放得进的角度上`, sp === null && Object.values(ang).every((a) => ok.includes(a)) && new Set(Object.values(ang)).size > 1, `${JSON.stringify(ang)} 可放 ${ok.join()}`);
      }
    }
    if (i === 3) {
      const fx = Lv.prefilled[0];
      check('⑪l 2-D：固定片在第 4 格、片里画一圈虚线', (await p.$$(`.pc.fixed[data-id="${fx.piece}"] .inner`)).length === 1 && (await placeArr(p))[3].piece === fx.piece);
    }
    if (i === 5) {
      const sl6 = await p.$$eval('.startln', (els) => els.map((e) => getComputedStyle(e).stroke + ' ' + e.getAttribute('class')));
      check('⑪m 2-F：起点格两条外边都画成白色虚线', sl6.length === 2 && sl6.every((x) => /maybe/.test(x) && x.startsWith('rgb(255, 255, 255)')), sl6.join(' / '));
    }
    check(`⑪n 2-${Lv.letter}（${Lv.board.slots.length} 格）：拼完`, await solveWith(p, E.answerPlace(ch2, Lv)) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
    if (i === 6) {
      const decoy = await G(p, (g) => g.lv.pieces.filter((x) => x.is_decoy).map((x) => g.pos[x.id].slot));
      check('⑪o 2-G：干扰片拼完留在手牌区', decoy.length === 1 && decoy[0] === null);
    }
  }
  // 颜色每次打开一关重新发：同一关进五次，至少有一次和头一次不一样（十种颜色发五片，五次都一样的机会可以不计）
  const deals = [];
  for (let t = 0; t < 5; t++) {
    await p.goto(JD + '#/c/2', { waitUntil: 'load' });
    await p.waitForSelector('.lvl');
    await p.click('.lvl[data-i="0"]');
    await inLevel(p, 'A', 2);
    deals.push((await p.$$eval('.pc .body', (els) => els.map((e) => e.style.fill))).join());
  }
  check('⑪p 颜色每次打开一关随机重新发', new Set(deals).size > 1, `${new Set(deals).size} 种`);
  await ctx.close();
}

// ⑫ 第三章：方块 2×2，点一下转 90°、固定片、整体转了的答案也算、七关玩通
{
  const ctx = await ctxOf(PHONE, { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) });
  const p = watch(await ctx.newPage(), '第三章');
  await p.goto(JD + '#/c/3', { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  const st3 = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check('⑫a 第 3 章：七条关卡，A 能玩、其余没解锁', st3.length === 7 && st3[0] === 'open' && st3.slice(1).every((x) => x === 'locked'), st3.join());
  await p.click('.lvl[data-i="0"]');
  await inLevel(p, 'A', 3);
  const A3 = ch3.levels[0], fx = A3.prefilled[0];
  const a0 = await p.evaluate(() => { const g = window.__jd.game; return { col: g.col, slots: g.slotPx.length, sides: g.slotPx[0].vs.length }; });
  check('⑫b 3-A：2×2 四个方格、上下排（不是第二章那种左右排）', !a0.col && a0.slots === 4 && a0.sides === 4, JSON.stringify(a0));
  check('⑫c 3-A：直边片固定在左下（第 3 格）、片里画一圈虚线', (await placeArr(p))[2]?.piece === fx.piece && (await p.$$(`.pc.fixed[data-id="${fx.piece}"] .inner`)).length === 1);
  const free = A3.pieces.find((q) => q.id !== fx.piece).id;
  const before = await G(p, (g, id) => g.pos[id].A, free);
  await tapPiece(p, free);
  const turned = await G(p, (g, id) => g.pos[id].A, free);
  check('⑫d 点一下顺时针转 90°', Math.abs(E.normAngle(turned - before - 90)) < 1 || Math.abs(E.normAngle(before - turned - 90)) < 1, `${before} → ${turned}`);
  check('⑫e 3-A：拼完', await solveWith(p, E.answerPlace(ch3, A3)) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
  for (const i of [1, 2, 3, 4, 5, 6]) {
    await p.click('#wNext');
    const Lv = ch3.levels[i];
    await p.waitForFunction((L) => location.hash === '#/p/3/' + L, Lv.letter);
    await inLevel(p, Lv.letter, 3);
    // B 关拿整体转过的那一种解来拼：没有固定片的关，答案转一下也算（制作说明 accepts_rotated_answer）
    const ans = E.answerPlace(ch3, Lv);
    const sol = i === 1 ? E.solve(ch3, Lv).find((x) => !same(x, ans)) : ans;
    check(`⑫f 3-${Lv.letter}${i === 1 ? '（拿整体转过的那一种解）' : ''}：拼完`, await solveWith(p, sol) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null)));
    if (Lv.pieces.some((x) => x.is_decoy)) {
      const left = await G(p, (g) => g.lv.pieces.filter((x) => x.is_decoy).map((x) => g.pos[x.id].slot));
      check(`⑫g 3-${Lv.letter}：干扰片拼完都留在手牌区`, left.length >= 1 && left.every((x) => x === null), JSON.stringify(left));
    }
  }
  await ctx.close();
}

// ⑬ 第四章：方块连成一列（竖着，第 1 格在最下面）。从章节页一关一关解锁着玩，每关都从最上面那一格倒着往下拼——
// 站长 12-28：「玩家可以第一片放任意的，只要拼放正确并且最后拼满即可」，不许要求先放起始片。
{
  const ctx = await ctxOf(PHONE, { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) });
  const p = watch(await ctx.newPage(), '第四章');
  await p.goto(JD + '#/c/4', { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  const st4 = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check('⑬a 第 4 章：七条关卡，A 能玩、其余没解锁', st4.length === 7 && st4[0] === 'open' && st4.slice(1).every((x) => x === 'locked'), st4.join());
  await p.click('.lvl[data-i="0"]');
  for (let i = 0; i < 7; i++) {
    const Lv = ch4.levels[i];
    if (i) { await p.click('#wNext'); await p.waitForFunction((L) => location.hash === '#/p/4/' + L, Lv.letter); }
    await inLevel(p, Lv.letter, 4);
    if (i === 6) {
      // 最长的一列（9 格）：板在左、手牌区在右；九格都在屏幕里、不压暂停键和两颗键，每格边长不小于 60（手指点得中）
      const lay = await p.evaluate(() => {
        const g = window.__jd.game, r = g.el.getBoundingClientRect(), xs = [], ys = [];
        for (const s of g.slotPx) for (const v of s.vs) { xs.push(v[0] + r.left); ys.push(v[1] + r.top); }
        const box = (q) => document.querySelector(q).getBoundingClientRect();
        const side = Math.hypot(g.slotPx[0].vs[1][0] - g.slotPx[0].vs[0][0], g.slotPx[0].vs[1][1] - g.slotPx[0].vs[0][1]);
        return { col: g.col, n: g.slotPx.length, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), side, W: innerWidth, H: innerHeight, pause: box('#pauseBtn').bottom, keys: Math.min(box('#undoBtn').top, box('#redoBtn').top), hand: box('#hand').left };
      });
      check('⑬b 4-G：九格一列、板在左手牌在右，整列在屏幕里、在暂停键下面、在两颗键上面，每格边长 ≥ 60',
        lay.col && lay.n === 9 && lay.minX >= 0 && lay.maxX <= lay.hand && lay.minY >= lay.pause && lay.maxY <= lay.keys && lay.side >= 60, JSON.stringify(lay));
    }
    const ans = E.answerPlace(ch4, Lv);
    const fixed = await G(p, (g) => [...g.fixed]);
    let ok = true;
    for (let k = ans.length - 1; k >= 0; k--) if (!fixed.includes(ans[k].piece)) ok = (await putPiece(p, ans[k].piece, k, ans[k].r)) && ok;
    const won = ok && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null));
    check(`⑬c 4-${Lv.letter}：从最上面那一格倒着拼完（不先放起始片）`, won);
    if (!won) break; // 没拼完就没有「下一关」那颗键，后面几关跟着解不了锁
    if (Lv.pieces.some((x) => x.is_decoy)) {
      const left = await G(p, (g) => g.lv.pieces.filter((x) => x.is_decoy).map((x) => g.pos[x.id].slot));
      check(`⑬d 4-${Lv.letter}：干扰片拼完都留在手牌区`, left.length >= 1 && left.every((x) => x === null), JSON.stringify(left));
    }
  }
  await ctx.close();
}

// ⑭ 五章 35 关：一开局头一个放的是最上面 / 最后那一格的片（不是起始片），放得进。和 ⑬ 一起守着「第一片放哪一片都行」。
{
  const ctx = await ctxOf(PHONE, { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) });
  const p = watch(await ctx.newPage(), '先放哪一片都行');
  const bad = [];
  for (const [n, C] of CHS.entries()) for (const Lv of C.levels) {
    await p.goto(JD + `?dev=1#/p/${n + 1}/${Lv.letter}`, { waitUntil: 'load' }); // 只换 # 后面：同一页里 route() 换一关
    await inLevel(p, Lv.letter, n + 1);
    const ans = E.answerPlace(C, Lv);
    const fixed = await G(p, (g) => [...g.fixed]);
    let k = ans.length - 1;
    while (k > 0 && fixed.includes(ans[k].piece)) k--;
    if (!(await putPiece(p, ans[k].piece, k, ans[k].r))) bad.push(`${n + 1}-${Lv.letter}`);
  }
  check(`⑭ ${CHS.length} 章 ${CHS.length * 7} 关：头一个放最后那一格的片（不先放起始片）都放得进`, bad.length === 0, bad.join(' '));
  await ctx.close();
}

// ⑮ 第五章：大三角 1-3-5。从章节页一关一关解锁着玩通（照格子编号从顶上 1-1 往下放，起始片所在的 3-1 排在第 5 个）；
// 拼好之后连伸出板外的凸起一起在屏幕里、在暂停键下面、在两颗键上面——手机和 360 × 640 小屏各量一次。
{
  const onScreen = (p) => p.evaluate(() => {
    const box = (q) => document.querySelector(q).getBoundingClientRect();
    // 沿片的真实轮廓取点：getBoundingClientRect 量的是转过之后的外框，三角片转 60° 时比片本身大一圈
    const els = [...document.querySelectorAll('.pc.onboard .body')], pts = [];
    for (const el of els) { const L = el.getTotalLength(), M = el.getScreenCTM(); for (let i = 0; i < 240; i++) { const q = el.getPointAtLength((L * i) / 240); pts.push(new DOMPoint(q.x, q.y).matrixTransform(M)); } }
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    return { n: els.length, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys),
      W: innerWidth, pause: box('#pauseBtn').bottom, keys: Math.min(box('#undoBtn').top, box('#redoBtn').top) };
  });
  const inside = (o) => o.n === 9 && o.minX >= 0 && o.maxX <= o.W && o.minY >= o.pause && o.maxY <= o.keys;
  const ctx = await ctxOf(PHONE, { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) });
  const p = watch(await ctx.newPage(), '第五章');
  await p.goto(JD + '#/c/5', { waitUntil: 'load' });
  await p.waitForSelector('.lvl');
  const st5 = await p.$$eval('.lvl', (els) => els.map((e) => e.dataset.state));
  check('⑮a 第 5 章：七条关卡，A 能玩、其余没解锁', st5.length === 7 && st5[0] === 'open' && st5.slice(1).every((x) => x === 'locked'), st5.join());
  await p.click('.lvl[data-i="0"]');
  for (let i = 0; i < 7; i++) {
    const Lv = ch5.levels[i];
    if (i) { await p.click('#wNext'); await p.waitForFunction((L) => location.hash === '#/p/5/' + L, Lv.letter); }
    await inLevel(p, Lv.letter, 5);
    if (!i) {
      const a0 = await p.evaluate(() => { const g = window.__jd.game; return { col: g.col, slots: g.slotPx.length, sides: g.slotPx.every((x) => x.vs.length === 3) }; });
      check('⑮b 5-A：九个三角格、板在上手牌在下（不是第二、四章那种左右排）', !a0.col && a0.slots === 9 && a0.sides, JSON.stringify(a0));
    }
    const won = (await solveWith(p, E.answerPlace(ch5, Lv))) && !!(await p.waitForSelector('.ov.win', { timeout: 3000 }).catch(() => null));
    check(`⑮c 5-${Lv.letter}：拼完`, won);
    if (!won) break;
    if (Lv.pieces.some((x) => x.is_decoy)) {
      const left = await G(p, (g) => g.lv.pieces.filter((x) => x.is_decoy).map((x) => g.pos[x.id].slot));
      check(`⑮d 5-${Lv.letter}：干扰片拼完都留在手牌区`, left.length >= 1 && left.every((x) => x === null), JSON.stringify(left));
    }
    if (i === 6) { const o = await onScreen(p); check('⑮e 5-G 拼好（402 × 874）：九片连凸起都在屏幕里、暂停键下面、两颗键上面', inside(o), JSON.stringify(o)); }
  }
  await ctx.close();
  const small = await ctxOf({ ...PHONE, viewport: { width: 360, height: 640 } }, { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: {}, saves: {} }) });
  const q = watch(await small.newPage(), '第五章小屏');
  const worst = [];
  for (const Lv of ch5.levels) {
    await q.goto(JD + `?dev=1#/p/5/${Lv.letter}`, { waitUntil: 'load' });
    await inLevel(q, Lv.letter, 5);
    await q.evaluate((ans) => { const g = window.__jd.game, E = window.__jd.E; ans.forEach((c, i) => { g.pos[c.piece] = { slot: i, A: E.slotAngle(g.B, g.canon, i, c.r) }; }); g.render(false); }, E.answerPlace(ch5, Lv));
    await q.waitForTimeout(80);
    const o = await onScreen(q);
    if (!inside(o)) worst.push(`${Lv.letter}:${JSON.stringify(o)}`);
  }
  check('⑮f 360 × 640：第五章七关拼好，九片连凸起都在屏幕里、暂停键下面、两颗键上面', worst.length === 0, worst.join(' '));
  await small.close();
}

check('⑨ 控制台没有报错', errs.length === 0, errs.slice(0, 5).join(' / '));
await browser.close();
console.log(fail ? `\n${fail} 项没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
