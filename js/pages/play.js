// 自由轉：出題、計時、轉法按鍵、輸入公式、輸入手上的方塊。
import { algText, countMoves } from '../core/cube.js';
import { COLOR_NAME } from '../core/describe.js';
import { h, fill, icon } from '../app/dom.js';
import { installCard } from '../app/install.js';
import { algInput, block, button, copyText, formatTime, kindName, kindPicker, movePad, pageHead } from '../app/parts.js';
import { openPainter } from '../app/painter.js';
import { save, store } from '../app/store.js';
import { Timer } from '../app/timer.js';
import { algView } from '../app/tokens.js';

export function play(ctx) {
  const { stage, dock, free, session, timer, go } = ctx;
  free.attach();
  dock.showFree(free);

  const paint = () => openPainter((state) => { store.welcomed = true; save(); session.begin(state); go('solve'); });

  // ---------- 第一次來 ----------
  const welcome = h('div');
  const leave = (to) => { store.welcomed = true; save(); if (to) go(to); else welcome.remove(); };
  if (!store.welcomed) {
    const choice = (name, title, note, onclick) => h('button.choice', { type: 'button', onclick }, icon(name, 26), h('span', h('b', title), h('small', note)));
    fill(welcome, h('section.welcome',
      h('h2', '你想從哪裡開始？'),
      choice('book', '我是新手，從頭學', '先認識方塊，再用七個步驟解開它', () => leave('learn/pieces')),
      choice('brush', '我手上有一顆亂的', '把顏色填進來，一步一步帶你還原', paint),
      choice('steps', '我會解了，想變快', '看新手步驟怎麼合併成 CFOP 速解', () => leave('learn/cfop')),
      h('button.btn.quiet', { type: 'button', onclick: () => leave() }, '先自己轉轉看')));
  }

  // ---------- 目前的題目 ----------
  const problem = h('div.problem', { 'aria-live': 'polite' });
  const clock = h('div.clock', { role: 'timer' });
  const clockNote = h('p.clock-note');
  const facts = h('dl.facts');
  let tick = 0;

  function drawClock() {
    clock.textContent = formatTime(timer.now);
    clock.dataset.phase = timer.phase;
  }

  function draw() {
    const { scramble } = session;
    const moves = countMoves(session.moves);
    clearInterval(tick);
    if (timer.phase === 'running') tick = setInterval(drawClock, 47);
    drawClock();
    clockNote.textContent = {
      off: session.solved ? '打亂後，第一次轉動就開始計時。' : '這一題不計時。重新打亂就會開始計時。',
      ready: '準備好就開始，第一次轉動會自動計時。',
      running: '計時中，還原後自動停止。',
      done: timer.record ? '還原了，新的最佳紀錄！' : '還原了！',
    }[timer.phase];
    const { best } = Timer;
    const fact = (k, v) => h('div', h('dt', k), h('dd', v));
    fill(facts, fact('步數', String(moves)), fact('最佳', best ? formatTime(best.ms) : '—'), fact('完成次數', String(store.times.length)));

    const text = scramble ? algText(scramble.moves) : '';
    fill(problem, scramble && !free.busy ? [
      h('div.problem-head', h('h3', `打亂步驟・${kindName(scramble.kind)}`),
        h('button.icon-btn', { type: 'button', title: '複製打亂步驟', 'aria-label': '複製打亂步驟', onclick: async () => stage.say(await copyText(text) ? '已複製打亂步驟' : '這個瀏覽器不允許複製', 'info') }, icon('copy', 18))),
      h('p.scramble', algView(text)),
      h('p.field-note', `拿一顆還原好的方塊，${COLOR_NAME[scramble.up]}色朝上、${COLOR_NAME[scramble.front]}色朝前，照著轉就會得到同一題。`),
    ] : null);
    fill(next, session.solved || free.busy ? null : [
      button('教我解這一題', () => go('solve'), { kind: 'solid', name: 'steps' }),
      button('分析可能的解法', () => go('lab'), { name: 'branch' }),
    ]);
    dock.setHint(session.solved || free.busy ? null : { title: '試著把它還原', text: '卡住時可以一步一步教你。', action: { label: '教我解', name: 'steps', run: () => go('solve') } });
  }
  const next = h('div.actions');

  const more = h('details.fold', h('summary', '中層、雙層、整顆翻轉'), movePad((m) => free.turn(m), { main: false, more: true }));
  const install = installCard();
  const el = h('div.page',
    install.el,
    welcome,
    pageHead('自由轉', '直接拖曳方塊上的一排就能轉，也可以用下面的按鍵或鍵盤。'),
    block('出一題', kindPicker(), problem, next),
    block('計時', h('div.timer', h('div', clock, clockNote), facts)),
    block('轉法按鍵', movePad((m) => free.turn(m)), more),
    block('執行一串公式', algInput((moves) => free.run(moves))),
    block('手上有一顆亂的方塊？', h('p', '把六面的顏色填進來，就能照著一步一步還原。'), button('輸入我手上的方塊', paint, { name: 'brush' })));

  const off = [session.on(draw), free.on(draw), install.off];
  draw();
  return { el, title: '自由轉', leave() { off.forEach((f) => f()); clearInterval(tick); } };
}
