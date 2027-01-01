/**
 * JigDrop（暂名）引擎：纯计算，不碰 DOM。
 *
 * 浏览器里 main.js 用它，门（scripts/check-jigdrop.mjs）在 node 里直接 import 它——所以这个文件里不许出现
 * document / window / localStorage。以后打包成 App 也原样搬过去。
 *
 * 数据约定照第 2 版关卡数据（站长 12-29 交来的《JigDrop_关卡设计_v2》，chapters/chapterN.json 原样拷进来，一个字没改）：
 *   · 板面 = 一组「格子多边形」：顶点按顺时针（数据里 y 轴向上），每条边记着它挨着哪一格的哪一条边（外边是 null）。
 *     板面写在每一关里（level.board）——一列的两章（第二、四章）每关长度不同。
 *   · 片 = 按顺时针排列的边，每条边 {shape, sign}；另带 outline：片「尖朝上 / 正放」时的完整轮廓（边长 = 1）。
 *     片的边号照数据的 piece_edge_order：三角 edge0 左斜边、edge1 右斜边、edge2 底边；方块 edge0 上、1 右、2 下、3 左（BASE_POLY）。
 *   · rotation = r：格子的第 i 条边放的是片的第 (i + r) mod n 条边。
 *   · 形状怎么画：第 2 版不再给一张「每种形状画成什么样」的表，每片自己带整片轮廓。所以把轮廓在片的几个顶点处切开，
 *     切成一条条边（splitOutline），每条边记在「单位边」坐标里（u 沿边 0→1，v 指向片外）——画片、描红线、量凸起都用它。
 *   · 第 2 版起板上不再标起点边（原来的 start_edges）：直边和任何边都不契合，所以只能朝板面外侧——放哪、朝哪由玩家推。
 *
 * 契合规则只写在 mates() 一处。规则的「种类」不按形状编号写死，而是看数据（classify）：
 *   · sign 是凸 / 凹          → 凸凹配对：同一种形状、一凸一凹才契合；
 *   · 没有 sign、边是弯的     → 自配：只和同一种形状契合（S 形）；
 *   · 没有 sign、边是直的     → 直边：不和任何边契合，所以只能朝外。
 * 以后加一种新形状，只要数据里给出它的轮廓，不用改这里。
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

const SQ3 = Math.sqrt(3) / 2;
/**
 * 片「尖朝上 / 正放」时的那个多边形（数据坐标，y 向上），第 k 个顶点到第 k+1 个顶点就是片的第 k 条边——照数据的 piece_edge_order：
 * 三角「edge0 = 左斜边，edge1 = 右斜边，edge2 = 底边（尖朝上时，顺时针）」；方块「edge0 上、edge1 右、edge2 下、edge3 左（顺时针）」。
 * 数据里每片的 outline 就是在这个多边形上画的（门 ①c 量：每片的轮廓都按顺序经过这几个顶点）。
 */
export const BASE_POLY = { 3: [[0, 0], [0.5, SQ3], [1, 0]], 4: [[0, 1], [1, 1], [1, 0], [0, 0]] };

/**
 * 一片的整片轮廓 → 每条边一段（单位边坐标：u 沿边 0→1，v 是离开边的距离、朝片外为正，单位是边长；两个端点不算在里面）。
 * 轮廓不一定从顶点开始（凹口那一片常从凹口中间开始），所以先找每个顶点在轮廓里是第几个点，再按顶点切。
 * 顶点认 0.02 条边长以内最近的那个点：挨着圆弧凹的那个角，数据把尖削掉了 0.0087（第六章小球四周那几片，v2 修改报告
 * 「尖角不会过细」）——切的时候那一点当成顶点本身，画出来差不到一个像素。
 * 削掉的角（第 9–12 章，12-29）：S 形边挨着圆弧凹的那个角，两条曲线在离顶点 0.117 条边长的地方交叉，数据在交点处拐过去，
 * 轮廓不经过顶点（交点外面那一小块不是这一片的；数据就是这么给的，原样照画）。0.02 以内
 * 找不到点时，在 CUT_TOL 以内找最近的那一点当这个角：前一条边的曲线最后一点就是它（curve.cutEnd），后一条边记下它
 * （curve.cutStart，画单条边时从这里起笔），画整片时那个顶点不补回去——补回去就是一根尖刺。CUT_TOL 以内也找不到才抛错。
 * 找不到顶点、或者顶点的次序不对就抛错——那是数据和 piece_edge_order 对不上，画出来一定是错的，不能静默。
 */
