// Optional real-browser smoke test, using Edge and Node's built-in WebSocket.
// Uses a separate temporary profile; never touches your normal browser profile.
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
const root = path.resolve(import.meta.dirname, '..');
const profile = await mkdtemp(path.join(tmpdir(), 'pause-browser-check-'));
const browser = spawn(process.env.PAUSE_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
  `--user-data-dir=${profile}`, `--disable-extensions-except=${root}`, `--load-extension=${root}`, 'about:blank'
], {stdio: 'ignore', windowsHide: true});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
let socket;
try {
  let port;
  for (let i = 0; i < 50; i++) {
    try { port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); break; } catch { await wait(200); }
  }
  if (!port) throw new Error('Browser did not expose a debugging port.');
  const endpoint = `http://127.0.0.1:${port}`;
  let targets;
  let worker;
  for (let i = 0; i < 50; i++) {
    targets = await (await fetch(`${endpoint}/json/list`)).json();
    worker = targets.find(t => t.type === 'service_worker' && new URL(t.url).pathname === '/scripts/background.js');
    if (worker) break;
    await wait(200);
  }
  if (!worker) throw new Error('The browser did not load the unpacked extension. Use README manual checks.');
  const extensionRoot = new URL('/', worker.url).href;
  const target = targets.find(t => t.type === 'page' && t.url === 'about:blank') ||
    await (await fetch(`${endpoint}/json/new?about:blank`, {method:'PUT'})).json();
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, {once:true}); socket.addEventListener('error', reject, {once:true}); });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (pending.has(message.id)) { const {resolve, reject, timeout} = pending.get(message.id); clearTimeout(timeout); pending.delete(message.id); message.error ? reject(new Error(message.error.message)) : resolve(message.result); }
  });
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 10000);
      pending.set(id, {resolve, reject, timeout}); socket.send(JSON.stringify({id, method, params}));
    });
  }
  async function evaluate(expression) {
    const result = await cdp('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  async function until(expression) {
    for (let i = 0; i < 50; i++) { try { if (await evaluate(expression)) return; } catch {} await wait(100); }
    throw new Error(`Browser condition failed: ${expression}`);
  }
  async function snapshot(name) {
    console.log('Capturing '+name);
    await cdp('Page.bringToFront');
    await evaluate(`document.getAnimations().filter(a => !a.effect?.target?.classList?.contains('countdown-fill')).forEach(a => a.finish())`);
    const shot = await cdp('Page.captureScreenshot', {format:'png', captureBeyondViewport:false});
    await writeFile(path.join(profile, name+'.png'), Buffer.from(shot.data,'base64'));
  }
  const errors = [];
  socket.addEventListener('message', event => { const m = JSON.parse(event.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text); });
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', {width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate', {url: `${extensionRoot}pages/options.html`});
  await until(`document.querySelector('#protection-badge')?.textContent === 'On'`);
  assert.equal(await evaluate(`document.querySelector('#recent-empty').hidden`), false);
  assert.equal(await evaluate(`document.querySelector('#settings') === null`), true);
  await evaluate(`document.querySelector('a[href="settings.html"]').click()`);
  await until(`document.querySelector('#activity')?.value.length > 0`);
  await evaluate(`document.querySelector('#custom').value = 'example.com'; document.querySelector('#reason').value = 'More time for the people I care about.'; document.querySelector('#settings').requestSubmit()`);
  await until(`document.querySelector('#status')?.textContent === 'Your plan is saved.'`);
  const settingsShot = await cdp('Page.captureScreenshot', {format:'png',captureBeyondViewport:true});
  await writeFile(path.join(profile, 'settings-preview.png'), Buffer.from(settingsShot.data, 'base64'));
  await cdp('Page.navigate', {url:'https://example.com/'});
  await until(`location.href.includes('/pause.html?site=example.com') && document.querySelector('#explanation')?.textContent.includes('block')`);
  assert.equal(await evaluate(`document.querySelector('#cooling').hidden`), true);
  assert.equal(await evaluate(`document.querySelector('#activity').hidden`), false);
  await cdp('Emulation.setDeviceMetricsOverride', {width:1280,height:1000,deviceScaleFactor:1,mobile:false});
  const screenshot = await cdp('Page.captureScreenshot', {format:'png',captureBeyondViewport:true});
  const screenshotPath = path.join(profile, 'pause-preview.png');
  await writeFile(screenshotPath, Buffer.from(screenshot.data, 'base64'));
  await evaluate(`document.querySelector('#leave').click()`);
  await until(`location.href.endsWith('/left.html')`);
  await snapshot('left-preview');
  await cdp('Page.navigate', {url: `${extensionRoot}pages/options.html`});
  await until(`document.querySelector('#left')?.textContent === '1'`);
  assert.equal(await evaluate(`document.querySelector('#left').textContent`), '1');
  assert.equal(await evaluate(`document.querySelector('#reason').textContent`), 'More time for the people I care about.');
  assert.equal(await evaluate(`document.querySelectorAll('#chart .chart-day').length`), 7);
  assert.equal(await evaluate(`document.querySelectorAll('#recent tr').length`), 1);
  assert.equal(await evaluate(`document.querySelector('[data-metric="left"] .metric-change span').textContent`), 'No baseline');
  // A fixture outside the seven-day range verifies date filtering in this disposable profile.
  await evaluate(`(async()=>{const {events}=await chrome.storage.local.get('events');events.push({id:'older-fixture',site:'example.org',startedAt:Date.now()-10*86400000,actions:['left']});await chrome.storage.local.set({events});})()`);
  await evaluate(`document.querySelector('#period').click();document.querySelector('#period-options [data-days="30"]').click()`);
  await until(`document.querySelector('#left')?.textContent === '2'`);
  assert.equal(await evaluate(`document.querySelectorAll('#chart .chart-day').length`), 30);
  assert.equal(await evaluate(`document.querySelector('[data-metric="left"] .metric-baseline').textContent`), '0 in previous 30 days');
  await evaluate(`document.querySelector('#period').click();document.querySelector('#period-options [data-days="7"]').click()`);
  await until(`document.querySelector('#left')?.textContent === '1'`);
  assert.equal(await evaluate(`document.querySelector('[data-metric="left"] .metric-baseline').textContent`), '1 in previous 7 days');
  assert.equal(await evaluate(`document.querySelector('[data-metric="left"] .metric-change span').textContent === new Intl.NumberFormat(undefined, {style:'percent', minimumFractionDigits:2}).format(0)`), true);
  await cdp('Emulation.setDeviceMetricsOverride', {width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  // Settle first-load animations for deterministic visual snapshots in headless mode.
  await evaluate(`document.getAnimations().forEach(animation => animation.finish())`);
  const dashboardShot = await cdp('Page.captureScreenshot', {format:'png',captureBeyondViewport:true});
  await writeFile(path.join(profile, 'dashboard-preview.png'), Buffer.from(dashboardShot.data, 'base64'));
  await cdp('Emulation.setDeviceMetricsOverride', {width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  const mobileShot = await cdp('Page.captureScreenshot', {format:'png',captureBeyondViewport:true});
  await writeFile(path.join(profile, 'dashboard-mobile.png'), Buffer.from(mobileShot.data, 'base64'));
  await cdp('Page.navigate', {url: `${extensionRoot}pages/settings.html`});
  await until(`document.querySelector('#activity')?.value.length > 0`);
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  await cdp('Emulation.setDeviceMetricsOverride', {width:1440,height:1100,deviceScaleFactor:1,mobile:false});
  await evaluate(`document.querySelector('#mode').value='cooldown'; document.querySelector('#mode').dispatchEvent(new Event('change')); document.querySelector('#minutes').value='prototype'; document.querySelector('#maxAccessMinutes').value='12'; document.querySelector('#settings').requestSubmit()`);
  await until(`document.querySelector('#status')?.textContent === 'Your plan is saved.'`);
  await cdp('Page.navigate', {url:'https://example.com/'});
  await until(`document.querySelector('#cooling')?.hidden === false`);
  const savedDelay = await evaluate(`chrome.storage.local.get('settings').then(s=>s.settings.minutes*60000)`);
  assert.equal(savedDelay, 10000);
  await until(`['00:10', '00:09'].includes(document.querySelector('#timer .countdown-time')?.textContent)`);
  assert.equal(await evaluate(`document.querySelector('#timer .countdown-track').getBoundingClientRect().height`), 8);
  assert.equal(await evaluate(`document.querySelector('.coping-actions').nextElementSibling.id`), 'activity');
  assert.ok(await evaluate(`document.querySelector('#stop-checkin').checkVisibility() && !document.querySelector('#stop-checkin').open`));
  await evaluate(`chrome.storage.local.set({cooldown:{until:Date.now()+4000}})`);
  await evaluate(`document.querySelector('#leave').click()`);
  await until(`location.pathname.endsWith('/left.html')`);
  assert.equal(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown)`), null);
  await cdp('Page.navigate', {url:'https://example.com/'});
  await until(`document.querySelector('#cooling')?.hidden === false`);
  assert.ok(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown.until-Date.now() > 8000)`));
  await wait(10500);
  await until(`document.querySelector('form.access-menu')?.checkVisibility() === true`);
  // Render the bar in both surfaces from one authoritative deadline.
  await cdp('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await evaluate(`chrome.storage.local.set({cooldown:{until:Date.now()+8000}})`);
  await until(`document.querySelector('#timer .countdown-fill')?.getAnimations().length === 1`);
  const deadline = await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown.until)`);
  const barShot = await cdp('Page.captureScreenshot', {format:'png',captureBeyondViewport:true});
  await writeFile(path.join(profile, 'countdown-preview.png'), Buffer.from(barShot.data, 'base64'));
  await cdp('Page.navigate', {url: `${extensionRoot}pages/popup.html`});
  // Start narrow to catch the toolbar's intrinsic-size regression, then emulate its expanded viewport.
  await cdp('Emulation.setDeviceMetricsOverride', {width:240,height:600,deviceScaleFactor:1,mobile:false});
  await until(`document.querySelector('#popup-timer')?.hidden === false`);
  assert.equal(await evaluate(`document.documentElement.getBoundingClientRect().width`), 384);
  await cdp('Emulation.setDeviceMetricsOverride', {width:384,height:600,deviceScaleFactor:1,mobile:false});
  assert.equal(await evaluate(`document.querySelector('#popup-timer .countdown-track').getBoundingClientRect().height`), 8);
  assert.equal(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown.until)`), deadline);
  assert.equal(await evaluate(`document.querySelector('#popup-timer .countdown-fill').getAnimations().length`), 1);
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
  const popupShot = await cdp('Page.captureScreenshot', {format:'png',captureBeyondViewport:true});
  await writeFile(path.join(profile, 'popup-timer-preview.png'), Buffer.from(popupShot.data, 'base64'));
  await cdp('Page.reload');
  await until(`document.querySelector('#popup-timer')?.hidden === false`);
  assert.equal(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown.until)`), deadline);
  await cdp('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await cdp('Page.reload');
  await until(`document.querySelector('#popup-timer')?.hidden === false`);
  await until(`document.querySelector('#popup-timer .countdown-fill')?.getAnimations().length === 0`);
  await evaluate(`chrome.storage.local.set({cooldown:{until:Date.now()-1000}})`);
  await until(`document.querySelector('.completion-message')?.textContent === 'Cooling-off period complete'`);
  assert.equal(await evaluate(`document.querySelector('#popup-timer').hidden`), true);
  assert.equal(await evaluate(`document.querySelector('form.access-menu').hidden`), false);
  await snapshot('popup-access-preview');
  assert.equal(await evaluate(`document.querySelector('.access-duration').value`), '');
  assert.deepEqual(await evaluate(`Array.from(document.querySelector('.access-duration').options,o=>o.value)`), ['', ...Array.from({length:12}, (_, i) => String(i + 1))]);
  assert.equal(await evaluate(`document.querySelector('.access-site')`), null);
  assert.equal(await evaluate(`document.querySelector('.confirm-access').disabled`), true);
  assert.equal(await evaluate(`chrome.storage.session.get('grants').then(s=>Object.keys(s.grants || {}).length)`), 0);
  await evaluate(`chrome.storage.local.set({cooldown:null})`);
  await until(`document.querySelector('#popup-timer')?.hidden === true`);
  await until(`document.querySelector('#cooldown-heading')?.textContent === 'No active cooling-off period'`);
  await cdp('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
  await cdp('Emulation.setDeviceMetricsOverride', {width:1280,height:1000,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate', {url:'https://example.com/'});
  await until(`document.querySelector('#cooling')?.hidden === false`);
  // Advance the stored deadline to exercise the post-deadline path without a minute-long wait.
  await evaluate(`chrome.storage.local.set({cooldown:{until:Date.now()-1000}})`);
  await until(`document.querySelector('.completion-message')?.textContent === 'Cooling-off period complete'`);
  assert.equal(await evaluate(`document.querySelector('#timer').hidden`), true);
  assert.equal(await evaluate(`document.querySelector('form.access-menu').hidden`), false);
  await until(`document.querySelector('.access-duration')?.disabled === false`);
  await snapshot('access-preview');
  await evaluate(`document.querySelector('.access-duration').value='5';document.querySelector('.access-duration').dispatchEvent(new Event('change'))`);
  assert.equal(await evaluate(`document.querySelector('.access-destination').textContent`), 'Access to example.com');
  assert.equal(await evaluate(`document.querySelector('.confirm-access').textContent`), 'Continue for 5 minutes');
  await evaluate(`document.querySelector('.confirm-access').click()`);
  await until(`location.hostname === 'example.com'`);
  // Verify the popup confirms access to a selected paused tab, rather than replacing an unrelated tab.
  await cdp('Page.navigate', {url: `${extensionRoot}pages/popup.html`});
  await until(`document.querySelector('#options')?.textContent === 'Open my plan & activity'`);
  const pausedTabId = await evaluate(`chrome.tabs.create({url:chrome.runtime.getURL('pages/pause.html?site=example.com'),active:true}).then(t=>t.id)`);
  await until(`chrome.storage.local.get('cooldown').then(s=>!!s.cooldown)`);
  await until(`document.querySelector('#stop-checkin')?.checkVisibility() && document.querySelector('#popup-activity')?.checkVisibility()`);
  const beforeRating = await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown.until)`);
  await evaluate(`document.querySelector('#stop-checkin summary').click(); document.querySelector('[data-rating="strong"]').click()`);
  await until(`chrome.storage.local.get('checkins').then(s=>s.checkins?.[0]?.rating === 'strong')`);
  assert.equal(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown.until)`), beforeRating);
  await evaluate(`chrome.storage.local.set({cooldown:{until:Date.now()-1000}})`);
  await until(`document.querySelector('.access-duration')?.disabled === false && !document.querySelector('form.access-menu').hidden`);
  await evaluate(`document.querySelector('#popup-leave').click()`);
  await until(`chrome.tabs.query({}).then(tabs=>tabs.some(t=>t.id===${pausedTabId} && t.url.endsWith('/left.html')))`);
  assert.equal(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown)`), null);
  await until(`document.querySelector('#cooldown-heading')?.textContent === 'No active cooling-off period'`);
  assert.ok(await evaluate(`document.querySelector('#stop-checkin').hidden`));
  await evaluate(`chrome.tabs.update(${pausedTabId},{url:chrome.runtime.getURL('pages/pause.html?site=example.com')})`);
  await until(`chrome.storage.local.get('cooldown').then(s=>s.cooldown?.until>Date.now())`);
  await evaluate(`chrome.storage.local.set({cooldown:{until:Date.now()-1000}})`);
  await until(`document.querySelector('.access-duration')?.disabled === false && !document.querySelector('form.access-menu').hidden`);
  assert.equal(await evaluate(`document.querySelector('.confirm-access').disabled`), true);
  await evaluate(`document.querySelector('.access-duration').value='12';document.querySelector('.access-duration').dispatchEvent(new Event('change'));window.close=()=>{};document.querySelector('.confirm-access').click()`);
  await until(`chrome.tabs.query({}).then(tabs=>tabs.some(t=>t.id===${pausedTabId} && t.url==='https://example.com/'))`);
  const grantTime = await evaluate(`chrome.storage.session.get('grants').then(s=>s.grants['example.com']-Date.now())`);
  assert.ok(grantTime > 11*60000 && grantTime <= 12*60000);
  // Stop mode leaves the site blocked and offers an immediate, opt-in check-in.
  await evaluate(`chrome.runtime.sendMessage({type:'state'}).then(r=>chrome.runtime.sendMessage({type:'save',settings:{...r.data.settings,mode:'block'}}))`);
  await cdp('Page.navigate', {url: extensionRoot+'pages/pause.html?site=example.com'});
  await until(`document.querySelector('#pause-heading')?.textContent === 'This site is blocked'`);
  assert.equal(await evaluate(`document.querySelector('#cooling').hidden`), true);
  assert.equal(await evaluate(`document.querySelector('#stop-checkin').open`), false);
  assert.equal(await evaluate(`chrome.storage.local.get('cooldown').then(s=>s.cooldown)`), null);
  await evaluate(`document.querySelector('#stop-checkin summary').click(); document.querySelector('.urge-checkin button').click()`);
  await until(`document.querySelector('#checkin-completion')?.checkVisibility()`);
  await until(`chrome.storage.local.get('checkins').then(s=>s.checkins?.[0]?.rating === 'mild')`);
  assert.equal(await evaluate(`document.querySelector('form.access-menu').hidden`), true);
  await snapshot('checkin-preview');
  await cdp('Page.navigate', {url: extensionRoot+'pages/popup.html'});
  await until(`document.querySelector('#options')?.textContent === 'Open my plan & activity'`);
  await evaluate(`chrome.tabs.create({url:chrome.runtime.getURL('pages/pause.html?site=example.com'),active:true})`);
  await cdp('Page.reload');
  await until(`document.querySelector('#stop-checkin')?.hidden === false`);
  assert.equal(await evaluate(`document.querySelector('#stop-checkin').open`), false);
  assert.equal(await evaluate(`document.querySelector('#popup-timer').hidden`), true);
  await evaluate(`document.querySelector('#stop-checkin summary').click()`);
  assert.equal(await evaluate(`document.querySelector('.urge-checkin button').checkVisibility()`), true);
  assert.equal(await evaluate(`chrome.storage.session.get('grants').then(s=>Object.keys(s.grants||{}).length)`), 0);
  await snapshot('popup-checkin-preview');
  assert.deepEqual(errors, []);
  console.log('PASS: dashboard navigation, empty state, saved reminder, live data, 7/30-day filters, mobile overflow, redirect, block mode, coping action, leave tracking, cooldown gate, and temporary access.');
  console.log(`Dashboard screenshot: ${path.join(profile, 'dashboard-preview.png')}`);
  console.log(`Countdown and popup checks passed. Popup screenshot: ${path.join(profile, 'popup-timer-preview.png')}`);
  console.log(`Screenshot: ${screenshotPath}`);
  console.log(`Temporary browser profile: ${profile}`);
} finally {
  console.log('Visual check profile: '+profile);
  socket?.close();
  browser.kill();
}
