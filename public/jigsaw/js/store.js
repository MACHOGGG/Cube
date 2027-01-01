/**
 * 本机存档（不要账号）。一把钥匙 jigdrop.v1，里面：
 *   done     { "1-A": { best: 毫秒, last: 毫秒 } }   过了的关：最佳用时、最近一次用时
 *   saves    { "1-A": { pos, elapsed } }            暂停菜单里按「保存」存下的盘面和用时
 *   v        关卡数据的版本：换了关卡（2026-12-31 第 3 版），旧盘面对不上新的片，读到旧版本就不要 saves；done 留着
 *   settings { lang, cb, haptic, sound, palette }
 * 开发者模式的操作记录另放一把钥匙 jigdrop.devlog（只有 ?dev=1 时才写）。
 *
 * 不读写 Slides 的任何钥匙（只在头一回猜语言时读一下 slides_lang，见 i18n.js）。
 */
const KEY = 'jigdrop.v1';
const VER = 3;
const LOGKEY = 'jigdrop.devlog';

function read(k, dflt) {
  try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? dflt : v; } catch (e) { return dflt; }
}
function write(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 存不下就算了：隐私模式 / 满了 */ }
}

export function load() {
  const d = read(KEY, {});
  return { v: VER, done: d.done || {}, saves: (d.v === VER && d.saves) || {}, settings: d.settings || {} };
}
export function save(state) { write(KEY, state); }
export function clearAll() { try { localStorage.removeItem(KEY); } catch (e) { /* */ } }

export function readLog() { return read(LOGKEY, []); }
export function pushLog(entry) {
  const a = readLog();
  a.push(entry);
  while (a.length > 500) a.shift();
  write(LOGKEY, a);
}
export function clearLog() { try { localStorage.removeItem(LOGKEY); } catch (e) { /* */ } }
