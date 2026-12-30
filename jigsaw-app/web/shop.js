/**
 * App 里的购买窗口：一次付款解锁付费章（从哪一章起看 chapters/index.json 的 paywall）。
 *
 * 只有 App 有这个文件（打包时由 scripts/build-jigsaw-app.mjs 放进 js/），网页版不带、也不锁。真正收钱、查有没有买过的是
 * 系统商店，经原生插件 Unlock（iPhone：ios/App/App/UnlockPlugin.swift）。以后做安卓，写一个同名、同样四个方法的插件接
 * Google Play 结算就行，这个文件不用改：
 *   status() → { owned }      product() → { price, canBuy }
 *   buy() → { result: 'owned' | 'pending' | 'cancelled' }      restore() → { owned } | { cancelled }
 *   事件 change → { owned }（家长批准了、别的设备上买了、退款了）
 *
 * st.purchased 只是上一次问到的结果，先拿它画首页，免得每次冷启等商店；商店一答就以商店为准（退款之后会重新锁上）。
 */
const T = {
  zhHans: { range: (a, b) => `第 ${a}–${b} 章`, more: '（持续更新中）', sub: (n) => `现有 ${n} 关，一次付款`, buy: '解锁', restore: '恢复购买', look: '看第一关', owned: '已解锁', pending: '等待批准', none: '没有可恢复的购买', offline: '暂时连不上商店', blocked: '这台设备不允许购买', failed: '没有完成，请再试一次' },
  zhHant: { range: (a, b) => `第 ${a}–${b} 章`, more: '（持續更新中）', sub: (n) => `現有 ${n} 關，一次付款`, buy: '解鎖', restore: '恢復購買', look: '看第一關', owned: '已解鎖', pending: '等待批准', none: '沒有可恢復的購買', offline: '暫時連不上商店', blocked: '這台裝置不允許購買', failed: '沒有完成，請再試一次' },
  en: { range: (a, b) => `Chapters ${a}–${b}`, more: ' (more to come)', sub: (n) => `${n} levels now, one payment`, buy: 'Unlock', restore: 'Restore purchase', look: 'Preview', owned: 'Unlocked', pending: 'Waiting for approval', none: 'No purchase to restore', offline: 'Store unavailable', blocked: 'Purchases are not allowed', failed: 'Not completed. Try again.' },
  fr: { range: (a, b) => `Chapitres ${a} à ${b}`, more: ' (d’autres à venir)', sub: (n) => `${n} niveaux actuels, un seul paiement`, buy: 'Débloquer', restore: 'Restaurer l’achat', look: 'Aperçu', owned: 'Débloqué', pending: 'En attente d’accord', none: 'Aucun achat à restaurer', offline: 'Boutique indisponible', blocked: 'Achats non autorisés', failed: 'Échec. Réessayez.' },
};
// 样式跟站长 12-30 定的那套弹窗：白卡、绿色主键、底下圆键、章节色、圆体数字。尺寸是设计图像素 × --u。
const CSS = `
.shop { left: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: calc(30 * var(--u)); }
.shop-card { width: calc(367 * var(--u)); padding: calc(52 * var(--u)) calc(22 * var(--u)) calc(10 * var(--u)); border-radius: calc(24 * var(--u)); background: #fff; color: var(--dark); text-align: center; animation: shopCard .3s ease-out; }
.shop-art { display: block; width: calc(246 * var(--u)); margin: 0 auto calc(42 * var(--u)); overflow: visible; animation: shopBeat 4.8s ease-in-out infinite; }
.shop-art path { stroke: rgba(0,0,0,.14); stroke-width: 1.2; transform-box: fill-box; transform-origin: 50% 50%; animation: shopJoin 4.8s ease-in-out infinite; }
.shop-on .shop-buy { opacity: 1 !important; }
.shop-on .shop-art { animation: shopWon .5s ease-out .4s; }
.shop-on .shop-art path { animation: none; transition: transform .45s cubic-bezier(.3,1.5,.5,1); }
.shop-t { display: block; font-size: calc(21 * var(--u)); line-height: 1.4; font-weight: 500; white-space: nowrap; }
.shop-t small { font-size: calc(16 * var(--u)); font-weight: 400; }
.shop-s { font-size: calc(16 * var(--u)); color: #666; }
.shop-buy { width: 100%; height: calc(72 * var(--u)); margin-top: calc(18 * var(--u)); padding: 0 calc(24 * var(--u)); border-radius: calc(16 * var(--u)); background: var(--green); color: #fff; display: flex; align-items: center; justify-content: space-between; font-size: calc(22 * var(--u)); transition: scale .15s; }
.shop-p { font-size: calc(24 * var(--u)); }
.shop-r { height: calc(48 * var(--u)); min-height: 44px; padding: 0 calc(20 * var(--u)); color: #666; font-size: calc(16 * var(--u)); transition: scale .15s; }
.shop-rr { display: flex; gap: calc(32 * var(--u)); }
.ov .shop .rbtn { transform: none; transition: scale .15s; }
.shop button:active { scale: .95; }
.shop-busy .shop-buy, .shop-busy .shop-r { opacity: .5; pointer-events: none; }
@keyframes shopCard { from { opacity: 0; transform: translateY(12px); } }
/* 各自漂着 → 一起扣上、停一会儿 → 又一起散开。--x --y --r 是每一片散开时的位置和角度，--f 是上下漂多少（有的往上、有的往下）。 */
@keyframes shopJoin {
  0%, 100% { transform: translate(var(--x), var(--y)) rotate(var(--r)); }
  18% { transform: translate(var(--x), calc(var(--y) + var(--f))) rotate(calc(var(--r) * -.5)); }
  36% { transform: translate(var(--x), var(--y)) rotate(var(--r)); }
  44% { transform: translate(var(--x), calc(var(--y) + var(--f) * .6)) rotate(calc(var(--r) * .2)); animation-timing-function: cubic-bezier(.3,1.5,.5,1); }
  56%, 82% { transform: none; }
}
@keyframes shopBeat { 0%, 56%, 68%, 100% { transform: none; } 62% { transform: scale(1.04); } }
@keyframes shopWon { 40% { transform: scale(1.06); filter: brightness(1.12); } }
@media (prefers-reduced-motion: reduce) { .shop, .shop * { animation: none !important; transition: none !important; } }`;

