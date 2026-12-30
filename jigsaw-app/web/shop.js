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
  zhHans: { title: (a, b) => `解锁第 ${a}–${b} 章`, sub: (n) => `共 ${n} 关，一次付款`, buy: '购买', restore: '恢复购买', look: '看第一关', owned: '已解锁', pending: '等待批准', none: '没有可恢复的购买', offline: '暂时连不上商店', blocked: '这台设备不允许购买', failed: '没有完成，请再试一次' },
  zhHant: { title: (a, b) => `解鎖第 ${a}–${b} 章`, sub: (n) => `共 ${n} 關，一次付款`, buy: '購買', restore: '恢復購買', look: '看第一關', owned: '已解鎖', pending: '等待批准', none: '沒有可恢復的購買', offline: '暫時連不上商店', blocked: '這台裝置不允許購買', failed: '沒有完成，請再試一次' },
  en: { title: (a, b) => `Unlock chapters ${a}–${b}`, sub: (n) => `${n} levels, one payment`, buy: 'Buy', restore: 'Restore purchase', look: 'Preview', owned: 'Unlocked', pending: 'Waiting for approval', none: 'No purchase to restore', offline: 'Store unavailable', blocked: 'Purchases are not allowed', failed: 'Not completed. Try again.' },
  fr: { title: (a, b) => `Débloquer les chapitres ${a} à ${b}`, sub: (n) => `${n} niveaux, un seul paiement`, buy: 'Acheter', restore: 'Restaurer l’achat', look: 'Aperçu', owned: 'Débloqué', pending: 'En attente d’accord', none: 'Aucun achat à restaurer', offline: 'Boutique indisponible', blocked: 'Achats non autorisés', failed: 'Échec. Réessayez.' },
};
// 样式跟站长 12-30 定的那套弹窗：白卡、绿色主键、底下圆键、章节色、圆体数字。尺寸是设计图像素 × --u。
const CSS = `
.shop { left: 0; width: 100%; display: flex; flex-direction: column; align-items: center; gap: calc(30 * var(--u)); }
.shop-card { width: calc(367 * var(--u)); padding: calc(42 * var(--u)) calc(22 * var(--u)) calc(10 * var(--u)); border-radius: calc(24 * var(--u)); background: #fff; color: var(--dark); text-align: center; animation: shopCard .3s ease-out; }
.shop-art { display: block; width: calc(264 * var(--u)); margin: 0 auto calc(32 * var(--u)); overflow: visible; }
.shop-art path { stroke: rgba(0,0,0,.2); stroke-width: 1.2; }
.shop-art .hole { fill: none; stroke: #B9B9B9; stroke-width: 2; stroke-dasharray: 6 5; }
.shop-art g { transform-box: fill-box; transform-origin: 50% 50%; animation: shopIn .5s cubic-bezier(.3,1.5,.5,1) calc(var(--i) * 70ms) backwards; }
.shop-art .out { transform: translate(var(--x), var(--y)) rotate(9deg); transition: transform .45s cubic-bezier(.3,1.5,.5,1); }
.shop-art .out g { animation: shopFloat 1.5s ease-in-out .5s infinite alternate; }
.shop-on .hole { display: none; }
.shop-on .shop-buy { opacity: 1 !important; }
.shop-on .shop-art .out { transform: none; }
.shop-on .shop-art .out g { animation: none; }
.shop-on .shop-art { animation: shopWon .5s ease-out .4s; }
.shop-t { display: block; font-size: calc(21 * var(--u)); line-height: 1.4; font-weight: 500; white-space: nowrap; }
.shop-s { font-size: calc(16 * var(--u)); color: #666; }
.shop-buy { width: 100%; height: calc(72 * var(--u)); margin-top: calc(18 * var(--u)); padding: 0 calc(24 * var(--u)); border-radius: calc(16 * var(--u)); background: var(--green); color: #fff; display: flex; align-items: center; justify-content: space-between; font-size: calc(22 * var(--u)); transition: scale .15s; }
.shop-p { font-size: calc(24 * var(--u)); }
.shop-r { height: calc(48 * var(--u)); min-height: 44px; padding: 0 calc(20 * var(--u)); color: #666; font-size: calc(16 * var(--u)); transition: scale .15s; }
.shop-rr { display: flex; gap: calc(32 * var(--u)); }
.ov .shop .rbtn { transform: none; transition: scale .15s; }
.shop button:active { scale: .95; }
.shop-busy .shop-buy, .shop-busy .shop-r { opacity: .5; pointer-events: none; }
@keyframes shopCard { from { opacity: 0; transform: translateY(12px); } }
@keyframes shopIn { from { opacity: 0; transform: translateY(40px) rotate(-60deg) scale(.5); } }
@keyframes shopFloat { to { transform: translateY(-7px) rotate(-5deg); } }
@keyframes shopWon { 40% { transform: scale(1.06); filter: brightness(1.2); } }
@media (prefers-reduced-motion: reduce) { .shop, .shop * { animation: none !important; transition: none !important; } }`;

