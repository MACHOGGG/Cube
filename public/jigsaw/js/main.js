/**
 * JigDrop（暂名）网页模拟：界面和流程。
 *
 * 三屏，照站长的设计图（iPhone 17 Pro，402 × 874；首页 12-29 换成 UI 2.0，信息页、游戏页还是 UI 1.0）：
 *   ① 首页：章节条，点一下就地展开这一章的十关  #/（#/c/1 = 首页、把第 1 章展开）
 *   ② 信息页  #/info      ③ 游戏页  #/p/1/A（暂停菜单、过关是游戏页上的浮层）
 * UI 1.0 里单独的章节页（A–J 十条）12-29 并进了首页。
 *
 * 尺寸一律写「设计图上的像素」，乘 --u（= 屏幕宽 / 402，电脑上封顶 1）。章节条、关卡条里的数字和字母用 SVG 文字画，
 * 基线和设计图逐像素对得上（设计图本身就是 SVG，tspan 的 y 就是基线）。
 *
 * 数据驱动：章节清单在 chapters/index.json，每章一份 JSON（格式照每章的制作说明）。加一章 = 加一份 JSON + 清单里写上
 * 文件名，不改这里。板面又高又窄的（第二章那一列）自动换成「板面在左、手牌区在右」的排法（layout()）。
 *
 * 设计图上写在括号里的、执行说明里标【待填写】的，先按理解做了，都在这个文件里以「（待定）」注明，方便以后找。
 */
import * as E from './engine.js';
import * as S from './store.js';
import { LANGS, LANG_NAME, HTML_LANG, guessLang, t } from './i18n.js';

const qs = new URLSearchParams(location.search);
export const DEV = qs.has('dev') && qs.get('dev') !== '0';
const app = document.getElementById('app');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// 放不进那一下（照原来那张拼图页）：片在落点停 HOLD_MS 再回去；对不上的边亮 CLASH_MS（呼吸三下）。
const HOLD_MS = 650, CLASH_MS = 3000;

let manifest = null;
let shop = null; // App 里的购买窗口（jigsaw-app/web/shop.js）；网页版没有这个文件，一直是 null
const chapters = {}; // 章号 → buildChapter() 的结果
let store = S.load();
const st = store.settings;
if (!LANGS.includes(st.lang)) st.lang = guessLang();
if (st.haptic == null) st.haptic = true;
if (st.palette == null) st.palette = 0;
const L = () => t(st.lang);
const persist = () => S.save(store);
// 门和开发者模式从这里看当前这一局（只读用）。
window.__jd = { game: null, E };

/* ── 尺寸 ───────────────────────────────────────────────────────────────── */

let U = 1;
function measure() {
  U = Math.min(window.innerWidth, 402) / 402;
  document.documentElement.style.setProperty('--u', U + 'px');
}
measure();
const px = (n) => `calc(${n} * var(--u))`;
/** env(safe-area-inset-top / bottom) 的实际像素（打包成 App 后刘海、底部横条要让开；浏览器里通常是 0）。 */
function safeInsets() {
  const p = document.getElementById('sa-probe');
  const cs = p ? getComputedStyle(p) : null;
  return { top: cs ? parseFloat(cs.paddingTop) || 0 : 0, bottom: cs ? parseFloat(cs.paddingBottom) || 0 : 0 };
}

/* ── 颜色 ───────────────────────────────────────────────────────────────── */

// 片的颜色（12-27「改改」那一版制作说明）：沿用原来那张拼图页（/jigsaw-old/）那一套，数据里每片的 color 只是默认值，每次打开
// 一关从这一套里随机重新发（Game.dealColors）。这十种就是两章数据里出现过的那十种（= 原来那一页九色那一套，再加十六色里的橄榄
// 绿；第二章第 7 关十片，九种不够发）。颜色不是规则，只用来区分片。
// 第 9–12 章（12-29）一关最多 17 片，十种要撞好几对：照那几章答案图里用的，再加三种（#D44D19、#DE5E7C、#E8B46E，原来那一页
// 十六色里那三种的近色），共 13 种。17 片的关还是会有几片同色——答案图上也是这样。
const BASE = ['#1431A3', '#20880F', '#A93C3B', '#343030', '#C16318', '#5173ED', '#7D1199', '#9A9A9A', '#89640F', '#536A1B', '#D44D19', '#DE5E7C', '#E8B46E'];
// 更多配色有哪几套（待定）：先放两套，和上面一格一格对应（发到第几种，换了配色还是第几种）。
const PALETTES = [
  BASE,
  ['#3E8EDE', '#43B05C', '#E5534B', '#4A4A4A', '#F2994A', '#7FB3FF', '#B57EDC', '#B4B4B4', '#D4A72C', '#8DB33A', '#2BB3A3', '#E86A92', '#8E5A3C'],
  ['#7A8CAB', '#7F9C82', '#B98584', '#6B6767', '#BC9A80', '#97A9D6', '#9D8AA8', '#ABABAB', '#B39E6E', '#97A37A', '#8FA9A3', '#C4A6A0', '#A39171'],
];
// 色盲友好（待定）：Okabe–Ito 八色（对各种色觉都分得开）再补两种，第 9–12 章再补三种 Paul Tol 那一套里的；十片以上的关总有几片只能靠明暗分。片上不写字母（站长 12-27：
// 「色盲友好模式中板块不需要加字母」），红线另加虚线（style.css 的 .cb .clash），不靠颜色也认得出。
const CB_COLORS = ['#0072B2', '#009E73', '#D55E00', '#000000', '#E69F00', '#56B4E9', '#CC79A7', '#9A9A9A', '#F0E442', '#5D3A9B', '#882255', '#44AA99', '#DDCC77'];
const BALL_COLOR = '#E53935';
const colorAt = (i) => (st.cb ? CB_COLORS : PALETTES[st.palette] || BASE)[i % BASE.length];

/* ── 图标（设计图上「（xx icon）」的地方，先配上） ──────────────────────── */

