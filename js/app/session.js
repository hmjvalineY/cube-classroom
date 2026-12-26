// 使用者手上「這一顆」方塊：起始狀態、走過的每一步、復原與重做。
// 自由轉、一步步解、進階模擬三個分頁共用同一顆。
import { SOLVED, apply, applyAll, countMoves, isSolved, parseMove } from '../core/cube.js';
import { save, store } from './store.js';

export class Session {
  constructor() {
    this.listeners = new Set();
    this.start = SOLVED;      // 這一題的起始狀態
    this.scramble = null;     // { kind, moves, up, front }
    this.hist = [];           // [{ move, tag }]；tag 是進階模擬的段落名稱
    this.future = [];         // 可重做的步驟
    this.state = SOLVED;
    this.clean = false;       // 只有自己動手、沒用過解答的題目才計時
    this.routes = [];         // 這一題存下來的方案：[{ hist, count, solved }]
    this.restore();
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(reason) { this.persist(); this.listeners.forEach((fn) => fn(reason)); }

  /** 換一題 */
  begin(state, scramble = null) {
    this.start = state;
    this.state = state;
    this.scramble = scramble;
    this.hist = [];
    this.future = [];
    this.routes = [];
    this.clean = Boolean(scramble);
    this.emit('begin');
  }

  push(move, tag = null) {
    this.hist.push({ move, tag });
    this.future = [];
    if (tag) this.clean = false;
    this.state = apply(this.state, move);
    this.emit('move');
  }

  /** 回上一步：回傳要播放的反向轉法 */
  undo() {
    const e = this.hist.pop();
    if (!e) return null;
    this.future.push(e);
    this.state = applyAll(this.start, this.hist.map((x) => x.move));
    this.emit('undo');
    return e;
  }

  redo() {
    const e = this.future.pop();
    if (!e) return null;
    this.hist.push(e);
    this.state = apply(this.state, e.move);
    this.emit('redo');
    return e;
  }

  /** 退回到第 n 步之後 */
  rewind(n) {
    this.future.push(...this.hist.splice(n).reverse());
    this.state = applyAll(this.start, this.hist.map((x) => x.move));
    this.emit('rewind');
  }

  /** 以解題播放器的進度取代目前進度：base 是開始看解答時的步驟 */
  adopt(base, moves, tagOf) {
    this.hist = [...base, ...moves.map((move, i) => ({ move, tag: tagOf ? tagOf(i) : null }))];
    this.future = [];
    this.state = applyAll(this.start, this.hist.map((x) => x.move));
    if (moves.length) this.clean = false;
    this.emit('adopt');
  }

  // ---------- 方案（進階模擬） ----------

  saveRoute() {
    this.routes.push({ hist: [...this.hist], count: countMoves(this.moves), solved: this.solved });
    this.emit('routes');
  }
  loadRoute(i) {
    this.hist = [...this.routes[i].hist];
    this.future = [];
    this.state = applyAll(this.start, this.moves);
    this.clean = false;
    this.emit('adopt');
  }
  dropRoute(i) { this.routes.splice(i, 1); this.emit('routes'); }

  get solved() { return isSolved(this.state); }
  get moves() { return this.hist.map((x) => x.move); }

  persist() {
    store.session = { start: Array.from(this.start), hist: this.hist, scramble: this.scramble, clean: this.clean, routes: this.routes };
    save();
  }

  restore() {
    const s = store.session;
    try {
      if (!s || s.start.length !== 54 || new Set(s.start).size !== 54) return;
      s.hist.forEach((e) => parseMove(e.move));
      this.start = Uint8Array.from(s.start);
      this.hist = s.hist;
      this.scramble = s.scramble;
      this.routes = s.routes || [];
      this.clean = false; // 重新開啟頁面後不接續計時
      this.state = applyAll(this.start, this.moves);
    } catch { /* 舊資料格式不符就從完成狀態開始 */ }
  }
}
