// 測試共用的小工具：不依賴任何套件，用 node 直接執行。
import { performance } from 'node:perf_hooks';

let failed = 0, passed = 0;
const started = performance.now();

export function check(name, ok, detail = '') {
  if (ok) { passed++; return true; }
  failed++;
  if (failed <= 20) console.log(`  ✗ ${name}${detail ? `：${detail}` : ''}`);
  return false;
}

export function report(title) {
  const s = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`${failed ? '✗' : '✓'} ${title}：${passed} 項通過${failed ? `、${failed} 項失敗` : ''}（${s} 秒）`);
  process.exitCode = failed ? 1 : 0;
}

/** 可重現的亂數，失敗時才能重跑同一題 */
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const stats = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const avg = s.reduce((a, b) => a + b, 0) / s.length;
  return `平均 ${avg.toFixed(1)}、最少 ${s[0]}、最多 ${s[s.length - 1]}`;
};