const ICON = {
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  restart: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 3.5V9h-5.5"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  save: '<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v5h7V3"/><path d="M8 21v-6h8v6"/>',
  back: '<path d="M15 18 9 12l6-6"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  next: '<path d="M8 5.5v13l10.5-6.5z" fill="#fff"/>',
};
const icon = (k, size = 24, sw = 2.3) =>
  `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="#fff" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// UI 2.0 首页右上角那颗：56 × 56（设计图 r28），里面的 i 照设计图（圆点 r9.5、竖条 10 × 20 圆头），设计图上圆点往左偏了 0.52，收回到正中。
const I_BTN2 = '<svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="28" class="f-btn"/><circle cx="28" cy="15.5" r="9.5" fill="#fff"/><rect x="23" y="29" width="10" height="20" rx="5" fill="#fff"/></svg>';
const PAUSE_BTN = '<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" class="f-btn"/><rect x="14" y="17" width="10" height="20" rx="5" fill="#fff"/><rect x="30" y="17" width="10" height="20" rx="5" fill="#fff"/></svg>';
const roundBtn = (k) => `<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" class="f-btn"/><g transform="translate(14 14) scale(1.0833)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</g></svg>`;

/* ── UI 2.0 首页的形状（照 JigDrop UI 2.0 那三张 SVG） ─────────────────────── */

// 设计图的圆角不是圆弧，是 Sketch 的「平滑圆角」：每个角三段贝塞尔，从边上离角 E 的地方弯进去。下面这一组是从章节条那条路径
// （371 × 61.86，E = 25.45）量出来、除以 E 的；关卡格（E 16.67）、用时牌（E 15.38）照同一组缩放——和设计图里各自那条路径差不到
// 0.12 像素。CSS 的 border-radius 只有圆弧，画不出这个形状，所以这几样都用 SVG 路径画。
const SQ = [[0.658566, 0, 0.527074, 0.036473, 0.402006, 0.104962], [0.273947, 0.173451, 0.173451, 0.273947, 0.104962, 0.402006], [0.036473, 0.527074, 0, 0.658566, 0, 1]];
function rrPath(x, y, w, h, E0) {
  const e = Math.min(E0, w / 2, h / 2), f = (v) => +v.toFixed(3);
  // 一个角：K 是角上那一点，a 指回来时那条边、b 指出去那条边（单位向量）；每个点 = K + a·SQ[k]·e + b·SQ[k+1]·e。
  const corner = (K, a, b) => SQ.map((c) => 'C' + [0, 2, 4].map((k) => `${f(K[0] + (a[0] * c[k] + b[0] * c[k + 1]) * e)},${f(K[1] + (a[1] * c[k] + b[1] * c[k + 1]) * e)}`).join(' ')).join(' ');
  return `M${f(x + e)},${f(y)} L${f(x + w - e)},${f(y)} ${corner([x + w, y], [-1, 0], [0, 1])}`
    + ` L${f(x + w)},${f(y + h - e)} ${corner([x + w, y + h], [0, -1], [-1, 0])}`
    + ` L${f(x + e)},${f(y + h)} ${corner([x, y + h], [1, 0], [0, -1])}`
    + ` L${f(x)},${f(y + e)} ${corner([x, y], [0, 1], [1, 0])} Z`;
}
// 章节条右边那颗朝下的圆角三角：设计图上那条路径原样搬来（尖朝上画的，设计图转了 180°），挪到外框中心在原点。
const TRI_D = 'M367.346759,154.447576 C368.075073,154.826651 368.669091,155.420669 369.048166,156.148983 L376.661213,170.775883 C377.681149,172.735481 376.919403,175.150871 374.959805,176.170808 C374.389479,176.467652 373.756,176.622642 373.113047,176.622642 L357.886953,176.622642 C355.677814,176.622642 353.886953,174.831781 353.886953,172.622642 C353.886953,171.979688 354.041942,171.346209 354.338787,170.775883 L361.951834,156.148983 C362.971771,154.189385 365.387161,153.427639 367.346759,154.447576 Z';
const TRI_C = [365.784, 165.025];
// 尺寸（设计图像素）：章节条 371 × 61.86；条与条之间 12.37；关卡格 49.67 × 49.78，横着隔 12.41、竖着隔 12.44（设计图就是这几个数）。
const BAR = { w: 371, h: 61.86, e: 25.451, gap: 12.37 };
const TILE = { w: 49.67, h: 49.78, e: 16.665, gx: 12.41, gy: 12.44 };
// 骰子点（相对格子中心）。设计图上每一颗都往右下偏了 0.62，收回到正中（站长 12-29：没对齐的按居中）；两点一排、四点、五点
// 的格距 9.31 / 9.33 统一成 9.32，三列那几种照设计图 13.66 / 12.44（六点两排 ±6.22）。三点、七点、八点的摆法照设计图。
const PIPS = (() => {
  const a = 9.32, X = 13.66, Y = 12.44, y6 = 6.22;
  const row = (y, xs) => xs.map((x) => [x, y]);
  return [
    [[0, 0]],
    row(0, [-a, a]),
    [[-a, -a], [a, -a], [a, a]],
    [[-a, -a], [a, -a], [-a, a], [a, a]],
    [[-a, -a], [a, -a], [0, 0], [-a, a], [a, a]],
    [...row(-y6, [-X, 0, X]), ...row(y6, [-X, 0, X])],
    [...row(-Y, [-X, 0, X]), ...row(0, [-X, 0, X]), ...row(Y, [-X])],
    [...row(-Y, [-X, 0, X]), ...row(0, [-X, 0, X]), ...row(Y, [-X, 0])],
    [...row(-Y, [-X, 0, X]), ...row(0, [-X, 0, X]), ...row(Y, [-X, 0, X])],
  ];
})();
const PIP_R = 5.59, PIP10_R = 14.28; // 第十关是一颗大圆点
// 每一章的颜色（UI 2.0）：第 1–3 章照设计图；第 4 章起设计图上还没有（待定，先配五种看得清白字的）。没有的章节轮着用。
const CHAP_COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)'];
const chapColor = (n) => CHAP_COLORS[(n - 1) % CHAP_COLORS.length];

/* ── 小工具 ─────────────────────────────────────────────────────────────── */

export function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p2(m)}:${p2(x)}` : `${p2(m)}:${p2(x)}`;
}
function toast(msg) {
  let el = document.querySelector('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = msg;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => el.classList.remove('show'), 1700);
}
function buzz(pattern) {
  // iPhone 的 Safari 不支持网页震动；打包成 App 之后改接系统的触觉反馈（Capacitor Haptics）。
  if (st.haptic && navigator.vibrate) { try { navigator.vibrate(pattern); } catch (e) { /* */ } }
}
function nope(el) {
  if (!el) return;
  el.classList.remove('nope');
  void el.offsetWidth;
  el.classList.add('nope');
  buzz(25);
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ── 数据 ───────────────────────────────────────────────────────────────── */

async function loadManifest() {
  if (manifest) return manifest;
  const r = await fetch('chapters/index.json', { cache: 'no-cache' });
  manifest = await r.json();
  return manifest;
}
async function loadChapter(n) {
  if (chapters[n]) return chapters[n];
  const m = await loadManifest();
  const c = m.chapters.find((x) => x.number === n);
  if (!c || !c.file) return null;
  const r = await fetch('chapters/' + c.file, { cache: 'no-cache' });
  chapters[n] = E.buildChapter(await r.json());
  return chapters[n];
}
const keyOf = (n, letter) => `${n}-${letter}`;
const isDone = (n, letter) => !!store.done[keyOf(n, letter)];
function levelState(ch, i) {
  const lv = ch.levels[i];
  if (isPaid(ch.number, i)) return 'paid';
  if (isDone(ch.number, lv.letter)) return 'done';
  if (DEV || i === 0 || isDone(ch.number, ch.levels[i - 1].letter)) return 'open';
  return 'locked';
}
/**
 * 付费从哪一关开始：清单里 paywall = {"chapter": 7, "level": "A", "enforce": false}——站长 12-29 定的：第 1–6 章免费，第 7 章起预设
 * 是付费章节（交来的《设计要求总览》写「第 9 章起」，以站长这句为准），但**网页模拟里照样点开就能玩**，所以 enforce 是 false、这里
 * 一律回 false。做成 App 的时候：点付费章跳出购买界面；没买也能进去看每章第一关的内容，但不能玩（那时候再实现，见《JigDrop上手指南》）。
 * enforce 改成 true，网页模拟里就按旧的占位锁起来（深灰条、点了说「付费」，开发者面板能「假装已购买」）。
 */
function isPaid(n, i) {
  const pw = manifest && manifest.paywall;
  if (!pw || !pw.enforce || st.purchased) return false;
  const li = typeof pw.level === 'string' ? pw.level.charCodeAt(0) - 65 : (pw.level || 1) - 1;
  return n > pw.chapter || (n === pw.chapter && i >= li);
}

/* ── 路由 ───────────────────────────────────────────────────────────────── */

let cleanup = null;
const navStack = [];
function go(h) { location.hash = h; }
function back(fallback) {
  if (navStack.length > 1) history.back();
  else location.replace('#' + fallback);
}
async function route() {
  const h = location.hash.replace(/^#\/?/, '');
  if (navStack[navStack.length - 2] === h) navStack.pop();
  else if (navStack[navStack.length - 1] !== h) navStack.push(h);
  if (cleanup) { const c = cleanup; cleanup = null; c(); }
  document.documentElement.classList.remove('in-game');
  document.documentElement.lang = HTML_LANG[st.lang];
  const [a, b, c] = h.split('/');
  await loadManifest();
  if (a === 'info') return renderInfo();
  if (a === 'c' && b) return renderHome(+b);
  if (a === 'p' && b && c) return renderPlay(+b, c);
  return renderHome();
}
window.addEventListener('hashchange', route);

/* ── ① 首页（UI 2.0）：章节条，点一下就地展开这一章的十关 ──────────────────── */

// 哪几章展开着：只记在这一次打开的页面里（不存档）。从一关里出来回到 #/c/N，那一章照样展开着。设计图第三张两章同时展开，
// 所以是一组，不是「只开一个」。
const openChaps = new Set();
// 纵向尺寸（设计图像素）：标题条顶 53、高 61.86；章节条从标题条下面隔 12.37 开始，条与条之间也是 12.37（设计图第一张前六条
// 隔 12.37、后三条隔 9.14，统一成 12.37）。展开的十格上下各留 24.69（设计图第三张 24.91 / 24.46，第二张 25.14 / 30.23，取第三张
// 的平均）。底下三颗圆点在最后一条下面 25（圆心再往下 16）。
const HEAD_Y = 53, PAD_T = 24.69;
function chapInfo(c, ch) {
  if (!c.file || !ch) return { kind: 'soon', done: 0 };
  if (isPaid(c.number, 0)) return { kind: 'paid', done: 0 };
  const done = ch.levels.filter((lv) => isDone(c.number, lv.letter)).length;
  const total = ch.levels.reduce((t, lv) => t + ((store.done[keyOf(c.number, lv.letter)] || {}).best || 0), 0);
  return { kind: done === ch.levels.length ? 'full' : done ? 'part' : 'none', done, total, n: ch.levels.length };
}
function barSVG(c, info, y, open) {
  const X = 16, W = BAR.w, H = BAR.h, col = chapColor(c.number);
  let body;
  // 四种样子（设计图第一张）：做完 = 整条章节色 + 用时牌（这一章十关最佳用时之和，待定）；做了一部分 = 白条 + 章节色那一段
  // （宽 = 圆角 + 其余 × 做完几关 / 十，第 2 章 4 关 164、第 3 章 6 关 232，两处都对得上）；还没做 = 灰条；没内容 / 付费 = 深灰条，
  // 三角描蓝边（灰条以上描深灰边）。
  if (info.kind === 'full') body = `<path d="${rrPath(X, y, W, H, BAR.e)}" style="fill:${col}"/>`;
  else if (info.kind === 'part') body = `<path d="${rrPath(X, y, W, H, BAR.e)}" fill="#fff"/><path d="${rrPath(X, y, BAR.e + (W - BAR.e) * info.done / info.n, H, BAR.e)}" style="fill:${col}"/>`;
  else body = `<path d="${rrPath(X, y, W, H, BAR.e)}" class="${info.kind === 'none' ? 'f-gray' : 'f-dark'}"/>`;
  const badge = info.kind === 'full' ? `<path d="${rrPath(254, y + 8.93, 86, 44, 15.38)}" class="f-btn"/><text x="297" y="${y + 38}" text-anchor="middle" class="num" font-size="23" fill="#fff">${fmtTime(info.total)}</text>` : '';
  const dark = info.kind === 'soon' || info.kind === 'paid';
  // 三角：设计图上那条路径转 180°（尖朝下），转的中心（三角的重心）对着条的竖直中线，横着离条的右端 21.5。展开着的那一章不转
  // （尖朝上，站长 12-29）。
  const tri = `<g class="tri" data-tx="${X + 349.5}" data-ty="${y + H / 2}" transform="${triAt(X + 349.5, y + H / 2, open ? 0 : 180)}"><path d="${TRI_D}" fill="#fff" stroke-width="4" class="${dark ? 's-blue' : 's-dark'}"/></g>`;
  return body + `<text x="32" y="${y + 48}" class="num" font-size="50" fill="#fff">${c.number}</text>` + badge + tri;
}
const triAt = (tx, ty, deg) => `translate(${tx} ${ty}) rotate(${+deg.toFixed(2)}) translate(${-TRI_C[0]} ${-TRI_C[1]})`;
/** 三角转个方向：SVG 里的 <g> 用 CSS transform 转不准中心（transform-origin 认的是整张 svg 的原点），所以逐帧改它的 transform。 */
function turnTri(g, from, to, ms) {
  const tx = +g.dataset.tx, ty = +g.dataset.ty, t0 = performance.now();
  // 回弹：末尾冲过去一点再回来（easeOutBack）。
  const ease = (t) => { const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms);
    g.setAttribute('transform', triAt(tx, ty, from + (to - from) * ease(t)));
    if (t < 1 && g.isConnected) requestAnimationFrame(step);
  };
  g.setAttribute('transform', triAt(tx, ty, from));
  requestAnimationFrame(step);
}
function tileSVG(x, y, i, done, col) {
  const cx = x + TILE.w / 2, cy = y + TILE.h / 2;
  const bg = done ? `style="fill:${col}"` : 'fill="#fff"', dot = done ? 'fill="#fff"' : `style="fill:${col}"`;
  const pips = i === 9 ? `<circle cx="${cx}" cy="${cy}" r="${PIP10_R}" ${dot}/>` : PIPS[i].map(([dx, dy]) => `<circle cx="${+(cx + dx).toFixed(2)}" cy="${+(cy + dy).toFixed(2)}" r="${PIP_R}" ${dot}/>`).join('');
  return `<path d="${rrPath(x, y, TILE.w, TILE.h, TILE.e)}" ${bg}/>${pips}`;
}
const homeScroll = {};
async function renderHome(expand) {
  if (expand) openChaps.add(expand);
  const keepY = renderHome.again ? window.scrollY : 0;
  renderHome.again = false;
  const m = await loadManifest();
  const T = L();
  const rows = [];
  let y = HEAD_Y + BAR.h + BAR.gap;
  for (const c of m.chapters) {
    const ch = c.file ? await loadChapter(c.number) : null;
    const info = chapInfo(c, ch);
    const open = !!ch && info.kind !== 'paid' && openChaps.has(c.number);
    const label = T.chapter(c.number) + (info.kind === 'soon' ? ' · ' + T.soon : info.kind === 'paid' ? ' · ' + (shop ? shop.title() : T.paid) : info.kind === 'full' ? ' · ' + fmtTime(info.total) : ` · ${info.done}/${info.n}`);
    rows.push(`<button class="chap" data-n="${c.number}" data-kind="${info.kind}" style="top:${px(y)}" aria-label="${esc(label)}"${ch && info.kind !== 'paid' ? ` aria-expanded="${open}"` : ''}>
      <svg viewBox="16 ${y} ${BAR.w} ${BAR.h}" aria-hidden="true">${barSVG(c, info, y, open)}</svg></button>`);
    y += BAR.h;
    if (open) {
      y += PAD_T;
      const x0 = 201 - (5 * TILE.w + 4 * TILE.gx) / 2;
      ch.levels.forEach((lv, i) => {
        const s = levelState(ch, i), tx = x0 + (i % 5) * (TILE.w + TILE.gx), ty = y + Math.floor(i / 5) * (TILE.h + TILE.gy);
        const rec = store.done[keyOf(c.number, lv.letter)];
        rows.push(`<button class="tile" data-n="${c.number}" data-i="${i}" data-state="${s}" style="left:${px(tx)};top:${px(ty)}" aria-label="${esc(T.level(c.number, lv.letter))}${rec ? ' · ' + fmtTime(rec.best) : s === 'locked' ? ' · ' + esc(T.locked) : ''}"${s === 'locked' || s === 'paid' ? ' aria-disabled="true"' : ''}>
          <svg viewBox="${tx} ${ty} ${TILE.w} ${TILE.h}" aria-hidden="true">${tileSVG(tx, ty, i, s === 'done', chapColor(c.number))}</svg></button>`);
      });
      y += Math.ceil(ch.levels.length / 5) * (TILE.h + TILE.gy) - TILE.gy + PAD_T;
    }
    y += BAR.gap;
  }
  // 底下那三颗圆点：三张设计图里都在 y 799，展开之后列表变长也不动——它钉在屏幕底边（离底 59），列表在它上面滚。站长 12-29：
  // 下面不要一刀切断，渐变淡没；三颗点的意思是「下面还有」，点一下把下面的内容滑上来（和手指往上滑一样）。
  // 底栏：圆点上面 12.37 起是实心底色，再往上 48 是渐变（从透明到底色）。列表最后一条滚到底时停在渐变上面。
  const FADE = 48, FOOT = 874 - (783 - BAR.gap) + FADE;
  const dots = `<div class="foot" style="height:calc(${FOOT} * var(--u) + env(safe-area-inset-bottom, 0px));--fade:calc(${FADE} * var(--u))"><button class="more" id="moreBtn" aria-label="${esc(T.more)}"><svg viewBox="120 783 162 32" aria-hidden="true">${[152, 201, 250].map((x) => `<circle cx="${x}" cy="799" r="16" class="f-dark"/>`).join('')}</svg></button></div>`;
  app.innerHTML = `<main class="screen home" style="height:${px(y + FOOT)}">
    <h1 class="title" style="top:${px(HEAD_Y)}"><svg viewBox="0 0 300 62" aria-hidden="true"><path d="${rrPath(0, 0, 300, 61.86, BAR.e)}" class="f-title"/><text x="51" y="46" class="brand" font-size="39" fill="#fff">JigDrop</text></svg><span class="sr">JigDrop</span></h1>
    <button class="ibtn" id="infoBtn" style="top:${px(HEAD_Y + BAR.h / 2 - 28)}" aria-label="${esc(T.info)}">${I_BTN2}</button>
    ${rows.join('')}${dots}
  </main>`;
  window.scrollTo(0, keepY);
  // 从一关退出来（#/c/N）：那一章的十格要是被底栏挡住，滚到它的章节条排在标题条下面那个位置。
  if (expand && !keepY) {
    const tiles = app.querySelectorAll(`.tile[data-n="${expand}"]`), bar = app.querySelector(`.chap[data-n="${expand}"]`);
    const last = tiles[tiles.length - 1];
    if (bar && last && last.getBoundingClientRect().bottom > window.innerHeight - FOOT * U) {
      window.scrollTo(0, bar.getBoundingClientRect().top - (HEAD_Y + BAR.h + BAR.gap) * U);
    }
  }
  app.querySelector('#infoBtn').onclick = () => go('/info');
  // 下面没有更多了，三颗圆点藏起来（站长 12-29）；往回滑、或者展开一章之后下面又有东西了，再出来。
  const foot = app.querySelector('.foot');
  const atEnd = () => foot.classList.toggle('end', window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2);
  atEnd();
  window.removeEventListener('scroll', homeScroll.fn || atEnd);
  window.removeEventListener('resize', homeScroll.fn || atEnd);
  homeScroll.fn = atEnd;
  window.addEventListener('scroll', atEnd, { passive: true });
  window.addEventListener('resize', atEnd, { passive: true });
  cleanup = () => { window.removeEventListener('scroll', atEnd); window.removeEventListener('resize', atEnd); homeScroll.fn = null; };
  // 点三颗圆点：往下滑一屏列表那么高（标题条下面到渐变上面那一段），和手指往上滑一样。
  app.querySelector('#moreBtn').onclick = () => {
    const view = window.innerHeight - (FOOT + HEAD_Y + BAR.h + BAR.gap) * U;
    window.scrollBy({ top: Math.max(view, 60 * U), behavior: reduced.matches ? 'auto' : 'smooth' });
  };
  app.querySelectorAll('.chap').forEach((b) => {
    b.onclick = () => {
      const n = +b.dataset.n, k = b.dataset.kind;
      // 还没有内容的章节：点了说「制作中」（待定）；付费的说付费（占位）。
      if (k === 'soon') { nope(b); toast(T.soon); return; }
      if (k === 'paid' && shop) { go(`/p/${n}/A`); return; } // App：看得见第一关，上面是购买窗口
      if (k === 'paid') { nope(b); toast(T.paid); return; }
      if (homeBusy) return;
      toggleChap(n);
    };
  });
  app.querySelectorAll('.tile').forEach((b) => {
    b.onclick = async () => {
      const n = +b.dataset.n, i = +b.dataset.i, s = b.dataset.state;
      if (s === 'locked') { nope(b); toast(T.locked); return; }
      if (s === 'paid') { nope(b); toast(T.paid); return; }
      const ch = await loadChapter(n);
      // 先把地址换成 #/c/N（不进历史），从这一关退出来 history.back() 回到的就是「这一章展开着」的首页。
      history.replaceState(null, '', '#/c/' + n);
      navStack[navStack.length - 1] = 'c/' + n;
      go(`/p/${n}/${ch.levels[i].letter}`);
    };
  });
}

/*
 * 展开、收起的动画（站长 12-29：尽量有动感）。
 *   展开：先照新的样子整页重画，再把每一样从它原来的位置「放回」新位置（FLIP）——下面的章节条往下让开，带一点回弹；十格从
 *         章节条底下依次弹出来（一格晚 28 毫秒，放大带回弹）；三角转成朝上。
 *   收起：十格倒着依次很快缩回去，紧跟着下面的章节条往上合拢（同一段回弹，盖在缩回的格子上面）；动完才整页重画，那时候每一样已经在新位置上，不跳。
 * 减弱动态效果时不动，直接重画。动的时候再点章节条不理（homeBusy），免得两段动画叠在一起。
 */
let homeBusy = false;
const SPRING = 'cubic-bezier(.34, 1.45, .55, 1)';
async function toggleChap(n) {
  const opening = !openChaps.has(n);
  const redraw = async () => {
    if (opening) openChaps.add(n); else openChaps.delete(n);
    renderHome.again = true;
    await renderHome();
  };
  if (reduced.matches || !app.querySelector('.home')) { await redraw(); return; }
  homeBusy = true;
  try {
    const bar = app.querySelector(`.chap[data-n="${n}"]`);
    if (opening) {
      const before = new Map();
      app.querySelectorAll('.home > .chap, .home > .tile').forEach((e) => before.set(e.className + e.dataset.n + '-' + (e.dataset.i || ''), e.getBoundingClientRect().top));
      await redraw();
      const anims = [];
      app.querySelectorAll('.home > .chap, .home > .tile').forEach((e) => {
        const old = before.get(e.className + e.dataset.n + '-' + (e.dataset.i || ''));
        if (old == null) return;
        const dy = old - e.getBoundingClientRect().top;
        if (Math.abs(dy) > 0.5) anims.push(e.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 460, easing: SPRING }));
      });
      const nb = app.querySelector(`.chap[data-n="${n}"]`);
      const top = nb.getBoundingClientRect().bottom;
      app.querySelectorAll(`.tile[data-n="${n}"]`).forEach((e, i) => {
        const lift = top - e.getBoundingClientRect().top; // 从章节条底下冒出来
        anims.push(e.animate([
          { opacity: 0, transform: `translateY(${lift * 0.6}px) scale(.3)` },
          { opacity: 1, offset: 0.55 },
          { opacity: 1, transform: 'none' },
        ], { duration: 520, delay: 60 + i * 28, easing: SPRING, fill: 'backwards' }));
      });
      const g = nb.querySelector('.tri');
      if (g) turnTri(g, 180, 0, 420);
      await Promise.all(anims.map((a) => a.finished.catch(() => {})));
    } else {
      const tiles = [...app.querySelectorAll(`.tile[data-n="${n}"]`)];
      const last = tiles[tiles.length - 1];
      const gap = last ? last.getBoundingClientRect().bottom + PAD_T * U - bar.getBoundingClientRect().bottom : 0;
      const barTop = bar.getBoundingClientRect().top;
      const anims = [];
      tiles.forEach((e, i) => {
        anims.push(e.animate([
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: `translateY(${(bar.getBoundingClientRect().bottom - e.getBoundingClientRect().top) * 0.6}px) scale(.3)` },
        ], { duration: 180, delay: (tiles.length - 1 - i) * 14, easing: 'cubic-bezier(.3, 0, .8, .6)', fill: 'forwards' }));
      });
      app.querySelectorAll('.home > .chap, .home > .tile').forEach((e) => {
        if (e.dataset.n === String(n) && e.classList.contains('tile')) return;
        if (e.getBoundingClientRect().top <= barTop + 1) return;
        anims.push(e.animate([{ transform: 'none' }, { transform: `translateY(${-gap}px)` }], { duration: 460, delay: 110, easing: SPRING, fill: 'forwards' }));
      });
      const g = bar.querySelector('.tri');
      if (g) turnTri(g, 0, 180, 420);
      await Promise.all(anims.map((a) => a.finished.catch(() => {})));
      await redraw();
    }
  } finally {
    homeBusy = false;
  }
}

