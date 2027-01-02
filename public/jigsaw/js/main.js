/**
 * JigDrop（暂名）网页模拟：界面和流程。
 *
 * 三屏，照站长的设计图（iPhone 17 Pro，402 × 874；首页 12-29 换成 UI 2.0；信息页、暂停菜单 12-30 照站长确认的效果图改版；游戏页还是 UI 1.0）：
 *   ① 首页：章节条，点一下就地展开这一章的十关  #/（#/c/1 = 首页、把第 1 章展开）
 *   ② 信息页  #/info      ③ 游戏页  #/p/1/A（暂停菜单、过关是游戏页上的浮层）；今日 #/p/today/2026-12-31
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
import { playSplash } from './splash.js';
import { setSound, sfx } from './sound.js';
import { LANGS, LANG_NAME, HTML_LANG, guessLang, t } from './i18n.js';

const qs = new URLSearchParams(location.search);
export const DEV = qs.has('dev') && qs.get('dev') !== '0';
const app = document.getElementById('app');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// 放不进那一下（照原来那张拼图页）：片在落点停 HOLD_MS 再回去；对不上的边亮 CLASH_MS（呼吸三下）。
const HOLD_MS = 650, CLASH_MS = 3000;
// 板上的片按住多久算长按（选中它，几片一起拖）：照原来那张拼图页的 450 毫秒。
const PICK_MS = 450;

let manifest = null;
let shop = null; // 购买窗口：App 里是 jigsaw-app/web/shop.js（真的收钱）；网页版是 paydemo.js，只给最底下那一章「付费示意」用
const chapters = {}; // 章号 → buildChapter() 的结果
let store = S.load();
const st = store.settings;
if (!LANGS.includes(st.lang)) st.lang = guessLang();
if (st.haptic == null) st.haptic = true;
if (st.sound == null) st.sound = true;
setSound(st.sound);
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
// 手机横过来：放不下，游戏页盖一层「请转回竖屏」（条件和 style.css 的 .turn 一致），计时也停。
const sideways = matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
const px = (n) => `calc(${n} * var(--u))`;
/** env(safe-area-inset-top / bottom) 的实际像素（打包成 App 后刘海、底部横条要让开；浏览器里通常是 0）。 */
function safeInsets() {
  const p = document.getElementById('sa-probe');
  const cs = p ? getComputedStyle(p) : null;
  return { top: cs ? parseFloat(cs.paddingTop) || 0 : 0, bottom: cs ? parseFloat(cs.paddingBottom) || 0 : 0 };
}

/* ── 颜色 ───────────────────────────────────────────────────────────────── */

// 片的颜色：站长 12-30 从一份 40 种的色表里挑的 13 种（原来挑了 14 种，和小球几乎同色的那一种去掉了）。数据里每片的 color 只是默认值，
// 每次打开一关从这一套里随机重新发（Game.dealColors）。颜色不是规则，只用来区分片。2026-12-31 站长要「尽量用颜色就能区分」：换掉三种
// 太接近的（#1367A5 → #4787B7、#FD8A89 → #F2D0C7、#712848 → #4D173C），末尾补四种，一共 17 种，一关里不再有同色的片。
const BASE = ['#A94044', '#4787B7', '#D1A44F', '#71569A', '#818C40', '#EF8DB3', '#0A6E71', '#154C27', '#054572', '#F2D0C7', '#4D173C', '#372F2A', '#988F89', '#CDDEA2', '#825B31', '#AFB3E3', '#009E7D'];
// 更多配色（站长 12-30：只留默认、色盲友好、莫兰迪三套）。存档里记的是序号：1 原来是「糖果」，去掉了，空着——存着 1 的人回到默认，
// 存着 2 的人还是莫兰迪。每一套的颜色数都要和 BASE 一样多，不然多出来的那几种在别的套里没有颜色。
const PALETTES = {
  0: BASE,
  2: ['#845454', '#6C9CB4', '#CCC09C', '#6C6C90', '#847854', '#C09090', '#48786C', '#0C3C30', '#24546C', '#90CCC0', '#3C3048', '#483C18', '#B4B4D8', '#839E6F', '#AFDDFE', '#FDC9DF', '#472118'],
};
// 色盲友好：前 13 种彼此、和小球在正常视觉和三种二色觉模拟下都分得开（CIEDE2000 ≥ 20 / 10，Machado 2009）。片上不写字母（站长 12-27：
// 「色盲友好模式中板块不需要加字母」），红线另加虚线（style.css 的 .cb .clash），不靠颜色也认得出。
const CB_COLORS = ['#C01854', '#3C54C0', '#D8CC30', '#18543C', '#0C849C', '#FCB4CC', '#6C480C', '#30D890', '#00183C', '#CC60D8', '#909078', '#A8C0FC', '#3C0000', '#A89EA6', '#65127F', '#846378', '#353535'];
const BALL_COLOR = '#D37738'; // 站长 2026-12-30 定的橘色；原先是红色 #E53935
const BALLS2 = { BALL: '#FFC400', BALL2: '#D32F2F' }; // 一关里有两个小球：一黄一红（站长 2026-12-31），两个可以互换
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
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  star: '<path d="m12 3 2.7 5.9 6.3.7-4.7 4.3 1.3 6.3-5.6-3.2-5.6 3.2 1.3-6.3L3 9.6l6.3-.7z" fill="#F5C68B" stroke="#F5C68B"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c2 0 2-1.6 1.4-2.8-.6-1.3.2-2.7 1.8-2.7H18a3 3 0 0 0 3-3C21 7 17 3 12 3z"/><path d="M7.5 11h.01M11 7.5h.01M15.5 8.5h.01"/>',
  haptic: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 9v6M19.5 9v6"/>',
  sound: '<path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  lang: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>',
};
const icon = (k, size = 24, sw = 2.3) =>
  `<svg class="ic" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="#fff" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// 全站一个圆角（站长 12-30）：按键、卡片、章节条、骰子都是 12（和 style.css 的 --r 同一个数），只有游戏页那颗暂停键和首页的说明键是圆的。
const R = 12;
// 首页右下角的说明键（站长 2027-01-01 的首页设计）：44 的圆，里面的 i 照设计图。
const I_BTN2 = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="22" class="f-btn"/><circle cx="22" cy="13.36" r="4.86" fill="#fff"/><rect x="18.22" y="20.65" width="7.56" height="14.85" rx="3.78" fill="#fff"/></svg>';
const PAUSE_BTN = '<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" class="f-btn"/><rect x="14" y="17" width="10" height="20" rx="5" fill="#fff"/><rect x="30" y="17" width="10" height="20" rx="5" fill="#fff"/></svg>';
const roundBtn = (k) => `<svg viewBox="0 0 54 54" aria-hidden="true"><rect width="54" height="54" rx="${R}" class="f-btn"/><g transform="translate(14 14) scale(1.0833)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</g></svg>`;

/* ── UI 2.0 首页的形状（照 JigDrop UI 2.0 那三张 SVG） ─────────────────────── */

// 设计图的圆角不是圆弧，是 Sketch 的「平滑圆角」：每个角三段贝塞尔，从边上离角 E 的地方弯进去。下面这一组是从章节条那条路径
// （371 × 61.86，E = 25.45）量出来、除以 E 的；关卡格（E 16.67）、用时牌（E 15.38）照同一组缩放——和设计图里各自那条路径差不到
// 0.12 像素。CSS 的 border-radius 只有圆弧，画不出这个形状，所以这几样都用 SVG 路径画。
// 12-30 起 E 不再各用各的：平滑圆角的 E 是看上去一样圆的圆弧半径的 1 / 0.789 倍（两种角都量「角尖到弧线」那一段），一律按 R 折算。
const RE = R / 0.789;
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
// 尺寸（设计图像素）：章节条 354 × 50、左 24、隔 8（站长 2027-01-01 的首页设计）；关卡格 49.67 × 49.78，横着隔 12.41、竖着隔 12.44（UI 2.0）。
const BAR = { x: 24, w: 354, h: 50, e: RE, gap: 8 };
const TILE = { w: 49.67, h: 49.78, e: RE, gx: 12.41, gy: 12.44 };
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
// 每一章的颜色在 style.css 的 --c1 … --c16，今日是 --ctoday。
const chapColor = (n) => `var(--c${n})`;

/* ── 小工具 ─────────────────────────────────────────────────────────────── */

