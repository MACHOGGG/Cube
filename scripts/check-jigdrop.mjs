/**
 * JigDrop（暂名）网页模拟：play-slides.com/jigsaw/（public/jigsaw/）。2026-12-31 起是第 3 版关卡：十六章、每章十关（A–J），
 * 另有「今日」一百六十关（每天一关）——三角 4 片、三角一列（5–9 格）、方块 2×2、方块一列（5–8 格）、大三角 1-3-5、
 * 大三角 + 小球、方块 3×3、方块 3×3 + 小球、方块 4×4、方块 4×4 + 小球、十字形（每行 2-2-6-2-2 格）、十字形 + 小球、正六边形、大三角 + 两球、
 * 3×3 + 两球、十字形 + 两球。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8872 dist &
 *   node scripts/check-jigdrop.mjs http://localhost:8872/        # 全跑
 *   node scripts/check-jigdrop.mjs http://localhost:8872/ 1      # 只跑第一份：① ② ③ 第一章 ⑦ ⑧ ⑩ 第二、三章
 *   node scripts/check-jigdrop.mjs http://localhost:8872/ 2      # 只跑第二份：第四到七章，第 1–7 章的 ⑭ ⑱
 *   node scripts/check-jigdrop.mjs http://localhost:8872/ 3      # 只跑第三份：第八到十二章，第 8–12 章的 ⑭ ⑱
 *   node scripts/check-jigdrop.mjs http://localhost:8872/ 4      # 只跑第四份：第十三到十六章，今日，这几样的 ⑭ ⑱
 *   （CI 里四份是 ci-browser.mjs 的四道，分在不同的片里。）
 *
 * 这一页是另一款游戏（以后打包成 App），和 Slides 无关。原来那张拼图测试页挪到了 /jigsaw-old/（check-jigsaw 守着它）。
 *
 *   ① 纯 node：引擎对十六章和今日一百六十关的数据——每片的整片轮廓按顺序经过片的顶点、凸凹的方向对；有固定片的关只有 1 种解（同一片转了看起来
 *     一样的不重复算），没固定片的两关（1-B、3-B）= 答案 + 整块板转过的几种；固定片拿掉任何一片答案就不唯一；干扰片用不上；
 *     拼好之后每条接缝两边画出来的那一段重合；同一关不同时有大三角和圆弧；三角片上的圆弧只在第六章小球四周；小球是正圆。
 *   ② 页面文件：相对路径、不连外部网址、没有起点边、片所在的层不裁。
 *   ③ 首页（UI 2.0，12-30 换成 B 排版）：标题条、「今日」条、十二条章节条（第 7 章起预设付费、网页模拟里照样能玩）、点一下就地展开十格、底下三颗圆点钉在屏幕
 *     底边，照设计图。
 *   ④⑤⑥ 第一章从首页一路真拖真点玩通十关：固定片拖不走；B 关整块转过 120° 的解也算；放片只有对、错两种（站长 12-27）——角度
 *     不对 / 格子有片 / 和邻居对不上都放不进，场上已有那一片对不上的边亮红线；撤销 / 恢复、暂停菜单、保存、重开；上方的关卡小框、再次挑战的弹窗和两个时间（12-30）；第一次玩跳
 *     「点击旋转拼图」，点一下转 60°。
 *   ⑦ 几种手机尺寸：没有横向滚动、触屏拖得动。⑧ 开发者模式。⑩ 小烟花。
 *   ⑪ 第二章（一列，板在左、手牌区在右）：板上没有起点边；直边压在接缝上放不进、亮红线；直边片放在一列中间（直边朝外）放得进。
 *   ⑫ 第三章（方块 2×2，转 90°）；⑬ 第四章（方块一列，倒着从最上面一格拼）；⑮ 第五章；⑯ 第六章（小球：颜色固定、点它不转、
 *     放进尖朝下的格子也放得进）；⑰ 第七章（方块 3×3）；⑲ 第八章（3×3 + 小球）；⑳ 第九章（4×4）；㉑ 第十章（4×4 + 小球）；
 *     ㉒ 第十一章（十字形）；㉓ 第十二章（十字形 + 小球）。每章都从首页展开的十格一关关解锁着玩通。
 *   ⑭ 每一关：头一个放的是最后一格的片（不先放直边片），放得进——「先放哪一片都行」（站长 12-28）。
 *   ⑱ 每一关 × 两种屏幕：开局手牌区里每片（连干扰片）都整片在手牌区里、互不相碰；拼好之后连凸起都在屏幕里、在暂停键下面、
 *     在两颗键上面、（一列那两章）在手牌区左边（v2 修改说明第五节：片被裁、压住按钮、手牌区被屏幕底边切掉）。
 *   ㉔ 结算界面（站长 12-30，第一份里）：六种板形 × 三种屏幕位置一个样、居中、不压拼好的板；圆角统一；骰子从左往右填色、点点
 *     逐个变白；回首页进度条从旧的关数长到新的，不挡滑动和点按；减弱动态效果时不动。
 *   ㉕ 第十三到十六章（第四份）：两个小球一黄一红，换配色、开色盲友善也不变；别的片一片一种颜色。
 *   ㉖ 今日（第四份）：照当地日期选题、零点换、一百六十天一轮、当天的记录、昨天的网址和盘面、断网。
 *   ㉗ 长按多选、一起拖（站长 2027-01-01，第二份里；单跑这一节：第三个参数写 group）：方块、三角各一关，手指真按。
 *   ㉘ 音效（站长 2027-01-01，第二份里；单跑：第三个参数写 sound）：哪件事响哪一声、哪些不响，说明页的开关。
 *   ⑨ 控制台没有报错。
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const BASE = (process.argv[2] || 'http://localhost:8872/').replace(/\/?$/, '/');
const PART = process.argv[3] || 'all';
const ONE = PART === 'all' || PART === '1', TWO = PART === 'all' || PART === '2', THREE = PART === 'all' || PART === '3', FOUR = PART === 'all' || PART === '4';
const JD = BASE + 'jigsaw/';
let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};

// ── ① 引擎 × 十六章和今日的数据（纯 node）──────────────────────────────────────────────
const E = await import(new URL('../public/jigsaw/js/engine.js', import.meta.url));
const readJSON = (f) => JSON.parse(readFileSync(new URL('../public/jigsaw/chapters/' + f, import.meta.url), 'utf8'));
const MAN = readJSON('index.json');
const NCH = 16;
const DEMO = 17, REAL = `.chap:not([data-n="${DEMO}"])`; // 最底下那一章是付费示意（js/paydemo.js，只在网页测试端），不在清单里，数章节时不算它
const RAW = Array.from({ length: NCH }, (_, i) => readJSON(`chapter${i + 1}.json`));
const CHS = RAW.map((r) => E.buildChapter(r));
const [ch, ch2, ch3, ch4, ch5, ch6, ch7, ch8, ch9, ch10, ch11, ch12, ch13, ch14, ch15, ch16] = CHS;
// 今日：一天一份，各是只有一关的「章」（页面上关的名字是日期，这里用 今日-第几天）
const DAYS = Array.from({ length: MAN.today.count }, (_, i) => { const C = E.buildChapter(readJSON(`${MAN.today.dir}${i + 1}.json`)); C.number = '今日'; C.levels[0].letter = String(i + 1); return C; });
const EVERY = [...CHS, ...DAYS];
const NLV = CHS.reduce((s, C) => s + C.levels.length, 0);
const BALL_CHS = [6, 8, 10, 12], TWO_CHS = [14, 15, 16];
/** 小球的颜色（#D37738，站长 2026-12-30 定；原先是红色 #E53935）。 */
const isBallColor = (f) => /211, 119, 56|d37738/i.test(f);
const same = (a, b) => a.every((c, i) => c.piece === b[i].piece && c.r === b[i].r);
if (ONE) {
  // 付费：站长 12-29「从第七章节就预设是付费章节了，但内容现在可以点开玩」——清单里记着从第 7 章起（enforce: false），网页模拟里不锁。
  check('①a 清单：第 1–16 章指向 chapter1–16.json；付费预设从第 7 章 A 关起，但网页模拟里不锁（enforce: false）',
    MAN.chapters.length === NCH && MAN.chapters.every((c, i) => c.number === i + 1 && c.file === `chapter${i + 1}.json`) &&
    MAN.paywall && MAN.paywall.chapter === 7 && MAN.paywall.level === 'A' && MAN.paywall.enforce === false);
  check('①a3 今日：一百六十天，第 1 天是 2026-12-31（上线那天）', MAN.today.count === 160 && MAN.today.start === '2026-12-31');
  check('①a2 每章数据里写的章号就是它在清单里的号', RAW.every((r, i) => r.chapter === i + 1), RAW.map((r) => r.chapter).join());
  const KINDS = [/^tri2$/, /^strip[5-9]$/, /^sq2$/, /^col[5-8]$/, /^tri3$/, /^tri3$/, /^sq3$/, /^sq3$/, /^sq4$/, /^sq4$/, /^cross$/, /^cross$/, /^hex6$/, /^tri3$/, /^sq3$/, /^cross$/];
  check('①b 十六章各 10 关（A–J），板面照章：三角 4 格、三角一列 5–9 格、方块 2×2、方块一列 5–8 格、大三角 9 格（两章）、方块 3×3（两章）、方块 4×4（两章）、十字形（两章）、正六边形、大三角 / 3×3 / 十字形加两球',
    CHS.every((C, i) => C.levels.length === 10 && C.levels.map((L) => L.letter).join('') === 'ABCDEFGHIJ' && RAW[i].levels.every((L) => KINDS[i].test(L.board.kind))),
    CHS.map((C) => C.levels.length).join());
  check('①b2 数据里没有起点边（start_edges）；每关至少一片带直边的片',
    RAW.every((r) => r.levels.every((L) => !('start_edges' in L.board) && L.pieces.some((p) => p.edges.some((e) => e.label === '直边')))));
  // ①c 轮廓：每片都按顺序经过 BASE_POLY 的几个顶点（splitOutline 不抛错）；凸的边真往外凸、凹的真往里凹。
  // 方块的章有一种「削掉的角」：S 形边挨着圆弧凹的那个角，轮廓在两条曲线的交点（离顶点 0.117）拐过去、不经过顶点（engine.js
  // splitOutline 上面那段）。那几个角另外量（①c4），不算进 ①c 的最远差。
  const cutLog = [];
  {
    let worst = 0, signBad = [], n = 0;
    [...RAW, ...DAYS.map((_, i) => readJSON(`${MAN.today.dir}${i + 1}.json`))].forEach((r, ci) => { for (const L of r.levels) for (const p of L.pieces) {
      const base = E.BASE_POLY[p.edges.length];
      base.forEach((v, k) => {
        const d = Math.min(...p.outline.map((q) => Math.hypot(q[0] - v[0], q[1] - v[1])));
        if (d >= E.VERTEX_TOL) cutLog.push({ n: p.edges.length, tag: `${ci < NCH ? ci + 1 : '今日' + (ci - NCH + 1)}-${L.level}${p.id}@${k}`, d, labels: [p.edges[(k - 1 + p.edges.length) % p.edges.length].label, p.edges[k].label].sort().join('+') });
        else worst = Math.max(worst, d);
      });
      n++;
    } });
    EVERY.forEach((C) => C.levels.forEach((L) => L.pieces.forEach((p) => p.edges.forEach((e, k) => {
      const vs = e.curve.map(([, v]) => v);
      if (e.sign === '凸' && !(Math.max(...vs) > 0.02)) signBad.push(`${C.number}-${L.letter}${p.id}#${k}`);
      if (e.sign === '凹' && !(Math.min(...vs) < -0.02)) signBad.push(`${C.number}-${L.letter}${p.id}#${k}`);
    }))));
    check(`①c ${n} 片的整片轮廓都按顺序经过片的几个顶点（最远差 ${worst.toFixed(4)} 条边长，挨着圆弧凹的角数据削掉了一点）`, worst <= 0.01);
    const cutBad = cutLog.filter((x) => x.n !== 4 || !(x.d > 0.11 && x.d < 0.125) || x.labels !== 'S形+圆弧凹');
    check(`①c4 削掉的角（${cutLog.length} 个）只在方块片上、都是 S 形挨着圆弧凹的那个角、离顶点 0.11–0.125；画出来那一片不补回顶点（不长尖刺）`,
      cutLog.length > 0 && cutBad.length === 0 && EVERY.every((C) => C.levels.every((L) => L.pieces.every((p) => p.edges.every((e) => !e.curve.cutEnd || e.curve.length > 0)))),
      cutBad.slice(0, 4).map((x) => `${x.tag}:${x.d.toFixed(3)} ${x.labels}`).join(' '));
    check('①c2 标着「凸」的边真往外凸、标着「凹」的真往里凹', signBad.length === 0, signBad.join(' '));
    const kinds = CHS.map((C) => Object.entries(C.shapes).map(([k, s]) => `${k}${s.name}:${s.kind}`).join(' '));
    check('①c3 契合种类由数据推出：直边（8）不和谁契合，S 形（7）自配，其余凸凹配对；每一关一致',
      EVERY.every((C) => Object.entries(C.shapes).every(([k, s]) => s.kind === (k === '8' ? 'flat' : k === '7' ? 'self' : 'pair'))), kinds[0]);
  }
  // 解：同一片转一下、边按 (形状, 凸凹) 看还是一模一样的两种摆法，算同一种（小球、三条边一样的片）；
  // 两个小球互换也算同一种。
  const pid = (id) => (id === 'BALL2' ? 'BALL' : id);
  const key = (L, s) => s.map((c) => { const p = L.pieces[L.pieceIndex[c.piece]], n = p.edges.length; return pid(c.piece) + ':' + Array.from({ length: n }, (_, k) => { const e = p.edges[(k + c.r) % n]; return e.shape + (e.sign || ''); }).join(','); }).join(' ');
  const TURNS = '1-B,3-B';
  const distinct = (L, sols) => [...new Map(sols.map((s) => [key(L, s), s])).values()];
  const segAt = (B, place, L, si, ei) => { const s = B.slots[si], P = s.vs[ei], Q = s.vs[(ei + 1) % s.n], c = E.edgeCurve(E.edgeOf(null, L, place[si], si, ei)); return { pts: E.edgePath(P, Q, c), cut: [c.cutStart ? P : null, c.cutEnd ? Q : null].filter(Boolean) }; };
  const segD = (q, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy); };
  const toLine = (q, pl) => Math.min(...pl.slice(1).map((r, i) => segD(q, pl[i], r)));
  let geoMax = 0;
  const bad = { uniq: [], need: [], decoy: [], seam: [], geo: [], mix: [], turn: [] };
  for (const C of EVERY) for (const L of C.levels) {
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
    const decoys = L.pieces.filter((p) => p.is_decoy && p.id !== 'BALL2').map((p) => p.id); // 两个小球一个模样，只用一个时标哪个都行，量张数（①k）
    if (sols.some((s) => s.some((c) => decoys.includes(c.piece)))) bad.decoy.push(tag);
    if (!(B.seams.length === (L.seams || []).length && E.seamStatus(C, L, ans).every((s) => s.ok) && E.isComplete(C, L, ans))) bad.seam.push(tag);
    // 接缝两边画出来的那一段重合（A 那一边顺着走 = B 那一边倒着走）：拼好之后不叠、不留缝。
    // 两边的点数不一样（各自的轮廓采样），所以量「这一边每个点离那一边的折线多远」，两个方向都量。
    let dev = 0;
    for (const sm of B.seams) {
      const a = segAt(B, ans, L, ...sm.a), b = segAt(B, ans, L, ...sm.b), cut = [...a.cut, ...b.cut];
      const far = (q) => cut.every((v) => Math.hypot(q[0] - v[0], q[1] - v[1]) > E.CUT_TOL);
      dev = Math.max(dev, ...a.pts.filter(far).map((q) => toLine(q, b.pts)), ...b.pts.filter(far).map((q) => toLine(q, a.pts)));
    }
    geoMax = Math.max(geoMax, dev);
    if (!(dev < 0.005)) bad.geo.push(`${tag}:${dev.toFixed(4)}`);
    const names = new Set(L.pieces.flatMap((p) => p.edges.map((e) => C.shapes[e.shape].name)));
    if (names.has('大三角') && names.has('圆弧')) bad.mix.push(tag);
  }
  check('①d 有固定片的关：按规则搜只有 1 种解，就是标准答案（同一片转了看起来一样的不重复算）', bad.uniq.length === 0, bad.uniq.join(' '));
  check('①d2 没有固定片的关（accepts_whole_board_turn）：解 = 答案 + 整块板转过的几种（三角 3 种、方块 4 种、正六边形 6 种）', bad.turn.length === 0 && CHS.flatMap((C) => C.levels.filter((L) => L.accepts_whole_board_turn).map((L) => `${C.number}-${L.letter}`)).join() === TURNS && EVERY.every((C) => C.levels.every((L) => L.accepts_whole_board_turn === !L.prefilled.length)), bad.turn.join(' '));
  check('①e 固定片都是必要的：拿掉任何一片，答案就不再唯一', bad.need.length === 0, bad.need.join(' '));
  check('①f 干扰片用不进任何解', bad.decoy.length === 0, bad.decoy.join(' '));
  check('①g 标准答案的接缝条数对得上、每条都契合、判过关', bad.seam.length === 0, bad.seam.join(' '));
  check(`①h 拼好之后每条接缝两边画出来的那一段重合（不叠、不留缝；最远差 ${geoMax.toFixed(4)} 条边长）`, bad.geo.length === 0, bad.geo.join(' '));
  check('①i 同一关里不同时出现大三角和圆弧（v2 修改报告 2.1 版）', bad.mix.length === 0, bad.mix.join(' '));
  // ①j 圆弧：有小球的关只长在小球四周——圆弧凸只在小球上、圆弧凹在答案里都挨着小球，而且不用大三角（补充说明第三节）；三角片的关没有小球就不用圆弧。
  // ①k 小球：每条边都是圆弧凸，画出来正好是外接圆；正圆的片都标了 is_ball。第 6、8、10、12 章每关一个（BALL），第 14–16 章每关两个（BALL、BALL2）。
  {
    const arc = [], badB = [], odd = [], count = [];
    for (const C of EVERY) for (const L of C.levels) {
      const tag = `${C.number}-${L.letter}`, balls = L.pieces.filter((p) => p.is_ball), ids = balls.map((p) => p.id).join(), tri = L.pieces[0].edges.length === 3;
      const isArc = (e, sg) => C.shapes[e.shape].name === '圆弧' && e.sign === sg;
      const want = TWO_CHS.includes(C.number) ? 'BALL,BALL2' : BALL_CHS.includes(C.number) ? 'BALL' : null;
      if (want ? ids !== want : !(ids === '' || ids === 'BALL' || (C.number === '今日' && ids === 'BALL,BALL2'))) count.push(`${tag}:${ids}`);
      L.pieces.forEach((p) => { if (p.is_ball !== p.edges.every((e) => isArc(e, '凸'))) odd.push(tag + p.id); });
      // 第 9、11 章（4×4、十字形的普通章）本来就有别的片用圆弧
      if (balls.length ? C.number !== 9 && C.number !== '今日' : tri) {
        const ans = E.answerPlace(C, L);
        L.pieces.forEach((p) => p.edges.forEach((e) => { if ((isArc(e, '凸') && !p.is_ball) || (balls.length && C.shapes[e.shape].name === '大三角')) arc.push(tag + p.id); }));
        L.board.slots.forEach((s, i) => s.nb.forEach((x, e) => { if (isArc(E.edgeOf(C, L, ans[i], i, e), '凹') && !(x && pid(ans[x.slot].piece) === 'BALL')) arc.push(`${tag}${ans[i].piece}#${e}`); }));
      }
      for (const q of balls) {
        const n = q.edges.length, R = 0.5 / Math.sin(Math.PI / n);
        if (!E.pieceOutline(L.canon[n], q.edges, 0).every(([x, y]) => Math.abs(Math.hypot(x, y) - R) < 2e-3)) badB.push(tag + q.id);
      }
      const used = E.answerPlace(C, L).filter((c) => pid(c.piece) === 'BALL').length;
      if (used !== balls.filter((p) => !p.is_decoy).length) badB.push(`${tag} 用了 ${used} 个`);
    }
    check('①j 小球章的圆弧只在小球四周、不用大三角；没有小球的三角关不用圆弧', arc.length === 0, arc.slice(0, 6).join(' '));
    check('①k 小球画出来正好是外接圆（三角半径 0.5774、方块 0.7071），答案用掉几个和数据里标的一样', badB.length === 0, badB.join(' '));
    check('①k2 小球的个数：第 6、8、10、12 章一个，第 14–16 章两个，别的章最多一个', count.length === 0, count.join(' '));
    check('①k3 正圆的片都是小球、小球都是正圆', odd.length === 0, odd.join(' '));
  }
  // ①l 十字形（第 11、12、16 章）：14 格，从上到下每行 2-2-6-2-2，格子编号「行-列」、列号按 6 格宽的整体网格数（补充说明第二节）。
  {
    const ids = ['1-3', '1-4', '2-3', '2-4', '3-1', '3-2', '3-3', '3-4', '3-5', '3-6', '4-3', '4-4', '5-3', '5-4'];
    const bad = [];
    for (const C of [ch11, ch12, ch16]) for (const L of C.levels) {
      const got = L.board.slots.map((s) => s.id).sort();
      if (got.join() !== [...ids].sort().join() || L.board.outline.length !== 12) bad.push(`${C.number}-${L.letter}:${got.length}格 外框${L.board.outline.length}角`);
    }
    check('①l 十字形：14 格（1-3 1-4 / 2-3 2-4 / 3-1…3-6 / 4-3 4-4 / 5-3 5-4），板的外框 12 个角', bad.length === 0, bad.join(' '));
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
  // 章节色和配色（12-30）：每章各有一种、互不重复；每套颜色数一样多（少一种，发到那一种的片在那一套里就没有颜色）。
  const chapHex = Array.from({ length: NCH }, (_, i) => (css.match(new RegExp(`--c${i + 1}: (#[0-9A-F]{6});`)) || [])[1]);
  check('②c2 十六章各有自己的颜色，互不重复', chapHex.every(Boolean) && new Set(chapHex).size === NCH, chapHex.join());
  const mainJs = readFileSync(new URL('../public/jigsaw/js/main.js', import.meta.url), 'utf8');
  const sets = [/const BASE = (\[.*\]);/, /^ {2}2: (\[.*\]),$/m, /const CB_COLORS = (\[.*\]);/].map((re) => (((mainJs.match(re) || [])[1] || '').match(/#[0-9A-F]{6}/g) || []));
  check('②c3 三套配色各 17 种、同一套里不重复', sets.every((s) => s.length === 17 && new Set(s).size === 17), sets.map((s) => s.length).join());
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
/** 一颗骰子是哪一种：白底章节色点（open）还是章节色底白点（done）。 */
const dieOf = (p, sel) => p.$eval(sel + ' .die', (e) => (e.querySelector('path').getAttribute('fill') === '#fff' ? 'open' : e.querySelector('circle').getAttribute('fill') === '#fff' ? 'done' : '?'));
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
 * 一章从首页展开的那十格一关一关玩通：每关照标准答案（或 pick 给的那一种解）放，拼完点「下一关」。每关拼完量干扰片留在手牌区。
 * each(Lv, i)：每关开局之后、动手之前，给那一章自己要量的东西（返回之后再拼）。
 */
async function playChapter(p, C, tag, { each, pick, order } = {}) {
  await p.goto(JD + '#/c/' + C.number, { waitUntil: 'load' });
  const T = `.tile[data-n="${C.number}"]`;
  await p.waitForSelector(T);
  const st = await p.$$eval(T, (els) => els.map((e) => e.dataset.state));
  check(`${tag}a 第 ${C.number} 章：首页展开十格（A–J），A 能玩、其余没解锁`, st.length === 10 && st[0] === 'open' && st.slice(1).every((x) => x === 'locked'), st.join());
  await p.click(T + '[data-i="0"]');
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
// ③ 首页（UI 2.0）、信息页
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '首页');
  await p.goto(JD, { waitUntil: 'load' });
  await p.waitForSelector('.chap');
  const ttl = await p.$eval('.title text', (e) => [e.textContent, e.getAttribute('font-size'), getComputedStyle(e).fontFamily, document.fonts.check('700 44px "JD Home"')]);
  check('③a 标志 116 见方、下面是名字 Piece（站长 2027-01-01 的首页设计）：左右居中、离顶 24，44 号 Fraunces、字体载入了',
    near(await rect(p, '.title'), [143, 24, 116, 157]) && ttl[0] === 'Piece' && ttl[1] === '44' && /^"?JD Home"?/.test(ttl[2]) && ttl[3] && (await p.$$('.title svg path')).length === 4, ttl.join(' | '));
  check('③b 右下角说明键：44 的圆，右边和章节条对齐（378）、离底 16', near(await rect(p, '#infoBtn'), [334, 814, 44, 44]), JSON.stringify(await rect(p, '#infoBtn')));
  // 「今日」条：居中、比章节条短；字和当天的板形不相碰（四种语言在 ③v 量）；点了进今天那一关（㉖ 量细节）
  await p.waitForSelector('#todayBtn g');
  const td = await p.$eval('#todayBtn', (e) => [e.textContent, getComputedStyle(e).borderRadius].join());
  check('③b2 「今日」条：233 × 50、左右居中、圆角 12', near(await rect(p, '#todayBtn'), [84.5, 194, 233, 50], 0.6) && td === '今日,12px', td + JSON.stringify(await rect(p, '#todayBtn')));
  const bars = await p.$$eval(REAL, (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }));
  check(`③c ${NCH} 条章节条（第 1–${NCH} 章）：354 × 50、左 24、从 260 开始每条隔 8`, bars.length === NCH && bars.every((b, i) => near(b, [24, 260 + 58 * i, 354, 50])), JSON.stringify(bars.slice(0, 2)));
  const kinds = await p.$$eval(REAL, (els) => els.map((e) => e.dataset.kind));
  check('③d 还没玩过：十六章都是白条（第 7 章起预设付费，网页模拟里不锁，不画成浅褐）', kinds.length === NCH && kinds.every((k) => k === 'none'), kinds.join());
  const num = await p.$eval('.chap text', (e) => [e.getAttribute('x'), +e.getAttribute('y') - e.closest('svg').viewBox.baseVal.y, e.getAttribute('font-size'), getComputedStyle(e).fontFamily]);
  check('③e 章节号：44 号 Fraunces（和名字一样大，接近改版前的字高）', num[0] === '40' && Math.abs(num[1] - 40.4) < 0.01 && num[2] === '44' && /^"?JD Home/.test(num[3]), num.join(' | '));
  const marks = await p.$$eval(REAL, (els) => els.map((e) => { const g = e.querySelector('g'), d = g.querySelector('path').getAttribute('d'); return (d.match(/M/g).length) + '+' + g.querySelectorAll('circle').length; }));
  check('③e2 每章右边的板形小图标：格数 + 球数（十字、六边形是一整块）', marks.join() === '4+0,5+0,4+0,5+0,9+0,9+1,9+0,9+1,16+0,16+1,1+0,1+1,1+0,9+2,9+2,1+2', marks.join());
  // 平滑圆角：形状还是设计图那条曲线（第 1 章条右上角），大小统一成 12（站长 12-30）——设计图那一角长 25.45，按 12 / 0.789 等比例缩
  const ref = [361.549064, 124, 370.238752, 124, 373.509198, 124.928256, 376.768457, 126.671327, 380.027716, 128.414398, 382.585602, 130.972284, 384.328673, 134.231543, 386.071744, 137.490802, 387, 140.761248, 387, 149.450936];
  const got = await p.$eval('.chap[data-n="1"] path', (e) => (e.getAttribute('d').match(/-?[\d.]+/g) || []).map(Number));
  const kR = 12 / 0.789 / 25.450936, y00 = got[1];
  const err = Math.max(...ref.map((v, i) => Math.abs((i % 2 ? (v - 124) * kR : 378 - (387 - v) * kR) - (i % 2 ? got[i + 2] - y00 : got[i + 2]))));
  check('③f 章节条的圆角是设计图的平滑圆角、大小统一成 12（右上角那几个控制点差不到 0.12）', err < 0.12, 'max ' + err.toFixed(3));
  const foot = await rect(p, '#moreBtn');
  const fs = await p.$eval('.foot', (e) => { const c = getComputedStyle(e), m = getComputedStyle(e.querySelector('.more')); return [c.position, getComputedStyle(e, '::before').backgroundImage, e.getBoundingClientRect().top, m.bottom, e.classList.contains('end'), m.opacity]; });
  check('③g 底下三颗圆点：点的地方 162 × 32、左 120，和说明键同一条中线，钉在屏幕底边；上面一段渐变淡没（不一刀切断）', near(foot, [120, 820, 162, 32]) && fs[0] === 'fixed' && /linear-gradient/.test(fs[1]) && Math.abs(fs[2] - (874 - 16 - 44 - 85)) < 0.5, JSON.stringify([foot, fs]));
  check(`③g2 ${NCH} 条放不下、下面还有：三颗圆点露着`, fs[4] === false && fs[5] === '1', JSON.stringify(fs));
  await p.click('.chap[data-n="7"]');
  await p.waitForSelector('.tile[data-n="7"]');
  const t7s = await p.$$eval('.tile[data-n="7"]', (els) => els.map((e) => e.dataset.state));
  check('③h 第 7 章（预设付费）：点了照样展开十格，A 能玩、其余没解锁（站长 12-29：网页模拟里可以点开玩）', t7s.length === 10 && t7s[0] === 'open' && t7s.slice(1).every((x) => x === 'locked'), t7s.join());
  await p.click('.chap[data-n="7"]');
  await p.waitForTimeout(100);
  await p.click('.chap[data-n="1"]');
  await p.waitForSelector('.tile');
  const tl = await p.$$eval('.tile', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.state, r.left, r.top, r.width, r.height, e.querySelectorAll('circle').length]; }));
  const x0 = 201 - (5 * 49.67 + 4 * 12.41) / 2, y0 = 260 + 50 + 16;
  check('③i 点第 1 章：就地展开十格，49.67 × 49.78、左右居中、横隔 12.41 竖隔 12.44；骰子点 1–9，第十格一颗大点；A 能玩，其余没解锁',
    tl.length === 10 && tl.every((t, i) => near(t.slice(1, 5), [x0 + (i % 5) * 62.08, y0 + Math.floor(i / 5) * 62.22, 49.67, 49.78], 0.3) && t[5] === (i === 9 ? 1 : i + 1)) && tl[0][0] === 'open' && tl.slice(1).every((t) => t[0] === 'locked'),
    JSON.stringify(tl.slice(0, 2)));
  check('③j 第 2 章往下挪：十格下面隔 16', near(await rect(p, '.chap[data-n="2"]'), [24, y0 + 112 + 16, 354, 50], 0.3), JSON.stringify(await rect(p, '.chap[data-n="2"]')));
  const exp = (n) => p.$eval(`.chap[data-n="${n}"]`, (e) => e.getAttribute('aria-expanded'));
  check('③k 展开的章节条 aria-expanded=true，没展开的是 false', (await exp(1)) === 'true' && (await exp(2)) === 'false');
  await p.click('.chap[data-n="2"]');
  await p.waitForTimeout(100);
  check('③l 两章可以同时展开（设计图第三张）', (await p.$$('.tile')).length === 20);
  await p.click('.tile[data-n="1"][data-i="1"]', { force: true });
  await p.waitForTimeout(150);
  check('③m 没解锁的 B 点了不进去，提示「还没解锁」', !(await p.evaluate(() => location.hash)).startsWith('#/p/') && (await p.$eval('.toast', (e) => e.textContent)) === '还没解锁');
  await p.click('.chap[data-n="2"]');
  await p.click('.chap[data-n="1"]');
  await p.waitForTimeout(100);
  check('③n 再点一下收起来', (await p.$$('.tile')).length === 0);
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('#infoBtn');
  await p.waitForSelector('.info');
  const rows = await p.$$eval('.panel', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; }));
  const words = await p.$$eval('.guide figcaption, .guide p, .panel .lab', (els) => els.map((e) => e.textContent));
  check('③o 信息页（12-30 改版）：三幅图示各一个词、一句话，下面配色、震动、声音、语言四行，都在 667 高的小屏里', rows.length === 5 && rows[0][1] === 196 && rows.slice(1).every((r, i) => r[0] > rows[i][0] && r[1] === 72) && rows[4][0] + rows[4][1] <= 715 && words.join() === '点转,拖入,扣合,填满板面，就过关,配色,震动,声音,语言', JSON.stringify(rows) + words.join());
  // 配色（12-30 去掉了「糖果」，三套并成一行直接点选）：存着糖果（1）的人看到的是默认；色盲那一套记在 settings.cb，不动 palette。
  const palNow = () => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('jigdrop.v1') || '{}').settings || {}; return [s.palette ?? 0, !!s.cb, [...document.querySelectorAll('.chip[aria-checked="true"]')].map((e) => e.dataset.pal).join('|')].join(); });
  const pal = [await palNow()];
  for (const k of ['2', 'cb', '0']) { await p.click(`.chip[data-pal="${k}"]`); pal.push(await palNow()); }
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('jigdrop.v1')); d.settings.palette = 1; localStorage.setItem('jigdrop.v1', JSON.stringify(d)); });
  await p.reload();
  await p.waitForSelector('.info');
  pal.push(await palNow());
  await p.click('.chip[data-pal="0"]');
  check('③o2 配色三套直接点选：默认、色盲友善、莫兰迪；存着「糖果」的人看到默认', pal.join(' ') === '0,false,0 2,false,2 2,true,cb 0,false,0 1,false,0', pal.join(' '));
  await p.click('#row-lang');
  check('③p 语言切到繁體', (await p.$eval('#row-lang .val', (e) => e.textContent)) === '繁體中文' && (await p.evaluate(() => document.documentElement.lang)) === 'zh-Hant');
  for (let i = 0; i < 3; i++) await p.click('#row-lang');
  await p.click('#bigI');
  await p.waitForSelector('.home');
  check('③q 信息页回到首页', (await p.$$(REAL)).length === NCH);
  // 从一关退出来回到的是 #/c/N：那一章展开着；在下面、被底栏挡住时滚过去
  await p.goto(JD + '#/c/7', { waitUntil: 'load' });
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('.tile[data-n="7"]');
  const t7 = await p.$eval('.tile[data-n="7"][data-i="9"]', (e) => e.getBoundingClientRect().bottom);
  check('③r 打开 #/c/7：第 7 章展开着、十格滚到渐变上面看得见', t7 <= 729 + 0.5 && t7 > 260, String(t7));
  // 三颗圆点：点一下往下滑一屏列表那么高（第一条章节条到渐变上面：729 − 260 = 469）；一直点到底，到底了圆点藏起来
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('.chap[data-n="1"]');
  await p.click('.chap[data-n="2"]');
  await p.waitForTimeout(100);
  await p.click('#moreBtn');
  await p.waitForTimeout(700);
  const y1 = await p.evaluate(() => window.scrollY);
  for (let i = 0; i < 12 && !(await p.$eval('.foot', (e) => e.classList.contains('end'))); i++) { await p.click('#moreBtn'); await p.waitForTimeout(500); }
  const y2 = await p.evaluate(() => [window.scrollY, document.documentElement.scrollHeight - window.innerHeight]);
  const lastBar = await p.$eval(`.chap[data-n="${DEMO}"]`, (e) => e.getBoundingClientRect().bottom);
  check('③s 点三颗圆点：下面的内容滑上来一屏（469，页面没那么长就滑到底）；一直点到底，最后一条停在说明键上面', Math.abs(y1 - Math.min(469, y2[1])) < 2 && y1 > 300 && Math.abs(y2[0] - y2[1]) < 1 && lastBar <= 814 - 12 + 0.5, JSON.stringify([y1, y2, lastBar]));
  const endOp = await p.$eval('#moreBtn', (e) => [e.closest('.foot').classList.contains('end'), getComputedStyle(e).pointerEvents]);
  check('③t 下面没有更多了：三颗圆点藏起来（站长 12-29）', endOp[0] && endOp[1] === 'none', endOp.join());
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(400);
  check('③u 往回滑、下面又有内容：圆点再出来', !(await p.$eval('.foot', (e) => e.classList.contains('end'))));
  // App 里（iPhone 17 Pro：上 62、下 34）：安全区只算一次——原先设计图的 53 已经含状态栏，又加了一遍，标题条掉到 115
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 34 } });
  const app17 = [];
  for (const lang of ['zhHans', 'zhHant', 'en', 'fr']) {
    await p.evaluate((l) => { const d = JSON.parse(localStorage.getItem('jigdrop.v1') || '{}'); d.settings = { ...d.settings, lang: l }; localStorage.setItem('jigdrop.v1', JSON.stringify(d)); }, lang);
    await p.goto(JD + '#/', { waitUntil: 'load' });
    await p.reload({ waitUntil: 'load' });
    await p.waitForSelector('#todayBtn g');
    await p.evaluate(() => document.fonts.ready);
    app17.push(await p.evaluate(() => {
      const q = (s) => document.querySelector(s).getBoundingClientRect(), t = document.querySelector('#todayBtn'), f = q('.foot').top;
      return { today: t.textContent, fits: t.querySelector('text').getBoundingClientRect().right + 94 <= t.getBoundingClientRect().right, top: q('.title').top, dots: q('#infoBtn').bottom, fade: f, bars: [...document.querySelectorAll('.chap')].filter((e) => e.getBoundingClientRect().top < f).length };
    }));
  }
  check('③v App 里的安全区（上 62、下 34）只算一次：标志顶 66、说明键底离屏幕底 28、露出 8 章；「今日」四种语言都给最宽的板形（加两球）留得出位置',
    app17.map((a) => a.today).join() === '今日,今日,Today,Aujourd’hui' && app17.every((a) => a.fits && Math.abs(a.top - 66) < 0.5 && Math.abs(a.dots - 846) < 0.5 && a.bars === 8), JSON.stringify(app17));
  await p.evaluate(() => window.scrollTo(0, 1e6));
  await p.waitForTimeout(300);
  const end17 = await p.evaluate(() => [[...document.querySelectorAll('.chap')].at(-1).getBoundingClientRect().bottom, document.querySelector('#infoBtn').getBoundingClientRect().top]);
  check('③w App 里滑到底：最后一条停在说明键上面', end17[0] <= end17[1] + 0.5, end17.join(' / '));
  await ctx.close();
}
// 付费示意（站长 2027-01-02）：网页测试端列表最底下多一章，点开是 App 那个购买窗口；不收钱、什么都不记；App 里没有这一章
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '付费示意');
  await p.goto(JD, { waitUntil: 'load' });
  const bar = `.chap[data-n="${DEMO}"]`, save = () => p.evaluate(() => { const d = JSON.parse(localStorage.getItem('jigdrop.v1') || '{}'); return JSON.stringify([d.done || {}, d.saves || {}, !!(d.settings && d.settings.purchased)]); });
  await p.waitForSelector(bar);
  const had = await save();
  check('③x 付费示意排在最底下、是锁着的浅褐条', await p.$$eval('.chap', (els) => els.at(-1).dataset.n + els.at(-1).dataset.kind) === DEMO + 'paid');
  await p.click(bar);
  await p.waitForSelector('.shop-card');
  await p.waitForTimeout(400); // 卡片进场的动画
  const shop = await p.$eval('.shop', (e) => { const r = [...e.children].map((c) => c.getBoundingClientRect()); return { t: e.textContent.replace(/\s+/g, ' '), fits: r.every((b) => b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight) }; });
  check('③x2 点开是购买窗口：第 7–16 章、100 关、价格、解锁 / 恢复购买 / 返回 / 看第一关，装得下', ['第 7–16 章', '现有 100 关', 'US$2.99', '解锁', '恢复购买', '返回', '看第一关'].every((x) => shop.t.includes(x)) && shop.fits, JSON.stringify(shop));
  await p.click('#sLook');
  const gone = (await p.$('.shop')) === null;
  await p.click('.pc');
  check('③x3 「看第一关」：窗口收起、看得见板面；一碰又回到窗口，片动不了、不计时', gone && (await p.$('.shop')) !== null && await p.evaluate(() => { const g = window.__jd.game; return g.hist.length === 0 && g.now() === 0; }));
  await p.click('#sBuy');
  await p.waitForSelector('.home');
  check('③x4 点「解锁」：说明没有扣款、回到首页；存档里什么都没多，这一章照样锁着、还能再看', (await p.$eval('.toast', (e) => e.textContent)) === '效果示意，没有扣款' && (await save()) === had && (await p.$eval(bar, (e) => e.dataset.kind)) === 'paid', await save());
  const q = watch(await ctx.newPage(), 'App 里没有付费示意');
  const asked = [];
  q.on('request', (x) => { if (x.url().includes('paydemo')) asked.push(x.url()); });
  await q.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, Plugins: {} }; });
  await q.goto(JD, { waitUntil: 'load' });
  await q.waitForSelector('.chap');
  check('③x5 App 里没有这一章，也不去取那个文件', (await q.$$('.chap')).length === NCH && !asked.length, asked.join());
  await ctx.close();
}