/* ── ② 信息页 ───────────────────────────────────────────────────────────── */

function renderInfo() {
  window.scrollTo(0, 0);
  const T = L();
  const zh = st.lang.startsWith('zh');
  const sw = (on) => `<span class="sw${on ? ' on' : ''}" aria-hidden="true"><i></i></span>`;
  const pal = PALETTES[st.palette] || BASE;
  const dots = [0, 4, 6, 1].map((i) => pal[i]).map((c) => `<i style="background:${c}"></i>`).join('');
  // 位置照设计图（简介 213.5–414.5，下面四条 79 / 79 / 72 / 72 高）；条与条之间设计图上是 9.5 / 9 / 11 / 11，统一成 10。
  const rows = [
    { id: 'cb', top: 424.5, h: 79, label: T.cb, right: sw(st.cb), pressed: !!st.cb },
    { id: 'haptic', top: 513.5, h: 79, label: T.haptic, right: sw(st.haptic), pressed: !!st.haptic },
    { id: 'palette', top: 602.5, h: 72, label: T.palette, right: `<span class="dots">${dots}</span>` },
    { id: 'lang', top: 684.5, h: 72, label: T.lang, right: `<span class="val">${esc(LANG_NAME[st.lang])}</span>` },
  ];
  app.innerHTML = `<main class="screen info${zh ? '' : ' latin'}" style="height:${px(800)}">
    <button class="cbtn l" id="backBtn" aria-label="${esc(T.back)}">${roundBtn('back')}</button>
    <button class="big-i" id="bigI" aria-label="${esc(T.back)}">
      <svg viewBox="0 0 62 154" aria-hidden="true"><circle cx="31" cy="31" r="31" fill="#fff"/><rect x="13" y="82" width="36" height="72" rx="18" fill="#fff"/></svg>
    </button>
    <section class="panel intro" style="top:${px(213.5)};height:${px(201)}"><p>${esc(T.intro)}</p></section>
    ${rows.map((r) => `<button class="panel row" id="row-${r.id}" style="top:${px(r.top)};height:${px(r.h)}"${r.pressed != null ? ` aria-pressed="${r.pressed}"` : ''}>
        <span class="lab">${esc(r.label)}</span>${r.right}</button>`).join('')}
  </main>`;
  app.querySelector('#backBtn').onclick = () => back('/');
  app.querySelector('#bigI').onclick = () => back('/');
  app.querySelector('#row-cb').onclick = () => { st.cb = !st.cb; persist(); renderInfo(); };
  app.querySelector('#row-haptic').onclick = () => {
    st.haptic = !st.haptic; persist();
    if (st.haptic && !navigator.vibrate) toast(L().hapticNoIOS); else buzz(15);
    renderInfo();
  };
  app.querySelector('#row-palette').onclick = () => { st.palette = (st.palette + 1) % PALETTES.length; persist(); renderInfo(); toast(L().pal[st.palette]); };
  app.querySelector('#row-lang').onclick = () => {
    st.lang = LANGS[(LANGS.indexOf(st.lang) + 1) % LANGS.length]; persist();
    document.documentElement.lang = HTML_LANG[st.lang];
    renderInfo();
  };
}