export function fmtTime(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const p2 = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p2(m)}:${p2(x)}` : `${p2(m)}:${p2(x)}`;
}
/** 满一小时是「1:02:03」，比「00:42」宽一半：标一下，样式里把字缩小。 */
const longTime = (ms) => (ms >= 3600e3 ? ' data-long' : '');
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
  if (shop && n === shop.DEMO) return (chapters[n] = { ...await loadChapter(m.paywall.chapter), number: n }); // 付费示意：板面借付费第一章的，不另做数据
  const c = m.chapters.find((x) => x.number === n);
  if (!c || !c.file) return null;
  const r = await fetch('chapters/' + c.file, { cache: 'no-cache' });
  chapters[n] = E.buildChapter(await r.json());
  return chapters[n];
}
/*
 * 今日（站长 2026-12-31）：每天一关，不收费，**照浏览者设备上的当地日期**，零点换下一关。清单里 today = {dir, count, start}：start 那天是第 1 天，
 * 一天一份 today/N.json（只读当天那一份），count 天之后从头再来。当成只有一关的「章」：章号 'today'，关的名字是日期，记录和盘面都按日期存。
 * 小框、骰子那两处原来是章号和点数，这里是月和日。
 */
const dateStr = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
async function loadToday(date) {
  if (chapters.today && chapters.today.levels[0].letter === date) return chapters.today;
  const { dir, count, start } = (await loadManifest()).today;
  const day = Math.round((Date.parse(date) - Date.parse(start)) / 864e5); // 两边都当 UTC 零点算，不受夏令时影响
  if (!Number.isFinite(day)) return null;
  const r = await fetch(`chapters/${dir}${((day % count) + count) % count + 1}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error('today ' + r.status);
  const ch = E.buildChapter(await r.json()), [, m, d] = date.split('-');
  ch.levels[0].letter = date;
  ch.tag = +m; ch.die = String(+d);
  // 过了那一天就再也进不去的旧盘面，顺手清掉（记录留着）
  for (const k of Object.keys(store.saves)) if (k.startsWith('today-') && k !== keyOf('today', date)) delete store.saves[k];
  return (chapters.today = ch);
}
const levelName = (ch, lv) => (ch.number === 'today' ? `${L().today} · ${lv.letter}` : L().level(ch.number, lv.letter));
const homeOf = (ch) => (ch.number === 'today' ? '/' : '/c/' + ch.number);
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
  if (shop && n === shop.DEMO) return true; // 网页测试端的付费示意，一直锁着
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
  document.documentElement.classList.remove('in-game', 'at-home');
  document.documentElement.lang = HTML_LANG[st.lang];
  const [a, b, c] = h.split('/');
  await loadManifest();
  if (a === 'info') return renderInfo();
  if (a === 'c' && b) return renderHome(+b);
  if (a === 'p' && b && c) return renderPlay(b === 'today' ? b : +b, c);
  return renderHome();
}
window.addEventListener('hashchange', route);

/* ── ① 首页（UI 2.0）：章节条，点一下就地展开这一章的十关 ──────────────────── */

// 哪几章展开着：只记在这一次打开的页面里（不存档）。从一关里出来回到 #/c/N，那一章照样展开着。设计图第三张两章同时展开，
// 所以是一组，不是「只开一个」。
const openChaps = new Set();
// 排版照站长 2027-01-01 改好的首页：白底标志（116 见方）、名字 Piece、居中的「今日」蓝条，再往下是章节条。都从 .home 的 --top 往下数
// （style.css；App 里从灵动岛下面开始）。展开的十格上下各留 16。
const NAME_Y = 157, TODAY = { y: 170, w: 233, wFr: 272, h: 50 }, LIST_Y = 236, PAD_T = 16, PAD_B = PAD_T - BAR.gap; // PAD_B 下面还有条与条之间那一段
// 标志：第 12 章第 9 关的三片加小球（图标 R3 那一版），路径照设计图。
const LOGO = `<path d="M17.95,0 L98.05,0 C104.29,0 106.56,0.65 108.84,1.87 C111.12,3.09 112.91,4.88 114.13,7.16 C115.35,9.44 116,11.71 116,17.95 L116,98.05 C116,104.29 115.35,106.56 114.13,108.84 C112.91,111.12 111.12,112.91 108.84,114.13 C106.56,115.35 104.29,116 98.05,116 L17.95,116 C11.71,116 9.44,115.35 7.16,114.13 C4.88,112.91 3.09,111.12 1.87,108.84 C0.65,106.56 0,104.29 0,98.05 L0,17.95 C0,11.71 0.65,9.44 1.87,7.16 C3.09,4.88 4.88,3.09 7.16,1.87 C9.44,0.65 11.71,0 17.95,0 Z" fill="#fff"/><g transform="translate(-15.48 -58.16)"><path d="M33.66,82.6 C33.65,82.91 33.6,83.22 33.49,83.51 C33.4,83.74 33.28,83.96 33.12,84.15 C33.01,84.3 32.88,84.43 32.74,84.55 C31.65,85.44 30.2,85.06 28.91,85.15 C28.08,85.21 27.3,85.44 26.53,85.76 C25.72,86.09 25.01,86.62 24.36,87.2 C23.68,87.8 23.16,88.53 22.7,89.31 C20.89,92.33 21.14,96.33 22.97,99.26 C24.25,101.31 26.38,102.63 28.75,102.94 C30.07,103.12 31.54,102.64 32.68,103.52 C33.23,103.95 33.59,104.61 33.65,105.31 C33.69,105.87 33.6,106.44 33.69,107 C33.84,107.9 34.49,108.67 35.36,108.97 C35.66,109.08 35.98,109.12 36.3,109.11 C37.21,109.06 37.77,108.53 38.42,107.95 C38.74,107.67 39.08,107.4 39.43,107.15 C40.94,106.09 42.67,105.45 44.51,105.91 C44.95,106.02 45.38,106.19 45.79,106.39 C47.98,107.48 49.66,109.45 51.22,111.28 C51.97,112.17 52.71,113.09 53.45,113.99 C53.97,114.62 54.49,115.25 55.03,115.86 C55.35,116.23 55.67,116.6 56.01,116.95 C56.32,117.27 56.62,117.58 56.94,117.88 C58.47,119.38 60.54,120.87 62.81,120.66 C63.23,120.62 63.65,120.53 64.05,120.4 C64.82,120.14 65.52,119.74 66.19,119.28 C67.26,118.53 68.18,117.58 69.07,116.63 C69.63,116.03 70.17,115.39 70.69,114.76 C71.33,113.99 71.96,113.34 71.97,112.31 L71.97,105.09 C71.96,103.99 71.25,103.03 70.21,102.69 L60.57,99.59 C59.53,99.25 58.84,98.29 58.82,97.2 L58.81,90.94 C58.82,89.85 59.52,88.89 60.56,88.54 L70.21,85.43 C71.25,85.09 71.96,84.12 71.97,83.02 L71.97,77.43 C71.95,76.04 70.83,74.92 69.44,74.9 L64.27,74.9 C63.1,74.89 62.07,74.09 61.81,72.94 C61.65,72.25 61.75,71.4 61.74,70.76 C61.73,69.9 61.59,69.05 61.3,68.25 C60.01,64.77 56.43,62.73 52.83,62.71 C49.23,62.69 45.55,64.79 44.31,68.28 C44.03,69.09 43.89,69.93 43.88,70.79 C43.88,71.39 43.97,72.26 43.82,72.92 C43.56,74.07 42.53,74.88 41.37,74.89 L36.18,74.9 C34.79,74.92 33.67,76.04 33.65,77.43 L33.66,82.6 Z" style="fill:var(--sand)"/><path d="M116.66,74.89 L109.86,74.89 C109.56,74.9 109.25,74.95 108.97,75.06 C108.73,75.15 108.52,75.27 108.32,75.42 C108.17,75.54 108.02,75.68 107.9,75.83 C107.01,76.93 107.42,78.39 107.31,79.68 C107.25,80.29 107.11,80.86 106.93,81.44 C105.8,85 102,87.05 98.43,87.09 C94.86,87.13 91,84.98 89.88,81.44 C89.7,80.86 89.56,80.28 89.5,79.68 C89.39,78.39 89.8,76.93 88.91,75.83 C88.79,75.68 88.65,75.54 88.49,75.42 C88.3,75.27 88.08,75.15 87.85,75.06 C87.56,74.95 87.26,74.9 86.95,74.89 L81.78,74.89 C80.39,74.91 79.26,76.03 79.25,77.42 L79.25,83.01 C79.24,84.1 78.54,85.06 77.5,85.41 L67.85,88.52 C66.8,88.86 66.1,89.83 66.09,90.92 L66.09,97.17 C66.1,98.27 66.8,99.24 67.85,99.58 L77.49,102.67 C77.75,102.76 77.99,102.88 78.21,103.04 C78.38,103.16 78.53,103.3 78.66,103.46 C80.11,105.21 78.34,107.93 79.95,109.61 C80.09,109.76 80.25,109.89 80.42,110 C80.65,110.14 80.9,110.25 81.16,110.31 C81.75,110.46 82.4,110.39 82.95,110.1 C83.36,109.88 83.74,109.57 84.14,109.33 C85.15,108.72 86.18,108.14 87.27,107.66 C89.43,106.72 91.7,105.97 94.04,105.62 C95.48,105.4 96.91,105.29 98.36,105.27 C100.44,105.23 102.58,105.48 104.6,105.98 C105.19,106.13 105.64,106.25 106.22,106.42 C106.53,106.5 106.83,106.63 107.14,106.69 C107.79,106.81 108.48,106.67 109.02,106.29 C109.61,105.89 110.01,105.25 110.1,104.54 C110.14,104.23 110.1,103.93 110.1,103.62 C110.1,103.22 110.16,102.82 110.25,102.43 C110.54,101.08 111.39,99.89 112.26,98.86 C113.16,97.8 114.2,96.85 115.26,95.96 C116.02,95.31 116.79,94.68 117.56,94.05 C118.21,93.52 118.86,92.99 119.5,92.45 C119.99,92.03 120.49,91.6 120.97,91.16 C121.31,90.85 121.64,90.53 121.97,90.2 C123.55,88.58 125.2,86.52 125.02,84.1 C124.98,83.59 124.86,83.1 124.69,82.62 C124.48,82.01 124.16,81.43 123.79,80.9 C123.07,79.86 122.21,78.93 121.29,78.07 C120.58,77.41 119.85,76.78 119.11,76.16 C118.34,75.52 117.7,74.9 116.66,74.89 L116.66,74.89 Z" style="fill:var(--c1)"/><path d="M34.57,158.8 L44.72,158.8 C45.72,158.81 46.6,159.39 47.02,160.29 L50.51,168.13 C50.66,168.45 50.87,168.75 51.14,168.99 C52.4,170.12 54.42,169.65 55.12,168.13 L58.61,160.29 C59.03,159.39 59.91,158.81 60.91,158.8 L66.63,158.8 C68.28,158.78 69.52,157.19 69.06,155.59 C68.89,154.99 68.47,154.49 68.14,153.98 C67.82,153.48 67.54,152.97 67.25,152.45 C66.96,151.92 66.67,151.34 66.43,150.78 C65.97,149.73 65.57,148.66 65.22,147.57 C64.76,146.14 64.43,144.62 64.26,143.13 C63.92,140.2 64.01,137.31 64.55,134.4 C64.71,133.53 64.94,132.68 65.18,131.84 C65.27,131.55 65.39,131.27 65.45,130.97 C65.57,130.41 65.49,129.82 65.23,129.31 C64.85,128.56 64.1,128.04 63.26,127.95 C62.84,127.9 62.42,127.97 61.99,127.94 C61.36,127.88 60.74,127.71 60.16,127.46 C57.81,126.43 56.02,124.32 54.41,122.42 C53.77,121.66 53.14,120.88 52.5,120.11 C51.98,119.47 51.45,118.83 50.91,118.2 C50.5,117.71 50.07,117.24 49.64,116.78 C47.98,115.01 45.78,112.99 43.17,113.03 C41.51,113.05 40.08,113.91 38.81,114.9 C37.99,115.55 37.24,116.31 36.54,117.08 C36.21,117.44 35.9,117.8 35.58,118.17 C35.22,118.59 34.91,118.98 34.76,119.52 C34.71,119.74 34.68,119.96 34.68,120.19 C34.69,120.8 34.93,121.4 35.34,121.85 C35.52,122.06 35.75,122.22 35.96,122.4 C36.44,122.82 36.93,123.24 37.39,123.69 C39.28,125.51 41.42,127.83 41.08,130.68 C41.03,131.12 40.91,131.56 40.75,131.98 C39.92,134.17 38.05,135.92 36.32,137.42 C35.57,138.06 34.81,138.7 34.05,139.32 C33.27,139.96 32.49,140.59 31.73,141.24 C31.24,141.65 30.77,142.07 30.29,142.49 C29.94,142.81 29.59,143.14 29.26,143.49 C27.67,145.12 26,147.2 26.21,149.62 C26.24,150.03 26.32,150.44 26.45,150.84 C26.71,151.62 27.12,152.34 27.59,153.01 C28.34,154.08 29.29,155.01 30.24,155.9 C30.84,156.46 31.47,156.98 32.09,157.51 C32.85,158.16 33.52,158.79 34.56,158.8 L34.57,158.8 Z" style="fill:var(--green)"/><circle cx="98.41" cy="139.64" r="27.09" style="fill:var(--c2)"/></g>`;
const MARK_K = { sq2: 1.6, tri2: 1.45, sq3: 1.2, strip: 1.4, col: 1.2 };
/**
 * 板形小图标（站长 2027-01-01）：板的形状 + 几颗圆球，不用点开就知道这一章（今日：这一天）是什么板。大板（大三角、4×4、十字、六边形）格子 8.6，
 * 小板照 MARK_K 放大一点（站长 2027-01-01），看着差不多重、大板仍然最大；
 * 一列的板横着画五格，只表示「一列」。每一格往里收一点再描同色圆头的边，角就是圆的。(cx, cy) 是板形的中心，球排在右边。
 * 返回 [svg, 离中心往右伸多远]。
 */