// 小拼图 3 × 2，形状都是游戏里有的：B 小球（四边都是圆弧，画出来是个圆）；别的片挨着小球的边往里凹，互相挨着的边用半圆或 S 形。
// 颜色比游戏里的片鲜亮，只用在这里。一片一行：[颜色, 上, 右, 下, 左, 散开时的 x, y, 角度, 上下漂多少]。
// 边：0 直边 · A / a 圆弧凸 / 凹 · C / c 半圆凸 / 凹 · S S 形
const ART = [
  ['#2FC6B4', 0, 'a', 'a', 0, -20, -12, -6, 7],
  ['#FF6B5E', 'A', 'A', 'A', 'A', 0, -14, 8, -6],
  ['#4D8DFF', 0, 0, 'S', 'a', 20, -12, 6, 6],
  ['#FFC02E', 'A', 'A', 'A', 'A', -17, 13, 8, -6],
  ['#A86CFF', 'a', 'C', 0, 'a', -2, 17, -5, 7],
  ['#FF7FB5', 'S', 0, 0, 'c', 21, 15, -6, -7],
];
/** 从 (x, y) 沿 (dx, dy) 画一条 100 长的边，外面在左手边。 */
function edge(x, y, dx, dy, k) {
  const at = (t, o) => `${x + dx * t + dy * o} ${y + dy * t - dx * o}`, end = at(100, 0);
  if (k === 'A' || k === 'a') return `A70.7 70.7 0 0 ${k === 'A' ? 1 : 0} ${end}`;
  if (k === 'C' || k === 'c') return `L${at(30, 0)}A20 20 0 0 ${k === 'C' ? 1 : 0} ${at(70, 0)}L${end}`;
  if (k === 'S') return `C${at(20, 34)} ${at(34, 26)} ${at(50, 0)}S${at(80, -34)} ${end}`;
  return `L${end}`;
}
const art = () => `<svg class="shop-art" viewBox="0 0 300 200" aria-hidden="true">${ART.map(([col, t, r, b, l, dx, dy, a, f], i) => {
  const x = i % 3 * 100, y = i > 2 ? 100 : 0;
  return `<path d="M${x} ${y}${edge(x, y, 1, 0, t)}${edge(x + 100, y, 0, 1, r)}${edge(x + 100, y + 100, -1, 0, b)}${edge(x, y + 100, 0, -1, l)}Z" style="fill:${col};--x:${dx}px;--y:${dy}px;--r:${a}deg;--f:${f}px"/>`;
}).join('')}</svg>`;

