// 離線檔案清單：sw.js 必須和目前的檔案一致，網頁用到的每個檔案都要在清單裡。
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { buildSW } from '../tools/build-sw.mjs';
import { ROOT } from '../tools/serve.mjs';
import { check, report } from './util.mjs';

const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const { files, changed } = await buildSW({ write: false });
check('sw.js 是最新的（請執行 node tools/build-sw.mjs）', !changed);

// 從 index.html 一路追蹤 import，確認沒有漏掉的檔案
const seen = new Set();
const visit = (file) => {
  if (seen.has(file)) return;
  seen.add(file);
  check(`${file} 存在而且會離線保存`, existsSync(path.join(ROOT, file)) && files.includes(file));
  if (!file.endsWith('.js') || !existsSync(path.join(ROOT, file))) return;
  for (const [, to] of read(file).matchAll(/(?:from\s+|import\(|new URL\()'(\.[^']+)'/g)) visit(path.posix.join(path.posix.dirname(file), to));
};
for (const [, to] of read('index.html').matchAll(/(?:href|src)="([^":#]+)"/g)) visit(to);
const manifest = JSON.parse(read('manifest.webmanifest'));
for (const { src } of [...manifest.icons, ...manifest.shortcuts.flatMap((s) => s.icons)]) visit(src);
check('manifest 不寫 id（id 從網域根目錄算起，同網域的好幾個 App 會互撞）', !('id' in manifest) && manifest.start_url === './');
for (const { src } of manifest.screenshots) check(`${src} 存在`, existsSync(path.join(ROOT, src)));
for (const f of files.filter((x) => x.startsWith('js/'))) check(`${f} 有被用到`, seen.has(f));
for (const f of files.filter((x) => /\.(js|css|html|webmanifest)$/.test(x))) check(`${f} 沒有連到外部網站`, !/(?:src|href|url|import|fetch)\s*[=(:]\s*["']?https?:/i.test(read(f)));

report('離線檔案');
