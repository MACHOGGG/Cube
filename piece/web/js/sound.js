/**
 * 音效：Cuelume 0.2.2（https://github.com/danielwh2/cuelume ，和 Slides 同一个库）的合成办法和配方，只搬了用得到的几声，没有音频文件。
 * 要加别的声音：从那个版本的 sounds/recipes.js 里把那一条原样抄进 RECIPES。
 *
 * 为什么不整个搬库：它的 play() 见「用户还没点过页面」就不出声，而 App 的开场动画正是在第一下点击之前响的（Capacitor 的 iPhone 壳
 * 允许自动出声）。另外它在声音没解锁时会先记着、等解锁了再补响——开场那两声迟到了再响是错的，所以这里没解锁就丢掉。
 *
 * MIT License
 *
 * Copyright (c) 2026 Daniel Belyi
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const RECIPES = {
  // 木片碰上的一声（咔嗒）
  toggle: { gain: 0.4, layers: [
    { filter: 'bandpass', f: 2200, q: 1.6, at: 0, attack: 0.001, decay: 0.016, peak: 0.12 },
    { filter: 'bandpass', f: 3800, q: 1.6, at: 0.024, attack: 0.001, decay: 0.02, peak: 0.1 },
  ] },
  // 完成：轻轻两个音
  chime: { gain: 0.5, layers: [
    { wave: 'sine', f: 1046.5, at: 0, attack: 0.006, decay: 0.22, peak: 0.09 },
    { wave: 'sine', f: 1568, at: 0.09, attack: 0.006, decay: 0.26, peak: 0.08 },
  ], shimmer: { delay: 0.12, feedback: 0.25, wet: 0.18, lowpass: 4000 } },
  press: { gain: 0.4, layers: [{ filter: 'bandpass', f: 1700, q: 1.4, at: 0, attack: 0.001, decay: 0.02, peak: 0.13 }] },
  success: { gain: 0.5, layers: [
    { wave: 'sine', f: 880, at: 0, attack: 0.004, decay: 0.09, peak: 0.06 },
    { wave: 'sine', f: 1108.73, at: 0.06, attack: 0.004, decay: 0.1, peak: 0.06 },
    { wave: 'sine', f: 1318.51, at: 0.12, attack: 0.004, decay: 0.18, peak: 0.07 },
  ], shimmer: { delay: 0.1, feedback: 0.22, wet: 0.16, lowpass: 4500 } },
  release: { gain: 0.4, layers: [
    { filter: 'bandpass', f: 4600, q: 1.8, at: 0, attack: 0.001, decay: 0.016, peak: 0.12 },
    { wave: 'sine', f: 3200, at: 0.006, attack: 0.001, decay: 0.05, peak: 0.02 },
  ] },
  error: { gain: 0.42, layers: [
    { filter: 'bandpass', f: 850, q: 1.1, at: 0, attack: 0.001, decay: 0.035, peak: 0.13 },
    { wave: 'triangle', f: 440, at: 0.025, attack: 0.004, decay: 0.09, peak: 0.045 },
    { wave: 'triangle', f: 349.23, at: 0.1, attack: 0.004, decay: 0.14, peak: 0.04 },
  ] },
  sparkle: { gain: 0.5, layers: [
    { wave: 'sine', f: 1760, at: 0, attack: 0.003, decay: 0.09, peak: 0.045 },
    { wave: 'sine', f: 2217, at: 0.045, attack: 0.003, decay: 0.09, peak: 0.04 },
    { wave: 'sine', f: 2637, at: 0.09, attack: 0.003, decay: 0.1, peak: 0.038 },
    { wave: 'sine', f: 3520, at: 0.135, attack: 0.003, decay: 0.12, peak: 0.032 },
  ], shimmer: { delay: 0.07, feedback: 0.35, wet: 0.22, lowpass: 6000 } },
  bloom: { gain: 0.5, layers: [
    { wave: 'sine', f: 528, at: 0, attack: 0.06, decay: 0.32, peak: 0.06 },
    { wave: 'sine', f: 528, detune: 12, at: 0, attack: 0.06, decay: 0.34, peak: 0.05 },
  ], shimmer: { delay: 0.15, feedback: 0.2, wet: 0.12, lowpass: 2500 } },
  tick: { gain: 0.4, layers: [
    { filter: 'bandpass', f: 5400, q: 1.8, at: 0, attack: 0.001, decay: 0.018, peak: 0.14 },
    { wave: 'sine', f: 2600, at: 0, attack: 0.001, decay: 0.012, peak: 0.018 },
  ] },
};
// 站长 2027-01-01 在试听页上定的：哪件事响哪一声、多响。没写在这里的动作（旋转、拿起、退回、撤销、恢复、长按、暂停……）都不响。
const SFX = {
  place: ['press', 0.5],     // 放到空位：旁边还没有片
  fit: ['chime', 0.5],       // 契合：和旁边已有的片对上
  win: ['success', 0.7],     // 拼完，代替上面那两声
  group: ['release', 0.6],   // 选好的几片开始一起拖
  wrong: ['error', 0.6],     // 放不进
  firework: ['sparkle', 0.5],
  open: ['bloom', 0.55],     // 点开一章
  tap: ['tick', 0.4],        // 游戏外别的点击，和结算那几颗键
};
let ctx = null, out = null, on = true;

/** 说明页的「声音」开关，开场动画也归它管。 */
export function setSound(v) { on = v; }
/** 点击带出来的那些声音：声音刚在这一下里解锁的话等它一下（几十毫秒），不像开场那两声直接丢掉。 */
export function sfx(what) { playSound(...SFX[what], true); }

