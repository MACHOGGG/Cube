/**
 * 拼图（原来主菜单《更多游戏》那一栏跳的那张页，2026-12-27 起挪到 public/jigsaw-old/index.html 存着；/jigsaw/ 现在是 JigDrop
 * 模拟，见 check-jigdrop.mjs。主菜单入口 src/ui/moreGames.ts 仍跳 /jigsaw/，第 ③ 节照旧量它）。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8823 dist &
 *   node scripts/check-jigsaw.mjs http://localhost:8823/
 *
 * 拼图是另一个会话做好、照《交接说明：拼图游戏接入 play-slides.com》交过来的一张静态页；站长 2026-12-25 又加了两套新
 * 拼图（「9 片新」「16 片新」）、两套三角形（「三角 4 片」1-3 排列带 3 片干扰片、「三角 9 片」1-3-5 排列带 1 片）和三样
 * 新功能（六套都有）。这道门守着这几样：
 *
 *   · **原来那两套的规则和形状一律不改**（交接说明 3.4）。第 ① 节把页面脚本里那几段——内嵌的 25 张形状图 IMG、色卡
 *     PAL、两张边表 EDGES、mate()、fits()、check()——逐段拿出来，和交来的那一份**逐字节**比（SHA-256 记在下面）；
 *     edgeAt() 只许换掉「用哪张表」那一处。哪天有人「顺手」改了一个判定、一个数，这一节当场红。
 *   · **两套新拼图照站长那两张边表**：门里自己照抄一份（中文名字，和方案一个字一个字对得上），和页面里的表比；每对相邻
 *     边都吻合、各自只有一种拼法（外加整盘转三次）、直边只在标黑线的那一边。拼完之后把棋盘上的图一张张叠起来数像素：
 *     相邻两片不叠、不留缝（第 ⑥ 节）——形状是按边现画的，这一条量的是「画出来的」真的扣得上。
 *   · **两套三角形**：边表和门里照抄的站长原文比，连干扰片一起整盘搜（各只有一种拼法，外加整盘转 120° / 240°，干扰片哪一种
 *     都用不上）；拼完干扰片留在拼图区；叠图数像素；拼图区点一下转 60°、尖的方向不对放不进、边对不上亮红灯（⑫）。
 *   · **三样新功能**：拼图区点一下转、拖着放（⑥ ⑦）；放不进时对不上的边亮呼吸红灯（⑥ ⑦ ⑪）；撤销 / 恢复，没撤销过恢复
 *     是灰的（⑩）。棋盘上已经放好的那一片点一下退回拼图区（站长 12-25 改回来的，和交来的那一份一样，⑦ ⑩ ⑫）。
 *   · **交接说明第八节的验收清单**：入口看得到、点得进；四种模式都开得了、回得了首页；每局随机转角和配色、两局不一样；
 *     单片拖、多选整组拖、不合规整组退回；拼完出「拼图完成」和烟花；手机上没有横向滚动；控制台没有报错。第 ③–⑨ 节量。
 *     真机（iPhone Safari、Android Chrome）那一条量不了，见 CLAUDE.md。
 *
 * 另外几样是接入这一头自己定的（理由在 src/ui/moreGames.ts 和页面开头那段注释）：网址 /jigsaw/、第 5 步才出现、跟
 * 网站的语言和明暗、不从 Google 拉字体、老浏览器的颜色垫底。第 ② ③ ④ 节守着。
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

// ── ① 原来那两套的规则一个字没动；两套新拼图照站长的边表（静态，不开浏览器）────────────────────
/**
 * 交来那份 index.html（205,163 字节，SHA-256 86f61d43…a184）脚本里的几段，各自的 SHA-256 和长度。段落怎么切见 segments()：
 * 一行的（IMG、PAL）取整行；EDGES 从它上面那段四行英文注释取到表那一行；函数取到它自己那一行单独的 `}`，fits / check
 * 连上面那一行注释。
 */
const ORIG = {
  IMG: ['bda57996d1543e0b60465b500708ea7cfbad5122883af1c2a455821b044f2096', 183193],
  PAL: ['5c6a459c73d3b926ea285afc12d6ab5852449cec40b4911f88de8a081f9098b3', 376],
  EDGES: ['be9d5c89c27a023940107dd0a46fcbd11f40653379d3b5645cafedd8f0c4f101', 1137],
  mate: ['a014c35e6a3f18b9d15de545cee0aa6285476d72961b4fd9c213dbc3001f21cd', 146],
  fits: ['d09571d80448dff28395c97058e13aad5cb3acc455a9f70ecbb7f056ab9ef459', 441],
  check: ['4a5a9bd435a208b0e97dde3185f16fab4e02ca3427364941922ee81b68497d4c', 139],
};
/** 交来那一份的 edgeAt()：一种格数只有一套，按格数查表。现在按 S.k（这一局是哪一套）查，别的一个字不许动。 */
const ORIG_EDGEAT = ['a6d797faef61e2721716c33dcd6aa5508740c041ef2babc0ac36686598947fa3', 'EDGES[SETS[S.n].key]', 'EDGES[S.k]'];

