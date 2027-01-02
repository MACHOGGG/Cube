/**
 * 付费示意（站长 2027-01-02）：网页测试端的章节列表最底下多一章，点开就是 App 里那个购买窗口，只为了看效果——不收钱、不记「已购买」，
 * 看多少次都一样。**只在网页**：main.js 在 App 里不取这个文件，App 打包时也不带（scripts/build-jigsaw-app.mjs）。
 *
 * 窗口的样子、动画、字照抄 App 那一份（jigsaw-app/web/shop.js，站长 2026-12-30 定稿），那边改了这里跟着改。
 */
export const DEMO = 17; // 以后真有第 17 章了，这里往后挪
const PRICE = 'US$2.99'; // App 里不写死，由商店按玩家所在地区给
const T = {
  zhHans: { range: (a, b) => `第 ${a}–${b} 章`, more: '（持续更新中）', sub: (n) => `现有 ${n} 关，一次付款`, buy: '解锁', restore: '恢复购买', look: '看第一关', none: '没有可恢复的购买', demo: '效果示意，没有扣款' },
  zhHant: { range: (a, b) => `第 ${a}–${b} 章`, more: '（持續更新中）', sub: (n) => `現有 ${n} 關，一次付款`, buy: '解鎖', restore: '恢復購買', look: '看第一關', none: '沒有可恢復的購買', demo: '效果示意，沒有扣款' },
  en: { range: (a, b) => `Chapters ${a}–${b}`, more: ' (more to come)', sub: (n) => `${n} levels now, one payment`, buy: 'Unlock', restore: 'Restore purchase', look: 'Preview', none: 'No purchase to restore', demo: 'Demo only. Nothing was charged.' },
  fr: { range: (a, b) => `Chapitres ${a} à ${b}`, more: ' (d’autres à venir)', sub: (n) => `${n} niveaux actuels, un seul paiement`, buy: 'Débloquer', restore: 'Restaurer l’achat', look: 'Aperçu', none: 'Aucun achat à restaurer', demo: 'Démo : rien n’a été débité.' },
};
// 样式跟站长 12-30 定的那套弹窗：白卡、绿色主键、底下两颗横排键、章节色、圆体数字，圆角一律 --r。尺寸是设计图像素 × --u。
const CSS = `
.shop { left: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: calc(16 * var(--u)); }
.shop-card { width: calc(367 * var(--u)); padding: calc(52 * var(--u)) calc(22 * var(--u)) calc(10 * var(--u)); border-radius: var(--r); background: #fff; color: var(--dark); text-align: center; animation: shopCard .3s ease-out; }
.shop-art { display: block; width: calc(246 * var(--u)); margin: 0 auto calc(34 * var(--u)); overflow: visible; }
.shop-art .grid { fill: none; stroke: #B9B9B9; stroke-width: 1.5; stroke-dasharray: 6 5; }
.shop-art .p { stroke: rgba(0,0,0,.2); stroke-width: 1.2; transform-box: fill-box; transform-origin: 50% 50%; animation: shopJoin 6s ease-in-out calc(var(--i) * -25ms) infinite; }
.shop-on .shop-buy { opacity: 1 !important; }
.shop-on .shop-art .p { animation: none; transition: transform .45s cubic-bezier(.65,0,.9,.55); }
.shop-t { display: block; font-size: calc(21 * var(--u)); line-height: 1.4; font-weight: 500; white-space: nowrap; }
.shop-t small { font-size: calc(16 * var(--u)); font-weight: 400; }
.shop-s { font-size: calc(16 * var(--u)); color: #666; }
.shop-buy { width: 100%; height: calc(72 * var(--u)); margin-top: calc(18 * var(--u)); padding: 0 calc(24 * var(--u)); border-radius: var(--r); background: var(--green); color: #fff; display: flex; align-items: center; justify-content: space-between; font-size: calc(22 * var(--u)); transition: scale .15s; }
.shop-p { font-size: calc(24 * var(--u)); }
.shop-r { height: calc(48 * var(--u)); min-height: 44px; padding: 0 calc(20 * var(--u)); color: #666; font-size: calc(16 * var(--u)); transition: scale .15s; }
.shop-rr { display: flex; width: calc(367 * var(--u)); gap: calc(12 * var(--u)); }
.shop .rbtn { flex: 1; transition: scale .15s; }
.shop button:active { scale: .95; }
.shop-busy .shop-buy, .shop-busy .shop-r { opacity: .5; pointer-events: none; }
@keyframes shopCard { from { opacity: 0; transform: translateY(12px); } }
/* 各自漂着 → 像磁铁：先慢慢靠近、转正，越近越快，贴上时轻轻弹开一点点又吸回去 → 停一会儿 → 慢慢散开。
   --x --y --a 是散开时的位置和角度，--f 是上下漂多少；六片前后只差一百多毫秒（--i）。不放大。 */
@keyframes shopJoin {
  0%, 100% { transform: translate(var(--x), var(--y)) rotate(var(--a)); }
  15% { transform: translate(calc(var(--x) * 1.15), calc(var(--y) + var(--f))) rotate(calc(var(--a) * -.3)); }
  30% { transform: translate(var(--x), calc(var(--y) - var(--f) * .4)) rotate(calc(var(--a) * .8)); }
  41% { transform: translate(calc(var(--x) * .85), calc(var(--y) * .85)) rotate(calc(var(--a) * .4)); animation-timing-function: cubic-bezier(.65,0,.9,.55); }
  50% { transform: none; animation-timing-function: ease-out; }
  52% { transform: translate(calc(var(--x) * .08), calc(var(--y) * .08)) rotate(calc(var(--a) * .06)); animation-timing-function: ease-in; }
  54%, 80% { transform: none; }
}
@media (prefers-reduced-motion: reduce) { .shop, .shop * { animation: none !important; transition: none !important; } }`;