// ④⑤⑥ 第一章玩通十关
{
  const ctx = await ctxOf();
  const p = watch(await ctx.newPage(), '第一章');
  await p.goto(JD + '#/c/1', { waitUntil: 'load' });
  await p.waitForSelector('.tile[data-n="1"]');
  await p.click('.tile[data-n="1"][data-i="0"]');
  await inLevel(p, 'A');
  await p.waitForTimeout(200);
  const tip = await p.$eval('.tip', (e) => e.textContent).catch(() => null);
  check('⑥a 第一次玩：跳出「点击旋转拼图」', tip === '点击旋转拼图', String(tip));
  const hand = await rect(p, '#hand');
  const lv0 = await p.evaluate(() => [document.querySelector('.lvbar b').textContent, !!document.querySelector('#lvNow, .lvbar .best')]);
  check('④a2 上方小框：章节数字 1、白底骰子（没过关），不显示计时；离顶 13、高 54', lv0.join() === '1,false' && (await dieOf(p, '.lvbar')) === 'open' && near((await rect(p, '.lvbar')).filter((_, i) => i !== 2), [30, 13, 54]), lv0.join() + JSON.stringify(await rect(p, '.lvbar')));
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
  const winTxt = await p.$eval('#wTime', (e) => e.textContent).catch(() => null);
  check('④f0 刚打通：上方小框的骰子换成白点', (await dieOf(p, '.lvbar')) === 'done');
  check('④f 过关：绿色用时牌', /^\d\d:\d\d$/.test(winTxt || ''), String(winTxt));
  check('④f2 结算界面：两颗键「重开 / 菜单」，底下「下一关」', (await p.$$eval('.ov.win button', (e) => e.map((x) => x.textContent.trim()))).join() === '重开,菜单,下一关');
  await p.click('#wMenu');
  await p.waitForSelector('.tile[data-n="1"]');
  const st = await p.$$eval('.tile[data-n="1"]', (els) => els.map((e) => e.dataset.state));
  const fillA = await p.$eval('.tile[data-n="1"][data-i="0"] svg path', (e) => e.style.fill);
  const bar1 = await p.$eval('.chap[data-n="1"]', (e) => [e.dataset.kind, e.querySelector('.prog').getBBox().width]);
  check('④g 回到首页（第 1 章展开着）：A 那一格换成章节色、B 解锁；章节条是白条 + 一段章节色', st[0] === 'done' && st[1] === 'open' && /c1/.test(fillA) && bar1[0] === 'part' && bar1[1] > 0 && bar1[1] < 354, st.join() + ' ' + fillA + ' ' + bar1);

  // 再次挑战（站长 12-30）：点已经过了的一关，先弹记录，点了才开始；上方有现在的用时和最优用时
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('jigdrop.v1')); d.done['1-A'] = { best: 42000, last: 65000 }; localStorage.setItem('jigdrop.v1', JSON.stringify(d)); });
  await p.reload();
  await p.waitForSelector('.tile[data-n="1"]');
  await p.click('.tile[data-n="1"][data-i="0"]');
  const ask = await p.$$eval('.acard .abest span, .alast, .acard button', (e) => e.map((x) => x.textContent.trim()));
  check('④h2 点已过的一关：先弹出最优、上次，还没进去', ask.join() === '00:42,上次 01:05,返回,再次挑战' && (await p.evaluate(() => location.hash)) === '#/c/1' && (await G(p, () => 1)) === null, ask.join());
  await p.click('#aBack');
  check('④h3 点「返回」：弹窗收起，留在首页', (await p.$('.ov.ask')) === null && (await p.$$('.tile[data-n="1"]')).length === 10);
  await p.click('.tile[data-n="1"][data-i="0"]');
  await p.click('#aGo');
  await inLevel(p, 'A');
  await p.waitForTimeout(1300);
  const now1 = await p.$eval('#lvNow', (e) => e.textContent);
  check('④h4 点「再次挑战」：白点骰子，上方是现在的用时（在走）和最优 00:42', now1 === '00:01' && (await p.$eval('.lvbar .best', (e) => e.textContent)) === '00:42' && (await dieOf(p, '.lvbar')) === 'done', now1);
  const lvR = await rect(p, '.lvbar'), paR = await rect(p, '#pauseBtn');
  check('④h5 小框不碰暂停键', lvR[0] + lvR[2] + 4 <= paR[0], JSON.stringify([lvR, paR]));
  await p.click('#pauseBtn');
  const sm = await p.$eval('.pclock small', (e) => e.textContent), held = await p.$eval('#lvNow', (e) => e.textContent);
  await p.waitForTimeout(1200);
  check('④h6 暂停：下面有最优用时，上方的计时也停住', sm === '00:42' && (await p.$eval('#lvNow', (e) => e.textContent)) === held, sm);
  await p.click('#pSave');
  await p.waitForSelector('.tile[data-n="1"]');
  await p.click('.tile[data-n="1"][data-i="0"]');
  check('④h7 有保存过的盘面：那颗键写「继续」', (await p.$eval('#aGo span', (e) => e.textContent)) === '继续');
  await p.click('#aBack');

  // B：没有固定片，整块板转过 120° 的那个解也算（accepts_whole_board_turn）
  await p.click('.tile[data-n="1"][data-i="1"]');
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
  const pb = await p.$$eval('.ov.pause .ptile span', (e) => e.map((x) => x.textContent));
  check('⑤j 暂停菜单：顶上用时，骰子是白底的（没过关），三颗键「保存 / 色盲友善 / 重开」，底下「继续」', /^\d\d:\d\d$/.test(await p.$eval('#pTime', (e) => e.textContent)) && pb.join() === '保存,色盲友善,重开' && (await p.$$('.ov.pause .pclock small')).length === 0 && (await dieOf(p, '.phead')) === 'open' && (await p.$eval('#pResume span', (e) => e.textContent)) === '继续', pb.join());
  check('⑤k 暂停时计时停住', await (async () => { const a = await G(p, (g) => g.now()); await p.waitForTimeout(400); return Math.abs((await G(p, (g) => g.now())) - a) < 5; })());
  await p.click('#pResume');
  await p.waitForTimeout(100);
  const boxes = [];
  await p.click('#pauseBtn');
  for (const [w, h] of [[402, 874], [375, 667], [360, 640]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(80);
    const y = await p.evaluate(() => ['.phead', '.ptiles', '#pResume'].map((q) => { const b = document.querySelector('.ov.pause ' + q).getBoundingClientRect(); return [b.top, b.bottom, b.left, b.right]; }));
    boxes.push(y[0][0] >= 0 && y[0][1] < y[1][0] && y[1][1] < y[2][0] && y[2][1] <= h && y.every((b) => b[2] >= 0 && b[3] <= w));
  }
  await p.setViewportSize({ width: PHONE.viewport.width, height: PHONE.viewport.height });
  await p.click('#pResume');
  check('⑤k2 暂停菜单三样挨着排、互不压住，三种屏幕都整个在屏幕里（原先矮屏上用时牌被白卡压住一截）', boxes.every(Boolean), boxes.join());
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
  await p.waitForSelector('.tile[data-n="1"]');
  check('⑤o 保存：存下来、回到首页（第 1 章展开着）', (await p.evaluate(() => location.hash)) === '#/c/1');
  await p.click('.tile[data-n="1"][data-i="3"]');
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
  await p.waitForSelector('.tile[data-n="1"]');
  const all = await p.$$eval('.tile[data-n="1"]', (els) => els.map((e) => e.dataset.state));
  const full = await p.$eval('.chap[data-n="1"]', (e) => [e.dataset.kind, e.querySelector('.prog').getBBox().width, e.getAttribute('aria-label')]);
  check('④n 十关都过了：十格全是章节色；章节条整条章节色，用时（十关最佳之和）念得出来', all.length === 10 && all.every((s) => s === 'done') && full[0] === 'full' && Math.abs(full[1] - 354) < 0.5 && /\d\d:\d\d$/.test(full[2]), all.join() + ' ' + full);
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

// ⑦d 手机横过来：原先手牌区整个在屏幕外、又滚不过去，这一关就没法玩
{
  const ctx = await ctxOf({ viewport: { width: 402, height: 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const p = watch(await ctx.newPage(), '横过来');
  await p.goto(JD + '#/p/11/A', { waitUntil: 'load' });
  await inLevel(p, 'A', 11);
  const turn = () => p.evaluate(() => { const g = window.__jd.game; return { shown: getComputedStyle(document.querySelector('.turn')).display !== 'none', running: !!g.since, pos: JSON.stringify(g.pos) }; });
  const up = await turn();
  await p.setViewportSize({ width: 740, height: 340 });
  await p.waitForTimeout(200);
  const side = await turn();
  await p.setViewportSize({ width: 402, height: 700 });
  await p.waitForTimeout(200);
  const again = await turn();
  check('⑦d 手机横过来：盖上「转回竖屏」、计时停；转回来就收掉、接着计时，盘面不变', !up.shown && up.running && side.shown && !side.running && !again.shown && again.running && again.pos === up.pos, JSON.stringify([up, side, again].map((x) => [x.shown, x.running])));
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
  check(`⑧b 开发者面板：跳关（第 1–${NCH} 章各 A–J，${NLV} 个）、看推理；付费不锁，所以没有「假装已购买」`, (await p.$$eval('.dev-panel [data-go]', (e) => e.length)) === NLV && (await p.$$eval('.dev-reason li', (e) => e.length)) === ch.levels[0].intended_reasoning.length && (await p.$('#dPaid')) === null);
  await p.click('#dSolve');
  check('⑧c 一键摆好：过关', await won(p));
  const log = await p.evaluate(() => JSON.parse(localStorage.getItem('jigdrop.devlog') || '[]'));
  check('⑧d 操作记录：这一局记下来了（结果、用时、步骤）', log.length === 1 && log[0].result === 'done' && typeof log[0].totalMs === 'number' && log[0].moves.length >= 1, JSON.stringify(log[0] || {}).slice(0, 200));
  await p.goto(JD + '#/c/1', { waitUntil: 'load' });
  await p.waitForSelector('.tile[data-n="1"]');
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
    await p.waitForSelector('.tile[data-n="1"]');
    await p.click('.tile[data-n="1"][data-i="0"]');
    if (await p.$('#aGo')) await p.click('#aGo'); // 第二、三回：这一关已经过了，先弹记录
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
  // 首页展开、收起真播动画（站长 12-29：有动感）：动完每一样落在该落的地方；动的时候再点不叠第二段，动完又点得动
  await p.goto(JD + '#/', { waitUntil: 'load' });
  // 开场动画（站长 2027-01-01）：打开首页才放，居中、标志 174；四片从原来的间距一起合上（各走 3.6），放完自己拿掉、不留东西挡着点击
  await p.evaluate(() => sessionStorage.setItem('watch_splash', '1'));
  await p.addInitScript(() => {
    if (!sessionStorage.getItem('watch_splash')) return;
    const w = (window.__sp = { seen: false, moves: [], box: null });
    const look = () => {
      const s = document.querySelector('.splash');
      if (s) {
        w.seen = true;
        const r = s.querySelector('svg').getBoundingClientRect();
        w.box = [r.left + r.width / 2 - innerWidth / 2, r.top + r.height / 2 - innerHeight / 2, r.width];
        w.moves.push([...s.querySelector('g').children].map((e) => +((e.getAttribute('transform') || '').match(/-?[\d.]+/) || [0])[0]));
      }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => window.__sp.seen && !document.querySelector('.splash'), null, { timeout: 8000 });
  const sp = await p.evaluate(() => window.__sp);
  const first = sp.moves[0], end = sp.moves[sp.moves.length - 1];
  check('⑩c2 开场动画：标志居中、174 见方，从原来的间距开始、四片一起合上，放完就拿掉', near(sp.box, [0, 0, 174]) && first.every((v) => v === 0) && near(end, [3.6, -3.6, 3.6, -3.6], 0.05)
    && sp.moves.every((m) => Math.abs(Math.abs(m[0]) - Math.abs(m[3])) < 0.01), JSON.stringify([sp.box, first, end, sp.moves.length]));
  await p.goto(JD + '#/c/3', { waitUntil: 'load' });
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('.chap');
  await p.waitForTimeout(300);
  check('⑩c3 直接进某一章的网址：不放开场动画', !(await p.evaluate(() => window.__sp.seen)));
  await p.evaluate(() => sessionStorage.removeItem('watch_splash'));
  await p.goto(JD + '#/', { waitUntil: 'load' });
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('.chap');
  await p.waitForSelector('.splash', { state: 'detached' });
  const top3 = () => p.$eval('.chap[data-n="3"]', (e) => e.getBoundingClientRect().top);
  await p.click('.chap[data-n="2"]');
  await p.waitForTimeout(120);
  const mid = await top3();
  await p.click('.chap[data-n="2"]'); // 动画还没完：不理
  await p.waitForTimeout(1000);
  const opened = [(await p.$$('.tile[data-n="2"]')).length, await top3(), await p.$eval('.tile[data-n="2"][data-i="9"]', (e) => getComputedStyle(e).opacity)];
  check('⑩d 展开动画：下面的章节条在路上（不是一下跳过去）、动的时候再点不理；动完十格都在、不透明，第 3 章落在 512（往下让开 136 = 十格 112 + 上下各 16 − 原来隔的 8）', mid > 377 && mid < 511 && opened[0] === 10 && Math.abs(opened[1] - 512) < 0.5 && opened[2] === '1', JSON.stringify([mid, opened]));
  await p.click('.chap[data-n="2"]');
  await p.waitForTimeout(1000);
  const closed = [(await p.$$('.tile')).length, await top3()];
  check('⑩e 收起动画：动完十格没了、第 3 章回到 376', closed[0] === 0 && Math.abs(closed[1] - 376) < 0.5, JSON.stringify(closed));
  await p.click('.chap[data-n="2"]');
  await p.waitForTimeout(1000);
  check('⑩f 收起之后再点：照样展开（没有卡在「正在动」）', (await p.$$('.tile[data-n="2"]')).length === 10);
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
    await p.waitForSelector('.tile[data-n="2"]');
    await p.click('.tile[data-n="2"][data-i="0"]');
    if (await p.$('#aGo')) await p.click('#aGo'); // 上面刚玩通，先弹记录
    await inLevel(p, 'A', 2);
    deals.push((await p.$$eval('.pc .body', (els) => els.map((e) => e.style.fill))).join());
  }
  check('⑪m 颜色每次打开一关随机重新发', new Set(deals).size > 1, `${new Set(deals).size} 种`);
  await ctx.close();
}

// ㉔ 结算界面（站长 12-30）：不管板是什么形状都是同一版、同一位置；圆角统一；骰子填色、章节条增长
{
  const seed = (done) => ({ slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ done, saves: {}, settings: { lang: 'zhHans', tipRotate: true } }) });
  const upTo = {}; // 每章前八关都过了：第九关能玩
  for (const n of [1, 2, 4, 6, 9, 11]) for (const l of 'ABCDEFGH') upTo[`${n}-${l}`] = { best: 42000, last: 65000 };
  upTo['1-I'] = { best: 42000, last: 65000 }; // 1-J 也能玩：最后一关没有「下一关」
  const solve = async (p, h) => {
    await p.goto(JD + '?dev=1#/p/' + h, { waitUntil: 'load' });
    await inLevel(p, h.split('/')[1], +h.split('/')[0]);
    await p.waitForTimeout(150);
    await p.click('#devBtn'); await p.click('#dSolve');
    await won(p);
    if (await p.$('.dev-panel')) await p.evaluate(() => { document.querySelectorAll('.dev-panel').forEach((e) => { e.style.display = 'none'; }); });
  };
  for (const [w, h] of [[402, 874], [375, 667], [360, 640]]) {
    const ctx = await ctxOf({ ...PHONE, viewport: { width: w, height: h } }, seed(upTo));
    const p = watch(await ctx.newPage(), `结算 ${w}×${h}`);
    const seen = [];
    for (const l of ['1/I', '1/J', '2/I', '4/I', '6/I', '9/I', '11/I']) {
      await solve(p, l);
      await p.waitForTimeout(120);
      const bd = boxOf((await outlines(p, '.pc.onboard .body')).flatMap((o) => o.pts)); // 片的真实轮廓：转过的片外框会大一圈
      seen.push(await p.evaluate((bd) => {
        const b = (e) => e.getBoundingClientRect(), g = window.__jd.game;
        const rows = [...document.querySelectorAll('.ov.win > *')].map(b), bar = b(document.querySelector('.lvbar'));
        const mid = rows.map((q) => Math.abs(q.left + q.width / 2 - innerWidth / 2));
        // 片在白底上面：结算时板面缩小，片掉到白底下面过一次
        const lz = +getComputedStyle(document.getElementById('layer')).zIndex, sz = +getComputedStyle(document.querySelector('.boardsvg')).zIndex;
        return { box: rows.map((q) => [q.left, q.top, q.right, q.bottom]), mid: Math.max(...mid), low: rows[0].top > innerHeight * 0.45 && rows.at(-1).bottom <= innerHeight, clear: bd.y1 - rows[0].top, top: bd.y0 - bar.bottom, over: lz > sz, n: document.querySelectorAll('.pc.onboard').length === g.slotPx.length };
      }, bd));
    }
    check(`㉔a ${w}×${h}：六种板形的结算界面位置一个样（${seen.length} 关）`, seen.every((x) => x.box.every((q, i) => near(q, seen[0].box[i]))), JSON.stringify(seen[0].box));
    check(`㉔b ${w}×${h}：每一排左右居中、在屏幕中下部、整个在屏幕里`, seen.every((x) => x.mid <= 0.6 && x.low), JSON.stringify(seen.map((x) => [x.mid, x.low])));
    check(`㉔c ${w}×${h}：拼好的板整个露在上面（不压结算界面、不压上方小框），片在白底上面`, seen.every((x) => x.clear <= 0.5 && x.top >= -0.5 && x.over && x.n), JSON.stringify(seen.map((x) => [x.clear, x.top, x.over, x.n])));
    if (w === 402) {
      const rad = await p.evaluate(() => ['.ptile', '.rbtn', '.pclock', '.ptiles', '.lvbar'].map((q) => getComputedStyle(document.querySelector(q)).borderTopLeftRadius).concat(getComputedStyle(document.querySelector('#pauseBtn')).borderTopLeftRadius));
      check('㉔d 圆角统一 12，只有游戏里的「暂停」还是圆的', rad.slice(0, 5).every((x) => x === '12px') && rad[5] === '50%', rad.join());
      check('㉔e 减弱动态效果：骰子直接是填好的', (await p.evaluate(() => document.querySelector('.ov.win').getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length)) === 0);
      await p.click('#wAgain');
      await p.waitForFunction(() => window.__jd.game && !window.__jd.game.done);
      check('㉔f 「重开」：同一关从头来，结算界面收起', (await p.$('.ov')) === null && (await p.evaluate(() => location.hash)) === '#/p/11/I');
    }
    await ctx.close();
  }
  // 真开动画
  const ctx = await ctxOf({ ...PHONE, reducedMotion: 'no-preference' }, seed(Object.fromEntries([...'ABC'].map((l) => ['6-' + l, { best: 42000, last: 65000 }]))));
  const p = watch(await ctx.newPage(), '结算动画');
  await solve(p, '6/D');
  await p.waitForSelector('.ov.win .wipe');
  check('㉔g0 拼好的板不闪光（站长 12-30）', (await p.$$eval('.pc.onboard', (e) => e.flatMap((x) => x.getAnimations({ subtree: true })).filter((a) => a.animationName).length)) === 0);
  // 把每一段动画拨到同一个时刻看，不赌机器快慢
  const at = (ms) => p.evaluate((t) => {
    const w = document.querySelector('.ov.win');
    w.getAnimations({ subtree: true }).forEach((a) => { a.pause(); a.currentTime = t; });
    const cut = /inset\(([^)]*)\)/.exec(getComputedStyle(w.querySelector('.wipe')).clipPath);
    return { right: cut ? parseFloat(cut[1].split(' ')[1] || '0') : 0, pips: [...w.querySelectorAll('.pips circle')].map((c) => [+c.getAttribute('cx'), getComputedStyle(c).fill === 'rgb(255, 255, 255)' ? 1 : 0]) };
  }, ms);
  const shots = [];
  for (const t of [0, 300, 400, 500, 600, 640, 700, 800, 3000]) shots.push(await at(t));
  const order = shots.map((x) => x.right), whites = shots.map((x) => x.pips.filter((q) => q[1] > 0.5).length);
  check('㉔g 骰子从左往右填色：右边留的那一截一路变小、填满', order[0] >= 99 && order.at(-1) === 0 && order.every((v, i) => !i || v <= order[i - 1]), order.join());
  check('㉔h 点点跟着逐个变白：左边的先白，最后四颗全白', whites[0] === 0 && whites.at(-1) === 4 && whites.every((v, i) => !i || v >= whites[i - 1]) && shots.some((x) => { const xs = x.pips.map((q) => q[0]), lo = Math.min(...xs); const on = x.pips.filter((q) => q[1] > 0.5); return on.length > 0 && on.length < 4 && on.every((q) => q[0] === lo); }), whites.join());
  await p.click('#wMenu');
  await p.waitForSelector('.chap[data-n="6"] .prog');
  const wid = () => p.$eval('.chap[data-n="6"] .prog', (e) => e.getBBox().width);
  const w0 = await wid();
  const y0 = await p.evaluate(() => { scrollBy(0, 120); return scrollY; });
  await p.click('.chap[data-n="5"]'); // 还在长：别的章照样点得开
  const openNow = (await p.$$('.tile[data-n="5"]')).length;
  await p.waitForTimeout(1500);
  const w1 = await wid();
  check('㉔i 回首页：这一章的进度条从 3 关长到 4 关', w1 > w0 + 5 && Math.abs(w0 - (12 / 0.789 + (354 - 12 / 0.789) * 0.3)) < 12 && w1 < 354, `${w0} → ${w1}`);
  check('㉔j 长的时候照样能滑、能点开别的章', y0 > 0 && openNow === 10, `${y0} / ${openNow}`);
  await p.reload();
  await p.waitForSelector('.chap[data-n="6"]');
  check('㉔k 再进首页：不重播，直接是现在的长度', Math.abs(await p.$eval('.chap[data-n="6"]', (e) => e.querySelector('.prog').getBBox().width) - w1) < 0.5);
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

// ── ㉘ 音效：记下页面每一次新建的振荡器和滤波器，照各配方第一层的频率认是哪一声 ─────────────────────────
if (TWO || PART === 'sound') {
  const ctx = await ctxOf({ ...PHONE, reducedMotion: 'no-preference' }, { ...freshLS });
  await ctx.addInitScript(() => {
    const NAME = { 1700: 'press', 1046.5: 'chime', 880: 'success', 4600: 'release', 850: 'error', 1760: 'sparkle', 528: 'bloom', 5400: 'tick' };
    const made = [];
    for (const k of ['createOscillator', 'createBiquadFilter']) {
      const f = BaseAudioContext.prototype[k];
      BaseAudioContext.prototype[k] = function () { const n = f.call(this); made.push(n); return n; };
    }
    window.__heard = () => { const a = made.splice(0).map((n) => NAME[Math.round(n.frequency.value * 10) / 10]).filter(Boolean); return a.filter((x, i) => x !== 'bloom' || a[i - 1] !== x).join(); };
  });
  const p = watch(await ctx.newPage(), '音效');
  p.setDefaultTimeout(8000);
  const heard = async (ms = 60) => { await p.waitForTimeout(ms); return p.evaluate(() => window.__heard()); };
  await p.goto(JD + '#/c/2', { waitUntil: 'load' });
  await p.waitForSelector('.chap');
  await p.click('.chap[data-n="1"]');
  const a = [await heard(900)];
  await p.click('.tile[data-n="1"][data-i="1"]', { force: true }); a.push(await heard());
  await p.click('.chap[data-n="1"]'); a.push(await heard(900));
  await p.click('#infoBtn'); await p.waitForSelector('.info'); a.push(await heard());
  check('㉘a 首页：点开一章 bloom（网页头一下点击也响），没解锁的关、收起、说明键都是 tick', a.join('|') === 'bloom|tick|tick|tick', a.join('|'));
  const sw = [await p.getAttribute('#row-sound', 'aria-pressed')];
  await p.click('#row-sound'); sw.push(await heard(), await p.getAttribute('#row-sound', 'aria-pressed'));
  await p.click('#row-haptic'); sw.push(await heard());
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('.info');
  sw.push(await p.getAttribute('#row-sound', 'aria-pressed'));
  await p.click('#row-sound'); sw.push(await heard(200));
  check('㉘b 说明页「声音」：默认开；关掉马上不响、别的键也不响，重新打开网页还记得；再打开响一声', sw.join('|') === 'true||false||false|tick', sw.join('|'));
  const play = async (n, Lv) => { await p.goto(JD + `?dev=1&s=${n}${Lv.letter}#/p/${n}/${Lv.letter}`, { waitUntil: 'load' }); await inLevel(p, Lv.letter, n); };
  // 1-B 以外找一关没有固定片的（1-A 一类），先放的那一片旁边没有片；第二片挨着它。
  const Lv = ch3.levels.find((l) => !(l.prefilled || []).length), sol = E.answerPlace(ch3, Lv), sm = Lv.board.seams[0], i = sm.a[0], j = sm.b[0];
  await play(3, Lv);
  await turnTo(p, sol[i].piece, i, sol[i].r); await turnTo(p, sol[j].piece, j, sol[j].r);
  const g = [(await heard()).replaceAll('press', 'x')];
  const step = async (id, t) => { await dragTo(p, id, await slotC(p, t)); g.push(await heard()); };
  await step(sol[i].piece, i); await step(sol[j].piece, j);
  await step(sol[j].piece, i); await settled(p); await heard();
  await p.click('#undoBtn'); await p.click('#redoBtn'); await p.waitForTimeout(500); await tapPiece(p, sol[j].piece); g.push(String(await G(p, (g, id) => g.pos[id].slot, sol[j].piece))); await p.click('#undoBtn'); await p.waitForTimeout(500);
  await p.click('#pauseBtn'); await p.click('#pCb'); await p.click('#pCb'); await p.click('#pResume'); g.push(await heard());
  check('㉘c 一关里：点转不响；放到空位 press、契合 chime、放错 error；撤销、恢复、退回、暂停和暂停菜单都不响', g.join('|') === '|press|chime|error|null|', g.join('|'));
  for (const k of sol.keys()) if (k !== i && k !== j) { await turnTo(p, sol[k].piece, k, sol[k].r); await heard(); await dragTo(p, sol[k].piece, await slotC(p, k)); }
  await p.waitForSelector('.ov.win');
  const w = [(await heard(300)).split(',').slice(-2).join()];
  await p.click('#wAgain'); w.push(await heard());
  check('㉘d 拼完：最后一片只响 success，烟花响一声 sparkle；结算的键 tick', w.join('|') === 'success,sparkle|tick', w.join('|'));
  // 几片一起拖：开始拖响 release，放下不响（放进去、撤销都安静）
  await inLevel(p, Lv.letter, 3);
  await G(p, (g, [x, i, y, j]) => { g.pos[x] = { slot: i, A: 0 }; g.pos[y] = { slot: j, A: 0 }; g.render(false); g.pick(x); g.pick(y); }, [sol[i].piece, i, sol[j].piece, j]);
  await heard();
  const c0 = await slotC(p, i);
  await p.mouse.move(...c0); await p.mouse.down(); await p.mouse.move(c0[0] + 20, c0[1] + 20, { steps: 4 });
  const gr = [await heard()];
  await p.mouse.move(...c0); await p.mouse.up(); gr.push(await heard());
  check('㉘e 几片一起拖：拿起来响一声 release，放下不响', gr.join('|') === 'release|', gr.join('|'));
  await ctx.close();
}

// ── ㉗ 长按多选、一起拖（站长 2027-01-01 要回来的，手势照 /jigsaw-old/）：手指真按，方块和三角各一关 ─────────────
if (TWO || PART === 'group') {
  const ctx = await ctxOf(PHONE, { ...freshLS });
  const p = watch(await ctx.newPage(), '多选');
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, c) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: c[0], y: c[1] }] });
  const tap = async (c) => { await touch('touchStart', c); await touch('touchEnd', c); await waitStill(p); };
  const press = async (c) => { await touch('touchStart', c); await p.waitForTimeout(560); await touch('touchEnd', c); await waitStill(p); };
  const swipe = async (a, b, { wait = 0, mid } = {}) => {
    await touch('touchStart', a);
    if (wait) await p.waitForTimeout(wait);
    for (let k = 1; k <= 8; k++) await touch('touchMove', [a[0] + ((b[0] - a[0]) * k) / 8, a[1] + ((b[1] - a[1]) * k) / 8]);
    const m = mid ? await mid() : null;
    await touch('touchEnd', b); await waitStill(p);
    return m;
  };
  const picked = () => G(p, (g) => ({ set: [...g.picked].sort().join(), cls: [...g.el.querySelectorAll('.pc.picked')].map((e) => e.dataset.id).sort().join(), hist: g.hist.length }));
  const slots = (ids) => G(p, (g, ids) => ids.map((i) => g.pos[i].slot).join(), ids);
  for (const [n, what] of [[7, '方块'], [5, '三角']]) {
    const C = CHS[n - 1];
    // 找一关、答案里挨着的两片 a b，整块平移之后两格都空着、又和固定片都对得上；再找一个会压到固定片的平移。
    let F = null;
    for (const Lv of C.levels) {
      const B = Lv.board, sol = E.answerPlace(C, Lv), fx = new Set(Lv.prefilled.map((f) => B.index[f.slot]));
      const base = sol.map((c, i) => (fx.has(i) ? c : null));
      const shift = (i, d) => B.slots.findIndex((s) => Math.hypot(B.slots[i].c[0] + d[0] - s.c[0], B.slots[i].c[1] + d[1] - s.c[1]) < 1e-3);
      for (const sm of B.seams) {
        const a = sm.a[0], b = sm.b[0];
        if (fx.has(a) || fx.has(b) || Lv.pieces[Lv.pieceIndex[sol[a].piece]].is_ball || Lv.pieces[Lv.pieceIndex[sol[b].piece]].is_ball) continue;
        let good = null, bad = null;
        for (let t = 0; t < B.slots.length; t++) {
          const d = [B.slots[t].c[0] - B.slots[a].c[0], B.slots[t].c[1] - B.slots[a].c[1]], u = shift(b, d);
          if (t === a || u < 0) continue;
          if (fx.has(u) && !fx.has(t)) { bad = { t, u }; continue; }
          if (fx.has(t) || fx.has(u)) continue;
          const pl = base.slice(); pl[t] = sol[a]; pl[u] = sol[b];
          if (E.seamStatus(C, Lv, pl).every((s) => s.ok)) good = { t, u };
        }
        if (good && (!F || (bad && !F.bad))) F = { Lv, a, b, good, bad, sol, fixed: Lv.prefilled[0] && Lv.prefilled[0].piece };
      }
      if (F && F.bad) break;
    }
    const { Lv, a, b, good, bad, sol } = F, A = sol[a].piece, Z = sol[b].piece, both = [A, Z].sort().join();
    await p.goto(JD + `?dev=1&g=${n}#/p/${n}/${Lv.letter}`, { waitUntil: 'load' });
    await inLevel(p, Lv.letter, n);
    const ready = (await putPiece(p, A, a, sol[a].r)) && (await putPiece(p, Z, b, sol[b].r));
    const ca = await slotC(p, a), cb = await slotC(p, b), home = `${a},${b}`;
    const h0 = (await picked()).hist, tag = `${what} ${n}-${Lv.letter}`;
    await press(ca);
    let s = await picked();
    check(`㉗a ${tag}：手指长按板上的片：选中、画一圈虚线，片不退回、不算一步`, ready && s.set === A && s.cls === A && s.hist === h0 && (await slots([A, Z])) === home, JSON.stringify(s));
    await press(ca);
    check(`㉗b ${tag}：再长按一次：取消`, (await picked()).set === '');
    await press(ca); await tap(cb);
    s = await picked();
    check(`㉗c ${tag}：有选中时点别的片：加进来，不退回`, s.set === both && s.cls === both && (await slots([A, Z])) === home, JSON.stringify(s));
    if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${n}-picked.png` });
    const to = await slotC(p, good.t);
    const mid = await swipe(ca, to, { mid: async () => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/${n}-drag.png` }); return G(p, (g, [A, Z]) => { const c = (id) => { const r = g.pels[id].wrap.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; return { d: [c(Z)[0] - c(A)[0], c(Z)[1] - c(A)[1]], hover: g.fx.querySelectorAll('.hover').length, drag: g.el.querySelectorAll('.pc.drag').length }; }, [A, Z]); } });
    check(`㉗d ${tag}：拖的时候两片一起走、相对位置不变，底下亮两格`, mid.drag === 2 && mid.hover === 2 && near(mid.d, [cb[0] - ca[0], cb[1] - ca[1]], 1.5), JSON.stringify(mid));
    s = await picked();
    check(`㉗e ${tag}：松手：两片一起放进新的两格，算一步，选中放掉`, (await slots([A, Z])) === `${good.t},${good.u}` && s.hist === h0 + 1 && s.set === '' && s.cls === '', `${await slots([A, Z])} ${JSON.stringify(s)}`);
    await p.click('#undoBtn'); await waitStill(p);
    check(`㉗f ${tag}：撤销一次：两片一起回原处`, (await slots([A, Z])) === home);
    if (bad) {
      await press(ca); await tap(cb);
      const red = await swipe(ca, await slotC(p, bad.t)).then(() => G(p, (g) => g.fx.querySelectorAll('.nofit').length));
      await settled(p); s = await picked();
      check(`㉗g ${tag}：有一片压到固定片：整组回原处，不算一步，还选着`, red === 1 && (await slots([A, Z])) === home && s.hist === h0 && s.set === both, `${red} ${JSON.stringify(s)}`);
      await tap(await centerOf(p, F.fixed));
      check(`㉗h ${tag}：固定片选不进来`, (await picked()).set === both);
    } else { await press(ca); await tap(cb); }
    await tap([ca[0], 5]);
    check(`㉗i ${tag}：点空白处：放掉选中，片不动`, (await picked()).set === '' && (await slots([A, Z])) === home);
    await press(ca); await tap(cb);
    const hand = await G(p, (g) => { const r = g.el.getBoundingClientRect(); return [r.left + g.handArea.x + g.handArea.w / 2, r.top + g.handArea.y + g.handArea.h / 2]; });
    await swipe(cb, hand);
    check(`㉗j ${tag}：整组拖出板外：都退回手牌区，算一步`, (await slots([A, Z])) === ',' && (await picked()).hist === h0 + 1);
    await p.click('#undoBtn'); await waitStill(p);
    const solo = await swipe(ca, to, { wait: 560, mid: () => p.$$eval('.pc.drag', (e) => e.map((x) => x.dataset.id).join()) });
    // 只有这一片走：新格子和留在原处的那一片可能对不上，放进去了、或者退回原处都算对，要紧的是它确实被拿起来了、另一片没动。
    await settled(p);
    check(`㉗k ${tag}：按久了不松手接着拖：照样拖得动，别的片不跟着走`, solo === A && (await slots([Z])) === String(b));
    await p.click('#undoBtn'); await waitStill(p);
  }
  await ctx.close();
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