function boardMark(kind, balls, cx, cy, fill) {
  const C = 8.6 * (MARK_K[kind] || MARK_K[kind.replace(/\d/, '')] || 1), T = C * 1.45, H = T * Math.sqrt(3) / 2, n = +kind.slice(-1), i5 = [-2, -1, 0, 1, 2], f = (v) => +v.toFixed(2);
  const poly = (pts) => 'M' + pts.map(([x, y]) => `${f(cx + x)} ${f(cy + y)}`).join('L') + 'Z';
  const sq = (x, y, h = C / 2 - 1.65) => poly([[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]);
  const ring = (x, y, R, k, a0) => poly(Array.from({ length: k }, (_, i) => { const a = a0 + i * 2 * Math.PI / k; return [x + R * Math.cos(a), y + R * Math.sin(a)]; }));
  const tri = (x, top, up) => ring(x, top + H * (up ? 2 : 1) / 3, T / Math.sqrt(3) - 3.3, 3, (up ? -1 : 1) * Math.PI / 2);
  const grid = (k) => Array.from({ length: k * k }, (_, i) => sq((i % k - (k - 1) / 2) * C, (Math.floor(i / k) - (k - 1) / 2) * C));
  const a = 4.48, b = 15.23;
  const d = kind.startsWith('sq') ? grid(n)
    : kind.startsWith('col') ? i5.map((i) => sq(i * C, 0))
    : kind.startsWith('strip') ? i5.map((i) => tri(i * T / 2, -H / 2, i % 2 === 0))
    : kind.startsWith('tri') ? Array.from({ length: n * n }, (_, i) => { const r = Math.floor(Math.sqrt(i)), q = i - r * r; return tri((q - r) * T / 2, (r - n / 2) * H, q % 2 === 0); })
    : kind === 'cross' ? [poly([[-a, -b], [a, -b], [a, -a], [b, -a], [b, a], [a, a], [a, b], [-a, b], [-a, a], [-b, a], [-b, -a], [-a, -a]])]
    : [ring(0, 0, 15.7, 6, Math.PI / 2)];
  const dots = Array.from({ length: balls }, (_, i) => `<circle cx="${f(cx + 32.75 + i * 17.5)}" cy="${cy}" r="6.75"/>`).join('');
  return [`<g style="fill:${fill}"><path d="${d.join('')}" stroke-width="1.8" stroke-linejoin="round" style="stroke:${fill}"/>${dots}</g>`, balls ? 39.5 + (balls - 1) * 17.5 : 17];
}
/** 板形和小球数：一章里取最少的那一关（第 9 章有的关有小球、有的没有，按没有画）。 */
const markOf = (ch) => [ch.levels[0].kind, Math.min(...ch.levels.map((lv) => lv.pieces.filter((p) => p.is_ball).length))];
function chapInfo(c, ch) {
  if (!c.file || !ch) return { kind: 'soon', done: 0 };
  if (isPaid(c.number, 0)) return { kind: 'paid', done: 0 };
  const done = ch.levels.filter((lv) => isDone(c.number, lv.letter)).length;
  const total = ch.levels.reduce((t, lv) => t + ((store.done[keyOf(c.number, lv.letter)] || {}).best || 0), 0);
  return { kind: done === ch.levels.length ? 'full' : done ? 'part' : 'none', done, total, n: ch.levels.length };
}
/** 进度那一段的路径：f = 做完几关 / 一共几关。 */
const barFill = (y, f) => rrPath(BAR.x, y, BAR.e + (BAR.w - BAR.e) * f, BAR.h, BAR.e);
/** from：刚从游戏里回来、这一章多过了几关，先画成原来那么长（grow() 再让它长到现在这么长）；平常不给。 */
function barSVG(c, ch, info, y, from) {
  const n = c.number, col = chapColor(n), dark = info.kind === 'soon' || info.kind === 'paid', mark = ch && markOf(ch);
  // 章号和板形：白条上是章节色，进度盖到哪儿、哪儿换成白的（同一份画两遍，白的那份按进度裁）。没内容 / 付费是浅褐条。
  const ink = (fill, fill2 = fill) => `<text x="40" y="${y + 40.4}" class="hnum" font-size="44" style="fill:${fill}">${n}</text>${mark ? boardMark(...mark, 307, y + BAR.h / 2, fill2)[0] : ''}`;
  const base = `<path d="${rrPath(BAR.x, y, BAR.w, BAR.h, BAR.e)}" style="fill:${dark ? 'var(--lock)' : '#fff'}"/>${dark ? ink('var(--lockn)', 'var(--lockm)') : ink(col)}`;
  if (!info.done) return base;
  const p = `<path class="prog" data-y="${y}" d="${barFill(y, (from ?? info.done) / info.n)}" style="fill:${col}"/>`;
  return `${base}${p}<clipPath id="pg${n}">${p}</clipPath><g clip-path="url(#pg${n})">${ink('#fff')}</g>`;
}
/*
 * 过了新的一关、回到首页：那一章的进度从原来那么长慢慢长到现在这么长（站长 12-30）。只改一条路径的 d，不锁操作——滑动、点按、
 * 展开都照常；中途整页重画（展开一章）就停在最后的样子。grown 记「这一章出发时过了几关」，连着过几关再回来就一口气长过去。
 */
const grown = new Map();
function growBar(n, from, to, total) {
  const es = app.querySelectorAll(`.chap[data-n="${n}"] .prog`); // 看得见的那一段，和裁白字用的那一份
  if (!es.length) return;
  const t0 = performance.now() + 250, y = +es[0].dataset.y;
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - t0) / 900));
    const d = barFill(y, (from + (to - from) * (1 - (1 - t) ** 3)) / total);
    es.forEach((e) => e.setAttribute('d', d));
    if (t < 1 && es[0].isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
/** i：第几关（0 起）；今日给的是「几号」（字符串），画成数字。 */
const dayText = (x, y, i, attr) => `<text x="${x}" y="${y + 10.5}" text-anchor="middle" class="num" font-size="29" ${attr}>${i}</text>`;
function tileSVG(x, y, i, done, col, e = TILE.e) {
  const cx = x + TILE.w / 2, cy = y + TILE.h / 2;
  const bg = done ? `style="fill:${col}"` : 'fill="#fff"', dot = done ? 'fill="#fff"' : `style="fill:${col}"`;
  const pips = typeof i === 'string' ? dayText(cx, cy, i, dot) : i === 9 ? `<circle cx="${cx}" cy="${cy}" r="${PIP10_R}" ${dot}/>` : PIPS[i].map(([dx, dy]) => `<circle cx="${+(cx + dx).toFixed(2)}" cy="${+(cy + dy).toFixed(2)}" r="${PIP_R}" ${dot}/>`).join('');
  return `<path d="${rrPath(x, y, TILE.w, TILE.h, e)}" ${bg}/>${pips}`;
}
/** 单独一颗骰子（游戏页上方、暂停菜单、再次挑战的弹窗）：和首页那一格同一个画法。w = 显示多宽（设计图像素），圆角按它折算成一样大。 */
const dieSVG = (n, i, done, w = TILE.w) => `<svg class="die" viewBox="0 0 ${TILE.w} ${TILE.h}" aria-hidden="true">${tileSVG(0, 0, i, done, chapColor(n), RE * TILE.w / w)}</svg>`;
/**
 * 结算时那颗骰子（站长 12-30）：白底的骰子从左往右填成章节色，填过一颗点子，那颗点子就变白。三层叠着：白底色点的骰子、只有章节色
 * 的一层（CSS 从左往右揭开）、点子（各等各的时候从章节色变白、弹一下），整颗骰子跟着轻轻晃一下。减弱动态效果时没有动画，直接就是过了的样子。
 */
const FILL_MS = 500; // 和 style.css 的 wipe 一样长（站长 12-30：再快一点；原先 900）
function dieFill(n, i, w) {
  const c = chapColor(n), e = RE * TILE.w / w, svg = (cls, html) => `<svg${cls} viewBox="0 0 ${TILE.w} ${TILE.h}">${html}</svg>`;
  const day = typeof i === 'string';
  const ps = day ? [] : i === 9 ? [[0, 0]] : [...PIPS[i]].sort((a, b) => a[0] - b[0] || a[1] - b[1]), r = i === 9 ? PIP10_R : PIP_R;
  const pips = ps.map(([dx, dy], k) => {
    // 填色先快后慢（y = 2t − t²），倒过来算「填过这颗点子」是什么时候
    const x = TILE.w / 2 + dx, at = 1 - Math.sqrt(1 - (x + r) / TILE.w), up = ps.slice(0, k).filter((q) => q[0] === dx).length; // 同一列的从上往下一颗晚 60 毫秒
    return `<circle cx="${x.toFixed(2)}" cy="${(TILE.h / 2 + dy).toFixed(2)}" r="${r}" fill="#fff" style="animation-delay:${Math.round(300 + at * FILL_MS + up * 60)}ms"/>`;
  }).join('') + (day ? dayText(TILE.w / 2, TILE.h / 2, i, `fill="#fff" style="animation-delay:${300 + FILL_MS / 2}ms"`) : '');
  return `<div class="die fill" style="--c:${c}" aria-hidden="true">${svg('', tileSVG(0, 0, i, false, c, e))}${svg(' class="wipe"', `<path d="${rrPath(0, 0, TILE.w, TILE.h, e)}" style="fill:${c}"/>`)}${svg(' class="pips"', pips)}</div>`;
}
const homeScroll = {};
async function renderHome(expand) {
  if (expand) openChaps.add(expand);
  const keepY = renderHome.again ? window.scrollY : 0;
  renderHome.again = false;
  const m = await loadManifest();
  const T = L(), todayW = st.lang === 'fr' ? TODAY.wFr : TODAY.w; // Aujourd’hui 长，条放宽，给板形留位置
  const rows = [], grow = [];
  let y = LIST_Y;
  for (const c of shop && shop.DEMO ? [...m.chapters, { number: shop.DEMO, file: 'demo' }] : m.chapters) {
    const ch = c.file ? await loadChapter(c.number) : null;
    const info = chapInfo(c, ch);
    const open = !!ch && info.kind !== 'paid' && openChaps.has(c.number);
    const from = reduced.matches || info.done <= grown.get(c.number) ? undefined : grown.get(c.number);
    if (from != null) grow.push([c.number, from, info.done, info.n]);
    const label = T.chapter(c.number) + (info.kind === 'soon' ? ' · ' + T.soon : info.kind === 'paid' ? ' · ' + (shop ? shop.label() : T.paid) : info.kind === 'full' ? ' · ' + fmtTime(info.total) : ` · ${info.done}/${info.n}`);
    rows.push(`<button class="chap" data-n="${c.number}" data-kind="${info.kind}" style="top:${px(y)}" aria-label="${esc(label)}"${ch && info.kind !== 'paid' ? ` aria-expanded="${open}"` : ''}>
      <svg viewBox="${BAR.x} ${y} ${BAR.w} ${BAR.h}" aria-hidden="true">${barSVG(c, ch, info, y, from)}</svg></button>`);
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
      y += Math.ceil(ch.levels.length / 5) * (TILE.h + TILE.gy) - TILE.gy + PAD_B;
    }
    y += BAR.gap;
  }
  // 底下那三颗圆点：展开之后列表变长也不动——它钉在屏幕底边（离底 --bot，12-30 从 59 往下挪，多露出几章），列表在它上面滚。站长 12-29：
  // 下面不要一刀切断，渐变淡没；三颗点的意思是「下面还有」，点一下把下面的内容滑上来（和手指往上滑一样）。
  // 底栏：说明键（44）和圆点钉在底边，后面是实心底色，再往上 85 渐变淡没。滑到底时渐变收掉（.end），最后一条停在说明键上面 12。
  const FADE = 85, FOOT = `calc(${44 + FADE} * var(--u) + var(--bot))`;
  const dots = `<div class="foot" style="height:${FOOT};--fade:calc(${FADE} * var(--u))"><button class="more" id="moreBtn" aria-label="${esc(T.more)}"><svg viewBox="120 826 162 32" aria-hidden="true">${[183, 201, 219].map((x) => `<circle cx="${x}" cy="842" r="5" class="f-btn"/>`).join('')}</svg></button><button class="ibtn" id="infoBtn" aria-label="${esc(T.info)}">${I_BTN2}</button></div>`;
  document.documentElement.classList.add('at-home');
  app.innerHTML = `<main class="screen home" style="height:calc(${y - BAR.gap + 12 + 44} * var(--u) + var(--bot))">
    <h1 class="title" style="top:0"><svg viewBox="0 0 116 ${NAME_Y}" aria-hidden="true">${LOGO}<text x="58" y="${NAME_Y}" text-anchor="middle" class="hnum" font-size="44" style="fill:var(--ink)">Piece</text></svg><span class="sr">Piece</span></h1>
    <button class="today" id="todayBtn" style="top:${px(TODAY.y)};width:${px(todayW)};height:${px(TODAY.h)}" aria-label="${esc(T.today)}"></button>
    ${rows.join('')}${dots}
  </main>`;
  window.scrollTo(0, keepY);
  grown.clear();
  grow.forEach((g) => growBar(...g));
  // 从一关退出来（#/c/N）：那一章的十格要是被底栏挡住，滚到它的章节条排在第一条章节条原来那个位置。
  const foot = app.querySelector('.foot');
  const listTop = app.querySelector('.chap').getBoundingClientRect().top + window.scrollY;
  if (expand && !keepY) {
    const tiles = app.querySelectorAll(`.tile[data-n="${expand}"]`), bar = app.querySelector(`.chap[data-n="${expand}"]`);
    const last = tiles[tiles.length - 1];
    if (bar && last && last.getBoundingClientRect().bottom > foot.getBoundingClientRect().top) {
      window.scrollTo(0, bar.getBoundingClientRect().top + window.scrollY - listTop);
    }
  }
  app.querySelector('#infoBtn').onclick = () => go('/info');
  // 「今日」：每天一关，不收费。点的那一刻才看是哪天；今天的过了就换成底色，页面开着过了零点再换回来。
  const tb = app.querySelector('#todayBtn');
  let midnight;
  const paintToday = () => {
    const n = new Date();
    const date = dateStr(n), done = isDone('today', date), cy = TODAY.h / 2;
    tb.classList.toggle('done', done);
    // 右边是这一天那一关的板形（当天的数据点进去也要用，这里先取好）；取不到就只有字。
    const paint = (ch) => {
      const [kind, balls] = ch ? markOf(ch) : [], right = ch ? boardMark(kind, balls, 0, cy, '')[1] : 0;
      tb.innerHTML = `<svg viewBox="0 0 ${todayW} ${TODAY.h}" aria-hidden="true"><path d="${rrPath(0, 0, todayW, TODAY.h, BAR.e)}" style="fill:var(--ctoday)"/><text x="16" y="${cy + (st.lang === 'fr' ? 7 : 9.5)}" class="hnum tword" fill="#fff">${esc(T.today)}${done ? '<tspan class="tick" dx="6">✓</tspan>' : ''}</text>${ch ? boardMark(kind, balls, Math.min(todayW - 45, todayW - 16 - right), cy, '#fff')[0] : ''}</svg>`;
    };
    const have = chapters.today && chapters.today.levels[0].letter === date && chapters.today;
    paint(have);
    if (!have && m.today) loadToday(date).then((ch) => { if (tb.isConnected && dateStr() === date) paint(ch); }, () => {});
    clearTimeout(midnight);
    midnight = setTimeout(paintToday, new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1) - n + 50);
  };
  paintToday();
  document.addEventListener('visibilitychange', paintToday);
  tb.onclick = () => {
    if (!m.today) { nope(tb); toast(T.soon); return; }
    const date = dateStr(), start = () => go('/p/today/' + date);
    if (isDone('today', date)) askReplay(tb, 'today', String(+date.slice(8)), keyOf('today', date), start); else start();
  };
  // 下面没有更多了，三颗圆点藏起来（站长 12-29）；往回滑、或者展开一章之后下面又有东西了，再出来。
  const atEnd = () => foot.classList.toggle('end', window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2);
  atEnd();
  window.removeEventListener('scroll', homeScroll.fn || atEnd);
  window.removeEventListener('resize', homeScroll.fn || atEnd);
  homeScroll.fn = atEnd;
  window.addEventListener('scroll', atEnd, { passive: true });
  window.addEventListener('resize', atEnd, { passive: true });
  cleanup = () => { window.removeEventListener('scroll', atEnd); window.removeEventListener('resize', atEnd); homeScroll.fn = null; clearTimeout(midnight); document.removeEventListener('visibilitychange', paintToday); };
  // 点三颗圆点：往下滑一屏列表那么高（第一条章节条到渐变上面那一段），和手指往上滑一样。
  app.querySelector('#moreBtn').onclick = () => {
    const view = foot.getBoundingClientRect().top - listTop;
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
    b.onclick = () => {
      const n = +b.dataset.n, i = +b.dataset.i, s = b.dataset.state;
      if (s === 'locked') { nope(b); toast(T.locked); return; }
      if (s === 'paid') { nope(b); toast(T.paid); return; }
      // 已经过了的：先看一眼记录，点了才开始（站长 12-30）。
      if (s === 'done') askReplay(b, n, i, keyOf(n, chapters[n].levels[i].letter), () => enter(n, i)); else enter(n, i);
    };
  });
  const enter = async (n, i) => {
    const ch = await loadChapter(n);
    // 先把地址换成 #/c/N（不进历史），从这一关退出来 history.back() 回到的就是「这一章展开着」的首页。
    history.replaceState(null, '', '#/c/' + n);
    navStack[navStack.length - 1] = 'c/' + n;
    go(`/p/${n}/${ch.levels[i].letter}`);
  };
}