// 小拼图是第 2 版第九章 A 关答案的左上六格（站长 12-30 指的那张图、定的稿；第 3 版换了关卡，图照旧）：I M F / K A L，M 是小球。
// 颜色取自 main.js 的 BASE，那边换了这里跟着换（12-31：#1367A5 → #4787B7、#FD8A89 → #F2D0C7）。
// 一片一行：[颜色, 上, 右, 下, 左, 散开时的 x, y, 角度, 上下漂多少]。边：A / a 圆弧凸 / 凹 · C / c 小半圆凸 / 凹 · S S 形
const ART = [
  ['#0A6E71', 'c', 'a', 'S', 'A', -21, -11, -5, 6],
  ['#D37738', 'A', 'A', 'A', 'A', 0, -16, 6, -5],
  ['#D1A44F', 'a', 'C', 'C', 'a', 21, -12, 5, 5],
  ['#F2D0C7', 'S', 'A', 'a', 'c', -20, 15, 5, -5],
  ['#4787B7', 'a', 'A', 'c', 'a', 2, 18, -4, 5],
  ['#71569A', 'c', 'C', 'c', 'a', 23, 16, -5, -6],
];
/** 从 (x, y) 沿 (dx, dy) 画一条 100 长的边，外面在左手边；尺寸和关卡数据里那几种边一样。 */
function edge(x, y, dx, dy, k) {
  const at = (t, o) => `${x + dx * t + dy * o} ${y + dy * t - dx * o}`, end = at(100, 0), out = k === 'A' || k === 'C' ? 1 : 0;
  if (k === 'S') return `C${at(18.2, 26)} ${at(31.8, 26)} ${at(50, 0)}S${at(81.8, -26)} ${end}`;
  if (k === 'A' || k === 'a') return `A70.7 70.7 0 0 ${out} ${end}`;
  const o = out ? 8.5 : -8.5;
  return `L${at(26.7, 0)}L${at(26.7, o)}A23.3 23.3 0 0 ${out} ${at(73.3, o)}L${at(73.3, 0)}L${end}`;
}
const art = () => `<svg class="shop-art" viewBox="0 0 300 200" aria-hidden="true"><path class="grid" d="M0 0H300V200H0ZM100 0V200M200 0V200M0 100H300"/>${ART.map(([col, t, r, b, l, dx, dy, a, f], i) => {
  const x = i % 3 * 100, y = i > 2 ? 100 : 0;
  return `<path class="p" d="M${x} ${y}${edge(x, y, 1, 0, t)}${edge(x + 100, y, 0, 1, r)}${edge(x + 100, y + 100, -1, 0, b)}${edge(x, y + 100, 0, -1, l)}Z" style="fill:${col};--i:${i};--x:${dx}px;--y:${dy}px;--a:${a}deg;--f:${f}px"/>`;
}).join('')}</svg>`;

