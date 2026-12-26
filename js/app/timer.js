// 自動計時：打亂後第一次轉動開始，還原時停止。用過解答或提示的題目不計。
import { countMoves } from '../core/cube.js';
import { save, store } from './store.js';

export class Timer {
  constructor(session) {
    this.session = session;
    this.phase = 'off'; // off 不計時／ready 等第一轉／running 計時中／done 完成
    this.ms = 0;
    this.from = 0;
    this.record = false; // 這次是不是最佳紀錄
    session.on((reason) => this.update(reason));
  }

  update(reason) {
    const s = this.session;
    if (reason === 'begin' || (reason === 'rewind' && !s.hist.length && this.phase !== 'off')) {
      this.phase = s.clean ? 'ready' : 'off';
      this.ms = 0;
      this.record = false;
      return;
    }
    if (!s.clean) { this.phase = 'off'; return; }
    if (reason === 'move' && this.phase === 'ready') { this.phase = 'running'; this.from = performance.now(); }
    if (this.phase === 'running' && s.solved) {
      this.ms = performance.now() - this.from;
      this.phase = 'done';
      if (s.scramble?.kind === 'full') {
        this.record = store.times.length > 0 && this.ms < Timer.best.ms;
        store.times.push({ ms: Math.round(this.ms), moves: countMoves(s.moves), at: Date.now() });
        store.times = store.times.slice(-200);
        save();
      }
    }
  }

  get now() { return this.phase === 'running' ? performance.now() - this.from : this.ms; }
  static get best() { return store.times.reduce((a, b) => (!a || b.ms < a.ms ? b : a), null); }
}