// ⑯ 第六章：大三角 1-3-5 加一个小球。小球颜色固定、点它不转（转了也看不出来）、放进尖朝下的格子也放得进（替它对齐）。
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第六章');
  await playChapter(p, ch6, '⑯', {
    each: async (Lv, i) => {
      const fill = await p.$eval('.pc[data-id="BALL"] .body', (e) => e.style.fill);
      if (!isBallColor(fill)) check(`⑯e 6-${Lv.letter}：小球是固定的颜色（#D37738）`, false, fill);
      if (i !== 0) return;
      check('⑯e 小球是固定的颜色（#D37738），不跟着随机配色', isBallColor(fill), fill);
      const others = await p.$$eval('.pc:not([data-id="BALL"]) .body', (els) => els.map((e) => e.style.fill));
      check('⑯f 别的片不发这个颜色', others.every((f) => !isBallColor(f)), others.join(' '));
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

}

if (THREE) {
/** 小球章：小球是固定的颜色、别的片不发这个颜色；i === 0 时再量点它不转、不算一步。id：小球那一片的片号（第九章的不叫 BALL）。 */
async function ballChecks(p, C, Lv, i, tag, id = 'BALL') {
  const fill = await p.$eval(`.pc[data-id="${id}"] .body`, (e) => e.style.fill);
  if (!isBallColor(fill)) check(`${tag}e ${C.number}-${Lv.letter}：小球是固定的颜色（#D37738）`, false, fill);
  if (i !== 0) return;
  const others = await p.$$eval(`.pc:not([data-id="${id}"]) .body`, (els) => els.map((e) => e.style.fill));
  check(`${tag}e 第 ${C.number} 章小球是固定的颜色（#D37738）、别的片不发这个颜色`, isBallColor(fill) && others.every((f) => !isBallColor(f)), fill);
  const b0 = await G(p, (g, id) => ({ A: g.pos[id].A, h: g.hist.length }), id);
  await tapPiece(p, id);
  const b1 = await G(p, (g, id) => ({ A: g.pos[id].A, h: g.hist.length }), id);
  check(`${tag}f 第 ${C.number} 章点小球：不转、不算一步`, b1.A === b0.A && b1.h === b0.h, JSON.stringify([b0, b1]));
}
/** 开局：板面几格、几边形、板在上手牌在下，手牌区里是除了固定片以外的每一片（4×4 带干扰片有 17 片）。 */
async function boardShape(p, C, Lv, tag, n, what) {
  const a0 = await p.evaluate(() => { const g = window.__jd.game; return { col: g.col, slots: g.slotPx.length, sides: g.slotPx.every((x) => x.vs.length === 4), hand: g.handIds.length }; });
  check(`${tag}g ${C.number}-${Lv.letter}：${what}、板在上手牌在下，手牌区 ${Lv.pieces.length - Lv.prefilled.length} 片`, !a0.col && a0.slots === n && a0.sides && a0.hand === Lv.pieces.length - Lv.prefilled.length, JSON.stringify(a0));
}
// ⑲ 第八章：方块 3×3 加一个小球
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第八章');
  await playChapter(p, ch8, '⑲', { each: async (Lv, i) => { await ballChecks(p, ch8, Lv, i, '⑲'); if (!i) await boardShape(p, ch8, Lv, '⑲', 9, '3×3 九个方格'); } });
  await ctx.close();
}
// ⑳ 第九章：方块 4×4
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第九章');
  await playChapter(p, ch9, '⑳', {
    each: async (Lv, i) => {
      if (Lv.pieces.some((x) => x.is_ball)) await ballChecks(p, ch9, Lv, i, '⑳'); // 有几关有一颗小球
      if (i) return;
      await boardShape(p, ch9, Lv, '⑳', 16, '4×4 十六个方格');
      const fills = (await p.$$eval('.pc .body', (els) => els.map((e) => e.style.fill)));
      check(`⑳h 9-A（${fills.length} 片）：一片一种颜色，没有同色的（站长 2026-12-31）`, fills.length >= 16 && new Set(fills).size === fills.length, fills.join());
    },
  });
  await ctx.close();
}
// ㉑ 第十章：方块 4×4 加小球
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第十章');
  await playChapter(p, ch10, '㉑', { each: async (Lv, i) => { await ballChecks(p, ch10, Lv, i, '㉑'); if (!i) await boardShape(p, ch10, Lv, '㉑', 16, '4×4 十六个方格'); } });
  await ctx.close();
}
// ㉒ 第十一章：十字形（每行 2-2-6-2-2）。板面的白底往里拐的那四个角，圆角要反着画（main.js drawBoard），不然鼓到板外面。
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第十一章');
  await playChapter(p, ch11, '㉒', {
    each: async (Lv, i) => {
      if (i) return;
      await boardShape(p, ch11, Lv, '㉒', 14, '十字形十四个方格');
      const sweeps = await p.$eval('.boardbg', (e) => (e.getAttribute('d').match(/A[^A-Z]*/g) || []).map((a) => a.trim().split(/[\s,]+/)[4]));
      check('㉒h 十字形的白底：12 个角，8 个往外拐的圆角、4 个往里拐的反着画', sweeps.length === 12 && sweeps.filter((x) => x === '1').length === 8 && sweeps.filter((x) => x === '0').length === 4, sweeps.join(''));
    },
  });
  await ctx.close();
}
// ㉓ 第十二章：十字形加小球
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '第十二章');
  await playChapter(p, ch12, '㉓', { each: async (Lv, i) => { await ballChecks(p, ch12, Lv, i, '㉓'); if (!i) await boardShape(p, ch12, Lv, '㉓', 14, '十字形十四个方格'); } });
  await ctx.close();
}
}

