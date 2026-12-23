/**
 * 登录之后，云上那份战绩要回到这台设备。
 *
 *   npm run build
 *   node scripts/dev-server.mjs 8891 dist      （内存版，TESTMONTH 只能兑一次）
 *   node scripts/check-restore.mjs http://localhost:8891/
 *
 * 玩家撞上的那一幕：「重新登录之后累计得分和所有成绩都消除了」。根因不是删了
 * 谁的东西——记录一直只存在这台设备的 localStorage 里，而云上那份从来没有被
 * 取回来过。换台设备、清过缓存、或者从 iOS 桌面图标打开（那是另一个存储空
 * 间），本地就是一张白纸，尽管服务器上什么都没丢。
 *
 * 这里就照那一幕走一遍：打一局 → 确认云上有了 → 把本地存储清空（等于换了个
 * 存储空间）→ 带着同一个账号回来 → 记录和累计得分都得回来。
 */
import { chromium } from 'playwright';
import { unlockAll } from './lib/unlockAll.mjs';
import { readFileSync } from 'node:fs';
import { fillRun } from './lib/fakeRun.mjs';

const BASE = process.argv[2];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let fail = 0;
const check = (n, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`); if (!ok) fail++; };

const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await unlockAll(ctx);
await ctx.addInitScript(() => {
  for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle'])
    localStorage.setItem(k, '1');
  localStorage.setItem('slides_lang', 'zhHans');
});
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('  [page error] ' + e.message));
await page.goto(BASE, { waitUntil: 'load' });
await page.waitForSelector('#navProfile', { timeout: 20000 });

// ---- 登录（用内部码换一个身份）-----------------------------------------------
const auth = await page.evaluate(async () => {
  const r = await fetch('/api/redeem', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'TESTMONTH' }),
  }).then((x) => x.json());
  if (!r.active) return null;
  const rec = { active: true, period: r.period, until: r.until, channel: 'code', email: r.email, token: r.token, code: r.code };
  localStorage.setItem('slides_genius', JSON.stringify(rec));
  return rec;
});
check('拿到一个能上报成绩的身份', Boolean(auth && auth.token));
if (!auth) { await browser.close(); process.exit(1); }

// ---- 报三局上去（走的就是打完一局那条路）-------------------------------------
// 第四局是**老规则**的炸弹局（没有 bombRules）：2026-09 炸弹改成「一局只剩一枚
// 永久炸弹」之后，老局归到老的 _bomb 存档键下，《记录与排名》不再摆出来，所以它
// 取回来了也不该出现在下面那三行里、更不该进累计得分。少了这一条，从云端取回的
// 老局会写进新键，和新规则的分混在一起比。
// 炸弹那一局的规则版本**从源码现读**，不写死。写死过一次，代价就是这道门：规则从 2
// 升到 3 之后，这儿还在种 `bombRules: 2`，于是那一局被当成老规则挡在外面，门红了三条
// ——看着像「云端取回坏了」，其实只是门自己过期了。
const BOMB_RULES = Number(
  /export const BOMB_RULES_VERSION = (\d+)/.exec(readFileSync(new URL('../src/engine/bomb.ts', import.meta.url), 'utf8'))?.[1],
);
if (!Number.isFinite(BOMB_RULES)) { console.log('FAIL  读不到 BOMB_RULES_VERSION'); process.exit(1); }
/**
 * 现行的**计分规则**版本（《侵蚀阶梯》v1.2 §6）。同样从源码现读，理由同上。
 *
 * 服务端只收带着它的局；不带的（上一套规则打的）连存档都进不去，自然也取不回来。
 * 第四局种的就是这一种——它现在是这道门最有力的那一条：清档之后从云上取回来的东
 * 西里，**一局旧规则的都没有**。
 */
const SCORING_V = /export const SCORING_RULES_VERSION = '([^']+)'/.exec(
  readFileSync(new URL('../src/engine/scoring.ts', import.meta.url), 'utf8'),
)?.[1];
if (!SCORING_V) { console.log('FAIL  读不到 SCORING_RULES_VERSION'); process.exit(1); }
// 棋盘 id 用的是**还在的那几副**：原《三角》2026-09 删了（《侵蚀阶梯》v1.2 PR-6），
// 拿它当夹具的话，取回来的局在 recordSources 里查不到卡，runKeyFor 直接回 null，
// 这道门会红在一个和它要守的事情无关的地方。
const RUNS = [
  { at: 1_700_000_001_000, shapeId: 'square', modeKey: 'base', totalScore: 1234, rules: SCORING_V },
  { at: 1_700_000_002_000, shapeId: 'circle', modeKey: 'timed', totalScore: 777, rules: SCORING_V },
  { at: 1_700_000_003_000, shapeId: 'squareDiamond', modeKey: 'bomb', totalScore: 88, bombRules: BOMB_RULES, rules: SCORING_V },
  // 上一套计分规则打的（没有 rules）：服务端不收，所以它连存档都进不去。
  { at: 1_700_000_004_000, shapeId: 'squareDiamond', modeKey: 'bomb', totalScore: 50_000 },
];
// 明细由夹具拼齐（10-11 方案 A-3：服务器对每一局对一遍账，缺明细的进存档、不上榜；scripts/lib/fakeRun.mjs）。
// 第四局照旧不带 `rules`——夹具默认带着现行版本，这儿把它拿掉，那一局才还是「上一套规则打的」。
const DATA = RUNS.map((r) => {
  const data = {
    ...fillRun(r.shapeId, r.totalScore, { modeKey: r.modeKey, ...(r.bombRules ? { bombRules: r.bombRules } : {}) }),
    ...r, shapeFallback: r.shapeId, seconds: 30, ratePercent: 50, reason: '', penalties: [],
  };
  if (!('rules' in r)) delete data.rules;
  return data;
});
const pushed = await page.evaluate(async ({ who, runs }) => {
  const out = [];
  for (const r of runs) {
    const res = await fetch('/api/scores', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: who.email, code: who.code, token: who.token,
        action: 'push', runId: `${r.at}-${r.shapeId}-${r.modeKey}`, mode: r.shapeId,
        score: r.totalScore, name: '甲', data: r,
      }),
    }).then((x) => x.json()).catch(() => null);
    out.push(Boolean(res && res.ok));
  }
  return out;
}, { who: auth, runs: DATA });
// 前三局收下了；第四局（旧规则）服务端回的是 200 + stored:false，所以它的 ok 是
// true 但没入库——这道门下面那条「老规则那局没混进来」量的就是这件事的结果。
check('四局都报上去了（第四局收下但不入库）', pushed.every(Boolean), JSON.stringify(pushed));

// ---- 把这台设备的存储清空：等于换了台手机 / 从桌面图标打开 --------------------
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#navProfile', { timeout: 20000 });
const emptied = await page.evaluate(() =>
  Object.keys(localStorage).filter((k) => k.endsWith('::runs')).length);
check('存储清空之后，本地一局都不剩', emptied === 0, `${emptied} 个存档键`);

// ---- 带着同一个账号回来 -------------------------------------------------------
await page.evaluate((rec) => {
  localStorage.setItem('slides_lang', 'zhHans');
  for (const k of ['slides_tutorial_seen', 'slides_tutorial_seen_circle'])
    localStorage.setItem(k, '1');
  localStorage.setItem('slides_genius', JSON.stringify(rec));
}, auth);
await page.reload({ waitUntil: 'load' });
await page.waitForSelector('#navRecords', { timeout: 20000 });
await page.click('#navRecords');
await page.waitForSelector('.records-page', { timeout: 10000 });
// 取回来是一次网络往返，给它几秒。
// 读的是 dataset.score，不是 textContent：累计得分变了的时候那个数会滚一遍
// （engine/odometer.ts），滚起来之后元素里装的是十个面的滚筒，textContent 读出来是
// 「0123456789…」。滚筒那一套从一开始就规定「想读这个数的代码读 dataset.score」。
const readTotal = (el) => (el ? (el.dataset.score ?? el.textContent.trim()) : null);
const back = await page.waitForFunction(
  () => {
    const v = document.getElementById('totalValue');
    const n = v ? (v.dataset.score ?? v.textContent.trim()) : null;
    return n && n !== '0' ? n : null;
  },
  { timeout: 15000 },
).then((h) => h.jsonValue()).catch(() => null);
check('登录之后，累计得分回来了', back !== null, String(back));
const rows = await page.$$eval('.records-row-score', (els) => els.map((e) => Number(e.textContent.trim())));
check('三局记录都回来了', rows.length >= 3 && [1234, 777, 88].every((n) => rows.includes(n)), JSON.stringify(rows));
check('上一套计分规则那一局没混进来', !rows.includes(50_000), JSON.stringify(rows));
check('累计得分是这三局的和（2099）', back === '2099', String(back));

// ---- 累计得分：变了才滚，没变不滚 ---------------------------------------------
// 玩家 2026-09：「Total score 的地方，每次打开的时候都是从上一次打开时的数字按照动画
// 刷新」——他要的是「只有数字变了才滚」。
//
// 这台设备刚清过存储，所以「上次看到多少」也一并没了：**头一次看不滚**（没有任何东
// 西可以对比，那一下什么也说明不了）。
const first = await page.$eval('#totalValue', (e) => ({
  odometer: e.classList.contains('odometer'),
  text: e.textContent.trim(),
}));
check('头一次看（本机没记过）不滚', !first.odometer && first.text === '2099', JSON.stringify(first));

// ---- 再取一次不会翻倍，而且这一次照样不滚 -------------------------------------
await page.click('#navRecords');
await page.click('#navRecords');
await page.waitForSelector('.records-page', { timeout: 10000 });
await page.waitForTimeout(1500);
const againEl = await page.$eval('#totalValue', (e) => ({
  score: e.dataset.score ?? e.textContent.trim(),
  text: e.textContent.trim(),
  odometer: e.classList.contains('odometer'),
}));
check('再进一次不会重复计入', againEl.score === '2099', JSON.stringify(againEl));
// 同一个数第二次打开：一个像素都不动。这一条是这次改动的要害——从前每次打开都刷一遍。
check('数字没变，第二次打开就不滚了',
  !againEl.odometer && againEl.text === '2099', JSON.stringify(againEl));

// ---- 真的变了：本机再添一局，回到这一页就该滚一遍 -----------------------------
// 直接往存档里写一局（和打完一局落下来的是同一份结构），所以这一条量的正是「数变了」
// 这一件事，不掺别的。
const bumped = await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => k.endsWith('::runs'));
  if (!key) return null;
  const list = JSON.parse(localStorage.getItem(key));
  const at = Date.now();
  list.unshift({ at, data: { ...list[0].data, at, totalScore: 500 }, start: null, end: null });
  localStorage.setItem(key, JSON.stringify(list));
  return key;
});
check('往本机存档里又添了一局', Boolean(bumped), String(bumped));
await page.click('#navRecords');
await page.click('#navRecords');
await page.waitForSelector('.records-page', { timeout: 10000 });
await page.waitForTimeout(800);
const rolled = await page.$eval('#totalValue', (e) => ({
  odometer: e.classList.contains('odometer'),
  score: e.dataset.score ?? '',
  boxes: e.querySelectorAll('.digit-box').length,
}));
check('数字变了，这一次滚了一遍（2599，四个滚筒）',
  rolled.odometer && rolled.score === '2599' && rolled.boxes === 4, JSON.stringify(rolled));

// ---- 云端接回的旧局也算老玩家的证据（10-31 方案推12 Z-J02 A「老玩家」第 3 条）------------------------
//
// 云上那份接回来时，旧规则的局不落回本机（main.ts 的 runKeyFor 对它回 null，上面「老规则那局没混进来」量的就是这个），
// 可它恰恰是老玩家打过哪些玩法最好的证据：换手机登录、等云端接回之后，主菜单该和他昨天看到的一样多。服务器不收旧规则
// 的局（push 回 stored:false），所以这一节把 mine 那一趟的回包拦下来，塞一局「本推上线以前、旧规则的老虎机局」。
{
  const SINCE = Date.UTC(2026, 9, 31, 16, 0, 0);
  const old = { at: SINCE - 3 * 864e5, shapeId: 'square', modeKey: 'base', slot: true, rules: 'ero0', totalScore: 321, score: 321 };
  const c2 = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await c2.addInitScript(() => {
    if (sessionStorage.getItem('rs_primed') === '1') return;
    sessionStorage.setItem('rs_primed', '1');
    localStorage.clear();
    localStorage.setItem('slides_lang', 'zhHans');
    localStorage.setItem('slides_genius', JSON.stringify({ active: true, channel: 'code', email: 'old@example.com', token: 'TOK-OLD', code: 'OLDONE' }));
  });
  await c2.route('**/api/scores', async (route) => {
    let body = null;
    try {
      body = route.request().postDataJSON();
    } catch {
      /* 不是 JSON */
    }
    if (body?.action !== 'mine') return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, nickname: null, archive: [{ runId: `${old.at}-square-base`, mode: 'square', score: 321, at: old.at, data: old }] }) });
  });
  const p2 = await c2.newPage();
  await p2.goto(BASE, { waitUntil: 'load' });
  await p2.waitForSelector('.home-page', { timeout: 20000 });
  const risen = await p2.waitForFunction(() => localStorage.getItem('slides_played_stage') === '5', null, { timeout: 15000 }).then(() => true).catch(() => false);
  const m = await p2.evaluate(() => ({
    stage: localStorage.getItem('slides_played_stage'),
    runs: Object.keys(localStorage).filter((k) => k.endsWith('::runs')).reduce((n, k) => n + JSON.parse(localStorage.getItem(k) || '[]').length, 0),
    cards: document.querySelectorAll('#homeGrid [data-card]').length,
  }));
  check('云端接回一局上线以前、旧规则的老虎机局：本机不多一局（旧规则照旧不落回来）', m.runs === 0, JSON.stringify(m));
  // 14 张：每日挑战 ＋ 十二个玩法 ＋ 最后那一栏《更多游戏》（拼图，2026-12，ui/moreGames.ts）。
  check('……但主菜单升到第 5 步（老玩家按有过的最高一步）、当场重画成 14 张', risen && m.stage === '5' && m.cards === 14, JSON.stringify(m));
  await c2.close();
}

await browser.close();
console.log(fail ? `\n${fail} 项没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
