/**
 * JigDrop（暂名）网页模拟：界面和流程。
 *
 * 四屏，照站长的 UI 1.0 设计图（iPhone 17 Pro，402 × 874）：
 *   ① 首页：章节条  #/         ② 信息页  #/info
 *   ③ 章节页：A–G   #/c/1      ④ 游戏页  #/p/1/A（暂停菜单、过关是游戏页上的浮层）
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
const BASE = ['#1431A3', '#20880F', '#A93C3B', '#343030', '#C16318', '#5173ED', '#7D1199', '#9A9A9A', '#89640F', '#536A1B'];
// 更多配色有哪几套（待定）：先放两套，和上面一格一格对应（发到第几种，换了配色还是第几种）。
const PALETTES = [
  BASE,
  ['#3E8EDE', '#43B05C', '#E5534B', '#4A4A4A', '#F2994A', '#7FB3FF', '#B57EDC', '#B4B4B4', '#D4A72C', '#8DB33A'],
  ['#7A8CAB', '#7F9C82', '#B98584', '#6B6767', '#BC9A80', '#97A9D6', '#9D8AA8', '#ABABAB', '#B39E6E', '#97A37A'],
];
// 色盲友好（待定）：Okabe–Ito 八色（对各种色觉都分得开）再补两种；十片的关总有两片只能靠明暗分。片上不写字母（站长 12-27：
// 「色盲友好模式中板块不需要加字母」），红线另加虚线（style.css 的 .cb .clash），不靠颜色也认得出。
const CB_COLORS = ['#0072B2', '#009E73', '#D55E00', '#000000', '#E69F00', '#56B4E9', '#CC79A7', '#9A9A9A', '#F0E442', '#5D3A9B'];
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

// 右上角那颗：设计图上的 54 × 54 圆，#555，白色的 i（圆点 + 圆头竖条）。
const I_BTN = '<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" class="f-btn"/><circle cx="26.5" cy="15.5" r="9.5" fill="#fff"/><rect x="22" y="27" width="10" height="20" rx="5" fill="#fff"/></svg>';
const PAUSE_BTN = '<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" class="f-btn"/><rect x="14" y="17" width="10" height="20" rx="5" fill="#fff"/><rect x="30" y="17" width="10" height="20" rx="5" fill="#fff"/></svg>';
const roundBtn = (k) => `<svg viewBox="0 0 54 54" aria-hidden="true"><circle cx="27" cy="27" r="27" class="f-btn"/><g transform="translate(14 14) scale(1.0833)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</g></svg>`;
// 章节条右边的播放三角：设计图上那一条路径原样搬过来（圆角三角，转 90°）。
const PLAY_D = 'M355.087736,120.040749 L375.370554,158.790013 C377.419523,162.704462 375.907253,167.538767 371.992805,169.587736 C370.847967,170.186987 369.575008,170.5 368.282818,170.5 L327.717182,170.5 C323.298904,170.5 319.717182,166.918278 319.717182,162.5 C319.717182,161.20781 320.030195,159.934851 320.629446,158.790013 L340.912264,120.040749 C342.961233,116.126301 347.795538,114.614031 351.709987,116.663 C353.15362,117.418652 354.332084,118.597116 355.087736,120.040749 Z';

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
/** 付费从哪一关开始（待定）：清单里 paywall = {"chapter": 2, "level": "A"}；现在是 null，所以全部免费。 */
function isPaid(n, i) {
  const pw = manifest && manifest.paywall;
  if (!pw || st.purchased) return false;
  const li = typeof pw.level === 'string' ? pw.level.charCodeAt(0) - 65 : (pw.level || 1) - 1;
  return n > pw.chapter || (n === pw.chapter && i >= li);
}
function chapterDone(ch) { return ch.levels.every((lv) => isDone(ch.number, lv.letter)); }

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
  if (a === 'c' && b) return renderChapter(+b);
  if (a === 'p' && b && c) return renderPlay(+b, c);
  return renderHome();
}
window.addEventListener('hashchange', route);

/* ── ① 首页 ─────────────────────────────────────────────────────────────── */

