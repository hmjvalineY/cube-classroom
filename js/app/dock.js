// 控制列：緊貼在方塊下方，永遠看得到。
// 有兩種樣子：播放器（教學、公式）和自由轉（復原、重做、打亂）。
// 簡潔畫面沒有說明欄，改由最上面的步驟提示說明現在要做什麼。
import { apply, parseGroups } from '../core/cube.js';
import { describeMove } from '../core/describe.js';
import { h, fill, icon, rich } from './dom.js';
import { onSettings, setSetting, settings } from './store.js';
import { token } from './tokens.js';

const SPEEDS = [0.5, 1, 1.75, 3];
const speedName = (v) => ({ 0.5: '慢', 1: '中', 1.75: '快', 3: '飛快' })[v] ?? '中';

export class Dock {
  constructor(root, player) {
    this.root = root;
    this.player = player;
    this.caption = h('div.dock-cap', { 'aria-live': 'polite' });
    this.strip = h('div.dock-strip');
    this.controls = h('div.dock-ctl');
    this.hint = h('div.dock-hint', { 'aria-live': 'polite' });
    root.append(this.hint, this.caption, this.strip, this.controls);
    this.mode = null;
    player.on((reason) => { if (this.mode === 'player') this.updatePlayer(reason); });
    onSettings((key) => {
      if (this.mode !== 'player') return;
      if (key === 'hints') player.refresh();
      this.updatePlayer(key === 'simple' ? 'load' : 'settings'); // 換畫面後寬度不同，公式要重新捲到目前這一轉
    });
  }

  /** 步驟提示，只在簡潔畫面看得到：{ count, title, text, action: { label, name, run } } */
  setHint(hint) {
    this.hintAction = hint?.action?.run;
    const key = hint ? JSON.stringify([hint.count, hint.title, hint.text, hint.action?.label]) : '';
    if (this.hintKey === key) return;
    this.hintKey = key;
    fill(this.hint, hint ? [
      h('div', hint.count ? h('p.hint-count', hint.count) : null, h('p.hint-title', hint.title), hint.text ? h('p.hint-text', rich(hint.text)) : null),
      hint.action ? h('button.hint-action', { type: 'button', onclick: () => this.hintAction() }, icon(hint.action.name, 18), hint.action.label) : null,
    ] : null);
    this.hint.scrollTop = 0;
  }

  // ---------- 播放器 ----------

  /** options：{ playLabel, endLabel, onEnd, endIcon, doneText }；onEnd 是全部做完後主要按鈕的動作 */
  showPlayer(options = {}) {
    this.mode = 'player';
    this.options = options;
    this.root.dataset.mode = 'player';
    const p = this.player;
    const btn = (name, label, onclick, cls = 'ctl') => h(`button.${cls}`, { type: 'button', title: label, 'aria-label': label, onclick }, icon(name));
    this.mainIcon = h('span.main-icon');
    this.mainText = h('span');
    this.mainButton = h('button.main', { type: 'button', onclick: () => this.pressMain() }, this.mainIcon, this.mainText);
    this.prevStepButton = btn('prevStep', '回到這一步開頭或上一步', () => p.prevStep(), 'ctl.jump');
    this.prevButton = btn('prev', '退一轉', () => p.prev());
    this.nextButton = btn('next', '進一轉', () => p.next());
    this.nextStepButton = btn('nextStep', '跳到下一步', () => p.nextStep(), 'ctl.jump');
    this.autoButton = h('button.mini', { type: 'button', title: '一路播放到最後，每一步之間會停一下讓你看說明', onclick: () => { p.auto = !p.auto; if (p.auto && !p.playing) p.play(); this.updatePlayer('auto'); } }, '連播');
    this.speedButton = h('button.mini', { type: 'button', title: '動畫速度', onclick: () => { const i = SPEEDS.indexOf(settings.speed); setSetting('speed', SPEEDS[(i + 1) % SPEEDS.length]); } });
    this.hintButton = h('button.mini', { type: 'button', title: '顯示或隱藏箭頭與公式，想自己測試時可以關掉', onclick: () => setSetting('hints', !settings.hints) }, '提示');
    fill(this.controls,
      h('div.ctl-row', this.prevStepButton, this.prevButton, this.mainButton, this.nextButton, this.nextStepButton),
      h('div.mini-row', this.autoButton, this.speedButton, this.hintButton));
    this.stripStep = null;
    if (p.script) this.updatePlayer('load');
  }