/**
 * 首页上点一关已经过了的：先弹出记录（大字最优、小字上次），点「再次挑战」才进去、才开始计时（站长 12-30）。
 * 这一关里还有「保存」过、没打完的盘面时，进去是接着那一盘，所以那颗键写「继续」。
 * 只在首页上问；结算界面的「下一关」照旧直接进。
 */
function askReplay(tile, n, i, key, start) {
  const T = L(), rec = store.done[key];
  const goLabel = store.saves[key] ? T.resume : T.again;
  const ov = document.createElement('div');
  ov.className = 'ov pause ask';
  ov.innerHTML = `<div class="acard" role="dialog" aria-modal="true" aria-label="${esc(tile.getAttribute('aria-label') || tile.textContent)}">
      ${dieSVG(n, i, true, 90)}
      <div class="abest num"${longTime(rec.best)} aria-label="${esc(T.best)} ${fmtTime(rec.best)}">${icon('star', 24)}<span>${fmtTime(rec.best)}</span></div>
      <p class="alast">${esc(T.last)} <span class="num">${fmtTime(rec.last)}</span></p>
      <div class="arow">
        <button class="rbtn" id="aBack">${icon('close', 28)}<span>${esc(T.back)}</span></button>
        <button class="rbtn go" id="aGo">${icon('next', 30)}<span>${esc(goLabel)}</span></button>
      </div>
    </div>`;
  const close = () => { ov.remove(); tile.focus({ preventScroll: true }); };
  ov.onclick = (e) => { if (e.target === ov) close(); };
  ov.onkeydown = (e) => { if (e.key === 'Escape') close(); };
  app.querySelector('.home').appendChild(ov);
  ov.querySelector('#aBack').onclick = close;
  ov.querySelector('#aGo').onclick = start;
  ov.querySelector('#aGo').focus({ preventScroll: true });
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
      await Promise.all(anims.map((a) => a.finished.catch(() => {})));
    } else {
      const tiles = [...app.querySelectorAll(`.tile[data-n="${n}"]`)];
      const last = tiles[tiles.length - 1];
      const gap = last ? last.getBoundingClientRect().bottom + PAD_B * U - bar.getBoundingClientRect().bottom : 0;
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
      await Promise.all(anims.map((a) => a.finished.catch(() => {})));
      await redraw();
    }
  } finally {
    homeBusy = false;
  }
}

