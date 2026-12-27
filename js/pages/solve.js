// 一步步解：把目前這一題拆成一小步一小步，邊看說明邊轉。
import { countMoves, sameState } from '../core/cube.js';
import { h, fill, icon, rich } from '../app/dom.js';
import { openPainter } from '../app/painter.js';
import { block, button, kindPicker, pageHead, segment, toggle } from '../app/parts.js';
import { setSetting, settings } from '../app/store.js';
import { solver } from '../solver/client.js';
import { COLOR_NAME } from '../core/describe.js';

const METHODS = [
  { value: 'beginner', name: '新手七步法' },
  { value: 'cfop', name: 'CFOP 速解' },
  { value: 'shortest', name: '電腦短解' },
];
// 進度條用的短名稱
const SHORT = {
  beginner: ['白十字', '底角', '中層', '黃十字', '黃面', '換角', '換邊'],
  cfop: ['十字', 'F2L', 'OLL', 'PLL'],
};
const LESSON = {
  beginner: ['step1', 'step2', 'step3', 'step4', 'step5', 'step6', 'step7'],
  cfop: ['cross', 'f2l', 'oll', 'pll'],
};
const BLOCKED = { canTurn: () => false };
const lengthOf = (step) => {
  if (!step.parts.length) return '說明';
  const n = countMoves(step.parts.flatMap((p) => p.moves));
  return n ? `${n} 步` : '翻面';
};

// 解答保留著，切到別的分頁再回來時接續原本的進度
let memory = null; // { key, start, state, base, solution, s, m, counts }；start 是解答起點，state 是目前進度