async function currentChapter() {
  const m = await loadManifest();
  let cur = null;
  for (const c of m.chapters) {
    if (!c.file) continue;
    const ch = await loadChapter(c.number);
    cur = c.number;
    if (!chapterDone(ch)) break;
  }
  return cur;
}
async function renderHome() {
  window.scrollTo(0, 0);
  const m = await loadManifest();
  const cur = await currentChapter();
  const bars = m.chapters.map((c) => `
    <button class="chap" data-n="${c.number}" aria-label="${esc(L().chapter(c.number))}${c.file ? '' : ' · ' + esc(L().soon)}">
      <svg viewBox="0 0 367 125" aria-hidden="true">
        <rect width="367" height="125" rx="16" class="${c.number === cur ? 'f-blue' : 'f-gray'}"/>
        <text x="24" y="92" class="num" font-size="95" fill="#fff">${c.number}</text>
        <path d="${PLAY_D}" fill="#fff" transform="translate(-17 -76) translate(348 138.5) rotate(90) translate(-348 -138.5)"/>
      </svg>
    </button>`).join('');
  app.innerHTML = `<main class="screen home">
    <button class="cbtn r" id="infoBtn" aria-label="${esc(L().info)}">${I_BTN}</button>
    <div class="chaps">${bars}</div>
  </main>`;
  app.querySelector('#infoBtn').onclick = () => go('/info');
  app.querySelectorAll('.chap').forEach((b) => {
    b.onclick = () => {
      const n = +b.dataset.n;
      const c = m.chapters.find((x) => x.number === n);
      // 还没有内容的章节怎么显示（待定）：先照设计图画成灰条，点了说「制作中」。
      if (!c.file) { nope(b); toast(L().soon); return; }
      go('/c/' + n);
    };
  });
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

/* ── ③ 章节页 ───────────────────────────────────────────────────────────── */

async function renderChapter(n) {
  window.scrollTo(0, 0);
  const ch = await loadChapter(n);
  if (!ch) { location.replace('#/'); return; }
  const T = L();
  const H = 126 + ch.levels.length * 87 - 13 + 40;
  // 关卡条三种样子（待定，按执行说明里的理解）：做完 = 白底 + 绿色用时（最佳用时）；能玩还没做完 = 浅灰；没解锁 = 深一点的灰。
  const rows = ch.levels.map((lv, i) => {
    const s = levelState(ch, i);
    const rec = store.done[keyOf(n, lv.letter)];
    const fill = s === 'done' ? '#fff' : s === 'open' ? 'var(--lgray)' : 'var(--lvgray)';
    const badge = rec ? `<rect x="220" y="9" width="109" height="56" rx="16" class="f-green"/><text x="274.5" y="45" text-anchor="middle" class="num" font-size="27" fill="#fff">${fmtTime(rec.best)}</text>` : '';
    const lock = s === 'paid' ? `<g transform="translate(290 22) scale(1.25)" fill="none" stroke="#3C4D8B" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${ICON.lock}</g>` : '';
    return `<button class="lvl" data-i="${i}" data-state="${s}" style="top:${px(126 + i * 87)}" aria-label="${esc(T.level(n, lv.letter))}${rec ? ' · ' + fmtTime(rec.best) : ''}"${s === 'locked' || s === 'paid' ? ' aria-disabled="true"' : ''}>
      <svg viewBox="0 0 346 74" aria-hidden="true"><rect width="346" height="74" rx="16" style="fill:${fill}"/>
        <text x="28" y="61" class="num f-blue" font-size="70">${lv.letter}</text>${badge}${lock}</svg>
    </button>`;
  }).join('');
  app.innerHTML = `<main class="screen chapter">
    <button class="cbtn l" id="backBtn" aria-label="${esc(T.back)}">${roundBtn('back')}</button>
    <button class="cbtn r" id="infoBtn" aria-label="${esc(T.info)}">${I_BTN}</button>
    <div class="cpanel" style="height:${px(H)}">
      <svg class="chead" viewBox="0 0 367 126" aria-hidden="true"><text x="183.5" y="86" text-anchor="middle" class="num" font-size="95" fill="#fff">${n}</text></svg>
      <h1 class="sr">${esc(T.chapter(n))}</h1>
      ${rows}
    </div>
  </main>`;
  app.querySelector('#backBtn').onclick = () => back('/');
  app.querySelector('#infoBtn').onclick = () => go('/info');
  app.querySelectorAll('.lvl').forEach((b) => {
    b.onclick = () => {
      const s = b.dataset.state;
      if (s === 'locked') { nope(b); toast(T.locked); return; }
      if (s === 'paid') { nope(b); toast(T.paid); return; }
      go(`/p/${n}/${ch.levels[+b.dataset.i].letter}`);
    };
  });
}

/* ── ④ 游戏页 ───────────────────────────────────────────────────────────── */

async function renderPlay(n, letter) {
  const ch = await loadChapter(n);
  const li = ch ? ch.levels.findIndex((l) => l.letter === letter) : -1;
  if (li < 0) { location.replace('#/'); return; }
  const st0 = levelState(ch, li);
  if (st0 === 'locked' || st0 === 'paid') { location.replace('#/c/' + n); return; }
  document.documentElement.classList.add('in-game');
  window.scrollTo(0, 0);
  const game = new Game(ch, ch.levels[li], li);
  cleanup = () => game.destroy();
  if (DEV) devAttach(game);
}

class Game {
  constructor(ch, lv, li) {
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
    this.paused = false; this.done = false;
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
    // 站长 12-27：开局每一片随机转到一个放得进某一格的角度（engine.placeableAngles）；起始片只有一种摆法的（第二章第 1–5 关）
    // 例外，它一开局就转到能直接放进起点格的那个角度。重开一局重新随机；读存档的照存档。原先一律 0°（数据里画的那个角度）。
    const angs = E.placeableAngles(this.B, this.canon);
    for (const p of this.lv.pieces) {
      const list = angs[p.edges.length] || [0];
      pos[p.id] = { slot: null, A: list[Math.floor(Math.random() * list.length)] };
    }
    const sp = E.startPlacement(this.ch, this.lv);
    if (sp) pos[sp.piece].A = E.slotAngle(this.B, this.canon, sp.slot, sp.r);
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
    this.deal = Object.fromEntries(this.lv.pieces.map((p, k) => [p.id, ix[k % ix.length]]));
  }
  colorOf(p) { return colorAt(this.deal[p.id]); }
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
      const out = E.pieceOutline(this.ch.shapes, this.canon[n], p.edges, 0, this.ch.scale);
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
      this.ox = A.x + (A.w - bb.w * k) / 2 - bb.x * k;
      this.oy = A.y + (A.h - bb.h * k) * 0.82 - bb.y * k;
      // 片的凸起最远伸到哪（engine.reachBox）也得在屏幕里：左右不出屏幕，上面不压右上角那颗暂停键（离顶 13 + 54），下面不压两颗键。
      // 三角那一章照上面就放得下（尖那头越往上越窄），方块那一章（凸起深、从左右竖边直着伸出去）放不下——那就缩小、整块居中。
      const ex = E.reachBox(this.B, this.ch.shapes, this.ch.scale);
      // 左右各让 4：设计图那张三角板离屏幕边只有 12.5，最极端的凸起贴着底角能多伸出两三个像素——那是设计图本身的尺寸，不为它缩。
      const top = top0 + 75 * U, bot = parseFloat(this.ctl.style.top) - 8 * U, W = 402 * U;
      const kFit = Math.min((W + 8 * U) / (ex.x1 - ex.x0), (bot - top) / (ex.y1 - ex.y0));
      if (kFit < k - 0.01) {
        k = Math.min(kFit, (W - 8 * U) / (ex.x1 - ex.x0)); // 真要缩的时候左右各留 4，凸起不贴着屏幕边
        this.ox = (W - (ex.x1 - ex.x0) * k) / 2 - ex.x0 * k;
        this.oy = top + (bot - top - (ex.y1 - ex.y0) * k) / 2 - ex.y0 * k;
      }
    } else {
      // 左边板面：宽度最多占一半略多（片的凸起两边各能探出 0.3 条边长，算在里面）；右边剩下的给手牌区，中间空 12。
      const Hm = seg.main * U, W = 367 * U, gap = 12 * U, pad = 0.62;
      k = Math.min((Hm - 22 * U) / bb.h, (W * 0.52) / (bb.w + pad));
      const bw = (bb.w + pad) * k;
      this.boardArea = { x: 17.5 * U, y, w: bw, h: Hm };
      this.handArea = { x: 17.5 * U + bw + gap, y, w: W - bw - gap, h: Hm };
      this.ox = 17.5 * U + (bw - bb.w * k) / 2 - bb.x * k;
      this.oy = y + (Hm - bb.h * k) / 2 - bb.y * k;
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
    // 一格要装下一片转到哪个角度都不碰邻居、不出手牌区：三角那几章按 1.22 倍边长就够；方块的凸起深，按片离中心最远那一点
    // （e.R 是它再加 0.04 的留边）画的圆算。
    const M = this.handIds.length, HA = this.handArea;
    const tri = this.lv.pieces[0].edges.length === 3;
    const span = tri ? 1.22 : Math.max(1.22, ...this.handIds.map((id) => 2 * (this.pels[id].R - 0.04)));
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
      // 三角形的重心在 2/3 高处，挪一点让整片看上去在格子正中（尖朝左右的那一章不用挪；方块上下对称，也不挪——挪了下面那一排会伸出手牌区）。
      this.home[id] = [x0 + (c + 0.5) * cw, HA.y + (r + 0.5) * rh + (col || !tri ? 0 : this.hs * 0.06)];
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
      d += `${i ? 'L' : 'M'}${P1[0]},${P1[1]}A${r},${r} 0 0 1 ${P2[0]},${P2[1]}`;
    });
    const cells = this.slotPx.map((s) => `<path class="cell" d="M${s.vs.map((p) => p.join(',')).join('L')}Z"/>`).join('');
    // 起点边（第二章）：只有一条 = 黑色实线（直边放这儿）；两条 = 白色虚线（直边在哪一条要自己推）。照第二章制作说明。
    // 那一格放上片之后收起来（render），不然黑线从直边那道黄边底下露出一道黑边。
    const many = this.B.start && this.B.start.length > 1;
    const starts = (this.B.start || []).map(({ slot, edge }) => {
      const vs = this.slotPx[slot].vs, P = vs[edge], Q = vs[(edge + 1) % vs.length];
      return `<line class="startln${many ? ' maybe' : ''}" data-slot="${slot}" x1="${P[0]}" y1="${P[1]}" x2="${Q[0]}" y2="${Q[1]}"/>`;
    }).join('');
    this.boardSvg.innerHTML = `<path class="boardbg" d="${d}Z"/>${cells}${starts}`;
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
    const filled = new Set(Object.values(this.pos).map((q) => q.slot).filter((x) => x != null));
    this.boardSvg.querySelectorAll('.startln').forEach((l) => l.classList.toggle('covered', filled.has(+l.dataset.slot)));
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
        const out = E.pieceOutline(this.ch.shapes, s.vs, p.edges, g.r, this.ch.scale);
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
        const pts = [P, ...E.edgePoints(P, Q, E.edgeCurve(this.ch.shapes, e, this.ch.scale))];
        paths.push(`<path class="clash" d="M${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join('L')}"/>`);
      }
    }
    return paths;
  }
  /**
   * 起点边（第二章）：直边压在不是起点边的外边上，或者起点边所在的格子都填上了、却没有一条起点边压着直边（第 5、7 关能拿
   * 干扰片顶掉直边片）——都放不进。不拦的话会出现「板面填满了、接缝也都对，却不算过关」，和「填满就是拼对了」对不上。
   * 起点边本来就标在板上（黑色实线 / 白色虚线），所以这里不算替玩家推理。（待定）
   */
  startBad(place, t) {
    if (!this.B.start) return false;
    if (E.flatMisplaced(this.ch, this.lv, place, t).length) return true;
    return this.B.start.every((s) => place[s.slot]) && !E.startCovered(this.ch, this.lv, place);
  }
  /** 放不进的原因是起点边时：起点边那几条亮红线（告诉人直边该往哪儿放）。 */
  startPaths() {
    return this.B.start.map(({ slot, edge }) => {
      const vs = this.slotPx[slot].vs, P = vs[edge], Q = vs[(edge + 1) % vs.length];
      return `<path class="clash" d="M${P.map((v) => v.toFixed(1)).join(',')}L${Q.map((v) => v.toFixed(1)).join(',')}"/>`;
    });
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
    const before = this.snapshot();
    const n = this.piece(id).edges.length;
    this.hideTip();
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
    const A = this.pos[id].A;
    const r = E.rAt(this.B, this.canon, t, A);
    if (r < 0) { this.reject(id, t, 'orient'); return; }
    const place = this.place();
    if (from != null) place[from] = null;
    place[t] = { piece: id, r };
    const paths = this.clashPaths(place, t);
    if (paths.length) { this.reject(id, t, 'clash', paths); return; }
    if (this.startBad(place, t)) { this.reject(id, t, 'start', this.startPaths()); return; }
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
    if (st.tipRotate) return;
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
    // 「保存」：存下盘面和用时，回章节页（待定）。圆键改成继续之后，这一关里就只剩它能出去；只存不走的话存了也没用——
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
    if (a.why) m.why = a.why; // 放不进的原因：orient 角度不对 / occupied 格子里有片 / clash 和邻居对不上 / start 直边没放在起点边上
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
    if (DEV) { devMod = await import('./dev.js'); devMod.boot({ store, persist, chapters, loadChapter, loadManifest, E, S, fmtTime, go, toast, st, reload: route }); }
    await route();
  } catch (e) {
    app.innerHTML = '<p class="err">加载失败 · Failed to load</p>';
    throw e;
  }
})();