export const VERTEX_TOL = 0.02;
export const CUT_TOL = 0.15;
export function splitOutline(outline, n) {
  const base = BASE_POLY[n];
  if (!base) throw new Error(`splitOutline：不认识 ${n} 条边的片`);
  const pts = outline.map(([x, y]) => [x, -y]);
  if (pts.length > 1 && Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 1e-6) pts.pop();
  const vs = base.map(([x, y]) => [x, -y]);
  const cut = vs.map(() => false);
  const at = vs.map((v, k) => {
    let best = -1, bd = CUT_TOL;
    pts.forEach((q, i) => { const d = Math.hypot(q[0] - v[0], q[1] - v[1]); if (d < bd) { bd = d; best = i; } });
    cut[k] = best >= 0 && bd >= VERTEX_TOL;
    return best;
  });
  if (at.some((i) => i < 0)) throw new Error('splitOutline：轮廓没经过片的某个顶点');
  const m = pts.length;
  const steps = at.map((a, k) => (at[(k + 1) % n] - a + m) % m);
  if (steps.reduce((x, y) => x + y, 0) !== m) throw new Error('splitOutline：顶点在轮廓里的次序不对（不是顺时针？）');
  return vs.map((P, k) => {
    const Q = vs[(k + 1) % n], dx = Q[0] - P[0], dy = Q[1] - P[1], L2 = dx * dx + dy * dy;
    // edgePoints 的反算：X = P + u·(dx, dy) + v·(dy, −dx)。
    const uv = ([x, y]) => [((x - P[0]) * dx + (y - P[1]) * dy) / L2, ((x - P[0]) * dy - (y - P[1]) * dx) / L2];
    const out = [];
    const endCut = cut[(k + 1) % n];
    for (let s = 1; s < steps[k] + (endCut ? 1 : 0); s++) {
      const [u, v] = uv(pts[(at[k] + s) % m]);
      if (out.length && Math.abs(out[out.length - 1][0] - u) < 1e-9 && Math.abs(out[out.length - 1][1] - v) < 1e-9) continue;
      out.push([u, v]);
    }
    if (endCut) out.cutEnd = true;
    if (cut[k]) out.cutStart = uv(pts[at[k]]);
    return out;
  });
}

/** 一条边的种类：pair（凸凹配对）/ self（自配，S 形）/ flat（直边）。看 sign 和它的轮廓弯不弯（见文件开头）。 */
export function classify(edge, curve) {
  if (isIn(edge.sign) || isOut(edge.sign)) return 'pair';
  return curve.some(([, v]) => Math.abs(v) > 1e-4) ? 'self' : 'flat';
}

function isIn(sign) { return sign === '凹' || sign === 'in' || sign === '-'; }
function isOut(sign) { return sign === '凸' || sign === 'out' || sign === '+'; }

/** 契合规则：全游戏只有这一处。直边和谁都不契合，所以它压在接缝上就是对不上——「直边只能朝外」不用另写一条。 */
export function mates(shapes, a, b) {
  if (!a || !b || String(a.shape) !== String(b.shape)) return false;
  const sh = shapes[a.shape];
  if (!sh || sh.kind === 'flat') return false;
  if (sh.kind === 'self') return true;
  return (isIn(a.sign) && isOut(b.sign)) || (isOut(a.sign) && isIn(b.sign));
}
export const isFlat = (shapes, e) => !shapes[e.shape] || shapes[e.shape].kind === 'flat';

/** 一条边在「单位边」坐标里的轮廓点（不含两端点；凹的已经在里面）：buildChapter 从这一片的整片轮廓里切出来的。 */
export function edgeCurve(edge) {
  return edge.curve || [];
}

