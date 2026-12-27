// 公式庫：清單、單一公式（可換寫法、可標示學會）、隨機考自己。
import { applyAll, countMoves, parseAlg } from '../core/cube.js';
import { h, fill, icon, rich } from '../app/dom.js';
import { buildCase, caseView, sameLook } from '../app/demo.js';
import { backLink, button, pageHead, segment } from '../app/parts.js';
import { save, store } from '../app/store.js';
import { algView } from '../app/tokens.js';
import { isoThumb, ollThumb, pllThumb } from '../view/thumb.js';
import { BASICS, BASIC_GROUPS, PATTERNS } from '../data/basics.js';
import { F2L, F2L_GROUPS } from '../data/f2l.js';
import { OLL, OLL_GROUPS } from '../data/oll.js';
import { PLL, PLL_GROUPS } from '../data/pll.js';

const SETS = [
  { id: 'basic', name: '基本', list: BASICS, groups: BASIC_GROUPS, lead: '新手七步法只用到這裡的公式。先練熟右手公式，其他都是它的延伸。' },
  { id: 'f2l', name: 'F2L', list: F2L, groups: F2L_GROUPS, lead: '角塊和邊塊配成一組，一次放進前右的洞。先看懂基本四型，再看其他情況怎麼變成基本型。' },
  { id: 'oll', name: 'OLL', list: OLL, groups: OLL_GROUPS, lead: '讓頂面全部同色。小圖是從上往下看，黃色條代表那一側朝外的黃色。' },
  { id: 'pll', name: 'PLL', list: PLL, groups: PLL_GROUPS, lead: '把頂層的塊換到正確位置。小圖是從上往下看，箭頭是每一塊要去的地方。' },
  { id: 'pattern', name: '花樣', list: PATTERNS, groups: [{ id: 'pattern', name: '從完成狀態開始轉' }], lead: '從還原好的方塊轉出漂亮的圖案。想還原時，一直按「退一轉」就會回來。' },
];
const FILTERS = [{ value: 'core', name: '先學這些' }, { value: 'todo', name: '還沒學會' }, { value: 'all', name: '全部' }];
const remember = { set: 'basic', filter: {} }; // 切換分頁後回來時停在原本的地方

/** 英文和中文之間留一格 */
const spaced = (a, b) => (/[A-Za-z0-9]$/.test(a) ? `${a} ${b}` : a + b);
const keyOf = (e) => `${e.set}/${e.id}`;
const known = (e) => Boolean(store.learned[keyOf(e)]);
const label = (e) => (e.no ? `${e.set.toUpperCase()} ${e.no}` : e.set === 'pll' ? e.id : e.name);
const setKnown = (e, on) => { if (on) store.learned[keyOf(e)] = true; else delete store.learned[keyOf(e)]; save(); };

const thumbs = new Map();
function thumb(e, alg = e.alg) {
  const key = `${keyOf(e)} ${alg}`;
  if (!thumbs.has(key)) {
    const alt = `${label(e)} 的樣子`;
    const { start, grey, focus } = caseView(e, alg);
    let el;
    if (e.set === 'oll') el = ollThumb(start, alt);
    else if (e.set === 'pll') el = pllThumb(start, alt);
    else {
      // 從完成狀態開始做的（手法、花樣）畫做完的樣子，其餘畫題目的樣子
      const state = e.from === 'solved' ? applyAll(start, parseAlg(alg)) : start;
      const pair = new Set(focus);
      el = isoThumb(state, (id) => (grey?.(id) ? 'off' : pair.size && !pair.has(id) ? 'soft' : 'on'), alt);
    }
    thumbs.set(key, el);
  }
  return thumbs.get(key).cloneNode(true);
}

export function algs(ctx, [setId, id]) {
  const set = SETS.find((s) => s.id === setId) || SETS.find((s) => s.id === remember.set);
  remember.set = set.id;
  if (id === 'quiz') return drillPage(ctx, set);
  const entry = set.list.find((e) => String(e.id) === id);
  return entry ? casePage(ctx, set, entry) : listPage(ctx, set);
}

