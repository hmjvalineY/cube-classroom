// 實際操作測試：用無視窗瀏覽器打開網頁，像真人一樣拖曳、點選、按鍵盤。
//   node tests/browser/e2e.mjs            全部
//   node tests/browser/e2e.mjs drag solve 只跑名稱符合的
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { cp } from 'node:fs/promises'; // 同步版的 cpSync 在 Windows 遇到中文路徑會當掉
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { buildSW } from '../../tools/build-sw.mjs';
import { ROOT } from '../../tools/serve.mjs';
import { FACELETS, SOLVED, applyAll, colorOf, isSolved, parseAlg, sameState } from '../../js/core/cube.js';
import { randomState } from '../../js/core/cubie.js';
import { LESSONS } from '../../js/data/lessons.js';
import { check, report, seeded } from '../util.mjs';
import { launch, sleep } from './driver.mjs';

const C = 'window.cubeClassroom';
const ready = `!!${C}`;

/** 在複本上改檔案，不動到專案 */
async function copyProject() {
  const root = mkdtempSync(path.join(tmpdir(), 'cube-update-'));
  for (const f of ['index.html', 'manifest.webmanifest', 'css', 'js', 'icons']) await cp(path.join(ROOT, f), path.join(root, f), { recursive: true });
  return { root, ...await buildSW({ root }) };
}