// 2026-12-27 起这张页挪到了 /jigsaw-old/（/jigsaw/ 换成了 JigDrop 模拟，check-jigdrop 守着）。主菜单那颗键仍然跳 /jigsaw/（第 ③ 节）。
const PAGE = readFileSync(new URL('../public/jigsaw-old/index.html', import.meta.url), 'utf8');
const SCRIPT = PAGE.slice(PAGE.lastIndexOf('<script>') + 8, PAGE.lastIndexOf('</script>'));
function segments(s) {
  const L = s.split('\n');
  const at = (pre) => L.findIndex((l) => l.startsWith(pre));
  const many = (pre) => L.filter((l) => l.startsWith(pre)).length;
  const fn = (pre, before = 0) => { const i = at(pre); if (i < 0) return null; const j = L.findIndex((l, k) => k > i && l === '}'); return L.slice(i - before, j + 1).join('\n'); };
  const e0 = at('// Edge codes of every piece'), e1 = at('const EDGES = ');
  const c0 = at('function check(){');
  return {
    seg: {
      IMG: at('const IMG = ') < 0 ? null : L[at('const IMG = ')],
      PAL: at('const PAL = ') < 0 ? null : L[at('const PAL = ')],
      EDGES: e0 < 0 || e1 < e0 ? null : L.slice(e0, e1 + 1).join('\n'),
      mate: fn('function mate(a,b){'),
      fits: fn('function fits(i,id){', 1),
      check: c0 < 0 ? null : L.slice(c0 - 1, c0 + 1).join('\n'),
    },
    edgeAt: at('function edgeAt(') < 0 ? null : L[at('function edgeAt(')],
    // 每一段只许出现一次：多出一份「同名的新写法」盖在后面，原样那一份就成了摆设
    once: ['const IMG = ', 'const PAL = ', 'const EDGES = ', 'function mate(', 'function fits(', 'function check(', 'function edgeAt('].every((p) => many(p) === 1),
  };
}
{
  const { seg, edgeAt, once } = segments(SCRIPT);
  check('①a IMG / PAL / EDGES / mate / fits / check / edgeAt 各恰好一处', once);
  const bad = Object.entries(ORIG).filter(([k, [h, n]]) => !seg[k] || seg[k].length !== n || sha(seg[k]) !== h).map(([k]) => k);
  check('①b 原来那两套：形状图、色卡、边表、mate()、fits()、check() 和交来的那一份逐字节相同', bad.length === 0, bad.length ? `不同：${bad.join(' ')}` : '');
  const back = edgeAt && edgeAt.split(ORIG_EDGEAT[2]).length === 2 ? edgeAt.replace(ORIG_EDGEAT[2], ORIG_EDGEAT[1]) : '';
  check('①c edgeAt() 只换了「用哪张表」那一处（S.k），别的一个字没动', sha(back) === ORIG_EDGEAT[0], edgeAt || '没找到');
  // 规则只有一份：新两套不许另写一个判定，fits / check / mate 的调用都走原样那几个函数（第 ⑥ 节在浏览器里真拼一遍）
  check('①d 三角形的判定也走那一个 mate()（triSides 里调它）', /function triSides\([^)]*\)\{[\s\S]*?mate\(triEdge/.test(SCRIPT));
  check('①d′ 新几套没有另起一套判定（脚本里只有一个 function fits / check / mate）', !/function\s+(fits|check|mate)\s*\(/.test(SCRIPT.replace(seg.fits || '', '').replace(seg.check || '', '').replace(seg.mate || '', '')));
}
/** 页面里那几张表（①b 已经保证原来那两套和交来的一字不差，这儿解出来给后面用）。 */
const grab = (name) => JSON.parse(PAGE.match(new RegExp(`const ${name} = (\\{.*?\\});`))[1]);
const EDGES = grab('EDGES');
const PAL = grab('PAL');
const IMG = grab('IMG');
for (const k of ['9n', '16n']) {
  const m = SCRIPT.match(new RegExp(`EDGES\\['${k}'\\] = (\\{.*?\\});`));
  EDGES[k] = m ? JSON.parse(m[1]) : {};
}
PAL['9n'] = PAL['9'];
PAL['16n'] = PAL['16'];
PAL['t4'] = PAL['9'];
PAL['t9'] = PAL['16'];
for (const k of ['t4', 't9']) {
  const m = SCRIPT.match(new RegExp(`EDGES\\['${k}'\\] = (\\{.*?\\});`));
  EDGES[k] = m ? JSON.parse(m[1]) : {};
}
check('①e PAL 两套各 9 / 16 种颜色（数量必须等于片数）', PAL['9'].length === 9 && PAL['16'].length === 16 && new Set(PAL['9']).size === 9 && new Set(PAL['16']).size === 16);
check('①f IMG 内嵌 9 + 16 = 25 张形状图，和 EDGES 的片号一一对上', ['9', '16'].every((k) => Object.keys(IMG[k]).sort().join() === Object.keys(EDGES[k]).sort().join()) && Object.keys(IMG['9']).length + Object.keys(IMG['16']).length === 25);
check('①g 新几套沿用原来那两套的色卡（页面里写的是 PAL[\'9n\'] = PAL[\'9\']、三角 PAL[\'t4\'] = PAL[\'9\']）', /PAL\['9n'\] = PAL\['9'\]; PAL\['16n'\] = PAL\['16'\];/.test(SCRIPT) && /PAL\['t4'\] = PAL\['9'\]; PAL\['t9'\] = PAL\['16'\];/.test(SCRIPT));

/** 规则照交接说明 5.2 自己实现一遍（不调页面里那份）——拿它验解，也给后面算「哪一格放不进」。 */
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
check('①h 交接说明 5.5 那几张解按 5.2 的规则确实都成立（门自己的表没抄错）', solved('9', 3, SOL9) && solved('16', 4, SOL16_1) && solved('16', 4, SOL16_2));

/**
 * 站长 2026-12-25 的两张边表，照原文抄（位置 = 列字母 + 行号；四条边：上 / 右 / 下 / 左）。门自己把中文名字翻成记号，
 * 再和页面里的 EDGES['9n'] / EDGES['16n'] 比——页面里那份抄错一个字，这儿就对不上。
 */
const PLAN9 = `
A1 直边 梯形头大凹 波浪B 小三角凸
B1 大半圆凸 大半圆凹 波浪A 梯形头大凸
C1 大半圆凹 小三角凸 小半圆凹 大半圆凸
A2 波浪B 梯形头大凸 梯形头大凸 小半圆凸
B2 波浪A 长方形凹 小三角凸 梯形头大凹
C2 小半圆凸 长方形凹 小三角凹 长方形凸
A3 梯形头大凹 大半圆凹 小半圆凸 小三角凸
B3 小三角凹 长方形凹 小半圆凹 大半圆凸
C3 小三角凸 波浪A 长方形凸 长方形凸`;
const PLAN16 = `
A1 小三角凸 波浪A 大半圆凸 梯形头大凹
B1 小半圆凹 小三角凹 小半圆凸 波浪A
C1 直边 大半圆凹 小三角凹 小三角凸
D1 波浪B 长方形凸 梯形头大凸 大半圆凸
A2 大半圆凹 大半圆凸 小半圆凸 大三角凸
B2 小半圆凹 大半圆凸 波浪B 大半圆凹
C2 小三角凸 大半圆凹 梯形头大凸 大半圆凹
D2 梯形头大凹 大半圆凹 长方形凸 大半圆凸
A3 小半圆凹 梯形头小凹 波浪B 大半圆凹
B3 波浪B 大三角凸 梯形头大凹 梯形头小凸
C3 梯形头大凹 大三角凸 梯形头小凹 大三角凹
D3 长方形凹 大三角凸 梯形头小凹 大三角凹
A4 波浪B 长方形凹 小半圆凸 大三角凸
B4 梯形头大凸 梯形头大凹 大半圆凸 长方形凸
C4 梯形头小凸 梯形头小凸 大半圆凹 梯形头大凸
D4 梯形头小凸 梯形头小凹 大半圆凸 梯形头小凹`;
const SHAPE = { 小三角: 't', 大三角: 'T', 小半圆: 'c', 大半圆: 'C', 长方形: 'r', 梯形头大: 'D', 梯形头小: 'd' };
const codeOf = (w) => (w === '直边' ? '0' : w.startsWith('波浪') ? '~' + w.slice(2) : (w.endsWith('凸') ? '+' : '-') + SHAPE[w.slice(0, -1)]);
const plan = (t) => Object.fromEntries(t.trim().split('\n').map((l) => { const [id, ...e] = l.trim().split(/\s+/); return [id, e.map(codeOf)]; }));
const NEW = { '9n': { n: 3, plan: plan(PLAN9), mark: 'A1' }, '16n': { n: 4, plan: plan(PLAN16), mark: 'C1' } };
const posIds = (n) => Array.from({ length: n * n }, (_, i) => 'ABCD'[i % n] + (Math.floor(i / n) + 1));
for (const [k, { n, plan: P, mark }] of Object.entries(NEW)) {
  check(`①i ${k}：页面里的边表和站长那张表逐格相同（${n * n} 片 × 4 边）`, JSON.stringify(EDGES[k]) === JSON.stringify(P), JSON.stringify(EDGES[k]).slice(0, 80));
  const ident = posIds(n).map((id) => [id, 0]);
  check(`①j ${k}：照表摆好（每片在自己那一格、不转）每对相邻边都吻合`, solved(k, n, ident));
  // 整盘搜一遍：一共几种拼法。整盘转 90° / 180° / 270° 也是拼好（check() 只看相邻边），所以唯一解 = 4 种。
  const ids = posIds(n), used = new Set(), grid = [];
  let count = 0;
  (function go(i) {
    if (i === n * n) { count++; return; }
    const r = Math.floor(i / n), c = i % n;
    for (const id of ids) {
      if (used.has(id)) continue;
      for (let rot = 0; rot < 4; rot++) {
        if (c > 0) { const [o, or] = grid[i - 1]; if (!mate(edgeAt(k, id, rot, 3), edgeAt(k, o, or, 1))) continue; }
        if (r > 0) { const [o, or] = grid[i - n]; if (!mate(edgeAt(k, id, rot, 0), edgeAt(k, o, or, 2))) continue; }
        used.add(id); grid.push([id, rot]); go(i + 1); grid.pop(); used.delete(id);
      }
    }
  })(0);
  check(`①k ${k}：只有一种拼法（连整盘转三次一共 4 种）`, count === 4, `${count} 种`);
  const straight = Object.entries(EDGES[k]).flatMap(([id, e]) => e.map((c, s) => (c === '0' ? `${id}:${s}` : null)).filter(Boolean));
  check(`①l ${k}：直边（黑色粗线）只有一条，在 ${mark} 的上边`, straight.join() === `${mark}:0`, straight.join());
}

/**
 * 站长 2026-12-25 的两张三角形边表，照原文抄（格子编号：第几行-从左数第几格；X1… 是干扰片）。三条边：尖朝上的格子（单数格）
 * 是左、右、底，尖朝下的（双数格）是上、右、左——顺时针，从站长那两张图上认的（1-1 的「边 2」是那道黑线 = 右边；2-2 的「边 1」
 * 波浪 A 贴着 1-1 的「边 3」= 底）。干扰片按尖朝上画。
 */
const PLAN_T4 = `
1-1 小半圆凸 直边 波浪A
2-1 梯形头小凸 梯形头大凹 梯形头小凹
2-2 波浪A 小半圆凹 梯形头大凸
2-3 小半圆凸 梯形头大凹 梯形头大凹
X1 长方形凹 梯形头小凸 梯形头小凹
X2 波浪B 梯形头大凸 小半圆凹
X3 长方形凹 长方形凸 长方形凸`;
const PLAN_T9 = `
1-1 小三角凹 小半圆凹 小半圆凸
2-1 大三角凸 长方形凸 小三角凸
2-2 小半圆凹 大三角凸 长方形凹
2-3 大三角凹 大三角凹 小三角凹
3-1 小半圆凸 长方形凸 长方形凹
3-2 小三角凹 梯形头小凹 长方形凹
3-3 梯形头小凸 波浪A 梯形头小凹
3-4 小三角凸 波浪B 波浪A
3-5 波浪B 直边 梯形头小凸
X1 小三角凹 小三角凹 小三角凹`;
const TRI = { t4: { n: 2, plan: plan(PLAN_T4), mark: '1-1', spare: ['X1', 'X2', 'X3'] }, t9: { n: 3, plan: plan(PLAN_T9), mark: '3-5', spare: ['X1'] } };
/** 三角的规则照页面里那一套自己写一遍：每条边朝外的方向（度），顺时针转一下（60°）减 60；尖朝上的格子挨着左、右、下面那一格。 */
const TRI_N = { up: [150, 30, 270], down: [90, 330, 210] };
const triUpNative = (id) => id[0] === 'X' || Number(id.split('-')[1]) % 2 === 1;
const triEdgeOf = (key, id, rot, ang) => { const N = TRI_N[triUpNative(id) ? 'up' : 'down']; const j = N.findIndex((a) => (((a - 60 * rot) % 360) + 360) % 360 === ang); return j < 0 ? null : EDGES[key][id][j]; };
const triCells = (n) => { const o = []; for (let r = 1; r <= n; r++) for (let k = 1; k <= 2 * r - 1; k++) o.push([r, k]); return o; };
const triNb = (r, k) => (k % 2 ? [[150, r, k - 1], [30, r, k + 1], [270, r + 1, k + 1]] : [[90, r - 1, k - 1], [330, r, k + 1], [210, r, k - 1]]);
const triIdxOf = (n, r, k) => (r >= 1 && r <= n && k >= 1 && k <= 2 * r - 1 ? (r - 1) ** 2 + k - 1 : -1);
/** 一整盘三角（[片号, 转几下] 按格子编号排）每一对相邻边都吻合、每片尖的方向都对吗。 */
function triSolved(key, n, grid) {
  const C = triCells(n);
  return C.every(([r, k], i) => {
    const [id, rot] = grid[i];
    if ((triUpNative(id) !== (rot % 2 === 1)) !== (k % 2 === 1)) return false;
    return triNb(r, k).every(([ang, rr, kk]) => { const j = triIdxOf(n, rr, kk); if (j < 0) return true; const [o, or] = grid[j]; return mate(triEdgeOf(key, id, rot, ang), triEdgeOf(key, o, or, (ang + 180) % 360)); });
  });
}
for (const [k, { n, plan: P, mark, spare }] of Object.entries(TRI)) {
  check(`①m ${k}：页面里的三角边表和站长那张表逐格相同（${n * n} 片 + ${spare.length} 片干扰片 × 3 边）`, JSON.stringify(EDGES[k]) === JSON.stringify(P), JSON.stringify(EDGES[k]).slice(0, 80));
  const C = triCells(n);
  check(`①n ${k}：照表摆好（每片在自己那一格、不转）每对相邻边都吻合`, triSolved(k, n, C.map(([r, c]) => [`${r}-${c}`, 0])));
  // 连干扰片一起搜：一共几种拼法、有没有哪一种用到了干扰片。整盘转 120° / 240° 也是拼好，所以唯一解 = 3 种。
  const ids = Object.keys(EDGES[k]), used = new Set(), grid = [];
  let count = 0, spareUsed = 0;
  (function go(i) {
    if (i === C.length) { count++; if (grid.some(([id]) => id[0] === 'X')) spareUsed++; return; }
    const [r, c] = C[i];
    for (const id of ids) {
      if (used.has(id)) continue;
      for (let rot = 0; rot < 6; rot++) {
        if ((triUpNative(id) !== (rot % 2 === 1)) !== (c % 2 === 1)) continue;
        const ok = triNb(r, c).every(([ang, rr, kk]) => { const j = triIdxOf(n, rr, kk); if (j < 0 || j >= i) return true; const [o, or] = grid[j]; return mate(triEdgeOf(k, id, rot, ang), triEdgeOf(k, o, or, (ang + 180) % 360)); });
        if (!ok) continue;
        used.add(id); grid.push([id, rot]); go(i + 1); grid.pop(); used.delete(id);
      }
    }
  })(0);
  check(`①o ${k}：连干扰片一起搜，只有一种拼法（连整盘转两次一共 3 种），干扰片哪一种都用不上`, count === 3 && spareUsed === 0, `${count} 种，用到干扰片的 ${spareUsed} 种`);
  const straight = Object.entries(EDGES[k]).flatMap(([id, e]) => e.map((c, s) => (c === '0' ? `${id}:${s}` : null)).filter(Boolean));
  check(`①p ${k}：直边（黑色粗线）只有一条，在 ${mark} 的右边`, straight.join() === `${mark}:1`, straight.join());
}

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
  const dist = new URL('../dist/jigsaw-old/index.html', import.meta.url);
  check('②g dist/jigsaw-old/index.html 和 public 里那一份逐字节相同（vite 原样拷过去）', existsSync(dist) && readFileSync(dist, 'utf8') === PAGE, existsSync(dist) ? '' : '没有 dist：先 npm run build');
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
const JIG = BASE + 'jigsaw-old/';
{
  // 新两颗：中文名字里就有「新」、底下那行小字空着；英法名字照旧、底下一行小字写 new / nouveau；读屏念全名。
  const WANT = {
    zhHans: { lang: 'zh-Hans', title: '拼图', m9: '9 片', doc: '拼图 · Slides', pause: '暂停', n9: '9 片新', sub: '', a9: '9 片新', a16: '16 片新', undo: '撤销', redo: '恢复', t4: '三角 4 片', tsub: '', at4: '三角 4 片' },
    zhHant: { lang: 'zh-Hant', title: '拼圖', m9: '9 片', doc: '拼圖 · Slides', pause: '暫停', n9: '9 片新', sub: '', a9: '9 片新', a16: '16 片新', undo: '撤銷', redo: '恢復', t4: '三角 4 片', tsub: '', at4: '三角 4 片' },
    en: { lang: 'en', title: 'Jigsaw', m9: '9 pieces', doc: 'Jigsaw · Slides', pause: 'Pause', n9: '9 pieces', sub: 'new', a9: '9 pieces \u00b7 new', a16: '16 pieces \u00b7 new', undo: 'Undo', redo: 'Redo', t4: '4 pieces', tsub: 'triangle', at4: '4 pieces \u00b7 triangle' },
    fr: { lang: 'fr', title: 'Puzzle', m9: '9 pi\u00e8ces', doc: 'Puzzle · Slides', pause: 'Pause', n9: '9 pi\u00e8ces', sub: 'nouveau', a9: '9 pi\u00e8ces \u00b7 nouveau', a16: '16 pi\u00e8ces \u00b7 nouveau', undo: 'Annuler', redo: 'R\u00e9tablir', t4: '4 pi\u00e8ces', tsub: 'triangle', at4: '4 pi\u00e8ces \u00b7 triangle' },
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
      n9: document.querySelector('#m9n b').textContent,
      sub: document.querySelector('#m9n small').textContent,
      a9: document.querySelector('#m9n').getAttribute('aria-label'),
      a16: document.querySelector('#m16n').getAttribute('aria-label'),
      undo: document.querySelector('#undo').getAttribute('aria-label'),
      redo: document.querySelector('#redo').getAttribute('aria-label'),
      t4: document.querySelector('#mt4 b').textContent,
      tsub: document.querySelector('#mt4 small').textContent,
      at4: document.querySelector('#mt4').getAttribute('aria-label'),
    }));
    check(`④a ${lang}：跟着网站那把 slides_lang 走（标题、模式名、新两颗的名字和小字、读屏、撤销 / 恢复、<html lang>）`, JSON.stringify(got) === JSON.stringify(w), JSON.stringify(got));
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
  const tiles = await p.$$eval('.mode', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { k: e.dataset.k, x: Math.round(r.left), y: Math.round(r.top), b: Math.round(r.bottom) }; }));
  check('④e 手机：六颗两两一排（原来的 9 片 / 16 片、新的两套、三角两套），整页一屏放得下', tiles.map((t) => t.k).join() === '9,16,9n,16n,t4,t9' && [0, 2, 4].every((i) => tiles[i].y === tiles[i + 1].y) && tiles[0].y < tiles[2].y && tiles[2].y < tiles[4].y && tiles[5].b <= 844, JSON.stringify(tiles));
  await Promise.all([p.waitForURL((u) => new URL(u).pathname === '/', { timeout: 10000 }).catch(() => {}), p.tap('.home-back')]);
  await p.waitForSelector('.mode-axis .home-icon-btn', { timeout: 20000 }).catch(() => {});
  check('④f 点返回键回到 Slides 主菜单', new URL(p.url()).pathname === '/' && (await p.$$('[data-card="jigsaw"]')).length === 1, p.url());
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
        // 正中那一点永远在方形主体里（交接说明 5.1；新两套最深的凹口 0.42 格，也到不了正中），是不透明的、正好是上的那个颜色。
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
/** 转了几下（mod 一圈）：方块一下 90°、三角一下 60°。 */
const turns = (deg, step = 90) => ((Math.round(deg / step) % (360 / step)) + 360 / step) % (360 / step);
const degOf = (s) => Number((s.match(/rotate\((-?\d+)deg\)/) || [])[1]);
/** 格子 i 的正中（屏幕坐标）。 */
const cellXY = (p, i) => p.$eval(`#board .hit[data-i="${i}"]`, (b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
const slotXY = (p, id) => p.$eval(`#tray .slot[data-id="${id}"]`, (b) => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
const trayDeg = (p, id) => p.$eval(`#tray .slot[data-id="${id}"] img`, (im) => im.style.transform).then(degOf);
const boardDeg = (p, i) => p.$eval(`#board img[data-c="${i}"]`, (im) => im.style.transform).then(degOf);
const trayIds = (p) => p.$$eval('#tray .slot', (els) => els.map((e) => e.dataset.id));
/** 鼠标从 a 拖到 b（屏幕坐标），分几步走。 */
async function mdrag(p, a, b, steps = 6) {
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  for (let k = 1; k <= steps; k++) await p.mouse.move(a.x + ((b.x - a.x) * k) / steps, a.y + ((b.y - a.y) * k) / steps);
  await p.mouse.up();
}
/** 拼图区里的 id：一下一下点，点到转了 rot 次（mod 4）为止。每点一下必须正好顺时针多 90°，否则返回 false。 */
async function turnTo(p, id, rot, step = 90) {
  let ok = true;
  const per = 360 / step;
  for (let k = (rot - turns(await trayDeg(p, id), step) + per) % per; k > 0; k--) {
    const before = await trayDeg(p, id);
    const { x, y } = await slotXY(p, id);
    await p.mouse.click(x, y);
    ok = ok && (await trayDeg(p, id)) === before + step;
  }
  return ok;
}
/** 拼图区的 id 点到 rot，再拖进格子 i。返回放没放上（拼图区里没了它、格子 i 里有图）。`wait`：拖完等多久（有动画时等滑完）。 */
async function put(p, id, rot, i, wait = 30, step = 90) {
  await turnTo(p, id, rot, step);
  await mdrag(p, await slotXY(p, id), await cellXY(p, i));
  await p.waitForTimeout(wait);
  return (await p.$$(`#board img[data-c="${i}"]`)).length === 1 && !(await trayIds(p)).includes(id);
}
/** 鼠标从格子 a 拖到「a 加 (dr 行, dc 列)」那个位置（可以在棋盘外），分几步走。 */
async function drag(p, a, dr, dc, wait = 1100) {
  const { x, y, w } = await cellXY(p, a);
  await mdrag(p, { x, y }, { x: x + dc * w, y: y + dr * w });
  await p.waitForTimeout(wait); // 边对不上：在落点停 650ms 再退回（.25s 滑回去、260ms 后重画）
}
const occupied = (p) => p.$$eval('#board img[data-c]', (els) => els.map((e) => Number(e.dataset.c)).sort((a, b) => a - b));
const picks = (p) => p.$$eval('#board .pick', (els) => els.length);
/** 正亮着的红灯：['格:边', …]（边 0 上 1 右 2 下 3 左） */
const clashes = (p) => p.$$eval('#board .clash', (els) => els.map((e) => `${e.dataset.i}:${e.dataset.side}`).sort());
const tools = (p) => p.evaluate(() => ({ undo: !document.querySelector('#undo').disabled, redo: !document.querySelector('#redo').disabled }));
const MODES = [['#m9', '9', 3], ['#m16', '16', 4], ['#m9n', '9n', 3], ['#m16n', '16n', 4], ['#mt4', 't4', 2], ['#mt9', 't9', 3]];
/** 新两套：片号就是拼好时的位置。 */
const homeOf = (id, n) => (Number(id.slice(1)) - 1) * n + 'ABCD'.indexOf(id[0]);
/** 三角：片号「r-k」就是第几格（第 r 行有 2r−1 格，编号接着往下数）。 */
const triHome = (id) => { const [r, k] = id.split('-').map(Number); return (r - 1) ** 2 + k - 1; };

// ── ⑤ 开局：四种模式、随机转角 / 配色 / 次序、两局不一样（验收 2、3）────────────────────────
{
  const ctx = await context(DESK, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '开局');
  await p.goto(JIG, { waitUntil: 'load' });
  for (const [btn, key, n] of MODES) {
    const games = [];
    for (let g = 0; g < 2; g++) {
      await p.click(btn);
      await p.waitForSelector('#game.on #tray .slot');
      games.push(await readGame(p));
      await p.click('#pause');
      await p.click('#quit');
    }
    const [a, b] = games;
    const cells = n * n, tri = TRI[key], pieces = cells + (tri ? tri.spare.length : 0);
    check(`⑤a ${key}：${cells} 个空格、拼图区 ${pieces} 片${tri ? `（含 ${tri.spare.length} 片干扰片）` : ''}`, a.tray.length === pieces && a.board.length === 0 && (await p.$$eval('#board .cell', (e) => e.length)) === cells);
    const degs = tri ? [0, 60, 120, 180, 240, 300] : [0, 90, 180, 270];
    check(`⑤b ${key}：每片转 ${degs.join(' / ')}°，而且不是全部一个角度`, a.tray.every((t) => degs.includes(t.deg)) && new Set(a.tray.map((t) => t.deg)).size > 1, a.tray.map((t) => t.deg).join(','));
    if (tri) {
      // 三角两套比色卡的片少（7 / 10 片挑 9 / 16 色）：每片一种颜色、彼此不同、都出自那一套
      const okc = (g) => new Set(g.tray.map((t) => t.colour)).size === pieces && g.tray.every((t) => PAL[key].includes(t.colour));
      check(`⑤c ${key}：每片一种颜色、彼此不同、都出自那一套色卡`, okc(a) && okc(b), a.tray.map((t) => t.colour).join(' '));
    } else {
      const pal = [...PAL[key]].sort().join();
      check(`⑤c ${key}：这一套颜色每种恰好用一次`, [...a.tray.map((t) => t.colour)].sort().join() === pal && [...b.tray.map((t) => t.colour)].sort().join() === pal, a.tray.map((t) => t.colour).join(' '));
    }
    const colourMap = (g) => g.tray.map((t) => t.id + t.colour).sort().join();
    const rotMap = (g) => g.tray.map((t) => t.id + t.deg).sort().join();
    check(`⑤d ${key}：连开两局，形状和颜色的对应变了`, colourMap(a) !== colourMap(b));
    check(`⑤e ${key}：连开两局，转角和拼图区的次序也变了`, rotMap(a) !== rotMap(b) && a.tray.map((t) => t.id).join() !== b.tray.map((t) => t.id).join());
    if (key.endsWith('n') || tri) {
      // 新几套的拼图片是现画的 SVG：一片一张，直边那一片多一道黑线，别的没有。
      const svgs = a.tray.map((t) => ({ id: t.id, svg: decodeURIComponent(t.src.replace(/^data:image\/svg\+xml,/, '')) }));
      const marked = svgs.filter((s) => /stroke="#1d1619"/.test(s.svg)).map((s) => s.id);
      const want = (tri || NEW[key]).mark;
      check(`⑤f ${key}：每片都是现画的 SVG，只有 ${want} 带那道黑色粗线`, svgs.every((s) => s.svg.startsWith('<svg')) && marked.join() === want, marked.join());
    }
  }
  // 拼图区每一行几片（交接说明第四节：可用宽度 < 500 时 3 / 4，否则 5 / 6）。电脑上量 1100 高：layout() 算拼图片多大时
  // 还要顾着「棋盘底下还剩多高」，窗口矮了（例如 1280×844）每片就按高度缩小、一行站得下更多（9 片一行 6、16 片一行 9）
  // ——交来的那一份也是这样（接入时逐个尺寸比过，棋盘、每片大小、一行几片一模一样），不是接入改出来的。新两套同一个算法。
  for (const [vw, vh, btn, per] of [[1280, 1100, '#m9', 5], [1280, 1100, '#m16', 6], [390, 844, '#m9', 3], [390, 844, '#m16', 4], [390, 844, '#m9n', 3], [1280, 1100, '#m16n', 6]]) {
    await p.setViewportSize({ width: vw, height: vh });
    await p.click(btn);
    await p.waitForSelector('#game.on #tray .slot');
    // 等拼图区真的排好（每片都有宽度）再量：CI 那种忙机器上偶尔量到还没排版的那一帧，所有片的顶边一样，读成「一行 16 片」。
    await p.waitForFunction(() => [...document.querySelectorAll('#tray .slot')].every((e) => e.getBoundingClientRect().width > 40), null, { timeout: 5000 }).catch(() => {});
    const m = await p.evaluate(() => {
      const s = [...document.querySelectorAll('#tray .slot')];
      return { tops: s.map((e) => Math.round(e.getBoundingClientRect().top)), w: s[0].style.width, rw: Math.round(s[0].getBoundingClientRect().width), ih: innerHeight, cw: document.documentElement.clientWidth };
    });
    const firstRow = m.tops.filter((t) => t === m.tops[0]).length;
    check(`⑤g ${vw}×${vh}、${btn}：拼图区一行 ${per} 片`, firstRow === per, firstRow === per ? String(firstRow) : `${firstRow} · ${JSON.stringify({ ...m, tops: m.tops.slice(0, 4) })}`);
    await p.click('#pause');
    await p.click('#quit');
  }
  await ctx.close();
}

// ── ⑥ 点一下转、拖着放；放不进亮红灯；拼完出「拼图完成」和烟花（验收 4、6）──────────────────────
{
  // 这一段要看烟花，所以不开减弱动态效果；拼图区放走一片之后剩下的要滑 .32s，量下一片的位置之前等它滑完。
  const ctx = await context({ ...DESK, reducedMotion: 'no-preference' }, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '放置');
  await p.goto(JIG, { waitUntil: 'load' });
  await p.click('#m9');
  await p.waitForSelector('#game.on #tray .slot');
  check('⑥a 拼图区里点一下：顺时针转 90°（点三下就是 270°）', await turnTo(p, 'A1', (turns(await trayDeg(p, 'A1')) + 3) % 4));
  check('⑥b A1 点到 0° 拖进左上角：放得进', await put(p, 'A1', 0, 0, 420));
  // B1 放在 A1 右边：找一个让 B1 的左边和 A1 的右边（+2）对不上的角度。
  const bad = [0, 1, 2, 3].find((r) => !mate(edgeAt('9', 'A1', 0, 1), edgeAt('9', 'B1', r, 3)));
  await turnTo(p, 'B1', bad);
  await mdrag(p, await slotXY(p, 'B1'), await cellXY(p, 1));
  await p.waitForTimeout(200);
  const st = await p.evaluate(() => ({
    held: !!document.querySelector('.ghost.held'),
    lights: [...document.querySelectorAll('#board .clash')].map((e) => `${e.dataset.i}:${e.dataset.side}`),
    anim: getComputedStyle(document.querySelector('#board .clash') || document.body).animationName,
    bg: getComputedStyle(document.querySelector('#board .clash') || document.body).backgroundColor,
    say: document.querySelector('#say').textContent,
  }));
  const [r, g] = (st.bg.match(/\d+/g) || []).map(Number);
  check('⑥c 边对不上：那一片先停在格子里，对不上的那条边（第 2 格的左边）亮红灯、在呼吸，读屏念「这里放不下」', st.held && st.lights.join() === '1:3' && st.anim === 'breathe' && r > 200 && g < 110 && st.say === '这里放不下', `转 ${bad} 次 · ${JSON.stringify(st)}`);
  await p.waitForTimeout(900);
  check('⑥d 停一下之后回到拼图区（棋盘上还是只有 A1）', (await occupied(p)).join() === '0' && (await trayIds(p)).includes('B1') && !(await p.$('.ghost')));
  await p.waitForTimeout(2200);
  check('⑥e 红灯三秒后熄掉', (await clashes(p)).length === 0);
  check('⑥f 转对了就放得进', await put(p, 'B1', 0, 1, 420));
  for (let i = 2; i < 9; i++) await put(p, SOL9[i][0], SOL9[i][1], i, 420);
  await p.waitForTimeout(700);
  const won = await p.evaluate(() => ({
    wv: document.querySelector('#wv').classList.contains('on'),
    h3: document.querySelector('#wv h3').textContent,
    done: document.querySelector('#board').classList.contains('done'),
    tray: document.querySelectorAll('#tray .slot').length,
    tools: [document.querySelector('#undo').disabled, document.querySelector('#redo').disabled],
    fx: (() => {
      const c = document.querySelector('#fx');
      if (!c.width) return 0;
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let k = 3; k < d.length; k += 4) if (d[k]) n++;
      return n;
    })(),
  }));
  check('⑥g 9 片照 5.5 拼完：弹出「拼图完成」、虚线格子淡出、拼图区空了、撤销恢复都灰了', won.wv && won.h3 === '拼图完成' && won.done && won.tray === 0 && won.tools.join() === 'true,true', JSON.stringify(won));
  check('⑥h 同时放烟花（画布上有东西）', won.fx > 50, `${won.fx} 个点`);
  await p.click('#again');
  await p.waitForSelector('#game.on #tray .slot');
  check('⑥i 《再玩一次》：同一个模式重新开一局', (await p.textContent('#gt')) === '9 片' && (await occupied(p)).length === 0 && !(await p.$eval('#wv', (e) => e.classList.contains('on'))));
  await p.click('#pause');
  await p.click('#quit');
  await ctx.close();
}
{
  // 其余几盘关掉动画拼（快）：16 片的解 1、解 2，新两套照站长的表。
  const ctx = await context({ viewport: { width: 1280, height: 1100 } }, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '放置·16 片与新两套');
  await p.goto(JIG, { waitUntil: 'load' });
  // 16 片：解 1 和解 2 各拼一遍（解 2 是交来那一份原图以外的拼法——S 形边统一之后才成立）。
  for (const [name, sol] of [['解 1', SOL16_1], ['解 2', SOL16_2]]) {
    await p.click('#m16');
    await p.waitForSelector('#game.on #tray .slot');
    let ok = true;
    for (let i = 0; i < 16; i++) ok = (await put(p, sol[i][0], sol[i][1], i)) && ok;
    await p.waitForTimeout(300);
    const w = await p.evaluate(() => document.querySelector('#wv').classList.contains('on') && document.querySelector('#wv h3').textContent);
    check(`⑥j 16 片照 5.5 的${name}拼完：每片都放得进、弹出「拼图完成」`, ok && w === '拼图完成', String(w));
    await p.click('#home2');
  }
  check('⑥k 《返回》回到拼图首页', await p.$eval('#home', (e) => e.classList.contains('on')));
  for (const [btn, key, n] of MODES.slice(2, 4)) {
    await p.click(btn);
    await p.waitForSelector('#game.on #tray .slot');
    check(`⑥l ${key}：标题写「${key === '9n' ? '9 片新' : '16 片新'}」`, (await p.textContent('#gt')) === (key === '9n' ? '9 片新' : '16 片新'));
    let ok = true;
    for (const id of posIds(n)) ok = (await put(p, id, 0, homeOf(id, n))) && ok;
    await p.waitForTimeout(300);
    const w = await p.evaluate(() => document.querySelector('#wv').classList.contains('on') && document.querySelector('#wv h3').textContent);
    check(`⑥m ${key}：照站长那张表拼（每片在自己那一格、不转）：每片都放得进、弹出「拼图完成」`, ok && w === '拼图完成', String(w));
    // 把棋盘上的图按屏幕上的位置和转角一张张叠到一块画布上，数每个像素被几片盖住：
    //   · 两片叠在一起（> 1.3 层）：至多 4 个像素（两片接缝上的抗锯齿；直边那道黑线先拿掉，它的圆头伸出拐角）；
    //   · 没盖住（< 0.7 层）：离外圈 0.45 格以内的不算（外圈的凹口本来就是空的，最深 0.42 格），里面一个都不许有。
    const px = await p.evaluate(async () => {
      const B = document.querySelector('#board'), bw = B.offsetWidth, imgs = [...B.querySelectorAll('img[data-c]')];
      // 量的是填色的形状：直边那道黑线是描在边上的（一半在片外，圆头还伸出拐角一点），先从图里拿掉再叠
      const bare = async (im) => {
        const svg = decodeURIComponent(im.src.replace(/^data:image\/svg\+xml,/, '')).replace(/<path[^>]*stroke="#1d1619"[^>]*\/>/g, '');
        const o = new Image();
        o.style.cssText = im.style.cssText;
        o.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
        await o.decode();
        return o;
      };
      const cv = document.createElement('canvas'); cv.width = cv.height = bw;
      const x = cv.getContext('2d', { willReadFrequently: true });
      const sum = new Float32Array(bw * bw);
      for (const im0 of imgs) {
        const im = await bare(im0);
        x.clearRect(0, 0, bw, bw);
        const l = parseFloat(im.style.left), t = parseFloat(im.style.top), w = parseFloat(im.style.width);
        const deg = Number(im.style.transform.match(/rotate\((-?\d+)deg\)/)[1]);
        x.save(); x.translate(l + w / 2, t + w / 2); x.rotate((deg * Math.PI) / 180); x.drawImage(im, -w / 2, -w / 2, w, w); x.restore();
        const d = x.getImageData(0, 0, bw, bw).data;
        for (let k = 0; k < sum.length; k++) sum[k] += d[k * 4 + 3] / 255;
      }
      const n = Math.round(Math.sqrt(imgs.length)), cp = bw / (n + 1);
      const a0 = Math.ceil(cp / 2) + 2, a1 = Math.floor(cp / 2 + n * cp) - 2, g0 = Math.ceil(cp / 2 + 0.45 * cp), g1 = Math.floor(cp / 2 + n * cp - 0.45 * cp);
      let over = 0, gap = 0, area = 0;
      for (let yy = a0; yy < a1; yy++) for (let xx = a0; xx < a1; xx++) {
        const v = sum[yy * bw + xx];
        if (v > 1.3) over++;
        if (yy >= g0 && yy < g1 && xx >= g0 && xx < g1) { area++; if (v < 0.7) gap++; }
      }
      return { over, gap, area, cell: Math.round(cp) };
    });
    check(`⑥n ${key}：拼好之后相邻两片严丝合缝（叠在一起的像素 ≤ 4、里面的缝 0）`, px.over <= 4 && px.gap === 0 && px.area > 10000, JSON.stringify(px));
    await p.click('#home2');
  }
  // 两套三角形：照站长的表拼（每片在自己那一格、不转），拼完干扰片留在拼图区；再叠图数像素。
  for (const [btn, key, n] of MODES.slice(4)) {
    await p.click(btn);
    await p.waitForSelector('#game.on #tray .slot');
    const title = key === 't4' ? '三角 4 片' : '三角 9 片';
    check(`⑥o ${key}：标题写「${title}」`, (await p.textContent('#gt')) === title);
    let ok = true;
    for (const [r, k] of triCells(n)) ok = (await put(p, `${r}-${k}`, 0, triHome(`${r}-${k}`), 30, 60)) && ok;
    await p.waitForTimeout(300);
    const w = await p.evaluate(() => document.querySelector('#wv').classList.contains('on') && document.querySelector('#wv h3').textContent);
    const left = (await trayIds(p)).sort().join();
    check(`⑥p ${key}：照站长那张表拼完：每片都放得进、弹出「拼图完成」，拼图区只剩干扰片（${TRI[key].spare.join(' ')}）`, ok && w === '拼图完成' && left === TRI[key].spare.join(), `${w} · ${left}`);
    // 叠图（黑线先拿掉）：两片叠在一起的像素 ≤ 4；离大三角外圈 0.25 个边长以内不算缝（外圈凹口最深 0.21），里面的缝 0。
    const px = await p.evaluate(async (n) => {
      const B = document.querySelector('#board'), bw = B.offsetWidth, bh = B.offsetHeight, imgs = [...B.querySelectorAll('img[data-c]')];
      // 量的是填色的形状：直边那道黑线是描在边上的（一半在片外，圆头还伸出拐角一点），先从图里拿掉再叠
      const bare = async (im) => {
        const svg = decodeURIComponent(im.src.replace(/^data:image\/svg\+xml,/, '')).replace(/<path[^>]*stroke="#1d1619"[^>]*\/>/g, '');
        const o = new Image();
        o.style.cssText = im.style.cssText;
        o.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
        await o.decode();
        return o;
      };
      const cv = document.createElement('canvas'); cv.width = bw; cv.height = bh;
      const x = cv.getContext('2d', { willReadFrequently: true });
      const sum = new Float32Array(bw * bh);
      for (const im0 of imgs) {
        const im = await bare(im0);
        x.clearRect(0, 0, bw, bh);
        const l = parseFloat(im.style.left), t = parseFloat(im.style.top), w = parseFloat(im.style.width);
        const deg = Number(im.style.transform.match(/rotate\((-?\d+)deg\)/)[1]);
        x.save(); x.translate(l + w / 2, t + w / 2); x.rotate((deg * Math.PI) / 180); x.drawImage(im, -w / 2, -w / 2, w, w); x.restore();
        const d = x.getImageData(0, 0, bw, bh).data;
        for (let k = 0; k < sum.length; k++) sum[k] += d[k * 4 + 3] / 255;
      }
      // 大三角的三个角从格子的虚线上读：最上面那一格的尖、最下面一行最左 / 最右那两格的底角
      const pts = (i) => document.querySelectorAll('#board .cell')[i].getAttribute('points').split(' ').map((q) => q.split(',').map(Number));
      const apex = pts(0)[1], bl = pts((n - 1) ** 2)[0], br = pts(n * n - 1)[2];
      const L = (br[0] - bl[0]) / n, cx = (apex[0] + bl[0] + br[0]) / 3, cy = (apex[1] + bl[1] + br[1]) / 3, rin = (n * L) / (2 * Math.sqrt(3)), sc = (rin - 0.25 * L) / rin;
      const shrink = ([a, b]) => [cx + (a - cx) * sc, cy + (b - cy) * sc];
      const T = [bl, apex, br].map(shrink);
      const inT = (px, py, [a, b, c]) => { const s = (p, q) => (q[0] - p[0]) * (py - p[1]) - (q[1] - p[1]) * (px - p[0]); const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
      let over = 0, gap = 0, area = 0;
      for (let yy = 0; yy < bh; yy++) for (let xx = 0; xx < bw; xx++) {
        const v = sum[yy * bw + xx];
        if (v > 1.3) over++;
        if (inT(xx + 0.5, yy + 0.5, T)) { area++; if (v < 0.7) gap++; }
      }
      return { over, gap, area, side: Math.round(L) };
    }, n);
    check(`⑥q ${key}：拼好之后相邻两片严丝合缝（叠在一起的像素 ≤ 4、里面的缝 0）`, px.over <= 4 && px.gap === 0 && px.area > 10000, JSON.stringify(px));
    await p.click('#home2');
  }
  await ctx.close();
}

// ── ⑦ 棋盘上：拖、多选整组拖、退回、拖出棋盘回拼图区、轻点退回、Esc、暂停（验收 5）──────────────────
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
  await drag(p, 0, 0, -2, 200);
  const back = await trayIds(p);
  check('⑦c 拖出棋盘：回到拼图区最后', (await occupied(p)).length === 0 && back.at(-1) === 'A1', back.join());
  await put(p, 'A1', 0, 0);
  await put(p, 'B1', 0, 1);
  await p.mouse.click((await cellXY(p, 0)).x, (await cellXY(p, 0)).y, { button: 'right' });
  await p.mouse.click((await cellXY(p, 1)).x, (await cellXY(p, 1)).y, { button: 'right' });
  check('⑦d 右键两片：两片都框上红虚线', (await picks(p)) === 2);
  await drag(p, 0, 1, 0);
  check('⑦e 拖其中一片：整组一起往下挪一行，挪完选择清空', (await occupied(p)).join() === '3,4' && (await picks(p)) === 0, (await occupied(p)).join());
  await p.mouse.click((await cellXY(p, 3)).x, (await cellXY(p, 3)).y, { button: 'right' });
  await p.mouse.click((await cellXY(p, 4)).x, (await cellXY(p, 4)).y, { button: 'right' });
  // 拖左边那片往右两格：它自己还在棋盘上（指针也在），右边那片出界——整组退回。
  await drag(p, 3, 0, 2);
  check('⑦f 整组往右挪两格（右边那片出界）：整组退回、选择还在', (await occupied(p)).join() === '3,4' && (await picks(p)) === 2, (await occupied(p)).join());
  await p.keyboard.press('Escape');
  check('⑦g 有多选时按 Esc：先清空选择，不暂停', (await picks(p)) === 0 && !(await p.$eval('#pv', (e) => e.classList.contains('on'))));
  await drag(p, 4, 0, -1);
  check('⑦h 拖到别的拼图片上：退回', (await occupied(p)).join() === '3,4');
  await drag(p, 3, 0, 2, 250);
  const lit = await clashes(p);
  check('⑦i 拖到边对不上的空格（A1 的左边贴着 B1 的右边）：亮红灯的是第 6 格的左边', lit.join() === '5:3', lit.join());
  await p.waitForTimeout(900);
  check('⑦j 停一下之后整片退回原处', (await occupied(p)).join() === '3,4');
  // 轻点棋盘上已经放好的一片 = 退回拼图区最后（站长 12-25：「点一下已经放好的，撤回到下方，而不是转动」）。
  const d0 = await boardDeg(p, 4);
  await p.mouse.click((await cellXY(p, 4)).x, (await cellXY(p, 4)).y);
  await p.waitForTimeout(80);
  const back4 = await trayIds(p);
  check('⑦k 轻点棋盘上已经放好的一片：退回拼图区最后，转角不变（不转）', (await occupied(p)).join() === '3' && back4.at(-1) === 'B1' && turns(await trayDeg(p, 'B1')) === turns(d0), back4.join());
  await p.mouse.click((await cellXY(p, 3)).x, (await cellXY(p, 3)).y);
  await p.waitForTimeout(80);
  check('⑦l 再点另一片：也退回去，棋盘空了', (await occupied(p)).length === 0 && (await trayIds(p)).at(-1) === 'A1');
  await p.keyboard.press('Escape');
  check('⑦m 没有多选时按 Esc：暂停', await p.$eval('#pv', (e) => e.classList.contains('on')));
  await p.keyboard.press('Escape');
  check('⑦n 再按一次：继续', !(await p.$eval('#pv', (e) => e.classList.contains('on'))));
  await p.click('#pause');
  check('⑦o 右上角暂停键：弹出「已暂停」', (await p.$eval('#pv', (e) => e.classList.contains('on'))) && (await p.textContent('#pv h3')) === '已暂停');
  await p.click('#quit');
  check('⑦p 《退出》回到拼图首页', await p.$eval('#home', (e) => e.classList.contains('on')));
  await ctx.close();
}
{
  // 触屏：长按 450ms 选中、再长按取消；Android 那种「长按途中还冒一个 contextmenu」只算一次（交接说明第九节）。
  // 另外量手指的点和拖：拼图区里点一下转 90°，按住拖进格子放下（页面不能被手指拖着滚走）。
  const ctx = await context(PHONE, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '触屏');
  const cdp = await ctx.newCDPSession(p);
  await p.goto(JIG, { waitUntil: 'load' });
  await p.tap('#m9');
  await p.waitForSelector('#game.on #tray .slot');
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const d0 = await trayDeg(p, 'A1');
  await p.tap('#tray .slot[data-id="A1"]');
  check('⑦q 手指在拼图区点一下：转 90°', (await trayDeg(p, 'A1')) === d0 + 90);
  await turnTo(p, 'A1', 0);
  {
    const a = await slotXY(p, 'A1'), b = await cellXY(p, 0);
    await touch('touchStart', a.x, a.y);
    for (let k = 1; k <= 8; k++) await touch('touchMove', a.x + ((b.x - a.x) * k) / 8, a.y + ((b.y - a.y) * k) / 8);
    await touch('touchEnd', b.x, b.y);
    await p.waitForTimeout(80);
  }
  check('⑦r 手指按住拼图区那一片拖进左上角：放上了，页面没有被拖着滚走', (await occupied(p)).join() === '0' && (await p.evaluate(() => scrollY)) === 0);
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
  check('⑦s 触屏长按：选中', (await picks(p)) === 1);
  await longPress();
  check('⑦t 再长按一次：取消', (await picks(p)) === 0);
  await longPress(380);
  check('⑦u 长按途中（380ms，计时器之前）冒一个 contextmenu：只选中一次', (await picks(p)) === 1);
  await longPress(600);
  check('⑦v 长按途中（600ms，计时器之后）冒一个 contextmenu：只取消一次', (await picks(p)) === 0);
  check('⑦w 触屏长按、放下都没有把那片拖走、也没有转它', (await occupied(p)).join() === '0' && turns(await boardDeg(p, 0)) === 0);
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
      for (const [btn] of MODES) {
        await p.click(btn);
        await p.waitForSelector('#game.on #tray .slot');
        await p.click('#tray .slot >> nth=0'); // 转一片：撤销键亮起来
        if ((await over()) > 0) bad.push(`${w}×${h} ${lang} ${btn}`);
        await p.click('#pause');
        if ((await over()) > 0) bad.push(`${w}×${h} ${lang} ${btn} 暂停`);
        await p.click('#quit');
      }
      await ctx.close();
    }
  }
  check('⑧a 五个尺寸 × 三种语言 × 首页 / 四种模式 / 暂停：一处横向滚动都没有', bad.length === 0, bad.join('；'));
}