if (FOUR) {
// ㉕ 第十三章（正六边形）、第十四到十六章（两个小球）
for (const [C, n, what] of [[ch13, 6, '正六边形六个三角格'], [ch14, 9, '大三角九格'], [ch15, 9, '3×3 九个方格'], [ch16, 14, '十字形十四个方格']]) {
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), `第 ${C.number} 章`);
  const badC = [];
  const fillsOf = () => p.$$eval('.pc', (els) => els.map((e) => [e.dataset.id, e.querySelector('.body').style.fill]));
  const judge = (L, fs, how) => {
    const m = Object.fromEntries(fs), two = 'BALL2' in m;
    if (new Set(Object.values(m)).size !== fs.length || Object.values(m).some((v) => !v) || (two && (m.BALL !== 'rgb(255, 196, 0)' || m.BALL2 !== 'rgb(211, 47, 47)'))) badC.push(`${C.number}-${L.letter}${how}`);
  };
  await playChapter(p, C, `㉕${C.number}`, {
    each: async (Lv, i) => {
      judge(Lv, await fillsOf(), '');
      if (i) return;
      const a0 = await p.evaluate(() => { const g = window.__jd.game; return [g.col, g.slotPx.length, g.handIds.length].join(); });
      check(`㉕ ${C.number}-A：${what}、板在上手牌在下`, a0 === `false,${n},${Lv.pieces.length - Lv.prefilled.length}`, a0);
      if (C === ch13) return;
      await p.click('#pauseBtn'); await p.click('#pCb');
      judge(Lv, await fillsOf(), ' 色盲');
      await p.click('#pCb'); await p.click('#pResume');
      const A0 = await G(p, (g) => JSON.stringify([g.pos.BALL, g.pos.BALL2, g.hist.length]));
      await tapPiece(p, 'BALL'); await tapPiece(p, 'BALL2');
      check(`㉕ ${C.number}-A：点两个小球都不转、不算一步`, (await G(p, (g) => JSON.stringify([g.pos.BALL, g.pos.BALL2, g.hist.length]))) === A0);
      const bi = E.answerPlace(C, Lv).findIndex((c) => /^BALL/.test(c.piece)), other = E.answerPlace(C, Lv)[bi].piece === 'BALL' ? 'BALL2' : 'BALL';
      await dragTo(p, other, await slotC(p, bi));
      check(`㉕ ${C.number}-A：另一个颜色的小球放进同一格也行（两个可以互换）`, (await placeArr(p))[bi]?.piece === other);
      await p.click('#undoBtn'); await p.waitForTimeout(60);
    },
  });
  check(`㉕ 第 ${C.number} 章每关一片一种颜色${C === ch13 ? '' : '；两个小球一黄 #FFC400 一红 #D32F2F，开了色盲友善也不变'}`, badC.length === 0, badC.join(' '));
  await ctx.close();
}

