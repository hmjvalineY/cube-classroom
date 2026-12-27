// 播放器：一步一步播放教學，也接受使用者自己動手轉。
//
// 不分「示範模式」和「練習模式」：隨時可以按播放看動畫，也隨時可以直接拖曳方塊。
// 轉對了就前進一格；轉錯了會幫忙轉回來並說明。
import { apply, applyAll, invertMove, isRotation, isSolved, parseMove, sameState } from '../core/cube.js';
import { wait } from './dom.js';
import { settings } from './store.js';

export class Player {
  constructor(stage) {
    this.stage = stage;
    this.listeners = new Set();
    this.script = null;
    this.playing = false;
    this.auto = false;     // 連續播放所有步驟
    this.run = 0;          // 播放迴圈的識別碼，改變就代表舊的迴圈要停
    this.ticket = 0;       // 單次轉動的識別碼，跳步時讓舊的轉動結果失效
    this.pending = [];     // 使用者還沒湊成一個完整步驟的轉動（例如 R2 只轉了 R）
    this.active = null;    // 正在播放動畫的是這一步的第幾轉
    this.bouncing = false; // 正在把轉錯的那一下轉回來
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(reason) { this.listeners.forEach((fn) => fn(reason)); }

  /**
   * script：{ start, steps: [{ title, text, parts, focus, home }], grey, celebrate, hint }
   * hint()：簡潔畫面的步驟提示（省略就用這一步的標題和說明）
   */
  load(script, { step = 0 } = {}) {
    this.halt();
    this.script = script;
    this.auto = false;
    this.flat = script.steps.map((s) => (s.parts || []).flatMap((p) => p.moves));
    this.states = [script.start];
    this.flat.forEach((moves, i) => this.states.push(applyAll(this.states[i], moves)));
    this.handsOn = false;
    this.goto(Math.min(step, script.steps.length - 1), 0, { pop: true });
  }

  unload() {
    this.halt();
    this.script = null;
  }

  // ---------- 目前位置 ----------

  get step() { return this.script?.steps[this.s] ?? null; }
  get moves() { return this.flat[this.s]; }
  get expected() { return this.script ? this.moves[this.m] ?? null : null; }
  get atStepEnd() { return this.m >= this.moves.length; }
  get isLast() { return this.s >= this.script.steps.length - 1; }
  get finished() { return this.isLast && this.atStepEnd; }
  get state() { return applyAll(this.states[this.s], this.moves.slice(0, this.m)); }
  /** 從頭到目前位置的所有轉法 */
  get doneMoves() { return [...this.flat.slice(0, this.s).flat(), ...this.moves.slice(0, this.m)]; }
  /** 第 i 個已完成的轉法屬於哪一步 */
  stepOfMove(i) { let k = 0; while (k < this.flat.length && i >= this.flat[k].length) i -= this.flat[k++].length; return this.script.steps[k]; }

  goto(s, m, { pop = false } = {}) {
    this.stage.view.finish(); // 使用者剛撥的那一下，要先算在原本的位置
    this.ticket++;
    this.s = s;
    this.m = m; // 已完成的轉數；動畫一開始就先加一，中途被打斷也不會算錯
    this.active = null;
    this.bouncing = false;
    this.pending = [];
    this.stage.setState(this.state, { pop });
    this.refresh();
    this.emit('goto');
  }

  /** 更新重點標示與箭頭 */
  refresh() {
    const step = this.step;
    if (this.markedStep !== step) {
      this.markedStep = step;
      this.stage.view.setMarks({ focus: step.focus, home: step.home, grey: this.script.grey });
    }
    const { quiz, secret } = this.script;
    this.stage.view.setArrow(settings.hints && !quiz && !secret && this.expected ? this.expected : null);
    clearTimeout(this.rotateTimer);
    // 自己動手時，整顆翻轉沒辦法用拖曳做，由程式代勞
    if (this.handsOn && !this.playing && this.expected && isRotation(this.expected)) {
      this.rotateTimer = setTimeout(() => { if (!this.playing && this.expected && isRotation(this.expected)) this.forward(); }, 520);
    }
  }

  // ---------- 播放 ----------

  halt() {
    this.run++;
    clearTimeout(this.rotateTimer);
    this.playing = false;
    this.markedStep = null;
  }

  pause() {
    if (!this.playing) return;
    this.run++;
    this.playing = false;
    this.auto = false;
    this.refresh();
    this.emit('pause');
  }

  /** 播放目前這一步；auto 為真時接著播後面的步驟 */
  async play() {
    if (this.playing || !this.script) return;
    if (this.finished) this.goto(this.script.steps.length === 1 ? 0 : this.s, 0);
    else if (this.atStepEnd) this.goto(this.s + 1, 0);
    this.dropPending();
    this.handsOn = false;
    this.playing = true;
    const id = ++this.run;
    this.emit('play');
    let fresh = true;
    while (this.run === id) {
      if (this.atStepEnd) {
        if (!this.auto || this.isLast) break;
        await wait(500 / settings.speed);
        if (this.run !== id) return;
        this.goto(this.s + 1, 0);
        fresh = true;
        continue;
      }
      // 連播時，每一步開始前留時間看說明
      if (fresh && this.auto) await wait(Math.min(6500, 1200 + (this.step.text || '').length * 65) / settings.speed);
      else await wait((fresh ? 420 : 240) / settings.speed);
      fresh = false;
      if (this.run !== id) return;
      await this.forward();
    }
    if (this.run === id) {
      this.playing = false;
      this.auto = false;
      this.refresh();
      this.emit('stop');
    }
  }

  toggle() { if (this.playing) this.pause(); else this.play(); }

  /** 公布答案（考自己時用） */
  reveal() {
    this.script.secret = false;
    this.refresh();
    this.emit('reveal');
  }

  /** 往前一轉（有動畫） */
  async forward() {
    this.stage.view.finish();
    const move = this.expected;
    if (!move) return;
    this.dropPending();
    this.active = this.m++;
    this.emit('move');
    await this.animate(move);
  }

  /** 播完一轉的動畫；期間若跳到別處就不再更新畫面 */
  async animate(move) {
    const ticket = ++this.ticket;
    await this.stage.turn(move);
    if (ticket !== this.ticket) return;
    this.settle();
  }

  settle() {
    this.active = null;
    this.refresh();
    this.emit('move');
    if (this.finished) this.finish();
  }

  finish() {
    if (this.script.celebrate && isSolved(this.state)) this.stage.view.celebrate();
    this.emit('finish');
  }

  async next() {
    this.pause();
    if (this.atStepEnd) { if (!this.isLast) this.goto(this.s + 1, 0); return; }
    await this.forward();
  }

  async prev() {
    this.pause();
    this.stage.view.finish();
    this.handsOn = false;
    if (this.m === 0) { if (this.s > 0) this.goto(this.s - 1, this.flat[this.s - 1].length); return; }
    this.dropPending();
    this.m--;
    this.active = null;
    this.emit('move');
    await this.animate(invertMove(this.moves[this.m]));
  }

  nextStep() { this.pause(); if (!this.isLast) this.goto(this.s + 1, 0); else if (!this.atStepEnd) { this.goto(this.s, this.moves.length); this.finish(); } }
  prevStep() { this.pause(); this.handsOn = false; if (this.m > 0) this.goto(this.s, 0); else if (this.s > 0) this.goto(this.s - 1, 0); }

  /** 主要按鈕：播放 → 下一步 → 播放 … */
  main() {
    if (this.playing) this.pause();
    else if (!this.atStepEnd) this.play();
    else if (!this.isLast) this.goto(this.s + 1, 0);
    else { this.goto(0, 0, { pop: true }); }
  }

  // ---------- 使用者自己轉 ----------

  /** 手指碰到方塊：先停下動畫，讓使用者接手 */
  canTurn() {
    if (!this.script) return false;
    this.pause();
    clearTimeout(this.rotateTimer);
    if (this.bouncing) {
      // 還沒轉回來就又動手：直接跳到轉回來之後的樣子
      this.ticket++;
      this.bouncing = false;
      this.stage.setState(applyAll(this.state, this.pending));
    }
    return true;
  }

  /** 鍵盤轉一下：和拖曳一樣的規則，動畫結束前不接受下一鍵 */
  async key(move) {
    if (this.typing || !this.canTurn()) return;
    this.typing = true;
    const ticket = this.ticket;
    await this.stage.turn(move, 170);
    this.typing = false;
    if (ticket === this.ticket) this.onTurn(move);
  }

  onTurn(move) {
    if (!this.script) return;
    // 這一步做完了還繼續轉：如果下一步有轉法，就直接接到下一步
    if (this.atStepEnd) {
      if (!this.isLast && this.flat[this.s + 1].length) {
        this.s++;
        this.m = 0;
        this.refresh();
        this.emit('goto');
      } else {
        this.bounce(move, this.isLast ? '已經全部做完了。' : '先看下一步的說明，再繼續轉。');
        return;
      }
    }
    const expected = this.expected;
    if (isRotation(expected)) {
      this.handsOn = true; // 轉回來之後會自動翻轉整顆
      this.bounce(move, '要先把整顆轉過來，我幫你轉好，再試一次。');
      return;
    }
    const from = this.state;
    this.pending.push(move);
    const now = applyAll(from, this.pending);
    if (sameState(now, apply(from, expected))) {
      this.handsOn = true;
      this.pending = [];
      this.m++;
      this.settle();
      if (!this.finished && this.atStepEnd) this.stage.say('這一步完成了', 'good', 1600);
      return;
    }
    if (sameState(now, from)) { this.pending = []; this.refresh(); this.emit('move'); return; }
    // 同一軸、同一範圍的部分轉動先保留，例如 R2 只轉了一次 R
    const want = parseMove(expected);
    const partial = this.pending.every((p) => { const q = parseMove(p); return q.axis === want.axis && q.layers.every((l) => want.layers.includes(l)); });
    if (partial && want.amount === 2 && this.pending.length === 1) { this.stage.say('對，同一面再轉一次', 'info'); this.emit('move'); return; }
    if (partial && want.layers.length > 1 && this.pending.length < want.layers.length * 2) { this.stage.say(`${expected} 要兩層一起轉，另一層也轉過去`, 'info'); this.emit('move'); return; }
    this.pending.pop();
    this.bounce(move, this.script.secret ? '不是這一轉，再想想看' : `你轉的是 ${move}，這裡要轉 ${expected}`);
  }

  /** 把轉錯的那一下轉回來 */
  async bounce(move, text) {
    this.stage.say(text, 'bad', 3200);
    this.emit('wrong');
    this.bouncing = true;
    const ticket = ++this.ticket;
    await wait(140);
    if (ticket !== this.ticket) return;
    await this.stage.turn(invertMove(move), 190);
    if (ticket !== this.ticket) return;
    this.bouncing = false;
    this.refresh();
  }

  /** 播放前先收回還沒湊完的轉動 */
  dropPending() {
    if (!this.pending.length) return;
    this.pending = [];
    this.stage.setState(this.state);
  }
}
