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
// 尺寸同暂停菜单那张白卡（367 × 350，里面两颗 86 高的键），上面空出来的 63 放两行字。
const CSS = `
.shop-t { height: calc(63 * var(--u)); color: var(--btn); text-align: center; }
.shop-t b { display: block; font-size: calc(22 * var(--u)); line-height: 1.5; font-weight: 500; white-space: nowrap; }
.shop-t span { font-size: calc(15 * var(--u)); font-weight: 300; }
.shop-p { position: absolute; right: calc(20 * var(--u)); font-size: calc(18 * var(--u)); font-weight: 500; }
.shop-busy .pbtn { opacity: .5; pointer-events: none; }
.ov.pause .rrow .rbtn { transform: none; }`;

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
  const n = chapters.filter((c) => c.number >= paywall.chapter).length * g.ch.levels.length;
  const ov = g.overlay(`
    <div class="pcard" data-y="128">
      <div class="shop-t"><b>${esc(title())}</b><span>${esc(t.sub(n))}</span></div>
      <button class="pbtn" id="sBuy">${icon('lock', 34)}<span>${esc(t.buy)}</span><span class="shop-p"></span></button>
      <button class="pbtn" id="sRestore">${icon('restart', 34)}<span>${esc(t.restore)}</span></button>
    </div>
    <div class="rrow" data-y="646">
      <button class="rbtn" id="sBack">${icon('back', 34)}<span>${esc(L().back)}</span></button>
      <button class="rbtn" id="sLook">${icon('eye', 34)}<span>${esc(t.look)}</span></button>
    </div>`, 'pause');
  // 价格一律用商店给的那一串（按玩家所在地区写好的），不写死。没问到之前不许买：苹果要求买之前看得见价钱。
  const show = () => { ov.querySelector('.shop-p').textContent = price || '…'; };
  show();
  if (!price) loadPrice().then(show);
  // 窗口里的点击不往外传：外面那一层一点就会再开一次窗口。
  ov.onclick = (e) => { e.stopPropagation(); if (e.target === ov) g.closeOverlay(); };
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
  ov.querySelector('#sBuy').onclick = run(async () => {
    if (!price) { await loadPrice(); show(); return price ? '' : t.offline; }
    if (!canBuy) return t.blocked;
    const { result } = await store.buy();
    if (result === 'owned') { setOwned(true); return t.owned; }
    return result === 'pending' ? t.pending : '';
  });
  ov.querySelector('#sRestore').onclick = run(async () => {
    const r = await store.restore();
    if (r.owned) { setOwned(true); return t.owned; }
    return r.cancelled ? '' : t.none;
  });
}