/** 沿 P→Q 这条边画一条边：返回 P 之后、到 Q 为止（含 Q）的点。v 的单位是这条边的长度，正向朝多边形外。 */
export function edgePoints(P, Q, curve) {
  const dx = Q[0] - P[0], dy = Q[1] - P[1];
  // 顺时针多边形（屏幕坐标）的外法向 × 边长 = (dy, -dx)。
  const out = curve.map(([u, v]) => [P[0] + u * dx + v * dy, P[1] + u * dy - v * dx]);
  if (!curve.cutEnd) out.push([Q[0], Q[1]]); // 削掉的角：曲线最后一点就是那个角，不补顶点
  return out;
}
/** 单独一条边从头到尾（描红线用）：起点是 P，起点那个角削掉了就从交点起笔。 */
export function edgePath(P, Q, curve) {
  const head = curve.cutStart ? edgePoints(P, Q, Object.assign([curve.cutStart], { cutEnd: true })) : [[P[0], P[1]]];
  return [...head, ...edgePoints(P, Q, curve)];
}

/** 片放在多边形 vs 上、旋转 r 时的整片轮廓。 */
export function pieceOutline(vs, edges, r) {
  const n = vs.length, pts = [];
  for (let i = 0; i < n; i++) {
    const P = vs[i], Q = vs[(i + 1) % n];
    const e = edges[(i + r) % n];
    if (i === 0 && !edgeCurve(e).cutStart) pts.push([P[0], P[1]]);
    pts.push(...edgePoints(P, Q, edgeCurve(e)));
  }
  // 最后一个点 = 起点（起点那个角削掉了的话两头都没补顶点，不用去掉）
  if (!edgeCurve(edges[(n - 1 + r) % n]).cutEnd) pts.pop();
  return pts;
}

/* ── 板面 ───────────────────────────────────────────────────────────────── */