/* ── ② 信息页 ───────────────────────────────────────────────────────────── */

// 三幅图示（站长 12-30：文字尽量只留一个词、一句话）：点一下转、拖进格子、一凸一凹扣上。片的轮廓取自第 3 章第 4 关。
// 先转再放（站长 2027-01-01：原先「拖入」在「点转」前面，反了——放的时候不替玩家转，得先转对角度才放得进）。次序和 i18n 的 steps 对着。
const GUIDE = [
  '<path transform="translate(46 47) scale(.54)" d="M-50-50H-17L0-12 17-50H50L23 0 50 50 0 77-50 50V17L-12 0-50-17Z" fill="#818C40"/><path d="M11 27a40 40 0 0 1 66-9M78 4v15H63" fill="none" stroke="#424242" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>',
  '<rect x="2" y="2" width="60" height="60" rx="4" fill="none" stroke="#B9B9B9" stroke-width="2" stroke-dasharray="6 5"/><path transform="translate(46 52) scale(.46)" d="M-50-50H-13V-92H13V-50H50L77 0 50 50 0 77-50 50V17L-12 0-50-17Z" fill="#1367A5"/>',
  '<path d="M8 20h33v17l19 10-19 10v17H8z" fill="#712848"/><path d="M48 20h33v54H48V61l19-14-19-14z" fill="#D37738"/>',
];
function renderInfo() {
  window.scrollTo(0, 0);
  const T = L();
  const zh = st.lang.startsWith('zh');
  const sw = (on) => `<span class="sw${on ? ' on' : ''}" aria-hidden="true"><i></i></span>`;
  // 配色一行三套，点哪套就是哪套（原先「色盲友好」一个开关、「更多配色」一行轮换，两行管的是同一件事）。存档的写法不变：
  // 色盲那一套还是 settings.cb，和暂停菜单里那颗是同一个；关掉它就回到 settings.palette 记着的那一套。
  const cur = st.cb ? 'cb' : st.palette === 2 ? 2 : 0;
  const dot = (c) => `<i style="background:${c}"></i>`;
  const chips = [0, 'cb', 2].map((k) => {
    const cb = k === 'cb', on = k === cur;
    return `<button class="chip${on ? ' on' : ''}" data-pal="${k}" role="radio" aria-checked="${on}" aria-label="${esc(cb ? T.cb : T.pal[k])}">${cb ? icon('eye', 22) + dot(CB_COLORS[2]) + dot(CB_COLORS[4]) : [1, 9, 4, 3].map((i) => dot(PALETTES[k][i])).join('')}</button>`;
  }).join('');
  app.innerHTML = `<main class="screen info${zh ? '' : ' latin'}" style="height:${px(702)}">
    <button class="cbtn l" id="backBtn" aria-label="${esc(T.back)}">${roundBtn('back')}</button>
    <button class="big-i" id="bigI" aria-label="${esc(T.back)}">
      <svg viewBox="0 0 62 154" aria-hidden="true"><circle cx="31" cy="31" r="31" fill="#fff"/><rect x="13" y="82" width="36" height="72" rx="18" fill="#fff"/></svg>
    </button>
    <section class="panel guide" style="top:${px(146)};height:${px(196)}">
      <div class="steps">${GUIDE.map((g, i) => `<figure><svg viewBox="0 0 92 92" aria-hidden="true">${g}</svg><figcaption>${esc(T.steps[i])}</figcaption></figure>`).join('')}</div>
      <p>${esc(T.goal)}</p>
    </section>
    <div class="panel row" id="row-palette" role="radiogroup" aria-label="${esc(T.palette)}" style="top:${px(358)}">${icon('palette', 32)}<span class="lab">${esc(T.palette)}</span><span class="chips">${chips}</span></div>
    <button class="panel row" id="row-haptic" aria-pressed="${!!st.haptic}" style="top:${px(440)}">${icon('haptic', 32)}<span class="lab">${esc(T.haptic)}</span>${sw(st.haptic)}</button>
    <button class="panel row" id="row-sound" aria-pressed="${!!st.sound}" style="top:${px(522)}">${icon('sound', 32)}<span class="lab">${esc(T.sound)}</span>${sw(st.sound)}</button>
    <button class="panel row" id="row-lang" style="top:${px(604)}">${icon('lang', 32)}<span class="lab">${esc(T.lang)}</span><span class="val">${esc(LANG_NAME[st.lang])}</span></button>
  </main>`;
  app.querySelector('#backBtn').onclick = () => back('/');
  app.querySelector('#bigI').onclick = () => back('/');
  app.querySelectorAll('.chip').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.pal;
      st.cb = k === 'cb';
      if (!st.cb) st.palette = +k;
      persist(); renderInfo();
      toast(b.getAttribute('aria-label'));
    };
  });
  app.querySelector('#row-haptic').onclick = () => {
    st.haptic = !st.haptic; persist();
    if (st.haptic && !navigator.vibrate) toast(L().hapticNoIOS); else buzz(15);
    renderInfo();
  };
  app.querySelector('#row-sound').onclick = () => {
    st.sound = !st.sound; persist();
    setSound(st.sound);
    sfx('tap'); // 打开的那一下响一声；关掉就不响了
    renderInfo();
  };
  app.querySelector('#row-lang').onclick = () => {
    st.lang = LANGS[(LANGS.indexOf(st.lang) + 1) % LANGS.length]; persist();
    document.documentElement.lang = HTML_LANG[st.lang];
    renderInfo();
  };
}