// 六章 = 一张 3 × 2 的小拼图，一章一片。接缝的形状都是游戏里有的（1 方榫、2 尖角、3 圆弧），负数 = 往回凹。
const V = [[1, -3], [-2, 1]], H = [2, -1, 3];
/** 从 (x, y) 沿 (dx, dy) 画一条 100 长的边；k > 0 往这一片的外面凸，0 是直边。 */
function edge(x, y, dx, dy, k) {
  const at = (t, o) => `${x + dx * t + dy * o} ${y + dy * t - dx * o}`, o = Math.sign(k) * 24, end = `L${at(100, 0)}`;
  if (!k) return end;
  if (Math.abs(k) === 1) return `L${at(36, 0)}L${at(36, o)}L${at(64, o)}L${at(64, 0)}${end}`;
  if (Math.abs(k) === 2) return `L${at(32, 0)}L${at(50, o * 1.1)}L${at(68, 0)}${end}`;
  return `L${at(30, 0)}A20 20 0 0 ${k > 0 ? 1 : 0} ${at(70, 0)}${end}`;
}
function art(cs, cur) {
  let hole = '', out = '', rest = '';
  cs.forEach((c, i) => {
    const q = i % 3, r = i > 2 ? 1 : 0, x = q * 100, y = r * 100;
    const d = `M${x} ${y}` + edge(x, y, 1, 0, r ? -H[q] : 0) + edge(x + 100, y, 0, 1, q < 2 ? V[r][q] : 0)
      + edge(x + 100, y + 100, -1, 0, r ? 0 : H[q]) + edge(x, y + 100, 0, -1, q ? -V[r][q - 1] : 0) + 'Z';
    const g = `<g style="--i:${i}"><path d="${d}" style="fill:${api.chapColor(c.number)}"/><text x="${x + 50}" y="${y + 65}" text-anchor="middle" class="num" font-size="42" fill="#fff">${c.number}</text></g>`;
    if (c.number !== cur) { rest += g; return; }
    // 点进来的那一章是缺的那一片：浮在外面，买下的那一刻扣进去。
    hole = `<path class="hole" d="${d}"/>`;
    out = `<g class="out" style="--i:${i};--x:${(q - 1) * 20}px;--y:${r ? 16 : -16}px">${g}</g>`;
  });
  return `<svg class="shop-art" viewBox="0 0 300 200" aria-hidden="true">${hole}${rest}${out}</svg>`;
}

let api, store, price = '', canBuy = true, busy = false;
const w = () => T[api.st.lang] || T.en;

export function boot(a) {
  api = a;
  store = window.Capacitor.Plugins.Unlock;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  store.addListener('change', (r) => setOwned(r.owned));
  store.status().then((r) => setOwned(r.owned)).catch(() => { /* 问不到就照上一次的结果 */ });
}
export function title() {
  const cs = api.manifest.chapters;
  return w().title(api.manifest.paywall.chapter, cs[cs.length - 1].number);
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
        ${art(cs, g.ch.number)}
        <b class="shop-t">${esc(title())}</b><span class="shop-s">${esc(t.sub(cs.length * g.ch.levels.length))}</span>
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
  // 缺的那一片扣上，看清了再打开这一关。
  const snap = async () => {
    ov.classList.add('shop-on');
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