/* ── ③ 游戏页 ───────────────────────────────────────────────────────────── */

async function renderPlay(n, letter) {
  const ch = await loadChapter(n);
  const li = ch ? ch.levels.findIndex((l) => l.letter === letter) : -1;
  if (li < 0) { location.replace('#/'); return; }
  const st0 = levelState(ch, li);
  const preview = st0 === 'paid' && li === 0 && !!shop; // App 里没买：第一关只能看
  if (st0 === 'locked' || (st0 === 'paid' && !preview)) { location.replace('#/c/' + n); return; }
  document.documentElement.classList.add('in-game');
  window.scrollTo(0, 0);
  const game = new Game(ch, ch.levels[li], li, preview);
  cleanup = () => game.destroy();
  if (preview) shop.preview(game);
  if (DEV) devAttach(game);
}

class Game {
  constructor(ch, lv, li, preview = false) {
    this.preview = preview;
    this.ch = ch; this.lv = lv; this.li = li; this.key = keyOf(ch.number, lv.letter);
    // 这一关的板面和片的标准形：第一章每关同一张板，第二章每关自己一张（engine.buildChapter）。
    this.B = lv.board; this.canon = lv.canon;
    this.N = this.B.slots.length;
    this.fixed = new Set((lv.prefilled || []).map((f) => f.piece));
    this.fixedSlots = new Set((lv.prefilled || []).map((f) => this.B.index[f.slot]));
    this.handIds = lv.pieces.filter((p) => !this.fixed.has(p.id)).map((p) => p.id);
    this.sols = E.solve(ch, lv);
    this.dealColors();
    this.hist = []; this.fut = [];
    this.paused = preview; this.done = false; // 只看的时候当作一直暂停着：动不了、不计时
    this.elapsed = 0; this.since = 0;
    this.pos = this.initialPos();
    const sv = store.saves[this.key];
    // 暂停菜单里「保存」过：恢复盘面和用时（片数对不上——关卡数据改过——就不认这份存档）。
    if (sv && sv.pos && lv.pieces.every((p) => sv.pos[p.id])) { this.pos = sv.pos; this.elapsed = sv.elapsed || 0; }
    window.__jd.game = this;
    this.startLog();
    this.build();
    this.layout();
    this.render(false);
    this.resume();
    this.firstTip();
    this.onResize = () => { measure(); this.layout(); this.render(false); };
    this.onVis = () => (document.hidden ? this.stopClock() : this.resume());
    this.onKey = (e) => this.key_(e);
    window.addEventListener('resize', this.onResize);
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('keydown', this.onKey);
  }