// ㉖ 今日：把浏览器的钟和时区定死，看它照当地日期选题、零点换
{
  const at = async (tz, iso, ls = freshLS) => {
    const ctx = await ctxOf({ ...PHONE, timezoneId: tz }, ls);
    const p = watch(await ctx.newPage(), `今日 ${tz}`);
    await p.clock.install({ time: new Date(iso) });
    return [ctx, p];
  };
  const open = async (p) => { await p.goto(JD, { waitUntil: 'load' }); await p.waitForSelector('#todayBtn'); await p.click('#todayBtn'); };
  const ready = (p, date) => p.waitForFunction((k) => { const g = window.__jd.game; return !!(g && g.key === k && g.el.isConnected && !g.done); }, 'today-' + date, { timeout: 10000 });
  const title = (p) => G(p, (g) => g.lv.title + g.lv.pieces.map((q) => q.id + q.edges.map((e) => e.shape + (e.sign || '')).join('')).join());
  const sig = (d) => { const L = DAYS[d - 1].levels[0]; return L.title + L.pieces.map((q) => q.id + q.edges.map((e) => e.shape + (e.sign || '')).join('')).join(); };
  // 同一个时刻，巴黎还是 12-31、上海已经 1-1；一百六十天后回到第 1 天；钟比上线那天还早也有题
  const got = [];
  for (const [tz, iso, date, day] of [['Europe/Paris', '2026-12-31T17:00:00Z', '2026-12-31', 1], ['Asia/Shanghai', '2026-12-31T17:00:00Z', '2027-01-01', 2], ['America/New_York', '2027-03-15T03:30:00Z', '2027-03-14', 74], ['Europe/Paris', '2027-06-08T10:00:00Z', '2027-06-08', 160], ['Europe/Paris', '2027-06-09T10:00:00Z', '2027-06-09', 1], ['Europe/Paris', '2026-12-30T10:00:00Z', '2026-12-30', 160]]) {
    const [ctx, p] = await at(tz, iso);
    await open(p); await ready(p, date);
    got.push((await title(p)) === sig(day));
    await ctx.close();
  }
  check('㉖a 照浏览者当地日期选题（同一刻巴黎第 1 天、上海第 2 天），第 160 天之后回到第 1 天', got.every(Boolean), got.join());

  const [ctx, p] = await at('Europe/Paris', '2026-12-31T22:58:00Z'); // 当地 23:58
  await open(p); await ready(p, '2026-12-31');
  const tile = () => p.$eval('.lvbar', (e) => [e.querySelector('b').textContent, e.querySelector('.die text').textContent].join('/'));
  check('㉖b 上方小框是月 / 日（12 / 31）', (await tile()) === '12/31', await tile());
  const sol = E.answerPlace(DAYS[0], DAYS[0].levels[0]);
  await solveWith(p, sol);
  await p.clock.runFor(1000);
  check('㉖c 拼完过关；结算只有「重开 / 菜单」，没有「下一关」', await won(p) && (await p.$('#wNext')) === null);
  check('㉖c2 结算的骰子上是白字的几号', (await p.$eval('.ov.win .pips text', (e) => e.textContent + getComputedStyle(e).fill + getComputedStyle(e).animationName)) === '31rgb(255, 255, 255)none');
  await p.click('#wMenu');
  await p.waitForSelector('#todayBtn');
  const home = await p.evaluate(() => [location.hash.replace(/^#?\/?$/, '首页'), document.querySelector('#todayBtn').classList.contains('done'), Object.keys(JSON.parse(localStorage.getItem('jigdrop.v1')).done).join()].join('|'));
  check('㉖d 「菜单」回首页；今日打上勾，记录按日期存', home === '首页|true|today-2026-12-31', home);
  await p.click('#todayBtn');
  check('㉖e 今天过了再点：先弹记录', (await p.$('.ov.ask #aGo')) !== null && (await p.$eval('.acard .die text', (e) => e.textContent)) === '31');
  await p.click('#aBack');
  await p.clock.runFor(130e3);
  check('㉖f 首页开着过了零点：勾去掉', !(await p.$eval('#todayBtn', (e) => e.classList.contains('done'))));
  await p.click('#todayBtn'); await ready(p, '2027-01-01');
  check('㉖g 再点就是新的一天那一关', (await title(p)) === sig(2) && (await tile()) === '1/1', await tile());
  // 保存、再进来
  const L2 = DAYS[1].levels[0], a2 = E.answerPlace(DAYS[1], L2), i2 = a2.findIndex((c) => !L2.prefilled.some((f) => f.piece === c.piece));
  await putPiece(p, a2[i2].piece, i2, a2[i2].r);
  await p.click('#pauseBtn'); await p.click('#pSave');
  await p.waitForSelector('#todayBtn');
  await p.click('#todayBtn'); await ready(p, '2027-01-01');
  check('㉖h 保存回首页，再点「今日」接着那一盘', (await placeArr(p))[i2]?.piece === a2[i2].piece);
  // 第二天刷新留在昨天的网址上：换成今天，昨天的旧盘面清掉
  await p.clock.setSystemTime(new Date('2027-01-02T09:00:00Z'));
  await p.reload({ waitUntil: 'load' }); await ready(p, '2027-01-02');
  await p.click('#pauseBtn'); await p.click('#pSave'); await p.waitForSelector('#todayBtn');
  const saves = await p.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('jigdrop.v1')).saves).join());
  check('㉖i 隔天刷新昨天的网址：换成今天那一关，昨天的盘面清掉', (await p.$('.home')) !== null && saves === 'today-2027-01-02', saves);
  // 断网：说一句，留在首页
  await p.route('**/today/*.json', (r) => r.fulfill({ status: 503, body: '' })); // 首页会先取当天那一关（画板形），所以要在刷新之前断
  await p.reload({ waitUntil: 'load' }); await p.waitForSelector('#todayBtn');
  await p.click('#todayBtn'); await p.waitForSelector('.toast.show');
  check('㉖j 下载不了：提示一句、还在首页', (await p.$eval('.toast', (e) => e.textContent)) === '加载失败，请检查网络' && (await p.$('.home')) !== null);
  errs.splice(0, errs.length, ...errs.filter((e) => !/503/.test(e)));
  await ctx.close();

  // 旧版关卡存下的盘面不认，过关记录还在
  const [c2, q] = await at('Europe/Paris', '2026-12-31T12:00:00Z', { slides_lang: 'zhHans', 'jigdrop.v1': JSON.stringify({ settings: { tipRotate: true }, done: { '1-A': { best: 42000, last: 42000 } }, saves: { '1-B': { pos: Object.fromEntries(ch.levels[1].pieces.map((x) => [x.id, { slot: 0, A: 0 }])), elapsed: 5000 } } }) });
  await q.goto(JD + '#/p/1/B', { waitUntil: 'load' });
  await q.waitForFunction(() => window.__jd.game && window.__jd.game.key === '1-B');
  check('㉖k 换关卡之前存的盘面不认，过关记录留着（1-A 过了、1-B 能玩）', (await placeArr(q)).every((x) => !x) && (await G(q, (g) => g.now())) < 5000);
  await c2.close();
}
}

