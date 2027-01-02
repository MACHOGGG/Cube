/**
 * App 里的购买窗口：一次付款解锁付费章（从哪一章起看 chapters/index.json 的 paywall）。
 *
 * 只有 App 有这个文件（打包时由 piece/scripts/build-app.mjs 放进 js/），网页版不带、也不锁。真正收钱、查有没有买过的是
 * 系统商店，经原生插件 Unlock（iPhone：ios/App/App/UnlockPlugin.swift）。以后做安卓，写一个同名、同样四个方法的插件接
 * Google Play 结算就行，这个文件不用改：
 *   status() → { owned }      product() → { price, canBuy }
 *   buy() → { result: 'owned' | 'pending' | 'cancelled' }      restore() → { owned } | { cancelled }
 *   事件 change → { owned }（家长批准了、别的设备上买了、退款了）
 * 另有一个插件 Phone（PhonePlugin.swift）：tap 震动、keep 备份存档；「隐私政策」那一行也在这个文件里——三样都只有 App 才需要。
 *
 * st.purchased 只是上一次问到的结果，先拿它画首页，免得每次冷启等商店；商店一答就以商店为准（退款之后会重新锁上）。
 */
const T = {
  zhHans: { range: (a, b) => `第 ${a}–${b} 章`, more: '（持续更新中）', sub: (n) => `现有 ${n} 关，一次付款`, buy: '解锁', restore: '恢复购买', look: '看第一关', owned: '已解锁', pending: '等待批准', none: '没有可恢复的购买', offline: '暂时连不上商店', blocked: '这台设备不允许购买', failed: '没有完成，请再试一次', privacy: '隐私政策', legal: '法律信息' },
  zhHant: { range: (a, b) => `第 ${a}–${b} 章`, more: '（持續更新中）', sub: (n) => `現有 ${n} 關，一次付款`, buy: '解鎖', restore: '恢復購買', look: '看第一關', owned: '已解鎖', pending: '等待批准', none: '沒有可恢復的購買', offline: '暫時連不上商店', blocked: '這台裝置不允許購買', failed: '沒有完成，請再試一次', privacy: '隱私權政策', legal: '法律資訊' },
  en: { range: (a, b) => `Chapters ${a}–${b}`, more: ' (more to come)', sub: (n) => `${n} levels now, one payment`, buy: 'Unlock', restore: 'Restore purchase', look: 'Preview', owned: 'Unlocked', pending: 'Waiting for approval', none: 'No purchase to restore', offline: 'Store unavailable', blocked: 'Purchases are not allowed', failed: 'Not completed. Try again.', privacy: 'Privacy Policy', legal: 'Legal Information' },
  fr: { range: (a, b) => `Chapitres ${a} à ${b}`, more: ' (d’autres à venir)', sub: (n) => `${n} niveaux actuels, un seul paiement`, buy: 'Débloquer', restore: 'Restaurer l’achat', look: 'Aperçu', owned: 'Débloqué', pending: 'En attente d’accord', none: 'Aucun achat à restaurer', offline: 'Boutique indisponible', blocked: 'Achats non autorisés', failed: 'Échec. Réessayez.', privacy: 'Confidentialité', legal: 'Mentions légales' },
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
.priv-row { position: absolute; top: calc(690 * var(--u)); left: 0; right: 0; display: flex; justify-content: center; }
.priv-link { min-height: 44px; padding: 0 14px; font-size: calc(16 * var(--u)); color: var(--dark); }
.priv { position: fixed; inset: 0; z-index: 60; overflow-y: auto; background: var(--cream); color: var(--ink); font: 17px/1.6 system-ui, sans-serif; padding: calc(env(safe-area-inset-top, 0px) + 76px) 20px calc(env(safe-area-inset-bottom, 0px) + 32px); }
.priv h2 { font-size: 22px; margin: 0 0 8px; }
.priv a { color: inherit; overflow-wrap: anywhere; }
.priv .mit { margin-top: 24px; font-size: 13px; }
.priv .rbtn { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 13 * var(--u)); left: calc(30 * var(--u)); width: calc(54 * var(--u)); height: calc(54 * var(--u)); min-width: 44px; min-height: 44px; color: #fff; }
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

let api, store, price = '', canBuy = true, busy = false;
const w = () => T[api.st.lang] || T.en;

export function boot(a) {
  api = a;
  store = window.Capacitor.Plugins.Unlock;
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  store.addListener('change', (r) => setOwned(r.owned));
  const phone = window.Capacitor.Plugins.Phone;
  // 页面里震动一律走 navigator.vibrate（main.js 的 buzz），iPhone 没有这个接口，在这里补上。两种长的是过关、放不进，别的都是轻轻一下。
  navigator.vibrate = (p) => { phone.tap({ kind: p.length > 4 ? 'success' : p.length ? 'error' : 'light' }); return true; };
  // 切到后台：iPhone 随时会把后台的 App 关掉。正在拼的这一局先存下（等于按了一次「保存」，不离开），再把存档抄一份给系统留底。
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    const g = window.__piece.game, { saves } = api.store;
    if (g && !g.preview && !g.done && (g.hist.length || saves[g.key])) {
      saves[g.key] = { pos: g.snapshot(), elapsed: g.now() };
      api.persist();
    }
    phone.keep({ data: localStorage.getItem('piece.v1') });
  });
  store.status().then((r) => setOwned(r.owned)).catch(() => { /* 问不到就照上一次的结果 */ });
}
/** 说明页最底下的「隐私政策」「法律信息」：苹果要求 App 里也点得到隐私政策（审核指南 5.1.1(i)），法国要求写明发布者。两页都取自 privacy.html。 */
export function info(screen) {
  const row = Object.assign(document.createElement('div'), { className: 'priv-row' });
  for (const k of ['privacy', 'legal']) {
    const b = Object.assign(document.createElement('button'), { className: 'priv-link', id: k + 'Btn', textContent: w()[k] });
    b.onclick = async () => {
      const doc = new DOMParser().parseFromString(await (await fetch('privacy.html')).text(), 'text/html');
      const el = Object.assign(document.createElement('div'), { className: 'priv' });
      el.append(doc.querySelector(`section[lang="${document.documentElement.lang}"] .${k}`));
      if (k === 'legal') el.append(doc.querySelector('.mit'));
      el.insertAdjacentHTML('beforeend', `<button class="rbtn" aria-label="${api.esc(api.L().back)}">${api.icon('back', 24)}</button>`);
      el.querySelector('.rbtn').onclick = () => el.remove();
      screen.append(el);
    };
    row.append(b);
  }
  screen.append(row);
  screen.style.height = 'calc(750 * var(--u))';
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
  const g = window.__piece.game;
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
        <button class="rbtn" id="sBack">${icon('back', 24)}<span>${esc(L().back)}</span></button>
        <button class="rbtn" id="sLook">${icon('eye', 24)}<span>${esc(t.look)}</span></button>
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
    const ps = ov.querySelectorAll('.shop-art .p');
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