const hasCore = (set) => set.list.some((e) => e.core !== undefined);
const filterOf = (set) => (hasCore(set) ? remember.filter[set.id] || 'core' : 'all');
const visible = (set) => set.list.filter((e) => { const f = filterOf(set); return f === 'all' || (f === 'core' ? e.core : !known(e)); });

// ---------- 清單 ----------

function listPage(ctx, set) {
  const { stage, dock, player, go } = ctx;
  stage.attach(player);
  stage.lookFrom();
  const list = h('div');
  const summary = h('p.field-note');

  const load = () => {
    const first = visible(set)[0] || set.list[0];
    player.load({ ...buildCase(first), hint: () => ({ count: `公式庫・${set.name}`, title: first.name, text: first.look }) });
    dock.showPlayer({ playLabel: '播放示範', endLabel: '看這一條', endIcon: 'grid', onEnd: () => go(`algs/${keyOf(first)}`), doneText: first.name });
  };
  const card = (e) => h('a.case', { href: `#/algs/${keyOf(e)}`, class: known(e) ? 'known' : '' },
    thumb(e), h('b', label(e)), e.set === 'oll' ? h('small', e.name) : null, known(e) ? h('span.badge.done', { 'aria-label': '已學會' }, icon('check', 14)) : null);
  const row = (e) => h('a.alg-row', { href: `#/algs/${keyOf(e)}`, class: known(e) ? 'known' : '' },
    thumb(e), h('span', h('b', e.name), h('code', e.alg.replace(/[()]/g, ''))), known(e) ? h('span.badge.done', { 'aria-label': '已學會' }, icon('check', 14)) : null);

  function draw() {
    const show = visible(set);
    const learned = set.list.filter(known).length;
    summary.textContent = `共 ${set.list.length} 條，已學會 ${learned} 條${filterOf(set) === 'all' ? '' : `，目前列出 ${show.length} 條`}。`;
    const grid = set.id === 'oll' || set.id === 'pll' || set.id === 'f2l' || set.id === 'pattern';
    fill(list, show.length ? set.groups.map((g) => {
      const items = show.filter((e) => e.group === g.id);
      return items.length ? h('section.block', h('h2', g.name), g.note ? h('p.field-note', g.note) : null, h(`div.${grid ? 'cases' : 'alg-rows'}`, items.map(grid ? card : row))) : null;
    }) : h('p.notice', '這一組都學會了。'));
  }

  const el = h('div.page',
    pageHead('公式庫'),
    h('nav.tabs', { 'aria-label': '公式分類' }, SETS.map((s) => h('a', { href: `#/algs/${s.id}`, 'aria-current': s === set ? 'page' : null }, s.name))),
    h('p.lead', set.lead),
    hasCore(set) ? segment({ label: '顯示哪些', value: filterOf(set), options: FILTERS, onChange: (v) => { remember.filter[set.id] = v; draw(); load(); } }) : null,
    h('div.row', summary, ['oll', 'pll', 'f2l'].includes(set.id) ? button('隨機考我', () => go(`algs/${set.id}/quiz`), { kind: 'small', name: 'shuffle' }) : null),
    list);
  draw();
  load();
  return { el, title: `公式庫・${set.name}`, keepScroll: true, leave() {} };
}

// ---------- 單一公式 ----------

