/**
 * 音效：Cuelume 0.2.2（https://github.com/danielwh2/cuelume ，和 Slides 同一个库）的合成办法和配方，只搬了用得到的两声，没有音频文件。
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
};
let ctx = null, out = null;

/** 准备好声音。浏览器里没点过页面就不许出声，那时什么也不建（App 里可以）。 */
export function readySound() {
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

export function playSound(name, volume = 1) {
  readySound();
  if (!ctx || ctx.state !== 'running') return;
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
      src = ctx.createOscillator(); src.type = l.wave; src.frequency.value = l.f;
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