if (TWO || THREE || FOUR) {
// ⑭ ⑱ 量哪几章：第二份第 1–7 章，第三份第 8–12 章，第四份第 13–16 章和今日（十六种板面各取一天；全部 160 天：参数写 days）。
const LCHS = CHS.filter((C) => (TWO && C.number <= 7) || (THREE && C.number >= 8 && C.number <= 12) || (FOUR && C.number >= 13));
const pageOf = (C, Lv) => (C.number === '今日' ? `today/${new Date(Date.parse(MAN.today.start) + (Lv.letter - 1) * 864e5).toISOString().slice(0, 10)}` : `${C.number}/${Lv.letter}`);
const gotoLv = async (p, C, Lv) => { const [n, l] = pageOf(C, Lv).split('/'); await p.goto(JD + `?dev=1#/p/${n}/${l}`, { waitUntil: 'load' }); await inLevel(p, l, n); };
if (FOUR) { const seen = new Set(); LCHS.push(...DAYS.filter((C) => { const L = C.levels[0], k = L.board.kind + L.pieces.filter((x) => x.is_ball).length; return process.argv[4] === 'days' || !(seen.has(k) || !seen.add(k)); })); }
const LTAG = `第 ${LCHS[0].number}–${LCHS.filter((C) => C.number > 0).at(-1).number} 章${FOUR ? '和今日' : ''} ${LCHS.reduce((s, C) => s + C.levels.length, 0)} 关`;
// ⑭ 每一关：一开局头一个放的是最后那一格的片（不是直边片），放得进。和 ⑬ 一起守着「第一片放哪一片都行」。
{
  const ctx = await ctxOf(PHONE, freshLS);
  const p = watch(await ctx.newPage(), '先放哪一片都行');
  const bad = [];
  for (const C of LCHS) for (const Lv of C.levels) {
    await gotoLv(p, C, Lv); // 只换 # 后面：同一页里 route() 换一关
    const ans = E.answerPlace(C, Lv);
    const fixed = await G(p, (g) => [...g.fixed]);
    let k = ans.length - 1;
    while (k > 0 && fixed.includes(ans[k].piece)) k--;
    if (!(await putPiece(p, ans[k].piece, k, ans[k].r))) bad.push(`${C.number}-${Lv.letter}`);
  }
  check(`⑭ ${LTAG}：头一个放最后那一格的片（不先放直边片）都放得进`, bad.length === 0, bad.join(' '));
  await ctx.close();
}

// ⑱ 每一关 × 两种屏幕：开局手牌区里每片（连干扰片）整片都在手牌区里、互不相碰；拼好之后连凸起都在屏幕里、在暂停键下面、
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
    for (const C of LCHS) for (const Lv of C.levels) {
      const tag = `${C.number}-${Lv.letter}`;
      await gotoLv(p, C, Lv);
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
      // 格子的边长（三角 = 边长；方块 = 边长）：太小手指点不中。十字形一行 6 格、两头还有凸起，402 宽的屏幕上连凸起放下最多
      // 394 / 6.84 ≈ 58，到不了 70——那几关要的是「宽度上已经放到最大」（layout() 里 (W − 2·4) / reachBox 的宽）。360 × 640 那种矮屏上
      // 十字形先碰到高度（5 行），每格 47：那几关的下限放到 44（苹果《人机界面指南》建议的最小点按尺寸 44 pt），不为它改别的章的布局。
      const side = await G(p, (g) => { const v = g.slotPx[0].vs; return Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]); });
      const ex = E.reachBox(Lv.board, Lv.pieces), wideMax = (394 * (w / 402)) / (ex.x1 - ex.x0);
      const need = Math.min(w < 380 ? (Lv.board.bbox.w >= 6 ? 44 : 50) : 70, wideMax);
      minSide = Math.min(minSide, side);
      if (side < need - 0.5) tiny.push(`${tag}:${Math.round(side)}`);
    }
    check(`⑱a ${w}×${h}：${LTAG}开局，手牌区里每片（连干扰片）整片在手牌区里、互不相碰，手牌区在屏幕里`, handBad.length === 0, handBad.slice(0, 6).join(' / '));
    check(`⑱b ${w}×${h}：${LTAG}拼好，连凸起都在屏幕里、暂停键下面、两颗键上面（一列那两章在手牌区左边）`, boardBad.length === 0, boardBad.slice(0, 4).join(' / '));
    check(`⑱c ${w}×${h}：${LTAG}格子边长 ≥ ${w < 380 ? 50 : 70}；十字形一行 6 格放不下，${w < 380 ? '≥ 44' : '放到宽度允许的最大'}（最小 ${Math.round(minSide)}）`, tiny.length === 0, tiny.join(' '));
    await ctx.close();
  }
}
}

check('⑨ 控制台没有报错', errs.length === 0, errs.slice(0, 5).join(' / '));
await browser.close();
console.log(fail ? `\n${fail} 项没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
