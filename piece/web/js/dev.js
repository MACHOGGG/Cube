/**
 * 开发者模式：网址后面加 ?dev=1 才载入（例：play-slides.com/piece-test/?dev=1）。给测关卡设计用，正式版本里没有这颗键。
 *
 *   · 跳到任意关（开发者模式下所有关卡都解锁）
 *   · 显示答案（在板上画出数据里的标准答案）/ 一键摆好（直接按答案放好，用来测过关流程）/ 看推理（intended_reasoning）
 *   · 清空进度
 *   · 操作记录：每一局每一步放了什么、放不进几次（为什么）、撤销 / 恢复几次、总用时……导出成 JSON / 复制
 *
 * 「放错」的算法：这一步放下之后，这一片和「跟现在盘面最一致的那个解」不一样（放错格或者转错）。
 * 「红光」：这一步之后板上有几条接缝对不上（clashes）。
 */
let api = null;
let panel = null;

export function boot(a) {
  api = a;
  if (document.getElementById('devBtn')) return;
  const b = document.createElement('button');
  b.id = 'devBtn';
  b.className = 'dev-btn';
  b.textContent = 'DEV';
  b.onclick = () => (panel ? close() : open());
  document.body.appendChild(b);
}
export function attach(a) { api = { ...api, ...a }; if (panel) open(); }

function close() { if (panel) { panel.remove(); panel = null; } }

async function open() {
  close();
  const { store, persist, loadManifest, loadChapter, E, S, fmtTime, go, toast, st } = api;
  const game = window.__piece && window.__piece.game;
  const m = await loadManifest();
  const chs = [];
  for (const c of m.chapters) if (c.file) chs.push(await loadChapter(c.number));
  const log = S.readLog();
  panel = document.createElement('div');
  panel.className = 'dev-panel';
  const jump = chs.map((ch) => `<div class="dev-row"><b>第 ${ch.number} 章</b> ${ch.levels.map((l) => `<button data-go="/p/${ch.number}/${l.letter}" title="${l.title}">${l.letter}${store.done[`${ch.number}-${l.letter}`] ? '✓' : ''}</button>`).join('')}</div>`).join('');
  let cur = '';
  if (game) {
    const lv = game.lv;
    cur = `<h3>这一关：${game.ch.number === 'today' ? '今日' : `第 ${game.ch.number} 章`} ${lv.letter} · ${lv.title}</h3>
      <div class="dev-row"><button id="dAns">${game.devGhost ? '藏起答案' : '显示答案'}</button><button id="dSolve">一键摆好</button></div>
      <p class="dev-note">按规则搜出 ${game.sols.length} 种解（含整体旋转）；用时 ${fmtTime(game.now())}</p>
      <ol class="dev-reason">${(lv.intended_reasoning || []).map((s) => `<li>${s}</li>`).join('')}</ol>`;
  }
  panel.innerHTML = `
    <div class="dev-head"><b>开发者模式</b><button id="dClose">✕</button></div>
    ${cur}
    <h3>跳关</h3>${jump}
    ${m.today ? `<div class="dev-row"><b>今日</b> <input type="date" id="dDate" min="${m.today.start}"></div>` : ''}
    <h3>进度</h3>
    <div class="dev-row"><button id="dClear">清空进度</button>${m.paywall && m.paywall.enforce ? `<label><input type="checkbox" id="dPaid"${st.purchased ? ' checked' : ''}> 假装已购买</label>` : ''}</div>
    <h3>操作记录（${log.length} 局）</h3>
    <div class="dev-row"><button id="dExport">导出 JSON</button><button id="dCopy">复制</button><button id="dLogClear">清空记录</button></div>
    <p class="dev-note">${log.slice(-5).reverse().map((g) => `${g.chapter}-${g.level} ${g.result} ${fmtTime(g.totalMs)} · 放不进 ${g.rejects ?? 0} 次 · 撤销 ${g.undos} · ${g.moves.length} 步`).join('<br>') || '还没有记录'}</p>`;
  document.body.appendChild(panel);
  panel.querySelector('#dClose').onclick = close;
  panel.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { close(); go(b.dataset.go); }; });
  const dd = panel.querySelector('#dDate');
  if (dd) dd.onchange = () => { if (dd.value) { close(); go('/p/today/' + dd.value); } };
  panel.querySelector('#dClear').onclick = () => {
    if (!confirm('清空全部进度（通关记录、保存的盘面）？')) return;
    store.done = {}; store.saves = {}; persist(); toast('已清空'); close(); api.reload();
  };
  const paid = panel.querySelector('#dPaid');
  if (paid) paid.onchange = () => { st.purchased = paid.checked; persist(); api.reload(); };
  panel.querySelector('#dExport').onclick = () => {
    const blob = new Blob([JSON.stringify(S.readLog(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `piece-log-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  panel.querySelector('#dCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(S.readLog(), null, 2)); toast('已复制'); } catch (e) { toast('复制不了，请用导出'); }
  };
  panel.querySelector('#dLogClear').onclick = () => { if (confirm('清空操作记录？')) { S.clearLog(); open(); } };
  if (game) {
    panel.querySelector('#dAns').onclick = () => {
      if (game.devGhost) { game.devGhost = false; game.ghost = null; }
      else {
        game.devGhost = true;
        game.ghost = (game.lv.answer || []).map((a) => ({ piece: a.piece, slot: game.B.index[a.slot], r: a.rotation }));
      }
      game.drawFx();
      open();
    };
    panel.querySelector('#dSolve').onclick = () => {
      if (game.done) return;
      const before = game.snapshot();
      for (const id of Object.keys(game.pos)) game.pos[id] = { slot: null, A: 0 };
      for (const a of game.lv.answer || []) {
        const i = game.B.index[a.slot];
        game.pos[a.piece] = { slot: i, A: E.slotAngle(game.B, game.canon, i, a.rotation) };
      }
      game.devGhost = false; game.ghost = null;
      close();
      game.commit(before, { act: 'devSolve' });
    };
  }
}
