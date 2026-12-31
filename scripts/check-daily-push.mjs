/**
 * 每日挑战的「今日」榜：服务器只收那一天、那一串码、那一个玩法（第 19 推）。
 *
 *   node scripts/check-daily-push.mjs
 *
 * 不起服务器、不开浏览器：直接叫 api/scores.js 的 handler，库用进程内那一份。钟用的是这个进程
 * 自己的 Date.now——这道门把它换成一个手拨的钟，才量得到「零点后宽限几分钟」那条线的两边。
 *
 * ─────────────────────────────────────────────────────────────────────────
 * 这一台在守什么（方案原话：「服务器拒绝伪造的 daily」）
 *
 * 客户端说「这一局是 10 月 3 日的每日挑战」，服务器不信这句话：
 *
 *   ① 日子是服务器眼里的今天（北京时间）；零点后 DAILY_GRACE_MS 以内还收前一天的，过了就是
 *      late；明天的、不是日期的，一律 rejected。
 *   ② 种子是服务器**自己算**的那一串（_seedcode.js 的 dailySeed）——换一串、随手编一串，都
 *      不收。
 *   ③ 玩法和棋盘就是那一天轮到的那一个——拿当天那串码报一局别的玩法，不收。
 *   ④ 收下的进 `lb:daily:YYYYMMDD`，每人取当天最好的一局（GT）；看榜走 board、mode 'daily'，
 *      前五十名＋我排第几。
 *   ⑤ 被拒的那一局**照样记进存档和常规榜**——它是一局真打出来的游戏，只是不算那一天的挑战。
 *   ⑧ **重报的那一次也进今日榜**（2026-10-08 方案 1-4）：头一次存档写成了、今日榜那一步摔了，
 *      客户端重报会被判成「同一局报两次」。从前那一支直接回，今日榜从此永远缺这一局。
 *
 * 每一条都先摆尺子：真的那一局确实收下了、榜上确实有人，拒掉的那几条才说明得了什么。
 */
process.env.ALLOW_MEMORY_STORE = '1';

