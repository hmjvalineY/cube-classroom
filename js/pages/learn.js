// 新手課：課程列表與單一課程。課文裡的每個示範都可以在 3D 方塊上播放，或自己照著轉。
import { applyAll } from '../core/cube.js';
import { describeMove } from '../core/describe.js';
import { h, icon, rich } from '../app/dom.js';
import { BASE, buildDemo } from '../app/demo.js';
import { backLink, block, button, movePad, pageHead } from '../app/parts.js';
import { save, settings, store } from '../app/store.js';
import { algView } from '../app/tokens.js';
import { LESSONS, LESSON_PARTS } from '../data/lessons.js';

const nextLesson = () => LESSONS.find((l) => !store.lessons[l.id]) || LESSONS[0];
const firstDemo = (lesson) => lesson.blocks.find((b) => b.t === 'demo');

export function learn(ctx, [id]) {
  const lesson = LESSONS.find((l) => l.id === id);
  return lesson ? lessonPage(ctx, lesson) : listPage(ctx);
}

// ---------- 列表 ----------

function listPage(ctx) {
  const { stage, dock, player, go } = ctx;
  const next = nextLesson();
  const done = LESSONS.filter((l) => store.lessons[l.id]).length;
  const demo = firstDemo(next) || firstDemo(LESSONS.find((l) => l.id === 'step2'));

  stage.attach(player);
  player.load({ ...buildDemo(demo), hint: () => ({ count: done ? '接下來' : '從這裡開始', title: next.title, text: next.brief }) });
  dock.showPlayer({ playLabel: '播放示範', endLabel: '打開這一課', endIcon: 'book', onEnd: () => go(`learn/${next.id}`), doneText: next.title });

  const badge = (l) => (store.lessons[l.id] ? h('span.badge.done', { 'aria-label': '已學會' }, icon('check', 18)) : h('span.badge', l.no ? String(l.no) : icon(l.part === 'speed' ? 'steps' : 'cube', 18)));
  const row = (l) => h('li', h('a.lesson-row', { href: `#/learn/${l.id}`, 'aria-current': l === next && done < LESSONS.length ? 'true' : null }, badge(l), h('span', h('b', l.title), h('small', l.brief))));
  const el = h('div.page',
    pageHead('新手課', done ? `已經學會 ${done} 課，共 ${LESSONS.length} 課。` : '從零開始，照順序學完就能自己還原任何一顆方塊。'),
    h('div.actions', button(done ? `繼續：${next.title}` : '開始第一課', () => go(`learn/${next.id}`), { kind: 'solid', name: 'book' })),
    LESSON_PARTS.map((p) => block(p.name, h('ol.lessons', LESSONS.filter((l) => l.part === p.id).map(row)))));
  return { el, title: '新手課', keepScroll: true, leave() {} };
}

// ---------- 單一課程 ----------

