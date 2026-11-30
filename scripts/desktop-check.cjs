// Drives the built app (dist/) in a hidden Electron window, the way the desktop shortcut runs it, and reports
// what the new labs print. Run: node_modules/electron/dist/electron.exe <this file>
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A throwaway profile, so the check never touches the learner's saved progress.
app.setPath('userData', fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'ka-desktop-check-')));

const TERM = (cmd) => `(() => {
  const el = document.querySelector('input[aria-label="Terminal buyrug\\'i"]');
  if (!el) return 'NO TERMINAL INPUT';
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  set.call(el, ${JSON.stringify(cmd)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  return 'sent';
})()`;

const SIEM = (q) => `(() => {
  const el = document.querySelector('textarea');
  if (!el) return 'NO QUERY BOX';
  const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
  set.call(el, ${JSON.stringify(q)});
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  return 'sent';
})()`;

const CLICK_TAB = (label) => `(() => { const b = [...document.querySelectorAll('button, [role=tab]')].find((x) => x.textContent.trim() === ${JSON.stringify(label)}); if (b) { b.click(); return 'clicked'; } return 'no tab'; })()`;
const TEXT = `document.querySelector('main')?.innerText ?? document.body.innerText`;

app.whenReady().then(async () => {
  const result = {};
  const win = new BrowserWindow({ show: false, width: 1320, height: 880, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false } });
  const errors = [];
  win.webContents.on('console-message', (_e, level, message) => { if (level >= 2) errors.push(message.slice(0, 300)); });
  const js = (code) => win.webContents.executeJavaScript(code, true);
  await win.loadFile(path.join(ROOT, 'dist', 'index.html'));
  await js(`localStorage.setItem('kiberakademiya:settings', JSON.stringify({ state: { onboarded: true }, version: 1 })); location.reload(); 1`);
  await sleep(1500);

  const openLab = async (id) => {
    await js(`location.hash = '#/lab/${id}'; 1`);
    await sleep(2500);
  };

  // PHP lab: runtime load inside a file:// worker, a one-liner, the first task, an endless loop stopped by the watchdog.
  await openLab('php01-php');
  for (let i = 0; i < 30; i++) {
    const t = await js(TEXT);
    if (!/yuklanmoqda|Yuklanmoqda/.test(t)) break;
    await sleep(1000);
  }
  result.phpTab = await js(CLICK_TAB('Terminal'));
  await sleep(500);
  result.phpSend1 = await js(TERM('php -v'));
  await sleep(4000);
  await js(TERM(`php -r 'echo 2 ** 10;'`));
  await sleep(3000);
  const t0 = Date.now();
  await js(TERM(`php -r 'while (true) {}'`));
  let loopText = '';
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    loopText = await js(TEXT);
    if (loopText.includes('Maximum execution time')) break;
  }
  result.phpLoopSeconds = Math.round((Date.now() - t0) / 1000);
  await js(TERM(`php -r 'echo "keyin ishladi";'`));
  await sleep(3000);
  const phpText = await js(TEXT);
  result.php = {
    version: /PHP 8\.3\.\d+ \(cli\)/.test(phpText),
    oneLiner: phpText.includes('1024'),
    task1Done: /2-topshiriq/.test(phpText),
    loopStopped: loopText.includes('Maximum execution time'),
    afterLoop: phpText.includes('keyin ishladi'),
  };

  // Detection labs.
  await openLab('dt01-veb-hujumlar');
  await js(SIEM('index=waf | stats count by category'));
  await sleep(1500);
  const w = await js(TEXT);
  result.dt01 = { sqliRow: /sqli\s+\d+/.test(w), task2: /2-topshiriq/.test(w) || /natija/.test(w), snippet: (w.match(/category[\s\S]{0,160}/) || [''])[0] };

  await openLab('dt02-ad-hujumlar');
  await js(SIEM('SecurityEvent | where EventID == 4769 and TicketEncryptionType == "0x17" | summarize dcount(ServiceName) by TargetUserName'));
  await sleep(1500);
  const a = await js(TEXT);
  result.dt02 = { kergasheva3: /k\.ergasheva\s+3/.test(a), snippet: (a.match(/TargetUserName[\s\S]{0,120}/) || [''])[0] };

  await openLab('dt03-linux-iz');
  await js(TERM('ss -tlnp'));
  await sleep(1500);
  const l = await js(TEXT);
  result.dt03 = { port: l.includes(':31337'), kworkerd: l.includes('kworkerd') };

  await openLab('hs01-hisobot');
  result.hs01Editor = /hisobot\.md/.test(await js(TEXT));
  await js(CLICK_TAB('Terminal'));
  await sleep(500);
  await js(TERM('cat scope.txt'));
  await sleep(1500);
  const h = await js(TEXT);
  result.hs01 = { scope: h.includes('dev-old.qaydnoma.example.com'), task1Done: /2-topshiriq/.test(h) };

  result.consoleErrors = errors.slice(0, 15);
  console.log(JSON.stringify(result, null, 2));
  app.quit();
});