let fail = 0;
const check = (n, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${extra ? '  ' + extra : ''}`);
  if (!ok) fail++;
};

const { readFileSync } = await import('node:fs');
const SC = await import('../api/_seedcode.js');
const { default: handler } = await import('../api/scores.js');
const accounts = await import('../api/_accounts.js');
const { fillRun } = await import('./lib/fakeRun.mjs');
const { vetRun } = await import('../api/_maxscore.js');

const SCORING_V = (() => {
  const src = readFileSync(new URL('../src/engine/scoring.ts', import.meta.url), 'utf8');
  const m = /export const SCORING_RULES_VERSION = '([^']+)'/.exec(src);
  if (!m) throw new Error('读不到 SCORING_RULES_VERSION');
  return m[1];
})();
/** 宽限多久，从 api/scores.js 现读（别在这儿抄第二遍）。 */
const GRACE = (() => {
  const src = readFileSync(new URL('../api/scores.js', import.meta.url), 'utf8');
  const m = /const DAILY_GRACE_MS = ([0-9_ *]+);/.exec(src);
  if (!m) throw new Error('读不到 DAILY_GRACE_MS');
  return Function(`return ${m[1].replace(/_/g, '')}`)();
})();

// ---- 手拨的钟 --------------------------------------------------------------
const realNow = Date.now.bind(Date);
let fakeNow = null;
Date.now = () => (fakeNow === null ? realNow() : fakeNow);
const setNow = (t) => {
  fakeNow = t;
};

async function call(body) {
  const res = {
    code: 200,
    payload: null,
    status(c) { res.code = c; return res; },
    setHeader() { return res; },
    end(text) {
      try { res.payload = JSON.parse(text); } catch { res.payload = text; }
      return res;
    },
  };
  await handler({ method: 'POST', body }, res);
  return { status: res.code, payload: res.payload };
}
async function makePlayer(email) {
  const account = accounts.newAccount('secret', 'code');
  account.until = realNow() + 30 * 24 * 3600e3;
  await accounts.saveAccount(email, account);
  return { email, token: account.token };
}

/** 编号表那一行（玩法）→ 存档里的 modeKey 和老虎机标记。和客户端 modeKeyOf 同一张对照。 */
const MODE_KEY = { base: 'base', timed: 'timed', bomb: 'bomb', bombTimed: 'bombTimed', bombAdv: 'bomb', slot: 'base', flip: 'flip', puzzle: 'puzzle' };

/**
 * 一局像样的存档：那一天、那一串码、那一个玩法（`over` 拿来改坏其中一样）。
 *
 * 分数一律挑 30 的倍数（推14 Z-B06）：「今天」那个玩法按日子轮换，轮到无限反转的那几天，综合分 = 拼出分 × 反转系数（方块 6、
 * 小球 2.5），夹具（fakeRun）要它是系数的整数倍，不是就抛错、这一局缺明细不上榜——原先的 130 / 140 / 190 / 275 在反转日红。
 * 30 的倍数两个系数都除得尽，也是 5 的倍数（步步为营）。
 */
function dailyData(day, score, over = {}) {
  const v = SC.VARIANTS[SC.dailyVariant(day)];
  const shown = {
    shapeId: v.board,
    shapeFallback: v.board,
    modeKey: MODE_KEY[v.mode],
    ...(v.mode === 'slot' ? { slot: true } : {}),
    ...(v.mode === 'puzzle' ? { puzzleRules: 3 } : {}),
    ...(v.mode === 'flip' ? { flipRules: 2 } : {}),
    ...(v.mode.startsWith('bomb') ? { bombRules: 3 } : {}),
    totalScore: score,
    ratePercent: 80,
    bonusMult: 1.5,
    best: score,
    reason: 'cleared',
    neverFlipped: 0,
    unflippedScale: 1,
    timeMult: 1,
    extraPenalty: 0,
    extraPenaltyReason: '',
    hazardEnd: false,
    rules: SCORING_V,
    seed: SC.dailySeed(day),
    seedSource: 'daily',
    daily: SC.dayKey(day),
    ...over,
  };
  // 明细（拼出分、翻面、步数、全盘几枚……）由夹具拼齐（10-11 方案 A-3：服务器对每一局对一遍账，对不上
  // 的 400、缺字段的不上榜；scripts/lib/fakeRun.mjs），而且照**最后报上去的**那副棋盘、那个玩法拼——③ 那
  // 几条换了棋盘或玩法，账得照换过的对，不然它在对账那一步就被拒了，量不到今日榜那一道。
  return { ...fillRun(shown.shapeId, score, { modeKey: shown.modeKey, ...(shown.slot ? { slot: true } : {}) }), ...shown };
}
let runN = 0;
const push = (who, data) =>
  call({ action: 'push', ...who, runId: `daily-${++runN}`, mode: data.shapeId, score: data.totalScore, data });
const todayBoard = (who) => call({ action: 'board', ...who, mode: 'daily' });

// 「今天」钉在北京时间中午：离两头的零点都远，量的是 ①②③ 而不是宽限那条线。
const NOON = SC.dayStartOf(SC.dayIndexOf(realNow())) + 12 * 3600e3;
setNow(NOON);
const today = SC.dayIndexOf(NOON);
const todayKey = SC.dayKey(today);
const todayV = SC.VARIANTS[SC.dailyVariant(today)];
console.log(`今天（北京）${todayKey}：${todayV.mode} / ${todayV.board}，种子 ${SC.dailySeed(today)}`);

// （尺子）这道门里每一处 dailyData(…, 分) 用到的分，在每一种每日玩法上都要拼得出一局对得上账的（vetRun 判 ok）。
// 拼不出来的那一局在对账那一步就被当成缺字段的旧局（legacy）拦下，根本走不到被测的那一道，回包里也没有 daily 那一项——
// 2026-12-28 CI 红在这儿：② 原先用 195 分，可无限反转 · 方块的综合分 = 拼出分 × 6（FLIP_COEF），195 打不出来，夹具照设计
// 什么都不补；只在每日挑战轮到无限反转 · 方块的那几天红（北京 12-29 那天正是），平时全绿。量全部玩法，选错了分哪天跑都当场红。
{
  const SRC = readFileSync(new URL(import.meta.url), 'utf8');
  const scores = [...new Set([...SRC.matchAll(/dailyData\([^,()]+,\s*(\d+)/g)].map((m) => Number(m[1])))].filter((x) => x > 0);
  const bad = [];
  SC.VARIANTS.forEach((v, vi) => {
    let d = today;
    while (SC.dailyVariant(d) !== vi && d < today + 4000) d++;
    if (SC.dailyVariant(d) !== vi) { bad.push(`${v.mode}/${v.board}：四千天里找不到这一天`); return; }
    for (const sc of scores) { const r = vetRun(v.board, dailyData(d, sc)); if (r.verdict !== 'ok') bad.push(`${sc} 分 ${v.mode}/${v.board}：${r.verdict}/${r.why}`); }
  });
  check(`（尺子）门里用到的 ${scores.length} 个分（${scores.join(' ')}），${SC.VARIANTS.length} 种每日玩法都拼得出对得上账的一局`, scores.length >= 5 && bad.length === 0, bad.join('；'));
}

// ── ① 真的那一局：收下，榜上有它 ────────────────────────────────────────────
const A = await makePlayer('daily-a@example.com');
{
  const r = await push(A, dailyData(today, 120));
  check('① 尺子：今天、今天那串码、今天那个玩法——收下（stored）', r.status === 200 && r.payload?.daily === 'stored',
    `${r.status} ${JSON.stringify(r.payload?.daily)}`);
  const b = await todayBoard(A);
  check('① 今日榜上有这一个人、这一分', b.status === 200 && b.payload?.rows?.length === 1 && b.payload.rows[0].score === 120 && b.payload.rows[0].me === true,
    JSON.stringify(b.payload?.rows));
  check('① 我排第几：第 1 名、120 分', b.payload?.me?.rank === 1 && b.payload.me.score === 120, JSON.stringify(b.payload?.me));
  check('① 回包说的是今天那一张（day）', b.payload?.day === todayKey, String(b.payload?.day));
}

// ── ④ 当天最好的一局（GT）────────────────────────────────────────────────────
{
  await push(A, dailyData(today, 90));
  let b = await todayBoard(A);
  check('④ 打得更差的一局不把榜上那一分拉下来', b.payload?.rows?.[0]?.score === 120, JSON.stringify(b.payload?.rows?.[0]));
  await push(A, dailyData(today, 150));
  b = await todayBoard(A);
  check('④ 打得更好的一局顶上去', b.payload?.rows?.[0]?.score === 150 && b.payload.rows.length === 1, JSON.stringify(b.payload?.rows));
}

// ── ② 种子不对 ──────────────────────────────────────────────────────────────
const B = await makePlayer('daily-b@example.com');
{
  // 同一个玩法、另一串码（随手编的，校验位照样对——客户端算得出来的那种）。分要比榜上那一分（150）高：真被误收了，
  // B 就排第一，下面「今日榜上没有 B」抓得到；还得是每一种每日玩法都打得出来的分（见开头那把尺子：原先的 195 不是 6 的倍数）。
  const forged = SC.encodeSeed(SC.DEAL_VERSION, SC.dailyVariant(today), 12345);
  const r1 = await push(B, dailyData(today, 210, { seed: forged }));
  check('② 换一串码冒充今天：rejected', r1.payload?.daily === 'rejected', JSON.stringify(r1.payload?.daily));
  const r2 = await push(B, dailyData(today, 150, { seed: SC.dailySeed(today - 1) }));
  check('② 拿昨天那串码冒充今天：rejected', r2.payload?.daily === 'rejected', JSON.stringify(r2.payload?.daily));
  const r3 = await push(B, dailyData(today, 150, { seed: undefined }));
  check('② 不带种子：rejected', r3.payload?.daily === 'rejected', JSON.stringify(r3.payload?.daily));
  const b = await todayBoard(B);
  check('② 今日榜上没有 B', !b.payload?.rows?.some((r) => r.me), JSON.stringify(b.payload?.rows));
  // ⑤ 被拒的照样进存档。
  const mine = await call({ action: 'mine', ...B });
  check('⑤ 被拒的那几局照样记进存档（它们是真打出来的局）', mine.payload?.runs === 3, `runs=${mine.payload?.runs}`);
}

// ── ③ 玩法不对 ──────────────────────────────────────────────────────────────
const C = await makePlayer('daily-c@example.com');
{
  // 当天那串码、换一副棋盘报上来（方块那一天报小球，别的一律报方块）。
  const otherBoard = todayV.board === 'square' ? 'circle' : 'square';
  const r1 = await push(C, dailyData(today, 150, { shapeId: otherBoard, shapeFallback: otherBoard }));
  check(`③ 当天那串码、换一副棋盘（${otherBoard}）：rejected`, r1.payload?.daily === 'rejected', JSON.stringify(r1.payload?.daily));
  // 当天那串码、换一个玩法（基础那一天报计时，别的一律报基础）。
  const otherMode = MODE_KEY[todayV.mode] === 'base' && todayV.mode !== 'slot' ? 'timed' : 'base';
  const r2 = await push(C, dailyData(today, 150, { modeKey: otherMode, slot: undefined }));
  check(`③ 当天那串码、换一个玩法（${otherMode}）：rejected`, r2.payload?.daily === 'rejected', JSON.stringify(r2.payload?.daily));
  const b = await todayBoard(C);
  check('③ 今日榜上没有 C', !b.payload?.rows?.some((r) => r.me), JSON.stringify(b.payload?.rows));
}

// ── ① 日子：明天的、不是日期的 ─────────────────────────────────────────────
{
  const r1 = await push(C, dailyData(today + 1, 150));
  check('① 明天的每日挑战（明天那串码）：rejected', r1.payload?.daily === 'rejected', JSON.stringify(r1.payload?.daily));
  const r2 = await push(C, dailyData(today, 150, { daily: '20261340' }));
  check('① 不是一个真日期（13 月 40 号）：rejected', r2.payload?.daily === 'rejected', JSON.stringify(r2.payload?.daily));
  const r3 = await push(C, dailyData(today, 150, { daily: 'today' }));
  check('① 不是日期的那种字：rejected', r3.payload?.daily === 'rejected', JSON.stringify(r3.payload?.daily));
  const r4 = await push(C, dailyData(today - 3, 150));
  check('① 三天前那一局（那一天那串码、那个玩法）：late', r4.payload?.daily === 'late', JSON.stringify(r4.payload?.daily));
}

// ── ① 零点后的宽限 ──────────────────────────────────────────────────────────
const D = await makePlayer('daily-d@example.com');
{
  // 宽限 30 分钟（10-31 方案推09 Z-H05，原先 10）：二十天轮换里十四天的玩法不限时，23:50 开局的人 00:20 前交卷要照收。
  check('①（尺子）宽限是 30 分钟', GRACE === 30 * 60_000, `${GRACE / 60000} 分钟`);
  const midnight = SC.dayStartOf(today);
  const yKey = SC.dayKey(today - 1);
  setNow(midnight + GRACE);
  const r1 = await push(D, dailyData(today - 1, 150));
  check(`① 零点后 ${GRACE / 60000} 分钟整：昨天那一局还收（stored）`, r1.payload?.daily === 'stored', JSON.stringify(r1.payload?.daily));
  setNow(midnight + GRACE + 1);
  const r2 = await push(D, dailyData(today - 1, 180));
  check('① 再晚一毫秒：late', r2.payload?.daily === 'late', JSON.stringify(r2.payload?.daily));
  // 收下的那一局进的是**昨天**那一张，不是今天：拨回昨天中午去看那一天的「今日」榜。
  setNow(midnight - 12 * 3600e3);
  const b = await todayBoard(D);
  check(`① 宽限里收下的那一局进的是 ${yKey} 那一张`, b.payload?.day === yKey && b.payload.rows.some((r) => r.me && r.score === 150),
    JSON.stringify(b.payload));
  setNow(NOON);
  const t = await todayBoard(D);
  check('① 今天那一张上没有它', !t.payload?.rows?.some((r) => r.me), JSON.stringify(t.payload?.rows));
}

// ── ⑨ 0 分的每日局：不写今日榜，可三道关照问（10-11 方案 B-13 第 10 条）──────────────────────
//
// P2 头一版把 0 分的局挡在 pushDaily 外面，回包里干脆没有 daily：钟拨歪了的人打出 0 分，结算页那句
// 「检查设备时间」也就不说了（客户端只为 late / rejected 说话），浏览器那道 check-daily-note 整道红。
{
  const Z = await makePlayer('daily-zero@example.com');
  const r1 = await push(Z, dailyData(today, 0));
  check('⑨ 今天、今天那串码、今天那个玩法、0 分：回 zero（过了三道关，只是不写榜）', r1.status === 200 && r1.payload?.daily === 'zero',
    `${r1.status} ${JSON.stringify(r1.payload?.daily)}`);
  const b = await todayBoard(Z);
  check('⑨ 今日榜上没有他（0 分不上榜）', b.status === 200 && !b.payload?.rows?.some((r) => r.me), JSON.stringify(b.payload?.rows));
  const r2 = await push(Z, dailyData(today - 3, 0));
  check('⑨ 三天前那一局、0 分：照样回 late（结算页要说那一句）', r2.payload?.daily === 'late', JSON.stringify(r2.payload?.daily));
  const r3 = await push(Z, dailyData(today + 1, 0));
  check('⑨ 明天那一局、0 分：照样回 rejected', r3.payload?.daily === 'rejected', JSON.stringify(r3.payload?.daily));
  const mine = await call({ action: 'mine', ...Z });
  check('⑨ 这三局照样进了存档', mine.payload?.runs === 3, `runs=${mine.payload?.runs}`);
}

// ── ⑦ 不是每日挑战的局不碰今日榜 ─────────────────────────────────────────────
const E = await makePlayer('daily-e@example.com');
{
  const plain = dailyData(today, 180, { seedSource: 'entered', daily: undefined });
  const r = await push(E, plain);
  check('⑦ 输进来的码（不带 daily）：回包里没有 daily 那一项', r.status === 200 && r.payload?.daily === undefined, JSON.stringify(r.payload));
  const b = await todayBoard(E);
  check('⑦ 今日榜上没有它（哪怕那串码正好是今天的）', !b.payload?.rows?.some((x) => x.me), JSON.stringify(b.payload?.rows));
}

// ── 看榜只要登录（和别的榜同一道门；10-31 方案推11 Z-J01 起不问天才）──────────────────────
{
  const account = accounts.newAccount('secret', 'code');
  account.until = realNow() - 3 * 24 * 3600e3; // 过期了
  await accounts.saveAccount('daily-f@example.com', account);
  const r = await todayBoard({ email: 'daily-f@example.com', token: account.token });
  // 原先这一条是「过期的 403」：看榜要天才。10-14 F-1 撤了天才那一层，登录着就看得了（没登录照旧 401）。
  check('看今日榜和别的榜一样只要登录：权益过期了也照看（200）', r.status === 200, `${r.status} ${JSON.stringify(r.payload)}`);
}

// ── ⑧ 重报的那一次也进今日榜（2026-10-08 方案 1-4）─────────────────────────────
//
// 摆出「头一次今日榜那一步摔了」：真交一局，再把今日榜整张抹掉（等于那一笔 zadd 没写成），
// 然后用**同一个 runId** 重报。它会被判成 duplicate——从前那一支在写今日榜之前就回去了。
{
  setNow(NOON);
  const { del } = await import('../api/_store.js');
  const E = await makePlayer('daily-retry@example.com');
  // 270 而不是一个更显眼的数：「今天」那个玩法是按日子轮换的，轮到步步为营的那两天（二十天里两天），
  // 一局的分只能是 5 的倍数、不超过全盘 × 10（小球 280）。原先这儿是 777，那两天它在「枚数 × 10」那
  // 道闸上就被 400 拦了，整道门跟着红——CI 每二十天红两天。推14 起反转日还要它是 30 的倍数（见 dailyData），
  // 原先的 275 改成 270。这道门里别处的分也都照这个挑。
  const data = dailyData(today, 270);
  const body = { action: 'push', ...E, runId: 'daily-retry-1', mode: data.shapeId, score: data.totalScore, data };
  const first = await call(body);
  check('⑧ 量程：头一次交卷收下了（stored）', first.payload?.daily === 'stored', JSON.stringify(first.payload?.daily));
  await del('lb:daily:' + todayKey);
  const empty = await todayBoard(E);
  check('⑧ 量程：今日榜被抹掉了（摆出「那一笔没写成」）', !(empty.payload?.rows || []).some((r) => r.me),
    JSON.stringify(empty.payload?.rows));
  const again = await call(body);
  check('⑧ 重报：判成同一局（存档、总分都不算两遍）', again.payload?.duplicate === true, JSON.stringify(again.payload));
  check('⑧ 重报的回包照样带 daily', again.payload?.daily === 'stored', JSON.stringify(again.payload?.daily));
  const b = await todayBoard(E);
  const mine = (b.payload?.rows || []).find((r) => r.me);
  check('⑧ 重报之后今日榜上有这一局', mine && mine.score === 270, JSON.stringify(mine));
  const mineStats = await call({ action: 'mine', ...E });
  const archived = (mineStats.payload?.archive || []).filter((r) => r.runId === 'daily-retry-1');
  check('⑧ 存档里这一局还是只有一条、总分只算一遍',
    archived.length === 1 && mineStats.payload?.runs === 1 && mineStats.payload?.total === 270,
    `存档 ${archived.length} 条 / runs ${mineStats.payload?.runs} / total ${mineStats.payload?.total}`);
}

// ── ⑩ 步步为营那一天只收现行规则的局（10-15 补充 S9）──────────────────────────────────────────
//
// 原先今日榜不分规则版本：还开着旧页面的人打的第 2 版局会和第 3 版混排。现在回 'stale'（不是 'rejected'——后者让
// 结算页说「看看设备的日期和时间」，可他的钟没错），不上今日榜；这一局照样进存档（推14 Z-B14 起旧版本的局不上任何常规榜，
// 原先还进它自己那张归档榜）。钟拨到最近的一个步步为营挑战日（北京）。
{
  let day = today + 1; // 从明天找起：今天自己就是步步为营日的话，⑧ 那一局 270 分也在这张榜上（2027-01-01 红在这儿）
  while (SC.VARIANTS[SC.dailyVariant(day)].mode !== 'puzzle' && day < today + 400) day++;
  const v = SC.VARIANTS[SC.dailyVariant(day)];
  check('⑩ 尺子：找到了一个步步为营挑战日', v.mode === 'puzzle', `${SC.dayKey(day)} ${v.mode}/${v.board}`);
  setNow(SC.dayStartOf(day) + 12 * 3600e3);
  const F = await makePlayer('daily-f@example.com');
  const G = await makePlayer('daily-g@example.com');
  const oldRun = await push(F, dailyData(day, 150, { puzzleRules: 2 }));
  check(`⑩ ${SC.dayKey(day)}：第 2 版的局回 stale（不是 rejected）`, oldRun.status === 200 && oldRun.payload?.daily === 'stale',
    `${oldRun.status} ${JSON.stringify(oldRun.payload?.daily)}`);
  const newRun = await push(G, dailyData(day, 150));
  check(`⑩ ${SC.dayKey(day)}：第 3 版的局 stored`, newRun.payload?.daily === 'stored', JSON.stringify(newRun.payload?.daily));
  const b = await todayBoard(G);
  const rows = b.payload?.rows || [];
  check('⑩ 今日榜上只有第 3 版那一局', rows.length === 1 && rows[0].me === true, JSON.stringify(rows));
  const mineF = await call({ action: 'mine', ...F });
  check('⑩ 第 2 版那一局照样进了存档，不进 best、不上任何常规榜（推14 Z-B14）',
    mineF.payload?.runs === 1 && mineF.payload?.archive?.length === 1 && Object.keys(mineF.payload?.best || {}).length === 0,
    JSON.stringify(mineF.payload?.best));
  setNow(NOON);
}

// ── ⑪ Pro 局不进今日榜（推14 Z-B14：每日挑战一律照普通规则，Pro 局本来只有随手抽种子的那种）──────────────────────
{
  setNow(NOON);
  const P = await makePlayer('daily-pro@example.com');
  const r = await push(P, dailyData(today, 120, { pro: true }));
  check('⑪ 带 pro: true 的每日局：rejected', r.payload?.daily === 'rejected', `${r.status} ${JSON.stringify(r.payload?.daily)}`);
  const b = await todayBoard(P);
  check('⑪ 今日榜上没有它', !(b.payload?.rows || []).some((x) => x.me), JSON.stringify(b.payload?.rows));
}

// ── ⑫ 今日榜同分同名次（推14 Z-B16，站长 D38 甲）：1、1、3；「我的名次」= 严格大于我的人数 + 1 ──────────────────
{
  setNow(NOON);
  const { del } = await import('../api/_store.js');
  await del('lb:daily:' + todayKey);
  const T1 = await makePlayer('daily-tie1@example.com');
  const T2 = await makePlayer('daily-tie2@example.com');
  const T3 = await makePlayer('daily-tie3@example.com');
  await push(T1, dailyData(today, 240));
  await push(T2, dailyData(today, 240));
  await push(T3, dailyData(today, 210));
  const b = await todayBoard(T3);
  const ranks = (b.payload?.rows || []).map((r) => `${r.score}#${r.rank}`).join(' ');
  check('⑫ 今日榜同分同名次：240、240、210 → 第 1、第 1、第 3', ranks === '240#1 240#1 210#3', ranks);
  check('⑫ 「我的名次」：210 那个人第 3', b.payload?.me?.rank === 3, JSON.stringify(b.payload?.me));
  const b2 = await todayBoard(T2);
  check('⑫ 「我的名次」：并列的那个人第 1', b2.payload?.me?.rank === 1, JSON.stringify(b2.payload?.me));
}

Date.now = realNow;
console.log(fail ? `\n${fail} 条没过` : '\n全部通过');
process.exit(fail ? 1 : 0);
