/**
 * 本机存档（不要账号）。一把钥匙 piece.v1，里面：
 *   done     { "1-A": { best: 毫秒, last: 毫秒 } }   过了的关：最佳用时、最近一次用时
 *   saves    { "1-A": { pos, elapsed } }            暂停菜单里按「保存」存下的盘面和用时
 *   v        关卡数据的版本：换了关卡（2026-12-31 第 3 版），旧盘面对不上新的片，读到旧版本就不要 saves；done 留着
 *   settings { lang, cb, haptic, sound, palette }
 * 开发者模式的操作记录另放一把钥匙 piece.devlog（只有 ?dev=1 时才写）。
 *
 * 2027-01-02 和 Slides 分开、钥匙从旧名改过来：手机里只有旧的那一份时，头一回打开搬过来（见 adopt）。别的时候不碰 Slides 的任何钥匙。
 */
const KEY = 'piece.v1';
const VER = 3;
const LOGKEY = 'piece.devlog';

/** 旧名存的进度抄到新钥匙下，旧的留着不删（万一要退回旧版还在）。从前没选过语言的人看到的是跟着 Slides 网站的那一种，一起记下，免得换了语言。 */
(function adopt() {
  try {
    if (localStorage.getItem(KEY)) return;
    const old = JSON.parse(localStorage.getItem('jigdrop.v1'));
    if (!old) return;
    const lang = localStorage.getItem('slides_lang');
    old.settings = { ...(lang ? { lang } : {}), ...old.settings };
    localStorage.setItem(KEY, JSON.stringify(old));
  } catch (e) { /* 隐私模式，或者旧的那一份是坏的 */ }
})();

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