/* ── ③ 游戏页 ───────────────────────────────────────────────────────────── */

async function renderPlay(n, letter) {
  const isToday = n === 'today', at = location.hash;
  if (isToday) {
    // 网址里是别的日子（昨天留下的页面、收藏的网址）：换成今天。刚玩完的那一关过了零点点「重开」还是它。
    const now = dateStr(), cur = chapters.today && chapters.today.levels[0].letter;
    if (!DEV && letter !== now && letter !== cur) { location.replace('#/p/today/' + now); return; }
  }
  let ch;
  try { ch = await (isToday ? loadToday(letter) : loadChapter(n)); } catch (e) { toast(L().err); location.replace('#/'); return; }
  if (location.hash !== at) return; // 还在下载就走开了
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
    this.die = ch.die ?? li; // 骰子：第几关；今日是几号
    // 这一关的板面和片的标准形：第一章每关同一张板，第二章每关自己一张（engine.buildChapter）。
    this.B = lv.board; this.canon = lv.canon;
    this.N = this.B.slots.length;
    this.fixed = new Set((lv.prefilled || []).map((f) => f.piece));
    this.fixedSlots = new Set((lv.prefilled || []).map((f) => this.B.index[f.slot]));
    this.handIds = lv.pieces.filter((p) => !this.fixed.has(p.id)).map((p) => p.id);
    this.sols = E.solve(ch, lv);
    this.two = lv.pieces.some((p) => p.id === 'BALL2');
    this.dealColors();
    this.hist = []; this.fut = [];
    this.picked = new Set(); // 板上长按选中的那几片，一起拖
    this.paused = preview; this.done = false; // 只看的时候当作一直暂停着：动不了、不计时
    this.elapsed = 0; this.since = 0;
    this.rec = store.done[this.key]; // 进来之前的记录：有就是「再次挑战」，上方显示现在的用时和最优用时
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
    this.onResize = () => { measure(); this.layout(); this.render(false); if (sideways.matches) this.stopClock(); else this.resume(); };
    this.onVis = () => {
      if (document.hidden) { this.stopClock(); return; }
      // 今日：放在后台过了零点，回来时这一局还没动过、或者已经打完，就换成新的一天；玩到一半的不打断。
      if (ch.number === 'today' && !DEV && lv.letter !== dateStr() && (this.done || !this.hist.length)) { location.replace('#/p/today/' + dateStr()); return; }
      this.resume();
    };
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
  /**
   * 每次打开一关（和重开）随机发一次颜色，一关里不重复：先用彼此差得最开的前 13 种，不够才从后 4 种里补；有两个小球的关不发 0 和 2 号
   * （三套里都是和红球、黄球最接近的）。
   */
  dealColors() {
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const ps = this.lv.pieces.filter((p) => !p.is_ball);
    const first = [...Array(13).keys()].filter((i) => !(this.two && (i === 0 || i === 2)));
    const ix = shuffle([...first, ...shuffle([13, 14, 15, 16]).slice(0, Math.max(0, ps.length - first.length))]);
    this.deal = Object.fromEntries(ps.map((p, k) => [p.id, ix[k]]));
  }
  // 小球（is_ball）颜色固定，不参与随机配色、换配色和色盲模式也不变（v2 修改说明第四节；色值站长 2026-12-30 改成 #D37738）。
  colorOf(p) { return p.is_ball ? (this.two ? BALLS2[p.id] : BALL_COLOR) : colorAt(this.deal[p.id]); }
  place() {
    const pl = Array(this.N).fill(null);
    for (const [id, q] of Object.entries(this.pos)) {
      if (q.slot != null) pl[q.slot] = { piece: id, r: E.rFromAngle(this.B, this.canon, q.slot, q.A) };
    }
    return pl;
  }

  /* 计时：只在游戏页上、没暂停、没过关、页面在前台时走。 */
  now() { return this.elapsed + (this.since ? performance.now() - this.since : 0); }
  stopClock() { if (this.since) { this.elapsed += performance.now() - this.since; this.since = 0; } this.tick(); }
  resume() { if (!this.since && !this.done && !this.paused && !document.hidden && !sideways.matches) this.since = performance.now(); this.tick(); }
  /** 上方那个计时（只有再次挑战才有）：写一次，再约到下一个整秒。没在走（暂停、过关、切到后台）就不约，一次定时器都不占。 */
  tick() {
    clearTimeout(this.tickTm);
    if (!this.nowEl) return;
    const ms = this.now();
    this.nowEl.textContent = fmtTime(ms);
    this.nowEl.toggleAttribute('data-long', ms >= 3600e3);
    if (this.since) this.tickTm = setTimeout(() => this.tick(), 1000 - (ms % 1000) + 5);
  }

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
      <div class="lvbar num" id="lvBar" aria-hidden="true"><b${(this.ch.tag ?? this.ch.number) > 9 ? ' data-long' : ''}>${this.ch.tag ?? this.ch.number}</b><span id="lvDie">${dieSVG(this.ch.number, this.die, !!this.rec)}</span>${this.rec ? `<span class="now" id="lvNow"></span><span class="best"${longTime(this.rec.best)}>${icon('star', 17)}${fmtTime(this.rec.best)}</span>` : ''}</div>
      <h1 class="sr">${esc(levelName(this.ch, this.lv))}${this.rec ? ` · ${esc(T.best)} ${fmtTime(this.rec.best)}` : ''}</h1>
      <div class="turn" role="status">${esc(T.turn)}</div>
    </main>`;
    this.nowEl = app.querySelector('#lvNow');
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
    // 点空白处（空格子、板外）：放掉选中的那几片。
    this.el.addEventListener('pointerdown', (e) => { if (!e.target.closest('.pc, button, .ov')) this.unpick(); });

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
    this.el.querySelectorAll('.cbtn, .lvbar').forEach((b) => { b.style.top = top0 + 13 * U + 'px'; });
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
      if (this.drag && this.drag.moved && this.drag.ids.includes(p.id)) continue;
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
    if (this.hoverSlot != null) hover = this.groupSlots(this.drag.ids, this.drag.id, this.hoverSlot).filter((i) => i >= 0 && !this.fixedSlots.has(i)).map((i) => `<path class="hover" d="M${this.slotPx[i].vs.map((p) => p.join(',')).join('L')}Z"/>`).join('');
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
    this.drag = { id, ids: [id], pid: e.pointerId, x0: p[0], y0: p[1], off: [tg.c[0] - p[0], tg.c[1] - p[1]], s0: tg.s, moved: false };
    if (this.pos[id].slot == null) this.unpick();
    else this.drag.hold = setTimeout(() => { this.drag.long = true; this.pick(id); buzz(12); }, PICK_MS);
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
    if (!d.moved) {
      clearTimeout(d.hold);
      d.moved = true;
      if (this.picked.has(d.id)) d.ids = [...this.picked]; // 拖的是选中的：那几片一起走
      if (d.ids.length > 1) sfx('group');
      for (const id of d.ids) this.pels[id].wrap.classList.add('drag');
      this.hideTip();
    }
    const c = this.dragCenter(p), c0 = this.target(d.id).c;
    for (const id of d.ids) {
      const q = id === d.id ? c0 : this.target(id).c;
      this.setTransform(id, [c[0] + q[0] - c0[0], c[1] + q[1] - c0[1]], this.k, this.pos[id].A);
    }
    const t = this.slotAt(c, d.id);
    const hv = t >= 0 && !this.fixedSlots.has(t) ? t : null;
    if (hv !== this.hoverSlot) { this.hoverSlot = hv; this.drawFx(); }
  }
  endDrag() {
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    if (this.drag) {
      clearTimeout(this.drag.hold);
      for (const id of this.drag.ids) this.pels[id].wrap.classList.remove('drag');
    }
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
      if (d.long) return; // 长按：选中 / 取消已经在按着的时候做了
      if (this.picked.size && this.pos[d.id].slot != null) { this.pick(d.id); return; } // 有选中的时候，点板上的片 = 加进来 / 拿出去
      // 点一下：手牌区里的转；板上已经放好的退回手牌区（转了就和邻居对不上了。原来那张拼图页站长 12-25 定的也是这样：
      // 「点一下已经放好的，撤回到下方，而不是转动」）。
      if (this.pos[d.id].slot != null) this.toHand(d.id);
      else this.rotate(d.id);
    } else if (d.ids.length > 1) this.dropGroup(d.ids, d.id, c);
    else this.drop(d.id, c);
  }
  /**
   * 长按多选、一起拖（站长 2027-01-01 要回来的：原来那张拼图页有，12-27 换成这一页时没带过来）。板上的片长按 = 选中，再长按 = 取消；
   * 有选中的时候点别的片也是加 / 减；拖其中一片，那几片保持相对位置一起走；点空白处、或者动了任何一步就放掉。
   * 固定片选不了；手牌区里的片没有相对位置，也不能选。
   */
  pick(id) {
    const on = !this.picked.delete(id);
    if (on) this.picked.add(id);
    this.pels[id].wrap.classList.toggle('picked', on);
  }
  unpick() { for (const id of [...this.picked]) this.pick(id); }
  /** 拿着 id 这一片放到第 t 格时，ids 里每一片各落在哪一格（-1 = 板外，或者三角的尖对不上、落不到格子正中）。 */
  groupSlots(ids, id, t) {
    if (ids.length === 1) return [t];
    const a = this.slotPx[this.pos[id].slot].c, b = this.slotPx[t].c;
    return ids.map((x) => {
      const q = this.slotPx[this.pos[x].slot].c;
      return this.slotPx.findIndex((s) => Math.hypot(q[0] + b[0] - a[0] - s.c[0], q[1] + b[1] - a[1] - s.c[1]) < this.k * 0.05);
    });
  }
  /** 几片一起松手：规矩和单片的 drop 一样，有一片放不进就整组回原处；拖出板外就整组退回手牌区。整组算一步。 */
  dropGroup(ids, id, c) {
    const t = this.slotAt(c, id), before = this.snapshot();
    if (t === this.pos[id].slot) { this.render(); return; }
    if (t < 0) {
      for (const x of ids) this.pos[x] = { slot: null, A: this.pos[x].A };
      this.commit(before, { act: 'removeGroup', pieces: ids });
      return;
    }
    const T = this.groupSlots(ids, id, t);
    if (T.includes(-1)) { this.reject(id, t, 'off'); return; }
    const place = this.place();
    for (const x of ids) place[this.pos[x].slot] = null;
    const occ = T.filter((i) => place[i]);
    if (occ.length) { this.reject(id, t, 'occupied', [], occ); return; }
    const A = ids.map((x) => this.pos[x].A), R = T.map((i, k) => {
      // 小球转多少都看不出来：照单片那样替它对齐。
      if (this.piece(ids[k]).is_ball && E.rAt(this.B, this.canon, i, A[k]) < 0) A[k] = E.snapAngle(A[k], [E.slotAngle(this.B, this.canon, i, E.rFromAngle(this.B, this.canon, i, A[k]))]);
      return E.rAt(this.B, this.canon, i, A[k]);
    });
    if (R.includes(-1)) { this.reject(id, t, 'orient'); return; }
    T.forEach((i, k) => { place[i] = { piece: ids[k], r: R[k] }; });
    const paths = T.flatMap((i) => this.clashPaths(place, i));
    if (paths.length) { this.reject(id, t, 'clash', paths); return; }
    ids.forEach((x, k) => { this.pos[x] = { slot: T[k], A: A[k] }; });
    buzz(12);
    this.commit(before, { act: 'placeGroup', pieces: ids });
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
    // 拼完那一下由 win() 响。旁边有片（固定片也算）= 契合，没有 = 放到空位。
    if (!this.done) sfx(E.seamStatus(this.ch, this.lv, place).some((s) => s.a[0] === t || s.b[0] === t) ? 'fit' : 'place');
  }
  /** 放不进：片在落点停 HOLD_MS 给人看，再落回去；红线 / 红框亮 CLASH_MS。中途又动手了（按片、撤销、暂停）就立刻落回去。 */
  reject(id, t, why, paths = [], cells = [t]) {
    this.settle();
    buzz([0, 30, 60, 30]);
    sfx('wrong');
    if (paths.length) this.flashFx(paths.join(''), CLASH_MS);
    else this.flashFx(cells.map((i) => `<path class="nofit" d="M${this.slotPx[i].vs.map((p) => p.join(',')).join('L')}Z"/>`).join(''), HOLD_MS);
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
    this.unpick();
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
    if (!rec && !grown.has(this.ch.number)) grown.set(this.ch.number, this.ch.levels.filter((l) => isDone(this.ch.number, l.letter)).length);
    store.done[this.key] = { best: rec ? Math.min(rec.best, ms) : ms, last: ms };
    delete store.saves[this.key];
    persist();
    buzz([0, 40, 60, 40, 60, 80]);
    sfx('win');
    this.endLog('done');
    this.el.classList.add('won');
    this.el.querySelector('#lvDie').innerHTML = dieSVG(this.ch.number, this.die, true); // 刚打通：骰子跟着换成白点的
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
    setTimeout(() => { if (!this.dead) sfx('firework'); }, 650); // 第一发炸开的时候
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
    if (this.ov.classList.contains('win')) this.placeWin();
    this.ov.querySelectorAll('[data-y]').forEach((el) => { el.style.top = this.top0 + (+el.dataset.y) * this.vy * U + 'px'; });
  }
  /**
   * 结算：那一组贴着手牌区 / 两颗键的底边放（屏幕中下部），所有关卡一个位置。拼好的板面留在它上面看得见：放不下（板面在左、
   * 手牌区在右的那几章，或者屏幕矮）就把板面整个缩小、挪到上面正中。
   */
  placeWin() {
    const h = this.handArea, bot = Math.max(h.y + h.h, parseFloat(this.ctl.style.top) + 56 * U);
    this.ov.style.paddingBottom = this.el.clientHeight - bot + 'px';
    const ex = E.reachBox(this.B, this.lv.pieces), k = this.k;
    const x0 = this.ox + ex.x0 * k, y0 = this.oy + ex.y0 * k, bw = (ex.x1 - ex.x0) * k, bh = (ex.y1 - ex.y0) * k;
    const top = this.top0 + 75 * U, room = this.ov.firstElementChild.offsetTop - 8 * U - top;
    const s = Math.min(1, room / bh, (386 * U) / bw);
    const at = s < 1 || y0 + bh > top + room + 1 ? `translate(${(201 * U - (x0 + bw / 2) * s).toFixed(1)}px, ${(top + room / 2 - (y0 + bh / 2) * s).toFixed(1)}px) scale(${s.toFixed(4)})` : 'none';
    for (const e of [this.boardSvg, this.layer, this.fx]) e.style.transform = at;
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
    // 暂停菜单（站长 12-30 按效果图定的）：上面骰子 + 用时（再次挑战时下面多一行最优），中间白卡一排三颗同级的键，底下「继续」
    // 单独突出。整块居中、挨着排，不再按设计图的 y 各摆各的——原先屏幕一矮，用时牌的底边就被白卡压住。
    // 三颗键从左到右：保存（离开这一关）、色盲友善、重开（站长 2027-01-01 定；原先重开在最左、保存在最右）。
    // 点浮层空白处 / 再按 Esc 也是继续。
    // 「保存」：存下盘面和用时，回首页、这一章展开着（待定）。「继续」是回到游戏，这一关里就只剩它能出去；只存不走的话存了也没用——
    // 不走就接着玩，存档只在离开之后才派得上用场。
    const ms = this.now();
    const ov = this.overlay(`
      <div class="phead">${dieSVG(this.ch.number, this.die, !!this.rec, 100)}<div class="pclock num"><span id="pTime"${longTime(ms)}>${fmtTime(ms)}</span>${this.rec ? `<small aria-label="${esc(T.best)} ${fmtTime(this.rec.best)}">${icon('star', 17)}${fmtTime(this.rec.best)}</small>` : ''}</div></div>
      <div class="ptiles">
        <button class="ptile" id="pSave">${icon('save', 38)}<span>${esc(T.save)}</span></button>
        <button class="ptile" id="pCb" aria-pressed="${!!st.cb}">${icon('eye', 38)}<span>${esc(T.cb)}</span></button>
        <button class="ptile" id="pRestart">${icon('restart', 38)}<span>${esc(T.restart)}</span></button>
      </div>
      <button class="rbtn" id="pResume">${icon('next', 24)}<span>${esc(T.resume)}</span></button>
    `, 'pause menu' + (st.lang.startsWith('zh') ? '' : ' latin'));
    ov.addEventListener('click', (e) => { if (e.target === ov) this.closePause(); });
    ov.querySelector('#pRestart').onclick = () => this.restart();
    ov.querySelector('#pCb').onclick = (e) => {
      st.cb = !st.cb; persist(); this.paint(); this.drawFx();
      e.currentTarget.setAttribute('aria-pressed', String(!!st.cb));
    };
    ov.querySelector('#pSave').onclick = () => {
      store.saves[this.key] = { pos: this.snapshot(), elapsed: this.now() };
      persist();
      toast(L().saved);
      buzz(15);
      if (this.log) this.logMove({ act: 'save' });
      back(homeOf(this.ch));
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
    this.unpick();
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
    // 结算（站长 12-30：照暂停菜单的排版，放在屏幕中下部，所有关卡同一版）：骰子 + 绿底用时（再次挑战时下面多一行最优），中间白卡
    // 「重开 / 菜单」，底下「下一关」在暂停菜单「继续」那个位置。原先摆在手牌区里：一列的那几章只剩窄窄一栏，用时牌缩小时没对准中线、
    // 伸出了白卡。手牌区、两颗键、多出来的片这时候都用不上，收起来（.settled）。
    const best = store.done[this.key].best;
    this.el.classList.add('settled');
    const ov = this.overlay(`
      <div class="phead">${dieFill(this.ch.number, this.die, 100)}<div class="pclock num"><span class="sr">${esc(T.done)}</span><span id="wTime"${longTime(ms)}>${fmtTime(ms)}</span>${this.rec ? `<small aria-label="${esc(T.best)} ${fmtTime(best)}">${icon('star', 17)}${fmtTime(best)}</small>` : ''}</div></div>
      <div class="ptiles">
        <button class="ptile" id="wAgain">${icon('restart', 38)}<span>${esc(T.restart)}</span></button>
        <button class="ptile" id="wMenu">${icon('menu', 38)}<span>${esc(T.menu)}</span></button>
      </div>
      ${canNext ? `<button class="rbtn" id="wNext">${icon('next', 24)}<span>${esc(T.next)}</span></button>` : ''}
    `, 'win' + (st.lang.startsWith('zh') ? '' : ' latin'));
    // 「菜单」（站长 12-27，原来叫「返回」）：回这一章的关卡列表。「重开」：这一关从头再开一局（已经过了，所以是再次挑战）。
    ov.querySelector('#wAgain').onclick = () => route();
    ov.querySelector('#wMenu').onclick = () => back(homeOf(this.ch));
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
    if (a.pieces) m.pieces = a.pieces;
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
    clearTimeout(this.tickTm);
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
// 按键的声音都在这里：点开一章一种，别的键一种；游戏里和暂停菜单的键不响（站长 2027-01-01）。抢在按键自己的动作前面，那时还看得出这一章是开是合。
document.addEventListener('click', (e) => {
  const b = e.target.matches('.ov.ask') ? e.target : e.target.closest('button');
  if (!b || b.id === 'row-sound' || (b.closest('.game') && !b.closest('.win, .shop'))) return;
  if (!b.matches('.chap[aria-expanded="false"]')) sfx('tap');
  else if (!homeBusy) sfx('open');
}, true);
if (/^#?\/?$/.test(location.hash) && !reduced.matches) playSplash(LOGO); // 开场动画，只在打开首页时放
// 付费示意（站长 2027-01-02）只在网页测试端：App 里不取这个文件。取不到也不碍事，只是少那一章。
const demo = window.Capacitor ? null : import('./paydemo.js').catch(() => null);
(async () => {
  try {
    await loadManifest();
    if (DEV) { devMod = await import('./dev.js'); devMod.boot({ store, persist, chapters, loadChapter, loadManifest, E, S, fmtTime, go, toast, st, reload: route }); }
    if (demo && (shop = await demo)) shop.boot({ st, manifest, esc, icon, L, toast, back });
    await route();
  } catch (e) {
    app.innerHTML = '<p class="err">加载失败 · Failed to load</p>';
    throw e;
  }
})();