function lessonPage(ctx, lesson) {
  const { stage, dock, player, go, practice } = ctx;
  const index = LESSONS.indexOf(lesson);
  const after = LESSONS[index + 1];
  const cards = []; // 依出現順序的示範與活動：{ el, start(autoplay) }
  let active = null;

  stage.attach(player);

  function finish() {
    store.lessons[lesson.id] = true;
    save();
    go(after ? `learn/${after.id}` : 'learn');
  }
  const finishLabel = after ? '學會了，下一課' : '全部學完了';
  const name = lesson.no ? `第 ${lesson.no} 步　${lesson.title}` : lesson.title;
  /** 簡潔畫面的提示：這一課的第幾個示範、要看什麼 */
  const hintFor = (card, title, text) => () => ({ count: `${name}・${cards.indexOf(card) + 1} / ${cards.length}`, title, text });

  function mark(card) {
    active?.el.removeAttribute('aria-current');
    active = card;
    card.el.setAttribute('aria-current', 'true');
  }
  /** 換到某個示範；autoplay 為真就馬上播放 */
  function activate(card, autoplay = true) {
    mark(card);
    card.start(autoplay);
  }
  /** 主要按鈕在示範播完後要做的事：接下一個示範，或完成這一課 */
  function endOptions(card, doneText) {
    const following = cards[cards.indexOf(card) + 1];
    return {
      doneText,
      playLabel: '播放示範',
      endLabel: following ? '下一個示範' : finishLabel,
      endIcon: following ? 'next' : 'check',
      onEnd: () => {
        if (!following) { finish(); return; }
        activate(following);
        following.el.scrollIntoView({ block: 'nearest', behavior: stage.view.reducedMotion ? 'auto' : 'smooth' });
      },
    };
  }

  function demoCard(b) {
    const demo = buildDemo(b);
    const [step] = demo.steps;
    const has = step.parts.length > 0;
    const card = {
      el: h('article.demo', { tabindex: '-1' },
        h('div.demo-head', h('h3', b.title), h('button.btn.small', { type: 'button', onclick: (e) => { e.stopPropagation(); activate(card); } }, icon(has ? 'play' : 'view', 16), has ? '播放' : '看方塊')),
        h('p', rich(b.text)),
        has ? h('div.demo-alg', step.parts.map((p, i) => h('div', step.parts.length > 1 ? h('span.part-label', p.label) : null, algView(p.alg, applyAll(demo.start, step.parts.slice(0, i).flatMap((x) => x.moves)))))) : null),
      start(autoplay) {
        player.load({ ...demo, hint: hintFor(card, b.title, b.text) });
        dock.showPlayer(endOptions(card, '示範播完了，也可以自己轉一次'));
        stage.lookFrom(b.camera);
        if (autoplay && has) player.play();
      },
    };
    card.el.addEventListener('click', () => { if (active !== card) activate(card, false); });
    cards.push(card);
    return card.el;
  }

  // 轉法代號：按哪個就示範哪個，都從還原好的方塊開始，比較看得出動了哪一層
  function movesCard(b) {
    // 簡潔畫面沒有按鍵可以挑，改成照順序看過這幾個，再接下一個示範
    const main = b.set === 'main';
    const tour = main ? ['R', "R'", 'R2', 'L', 'U', 'D', 'F', 'B'] : ['M', 'E', 'S', 'r', 'u', 'f', 'x', 'y', 'z'];
    const about = main ? ['一個字母代表一個面', '加撇號是反方向轉，加 2 是轉兩下。'] : ['中層、雙層、整顆翻轉', '學 OLL 和 PLL 時才會用到，先看過就好。'];
    const showMove = (m, autoplay = true) => {
      const { title, hint } = describeMove(m);
      const then = tour[tour.indexOf(m) + 1], end = endOptions(card);
      player.load({ start: BASE, hint: hintFor(card, ...about), steps: [{ title, text: hint, parts: [{ label: title, moves: [m] }] }] });
      dock.showPlayer({
        doneText: `${title}：${hint}`, playLabel: '播放示範',
        get endLabel() { return !settings.simple ? '再轉一次' : then ? '下一個代號' : end.endLabel; },
        get endIcon() { return !settings.simple ? 'reset' : then ? 'next' : end.endIcon; },
        onEnd: () => (!settings.simple ? showMove(m) : then ? showMove(then) : end.onEnd()),
      });
      stage.lookFrom();
      if (autoplay) player.play();
    };
    const card = {
      el: h('div.demo.plain', movePad((m) => { mark(card); showMove(m); }, { main: b.set === 'main', more: b.set === 'more' })),
      start: (autoplay) => showMove(b.set === 'main' ? 'R' : 'M', autoplay),
    };
    cards.push(card);
    return card.el;
  }

  function quizCard(b) {
    const result = h('p.field-note', { role: 'status' });
    let wrong = 0;
    const begin = () => {
      const moves = [];
      while (moves.length < 6) {
        const m = 'RLUDFB'[Math.floor(Math.random() * 6)] + ['', "'", '2'][Math.floor(Math.random() * 3)];
        if (m[0] !== moves.at(-1)?.[0]) moves.push(m);
      }
      wrong = 0;
      result.textContent = '';
      player.load({ start: BASE, quiz: true, hint: hintFor(card, b.title, b.text), steps: [{ title: b.title, text: b.text, parts: [{ label: '照順序轉', moves }] }] });
      dock.showPlayer({ ...endOptions(card), doneText: '六個都轉出來了' });
      stage.lookFrom();
    };
    const off = player.on((reason) => {
      if (!player.script?.quiz) return;
      if (reason === 'wrong') wrong++;
      if (reason === 'finish') result.textContent = wrong ? `完成！轉錯 ${wrong} 次，可以再測一次。` : '完成！一次都沒轉錯。';
    });
    offs.push(off);
    const card = {
      el: h('article.demo', h('div.demo-head', h('h3', b.title), h('button.btn.small', { type: 'button', onclick: () => activate(card) }, icon('shuffle', 16), '開始')), h('p', b.text), result),
      start: begin,
    };
    cards.push(card);
    return card.el;
  }

  const offs = [];
  const render = {
    p: (b) => h('p', rich(b.text)),
    h: (b) => h('h2', b.text),
    tip: (b) => h('aside.tip', h('b', b.title), h('p', rich(b.text))),
    list: (b) => h(b.ordered ? 'ol.bullets' : 'ul.bullets', b.items.map((t) => h('li', rich(t)))),
    demo: demoCard,
    moves: movesCard,
    quiz: quizCard,
    practice: (b) => h('div.practice', h('p', b.text), button(b.label || '出一題練習', () => practice(b), { name: 'shuffle' })),
    link: (b) => h('p', h('a', { href: `#/${b.to}` }, b.label)),
  };

  const el = h('article.page.lesson',
    backLink('#/learn', '所有課程'),
    h('header.page-head', h('h1', name)),
    lesson.blocks.map((b) => render[b.t](b)),
    h('nav.pager', { 'aria-label': '前後課程' },
      index ? h('a.btn', { href: `#/learn/${LESSONS[index - 1].id}` }, icon('prev', 18), h('span', '上一課')) : h('span'),
      button(finishLabel, finish, { kind: 'solid', name: 'check' })));

  if (cards.length) activate(cards[0], false);
  else {
    // 沒有示範的課（例如 CFOP 介紹）就放一顆還原好的方塊
    player.load({ start: BASE, steps: [{ title: lesson.title, text: `${lesson.brief}。這一課是文字說明，按右上角的「完整」就能讀。`, parts: [] }] });
    dock.showPlayer({ endLabel: finishLabel, endIcon: 'check', onEnd: finish, doneText: lesson.title });
  }
  // 從簡潔畫面切回來時，捲到正在看的那個示範
  return { el, title: lesson.title, shown() { active?.el.scrollIntoView({ block: 'center' }); }, leave() { offs.forEach((f) => f()); stage.lookFrom(); } };
}