// ── ⑩ 撤销 / 恢复 ──────────────────────────────────────────────────────────────────────
{
  const ctx = await context(DESK, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '撤销');
  await p.goto(JIG, { waitUntil: 'load' });
  await p.click('#m9n');
  await p.waitForSelector('#game.on #tray .slot');
  const bar = await p.$$eval('.tools > *', (els) => els.map((e) => ({ id: e.id, svg: !!e.querySelector('svg'), text: e.textContent.trim() })));
  check('⑩a 工具栏只有两颗图标：撤销、恢复（没有字；原来那两颗旋转键没了）', bar.map((b) => b.id).join() === 'undo,redo' && bar.every((b) => b.svg && !b.text) && !(await p.$('#rl')) && !(await p.$('#rr')), JSON.stringify(bar));
  check('⑩b 一开局：两颗都是灰的（没有可撤销的，也没有撤销过）', JSON.stringify(await tools(p)) === '{"undo":false,"redo":false}');
  const order0 = await trayIds(p);
  const d0 = await trayDeg(p, 'B2');
  await p.mouse.click((await slotXY(p, 'B2')).x, (await slotXY(p, 'B2')).y);
  check('⑩c 转一片：撤销亮了，恢复还是灰的', JSON.stringify(await tools(p)) === '{"undo":true,"redo":false}' && (await trayDeg(p, 'B2')) === d0 + 90);
  await p.click('#undo');
  check('⑩d 撤销：转角回去；没得再撤销了（撤销变灰），恢复亮了', turns(await trayDeg(p, 'B2')) === turns(d0) && JSON.stringify(await tools(p)) === '{"undo":false,"redo":true}');
  await p.click('#redo');
  check('⑩e 恢复：又转回去了；恢复变灰', turns(await trayDeg(p, 'B2')) === turns(d0 + 90) && JSON.stringify(await tools(p)) === '{"undo":true,"redo":false}');
  // 放一片、挪一片、轻点退回拼图区、再放回去、拖出棋盘：每样都是一步，撤销按倒序一步一步退回去。
  await put(p, 'A1', 0, 0);
  const afterPut = { occ: (await occupied(p)).join(), tray: (await trayIds(p)).join() };
  await drag(p, 0, 1, 1, 100);
  const movedDeg = await boardDeg(p, 4);
  await p.mouse.click((await cellXY(p, 4)).x, (await cellXY(p, 4)).y);
  check('⑩f 放 → 挪到正中 → 轻点：A1 退回拼图区最后', (await occupied(p)).length === 0 && (await trayIds(p)).at(-1) === 'A1');
  await p.click('#undo');
  check('⑩g 撤销一步：A1 回到正中，转角没变', (await occupied(p)).join() === '4' && (await boardDeg(p, 4)) === movedDeg);
  await drag(p, 4, 0, -3, 200);
  const outEmpty = (await occupied(p)).length === 0;
  await p.click('#undo');
  check('⑩h 拖出棋盘也是一步：退回拼图区，撤销又回到正中', outEmpty && (await occupied(p)).join() === '4');
  await p.click('#undo');
  check('⑩i 再撤销：挪的那一下退掉，回左上角', (await occupied(p)).join() === '0');
  await p.click('#undo');
  check('⑩j 再撤销：放的那一下退掉，A1 回到拼图区原来的位置', (await occupied(p)).length === 0 && (await trayIds(p)).join() === order0.join());
  await p.keyboard.press('Control+Shift+Z');
  check('⑩k Ctrl+Shift+Z：恢复一步（A1 又放回左上角，拼图区和放完那一刻一样）', (await occupied(p)).join() === afterPut.occ && (await trayIds(p)).join() === afterPut.tray);
  await p.keyboard.press('Control+y');
  check('⑩l Ctrl+Y：再恢复一步（挪到正中）', (await occupied(p)).join() === '4');
  await p.keyboard.press('Control+z');
  check('⑩m Ctrl+Z：撤销一步', (await occupied(p)).join() === '0' && (await tools(p)).redo);
  // 撤销之后又动了：恢复那条路作废（变灰）
  await p.mouse.click((await slotXY(p, 'C3')).x, (await slotXY(p, 'C3')).y);
  check('⑩n 撤销之后又做了别的：恢复变灰、点了也没反应', !(await tools(p)).redo);
  await p.click('#redo', { force: true });
  check('⑩o （点灰掉的恢复键：什么都不变）', (await occupied(p)).join() === '0');
  // 放不进被退回的那一下不算一步：撤销退掉的是它前面那一步
  // 挑一个和 B1 现在的转角不同、又对不上的角度：保证真的点了至少一下（那一下就是「它前面那一步」）
  const cur = turns(await trayDeg(p, 'B1'));
  const bad = [0, 1, 2, 3].find((r) => r !== cur && !mate(edgeAt('9n', 'A1', 0, 1), edgeAt('9n', 'B1', r, 3)));
  await turnTo(p, 'B1', bad);
  await mdrag(p, await slotXY(p, 'B1'), await cellXY(p, 1));
  await p.waitForTimeout(50);
  const turnedB1 = turns(await trayDeg(p, 'B1'));
  await p.click('#undo');
  check('⑩p 放不进被退回的那一下不算一步：撤销退掉的是它前面那一下（B1 转的那一下）', (await occupied(p)).join() === '0' && turns(await trayDeg(p, 'B1')) === (turnedB1 + 3) % 4);
  // 没有上限：连转 60 下，撤销 60 下回到原样，再撤销下去直到撤销变灰
  const before = { deg: await trayDeg(p, 'C2'), occ: (await occupied(p)).join() };
  const sxy = await slotXY(p, 'C2');
  for (let k = 0; k < 60; k++) await p.mouse.click(sxy.x, sxy.y);
  for (let k = 0; k < 60; k++) await p.click('#undo');
  check('⑩q 不限次数：转 60 下、撤销 60 下，转角回到原样', (await trayDeg(p, 'C2')) === before.deg && (await occupied(p)).join() === before.occ);
  let left = 0;
  while ((await tools(p)).undo && left < 200) { await p.click('#undo'); left++; }
  check('⑩r 一直撤销到开局那一刻：撤销变灰，棋盘是空的、拼图区回到开局的次序', !(await tools(p)).undo && (await occupied(p)).length === 0 && (await trayIds(p)).join() === order0.join(), `又撤销了 ${left} 步`);
  check('⑩s 那时候恢复是亮的（一路撤销过来，可以一路恢复回去）', (await tools(p)).redo);
  await p.click('#pause');
  await p.click('#quit');
  await p.click('#m9n');
  await p.waitForSelector('#game.on #tray .slot');
  check('⑩t 退出再开一局：两颗又都是灰的', JSON.stringify(await tools(p)) === '{"undo":false,"redo":false}');
  await ctx.close();
}