  initialPos() {
    const pos = {};
    // 站长 12-27：开局每一片随机转到一个放得进某一格的角度（engine.placeableAngles）。重开一局重新随机；读存档的照存档。
    // 第 1 版里「起始片只有一种摆法」的那几关，起始片开局就转好；第 2 版不再标起点边（v2 修改说明第二节），没有这种片了。
    const angs = E.placeableAngles(this.B, this.canon);
    for (const p of this.lv.pieces) {
      const list = angs[p.edges.length] || [0];
      pos[p.id] = { slot: null, A: list[Math.floor(Math.random() * list.length)] };
    }
    for (const f of this.lv.prefilled || []) {
      const i = this.B.index[f.slot];
      pos[f.piece] = { slot: i, A: E.slotAngle(this.B, this.canon, i, f.rotation) };
    }
    return pos;
  }
  piece(id) { return this.lv.pieces[this.lv.pieceIndex[id]]; }
  /** 每次打开一关（和重开）随机发一次颜色：洗一遍那一套颜色，按片的次序发下去。 */
  dealColors() {
    const ix = BASE.map((_, i) => i);
    for (let i = ix.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ix[i], ix[j]] = [ix[j], ix[i]]; }
    this.deal = Object.fromEntries(this.lv.pieces.filter((p) => !p.is_ball).map((p, k) => [p.id, ix[k % ix.length]]));
  }
  // 小球（第六章）颜色固定，不参与随机配色、换配色和色盲模式也不变（v2 修改说明第四节：「颜色固定为 #E53935（先用这个，之后可能再调）」）。
  colorOf(p) { return p.is_ball ? BALL_COLOR : colorAt(this.deal[p.id]); }
  place() {
    const pl = Array(this.N).fill(null);
    for (const [id, q] of Object.entries(this.pos)) {
      if (q.slot != null) pl[q.slot] = { piece: id, r: E.rFromAngle(this.B, this.canon, q.slot, q.A) };
    }
    return pl;
  }

  /* 计时：只在游戏页上、没暂停、没过关、页面在前台时走。 */
  now() { return this.elapsed + (this.since ? performance.now() - this.since : 0); }
  stopClock() { if (this.since) { this.elapsed += performance.now() - this.since; this.since = 0; } }
  resume() { if (!this.since && !this.done && !this.paused && !document.hidden) this.since = performance.now(); }

  build() {
    const T = L();
    app.innerHTML = `<main class="screen game" id="game">
      <svg class="boardsvg" id="boardSvg" aria-hidden="true"></svg>
      <div class="hand" id="hand"></div>
      <div class="ctl" id="ctl">
        <button class="sbtn" id="undoBtn" aria-label="${esc(T.undo)}">${icon('undo', 30)}</button>
        <button class="sbtn" id="redoBtn" aria-label="${esc(T.redo)}">${icon('redo', 30)}</button>
      </div>
      <div class="layer" id="layer"></div>
      <svg class="fx" id="fx" aria-hidden="true"></svg>
      <canvas class="fw" id="fw" aria-hidden="true"></canvas>
      <button class="cbtn r" id="pauseBtn" aria-label="${esc(T.pause)}">${PAUSE_BTN}</button>
      <h1 class="sr">${esc(T.level(this.ch.number, this.lv.letter))}</h1>
    </main>`;
    this.el = app.querySelector('#game');
    this.boardSvg = app.querySelector('#boardSvg');
    this.fx = app.querySelector('#fx');
    this.handEl = app.querySelector('#hand');
    this.layer = app.querySelector('#layer');
    this.ctl = app.querySelector('#ctl');
    app.querySelector('#undoBtn').onclick = () => this.undo();
    app.querySelector('#redoBtn').onclick = () => this.redo();
    app.querySelector('#pauseBtn').onclick = () => this.openPause();
    this.el.addEventListener('contextmenu', (e) => e.preventDefault());

    // 每一片一个元素：外层管位置（transform），里层 SVG 管抖一下之类的小动画。
    this.pels = {};
    for (const p of this.lv.pieces) {
      const n = p.edges.length;
      const out = E.pieceOutline(this.canon[n], p.edges, 0);
      const R = Math.max(...out.map(([x, y]) => Math.hypot(x, y))) + 0.04;
      const d = 'M' + out.map(([x, y]) => `${x.toFixed(4)},${y.toFixed(4)}`).join('L') + 'Z';
      const cv = this.canon[n];
      const uid = `jd${this.ch.number}${this.lv.letter}${p.id}`;
      // 直边：一道淡黄色的实线（站长 12-27：原来是黑线，要改成「会发光」的；白光试过——在米黄底上糊成一道白边，站长看了说不行，
      // 「哪怕是有点黄色的边，光芒看起来奇怪就是普通的边」；黄线外面再加一圈暖光也试了，光太淡、只像边发虚，所以就是这一道边）。
      // 整条缩进片里（挪半条线宽），片在白色的手牌区里也看得清；线头平的，不伸出拐角压到隔壁那一片。
      const flats = p.edges.map((e, i) => {
        if (!E.isFlat(this.ch.shapes, e)) return '';
        const P = cv[i], Q = cv[(i + 1) % n], len = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
        const nx = -(Q[1] - P[1]) / len * 0.025, ny = (Q[0] - P[0]) / len * 0.025; // 往片里挪半条线宽（顺时针多边形的内法向）
        const f = (v) => v.toFixed(4);
        return `<line class="flat" x1="${f(P[0] + nx)}" y1="${f(P[1] + ny)}" x2="${f(Q[0] + nx)}" y2="${f(Q[1] + ny)}"/>`;
      }).join('');
      // 固定片：片里面画一圈白色虚线（两章制作说明：「片的内部画一圈虚线」）——同一个轮廓缩小一圈，剪在片里面。
      const inner = this.fixed.has(p.id) ? `<clipPath id="${uid}c"><path d="${d}"/></clipPath>` : '';
      const innerLine = inner ? `<path class="inner" d="${d}" transform="scale(0.84)" clip-path="url(#${uid}c)"/>` : '';
      const wrap = document.createElement('div');
      wrap.className = 'pc' + (this.fixed.has(p.id) ? ' fixed' : '');
      wrap.dataset.id = p.id;
      wrap.innerHTML = `<svg viewBox="${-R} ${-R} ${2 * R} ${2 * R}">${inner ? `<defs>${inner}</defs>` : ''}<path class="body" d="${d}"/>${innerLine}${flats}</svg>`;
      this.layer.appendChild(wrap);
      const body = wrap.querySelector('.body');
      body.addEventListener('pointerdown', (e) => this.down(e, p.id));
      this.pels[p.id] = { wrap, R, body, svg: wrap.querySelector('svg') };
    }
    this.paint();
  }

  /** 片的颜色（换配色 / 开关色盲模式之后再调一次）。 */
  paint() {
    for (const p of this.lv.pieces) this.pels[p.id].body.style.fill = this.colorOf(p);
    this.el.classList.toggle('cb', !!st.cb);
  }

  /**
   * 竖向排版。设计图（874 高）：顶上 113、板面 349、空 37、两颗键 56、空 18、手牌区 260、底下 41。屏幕矮的时候（手机浏览器
   * 有地址栏），按各段能让出来的量等比例压，两颗键不压。电脑上高度富余就照设计图、整列居中。
   *
   * 板面又高又窄（第二章那一列，最长 9 格、高是宽的 5 倍多）：照上面那样排，板面只有 349 高，片的边长剩 65 左右（屏幕矮的时候
   * 三十几），点都点不准。所以换一种排法（待定，第二章制作说明里「板面区域的可用高度」那一格没填）：两颗键还在原处、手牌区那一段
   * 和板面那一段合成一大段，左边竖着放板面、右边是手牌区——一章里每一关片一样大，9 格那一关也不用滚。
   */
  layout() {
    const sa = safeInsets();
    const H = window.innerHeight;
    const Hu = (H - sa.top - sa.bottom) / U;
    const bb = this.B.bbox;
    const col = bb.h / bb.w > 2;
    this.col = col;
    this.el.classList.toggle('colmode', col);
    const base = col ? { top: 113, main: 646, g2: 18, ctl: 56, bot: 41 } : { top: 113, board: 349, g1: 37, ctl: 56, g2: 18, hand: 260, bot: 41 };
    const min = col ? { top: 74, main: 380, g2: 10, ctl: 56, bot: 12 } : { top: 74, board: 205, g1: 14, ctl: 56, g2: 10, hand: 150, bot: 12 };
    const seg = { ...base };
    const deficit = 874 - Hu;
    if (deficit > 0) {
      const cap = Object.keys(base).reduce((s, k) => s + base[k] - min[k], 0);
      const f = Math.min(1, deficit / cap);
      for (const k of Object.keys(base)) seg[k] = base[k] - (base[k] - min[k]) * f;
    }
    const total = Object.values(seg).reduce((a, b) => a + b, 0);
    const gameH = Math.max(H, total * U + sa.top + sa.bottom);
    this.el.style.height = gameH + 'px';
    const top0 = sa.top + Math.max(0, (gameH - sa.top - sa.bottom - total * U) / 2);
    let y = top0 + seg.top * U;
    let k;
    if (!col) {
      this.boardArea = { x: 17.5 * U, y, w: 367 * U, h: seg.board * U };
      y += (seg.board + seg.g1) * U;
      this.ctl.style.top = y + 'px';
      y += (seg.ctl + seg.g2) * U;
      this.handArea = { x: 17.5 * U, y, w: 367 * U, h: seg.hand * U };
      // 板面：照设计图那张三角板（边长 377，比 367 宽的框各探出 5，底边离框底 4、尖离框顶 18.5）。
      const A = this.boardArea;
      k = Math.min((A.w + 10 * U) / bb.w, (A.h - 22 * U) / bb.h);
      // 片的凸起最远伸到哪（engine.reachBox：这一关每一片的每一种凸起摆在每一条外边上）也得在屏幕里：左右离屏幕边至少 4，上面
      // 不压右上角那颗暂停键（离顶 13 + 54），下面不压两颗键。照设计图摆出来有一处出界，就缩到放得下、整块居中。
      // 原先左右许它伸出屏幕 4（「设计图那张三角板离屏幕边只有 12.5，不为它缩」）——第 2 版第一章带圆弧的片贴着板角，圆的左边
      // 被屏幕边切成一条直线（v2 修改说明第五节第 1 条），所以不再许。
      // 出界时只挪到刚好放得下（先缩到装得进，再把设计图那个位置往里推），不整块居中——尽量还是设计图那张板的位置。
      const ex = E.reachBox(this.B, this.lv.pieces);
      const top = top0 + 75 * U, bot = parseFloat(this.ctl.style.top) - 8 * U, W = 402 * U, m = 4 * U;
      const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
      k = Math.min(k, (W - 2 * m) / (ex.x1 - ex.x0), (bot - top) / (ex.y1 - ex.y0));
      this.ox = clamp(A.x + (A.w - bb.w * k) / 2 - bb.x * k, m - ex.x0 * k, W - m - ex.x1 * k);
      this.oy = clamp(A.y + (A.h - bb.h * k) * 0.82 - bb.y * k, top - ex.y0 * k, bot - ex.y1 * k);
    } else {
      // 左边板面：连片的凸起（engine.reachBox）一起，宽度最多占一半略多；右边剩下的给手牌区，中间空 12。原先按格子外框各加
      // 0.31 条边长估凸起——方块那一列的凸起深到 0.4，从左右竖边伸出去会压进手牌区（v2 修改说明第五节第 2 条：按凸起算，不按格子算）。
      const Hm = seg.main * U, W = 367 * U, gap = 12 * U;
      const ex = E.reachBox(this.B, this.lv.pieces), ew = ex.x1 - ex.x0, eh = ex.y1 - ex.y0;
      k = Math.min(Hm / eh, (W * 0.52) / ew);
      const bw = ew * k;
      this.boardArea = { x: 17.5 * U, y, w: bw, h: Hm };
      this.handArea = { x: 17.5 * U + bw + gap, y, w: W - bw - gap, h: Hm };
      this.ox = 17.5 * U - ex.x0 * k;
      this.oy = y + (Hm - eh * k) / 2 - ex.y0 * k;
      y += (seg.main + seg.g2) * U;
      this.ctl.style.top = y + 'px';
    }
    Object.assign(this.handEl.style, { left: this.handArea.x + 'px', top: this.handArea.y + 'px', width: this.handArea.w + 'px', height: this.handArea.h + 'px' });
    this.el.querySelectorAll('.cbtn').forEach((b) => { b.style.top = top0 + 13 * U + 'px'; });
    this.vy = Math.min(1, total / 874);
    this.top0 = top0;
    this.k = k;
    this.slotPx = this.B.slots.map((s) => ({ vs: s.vs.map((p) => this.toPx(p)), c: this.toPx(s.c) }));
    this.drawBoard();

    // 手牌区：几行几列能让片最大就排几行几列；每片的家固定（按数据里的顺序），拿走了也给它留着位置。
    // 一格要装下一片转到哪个角度都不碰邻居、不出手牌区：按片离中心最远那一点（e.R 是它再加 0.04 的留边）画的圆算，干扰片也算。
    // 原先三角那几章一律按 1.22 倍边长——第 2 版的三角片凸起更多，第一章带圆弧的那一片伸出手牌区、压到撤销键（v2 修改说明第五节）。
    const M = this.handIds.length, HA = this.handArea;
    const tri = this.lv.pieces[0].edges.length === 3;
    const span = Math.max(1.22, ...this.handIds.map((id) => 2 * (this.pels[id].R - 0.04)));
    let best = { s: 0 };
    for (let rows = 1; rows <= Math.max(1, M); rows++) {
      const cols = Math.ceil(M / rows);
      const s = Math.min(HA.w / cols, HA.h / rows) / span;
      if (s > best.s) best = { s, rows, cols };
    }
    this.hs = Math.min(best.s, k * 0.7);
    this.home = {};
    this.handIds.forEach((id, i) => {
      const r = Math.floor(i / best.cols), c = i % best.cols;
      const inRow = Math.min(best.cols, M - r * best.cols);
      const cw = HA.w / best.cols, rh = HA.h / best.rows;
      const x0 = HA.x + (HA.w - inRow * cw) / 2;
      // 三角形的重心在 2/3 高处，挪一点让整片看上去在格子正中（尖朝左右的那一章不用挪；方块上下对称，也不挪）。只挪格子里富余的
      // 那一截——片转到哪个角度都还在格子里。
      const room = rh / 2 - (this.pels[id].R - 0.04) * this.hs;
      this.home[id] = [x0 + (c + 0.5) * cw, HA.y + (r + 0.5) * rh + (col || !tri ? 0 : Math.max(0, Math.min(this.hs * 0.06, room)))];
    });
    for (const p of this.lv.pieces) {
      const e = this.pels[p.id];
      e.size = 2 * e.R * k;
      e.wrap.style.width = e.wrap.style.height = e.size + 'px';
    }
    this.fx.setAttribute('viewBox', `0 0 ${this.el.clientWidth} ${gameH}`);
    this.boardSvg.setAttribute('viewBox', `0 0 ${this.el.clientWidth} ${gameH}`);
    if (this.ov) this.placeOverlay();
  }
  toPx([x, y]) { return [this.ox + x * this.k, this.oy + y * this.k]; }

  drawBoard() {
    // 白色板面（圆角 7，设计图上那张三角）+ 每一格的虚线轮廓。
    const out = this.B.outline.map((p) => this.toPx(p));
    const rr = 7 * U;
    // 十字形（第 11、12 章）有往里拐的角：那几个角的圆弧要反着画（sweep 0），不然圆角鼓到板外面去。原先的板全是凸的，一律 1。
    const area = out.reduce((s, P, i) => { const Q = out[(i + 1) % out.length]; return s + P[0] * Q[1] - Q[0] * P[1]; }, 0);
    let d = '';
    out.forEach((V, i) => {
      const A = out[(i - 1 + out.length) % out.length], B = out[(i + 1) % out.length];
      const ua = [A[0] - V[0], A[1] - V[1]], ub = [B[0] - V[0], B[1] - V[1]];
      const la = Math.hypot(...ua), lb = Math.hypot(...ub);
      const th = Math.acos(Math.max(-1, Math.min(1, (ua[0] * ub[0] + ua[1] * ub[1]) / (la * lb))));
      const tl = Math.min(rr / Math.tan(th / 2), la / 2, lb / 2);
      const P1 = [V[0] + (ua[0] / la) * tl, V[1] + (ua[1] / la) * tl];
      const P2 = [V[0] + (ub[0] / lb) * tl, V[1] + (ub[1] / lb) * tl];
      const r = tl * Math.tan(th / 2);
      const turn = (V[0] - A[0]) * (B[1] - V[1]) - (V[1] - A[1]) * (B[0] - V[0]);
      d += `${i ? 'L' : 'M'}${P1[0]},${P1[1]}A${r},${r} 0 0 ${turn * area > 0 ? 1 : 0} ${P2[0]},${P2[1]}`;
    });
    const cells = this.slotPx.map((s) => `<path class="cell" d="M${s.vs.map((p) => p.join(',')).join('L')}Z"/>`).join('');
    // 板上不标起点边（v2 修改说明第二节：「删掉旧版的黑色实线起点边、白色虚线起点边」）——直边片放哪、朝哪由玩家推。
    this.boardSvg.innerHTML = `<path class="boardbg" d="${d}Z"/>${cells}`;
  }

  /** 每片现在该在哪、多大。 */
  target(id) {
    const q = this.pos[id];
    if (q.slot != null) return { c: this.slotPx[q.slot].c, s: this.k };
    return { c: this.home[id], s: this.hs };
  }
  setTransform(id, c, s, A) {
    const e = this.pels[id];
    const h = e.size / 2;
    e.wrap.style.transform = `translate(${c[0] - h}px, ${c[1] - h}px) rotate(${A}deg) scale(${s / this.k})`;
  }
  render(animate = true) {
    this.el.classList.toggle('still', !animate || reduced.matches);
    for (const p of this.lv.pieces) {
      if (this.drag && this.drag.id === p.id && this.drag.moved) continue;
      const tg = this.target(p.id);
      this.setTransform(p.id, tg.c, tg.s, this.pos[p.id].A);
      this.pels[p.id].wrap.classList.toggle('onboard', this.pos[p.id].slot != null);
    }
    if (!animate) { void this.el.offsetWidth; this.el.classList.remove('still'); }
    app.querySelector('#undoBtn').classList.toggle('off', !this.hist.length);
    app.querySelector('#redoBtn').classList.toggle('off', !this.fut.length);
    this.drawFx();
  }

  /**
   * 板面上的特效层：放不进时那一下的红线 / 红框（this.flash，几秒后自己收掉）、开发者模式的答案虚影、拖着片时底下那一格。
   * 板面上从此不会有对不上的接缝（放不进的片不留在格子里），所以不再按盘面算红光。
   */
  drawFx() {
    let ghost = '';
    if (this.ghost) {
      for (const g of this.ghost) {
        const p = this.piece(g.piece), s = this.slotPx[g.slot];
        const out = E.pieceOutline(s.vs, p.edges, g.r);
        ghost += `<path class="ghost" style="fill:${this.colorOf(p)}" d="M${out.map((q) => q.map((v) => v.toFixed(1)).join(',')).join('L')}Z"/>`;
      }
    }
    let hover = '';
    if (this.hoverSlot != null) hover = `<path class="hover" d="M${this.slotPx[this.hoverSlot].vs.map((p) => p.join(',')).join('L')}Z"/>`;
    const flash = (this.flash || []).map((f) => f.html).join('');
    this.fx.innerHTML = hover + ghost + flash;
  }
  /**
   * 放不进那一下：place 是「假如放进去」的盘面。和第 t 格对不上的每条接缝，只描场上已有那一片的那条边（站长 12-27：
   * 「场上已有的板块的对应边亮红色，新放上的不亮」）——新放上的那一片停一下就落回去了，红线留在板上告诉人卡在哪儿。
   */
  clashPaths(place, t) {
    const bad = E.seamStatus(this.ch, this.lv, place).filter((sm) => !sm.ok && (sm.a[0] === t || sm.b[0] === t));
    const paths = [];
    for (const sm of bad) {
      for (const [si, ei] of [sm.a, sm.b]) {
        if (si === t) continue;
        const s = this.slotPx[si], n = s.vs.length;
        const P = s.vs[ei], Q = s.vs[(ei + 1) % n];
        const e = E.edgeOf(this.ch, this.lv, place[si], si, ei);
        const pts = E.edgePath(P, Q, E.edgeCurve(e));
        paths.push(`<path class="clash" d="M${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L')}"/>`);
      }
    }
    return paths;
  }
  /** 亮一下（ms 之后自己收掉）。 */
  flashFx(html, ms) {
    const f = { html };
    (this.flash = this.flash || []).push(f);
    this.drawFx();
    f.tm = setTimeout(() => { this.flash = this.flash.filter((x) => x !== f); if (!this.dead) this.drawFx(); }, ms);
  }

  /* ── 拖、点 ── */
  gpt(e) { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e, id) {
    if (this.paused || this.done || this.drag) return;
    e.preventDefault();
    this.hideTip();
    this.settle();
    const pe = this.pels[id];
    if (this.fixed.has(id)) { nope(pe.svg); return; }
    const p = this.gpt(e), tg = this.target(id);
    this.drag = { id, pid: e.pointerId, x0: p[0], y0: p[1], off: [tg.c[0] - p[0], tg.c[1] - p[1]], s0: tg.s, moved: false };
    try { pe.body.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    this.onMove = (ev) => this.move(ev);
    this.onUp = (ev) => this.up(ev);
    this.onCancel = () => this.cancelDrag();
    window.addEventListener('pointermove', this.onMove);
    window.addEventListener('pointerup', this.onUp);
    window.addEventListener('pointercancel', this.onCancel);
  }
  dragCenter(p) {
    const d = this.drag, f = this.k / d.s0;
    return [p[0] + d.off[0] * f, p[1] + d.off[1] * f];
  }
  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    const p = this.gpt(e);
    if (!d.moved && Math.hypot(p[0] - d.x0, p[1] - d.y0) < 6) return;
    if (!d.moved) { d.moved = true; this.pels[d.id].wrap.classList.add('drag'); this.hideTip(); }
    const c = this.dragCenter(p);
    this.setTransform(d.id, c, this.k, this.pos[d.id].A);
    const t = this.slotAt(c, d.id);
    const hv = t >= 0 && !this.fixedSlots.has(t) ? t : null;
    if (hv !== this.hoverSlot) { this.hoverSlot = hv; this.drawFx(); }
  }
  endDrag() {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    if (this.drag) this.pels[this.drag.id].wrap.classList.remove('drag');
    this.drag = null;
    this.hoverSlot = null;
  }
  cancelDrag() { this.endDrag(); this.render(); }
  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pid) return;
    const c = d.moved ? this.dragCenter(this.gpt(e)) : null;
    this.endDrag();
    if (!c) {
      // 点一下：手牌区里的转；板上已经放好的退回手牌区（转了就和邻居对不上了。原来那张拼图页站长 12-25 定的也是这样：
      // 「点一下已经放好的，撤回到下方，而不是转动」）。
      if (this.pos[d.id].slot != null) this.toHand(d.id);
      else this.rotate(d.id);
    } else this.drop(d.id, c);
  }
  /** 片的中心落在哪一格里（落在格子外面一点点也算最近那一格）。 */
  slotAt(c, id) {
    const n = this.piece(id).edges.length;
    let best = -1, bd = Infinity;
    this.slotPx.forEach((s, i) => {
      if (this.B.slots[i].n !== n) return;
      if (E.pointInPolygon(c, s.vs)) { best = i; bd = -1; return; }
      const dd = Math.hypot(c[0] - s.c[0], c[1] - s.c[1]);
      if (bd >= 0 && dd < bd && dd < this.k * 0.42) { bd = dd; best = i; }
    });
    return best;
  }
  snapshot() { return JSON.parse(JSON.stringify(this.pos)); }
  commit(before, act) {
    this.hist.push(before);
    this.fut = [];
    this.after(act);
  }
  /** 点一下转：顺时针，三角每次 60°，别的形状 360° ÷ 边数（engine.rotStep）。 */
  rotate(id) {
    this.hideTip();
    // 小球（第六章）三条边都是圆弧凸，画出来是一个正圆——转了也看不出来，所以点它不转、不算一步（v2 修改说明第四节）。
    if (this.piece(id).is_ball) return;
    const before = this.snapshot();
    const n = this.piece(id).edges.length;
    this.pos[id].A += E.rotStep(n);
    buzz(8);
    this.commit(before, { act: 'rotate', piece: id });
  }
  /** 退回手牌区：角度不变（屏幕上看着是什么样，回去还是什么样）。 */
  toHand(id) {
    const from = this.pos[id].slot;
    if (from == null) { this.render(); return; }
    const before = this.snapshot();
    this.pos[id] = { slot: null, A: this.pos[id].A };
    this.commit(before, { act: 'remove', piece: id, from, to: null });
  }
  /**
   * 松手放片（站长 12-27：「只有错误或正确两种可能，不会旋转」）：
   *   · 对：照它在屏幕上的角度原样放进去，不替玩家转；
   *   · 错：角度和格子对不上（尖的方向不对）、格子里已经有片、或者和已经放好的邻居有一条边对不上——那一片在落点停一下、
   *     对不上的边亮红线（三下，约三秒），然后落回原处（手牌区来的回手牌区，板上来的回原来那一格）。错的那一下不算一步。
   * 只和已经放好的邻居比，空着的邻居不管（和原来那张拼图页一样）；所以板面填满了就是拼对了。
   */
  drop(id, c) {
    const t = this.slotAt(c, id);
    const from = this.pos[id].slot;
    if (t < 0) { this.toHand(id); return; }
    if (t === from) { this.render(); return; }
    const occ = this.fixedSlots.has(t) || Object.keys(this.pos).some((k) => k !== id && this.pos[k].slot === t);
    if (occ) { this.reject(id, t, 'occupied'); return; }
    let A = this.pos[id].A;
    // 小球是个正圆、点它不转（rotate），所以它的角度看不出来、玩家也没法调：放进尖朝下的格子时替它对齐到那一格（转多少都看不出来）。
    // 别的片照旧「放的时候不替玩家转」（站长 12-27）。
    if (this.piece(id).is_ball && E.rAt(this.B, this.canon, t, A) < 0) {
      A = E.snapAngle(A, [E.slotAngle(this.B, this.canon, t, E.rFromAngle(this.B, this.canon, t, A))]);
    }
    const r = E.rAt(this.B, this.canon, t, A);
    if (r < 0) { this.reject(id, t, 'orient'); return; }
    const place = this.place();
    if (from != null) place[from] = null;
    place[t] = { piece: id, r };
    const paths = this.clashPaths(place, t);
    if (paths.length) { this.reject(id, t, 'clash', paths); return; }
    const before = this.snapshot();
    this.pos[id] = { slot: t, A };
    buzz(12);
    this.commit(before, { act: 'place', piece: id, from, to: t });
  }
  /** 放不进：片在落点停 HOLD_MS 给人看，再落回去；红线 / 红框亮 CLASH_MS。中途又动手了（按片、撤销、暂停）就立刻落回去。 */
  reject(id, t, why, paths = []) {
    this.settle();
    buzz([0, 30, 60, 30]);
    if (paths.length) this.flashFx(paths.join(''), CLASH_MS);
    else this.flashFx(`<path class="nofit" d="M${this.slotPx[t].vs.map((p) => p.join(',')).join('L')}Z"/>`, HOLD_MS);
    if (this.log) { this.log.rejects++; this.logMove({ act: 'reject', piece: id, to: t, why }); }
    this.held = { tm: setTimeout(() => this.settle(), HOLD_MS) };
  }
  settle() {
    if (!this.held) return;
    clearTimeout(this.held.tm);
    this.held = null;
    if (!this.dead) this.render();
  }
  undo() {
    this.settle();
    if (this.done || this.paused || !this.hist.length) return;
    this.fut.push(this.snapshot());
    this.pos = this.hist.pop();
    this.after({ act: 'undo' }, true);
  }
  redo() {
    this.settle();
    if (this.done || this.paused || !this.fut.length) return;
    this.hist.push(this.snapshot());
    this.pos = this.fut.pop();
    this.after({ act: 'redo' }, true);
  }
  after(a, isHist = false) {
    this.render();
    this.logMove(a);
    if (E.isComplete(this.ch, this.lv, this.place())) this.win();
    else if (isHist) buzz(6);
  }

  /**
   * 第一次玩的时候跳一句「点击旋转拼图」（站长 12-27 要的）。一辈子只出一次：一跳出来就记下（settings.tipRotate），
   * 之后哪一关都不再出。点一下它、或者开始拖 / 转片，或者 4 秒之后，它自己收起来。
   */
  firstTip() {
    if (st.tipRotate || this.preview) return;
    st.tipRotate = true;
    persist();
    const el = document.createElement('div');
    el.className = 'tip';
    el.setAttribute('role', 'status');
    el.innerHTML = `${icon('restart', 22)}<span>${esc(L().tipRotate)}</span>`;
    // 摆在板面底边和两颗键之间那道空当里（设计图上 458–499），不压住键、也不挡手牌区里要点的片。
    // 板面在左、手牌区在右那种排法：摆在手牌区顶上，横着对准手牌区。
    const ctlTop = parseFloat(this.ctl.style.top);
    const boardBottom = Math.max(...this.slotPx.flatMap((q) => q.vs.map((v) => v[1])));
    if (this.col) { el.style.top = this.handArea.y + 30 * U + 'px'; el.style.left = this.handArea.x + this.handArea.w / 2 + 'px'; }
    else el.style.top = (boardBottom + ctlTop) / 2 + 'px';
    this.el.appendChild(el);
    this.tipEl = el;
    el.onclick = () => this.hideTip();
    this.tipTm = setTimeout(() => this.hideTip(), 4000);
  }
  hideTip() {
    clearTimeout(this.tipTm);
    if (!this.tipEl) return;
    const el = this.tipEl;
    this.tipEl = null;
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  }

  /* ── 过关 ── */
  win() {
    this.done = true;
    this.stopClock();
    const ms = this.now();
    const rec = store.done[this.key];
    // 小烟花（站长 12-27）：头一回过这一关放；过过的关，这一次比最佳用时快才放，没更快就不放。比的是毫秒，不是屏幕上那个
    // 「00:12」——同一秒里快了一点也算更快。
    this.celebrated = !rec || ms < rec.best;
    store.done[this.key] = { best: rec ? Math.min(rec.best, ms) : ms, last: ms };
    delete store.saves[this.key];
    persist();
    buzz([0, 40, 60, 40, 60, 80]);
    this.endLog('done');
    this.el.classList.add('won');
    if (this.celebrated) this.fireworks();
    setTimeout(() => { if (!this.dead) this.openWin(ms); }, reduced.matches ? 150 : 650);
  }

  /**
   * 板面上方放一小阵烟花：照原来那张拼图页（/jigsaw-old/ 的 fireworks()）原样搬过来——七发、每隔 260 毫秒一发，从屏幕底下升到
   * 板面上半截炸开，每发 46 颗，颜色同那一套，最长 4.2 秒。减弱动态效果时不放（和原来那一页一样）。
   */
  fireworks() {
    if (reduced.matches) return;
    const cv = this.el.querySelector('#fw');
    if (!cv) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), W = innerWidth, H = innerHeight, x = cv.getContext('2d');
    cv.width = W * dpr; cv.height = H * dpr; x.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = ['#c05b5c', '#deaf1a', '#1e8810', '#5273ed', '#dc607c', '#108889', '#e7b571', '#7c1299'];
    // 板面在屏幕上的框（原来那一页量的是 #board；这里板面画在整页大小的 SVG 里，按格子的顶点算）。
    const er = this.el.getBoundingClientRect();
    const xs = this.slotPx.flatMap((q) => q.vs.map((v) => v[0])), ys = this.slotPx.flatMap((q) => q.vs.map((v) => v[1]));
    const br = { left: er.left + Math.min(...xs), top: er.top + Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    const parts = [], rockets = [];
    for (let k = 0; k < 7; k++) rockets.push({ t: k * 260, x: br.left + br.width * (0.15 + 0.7 * Math.random()), y: H + 10, ty: br.top + br.height * (0.05 + 0.45 * Math.random()), c: cols[k % cols.length], done: false });
    let t0 = null;
    const step = (ts) => {
      if (this.dead) return;
      if (t0 === null) t0 = ts;
      const t = ts - t0;
      x.clearRect(0, 0, W, H);
      for (const r of rockets) {
        if (r.done || t < r.t) continue;
        const k = Math.min(1, (t - r.t) / 650), y = H + 10 - (H + 10 - r.ty) * (1 - (1 - k) ** 3);
        x.fillStyle = r.c; x.beginPath(); x.arc(r.x, y, 3, 0, 7); x.fill();
        if (k >= 1) {
          r.done = true;
          for (let i = 0; i < 46; i++) {
            const a = (Math.PI * 2 * i) / 46 + Math.random() * 0.2, v = 1.6 + Math.random() * 2.6;
            parts.push({ x: r.x, y: r.ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 1, c: Math.random() < 0.25 ? '#fff3d6' : r.c });
          }
        }
      }
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vx *= 0.975; p.vy = p.vy * 0.975 + 0.06; p.l -= 0.012;
        if (p.l > 0) { x.globalAlpha = p.l; x.fillStyle = p.c; x.beginPath(); x.arc(p.x, p.y, 2.4, 0, 7); x.fill(); }
      }
      x.globalAlpha = 1;
      if (t < 4200 && (rockets.some((r) => !r.done) || parts.some((p) => p.l > 0))) requestAnimationFrame(step);
      else x.clearRect(0, 0, W, H);
    };
    requestAnimationFrame(step);
  }

  /* ── 浮层：暂停菜单、过关 ── */
  overlay(html, cls) {
    this.closeOverlay();
    const ov = document.createElement('div');
    ov.className = 'ov ' + cls;
    ov.innerHTML = html;
    this.el.appendChild(ov);
    this.ov = ov;
    this.placeOverlay();
    return ov;
  }
  /** 浮层里的东西按设计图的 y 摆（屏幕矮的时候整体等比例往上收）。 */
  placeOverlay() {
    if (!this.ov) return;
    this.ov.querySelectorAll('[data-y]').forEach((el) => { el.style.top = this.top0 + (+el.dataset.y) * this.vy * U + 'px'; });
  }
  closeOverlay() { if (this.ov) { this.ov.remove(); this.ov = null; } }
  openPause() {
    if (this.done || this.paused) return;
    if (this.drag) this.cancelDrag();
    this.settle();
    this.hideTip();
    this.paused = true;
    this.stopClock();
    const T = L();
    // 暂停菜单照设计图：顶上用时（195 × 100），白卡（367 × 350）里三颗键（323 宽；设计图上 85 / 92 / 81 高，统一成 86，
    // 间距 19，上下边和设计图一样），底下一颗 93 的圆键。圆键设计图上写的是「返回」，意思是继续游戏（站长 12-27），名字也改成
    // 「继续」。点浮层空白处 / 再按 Esc 也是继续。
    // 「保存」：存下盘面和用时，回首页、这一章展开着（待定）。圆键改成继续之后，这一关里就只剩它能出去；只存不走的话存了也没用——
    // 不走就接着玩，存档只在离开之后才派得上用场。
    const ov = this.overlay(`
      <div class="tbadge" data-y="37"><svg viewBox="0 0 195 100" aria-hidden="true"><rect width="195" height="100" rx="16" class="f-btn"/><text x="97.5" y="67" text-anchor="middle" class="num" font-size="56" fill="#fff" id="pTime">${fmtTime(this.now())}</text></svg><span class="sr">${fmtTime(this.now())}</span></div>
      <div class="pcard" data-y="128">
        <button class="pbtn" id="pRestart">${icon('restart', 34)}<span>${esc(T.restart)}</span></button>
        <button class="pbtn" id="pCb" aria-pressed="${!!st.cb}">${icon('eye', 34)}<span>${esc(T.cb)}</span><span class="sw${st.cb ? ' on' : ''}" aria-hidden="true"><i></i></span></button>
        <button class="pbtn" id="pSave">${icon('save', 34)}<span>${esc(T.save)}</span></button>
      </div>
      <button class="rbtn" id="pResume" data-y="646" aria-label="${esc(T.resume)}">${icon('next', 34)}<span>${esc(T.resume)}</span></button>
    `, 'pause');
    ov.addEventListener('click', (e) => { if (e.target === ov) this.closePause(); });
    ov.querySelector('#pRestart').onclick = () => this.restart();
    ov.querySelector('#pCb').onclick = (e) => {
      st.cb = !st.cb; persist(); this.paint(); this.drawFx();
      const b = e.currentTarget;
      b.setAttribute('aria-pressed', String(!!st.cb));
      b.querySelector('.sw').classList.toggle('on', !!st.cb);
    };
    ov.querySelector('#pSave').onclick = () => {
      store.saves[this.key] = { pos: this.snapshot(), elapsed: this.now() };
      persist();
      toast(L().saved);
      buzz(15);
      if (this.log) this.logMove({ act: 'save' });
      back('/c/' + this.ch.number);
    };
    ov.querySelector('#pResume').onclick = () => this.closePause();
  }
  closePause() {
    if (!this.paused) return;
    this.closeOverlay();
    this.paused = false;
    this.resume();
  }
  restart() {
    this.endLog('restart');
    this.closeOverlay();
    this.paused = false;
    delete store.saves[this.key];
    persist();
    this.hist = []; this.fut = [];
    this.pos = this.initialPos();
    this.elapsed = 0; this.since = 0;
    this.flash = [];
    this.dealColors(); // 重开 = 新的一局，颜色重新发（和原来那张拼图页每一局重新发一样）
    this.paint();
    this.startLog();
    this.render();
    this.resume();
  }
  openWin(ms) {
    const T = L();
    const nx = this.ch.levels[this.li + 1];
    const canNext = nx && levelState(this.ch, this.li + 1) !== 'locked' && levelState(this.ch, this.li + 1) !== 'paid';
    // 过关画面设计图上没有（待定）：沿用暂停菜单的样子——绿色用时牌（#3D7846）+ 圆键，摆在手牌区里，板面不挡住。
    const hy = (this.handArea.y - this.top0) / (this.vy * U);
    const ov = this.overlay(`
      <div class="tbadge win" data-y="${hy + 22}"><svg viewBox="0 0 195 100" aria-hidden="true"><rect width="195" height="100" rx="16" class="f-green"/><text x="97.5" y="67" text-anchor="middle" class="num" font-size="56" fill="#fff">${fmtTime(ms)}</text></svg><span class="sr">${esc(T.done)} ${fmtTime(ms)}</span></div>
      <div class="rrow" data-y="${hy + 140}">
        <button class="rbtn" id="wMenu" aria-label="${esc(T.menu)}">${icon('menu', 34, 2.6)}<span>${esc(T.menu)}</span></button>
        ${canNext ? `<button class="rbtn" id="wNext" aria-label="${esc(T.next)}">${icon('next', 34)}<span>${esc(T.next)}</span></button>` : ''}
      </div>`, 'win');
    // 「菜单」（站长 12-27，原来叫「返回」）：回这一章的关卡列表。
    // 板面在左、手牌区在右：用时牌和两颗键挪到手牌区那一栏里（竖着排、太宽就缩一点），不挡住拼好的那一列。
    if (this.col) {
      ov.classList.add('col');
      ov.style.setProperty('--cx', this.handArea.x + this.handArea.w / 2 + 'px');
      ov.style.setProperty('--sc', String(Math.min(1, (this.handArea.w - 12 * U) / (195 * U))));
    }
    ov.querySelector('#wMenu').onclick = () => back('/c/' + this.ch.number);
    if (canNext) ov.querySelector('#wNext').onclick = () => location.replace(`#/p/${this.ch.number}/${nx.letter}`);
  }

  key_(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (this.paused) this.closePause(); else this.openPause(); return; }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); }
    else if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); }
  }

  /* ── 开发者模式的操作记录（只有 ?dev=1 才记） ── */
  startLog() {
    this.log = DEV ? { chapter: this.ch.number, level: this.lv.letter, title: this.lv.title, startedAt: new Date().toISOString(), moves: [], rejects: 0, undos: 0, redos: 0 } : null;
  }
  logMove(a) {
    if (!this.log) return;
    const sid = (i) => (i == null ? 'hand' : this.B.slots[i].id);
    const m = { t: Math.round(this.now()), act: a.act };
    if (a.piece) m.piece = a.piece;
    if ('from' in a) m.from = sid(a.from);
    if ('to' in a) m.to = sid(a.to);
    if (a.why) m.why = a.why; // 放不进的原因：orient 角度不对 / occupied 格子里有片 / clash 和邻居对不上（直边压在接缝上也是这一种）
    if (a.act === 'place' && this.pos[a.piece].slot != null) m.r = E.rFromAngle(this.B, this.canon, this.pos[a.piece].slot, this.pos[a.piece].A);
    if (a.act === 'undo') this.log.undos++;
    if (a.act === 'redo') this.log.redos++;
    this.log.moves.push(m);
  }
  endLog(result) {
    if (!this.log) return;
    this.log.result = result;
    this.log.totalMs = Math.round(this.now());
    this.log.endedAt = new Date().toISOString();
    S.pushLog(this.log);
    this.log = null;
  }

  destroy() {
    this.dead = true;
    this.endLog(this.done ? 'done' : 'left');
    this.stopClock();
    if (this.drag) this.endDrag();
    if (this.held) clearTimeout(this.held.tm);
    for (const f of this.flash || []) clearTimeout(f.tm);
    clearTimeout(this.tipTm);
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('keydown', this.onKey);
    if (window.__jd && window.__jd.game === this) window.__jd.game = null;
  }
}

/* ── 开发者模式（?dev=1）：跳关、看答案、清进度、导出操作记录 ───────────── */

let devMod = null;
async function devAttach(game) {
  if (!devMod) devMod = await import('./dev.js');
  devMod.attach({ game, store, persist, chapters, loadChapter, loadManifest, E, S, fmtTime, go, toast, st, reload: route });
}

/* ── 启动 ───────────────────────────────────────────────────────────────── */

window.addEventListener('resize', () => { measure(); });
(async () => {
  try {
    await loadManifest();
    if (manifest.paywall && manifest.paywall.enforce && window.Capacitor && window.Capacitor.isNativePlatform()) {
      shop = await import('./shop.js');
      shop.boot({ st, persist, manifest, esc, icon, chapColor, L, toast, back, reload: route });
    }
    if (DEV) { devMod = await import('./dev.js'); devMod.boot({ store, persist, chapters, loadChapter, loadManifest, E, S, fmtTime, go, toast, st, reload: route }); }
    await route();
  } catch (e) {
    app.innerHTML = '<p class="err">加载失败 · Failed to load</p>';
    throw e;
  }
})();
