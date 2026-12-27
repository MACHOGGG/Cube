/**
 * JigDrop（暂名）引擎：纯计算，不碰 DOM。
 *
 * 浏览器里 main.js 用它，门（scripts/check-jigdrop.mjs）在 node 里直接 import 它——所以这个文件里不许出现
 * document / window / localStorage。以后打包成 App 也原样搬过去。
 *
 * 数据约定照《第一章_三角4片_制作说明》（chapters/chapter1.json 原样拷进来，一个字没改）：
 *   · 板面 = 一组「格子多边形」：顶点按顺时针（数据里 y 轴向上），每条边记着它挨着哪一格的哪一条边（外边是 null）。
 *   · 片 = 按顺时针排列的边，每条边 {shape, sign}。
 *   · rotation = r：格子的第 i 条边放的是片的第 (i + r) mod n 条边。
 *   · 形状怎么画：shape_drawing.shapes 里每种形状在「单位边」上的多边形（u 沿边 0→1，v 指向片外），画到片上缩放 scale（0.5）。
 *
 * 契合规则只写在 mates() 一处。规则的「种类」不按形状编号写死，而是看数据里这个形状给的是哪一种画法：
 *   · 有 tab_profile          → 凸凹配对：同一种形状、一凸一凹才契合；
 *   · 有 outward_lobe（自配） → 只和同一种形状契合（S 形、斜阶）；
 *   · 两样都没有              → 平的（直边）：不和任何边契合，所以只能朝外。
 * 以后加一种新形状，只要在章节数据里给出它的画法，不用改这里。
 *
 * 坐标：引擎内部一律用屏幕坐标（y 向下），读数据时把 y 翻过来。顺时针的多边形翻过来在屏幕上看仍是顺时针。
 */

export const EPS = 1e-6;

/* ── 小工具 ─────────────────────────────────────────────────────────────── */

export function centroid(vs) {
  // 多边形面积重心（三角形就是三个顶点的平均）。
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < vs.length; i++) {
    const [x0, y0] = vs[i];
    const [x1, y1] = vs[(i + 1) % vs.length];
    const f = x0 * y1 - x1 * y0;
    a += f; cx += (x0 + x1) * f; cy += (y0 + y1) * f;
  }
  if (Math.abs(a) < EPS) return [vs.reduce((s, p) => s + p[0], 0) / vs.length, vs.reduce((s, p) => s + p[1], 0) / vs.length];
  return [cx / (3 * a), cy / (3 * a)];
}