/** 准备好声音。浏览器里没点过页面就不许出声，那时什么也不建（App 里可以）。 */
export function readySound() {
  if (!on) return;
  if (!window.Capacitor && navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain(); out.gain.value = 4;
      const lim = ctx.createDynamicsCompressor();
      for (const [k, v] of [['threshold', -8], ['knee', 6], ['ratio', 12], ['attack', 0.002], ['release', 0.08]]) lim[k].value = v;
      out.connect(lim).connect(ctx.destination);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  } catch (e) { ctx = null; }
}

export function playSound(name, volume = 1, wait = false) {
  if (!on) return;
  readySound();
  if (!ctx) return;
  if (ctx.state !== 'running') {
    const at = performance.now();
    if (wait) ctx.resume().then(() => { if (performance.now() - at < 250) playSound(name, volume); }, () => {});
    return;
  }
  const r = RECIPES[name], t0 = ctx.currentTime, master = ctx.createGain(), nodes = [master];
  master.gain.value = r.gain * volume;
  master.connect(out);
  if (r.shimmer) {
    const s = r.shimmer, d = ctx.createDelay(1), lp = ctx.createBiquadFilter(), fb = ctx.createGain(), wet = ctx.createGain();
    d.delayTime.value = s.delay; lp.type = 'lowpass'; lp.frequency.value = s.lowpass; fb.gain.value = s.feedback; wet.gain.value = s.wet;
    master.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(out);
    nodes.push(d, lp, fb, wet);
  }
  for (const l of r.layers) {
    const t = t0 + l.at, len = l.attack + l.decay + 0.05, g = ctx.createGain();
    let src;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(l.peak, t + l.attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + l.attack + l.decay);
    if (l.wave) {
      src = ctx.createOscillator(); src.type = l.wave; src.frequency.value = l.f; src.detune.value = l.detune || 0;
      src.connect(g);
    } else {
      const buf = ctx.createBuffer(1, Math.floor(len * ctx.sampleRate), ctx.sampleRate), data = buf.getChannelData(0), bp = ctx.createBiquadFilter();
      for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
      src = ctx.createBufferSource(); src.buffer = buf;
      bp.type = l.filter; bp.frequency.value = l.f; bp.Q.value = l.q;
      src.connect(bp).connect(g);
    }
    g.connect(master);
    src.start(t); src.stop(t + len);
  }
  setTimeout(() => nodes.forEach((n) => n.disconnect()), 1500);
}