function casePage(ctx, set, entry) {
  const { stage, dock, player } = ctx;
  const group = set.groups.find((g) => g.id === entry.group);
  const all = visible(set).includes(entry) ? visible(set) : set.list;
  const at = all.indexOf(entry);
  const near = (d) => all[at + d];
  stage.attach(player);
  stage.lookFrom();

  const algsOf = [entry.alg, ...entry.alt];
  let pic = thumb(entry);
  const look = entry.look ? h('p', rich(entry.look)) : null;
  // 小圖和說明跟著寫法換，和 3D 方塊保持同一個角度
  const choose = (alg) => {
    const next = thumb(entry, alg);
    pic.replaceWith(next);
    pic = next;
    const same = sameLook(entry, alg);
    if (look) fill(look, rich(same ? entry.look : '這個寫法從另一個角度開始，照上面的小圖擺好再做。'));
    player.load({ ...buildCase(entry, alg), hint: () => ({ count: entry.no ? `${set.name} ${entry.no}` : group.name, title: entry.name, text: same ? entry.look : '這個寫法從另一個角度開始。' }) });
    dock.showPlayer({ doneText: set.id === 'pattern' ? `${entry.name}完成` : '做完了', playLabel: '播放示範', endLabel: '再看一次' });
  };

  const name = `alg-${entry.id}`;
  const choices = h('div.alg-choices', { role: 'radiogroup', 'aria-label': '選擇寫法' }, algsOf.map((alg, i) => h('label.alg-choice',
    h('input', { type: 'radio', name, checked: i === 0, onchange: () => choose(alg) }),
    h('span', h('small', `${i ? '其他寫法' : '建議寫法'}・${countMoves(parseAlg(alg))} 步${sameLook(entry, alg) ? '' : '・從另一個角度開始'}`), algView(alg, caseStart(entry, alg))))));

  const learned = h('button.btn.learned', { type: 'button', onclick: () => { setKnown(entry, !known(entry)); drawKnown(); } });
  const drawKnown = () => { learned.setAttribute('aria-pressed', String(known(entry))); fill(learned, icon('check', 18), h('span', known(entry) ? '已學會' : '標示為學會')); };
  drawKnown();

  const el = h('div.page',
    backLink(`#/algs/${set.id}`, spaced(set.name, '清單')),
    h('div.case-head', pic, h('div', h('h1', entry.no ? `${set.name} ${entry.no}` : entry.name), h('p.lead', entry.no && entry.name !== group.name ? `${group.name}・${entry.name}` : group.name))),
    look,
    entry.set === 'f2l' && group.note ? h('p', group.note) : null,
    choices,
    h('div.actions', learned),
    h('nav.pager', { 'aria-label': '前後公式' },
      near(-1) ? h('a.btn', { href: `#/algs/${keyOf(near(-1))}` }, icon('prev', 18), h('span', label(near(-1)))) : h('span'),
      near(1) ? h('a.btn', { href: `#/algs/${keyOf(near(1))}` }, h('span', label(near(1))), icon('next', 18)) : h('span')));
  choose(entry.alg);
  return { el, title: `${label(entry)}・公式庫`, leave() {} };
}

const caseStart = (entry, alg) => caseView(entry, alg).start;

// ---------- 隨機考我 ----------

function drillPage(ctx, set) {
  const { stage, dock, player } = ctx;
  stage.attach(player);
  stage.lookFrom();
  const pool = visible(set).length ? visible(set) : set.list;
  const body = h('div', { 'aria-live': 'polite' });
  let entry = null, right = 0, total = 0;

  function ask() {
    const others = pool.length > 1 ? pool.filter((e) => e !== entry) : pool;
    entry = others[Math.floor(Math.random() * others.length)];
    player.load({ ...buildCase(entry), secret: true });
    dock.showPlayer({ doneText: entry.name, endLabel: '下一題', endIcon: 'next', onEnd: ask });
    draw();
  }
  function answer(ok) {
    total++;
    if (ok) right++;
    setKnown(entry, ok);
    ask();
  }
  function draw() {
    const secret = player.script?.secret;
    fill(body, secret
      ? [h('p', '看方塊是哪一種情況，想好公式就直接轉，或按「看答案」。'), h('p.field-note', total ? `已作答 ${total} 題，會的有 ${right} 題。` : `從 ${pool.length} 條裡隨機出題。`)]
      : [h('div.case-head', thumb(entry), h('div', h('h2', entry.no ? `${set.name} ${entry.no}` : entry.name), h('p.lead', entry.name))),
        h('div.demo-alg', algView(entry.alg, caseStart(entry, entry.alg))),
        h('p', '剛才想得出來嗎？'),
        h('div.actions', button('會', () => answer(true), { name: 'check' }), button('還不熟', () => answer(false), { name: 'repeat' }))]);
  }
  const off = player.on((reason) => {
    if (reason === 'reveal') draw();
    if (reason === 'finish' && player.script.secret) player.reveal();
  });
  const el = h('div.page', backLink(`#/algs/${set.id}`, spaced(set.name, '清單')), pageHead(`${set.name} 隨機考`), body);
  ask();
  return { el, title: `${set.name} 隨機考`, leave: off };
}

