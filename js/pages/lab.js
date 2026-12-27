// 進階模擬：分析目前局面、試走可能的解法、把不同路線存起來比較。
import { apply, countMoves, rotationToBring } from '../core/cube.js';
import { COLOR_NAME } from '../core/describe.js';
import { h, fill, icon } from '../app/dom.js';
import { algInput, block, button, kindPicker, pageHead } from '../app/parts.js';
import { token } from '../app/tokens.js';
import { solver } from '../solver/client.js';
import { PALETTE } from '../view/cubeview.js';

const STAGE = { cross: '十字', f2l: 'F2L 前兩層', oll: 'OLL 頂面同色', pll: 'PLL 頂層歸位', done: '已還原' };
const dot = (c) => h('i.dot', { style: { background: PALETTE[c] } });

/** 把連續同名的步驟併成一段：[{ tag, moves, from, to, count }] */
export function segmentsOf(hist) {
  const out = [];
  hist.forEach(({ move, tag }, i) => {
    const last = out.at(-1);
    if (last && last.tag === tag) { last.moves.push(move); last.to = i + 1; } else out.push({ tag, moves: [move], from: i, to: i + 1 });
  });
  return out.map((s) => ({ ...s, count: countMoves(s.moves) }));
}

export function lab(ctx) {
  const { stage, dock, free, session, go } = ctx;
  free.attach();
  dock.showFree(free);
  let job = 0, timer = 0, busyPlans = false;

  const now = h('section.lab-now');
  const nextBox = h('div');
  const path = h('div');
  const routes = h('div');
  const planBox = h('div');
  const state = () => session.state;
  // 方塊一變，畫面上的建議就過期了；重新分析好之前先不能按
  const lock = (on) => { now.inert = on; nextBox.inert = on; };

  // ---------- 分析 ----------

  const focus = (item) => { if (!free.running) stage.view.setMarks(item ? { focus: item.focus, home: true } : {}); };
  const attempt = (moves, tag) => { focus(null); free.run(moves, tag); };

  function drawNow(o) {
    const parts = o.stage === 'cross' ? `底層十字已完成 ${o.cross} / 4 片` : o.stage === 'f2l' ? `已放好 ${o.slots.length} / 4 組` : o.stage === 'done' ? '可以看看總步數，或存成方案再試別條路' : '只剩頂層';
    dock.setHint({ count: '目前階段', title: STAGE[o.stage], text: parts });
    fill(now,
      h('div.lab-stage', h('small', '目前階段'), h('b', STAGE[o.stage]), h('span', parts)),
      o.stage === 'cross' ? [
        h('h3', '六種顏色的十字，最少各要幾步'),
        h('div.cross-row', o.colors.map(({ color, distance }) => h('button.cross-chip', {
          type: 'button', 'aria-pressed': String(color === o.bottom), title: color === o.bottom ? `${COLOR_NAME[color]}色已經在底下` : `把${COLOR_NAME[color]}色轉到底下`,
          onclick: () => { if (color !== o.bottom) attempt(rotationToBring(state(), color, 'D'), '換底色'); },
        }, dot(color), h('span', COLOR_NAME[color]), h('b', String(distance))))),
        h('p.field-note', '點顏色會把它轉到底下，再列出那個顏色的十字解法。')] : null);
  }

  function drawNext(o) {
    if (o.stage === 'done') { fill(nextBox); return; }
    fill(nextBox, block('可能的下一步', o.groups.map((g) => h('div.option-group',
      h('div.row', h('h3', g.title), g.ref ? h('a', { href: `#/algs/${g.ref}` }, '公式庫') : null),
      g.note ? h('p.field-note', g.note) : null,
      g.items.map((item) => {
        let s = state();
        const tokens = item.moves.map((m) => { const el = token(m, s); s = apply(s, m); return el; });
        const el = h('button.option', { type: 'button', 'aria-label': `試做：${item.title}，${item.count} 步`, onclick: () => attempt(item.moves, g.ref ? g.title : item.title.replace(/・?解法 \d+$/, '')) },
          h('span.option-head', h('b', item.title), h('small', `${item.count} 步`)), h('span.alg', tokens));
        if (item.focus) {
          el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') focus(item); });
          el.addEventListener('pointerleave', () => focus(null));
        }
        return el;
      })))));
  }

  async function analyse() {
    const id = ++job;
    try {
      const o = await solver.options(state());
      if (id !== job) return;
      drawNow(o);
      drawNext(o);
      lock(false);
    } catch (e) {
      if (id === job) fill(nextBox, h('p.notice.bad', e.message));
    }
  }

  // ---------- 走過的路 ----------

  function drawPath() {
    const list = segmentsOf(session.hist);
    const total = countMoves(session.moves);
    fill(path, block(`目前的路線：${total} 步`,
      list.length
        ? h('ol.path', list.map((s) => h('li', h('div', h('b', s.tag || '自己轉'), h('code', s.moves.join(' '))), h('small', `${s.count} 步`),
          s.to < session.hist.length ? h('button.btn.small', { type: 'button', onclick: () => { free.rewindTo(s.to); } }, '回到這裡') : h('span.here', '現在'))))
        : h('p.field-note', '還沒開始。可以自己轉，也可以點上面的「可能的下一步」試做。'),
      list.length ? h('div.actions',
        button('存成方案', () => { session.saveRoute(); }, { name: 'save' }),
        button('回到起點', () => free.restart(), { name: 'reset' })) : null));
    fill(routes, session.routes.length ? block('方案比較', h('ul.routes', session.routes.map((r, i) => h('li',
      h('div', h('b', `方案 ${String.fromCharCode(65 + (i % 26))}`), h('span', `${r.count} 步・${r.solved ? '已還原' : '還沒還原'}`), h('small', segmentsOf(r.hist).map((s) => `${s.tag || '自己轉'} ${s.count}`).join('、'))),
      h('button.btn.small', { type: 'button', onclick: () => free.jump(() => session.loadRoute(i)) }, '載入'),
      h('button.icon-btn', { type: 'button', 'aria-label': `刪除方案 ${String.fromCharCode(65 + (i % 26))}`, onclick: () => session.dropRoute(i) }, icon('close', 16)))))) : null);
  }

  // ---------- 試算完整解法 ----------

  let plansFor = null;
  async function calculate() {
    if (busyPlans) return;
    busyPlans = true;
    drawPlans();
    try {
      const target = state();
      const list = await solver.plans(target, { limit: 6, crossesPerColor: 12 });
      plansFor = { state: target, list };
    } catch (e) {
      plansFor = { state: state(), list: [], error: e.message };
    }
    busyPlans = false;
    drawPlans();
  }
  function drawPlans() {
    const fresh = plansFor && plansFor.state === state();
    fill(planBox, session.solved ? null : block('試算完整解法',
      h('p', '從目前的樣子開始，六種底色各試幾條 CFOP 路線，列出其中步數最少的 6 條。'),
      busyPlans ? h('p.field-note', '計算中…')
        : fresh ? (plansFor.error ? h('p.notice.bad', plansFor.error) : h('ol.plans', plansFor.list.map((p) => h('li',
          h('div', h('b', dot(p.color), `${COLOR_NAME[p.color]}十字，共 ${p.total} 步`), h('small', p.parts.map((x) => `${x.name} ${x.count}`).join('、'))),
          h('button.btn.small', { type: 'button', onclick: () => runPlan(p) }, '試做')))))
          : button('開始試算', calculate, { name: 'bulb' })));
  }
  async function runPlan(p) {
    for (const x of p.parts) if (!(await free.run(x.moves, x.name))) return;
  }

  // ---------- 畫面 ----------

  function draw() {
    lock(true);
    if (free.busy) { job++; dock.setHint(null); fill(now, h('p.lead', '正在打亂方塊…')); fill(nextBox); fill(planBox); drawPath(); return; }
    drawPath();
    drawPlans();
    clearTimeout(timer);
    if (free.running) return; // 連續轉動時先不分析，停下來再算
    timer = setTimeout(analyse, 60);
  }

  const el = h('div.page',
    pageHead('進階模擬', '同一題試不同的走法，看哪一條比較短。每一步都可以退回去重來。'),
    now, nextBox, path, routes, planBox,
    block('自己輸入一段', algInput((moves) => free.run(moves, '輸入的公式'))),
    block('換一題', kindPicker(), h('div.actions', button('打亂', () => free.scramble(), { name: 'shuffle' }), button('一步一步教我解', () => go('solve'), { name: 'steps' }))));

  const off = [session.on(draw), free.on(draw)];
  draw();
  return { el, title: '進階模擬', leave() { off.forEach((f) => f()); clearTimeout(timer); job++; stage.view.setMarks(); } };
}
