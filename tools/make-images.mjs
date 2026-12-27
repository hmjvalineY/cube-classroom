// 用網頁自己的 3D 方塊畫出 App 圖示，並拍下說明文件與安裝畫面用的截圖。
// 只有想換圖示、或畫面改了想重拍時才需要重跑：
//   node tools/make-images.mjs
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { randomState } from '../js/core/cubie.js';
import { launch, sleep } from '../tests/browser/driver.mjs';
import { seeded } from '../tests/util.mjs';
import { ROOT } from './serve.mjs';

const ICONS = [
  { file: 'icon-192.png', size: 192, round: true, zoom: 1 },
  { file: 'icon-512.png', size: 512, round: true, zoom: 1 },
  { file: 'maskable-192.png', size: 192, zoom: 0.92 },
  { file: 'maskable-512.png', size: 512, zoom: 0.92 },
  { file: 'apple-touch-icon.png', size: 180, zoom: 1 },
];

const browser = await launch();
const page = await browser.newPage({ width: 1100, height: 1100 });
await page.goto('./manifest.webmanifest'); // 只要是同一個網站的頁面，就能載入模組
for (const { file, size, round, zoom } of ICONS) {
  const data = await page.eval(`(async () => {
    const { CubeView } = await import('/js/view/cubeview.js');
    const big = 1024; // 先畫大再縮小，邊緣比較平滑
    const c = document.createElement('canvas');
    c.style.cssText = 'position:fixed;left:0;top:0;width:' + big + 'px;height:' + big + 'px';
    document.body.append(c);
    const v = new CubeView(c);
    v.zoom = ${zoom};
    v.groundMesh.count = 0; // 圖示不需要墊子的框線
    v.anim = { axis: 1, layers: [1], angle: -0.5 }; // 頂層轉到一半
    v.draw(performance.now());
    let src = c, w = big;
    while (w / 2 >= ${size}) { const t = document.createElement('canvas'); t.width = t.height = w / 2; t.getContext('2d').drawImage(src, 0, 0, w / 2, w / 2); src = t; w /= 2; }
    const out = document.createElement('canvas');
    out.width = out.height = ${size};
    const g = out.getContext('2d');
    g.beginPath();
    g.roundRect(0, 0, ${size}, ${size}, ${round ? size * 0.22 : 0});
    g.clip();
    const bg = g.createRadialGradient(${size / 2}, ${size * 0.46}, 0, ${size / 2}, ${size * 0.46}, ${size * 0.75});
    bg.addColorStop(0, '#3a5b6a');
    bg.addColorStop(1, '#142028');
    g.fillStyle = bg;
    g.fillRect(0, 0, ${size}, ${size});
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, ${size}, ${size});
    v.anim = null;
    c.remove();
    return out.toDataURL('image/png').split(',')[1];
  })()`);
  writeFileSync(path.join(ROOT, 'icons', file), Buffer.from(data, 'base64'));
  console.log(`icons/${file}`);
}

const ready = '!!window.cubeClassroom';
const wide = await browser.newPage({ width: 1280, height: 800 });
await wide.goto('./#/play');
await wide.until(ready);
await wide.eval(`cubeClassroom.session.begin(Uint8Array.from(${JSON.stringify(Array.from(randomState('full', seeded(8))))})); location.hash = '#/solve'`);
await wide.until(`!!document.querySelector('.step-card') && [...document.querySelectorAll('.seg small')].every((x) => x.textContent)`);
await wide.eval(`(() => { const p = cubeClassroom.player; const s = p.script.steps.findIndex((x) => x.stage === 1 && x.parts.some((y) => y.moves.length >= 4)); p.goto(s, 0); while (!/^[RUF]/.test(p.expected)) p.goto(p.s, p.m + 1); })()`);
await sleep(900);
await wide.shot(path.join(ROOT, 'docs/wide.png'));
await wide.eval(`document.querySelector('.tool.mode').click()`);
await sleep(900);
await wide.shot(path.join(ROOT, 'docs/simple.png'));

const narrow = await browser.newPage({ width: 390, height: 844, dpr: 2, mobile: true });
await narrow.goto('./#/learn/step3');
await narrow.until(ready);
await narrow.eval(`cubeClassroom.player.goto(0, 1)`);
await sleep(900);
await narrow.shot(path.join(ROOT, 'docs/narrow.png'));
console.log('docs/wide.png、docs/simple.png、docs/narrow.png');
await browser.close();
