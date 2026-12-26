// 主畫面呼叫背景執行緒用的介面：await solver.solve(state, 'cfop', {...})
let worker = null;
let nextId = 0;
const waiting = new Map();

function start() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: { id, result, error } }) => {
    const w = waiting.get(id);
    waiting.delete(id);
    if (error) w?.reject(new Error(error)); else w?.resolve(result);
  };
  worker.onerror = (e) => {
    e.preventDefault?.();
    waiting.forEach((w) => w.reject(new Error('解題程式沒有載入成功，請重新整理頁面')));
    waiting.clear();
    worker = null; // 下次呼叫時重新啟動
  };
}

const call = (name, ...args) => new Promise((resolve, reject) => {
  if (!worker) start();
  const id = ++nextId;
  waiting.set(id, { resolve, reject });
  worker.postMessage({ id, name, args });
});

export const solver = {
  warmUp: () => call('warmUp'),
  scramble: (kind) => call('scramble', kind),
  solve: (state, method, opts) => call('solve', state, method, opts),
  options: (state) => call('options', state),
  plans: (state, opts) => call('plans', state, opts),
  compare: (state, opts) => call('compare', state, opts),
};