  pressMain() {
    const p = this.player;
    if (!p.script) return;
    if (p.script.secret) p.reveal();
    else if (p.finished && !p.playing && this.options.onEnd) this.options.onEnd();
    else if (this.still) p.stage.view.celebrate();
    else if (p.script.quiz && !p.atStepEnd) p.next();
    else p.main();
  }

  /** 只看不轉的示範 */
  get still() { const { script } = this.player; return script.steps.length === 1 && !this.player.moves.length; }

  buildStrip() {
    const p = this.player;
    this.tokens = [];
    let s = p.states[p.s], n = 0;
    const groups = (p.step.parts || []).map((part) => {
      const chunks = part.alg ? parseGroups(part.alg) : [{ moves: part.moves, grouped: false }];
      return h('div.part', h('span.part-label', part.label), h('div.part-moves', chunks.map((c) => h(`span.chunk${c.grouped ? '.grouped' : ''}`, c.moves.map((m) => {
        const index = ++n;
        const el = token(m, s, { onclick: () => { p.pause(); p.goto(p.s, index); } });
        s = apply(s, m);
        this.tokens.push(el);
        return el;
      })))));
    });
    fill(this.strip, groups.length ? groups : h('p.strip-note', '這一步只要看，不用轉。'));
    this.strip.scrollLeft = 0;
  }

  updatePlayer(reason) {
    const p = this.player;
    if (!p.script) return;
    if (this.stripStep !== p.step) { this.stripStep = p.step; this.buildStrip(); }
    const { quiz, secret, hint } = p.script;
    this.setHint(secret ? null : hint ? hint() : p.step); // 考自己的時候不能說出是哪一條
    const hide = (!settings.hints && !quiz) || secret;
    this.strip.classList.toggle('masked', Boolean(hide));
    this.strip.classList.toggle('secret', Boolean(secret));
    const at = p.active ?? p.m; // 動畫進行中時，標示的是正在轉的那一轉
    this.tokens.forEach((el, i) => {
      el.classList.toggle('done', i < at);
      el.classList.toggle('now', i === at);
    });
    const now = this.tokens[Math.min(at, this.tokens.length - 1)];
    if (now && reason !== 'settings') {
      const box = this.strip;
      const left = now.offsetLeft - box.clientWidth / 2 + now.offsetWidth / 2;
      const top = now.offsetTop - box.clientHeight / 2 + now.offsetHeight / 2;
      if (box.scrollWidth > box.clientWidth || box.scrollHeight > box.clientHeight) box.scrollTo({ left, top, behavior: reason === 'move' ? 'smooth' : 'auto' });
    }

    const e = p.moves[at];
    const count = h('span.cap-count', `${Math.min(at + 1, p.moves.length)} / ${p.moves.length}`);
    if (secret) {
      fill(this.caption, h('span.cap-text', h('strong', '這要用哪個公式？'), h('span', '可以直接在方塊上轉，或看答案')));
    } else if (this.still) {
      fill(this.caption, h('span.cap-text', h('strong', '看有顏色的部分'), h('span', '拖曳旁邊空白處可以換角度看')));
    } else if (e && quiz && p.active === null) {
      fill(this.caption, h('b.cap-move', e), h('span.cap-text', h('strong', '這要怎麼轉？'), h('span', '直接在方塊上轉轉看')), count);
    } else if (e && !hide) {
      const d = describeMove(e);
      fill(this.caption, h('b.cap-move', e), h('span.cap-text', h('strong', d.title), h('span', d.hint)), count);
    } else if (e) {
      fill(this.caption, h('span.cap-text', h('strong', '提示已關閉'), h('span', '自己轉轉看，轉錯會告訴你')), count);
    } else if (p.finished) {
      fill(this.caption, h('span.cap-text', h('strong', this.options.doneText || '全部完成'), h('span', '')));
    } else {
      fill(this.caption, h('span.cap-text', h('strong', p.moves.length ? '這一步完成了' : '先看說明'), h('span', '按「下一步」繼續')));
    }

    const [name, text] = p.playing ? ['pause', '暫停']
      : secret ? ['bulb', '看答案']
      : this.still && !this.options.onEnd ? ['view', '轉一圈看看']
      : quiz && !p.atStepEnd ? ['bulb', '看示範']
      : !p.atStepEnd ? ['play', p.m ? '繼續播放' : this.options.playLabel || '播放這一步']
      : !p.isLast ? ['next', '下一步']
      : [this.options.endIcon || 'reset', this.options.endLabel || '從頭再看'];
    this.mainText.textContent = text;
    if (this.mainName !== name || !this.mainIcon.firstChild) { this.mainName = name; fill(this.mainIcon, icon(name, 20)); }
    this.mainButton.classList.toggle('calm', p.playing);
    for (const b of [this.prevStepButton, this.prevButton, this.nextButton, this.nextStepButton]) b.hidden = this.still;
    this.prevStepButton.disabled = p.s === 0 && p.m === 0;
    this.prevButton.disabled = p.s === 0 && p.m === 0;
    this.nextButton.disabled = p.finished || Boolean(secret);
    this.nextStepButton.disabled = p.finished || Boolean(secret);
    this.speedButton.textContent = `速度 ${speedName(settings.speed)}`;
    this.autoButton.setAttribute('aria-pressed', String(p.auto));
    this.hintButton.setAttribute('aria-pressed', String(settings.hints));
    this.autoButton.hidden = p.script.steps.length < 2;
    this.hintButton.hidden = Boolean(quiz || secret);
  }