export function solve(ctx) {
  const { stage, dock, player, session, free, go } = ctx;
  const body = h('div.solve-body');
  const el = h('div.page.solve', pageHead('一步步解'), body);
  let job = 0;        // 換題或離開後，舊的計算結果就不用了
  let ui = null;      // 目前解答畫面上會更新的元件
  const off = [];
  let offEmpty = () => {};

  const optionsOf = (method) => (method === 'beginner' ? { style: settings.cornerStyle } : method === 'cfop' ? { color: settings.crossColor, twoLook: settings.twoLook } : {});
  const keyOf = () => JSON.stringify([settings.method, optionsOf(settings.method)]);

  // ---------- 還沒有題目 ----------

  function showEmpty() {
    ui = null;
    free.attach();
    dock.showFree(free, { onScramble: newProblem });
    const here = button('從目前的樣子開始教我', begin, { kind: 'solid', name: 'steps' });
    const update = () => {
      here.hidden = session.solved || free.busy;
      dock.setHint(here.hidden ? { title: '先出一題', text: '按「打亂」，就會從第一步開始教你解。' }
        : { title: '方塊已經轉亂了', text: '可以從現在的樣子開始教你。', action: { label: '開始教我', name: 'steps', run: begin } });
    };
    offEmpty();
    offEmpty = session.on(update);
    update();
    fill(body,
      h('p.lead', '這顆方塊現在是還原好的。先出一題，或把你手上的方塊填進來，就會一步一步教你解。'),
      h('div.stack', kindPicker(), h('div.actions', button('出一題', newProblem, { kind: 'solid', name: 'shuffle' }), here)),
      block('手上有一顆亂的方塊？', button('輸入我手上的方塊', () => openPainter((state) => { session.begin(state); begin(); }), { name: 'brush' })));
  }

  async function newProblem(kind) {
    job++;
    memory = null;
    ui = null;
    player.unload();
    free.attach();
    dock.showFree(free, { onScramble: newProblem });
    fill(body, h('p.lead', '正在打亂方塊…'));
    if (await free.scramble(typeof kind === 'string' ? kind : undefined)) begin();
  }

  // ---------- 計算解法 ----------

  async function begin() {
    const id = ++job;
    const key = keyOf();
    if (memory && memory.key === key && sameState(memory.state, session.state)) { show(memory.s, memory.m); return; }
    if (session.solved) { showEmpty(); return; }
    stage.attach(BLOCKED);
    stage.setState(session.state);
    if (!ui) fill(body, h('p.lead', '正在找解法…'));
    dock.setHint({ title: '正在找解法…' });
    const { state } = session;
    const base = [...session.hist];
    try {
      const solution = await solver.solve(state, settings.method, optionsOf(settings.method));
      if (id !== job) return;
      memory = { key, start: state, state, base, solution, s: 0, m: 0, counts: { [settings.method]: solution.total } };
      show(0, 0);
      const counts = await solver.compare(state, { cornerStyle: settings.cornerStyle, color: settings.crossColor, twoLook: settings.twoLook });
      if (id !== job || !memory) return;
      memory.counts = { ...counts, ...memory.counts };
      ui?.drawCounts();
    } catch (e) {
      if (id !== job) return;
      fill(body, h('p.notice.bad', e.message), h('div.actions', button('再試一次', begin, { kind: 'solid' })));
      dock.setHint({ title: '這一題沒有解出來', text: e.message, action: { label: '再試一次', name: 'repeat', run: begin } });
    }
  }

  /** 把播放器的進度寫回這一題 */
  function sync() {
    if (!memory || !player.script || player.script !== ui?.script) return;
    const { solution } = memory;
    memory.s = player.s;
    memory.m = player.m;
    const stageOf = (i) => solution.stages[player.stepOfMove(i).stage].name;
    session.adopt(memory.base, player.doneMoves, stageOf);
    memory.state = session.state;
  }

  /** 換方法或選項：從目前的進度重新算 */
  function change(key, value) {
    sync();
    memory = null;
    setSetting(key, value);
    begin();
  }

  // ---------- 解答畫面 ----------

  function show(s, m) {
    const { solution } = memory;
    const { method, stages, steps } = solution;
    const short = SHORT[method];
    const script = {
      start: memory.start, steps, celebrate: true,
      hint: () => (player.finished ? { count: '完成', title: `總共 ${solution.total} 步`, text: '可以再出一題繼續練習。' }
        : { count: `${short ? `${stages[player.step.stage].name}・` : ''}第 ${player.s + 1} / ${steps.length} 步`, title: player.step.title, text: player.step.text }),
    };
    stage.attach(player);
    player.load(script);
    if (s || m) player.goto(s, m);
    dock.showPlayer({ endLabel: '再出一題', endIcon: 'shuffle', onEnd: () => newProblem(), doneText: '方塊還原了' });

    const methods = segment({ label: '解法', value: method, stacked: true, options: METHODS.map((x) => ({ ...x, note: '' })), onChange: (v) => change('method', v) });
    const drawCounts = () => methods.querySelectorAll('[data-note]').forEach((n) => { const c = memory.counts[n.dataset.note]; n.textContent = c === undefined ? '' : `${c} 步`; });
    const extra = method === 'beginner'
      ? toggle({ label: '角塊用步數較少的做法', note: '預設只重複右手公式，步數多但最好記', value: settings.cornerStyle === 'short', onChange: (v) => change('cornerStyle', v ? 'short' : 'simple') })
      : method === 'cfop' ? [
        toggle({ label: 'OLL、PLL 分兩段做', note: '只要背 16 條公式，步數會多一些', value: settings.twoLook, onChange: (v) => change('twoLook', v) }),
        crossColor(),
      ] : null;

    const firstOf = stages.map((_, i) => steps.findIndex((x) => x.stage === i));
    const track = short ? h('ol.track', short.map((name, i) => h('li', h('button', {
      type: 'button', disabled: firstOf[i] < 0, title: stages[i].name + (firstOf[i] < 0 ? '（這一題不用做）' : ''),
      onclick: () => { player.pause(); player.goto(firstOf[i], 0); },
    }, h('i'), h('span', name))))) : null;

    const stageLine = h('p.stage-line');
    const card = h('article.step-card', { 'aria-live': 'polite' });
    const list = h('details.fold.steps', { open: matchMedia('(min-width: 1000px)').matches }, h('summary', `全部 ${steps.length} 步`), stages.map((g, i) => {
      const items = steps.map((x, k) => [x, k]).filter(([x]) => x.stage === i);
      return items.length ? [short ? h('h3', g.name) : null, h('ol', items.map(([x, k]) => h('li', h('button', { type: 'button', 'data-step': String(k), onclick: () => { player.pause(); player.goto(k, 0); } }, h('span', x.title), h('small', lengthOf(x))))))] : null;
    }));

    fill(body, h('div.stack.solve-options', methods, extra), track, stageLine, card, list,
      h('div.actions.end', button('回到這一題的開頭', () => { player.pause(); player.goto(0, 0, { pop: true }); }, { name: 'reset' }), button('換一題', () => newProblem(), { name: 'shuffle' })));
    ui = { script, drawCounts };
    drawCounts();

    let drawn = null;
    const update = () => {
      if (player.script !== script) return;
      const key = `${player.s}|${player.finished}`;
      if (drawn === key) return;
      drawn = key;
      const { s: at, step, finished } = player;
      if (track) [...track.children].forEach((li, i) => { li.dataset.state = i < step.stage || finished ? 'done' : i === step.stage ? 'now' : 'todo'; });
      const lesson = LESSON[method]?.[step.stage];
      fill(stageLine, short ? [h('b', stages[step.stage].name), '：', stages[step.stage].goal, ' ', h('a', { href: `#/learn/${lesson}` }, '看這一課')] : '電腦在一兩秒內找到的短解，不保證步數最少。適合快速還原，不適合拿來學。');
      const ref = step.parts.find((p) => p.ref);
      fill(card,
        h('p.step-count', finished ? '完成' : `第 ${at + 1} 步，共 ${steps.length} 步`),
        h('h2', finished ? '方塊還原了' : step.title),
        h('p', rich(finished ? `總共 ${solution.total} 步。可以換一種解法再走一次，或再出一題。` : step.text)),
        ref && !finished ? h('p', h('a', { href: `#/algs/${ref.ref}` }, icon('grid', 16), `在公式庫看 ${ref.label}`)) : null);
      list.querySelectorAll('button').forEach((b) => {
        const k = Number(b.dataset.step);
        b.classList.toggle('done', k < at || finished);
        if (k === at && !finished) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    };
    ui.update = update;
    update();
  }

  function crossColor() {
    const select = h('select', { onchange: (e) => change('crossColor', Number(e.target.value)) }, [0, 3, 1, 4, 2, 5].map((c) => h('option', { value: c }, `${COLOR_NAME[c]}色`)));
    select.value = String(settings.crossColor);
    return h('label.field', h('span', '從哪個顏色的十字開始'), select);
  }

  off.push(player.on(() => ui?.update?.()));

  const { pending } = ctx;
  ctx.pending = null;
  if (pending) {
    if (pending.method) setSetting('method', pending.method);
    if (pending.twoLook !== undefined) setSetting('twoLook', pending.twoLook);
    newProblem(pending.kind);
  } else if (session.solved && !(memory && sameState(memory.state, session.state) && memory.key === keyOf())) showEmpty();
  else begin();

  return { el, title: '一步步解', sync, leave() { sync(); job++; offEmpty(); off.forEach((f) => f()); } };
}
