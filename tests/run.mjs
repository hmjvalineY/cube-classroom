// 一次跑完所有測試。
//   node tests/run.mjs            邏輯與資料（不開瀏覽器）
//   node tests/run.mjs --browser  另外用無視窗的 Edge／Chrome 實際操作
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const run = (file) => new Promise((ok) => {
  const child = spawn(process.execPath, [path.join(dir, file)], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { out += d; });
  child.on('close', (code) => { process.stdout.write(out); ok(code === 0 ? null : file); });
});

const queue = readdirSync(dir).filter((f) => f.endsWith('.test.mjs'));
const failed = [];
await Promise.all(Array.from({ length: Math.max(1, Math.min(3, Math.floor(availableParallelism() / 2))) }, async () => {
  for (let f; (f = queue.shift());) { const bad = await run(f); if (bad) failed.push(bad); }
}));
if (process.argv.includes('--browser')) { const bad = await run('browser/e2e.mjs'); if (bad) failed.push(bad); }
console.log(failed.length ? `\n沒有通過：${failed.join('、')}` : '\n全部通過');
process.exitCode = failed.length ? 1 : 0;