  // ---------- 自由轉 ----------

  /** free：FreeControl；onScramble：按「打亂」要做的事（省略就直接出題） */
  showFree(free, { onScramble } = {}) {
    this.mode = 'free';
    this.root.dataset.mode = 'free';
    this.free = free;
    const btn = (name, label, onclick) => h('button.ctl', { type: 'button', title: label, 'aria-label': label, onclick }, icon(name));
    this.undoButton = btn('undo', '復原一轉', () => free.undo());
    this.redoButton = btn('redo', '重做一轉', () => free.redo());
    this.restartButton = btn('reset', '回到這一題的開頭', () => free.restart());
    this.mainButton = h('button.main', { type: 'button', onclick: () => (onScramble ? onScramble() : free.scramble()) }, icon('shuffle', 20), h('span', '打亂'));
    fill(this.controls, h('div.ctl-row', this.undoButton, this.redoButton, this.mainButton, this.restartButton));
    this.setHint(null);
    this.updateFree();
  }

  updateFree() {
    if (this.mode !== 'free') return;
    const { session } = this.free;
    const last = session.hist.at(-1);
    if (this.free.busy) {
      fill(this.caption, h('span.cap-text', h('strong', '正在打亂…'), h('span', '')));
    } else if (last) {
      const d = describeMove(last.move);
      fill(this.caption, h('b.cap-move', last.move), h('span.cap-text', h('strong', d.title), h('span', d.hint)), h('span.cap-count', `第 ${session.hist.length} 轉`));
    } else {
      fill(this.caption, h('span.cap-text', h('strong', '拖曳方塊上的一排就能轉'), h('span', '拖曳旁邊空白處可以換角度看')));
    }
    let s = session.start;
    const recent = session.hist.slice(-40);
    if (recent.length < session.hist.length) session.hist.slice(0, -40).forEach((e) => { s = apply(s, e.move); });
    fill(this.strip, recent.length
      ? h('div.part', h('div.part-moves', recent.map((e) => { const el = token(e.move, s); s = apply(s, e.move); return el; })))
      : h('p.strip-note', session.scramble ? '還沒開始轉。' : '按「打亂」出一題。'));
    this.strip.classList.remove('masked');
    this.strip.scrollLeft = this.strip.scrollWidth;
    this.undoButton.disabled = !session.hist.length || this.free.busy;
    this.redoButton.disabled = !session.future.length || this.free.busy;
    this.restartButton.disabled = !session.hist.length || this.free.busy;
    this.mainButton.disabled = this.free.busy;
    this.mainButton.classList.toggle('calm', !session.solved); // 題目還沒解完時，下一步是轉方塊，不是再打亂
  }
}