/** 開一頁；route 是 # 後面的路徑，at 是網頁放在哪裡，setup 是打開網頁前要先做的事 */
async function open(browser, route = 'play', { at = './', setup, ...opt } = {}) {
  const page = await browser.newPage(opt);
  await setup?.(page);
  await page.goto(`${at}#/${route}`);
  await page.until(ready);
  page.state = async () => Uint8Array.from(await page.eval(`Array.from(${C}.session.state)`));
  page.moves = () => page.eval(`${C}.session.moves`);
  page.go = async (r) => { await page.eval(`location.hash = '#/${r}'`); await page.until(`location.hash === '#/${r}'`); await sleep(30); };
  page.idle = () => page.until(`!${C}.stage.view.busy && !${C}.free.busy && !${C}.free.running`, 15000);
  /** 某張貼紙在螢幕上的中心座標 */
  page.spot = (i) => {
    const f = FACELETS[i];
    return page.eval(`(() => { const v = ${C}.stage.view, r = v.canvas.getBoundingClientRect(), p = v.project(${JSON.stringify(f.pos.map((x, k) => x + f.n[k] * 0.5))}); return [r.left + p[0], r.top + p[1]]; })()`);
  };
  page.swipe = async (from, to, touch = false) => {
    const [a, b] = [await page.spot(from), await page.spot(to)];
    await (touch ? page.touchDrag(...a, ...b) : page.drag(...a, ...b));
    await page.idle();
  };
  /** 直接換成指定的題目 */
  page.setProblem = (state, scramble = null) => page.eval(`${C}.session.begin(Uint8Array.from(${JSON.stringify(Array.from(state))}), ${JSON.stringify(scramble)}); ${C}.stage.setState(${C}.session.state); 1`);
  /** 直接換到某個視角，等畫面跟上再繼續 */
  page.camera = async (yaw, pitch) => { await page.eval(`${C}.stage.view.moveCamera(${yaw}, ${pitch}, 1, 0)`); await page.until(`!${C}.stage.view.camera`); await page.settle(); };
  /** 等舞台量到新的大小、畫好 */
  page.settle = () => page.eval('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
  /** 換螢幕大小；瀏覽器會晚一點才更新 dvh */
  page.resize = async (w, h) => { await page.viewport(w, h, 1, w < 1000); await page.until(`document.getElementById('app').offsetHeight === innerHeight`); await page.settle(); };
  page.text = (selector) => page.eval(`document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`);
  page.clean = (name) => check(`${name}：主控台沒有錯誤`, page.problems.length === 0, page.problems.join(' / '));
  return page;
}
const [F, R, U, B] = [18, 9, 0, 45];

const tests = {
  // ---------- 直接拖曳方塊 ----------
  async drag(browser) {
    const page = await open(browser);
    const cases = [
      [F + 8, F + 2, 'R', '前面右排往上'], [F + 2, F + 8, "R'", '前面右排往下'], [F + 2, F + 0, 'U', '前面上排往左'], [F + 6, F + 8, 'D', '前面下排往右'],
      [F + 0, F + 6, 'L', '前面左排往下'], [F + 1, F + 7, 'M', '前面中排往下'], [F + 3, F + 5, 'E', '前面橫中排往右'],
      [R + 0, R + 6, 'F', '右面左排往下'], [R + 8, R + 2, 'B', '右面右排往上'], [R + 0, R + 2, "U'", '右面上排往右'],
      [U + 8, U + 2, 'R', '上面右排往後'], [U + 6, U + 8, 'F', '上面前排往右'], [U + 3, U + 5, 'S', '上面中排往右'],
    ];
    for (const [from, to, want, name] of cases) {
      await page.setProblem(SOLVED);
      await page.swipe(from, to);
      const got = (await page.moves()).join(' ');
      check(`拖曳${name}`, got === want, `應為 ${want}，得到 ${got || '沒有轉動'}`);
      check(`拖曳${name}後狀態正確`, sameState(await page.state(), applyAll(SOLVED, [want])));
    }
    // 小於半圈的拖曳要彈回原位
    await page.setProblem(SOLVED);
    const a = await page.spot(F + 5), b = await page.spot(F + 2);
    const part = [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55];
    await page.dragPath([a, ...Array.from({ length: 12 }, (_, i) => [a[0] + ((part[0] - a[0]) * (i + 1)) / 12, a[1] + ((part[1] - a[1]) * (i + 1)) / 12]), part, part, part], 40);
    await page.idle();
    check('拖一點點就放開會彈回去', (await page.moves()).length === 0);
    // 空白處換視角
    const yaw = await page.eval(`${C}.stage.view.yaw`);
    const box = await page.eval(`(() => { const r = document.getElementById('cube').getBoundingClientRect(); return [r.right - 40, r.top + r.height / 2]; })()`);
    await page.drag(box[0], box[1], box[0] - 120, box[1]);
    check('拖曳空白處會換視角', Math.abs(await page.eval(`${C}.stage.view.yaw`) - yaw) > 0.5);
    check('換視角不會轉動方塊', (await page.moves()).length === 0);
    // 轉到背面後，拖曳方向仍然正確
    await page.camera(Math.PI + 0.62, 0.5);
    await page.swipe(B + 0, B + 2);
    check('從背面拖曳上排', (await page.moves()).join(' ') === "U'", (await page.moves()).join(' '));
    await page.eval(`document.querySelector('.tool[aria-label="視角歸位"]').click()`);
    await page.until(`!${C}.stage.view.viewMoved`);
    // 右鍵、Shift 拖曳是換視角
    await page.setProblem(SOLVED);
    const [x, y] = await page.spot(F + 4);
    await page.mouse('mousePressed', x, y, { button: 'right', buttons: 2 });
    for (let i = 1; i <= 8; i++) await page.mouse('mouseMoved', x + i * 12, y, { button: 'right', buttons: 2 });
    await page.mouse('mouseReleased', x + 96, y, { button: 'right', buttons: 0 });
    check('右鍵拖曳只換視角', (await page.moves()).length === 0 && await page.eval(`${C}.stage.view.viewMoved`));
    page.clean('拖曳');
  },

  // ---------- 手機觸控 ----------
  async touch(browser) {
    const page = await open(browser, 'play', { width: 390, height: 844, dpr: 2, mobile: true });
    for (const [from, to, want] of [[F + 8, F + 2, 'R'], [F + 2, F + 0, 'U'], [R + 0, R + 6, 'F'], [U + 2, U + 8, "R'"]]) {
      await page.setProblem(SOLVED);
      await page.swipe(from, to, true);
      check(`觸控拖曳 ${want}`, (await page.moves()).join(' ') === want, (await page.moves()).join(' '));
    }
    await page.setProblem(SOLVED);
    const [x, y] = await page.spot(F + 4);
    const two = (type, gap) => page.call('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x - gap, y, id: 0 }, { x: x + gap, y, id: 1 }] });
    await two('touchStart', 40);
    for (let g = 40; g <= 60; g += 4) { await two('touchMove', g); await sleep(12); }
    await two('touchEnd');
    check('兩指張開會放大', await page.eval(`${C}.stage.view.zoom`) > 1.2, String(await page.eval(`${C}.stage.view.zoom`)));
    check('兩指操作不會轉動方塊', (await page.moves()).length === 0);
    // 快速一撥也算一次轉動
    await page.camera(0.62, 0.5);
    const a = await page.spot(F + 8), b = await page.spot(F + 5);
    await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a[0], y: a[1] }] });
    for (let i = 1; i <= 4; i++) { await page.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a[0] + ((b[0] - a[0]) * i * 0.8) / 4, y: a[1] + ((b[1] - a[1]) * i * 0.8) / 4 }] }); await sleep(8); }
    await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.idle();
    check('快速一撥也會轉', (await page.moves()).join(' ') === 'R', (await page.moves()).join(' '));
    page.clean('觸控');
  },

  // ---------- 出題與計時 ----------
  async scramble(browser) {
    const page = await open(browser);
    await page.tap('#dock .main');
    await page.until(`${C}.free.busy`);
    await page.idle();
    const s = await page.eval(`({ ...${C}.session.scramble, shown: ${C}.stage.view.state.join() })`);
    const state = await page.state();
    check('打亂步驟可以轉出同一題', sameState(applyAll(SOLVED, s.moves), state));
    check('畫面上的方塊和題目一致', s.shown === state.join());
    check('打亂步驟顯示在頁面上', (await page.text('.scramble')).replace(/\s/g, '') === s.moves.join(''));
    check('等第一轉才計時', await page.eval(`${C}.timer.phase`) === 'ready');
    await page.swipe(F + 8, F + 2);
    check('轉第一下就開始計時', await page.eval(`${C}.timer.phase`) === 'running');
    await page.tap('.ctl[aria-label="復原一轉"]');
    await page.idle();
    check('可以復原', sameState(await page.state(), state));
    await page.eval(`(async () => { const { solver } = await import('/js/solver/client.js'); const sol = await solver.solve(${C}.session.state, 'shortest'); await ${C}.free.run(sol.steps.flatMap((x) => x.parts.flatMap((p) => p.moves))); })()`);
    check('還原後停止計時', await page.eval(`${C}.timer.phase`) === 'done');
    check('有顯示還原訊息', (await page.text('.toast')).startsWith('還原了'));
    const saved = await page.eval(`new Promise((r) => setTimeout(() => r(JSON.parse(localStorage.getItem('cube-classroom:v1')).times.length), 350))`);
    check('成績有存起來', saved === 1, String(saved));
    // 每種題型都出得來，而且真的是那一種
    for (const kind of ['easy', 'corners', 'middle', 'lastLayer', 'yellowFace', 'permute', 'edgesOnly']) {
      await page.eval(`(() => { const s = document.querySelector('.kind select'); s.value = '${kind}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      await page.tap('#dock .main');
      await page.until(`${C}.free.busy`);
      await page.idle();
      const got = await page.eval(`${C}.session.scramble`);
      check(`題型 ${kind}`, got.kind === kind && !isSolved(await page.state()));
    }
    page.clean('出題');
  },

  // ---------- 一步步解 ----------
  async solve(browser) {
    const page = await open(browser);
    const rng = seeded(11);
    await page.setProblem(randomState('full', rng));
    await page.go('solve');
    await page.until(`!!document.querySelector('.step-card') && ${C}.dock.mode === 'player'`);
    await page.until(`[...document.querySelectorAll('.seg small')].every((x) => x.textContent)`);
    // 用真的滑鼠照著箭頭轉，一路做到第 6 步（多數是整顆翻轉與單面轉）
    const swipes = { R: [F + 8, F + 2], "R'": [F + 2, F + 8], U: [F + 2, F + 0], "U'": [F + 0, F + 2], F: [U + 6, U + 8], "F'": [U + 8, U + 6], L: [F + 0, F + 6], "L'": [F + 6, F + 0], D: [F + 6, F + 8], "D'": [F + 8, F + 6], B: [R + 8, R + 2], "B'": [R + 2, R + 8] };
    let turned = 0;
    for (let guard = 0; guard < 40 && turned < 10; guard++) {
      const now = await page.eval(`({ s: ${C}.player.s, m: ${C}.player.m, e: ${C}.player.expected, end: ${C}.player.atStepEnd })`);
      if (now.end) { await page.tap('#dock .main'); continue; }
      if ('xyz'.includes(now.e[0])) { await page.eval(`${C}.player.forward()`); continue; }
      const twice = now.e[1] === '2';
      const path = swipes[twice ? now.e[0] : now.e];
      await page.swipe(...path);
      if (twice) { check('兩段式轉半圈會先等第二下', await page.eval(`${C}.player.m`) === now.m); await page.swipe(...path); }
      const after = await page.eval(`({ s: ${C}.player.s, m: ${C}.player.m })`);
      check(`照箭頭轉 ${now.e} 會前進`, after.s > now.s || after.m === now.m + 1, JSON.stringify({ now, after }));
      turned++;
    }
    check('用拖曳照著做了 10 轉', turned === 10, String(turned));
    check('方塊顯示和播放器一致', await page.eval(`${C}.stage.view.state.join() === ${C}.player.state.join()`));

    // 轉錯會退回來
    await page.eval(`(() => { const p = ${C}.player; while (p.atStepEnd || 'xyz'.includes(p.expected[0])) { if (p.atStepEnd) p.goto(p.s + 1, 0); else p.goto(p.s, p.m + 1); } })()`);
    const before = await page.eval(`({ m: ${C}.player.m, e: ${C}.player.expected, st: ${C}.stage.view.state.join() })`);
    const wrong = before.e[0] === 'R' ? 'L' : 'R';
    await page.swipe(...swipes[wrong]);
    check('轉錯會說明', (await page.text('.toast')).includes(`你轉的是 ${wrong}`), await page.text('.toast'));
    await page.until(`!${C}.player.bouncing`);
    check('轉錯會自動轉回來', await page.eval(`${C}.stage.view.state.join()`) === before.st && await page.eval(`${C}.player.m`) === before.m);

    // 切到別頁再回來，接續原本的進度
    const at = await page.eval(`({ s: ${C}.player.s, m: ${C}.player.m, st: ${C}.player.state.join() })`);
    await page.go('play');
    check('進度會帶到自由轉', (await page.state()).join() === at.st);
    await page.go('solve');
    await page.until(`!!document.querySelector('.step-card')`);
    check('回來後接續同一步', JSON.stringify(await page.eval(`({ s: ${C}.player.s, m: ${C}.player.m, st: ${C}.player.state.join() })`)) === JSON.stringify(at));

    // 一直按「跳到下一步」走到最後
    for (const method of ['beginner', 'cfop', 'shortest']) {
      await page.eval(`document.querySelector('.seg input[value=${method}]').click()`);
      await page.until(`${C}.player.script && document.querySelector('.seg input[value=${method}]')?.checked`);
      await sleep(method === 'shortest' ? 1400 : 200);
      await page.until(`(() => { const p = ${C}.player; if (!p.script) return false; if (p.finished) return true; document.querySelector('.ctl[aria-label="跳到下一步"]').click(); return p.finished; })()`, 6000);
      check(`${method} 做到最後會還原`, await page.eval(`(async () => { const { isSolved } = await import('/js/core/cube.js'); return isSolved(${C}.player.state) && isSolved(${C}.stage.view.state); })()`));
      check(`${method} 顯示完成`, (await page.text('.step-card h2')) === '方塊還原了');
      if (method !== 'shortest') { // 回到開頭，換下一種解法
        await page.eval(`[...document.querySelectorAll('.solve .btn')].find((b) => b.textContent === '回到這一題的開頭').click()`);
      }
    }
    // 主要按鈕變成再出一題
    await page.tap('#dock .main');
    await page.until(`${C}.free.busy`);
    await page.until(`!!document.querySelector('.step-card') && ${C}.dock.mode === 'player' && !${C}.player.finished`, 9000);
    check('再出一題後直接有新解法', await page.eval(`${C}.player.s === 0 && ${C}.player.script.steps.length > 0`));
    page.clean('一步步解');
  },

  // ---------- 播放動畫 ----------
  async playback(browser) {
    const page = await open(browser, 'algs/basic/sune');
    await page.eval(`(async () => { const { setSetting } = await import('/js/app/store.js'); setSetting('speed', 3); })()`);
    await page.tap('#dock .main');
    await page.until(`${C}.player.playing`);
    check('播放時按鈕變成暫停', (await page.text('#dock .main')) === '暫停');
    await page.until(`${C}.player.m >= 2`);
    await page.tap('#dock .main');
    check('可以暫停', !(await page.eval(`${C}.player.playing`)));
    await page.idle();
    const m = await page.eval(`${C}.player.m`);
    await sleep(300);
    check('暫停後不會繼續跑', await page.eval(`${C}.player.m`) === m);
    await page.tap('.ctl[aria-label="退一轉"]');
    await page.idle();
    check('退一轉', await page.eval(`${C}.player.m`) === m - 1);
    await page.tap('#dock .main');
    await page.until(`${C}.player.finished && !${C}.stage.view.busy`, 6000);
    check('播完會還原', await page.eval(`(async () => (await import('/js/core/cube.js')).isSolved(${C}.stage.view.state))()`));
    // 連按下一轉、點代號跳步，狀態都要一致
    await page.eval(`${C}.player.goto(0, 0)`);
    for (let i = 0; i < 5; i++) page.eval(`document.querySelector('.ctl[aria-label="進一轉"]').click()`);
    await sleep(400);
    await page.idle();
    check('連點進一轉不會亂掉', await page.eval(`${C}.player.m === 5 && ${C}.stage.view.state.join() === ${C}.player.state.join()`), await page.eval(`String(${C}.player.m)`));
    await page.eval(`document.querySelectorAll('.dock-strip .token')[2].click()`);
    check('點代號可以跳到那一轉', await page.eval(`${C}.player.m === 3 && ${C}.stage.view.state.join() === ${C}.player.state.join()`));
    // 動畫轉到一半換頁
    page.eval(`${C}.player.play()`);
    await sleep(200);
    await page.go('algs/basic/t');
    await sleep(300);
    check('播放中換頁不會影響新的一頁', await page.eval(`${C}.player.m === 0 && !${C}.player.playing && ${C}.stage.view.state.join() === ${C}.player.state.join()`));
    page.clean('播放');
  },

  // ---------- 新手課 ----------
  async learn(browser) {
    const page = await open(browser, 'learn');
    check('課程列表', await page.eval(`document.querySelectorAll('.lesson-row').length`) === LESSONS.length);
    for (const lesson of LESSONS) {
      await page.go(`learn/${lesson.id}`);
      const demos = lesson.blocks.filter((b) => ['demo', 'moves', 'quiz'].includes(b.t)).length;
      const n = await page.eval(`document.querySelectorAll('.demo').length`);
      check(`${lesson.title}：示範都有顯示`, n === demos, `${n} / ${demos}`);
      const bad = await page.eval(`(() => {
        const out = [];
        for (const b of document.querySelectorAll('.demo .btn')) {
          b.click();
          const p = ${C}.player;
          if (!p.script) { out.push('沒有載入：' + b.textContent); continue; }
          p.pause();
          if (!p.script.quiz) p.nextStep();
          if (${C}.stage.view.state.join() !== p.state.join()) out.push('狀態不一致');
        }
        return out;
      })()`);
      check(`${lesson.title}：每個示範都能播放`, bad.length === 0, bad.join('、'));
    }
    // 轉法按鍵與小測驗
    await page.go('learn/notation');
    await page.eval(`[...document.querySelectorAll('.pad .token')].find((t) => t.textContent === "F'").click()`);
    await page.until(`${C}.player.finished && !${C}.stage.view.busy`);
    check('按代號會示範那一轉', sameState(Uint8Array.from(await page.eval(`Array.from(${C}.stage.view.state)`)), applyAll(applyAll(SOLVED, ['z2']), ["F'"])));
    await page.eval(`[...document.querySelectorAll('.demo .btn')].find((b) => b.textContent === '開始').click()`);
    for (let i = 0; i < 6; i++) {
      const e = await page.eval(`${C}.player.expected`);
      for (let k = 0; k < (e[1] === '2' ? 2 : 1); k++) { await page.key(e[0], { shift: e[1] === "'" }); await page.until(`!${C}.player.typing && !${C}.stage.view.busy`); }
    }
    check('小測驗用鍵盤全部轉對', (await page.text('.demo .field-note')).includes('一次都沒轉錯') || await page.eval(`[...document.querySelectorAll('.demo .field-note')].some((x) => x.textContent.includes('一次都沒轉錯'))`));
    // 完成一課
    await page.eval(`document.querySelector('.pager button').click()`);
    await page.until(`location.hash === '#/learn/step1'`);
    await page.go('learn');
    check('完成的課有打勾', await page.eval(`document.querySelectorAll('.lesson-row .badge.done').length`) === 1);
    // 從課程跳去練習
    await page.go('learn/step5');
    await page.eval(`document.querySelector('.practice .btn').click()`);
    await page.until(`location.hash === '#/solve' && !!document.querySelector('.step-card') && ${C}.dock.mode === 'player'`, 9000);
    check('練習題從對應的步驟開始', await page.eval(`${C}.player.step.stage`) === 4, String(await page.eval(`${C}.player.step.stage`)));
    page.clean('新手課');
  },

  // ---------- 公式庫 ----------
  async algs(browser) {
    const page = await open(browser, 'algs/oll');
    const bad = await page.eval(`(async () => {
      const { isSolved } = await import('/js/core/cube.js');
      const out = [], wait = () => new Promise((r) => setTimeout(r, 0));
      const show = async (h) => { location.hash = h; for (let i = 0; i < 40 && document.title === last; i++) await wait(); last = document.title; };
      let last = document.title, total = 0;
      for (const set of ['basic', 'f2l', 'oll', 'pll', 'pattern']) {
        await show('#/algs/' + set);
        const all = document.querySelector('.seg input[value=all]');
        all?.click();
        const links = [...document.querySelectorAll('.case, .alg-row')].map((a) => a.getAttribute('href'));
        for (const link of links) {
          await show(link);
          const p = ${C}.player;
          total++;
          for (const radio of document.querySelectorAll('.alg-choice input')) {
            radio.click();
            const from = p.state;
            p.nextStep();
            const fromSolved = set === 'pattern' || (set === 'basic' && isSolved(from));
            if (!fromSolved && !isSolved(p.state)) out.push(link + ' 做完沒有還原');
            if (isSolved(from) && isSolved(p.state)) out.push(link + ' 沒有變化');
          }
        }
      }
      return { out, total };
    })()`);
    check('公式庫每一條都能打開並播到完成', bad.out.length === 0 && bad.total === 57 + 21 + 41 + 11 + 11, `${bad.total} 條；${bad.out.slice(0, 5).join('、')}`);
    // 換成從另一個角度開始的寫法：小圖和說明要跟著換，換回來就還原
    await page.go('algs/pll/Ja');
    const head = `document.querySelector('.case-head .thumb').outerHTML + document.querySelector('.case-head + p').textContent`;
    const main = await page.eval(head);
    check('公式庫會標示起始角度不同的寫法', await page.eval(`[...document.querySelectorAll('.alg-choice small')].map((x) => x.textContent.includes('另一個角度')).join()`) === 'false,true');
    await page.eval(`document.querySelectorAll('.alg-choice input')[1].click()`);
    const other = await page.eval(head);
    check('小圖和說明跟著寫法換', other !== main && other.includes('從另一個角度開始') && !main.includes('從另一個角度開始'));
    await page.eval(`document.querySelectorAll('.alg-choice input')[0].click()`);
    check('換回建議寫法就還原', await page.eval(head) === main);
    // 標示學會、篩選
    await page.go('algs/pll/T');
    await page.tap('.learned');
    await page.go('algs/pll');
    await page.eval(`document.querySelector('.seg input[value=todo]').click()`);
    check('學會的不會出現在「還沒學會」', await page.eval(`document.querySelectorAll('.case').length`) === 20);
    // 隨機考
    await page.go('algs/oll/quiz');
    const hidden = await page.eval(`getComputedStyle(document.querySelector('.dock-strip .token')).color`);
    check('考試時公式是遮住的', hidden === 'rgba(0, 0, 0, 0)', hidden);
    check('考試時面板不會洩漏答案', !/OLL \d/.test(await page.text('#panel')));
    await page.tap('#dock .main');
    check('看答案', /OLL \d+/.test(await page.text('#panel')));
    await page.eval(`[...document.querySelectorAll('#panel .btn')].find((b) => b.textContent === '會').click()`);
    check('作答後換下一題', await page.eval(`${C}.player.script.secret === true`));
    page.clean('公式庫');
  },

  // ---------- 進階模擬 ----------
  async lab(browser) {
    const page = await open(browser);
    await page.setProblem(randomState('full', seeded(5)));
    await page.go('lab');
    await page.until(`!!document.querySelector('.option')`);
    check('列出六種顏色的十字步數', await page.eval(`[...document.querySelectorAll('.cross-chip b')].filter((b) => Number(b.textContent) >= 1 && Number(b.textContent) <= 8).length`) === 6);
    await page.eval(`(async () => { const { setSetting } = await import('/js/app/store.js'); setSetting('speed', 3); })()`);
    // 一路點第一個建議，應該能走到還原
    let clicks = 0;
    for (; clicks < 14; clicks++) {
      if (isSolved(await page.state())) break;
      await page.until(`!!document.querySelector('.option') && !document.querySelector('[inert] .option')`, 6000);
      await page.eval(`document.querySelector('.option').click()`);
      await page.until(`${C}.free.running`, 2000).catch(() => {});
      await page.idle();
    }
    check('照建議一路做可以還原', isSolved(await page.state()), `點了 ${clicks} 次`);
    const names = await page.eval(`[...document.querySelectorAll('.path b')].map((b) => b.textContent)`);
    check('路線有分段名稱', names.length >= 5 && names[0] === '十字', names.join('、'));
    await page.eval(`[...document.querySelectorAll('#panel .btn')].find((b) => b.textContent === '存成方案').click()`);
    check('方案存起來了', (await page.text('.routes')).includes('已還原'));
    // 退回第一段，改走別條
    await page.eval(`document.querySelector('.path .btn').click()`);
    await sleep(50);
    check('可以退回前面的段落', await page.eval(`document.querySelectorAll('.path li').length`) === 1);
    await page.until(`!!document.querySelector('.option') && !document.querySelector('[inert] .option')`);
    // 試算完整解法，再照最好的那組走
    await page.eval(`${C}.free.restart()`);
    await page.eval(`[...document.querySelectorAll('#panel .btn')].find((b) => b.textContent === '開始試算').click()`);
    await page.until(`document.querySelectorAll('.plans li').length > 0`, 9000);
    const totals = await page.eval(`[...document.querySelectorAll('.plans b')].map((b) => Number(b.textContent.match(/共 (\\d+)/)[1]))`);
    check('試算結果由少到多', totals.length === 6 && totals.every((t, i) => !i || t >= totals[i - 1]), totals.join());
    await page.eval(`document.querySelector('.plans .btn').click()`);
    await page.until(`${C}.free.running`);
    await page.until(`${C}.session.solved && !${C}.free.running`, 15000);
    check('照試算的解法走會還原，步數也對', await page.eval(`(async () => { const { countMoves } = await import('/js/core/cube.js'); return countMoves(${C}.session.moves); })()`) === totals[0]);
    await page.eval(`document.querySelector('.routes .btn').click()`);
    check('可以載入存過的方案', isSolved(await page.state()));
    page.clean('進階模擬');
  },

  // ---------- 輸入手上的方塊 ----------
  async paint(browser) {
    const page = await open(browser, 'play', { width: 390, height: 844, dpr: 2, mobile: true });
    const state = randomState('full', seeded(77));
    const colors = Array.from(state, colorOf);
    await page.eval(`[...document.querySelectorAll('.choice')][1].click()`);
    await page.until(`!!document.querySelector('.paint-grid')`);
    const fillAll = (list) => page.eval(`((colors) => {
      const order = [2, 1, 5, 4, 0, 3], brushes = [0, 3, 2, 5, 1, 4];
      order.forEach((f, tab) => {
        document.querySelectorAll('.paint-tab')[tab].click();
        for (let k = 0; k < 9; k++) if (k !== 4) {
          document.querySelectorAll('.paint-color')[brushes.indexOf(colors[f * 9 + k])].click();
          document.querySelectorAll('.paint-cell')[k].click();
        }
      });
    })(${JSON.stringify(list)})`);
    // 故意填錯兩格（交換兩個不同顏色）
    const wrong = [...colors];
    const i = 20, j = [0, 1, 2, 3].find((k) => wrong[k] !== wrong[i]);
    [wrong[i], wrong[j]] = [wrong[j], wrong[i]];
    await fillAll(wrong);
    await page.eval(`document.querySelector('.sheet-actions .solid').click()`);
    check('填錯會說明哪裡有問題', (await page.text('.paint-message')).length > 5, await page.text('.paint-message'));
    // 清掉重填
    await page.eval(`[...document.querySelectorAll('.sheet-actions .btn')].find((b) => b.textContent === '全部清掉').click()`);
    await fillAll(colors);
    check('全部填完才會出現「檢查並開始解」', (await page.text('.sheet-actions .solid')) === '檢查並開始解');
    await page.tap('.sheet-actions .solid');
    await page.until(`location.hash === '#/solve' && !!document.querySelector('.step-card')`);
    check('填進去的方塊和題目一致', sameState(Uint8Array.from(await page.eval(`Array.from(${C}.player.script.start)`)), state));
    page.clean('輸入方塊');
  },

  // ---------- 鍵盤、公式輸入、設定 ----------
  async controls(browser) {
    const page = await open(browser);
    for (const k of ['r', 'u', 'f']) { await page.key(k); await page.idle(); }
    await page.key('R', { shift: true });
    await page.idle();
    check('鍵盤轉動', (await page.moves()).join(' ') === "R U F R'", (await page.moves()).join(' '));
    await page.key('z', { ctrl: true });
    await page.idle();
    check('Ctrl+Z 復原', (await page.moves()).join(' ') === 'R U F');
    await page.key('ArrowLeft');
    await page.idle();
    await page.key('ArrowRight');
    await page.idle();
    check('方向鍵復原與重做', (await page.moves()).join(' ') === 'R U F');
    // 輸入公式
    await page.setProblem(SOLVED);
    const type = async (text) => { await page.eval(`(() => { const i = document.querySelector('.alg-form input'); i.focus(); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`); };
    await type("(R U R' U')6");
    check('輸入公式時顯示步數', (await page.text('.alg-form .field-note')) === '共 24 步');
    await type('R U Q');
    check('看不懂的公式會說明', (await page.text('.alg-form .field-note')).includes('Q'));
    await type("[R, U] F2");
    await page.eval(`document.querySelector('.alg-form').requestSubmit()`);
    await page.until(`${C}.free.running`);
    await page.idle();
    check('執行輸入的公式', sameState(await page.state(), applyAll(SOLVED, parseAlg("R U R' U' F2"))));
    // 在輸入框打字不會轉到方塊
    const n = (await page.moves()).length;
    await page.eval(`document.querySelector('.alg-form input').focus()`);
    await page.key('r');
    await sleep(100);
    check('在輸入框打字不會轉到方塊', (await page.moves()).length === n);
    // 設定
    await page.eval(`document.querySelector('#nav button[aria-label=設定]').click()`);
    await page.until(`!!document.querySelector('dialog[open]')`);
    await page.eval(`document.querySelector('dialog input[value=dark]').click()`);
    check('切換深色', await page.eval(`document.documentElement.dataset.theme`) === 'dark');
    const labels = await page.eval(`document.querySelectorAll('.face-label.show').length`);
    await page.eval(`[...document.querySelectorAll('dialog .switch')].find((x) => x.textContent.includes('代號')).querySelector('input').click()`);
    await sleep(120);
    check('可以關掉面的代號', labels === 3 && await page.eval(`document.querySelectorAll('.face-label.show').length`) === 0);
    await page.key('Escape');
    await page.until(`!document.querySelector('dialog')`);
    await page.goto('./#/play');
    await page.until(ready);
    check('設定重新開啟後還在', await page.eval(`document.documentElement.dataset.theme`) === 'dark');
    check('方塊的進度重新開啟後還在', sameState(await page.state(), applyAll(SOLVED, parseAlg("R U R' U' F2"))));
    page.clean('操作');
  },

  // ---------- 離線 ----------
  async offline() {
    const browser = await launch(); // 要把伺服器關掉，所以自己開一組
    const page = await open(browser);
    await page.until(`navigator.serviceWorker.ready.then((r) => r.active?.state === 'activated')`, 15000);
    const manifest = await page.call('Page.getAppManifest');
    check('manifest 沒有錯誤', manifest.errors.length === 0 && manifest.data.length > 0, JSON.stringify(manifest.errors));
    const install = await page.call('Page.getInstallabilityErrors').catch(() => ({ installabilityErrors: [] }));
    const errors = install.installabilityErrors.filter((e) => e.errorId !== 'in-incognito'); // 測試用的瀏覽器設定檔一定會有這一項
    check('符合可安裝的條件', errors.length === 0, JSON.stringify(errors));
    browser.server.closeAllConnections();
    browser.server.close();
    check('伺服器已經關掉', await page.eval(`fetch('/tests/util.mjs?x=' + Math.random()).then(() => false, () => true)`));
    page.problems.length = 0;
    await page.goto('./?again=1#/learn/step2');
    await page.until(ready);
    check('離線可以重新開啟', (await page.text('.page h1')).includes('第一層角塊'));
    for (const r of ['play', 'algs/oll', 'lab', 'learn']) { await page.go(r); await sleep(120); }
    await page.go('play');
    await page.tap('#dock .main');
    await page.until(`${C}.free.busy`);
    await page.idle();
    await page.go('solve');
    await page.until(`!!document.querySelector('.step-card')`);
    check('離線也能出題和解題', await page.eval(`${C}.player.script.steps.length > 5`));
    page.clean('離線');
    await browser.close();
  },

  // ---------- 有新版本時 ----------
  async update() {
    const { root, ...first } = await copyProject();
    const browser = await launch({ root });
    try {
      const page = await open(browser);
      await page.until(`navigator.serviceWorker.ready.then((r) => r.active?.state === 'activated')`, 15000);
      check('第一次安裝不會跳出更新通知', !(await page.eval(`!!document.querySelector('.update-bar')`)));
      await page.key('r');
      await page.idle();
      appendFileSync(path.join(root, 'css/app.css'), '\n:root { --release: 2; }\n');
      const second = await buildSW({ root, write: false }); // 只算版本；sw.js 由伺服器在重新整理時更新
      check('改了檔案，版本就會不同', second.changed && second.version !== first.version);
      const release = `getComputedStyle(document.documentElement).getPropertyValue('--release').trim()`;
      await page.goto('./?second=1#/play');
      await page.until(`!!document.querySelector('.update-bar')`, 15000);
      check('改完檔案重新整理就會收到新版通知', !(await buildSW({ root, write: false })).changed);
      check('更新前仍使用舊版', await page.eval(release) === '');
      await page.eval(`window.old = true; document.querySelector('.update-bar .btn').click()`);
      await page.until(`!window.old && ${ready}`, 15000);
      check('按更新後換成新版', await page.eval(release) === '2');
      check('舊版的離線檔案已清掉', JSON.stringify(await page.eval('caches.keys()')) === JSON.stringify([`cube-classroom-${second.version}`]));
      check('更新後進度還在', (await page.moves()).join(' ') === 'R');
      page.clean('更新');
    } finally {
      await browser.close();
      rmSync(root, { recursive: true, force: true });
    }
  },

  // ---------- 放在網頁空間：子目錄、還沒過期的舊檔、index.html 轉址、同網域的其他網頁 ----------
  async hosting() {
    const { root, files } = await copyProject();
    const browser = await launch({ root });
    const held = new Map(); // 網頁空間的暫存：同一個網址（含 ? 後面）一直給第一次拿到的內容
    const host = createServer(async (req, res) => {
      const { pathname } = new URL(req.url, 'http://x');
      if (pathname === '/cube/index.html') { res.writeHead(308, { Location: './' }); res.end(); return; }
      if (pathname === '/cube/sw.js') held.delete(req.url);
      if (!held.has(req.url)) {
        const r = await fetch(new URL(pathname.startsWith('/cube/') ? pathname.slice(6) || './' : 'no-such-file', browser.base));
        held.set(req.url, { status: r.status, type: r.headers.get('content-type'), body: Buffer.from(await r.arrayBuffer()) });
      }
      const { status, type, body } = held.get(req.url);
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'max-age=600' });
      res.end(body);
    });
    await new Promise((ok) => host.listen(0, 'localhost', ok));
    const at = `http://localhost:${host.address().port}/cube/`;
    try {
      const page = await open(browser, 'play', { at });
      const saved = `caches.keys().then(async (names) => (names.length === 1 ? (await (await caches.open(names[0])).keys()).length : 0))`;
      await page.until(`navigator.serviceWorker.ready.then((r) => r.active?.state === 'activated')`, 15000);
      check('子目錄：全部檔案都存下來', await page.eval(saved) === files.length, String(await page.eval(saved)));
      const { appId } = await page.call('Page.getAppId');
      check('子目錄：App 識別碼不會和同網域的其他網頁相同', appId === at, appId);

      appendFileSync(path.join(root, 'css/app.css'), '\n:root { --release: 2; }\n');
      const release = `getComputedStyle(document.documentElement).getPropertyValue('--release').trim()`;
      await page.goto(`${at}?second=1#/play`);
      await page.until(`!!document.querySelector('.update-bar')`, 15000);
      await page.eval(`window.old = true; document.querySelector('.update-bar .btn').click()`);
      await page.until(`!window.old && ${ready}`, 15000);
      check('子目錄：更新時不會拿到舊檔', await page.eval(release) === '2');

      await page.eval(`caches.keys().then((names) => Promise.all(names.map((n) => caches.delete(n))))`); // 同網域的其他網頁把快取全清掉
      await page.goto(`${at}?third=1#/play`);
      await page.until(ready);
      await page.until(`${saved}.then((n) => n === ${files.length})`, 15000);
      check('子目錄：離線檔案被清掉後會自動補回', true);

      host.closeAllConnections();
      host.close();
      check('子目錄：網頁空間已經連不上', await page.eval(`fetch('no-such-file?x=' + Math.random()).then(() => false, () => true)`));
      page.problems.length = 0;
      await page.goto(`${at}?offline=1#/learn/step2`);
      await page.until(ready);
      check('子目錄：離線可以開啟', (await page.text('.page h1')).includes('第一層角塊') && await page.eval(release) === '2');
      page.clean('子目錄');
    } finally {
      host.closeAllConnections();
      host.close();
      await browser.close();
      rmSync(root, { recursive: true, force: true });
    }
  },

  // ---------- 各種螢幕大小 ----------
  async layout(browser) {
    const sizes = [[320, 568], [360, 740], [390, 844], [844, 390], [768, 1024], [1024, 768], [1280, 640], [1440, 900], [1920, 1080]];
    const routes = ['play', 'solve', 'learn', 'learn/step1', 'learn/notation', 'learn/cfop', 'algs/basic', 'algs/f2l', 'algs/oll', 'algs/oll/21', 'algs/pll/Ga', 'algs/pattern/superflip', 'lab'];
    const page = await open(browser);
    await page.setProblem(randomState('full', seeded(3)));
    for (const [w, h] of sizes) {
      await page.resize(w, h);
      for (const r of routes) {
        await page.go(r);
        if (r === 'solve') await page.until(`!!document.querySelector('.step-card')`);
        if (r === 'lab') await page.until(`!!document.querySelector('.option')`);
        const bad = await page.eval(`(() => {
          const out = [], panel = document.getElementById('panel'), box = panel.getBoundingClientRect();
          if (document.documentElement.scrollWidth > innerWidth) out.push('整頁左右可捲動');
          if (panel.scrollWidth > panel.clientWidth + 1) out.push('說明欄左右可捲動');
          for (const el of panel.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.width && (r.right > box.right + 1 || r.left < box.left - 1) && !el.closest('.sr, svg') && getComputedStyle(el).position !== 'absolute') { out.push('超出邊界：' + el.tagName + '.' + el.className); break; }
          }
          for (const el of document.querySelectorAll('#nav .nav-item, #dock .main, #dock .ctl, .btn, .token')) {
            if (el.offsetWidth && el.scrollWidth > el.clientWidth + 1) { out.push('文字放不下：' + el.textContent); break; }
          }
          const main = document.querySelector('#dock .main').getBoundingClientRect();
          if (main.bottom > innerHeight || main.right > innerWidth || main.left < 0) out.push('主要按鈕跑出畫面');
          const st = document.getElementById('stage').getBoundingClientRect();
          if (st.height < 170 || st.width < 250) out.push('方塊區太小 ' + Math.round(st.width) + '×' + Math.round(st.height));
          if (box.height < 130) out.push('說明欄太矮 ' + Math.round(box.height));
          const hold = document.querySelector('.hold').getBoundingClientRect(), tools = document.querySelector('.tools').getBoundingClientRect();
          if (hold.right > tools.left && hold.bottom > tools.top) out.push('握法和工具鈕重疊');
          return out;
        })()`);
        check(`${w}×${h} ${r}`, bad.length === 0, bad.join('、'));
      }
    }
    page.clean('版面');
  },

  // ---------- 簡潔畫面：方塊變大，提示和按鈕都看得到 ----------
  async simple(browser) {
    const sizes = [[320, 568], [360, 640], [375, 553], [390, 844], [430, 932], [568, 320], [667, 331], [740, 290], [844, 390], [768, 1024], [1024, 700], [1280, 640], [1440, 900], [1920, 1080]];
    const routes = ['play', 'solve', 'learn', 'learn/step2', 'learn/notation', 'learn/cfop', 'algs/oll', 'algs/pll/Ga', 'algs/oll/quiz', 'lab'];
    const page = await open(browser);
    const toggle = async () => { await page.eval(`document.querySelector('.tool.mode').click()`); await page.settle(); };
    /** 方塊八個角在舞台上的範圍 */
    const cube = `(() => {
      const v = ${C}.stage.view, p = [];
      for (let i = 0; i < 8; i++) p.push(v.project([i & 1 ? 1.5 : -1.5, i & 2 ? 1.5 : -1.5, i & 4 ? 1.5 : -1.5]));
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      return { w: Math.max(...xs) - Math.min(...xs), room: Math.min(...xs, ...ys, v.width - Math.max(...xs), v.height - Math.max(...ys)) };
    })()`;
    const look = `(() => {
      const out = [], root = document.documentElement, box = (el) => el.getBoundingClientRect(), shown = (el) => el.offsetWidth > 0;
      if (root.scrollWidth > innerWidth || root.scrollHeight > innerHeight) out.push('整頁可以捲動');
      for (const s of ['#nav', '#panel', '.mini-row', '.ctl.jump', '.tool.settings']) if ([...document.querySelectorAll(s)].some(shown)) out.push(s + ' 還看得到');
      const parts = ['.dock-hint', '.dock-cap', '.dock-strip', '.dock-ctl'].map((s) => document.querySelector(s)).filter((el) => el.childNodes.length);
      const rows = parts.map(box).sort((a, b) => a.top - b.top);
      rows.forEach((r, i) => {
        if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1) out.push('控制列超出畫面');
        if (i && r.top < rows[i - 1].bottom - 1) out.push('控制列的內容疊在一起');
      });
      const hint = document.querySelector('.dock-hint'), mode = document.querySelector('.tool.mode');
      if (hint.scrollHeight > hint.clientHeight + 1) out.push('提示文字被截掉');
      for (const b of [mode, ...document.querySelectorAll('.dock-ctl button, .hint-action')].filter(shown)) {
        const r = box(b), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!b.contains(top)) out.push('按不到：' + (b.textContent || b.title));
        if (b.scrollWidth > b.clientWidth + 1) out.push('文字放不下：' + b.textContent);
      }
      const m = box(mode), range = document.createRange(), hits = (r) => r.width && r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom;
      for (const area of ['#dock', '.hold']) {
        const texts = document.createTreeWalker(document.querySelector(area), NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) { range.selectNodeContents(texts.currentNode); if ([...range.getClientRects()].some(hits)) out.push('被「完整」按鈕擋住：' + texts.currentNode.textContent); }
      }
      return out;
    })()`;
    await page.setProblem(randomState('full', seeded(21)));
    for (const [w, h] of sizes) {
      await page.resize(w, h);
      for (const r of routes) {
        await page.go(r);
        if (r === 'solve') { await page.until(`!!document.querySelector('.step-card')`); await page.eval(`(() => { const p = ${C}.player, long = p.script.steps.map((s, i) => [s.text.length, i]).sort((a, b) => b[0] - a[0])[0][1]; p.goto(long, 0); })()`); } // 說明最長的那一步
        const before = await page.eval(cube);
        await toggle();
        const after = await page.eval(cube), bad = await page.eval(look);
        if (after.w < before.w * 1.15) bad.push(`方塊沒有變大 ${before.w.toFixed()} → ${after.w.toFixed()}`);
        if (after.room < 0) bad.push('方塊超出畫面');
        check(`簡潔 ${w}×${h} ${r}`, bad.length === 0, bad.join('、'));
        await toggle();
      }
    }

    // 一步一步走的時候，按鈕留在原位，方塊也不會忽大忽小
    await page.go('solve');
    await page.until(`!!document.querySelector('.step-card')`);
    await toggle();
    for (const [w, h] of [[390, 844], [844, 390], [1440, 900]]) {
      await page.resize(w, h);
      const spots = await page.eval(`(async () => {
        const p = ${C}.player, out = new Set();
        for (let i = 0; i < p.script.steps.length; i++) { p.goto(i, 0); await new Promise(requestAnimationFrame); out.add(Math.round(document.querySelector('#dock .main').getBoundingClientRect().top) + ' ' + Math.round(${C}.stage.view.width) + '×' + Math.round(${C}.stage.view.height)); }
        return [...out];
      })()`);
      check(`簡潔 ${w}×${h}：換步驟時版面不跳動`, spots.length === 1, spots.join('、'));
    }
    page.clean('簡潔畫面');
  },

  // ---------- 簡潔畫面：切換、記住，只按主要按鈕也能走完 ----------
  async walk(browser) {
    const page = await open(browser, 'play', { width: 390, height: 844, dpr: 1, mobile: true });
    const at = () => page.eval(`({ s: ${C}.player.s, m: ${C}.player.m, st: ${C}.stage.view.state.join() })`);
    const speed = (v) => page.eval(`import('/js/app/store.js').then((x) => x.setSetting('speed', ${v}))`);
    await page.setProblem(randomState('full', seeded(5)));
    await page.go('solve');
    await page.until(`!!document.querySelector('.step-card')`);
    await page.eval(`${C}.player.goto(3, 1)`);
    const before = await at();
    await page.tap('.tool.mode');
    check('按「簡潔」就會切換', await page.eval(`document.documentElement.classList.contains('simple') && !document.getElementById('panel').offsetWidth`));
    check('切換後還在同一轉', JSON.stringify(await at()) === JSON.stringify(before));
    check('提示和這一步的說明相同', await page.eval(`document.querySelector('.hint-title').textContent === ${C}.player.step.title && document.querySelector('.hint-text').textContent.length > 5`));
    await speed(0.5);
    await page.tap('#dock .main');
    await page.until(`${C}.stage.view.busy`);
    await page.tap('.tool.mode');
    check('播放到一半切換不會中斷', await page.eval(`${C}.player.playing && !document.documentElement.classList.contains('simple') && document.getElementById('panel').offsetWidth > 0`));
    await page.tap('.tool.mode');
    await page.tap('#dock .main');
    await page.idle();
    // 重新開啟時一開始就是簡潔畫面，不會先閃過完整畫面
    await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver((_, o) => { if (document.body) { window.early = document.documentElement.classList.contains('simple'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });` });
    await page.goto('./?again=1#/solve');
    await page.until(`${ready} && !!document.querySelector('.step-card')`);
    check('重新開啟後還是簡潔畫面', await page.eval(`window.early && document.documentElement.classList.contains('simple')`));

    // 從自由轉開始，只按提示的「教我解」和主要按鈕
    await speed(40);
    const press = (stop) => page.eval(`(async () => {
      const c = ${C}, p = c.player, seen = [], texts = new Set();
      for (const t = Date.now(); Date.now() - t < 45000; await new Promise((r) => setTimeout(r, 4))) {
        if (p.playing || c.stage.view.busy) continue;
        const hint = document.querySelector('.dock-hint').textContent, key = location.hash + hint;
        if (!hint) return { end: '沒有提示：' + location.hash };
        if (!texts.has(key)) { texts.add(key); seen.push(location.hash); }
        if (${stop}) return { end: 'ok', seen };
        document.querySelector('#dock .main').click();
      }
      return { end: '走不到最後，停在 ' + location.hash + ' ' + document.querySelector('.dock-hint').textContent };
    })()`);
    await page.go('play');
    await page.setProblem(SOLVED);
    await page.tap('#dock .main');
    await page.until(`!${C}.session.solved && !${C}.free.busy`);
    await page.tap('.hint-action');
    await page.until(`location.hash === '#/solve' && ${C}.dock.mode === 'player' && ${C}.player.script.steps.length > 5`);
    const solve = await press('p.finished');
    check('簡潔畫面：從打亂一路按到還原', solve.end === 'ok' && await page.eval(`(async () => (await import('/js/core/cube.js')).isSolved(c.stage.view.state))()`.replace('c.stage', `${C}.stage`)), solve.end);
    await page.go(`learn/${LESSONS[0].id}`);
    const learn = await press(`location.hash === '#/learn'`);
    check('簡潔畫面：只按主要按鈕就能上完全部的課', learn.end === 'ok' && LESSONS.every((l) => learn.seen.includes(`#/learn/${l.id}`)), learn.end);
    check('簡潔畫面：每個示範都會走到', LESSONS.every((l) => l.blocks.filter((b) => ['demo', 'moves', 'quiz'].includes(b.t)).length <= learn.seen.filter((x) => x === `#/learn/${l.id}`).length));
    await page.go('learn');
    check('簡潔畫面：走過的課都算學會', await page.eval(`document.querySelectorAll('.lesson-row .badge.done').length`) === LESSONS.length);

    // 考自己的時候不能說出答案
    await page.go('algs/oll/quiz');
    check('考自己時不會先說出答案', (await page.text('.dock-hint')) === '' && !/OLL|第 \d+ 種/.test(await page.text('#dock')), await page.text('#dock'));
    await page.tap('#dock .main');
    await page.until(`document.querySelector('.dock-hint').textContent.length > 0`);
    check('看答案後才說是哪一條', (await page.text('.hint-title')).length > 0);
    // 切回完整畫面時，說明欄停在正在看的示範
    await page.go('learn/step6');
    await page.eval(`[...document.querySelectorAll('.demo .btn')].at(-1).click()`);
    await page.tap('.tool.mode');
    check('切回完整畫面會停在正在看的示範', await page.eval(`(() => { const r = document.querySelector('.demo[aria-current]').getBoundingClientRect(), box = document.getElementById('panel').getBoundingClientRect(); return r.top < box.bottom - 40 && r.bottom > box.top + 40; })()`));
    // 設定裡也能切換
    await page.eval(`document.querySelector('.tool.settings').click()`);
    await page.until(`!!document.querySelector('dialog[open]')`);
    await page.eval(`[...document.querySelectorAll('dialog .seg label')].find((x) => x.textContent === '簡潔').querySelector('input').click()`);
    check('設定裡也能切換成簡潔畫面', await page.eval(`document.documentElement.classList.contains('simple')`));
    page.clean('簡潔畫面操作');
  },

  // ---------- 安裝成 App ----------
  async install(browser) {
    const shown = (page, s) => page.eval(`[...document.querySelectorAll(${JSON.stringify(s)})].some((x) => x.offsetWidth > 0)`);
    const say = (page, type, extra = '') => page.eval(`(() => { const e = new Event('${type}', { cancelable: true }); ${extra} dispatchEvent(e); return e.defaultPrevented; })()`);
    const offer = `e.prompt = () => { window.asked = (window.asked || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' });`;
    const page = await open(browser);
    check('首頁有安裝列，選單也有「安裝」', await shown(page, '.install-card') && await shown(page, '.nav-install'));
    check('瀏覽器自己的安裝提示改由按鈕觸發', await say(page, 'beforeinstallprompt', offer));
    await page.tap('.install-card .btn');
    check('按「安裝」會叫出瀏覽器的安裝視窗', await page.eval('window.asked') === 1 && !(await page.eval(`!!document.querySelector('dialog[open]')`)));
    await say(page, 'appinstalled');
    check('裝好後不再顯示安裝', !(await shown(page, '.install-card')) && !(await shown(page, '.nav-install')));
    await sleep(300);
    await page.goto('./?again=1#/play');
    await page.until(ready);
    check('裝好後重新整理也不再顯示', !(await shown(page, '.install-card')) && !(await shown(page, '.nav-install')));
    await say(page, 'beforeinstallprompt', offer); // 瀏覽器又給提示，代表 App 已經移除
    check('移除 App 後可以再安裝', await shown(page, '.install-card') && await shown(page, '.nav-install'));
    await page.tap('.install-card .icon-btn');
    check('按 × 收起安裝列，選單的「安裝」還在', !(await shown(page, '.install-card')) && await shown(page, '.nav-install'));
    await sleep(300);
    await page.goto('./?third=1#/play');
    await page.until(ready);
    check('收起後重新整理也不再出現', !(await shown(page, '.install-card')) && await shown(page, '.nav-install'));
    page.clean('安裝');

    // 沒有安裝提示的瀏覽器，要說明對的步驟
    const phone = { width: 390, height: 844, mobile: true };
    const agents = [
      ['iPhone Safari', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', '加入主畫面', phone],
      ['Android Chrome', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36', '安裝並建立捷徑', phone],
      ['LINE', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/15.15.0', '用瀏覽器開啟', phone],
      ['Facebook', 'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/530.0.0.0;]', '複製網址', phone],
      ['Edge', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0', '將本網站安裝為應用程式'],
      ['Chrome', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', '將頁面安裝為應用程式'],
      ['Mac Safari', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', '加入 Dock 中', { platform: 'MacIntel', old: true }],
      ['Firefox', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0', null, { old: true }],
      ['已裝成 App 的 iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148', null, { ...phone, before: 'Object.defineProperty(navigator, "standalone", { value: true });' }],
    ];
    for (const [name, userAgent, want, { platform = 'Win32', old, before = '', ...size } = {}] of agents) {
      const p = await open(browser, 'play', { ...size, async setup(x) {
        await x.call('Emulation.setUserAgentOverride', { userAgent, platform });
        await x.call('Page.addScriptToEvaluateOnNewDocument', { source: `${old ? 'delete window.onbeforeinstallprompt;' : ''} ${before}` });
      } });
      if (want === null) { check(`${name}：不顯示安裝`, !(await shown(p, '.install-card')) && !(await shown(p, '.nav-install'))); continue; }
      await p.tap('.install-card .btn');
      const text = await p.text('dialog[open]');
      check(`${name}：安裝步驟正確`, text.includes(want), text.slice(0, 120));
      if (name === 'LINE') check('LINE：連結會改用手機的瀏覽器開啟', (await p.eval(`document.querySelector('dialog a.btn').href`)).includes('?openExternalBrowser=1'));
      check(`${name}：安裝步驟沒有超出畫面`, await p.eval(`(() => { const r = document.querySelector('dialog[open]').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; })()`));
      p.clean(name);
    }
  },

  // ---------- 減少動態效果 ----------
  async reduced(browser) {
    const page = await open(browser);
    await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await page.goto('./?calm=1#/play');
    await page.until(ready);
    check('讀得到系統的減少動態設定', await page.eval(`${C}.stage.view.reducedMotion`));
    const t = Date.now();
    await page.tap('#dock .main');
    await page.until(`!${C}.session.solved && !${C}.free.busy`, 6000);
    check('打亂不播放快轉動畫', Date.now() - t < 2500, `${Date.now() - t} ms`);
    page.clean('減少動態');
  },
};

const only = process.argv.slice(2);
const names = Object.keys(tests).filter((n) => !only.length || only.includes(n));
const browser = await launch();
const queue = [...names];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let n; (n = queue.shift());) {
    const t = Date.now();
    try { await tests[n](browser); } catch (e) { check(`${n} 沒有中途停止`, false, e.message); }
    console.log(`  ${n}：${((Date.now() - t) / 1000).toFixed(1)} 秒`);
  }
}));
await browser.close();
report('實際操作');
process.exit(process.exitCode);