// ── ⑪ 红灯在减弱动态效果时是静止的 ────────────────────────────────────────────────────────
{
  const ctx = await context(DESK, { slides_lang: 'zhHans', slides_theme_paint: 'dark' });
  const p = watch(await ctx.newPage(), '红灯·静止');
  await p.goto(JIG, { waitUntil: 'load' });
  await p.click('#m16n');
  await p.waitForSelector('#game.on #tray .slot');
  await put(p, 'A1', 0, 0);
  const bad = [0, 1, 2, 3].find((r) => !mate(edgeAt('16n', 'A1', 0, 2), edgeAt('16n', 'A2', r, 0)));
  await turnTo(p, 'A2', bad);
  await mdrag(p, await slotXY(p, 'A2'), await cellXY(p, 4));
  await p.waitForTimeout(100);
  const s = await p.evaluate(() => { const e = document.querySelector('#board .clash'); const c = e && getComputedStyle(e); return e && { i: e.dataset.i, side: e.dataset.side, anim: c.animationName, op: c.opacity, bg: c.backgroundColor }; });
  check('⑪a 减弱动态效果 + 深色：16 片新 A2 放到 A1 底下对不上，亮的是第 5 格的上边，静止不呼吸、看得清', s && s.i === '4' && s.side === '0' && s.anim === 'none' && s.op === '1' && /rgb\(255, 90, 76\)/.test(s.bg), JSON.stringify(s));
  await ctx.close();
}

