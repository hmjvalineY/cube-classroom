// 無視窗瀏覽器驅動：用本機已安裝的 Edge 或 Chrome（headless），透過 DevTools 協定操作，不需要安裝任何套件。
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { serve } from '../../tools/serve.mjs';

const BROWSERS = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function launch({ root } = {}) {
  const exe = process.env.BROWSER_PATH || BROWSERS.find(existsSync);
  if (!exe) throw new Error('找不到 Edge 或 Chrome');
  const { server, port } = await serve({ port: 0, root });
  const profile = mkdtempSync(path.join(tmpdir(), 'cube-test-'));
  const child = spawn(exe, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking', '--disable-sync', '--mute-audio', '--hide-scrollbars',
    '--force-color-profile=srgb', '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });

  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  await sleep(100);
  const [debugPort, wsPath] = readFileSync(portFile, 'utf8').trim().split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${debugPort}${wsPath}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });

  let id = 0;
  const waiting = new Map(), listeners = new Set();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) {
      const w = waiting.get(m.id);
      waiting.delete(m.id);
      if (m.error) w.no(new Error(`${w.method}: ${m.error.message}`)); else w.ok(m.result);
    } else listeners.forEach((fn) => fn(m));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    const n = ++id;
    waiting.set(n, { ok, no, method });
    ws.send(JSON.stringify({ id: n, method, params, sessionId }));
  });

  const base = `http://localhost:${port}/`;
  const pages = [];

  async function newPage({ width = 1280, height = 800, dpr = 1, mobile = false, dark = false } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const problems = [];
    const onEvent = (m) => {
      if (m.sessionId !== sessionId) return;
      if (m.method === 'Runtime.exceptionThrown') problems.push(`例外：${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
      if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) problems.push(`console.${m.params.type}：${m.params.args.map((a) => a.value ?? a.description).join(' ')}`);
      if (m.method === 'Log.entryAdded' && ['error', 'warning'].includes(m.params.entry.level)) problems.push(`log：${m.params.entry.text} ${m.params.entry.url || ''}`);
    };
    listeners.add(onEvent);
    await Promise.all([call('Page.enable'), call('Runtime.enable'), call('Log.enable'), call('Network.enable')]);
    const page = {
      call, problems, base,
      async viewport(w, h, scale = 1, touch = false) {
        await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: touch });
        await call('Emulation.setTouchEmulationEnabled', { enabled: touch });
      },
      async scheme(value) { await call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] }); },
      async goto(url, wait = 'complete') {
        const target = new URL(url, base).href;
        const loaded = new Promise((ok) => {
          const fn = (m) => { if (m.sessionId === sessionId && m.method === (wait === 'complete' ? 'Page.loadEventFired' : 'Page.domContentEventFired')) { listeners.delete(fn); ok(); } };
          listeners.add(fn);
        });
        await call('Page.navigate', { url: target });
        await Promise.race([loaded, sleep(10000)]);
      },
      async eval(expression) {
        const code = typeof expression === 'function' ? `(${expression})()` : expression;
        const r = await call('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async until(expression, ms = 8000) {
        const t = Date.now();
        for (;;) {
          let v = null;
          try { v = await page.eval(expression); } catch { /* 頁面還沒準備好 */ }
          if (v) return v;
          if (Date.now() - t > ms) throw new Error(`等不到：${expression}`);
          await sleep(50);
        }
      },
      async shot(file, clip) {
        const { data } = await call('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) });
        mkdirSync(path.dirname(file), { recursive: true });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      async mouse(type, x, y, extra = {}) { await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra }); },
      async click(x, y) { await page.mouse('mousePressed', x, y); await page.mouse('mouseReleased', x, y); },
      /** 點選符合選擇器的元素（會先捲到看得見的地方，並確認沒有被其他東西蓋住） */
      async tap(selector) {
        const p = await page.eval(`(() => {
          const el = document.querySelector(${JSON.stringify(selector)});
          if (!el) return { error: '找不到' };
          el.scrollIntoView({ block: 'center', inline: 'center' });
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          const top = document.elementFromPoint(x, y);
          if (!r.width || !(top && (el === top || el.contains(top) || top.contains(el)))) return { error: '被蓋住或看不見：' + (top ? top.outerHTML.slice(0, 120) : '無') };
          return { x, y };
        })()`);
        if (p.error) throw new Error(`${selector} ${p.error}`);
        await page.click(p.x, p.y);
      },
      async dragPath(points, stepMs = 12) {
        await page.mouse('mousePressed', ...points[0]);
        for (const p of points.slice(1)) { await page.mouse('mouseMoved', ...p); await sleep(stepMs); }
        await page.mouse('mouseReleased', ...points[points.length - 1]);
      },
      async drag(x1, y1, x2, y2, n = 10) {
        await page.dragPath(Array.from({ length: n + 1 }, (_, i) => [x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n]));
      },
      async touchDrag(x1, y1, x2, y2, n = 10) {
        await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
        for (let i = 1; i <= n; i++) { await call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x1 + ((x2 - x1) * i) / n, y: y1 + ((y2 - y1) * i) / n }] }); await sleep(12); }
        await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      },
      async key(key, { shift = false, ctrl = false, code } = {}) {
        const modifiers = (shift ? 8 : 0) | (ctrl ? 2 : 0);
        const params = { key, code: code || (key.length === 1 ? `Key${key.toUpperCase()}` : key), modifiers, windowsVirtualKeyCode: key.length === 1 ? key.toUpperCase().charCodeAt(0) : { ArrowLeft: 37, ArrowRight: 39, ' ': 32, Escape: 27, Enter: 13 }[key] || 0 };
        await call('Input.dispatchKeyEvent', { type: 'keyDown', ...params, ...(key.length === 1 && !ctrl ? { text: key } : {}) });
        await call('Input.dispatchKeyEvent', { type: 'keyUp', ...params });
      },
      async offline(on) { await call('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); },
    };
    await page.viewport(width, height, dpr, mobile);
    await page.scheme(dark ? 'dark' : 'light');
    pages.push(page);
    return page;
  }

  async function close() {
    try { await Promise.race([send('Browser.close'), sleep(1500)]); } catch { /* 已關閉 */ }
    ws.close();
    server.closeAllConnections?.();
    server.close();
    if (child.exitCode === null) await Promise.race([new Promise((r) => child.once('exit', r)), sleep(1500)]);
    // 只結束自己開的這個瀏覽器
    if (child.exitCode === null && process.platform === 'win32') spawnSync('taskkill', ['/T', '/F', '/PID', String(child.pid)], { windowsHide: true });
    for (let i = 0; i < 5; i++) { try { rmSync(profile, { recursive: true, force: true }); break; } catch { await sleep(200); } }
  }

  return { newPage, close, base, server };
}