let api, store, price = '', canBuy = true, busy = false;
const w = () => T[api.st.lang] || T.en;

export function boot(a) {
  api = a;
  store = window.Capacitor.Plugins.Unlock;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  store.addListener('change', (r) => setOwned(r.owned));
  store.status().then((r) => setOwned(r.owned)).catch(() => { /* 问不到就照上一次的结果 */ });
}
/** 首页深灰条读给读屏软件听的那一句。 */
export const label = () => `${w().buy} ${title()}`;
function title() {
  const cs = api.manifest.chapters;
  return w().range(api.manifest.paywall.chapter, cs[cs.length - 1].number);
}

function setOwned(owned) {
  if (!!api.st.purchased === !!owned) return;
  api.st.purchased = !!owned;
  api.persist();
  // 正在玩的那一局不打断：退款的话，出来之后才锁上。
  const g = window.__jd.game;
  if (!g || g.preview) api.reload();
}

/** 没买的时候看第一关：板面照常画出来，但动不了；一碰就回到购买窗口。 */
export function preview(g) {
  g.openPause = () => open(g);
  g.closePause = () => g.closeOverlay();
  g.el.addEventListener('click', () => open(g));
  open(g);
}

async function loadPrice() {
  try { ({ price, canBuy } = await store.product()); } catch (e) { price = ''; }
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
        <button class="rbtn" id="sBack">${icon('back', 34)}<span>${esc(L().back)}</span></button>
        <button class="rbtn" id="sLook">${icon('eye', 34)}<span>${esc(t.look)}</span></button>
      </div>
    </div>`, 'pause');
  // 价格一律用商店给的那一串（按玩家所在地区写好的），不写死。没问到之前不许买：苹果要求买之前看得见价钱。
  const show = () => { ov.querySelector('.shop-p').textContent = price || '…'; };
  show();
  if (!price) loadPrice().then(show);
  // 窗口里的点击不往外传：外面那一层一点就会再开一次窗口。
  ov.onclick = (e) => { e.stopPropagation(); if (e.target === ov || e.target.matches('.shop, .shop-rr')) g.closeOverlay(); };
  ov.querySelector('#sLook').onclick = () => g.closeOverlay();
  ov.querySelector('#sBack').onclick = () => api.back('/');
  const run = (job) => async () => {
    if (busy) return;
    busy = true;
    ov.classList.add('shop-busy');
    try { const msg = await job(); if (msg) api.toast(msg); } catch (e) { api.toast(t.failed); }
    busy = false;
    ov.classList.remove('shop-busy');
  };
  // 六片从漂到的地方一起扣上，看清了再打开这一关。
  const snap = async () => {
    const ps = ov.querySelectorAll('.shop-art path');
    ps.forEach((p) => { p.style.transform = getComputedStyle(p).transform; });
    ov.classList.add('shop-on');
    ov.getBoundingClientRect(); // 先让它停在当下的位置，再过渡到扣上
    ps.forEach((p) => { p.style.transform = 'none'; });
    await new Promise((r) => setTimeout(r, 1000));
    setOwned(true);
  };
  ov.querySelector('#sBuy').onclick = run(async () => {
    if (!price) { await loadPrice(); show(); return price ? '' : t.offline; }
    if (!canBuy) return t.blocked;
    const { result } = await store.buy();
    if (result === 'owned') { await snap(); return t.owned; }
    return result === 'pending' ? t.pending : '';
  });
  ov.querySelector('#sRestore').onclick = run(async () => {
    const r = await store.restore();
    if (r.owned) { await snap(); return t.owned; }
    return r.cancelled ? '' : t.none;
  });
}