// ── ⑫ 三角形：拼图区点一下转 60°、尖的方向不对放不进、边对不上亮红灯、整组挪、轻点退回 ─────────────────────
{
  const ctx = await context({ viewport: { width: 1280, height: 1100 } }, { slides_lang: 'zhHans' });
  const p = watch(await ctx.newPage(), '三角');
  await p.goto(JIG, { waitUntil: 'load' });
  await p.click('#mt9');
  await p.waitForSelector('#game.on #tray .slot');
  const cellNo = (i) => p.evaluate((i) => document.querySelectorAll('#board .cell')[i].classList.contains('no'), i);
  const d0 = await trayDeg(p, '3-1');
  await p.mouse.click((await slotXY(p, '3-1')).x, (await slotXY(p, '3-1')).y);
  check('⑫a 拼图区里点一下：转 60°（尖朝上的转成尖朝下）', (await trayDeg(p, '3-1')) === d0 + 60);
  await turnTo(p, '3-1', 1, 60);
  await mdrag(p, await slotXY(p, '3-1'), await cellXY(p, 4));
  await p.waitForTimeout(80);
  check('⑫b 尖朝下的拖进尖朝上的格子（第 3 行第 1 格）：放不进，那一格闪一下，回拼图区', (await occupied(p)).length === 0 && (await cellNo(4)) && (await trayIds(p)).includes('3-1'));
  check('⑫c 转回尖朝上就放得进', await put(p, '3-1', 0, 4, 30, 60));
  await turnTo(p, '3-2', 2, 60);   // 转 120°：还是尖朝下，可三条边换了位置
  await mdrag(p, await slotXY(p, '3-2'), await cellXY(p, 5));
  await p.waitForTimeout(150);
  const lit = await clashes(p);
  check('⑫d 尖的方向对、边对不上：那一片停在格子里，亮红灯的是第 3 行第 2 格的左边（朝 210°）', lit.join() === '5:210' && !!(await p.$('.ghost.held')), lit.join());
  await p.waitForTimeout(900);
  check('⑫e 转对了就放得进', (await put(p, '3-2', 0, 5, 30, 60)) && (await occupied(p)).join() === '4,5');
  await p.mouse.click((await cellXY(p, 4)).x, (await cellXY(p, 4)).y, { button: 'right' });
  await p.mouse.click((await cellXY(p, 5)).x, (await cellXY(p, 5)).y, { button: 'right' });
  check('⑫f 右键两片：两片都描上虚线', (await picks(p)) === 2);
  await mdrag(p, await cellXY(p, 4), await cellXY(p, 1));
  await p.waitForTimeout(100);
  check('⑫g 拖其中一片：整组照它挪（第 3 行 → 第 2 行），挪完选择清空', (await occupied(p)).join() === '1,2' && (await picks(p)) === 0, (await occupied(p)).join());
  await mdrag(p, await cellXY(p, 1), await cellXY(p, 7));
  await p.waitForTimeout(450);
  check('⑫h 棋盘上把尖朝上的那片拖到尖朝下的空格：退回、那一格闪一下', (await occupied(p)).join() === '1,2' && (await cellNo(7)));
  await p.mouse.click((await cellXY(p, 2)).x, (await cellXY(p, 2)).y);
  await p.waitForTimeout(80);
  const t = await trayIds(p);
  check('⑫i 轻点棋盘上已经放好的一片：退回拼图区最后、不转', (await occupied(p)).join() === '1' && t.at(-1) === '3-2' && turns(await trayDeg(p, '3-2'), 60) === 0, t.join());
  await p.click('#undo');
  check('⑫j 撤销：那一片回到格子里', (await occupied(p)).join() === '1,2');
  await ctx.close();
}

check('⑨ 以上所有页面：没有脚本错误、控制台没有 error', errs.length === 0, errs.slice(0, 5).join(' | '));

await browser.close();
console.log(fail ? `\n${fail} 条没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