let api;
const w = () => T[api.st.lang] || T.en;

export function boot(a) {
  api = a;
  // --c17：示意那一章没有自己的章节色，借付费第一章的
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `${CSS}\n:root { --c${DEMO}: var(--c${a.manifest.paywall.chapter}); }` }));
}
/** 首页深灰条读给读屏软件听的那一句。 */
export const label = () => `${w().buy} ${title()}`;
function title() {
  const cs = api.manifest.chapters;
  return w().range(api.manifest.paywall.chapter, cs[cs.length - 1].number);
}
/** 板面照常画出来，但动不了；一碰就回到购买窗口。 */
export function preview(g) {
  g.openPause = () => open(g);
  g.closePause = () => g.closeOverlay();
  g.el.addEventListener('click', () => open(g));
  open(g);
}

function open(g) {
  if (g.ov || g.dead) return;
  const { esc, icon, L } = api, t = w(), { chapters, paywall } = api.manifest;
  const cs = chapters.filter((c) => c.number >= paywall.chapter);
  const ov = g.overlay(`
    <div class="shop" data-y="86">
      <div class="shop-card">
        ${art()}
        <b class="shop-t">${esc(title())}<small>${esc(t.more)}</small></b><span class="shop-s">${esc(t.sub(cs.length * g.ch.levels.length))}</span>
        <button class="shop-buy" id="sBuy"><span>${esc(t.buy)}</span><span class="shop-p num"></span></button>
        <button class="shop-r" id="sRestore">${esc(t.restore)}</button>
      </div>
      <div class="shop-rr">
        <button class="rbtn" id="sBack">${icon('back', 24)}<span>${esc(L().back)}</span></button>
        <button class="rbtn" id="sLook">${icon('eye', 24)}<span>${esc(t.look)}</span></button>
      </div>
    </div>`, 'pause');
  ov.querySelector('.shop-p').textContent = PRICE;
  // 窗口里的点击不往外传：外面那一层一点就会再开一次窗口。
  ov.onclick = (e) => { e.stopPropagation(); if (e.target === ov || e.target.matches('.shop, .shop-rr')) g.closeOverlay(); };
  ov.querySelector('#sLook').onclick = () => g.closeOverlay();
  ov.querySelector('#sBack').onclick = () => api.back('/');
  ov.querySelector('#sRestore').onclick = () => api.toast(t.none);
  // 六片从漂到的地方一起扣上，看清了再回首页（App 里这时是打开这一关）。
  ov.querySelector('#sBuy').onclick = async () => {
    ov.classList.add('shop-busy');
    const ps = ov.querySelectorAll('.shop-art .p');
    ps.forEach((p) => { p.style.transform = getComputedStyle(p).transform; });
    ov.classList.add('shop-on');
    ov.getBoundingClientRect(); // 先让它停在当下的位置，再过渡到扣上
    ps.forEach((p) => { p.style.transform = 'none'; });
    await new Promise((r) => setTimeout(r, 1000));
    api.toast(t.demo);
    if (!g.dead) api.back('/');
  };
}