export function buildBoard(raw) {
  const slots = raw.slots.map((s) => {
    const vs = s.vertices_clockwise.map(([x, y]) => [x, -y]);
    return {
      id: s.id,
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

/**
 * 板面连同「片的凸起最远能伸到哪」的外框（板面坐标）：每条外边上，把这一关每一片每一条边凸出去的那些点都摆一遍，取外框。
 * 比「这一关所有片摆在答案位置的轮廓」（v2 修改说明第五节第 2 条）只大不小：放错的片、干扰片的凸起也算在里面。
 * 方块那几章的凸起深到 0.4 条边长左右，而且正好从板子左右两条竖边伸出去——不算它，片会伸出屏幕、压到两颗键（main.js layout()）。
 */
export function reachBox(board, pieces) {
  const pts = board.slots.flatMap((s) => s.vs);
  const bumps = pieces.flatMap((p) => p.edges.flatMap((e) => edgeCurve(e).filter(([, v]) => v > 0)));
  for (const s of board.slots) s.nb.forEach((x, e) => { if (!x) pts.push(...edgePoints(s.vs[e], s.vs[(e + 1) % s.n], bumps)); });
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}

/* ── 片的标准摆法、角度 ─────────────────────────────────────────────────── */

/**
 * 每种边数的片在手牌区里的「标准形」：BASE_POLY（片尖朝上 / 正放、边号照 piece_edge_order），挪到重心在原点。转 0° 的片
 * 就是数据里画的那个样子；放进哪一格要转多少度由 slotAngle 算，和板面上格子朝哪边无关。
 * （第 1 版拿板面上第一个尖朝上的格子当标准形，靠数据里的 orientation 认朝向；第 2 版数据不再写 orientation，板面也不一定有
 * 尖朝上的格子——一列的三角朝左右。）
 */
export function canonicalPolygons() {
  const out = {};
  for (const [n, poly] of Object.entries(BASE_POLY)) {
    const vs = poly.map(([x, y]) => [x, -y]);
    const c = centroid(vs);
    out[n] = vs.map((p) => [p[0] - c[0], p[1] - c[1]]);
  }
  return out;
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
 * 点一下转多少度（顺时针）。三角 60°（站长 12-27 晚些时候改回来的：「三角形还是按照之前的 60 度旋转」——一度定成 120°，
 * 那样手牌区里永远一个角朝上，可朝下的格子就放不进去了，因为放片时不再替玩家转）；别的形状 360° ÷ 边数。
 */
export function rotStep(n) {
  return n === 3 ? 60 : 360 / n;
}

/**
 * 片在屏幕上转着 A 度，原样放进这一格：旋转值 r 是几；角度和格子对不上（比如尖朝上的三角放进朝下的格子）回 -1。
 * 放片时不替玩家转（站长 12-27：「只有错误或正确两种可能，不会旋转」），所以这里只认整角度、不取最接近的。
 */
export function rAt(board, canon, slotIdx, A) {
  const n = board.slots[slotIdx].n;
  for (let r = 0; r < n; r++) {
    if (Math.abs(normAngle(A - slotAngle(board, canon, slotIdx, r))) < 1) return r;
  }
  return -1;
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

/* ── 一关的状态：判定、求解 ───────────────────────────────────────── */

/**
 * 一章 → 引擎用的上下文。levels 里每一关：pieces（id、边、是不是干扰片 / 小球……；每条边多一位 curve，从整片轮廓切出来的）、
 * prefilled、answer……，再加上这一关的 board 和 canon（手牌区里片的标准形）。
 * shapes：形状编号 → {kind, name}，kind 由 classify 定；同一个编号在哪一片上都得是同一种，不然抛错（数据自相矛盾）。
 */
export function buildChapter(data) {
  const shapes = {};
  const canon = canonicalPolygons();
  const levels = data.levels.map((L, i) => {
    const pieces = L.pieces.map((p) => {
      const curves = splitOutline(p.outline, p.edges.length);
      const edges = p.edges.map((e, k) => {
        const c = curves[k], core = c.cutEnd ? c.slice(0, -1) : c;
        const kind = classify(e, core);
        const prev = shapes[e.shape];
        if (prev && prev.kind !== kind) throw new Error(`第 ${data.chapter} 章第 ${L.level} 关 ${p.id}：形状 ${e.shape} 一会儿是 ${prev.kind}、一会儿是 ${kind}`);
        if (!prev) shapes[e.shape] = { kind, name: String(e.label || '').replace(/[凸凹]$/, '') };
        return { ...e, curve: kind === 'flat' ? Object.assign(c.cutEnd ? [c[c.length - 1]] : [], { cutEnd: c.cutEnd, cutStart: c.cutStart }) : c };
      });
      return { ...p, edges };
    });
    const b = buildBoard(L.board);
    return {
      ...L,
      pieces,
      letter: String.fromCharCode(65 + i),
      pieceIndex: Object.fromEntries(pieces.map((p, k) => [p.id, k])),
      board: b,
      kind: L.board.kind, // 板形的名字（sq3、tri3……），首页的小图标用
      canon,
    };
  });
  return { number: data.chapter, name: data.name, shapes, canon, levels };
}

/** place：长度 = 格子数，每格 null 或 {piece, r}。 */
export function seamStatus(ch, level, place) {
  const res = [];
  for (const sm of level.board.seams) {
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
  const n = level.board.slots[slotIdx].n;
  return p.edges[(slotEdge + cell.r) % n];
}
/**
 * 这块板上「放得进某一格」的角度（整数度，0–359），按片的边数分：三角那两章是 60° 的倍数里尖的方向对得上格子的那几个，方块是 0/90/180/270。
 * 开局每一片从里面随机挑一个（站长 12-27：「都是随机一个可放置的旋转角度」，main.js initialPos）。
 * 取整：slotAngle 是用 atan2 算的，会出 119.9993 这种数；rAt 认 1° 以内，取整不影响放不放得进。
 */
export function placeableAngles(board, canon) {
  const by = {};
  board.slots.forEach((s, i) => {
    for (let r = 0; r < s.n; r++) (by[s.n] = by[s.n] || new Set()).add((((Math.round(slotAngle(board, canon, i, r)) % 360) + 360) % 360));
  });
  const out = {};
  for (const n of Object.keys(by)) out[n] = [...by[n]].sort((a, b) => a - b);
  return out;
}
/** 过关：所有格子放满、所有接缝契合（v2 修改说明第三节；直边压在接缝上就是不契合，所以不用另判直边）。 */
export function isComplete(ch, level, place) {
  if (place.some((c) => !c)) return false;
  return seamStatus(ch, level, place).every((s) => s.ok);
}

/** 全部解（按规则搜，不看答案）。fixed：预填的格子必须是那样。最多搜到 limit 个就停。 */
export function solve(ch, level, { fixed = level.prefilled || [], limit = 1000 } = {}) {
  const B = level.board, slots = B.slots, N = slots.length;
  const place = Array(N).fill(null), used = new Set(), sols = [];
  for (const f of fixed) { place[B.index[f.slot]] = { piece: f.piece, r: f.rotation }; used.add(f.piece); }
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
  const place = Array(level.board.slots.length).fill(null);
  for (const a of level.answer || []) place[level.board.index[a.slot]] = { piece: a.piece, r: a.rotation };
  return place;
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