const deg = (rad) => (rad * 180) / Math.PI;
const rad = (d) => (d * Math.PI) / 180;
/** 把角度归到 (-180, 180]。 */
export function normAngle(a) {
  let x = ((a % 360) + 360) % 360;
  if (x > 180) x -= 360;
  return x;
}
export function rotatePt([x, y], angleDeg) {
  // 屏幕坐标（y 向下）里，正角度 = 看上去顺时针，和 CSS 的 rotate() 同一个方向。
  const c = Math.cos(rad(angleDeg)), s = Math.sin(rad(angleDeg));
  return [x * c - y * s, x * s + y * c];
}
export function pointInPolygon([x, y], vs) {
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const [xi, yi] = vs[i], [xj, yj] = vs[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];

/* ── 形状 ───────────────────────────────────────────────────────────────── */

/**
 * 从一个闭合的轮廓多边形里取出「真正凸出 / 凹进去的那一段」，从 u 小的一端走到 u 大的一端。
 * 数据里的多边形都是「沿着曲线走一遍、再沿底边回到起点」，有的还在底边上多一两个点（S 形的 0.5083），
 * 所以不能按下标切：找 v ≠ 0 的最长那一串，两头各接上它旁边那个 v = 0 的点。
 */
export function curveOf(poly) {
  const pts = poly.slice();
  if (pts.length > 1) {
    const a = pts[0], b = pts[pts.length - 1];
    if (Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS) pts.pop();
  }
  const n = pts.length;
  const off = (i) => Math.abs(pts[((i % n) + n) % n][1]) > EPS;
  let best = null;
  for (let i = 0; i < n; i++) {
    if (!off(i) || off(i - 1)) continue; // i 是一串 v≠0 的开头
    let j = i;
    while (off(j + 1) && j - i < n) j++;
    if (!best || j - i > best[1] - best[0]) best = [i, j];
  }
  if (!best) return [];
  const out = [];
  for (let k = best[0] - 1; k <= best[1] + 1; k++) out.push(pts[((k % n) + n) % n].slice());
  if (out[0][0] > out[out.length - 1][0]) out.reverse();
  // 去掉连续重复的点（数据里偶尔有）。
  return out.filter((p, i) => i === 0 || Math.abs(p[0] - out[i - 1][0]) > EPS || Math.abs(p[1] - out[i - 1][1]) > EPS);
}

/** 章节数据里的 shape_drawing → { 编号: {kind, name, curve} }，kind 是 pair / self / flat。 */
export function buildShapes(drawing) {
  const out = {};
  for (const [k, s] of Object.entries(drawing.shapes || {})) {
    if (s.tab_profile) out[k] = { kind: 'pair', name: s.name, curve: curveOf(s.tab_profile) };
    else if (s.outward_lobe && s.inward_lobe) {
      const a = curveOf(s.outward_lobe), b = curveOf(s.inward_lobe);
      out[k] = { kind: 'self', name: s.name, curve: a.concat(b.slice(1)) };
    } else out[k] = { kind: 'flat', name: s.name, curve: [] };
  }
  return out;
}

const isIn = (sign) => sign === '凹' || sign === 'in' || sign === '-';
const isOut = (sign) => sign === '凸' || sign === 'out' || sign === '+';

/** 契合规则：全游戏只有这一处。 */
export function mates(shapes, a, b) {
  if (!a || !b || String(a.shape) !== String(b.shape)) return false;
  const sh = shapes[a.shape];
  if (!sh || sh.kind === 'flat') return false;
  if (sh.kind === 'self') return true;
  return (isIn(a.sign) && isOut(b.sign)) || (isOut(a.sign) && isIn(b.sign));
}
export const isFlat = (shapes, e) => !shapes[e.shape] || shapes[e.shape].kind === 'flat';

/** 一条边在「单位边」坐标里的轮廓点（不含两端点）：已经按 scale 缩放、凹的已经翻到里面。 */
export function edgeCurve(shapes, edge, scale) {
  const sh = shapes[edge.shape];
  if (!sh || sh.kind === 'flat') return [];
  const sg = sh.kind === 'pair' && isIn(edge.sign) ? -1 : 1;
  return sh.curve.map(([u, v]) => [0.5 + (u - 0.5) * scale, v * scale * sg]);
}

/** 沿 P→Q 这条边画一条边：返回 P 之后、到 Q 为止（含 Q）的点。v 的单位是这条边的长度，正向朝多边形外。 */
export function edgePoints(P, Q, curve) {
  const dx = Q[0] - P[0], dy = Q[1] - P[1];
  // 顺时针多边形（屏幕坐标）的外法向 × 边长 = (dy, -dx)。
  const out = curve.map(([u, v]) => [P[0] + u * dx + v * dy, P[1] + u * dy - v * dx]);
  out.push([Q[0], Q[1]]);
  return out;
}

/** 片放在多边形 vs 上、旋转 r 时的整片轮廓。 */
export function pieceOutline(shapes, vs, edges, r, scale) {
  const n = vs.length, pts = [];
  for (let i = 0; i < n; i++) {
    const P = vs[i], Q = vs[(i + 1) % n];
    if (i === 0) pts.push([P[0], P[1]]);
    const e = edges[(i + r) % n];
    pts.push(...edgePoints(P, Q, edgeCurve(shapes, e, scale)));
  }
  pts.pop(); // 最后一个点 = 起点
  return pts;
}

/* ── 板面 ───────────────────────────────────────────────────────────────── */

export function buildBoard(raw) {
  const slots = raw.slots.map((s) => {
    const vs = s.vertices_clockwise.map(([x, y]) => [x, -y]);
    return {
      id: s.id,
      orientation: s.orientation || null,
      n: vs.length,
      vs,
      c: centroid(vs),
      nb: s.edges.map((e) => (e.neighbor ? { slot: e.neighbor.slot, edge: e.neighbor.edge } : null)),
    };
  });
  const index = Object.fromEntries(slots.map((s, i) => [s.id, i]));
  for (const s of slots) s.nb = s.nb.map((x) => (x ? { slot: index[x.slot], edge: x.edge } : null));
  // 接缝：每对相邻的边只记一次。
  const seams = [];
  slots.forEach((s, i) => s.nb.forEach((x, e) => { if (x && (x.slot > i || (x.slot === i && x.edge > e))) seams.push({ a: [i, e], b: [x.slot, x.edge] }); }));
  const xs = slots.flatMap((s) => s.vs.map((p) => p[0])), ys = slots.flatMap((s) => s.vs.map((p) => p[1]));
  const bbox = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  return { slots, index, seams, bbox, outline: outerOutline(slots) };
}

/** 板面最外一圈（所有外边首尾接起来），去掉共线的点。用来画白色的板面底。 */
export function outerOutline(slots) {
  const key = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
  const segs = [];
  slots.forEach((s) => s.nb.forEach((x, e) => { if (!x) segs.push([s.vs[e], s.vs[(e + 1) % s.n]]); }));
  if (!segs.length) return [];
  const from = new Map(segs.map((sg) => [key(sg[0]), sg]));
  const loop = [segs[0][0]];
  let cur = segs[0];
  for (let guard = 0; guard < segs.length; guard++) {
    const nx = from.get(key(cur[1]));
    if (!nx || nx === segs[0]) break;
    loop.push(nx[0]);
    cur = nx;
  }
  // 去共线点
  return loop.filter((p, i) => {
    const a = loop[(i - 1 + loop.length) % loop.length], b = loop[(i + 1) % loop.length];
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-4;
  });
}

/* ── 片的标准摆法、角度 ─────────────────────────────────────────────────── */

/**
 * 每种边数的片在手牌区里的「标准形」：取板面上第一个不是朝下的、边数相同的格子，挪到重心在原点。
 * 三角形就是尖朝上（edge0 = 左斜边、edge1 = 右斜边、edge2 = 底边，和数据里说的一样）。
 */
export function canonicalPolygons(board) {
  const out = {};
  for (const s of board.slots) {
    if (out[s.n] && s.orientation === 'down') continue;
    if (!out[s.n] || (out[s.n].fromDown && s.orientation !== 'down')) {
      out[s.n] = { vs: s.vs.map((p) => [p[0] - s.c[0], p[1] - s.c[1]]), fromDown: s.orientation === 'down' };
    }
  }
  return Object.fromEntries(Object.entries(out).map(([n, v]) => [n, v.vs]));
}

const edgeMidAngle = (vs, i, c = [0, 0]) => {
  const m = mid(vs[i], vs[(i + 1) % vs.length]);
  return deg(Math.atan2(m[1] - c[1], m[0] - c[0]));
};

/** 片转多少度（顺时针为正）放进这一格、旋转值才是 r：把标准形的第 r 条边转到格子的第 0 条边上。 */
export function slotAngle(board, canon, slotIdx, r) {
  const s = board.slots[slotIdx];
  return normAngle(edgeMidAngle(s.vs, 0, s.c) - edgeMidAngle(canon[s.n], r));
}

/** 片现在转着 A 度、放在这一格里，旋转值 r 是几（取最接近的那个）。 */
export function rFromAngle(board, canon, slotIdx, A) {
  const n = board.slots[slotIdx].n;
  let best = 0, bd = Infinity;
  for (let r = 0; r < n; r++) {
    const d = Math.abs(normAngle(A - slotAngle(board, canon, slotIdx, r)));
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}

/**
 * 片从手牌区（0°）进到这一格时整体先转多少度。能不转就不转（朝上的三角、方格都是 0°）；三角片放进朝下的格子，
 * 照制作说明「整体转 180°」——在转得到的几个角度里取最接近 180° 的那个。
 */
export function slotBase(board, canon, slotIdx) {
  const n = board.slots[slotIdx].n;
  const opts = Array.from({ length: n }, (_, r) => slotAngle(board, canon, slotIdx, r));
  if (opts.some((a) => Math.abs(normAngle(a)) < 0.5)) return 0;
  return opts.reduce((b, a) => (Math.abs(Math.abs(normAngle(a)) - 180) < Math.abs(Math.abs(normAngle(b)) - 180) ? a : b));
}

/** 把一个角度对齐到最近的「合法角度」（候选角度 + 360°的整数倍），保持连续、不往回转。 */
export function snapAngle(A, candidates) {
  let best = A, bd = Infinity;
  for (const c of candidates) {
    const k = Math.round((A - c) / 360);
    const v = c + 360 * k;
    if (Math.abs(v - A) < bd) { bd = Math.abs(v - A); best = v; }
  }
  return best;
}

/* ── 一关的状态：判定、求解、提示 ───────────────────────────────────────── */

/**
 * 一章 → 引擎用的上下文。levels 里每一关：pieces（id、颜色、边、是不是干扰片）、prefilled、answer、hint_order……
 */
export function buildChapter(data) {
  const board = buildBoard(data.board);
  const shapes = buildShapes(data.shape_drawing || { shapes: {} });
  const scale = (data.shape_drawing && data.shape_drawing.scale) || 0.5;
  const canon = canonicalPolygons(board);
  const levels = data.levels.map((L, i) => ({
    ...L,
    letter: String.fromCharCode(65 + i),
    pieceIndex: Object.fromEntries(L.pieces.map((p, k) => [p.id, k])),
  }));
  return { number: data.chapter, name: data.name, board, shapes, scale, canon, levels };
}

/** place：长度 = 格子数，每格 null 或 {piece, r}。 */
export function seamStatus(ch, level, place) {
  const res = [];
  for (const sm of ch.board.seams) {
    const A = place[sm.a[0]], B = place[sm.b[0]];
    if (!A || !B) continue;
    const ea = edgeOf(ch, level, A, sm.a[0], sm.a[1]);
    const eb = edgeOf(ch, level, B, sm.b[0], sm.b[1]);
    res.push({ ...sm, ok: mates(ch.shapes, ea, eb) });
  }
  return res;
}
export function edgeOf(ch, level, cell, slotIdx, slotEdge) {
  const p = level.pieces[level.pieceIndex[cell.piece]];
  const n = ch.board.slots[slotIdx].n;
  return p.edges[(slotEdge + cell.r) % n];
}
export function isComplete(ch, level, place) {
  if (place.some((c) => !c)) return false;
  return seamStatus(ch, level, place).every((s) => s.ok);
}

/** 全部解（按规则搜，不看答案）。fixed：预填的格子必须是那样。最多搜到 limit 个就停。 */
export function solve(ch, level, { fixed = level.prefilled || [], limit = 1000 } = {}) {
  const slots = ch.board.slots, N = slots.length;
  const place = Array(N).fill(null), used = new Set(), sols = [];
  for (const f of fixed) { place[ch.board.index[f.slot]] = { piece: f.piece, r: f.rotation }; used.add(f.piece); }
  const order = slots.map((_, i) => i).filter((i) => !place[i]);
  const fits = (i) => slots[i].nb.every((x, e) => {
    if (!x) return true;
    const o = place[x.slot];
    if (!o) return true;
    return mates(ch.shapes, edgeOf(ch, level, place[i], i, e), edgeOf(ch, level, o, x.slot, x.edge));
  });
  (function go(k) {
    if (sols.length >= limit) return;
    if (k === order.length) { sols.push(place.map((c) => ({ ...c }))); return; }
    const i = order[k];
    for (const p of level.pieces) {
      if (used.has(p.id) || p.edges.length !== slots[i].n) continue;
      used.add(p.id);
      for (let r = 0; r < slots[i].n; r++) {
        place[i] = { piece: p.id, r };
        if (fits(i)) go(k + 1);
      }
      place[i] = null;
      used.delete(p.id);
    }
  })(0);
  return sols;
}

/** 数据里的标准答案 → place。 */
export function answerPlace(ch, level) {
  const place = Array(ch.board.slots.length).fill(null);
  for (const a of level.answer || []) place[ch.board.index[a.slot]] = { piece: a.piece, r: a.rotation };
  return place;
}

/**
 * 提示：先找「和现在盘面最一致」的那个解（每关有 3 个：答案和它整体转 120°、240°；一样一致时取数据里的标准答案），
 *   · 盘面上有和这个解不一样的片（放错格、或者转错了）→ 指出这些片；
 *   · 都没放错 → 按 hint_order 找下一个还空着的格子（整体转过的解，hint_order 跟着转），指出那一格放哪一片、怎么转。
 */
export function hint(ch, level, place, sols) {
  if (!sols.length) return null;
  const ans = answerPlace(ch, level);
  const same = (a, b) => a && b && a.piece === b.piece && a.r === b.r;
  const isAns = (s) => s.every((c, i) => same(c, ans[i]));
  let best = null, bs = -1;
  for (const s of sols) {
    const sc = place.reduce((n, c, i) => n + (same(c, s[i]) ? 1 : 0), 0) + (isAns(s) ? 0.5 : 0);
    if (sc > bs) { bs = sc; best = s; }
  }
  const fixed = new Set((level.prefilled || []).map((f) => f.piece));
  const wrong = [];
  place.forEach((c, i) => { if (c && !fixed.has(c.piece) && !same(c, best[i])) wrong.push({ piece: c.piece, slot: i }); });
  if (wrong.length) return { type: 'wrong', wrong, solution: best };
  // 标准答案里第 s 格那一片，在 best 里落在哪一格：hint_order 照这个换过去。
  const where = Object.fromEntries(best.map((c, i) => [c.piece, i]));
  const order = (level.hint_order || ch.board.slots.map((s) => s.id))
    .map((id) => ans[ch.board.index[id]])
    .filter(Boolean)
    .map((c) => where[c.piece]);
  for (const i of order.concat(best.map((_, i) => i))) {
    if (!place[i]) return { type: 'next', slot: i, piece: best[i].piece, r: best[i].r, solution: best };
  }
  return null;
}

/**
 * 板面整体旋转的对称：返回若干个「格子置换」（转 360/k 度后第 i 格落到第 perm[i] 格、边号整体加 shift）。
 * 门用它验证「另外两个解正是答案整体转了 120°、240°」。
 */
export function boardRotations(board) {
  const c = centroid(board.outline.length ? board.outline : board.slots.flatMap((s) => s.vs));
  const out = [];
  for (const step of [60, 72, 90, 120, 180]) {
    for (let a = step; a < 360; a += step) {
      const perm = board.slots.map((s) => {
        const p = rotatePt([s.c[0] - c[0], s.c[1] - c[1]], a);
        const j = board.slots.findIndex((t) => Math.hypot(t.c[0] - c[0] - p[0], t.c[1] - c[1] - p[1]) < 1e-3 && t.n === s.n);
        return j;
      });
      if (perm.every((j) => j >= 0) && new Set(perm).size === perm.length) out.push({ angle: a, perm });
    }
  }
  const seen = new Set();
  return out.filter((r) => (seen.has(r.angle) ? false : (seen.add(r.angle), true)));
}
