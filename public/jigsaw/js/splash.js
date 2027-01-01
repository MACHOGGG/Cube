/**
 * 开场动画（站长 2027-01-01 定的第 3 版）：一开始就是标志本来的样子和间距，四片一起往中间贴合、木片碰上响一声，接着完成声，淡出到首页。
 * 居中，标志是首页那个的 1.5 倍（116 → 174）。手感照 Slides 的 src/ui/loadingScreen.ts（弹簧 K 260）。首页在它底下照常加载，不等它。
 *
 * 只在打开首页时放：直接进某一关、某一章的网址不放（iPhone 把后台的网页回收后会在原来那一关重新载入，那时不该被它挡一下）。
 * 系统开了「减弱动态效果」也不放。声音见 sound.js：浏览器里没点过页面不许出声，网页版多半是静音的，App 里可以响。
 */
import { playSound, readySound } from './sound.js';

const IN = [[1, 1], [-1, 1], [1, -1], [-1, -1]]; // 标志里四片的次序（左上、右上、左下、球），各自往中间是哪个方向
const HALF = 3.6, WIND = 1.5; // 片与片的缝是 7.2，各走一半正好贴上；起步前先往外让一点
const T_WIND = 280, T_GO = 420, T_HIT = 570, T_DONE = 690, T_OUT = 1000, T_END = 1200; // 毫秒
const K = 260, C = 17, STEP = 1 / 240;

export function playSplash(logo) {
  const el = document.createElement('div');
  el.className = 'splash';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<svg viewBox="0 0 116 116">${logo}</svg>`;
  document.body.appendChild(el);
  const all = el.querySelector('g'), base = all.getAttribute('transform'), pcs = [...all.children];
  readySound();

  let t = 0, acc = 0, last = 0, hit = false, done = false;
  let d = 0, v = 0, s = 0, sv = 0; // d = 往中间走了多少；s = 整块被压小了多少
  const step = () => {
    t += STEP * 1000;
    if (!hit) {
      if (t < T_GO) d = -WIND * (1 - (1 - Math.max(0, (t - T_WIND) / (T_GO - T_WIND))) ** 2);
      else d = -WIND + (HALF + WIND) * Math.min(1, (t - T_GO) / (T_HIT - T_GO)) ** 2.2; // 磁吸：越近越快
      if (t >= T_HIT) { hit = true; d = HALF; v = -8; sv = 1.9; playSound('toggle', 3.25); } // 站长在试看页上选定的那个响度（原配方放大 3.25 倍）
      return;
    }
    v += (K * (HALF - d) - C * v) * STEP; d += v * STEP;
    if (d > HALF) { d = HALF; v *= -0.3; }
    sv += (-K * s - C * sv) * STEP; s += sv * STEP;
    if (!done && t >= T_DONE) { done = true; playSound('chime', 0.4); }
  };
  const tick = (now) => {
    // 颜色和摆法在 style.css 里，它是脚本加上去的，可能比这里晚到：到了才开始走
    if (!last && !getComputedStyle(el).getPropertyValue('--cream')) return void requestAnimationFrame(tick);
    acc += last ? Math.min(100, now - last) / 1000 : 0;
    if (!last) el.classList.add('on');
    last = now;
    for (; acc >= STEP; acc -= STEP) step();
    pcs.forEach((p, i) => p.setAttribute('transform', `translate(${(IN[i][0] * d).toFixed(3)} ${(IN[i][1] * d).toFixed(3)})`));
    all.setAttribute('transform', `translate(58 58) scale(${(1 - s).toFixed(4)}) translate(-58 -58) ${base}`);
    if (t >= T_OUT) el.classList.add('out');
    if (t >= T_END) el.remove(); else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
