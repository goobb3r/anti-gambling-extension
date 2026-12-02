import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS} from '../scripts/core.js';

// In-memory Chrome adapter. Tests exercise the real worker, not a duplicate of its logic.
const listeners = {};
const local = {}, session = {}, alarms = new Map();
let dynamicRules = [], sessionRules = [], tabs = [], updates = [];
const clone = value => structuredClone(value);
function storage(data) {
  return {
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter(k => data[k] !== undefined).map(k => [k, clone(data[k])])); },
    async set(values) { Object.assign(data, clone(values)); },
    async remove(key) { delete data[key]; },
    async clear() { for (const key of Object.keys(data)) delete data[key]; },
    async setAccessLevel() {}
  };
}
globalThis.chrome = {
  storage: {local: storage(local), session: storage(session)},
  runtime: {id: 'test', getURL: path => `chrome-extension://test/${path}`, async openOptionsPage() {},
    onMessage: {addListener: f => listeners.message = f}, onInstalled: {addListener: f => listeners.installed = f}, onStartup: {addListener: f => listeners.startup = f}},
  declarativeNetRequest: {
    async getDynamicRules() { return clone(dynamicRules); }, async updateDynamicRules({addRules}) { dynamicRules = clone(addRules); },
    async getSessionRules() { return clone(sessionRules); }, async updateSessionRules({addRules}) { sessionRules = clone(addRules); }
  },
  tabs: {async create(value) { tabs.push({id: tabs.length + 1, ...value}); }, async query() { return clone(tabs); }, async update(id, value) { updates.push({id, ...value}); const tab = tabs.find(t => t.id === id); if (tab) Object.assign(tab, value); },
    onRemoved: {addListener: f => listeners.tabRemoved = f}},
  alarms: {async clear(name) { return alarms.delete(name); }, async create(name, value) { alarms.set(name, value); }, onAlarm: {addListener: f => listeners.alarm = f}}
};
await import('../scripts/background.js');
const sender = {id: 'test', url: 'chrome-extension://test/pages/pause.html', tab: {id: 1}};
function send(type, data = {}, from = sender) {
  return new Promise((resolve, reject) => listeners.message({type, ...data}, from, response => response.error ? reject(new Error(response.error)) : resolve(response.data)));
}
test('worker enforces protection across concurrent tabs, expiry, settings and resets', async () => {
  const settings = {...DEFAULTS, mode: 'cooldown', minutes: 1, maxAccessMinutes: 12, customDomains: ['example.com']};
  tabs = [{id: 1, url: 'https://example.com/path'}, {id: 2, url: 'https://unrelated.test'}];
  await send('save', {settings});
  assert.ok(dynamicRules.some(r => r.condition.requestDomains.includes('example.com')));
  assert.ok(updates.some(u => u.id === 1 && u.url.includes('pause.html')));
  assert.ok(!updates.some(u => u.id === 2));

  const [a, b] = await Promise.all([send('visit', {site: 'example.com'}), send('visit', {site: 'example.com'})]);
  assert.equal(a.cooldown.until, b.cooldown.until);
  assert.equal(a.episodeId, b.episodeId);
  assert.equal(local.events.length, 1);
  await assert.rejects(send('continue', {site: 'example.com', episodeId: a.episodeId}), /not complete/);
  assert.equal(sessionRules.length, 0);

  const deadline = local.cooldown.until;
  await send('clear');
  assert.equal(local.events.length, 0);
  assert.equal(local.cooldown.until, deadline);
  const c = await send('visit', {site: 'example.com'});
  await Promise.all([send('action', {episodeId: c.episodeId, action: 'left'}), send('action', {episodeId: c.episodeId, action: 'left'})]);
  assert.deepEqual(local.events[0].actions, ['left']);
  assert.equal(local.cooldown, null);
  await assert.rejects(send('continue', {site: 'example.com', minutes: 5}), /not complete/);
  const retryTime = Date.now();
  const retry = await send('visit', {site: 'example.com'});
  assert.ok(retry.cooldown.until >= retryTime + 60000);
  assert.equal(retry.episodeId, c.episodeId, 'resetting the timer still groups repeat visits');

  local.cooldown.until = Date.now() - 1;
  for (const minutes of [undefined, 0, 2.5, 13]) {
    await assert.rejects(send('continue', {site: 'example.com', minutes}), /up to 12 minutes/);
  }
  assert.equal(sessionRules.length, 0);
  await assert.rejects(send('continue', {site: 'example.com', minutes: 5, targetTabId: 2}), /no longer available/);
  const beforeGrant = Date.now();
  await send('continue', {site: 'example.com', episodeId: c.episodeId, minutes: 9});
  assert.ok(session.grants['example.com'] >= beforeGrant + 9 * 60000);
  assert.ok(session.grants['example.com'] <= Date.now() + 9 * 60000);
  assert.equal(sessionRules.length, 1);
  assert.deepEqual(sessionRules[0].condition.requestDomains, ['example.com']);
  assert.equal(tabs[0].url, 'https://example.com/');
  assert.equal(local.cooldown, null);
  assert.ok(alarms.has('access-expiry'));

  session.grants['example.com'] = Date.now() - 1;
  listeners.alarm({name: 'access-expiry'});
  await send('state'); // Wait behind the queued alarm handler.
  assert.equal(sessionRules.length, 0);
  assert.ok(tabs[0].url.includes('pause.html'));

  // Toolbar messages have no sender.tab: use only the explicitly selected paused tab.
  const popupSender = {id:'test', url:'chrome-extension://test/pages/popup.html'};
  await send('visit', {site:'example.com'});
  local.cooldown.until = Date.now()-1;
  await send('clear');
  await send('action', {site:'example.com', action:'left'}, popupSender);
  assert.equal(local.cooldown, null, 'the popup can reset a completed timer after activity was cleared');
  for (const minutes of [1, 7, 12]) {
    await send('visit', {site:'example.com'});
    local.cooldown.until = Date.now()-1;
    const start = Date.now();
    await send('continue', {site:'example.com',targetTabId:1,minutes}, popupSender);
    assert.ok(session.grants['example.com'] >= start + minutes*60000);
    assert.ok(session.grants['example.com'] <= Date.now() + minutes*60000);
    session.grants['example.com'] = Date.now()-1;
    listeners.alarm({name:'access-expiry'});
    await send('state');
    assert.ok(tabs[0].url.includes('pause.html'));
  }

  await send('save', {settings: {...settings, enabled: false}});
  assert.equal(dynamicRules.length, 0);
  assert.equal(sessionRules.length, 0);
  await send('save', {settings: {...settings, mode: 'block'}});
  local.cooldown = {until: Date.now() + 60000}; // An old Stop plan may still have a deadline.
  assert.equal((await send('state')).cooldown, null);
  const stopVisit = await send('visit', {site: 'example.com'});
  assert.equal(stopVisit.cooldown, null);
  assert.equal(local.cooldown, null);
  const reopened = await send('visit', {site: 'example.com'});
  assert.equal(reopened.cooldown, null);
  assert.equal(reopened.episodeId, stopVisit.episodeId, 'Stop still groups repeat visits');
  await assert.rejects(send('continue', {site: 'example.com', minutes: 10}), /not complete/);
  assert.equal(sessionRules.length, 0, 'Stop cannot grant access');
  local.settings = {mode: 'cooldown'};
  assert.equal((await send('state')).settings.maxAccessMinutes, 15);
  local.settings = {...settings, maxAccessMinutes: 30};
  assert.equal((await send('state')).settings.maxAccessMinutes, 15);
  local.cooldown = {until: Date.now() - 1};
  await assert.rejects(send('continue', {site: 'example.com', minutes: 16}), /up to 15 minutes/);
  await send('reset');
  assert.deepEqual(local, {});
  assert.ok(dynamicRules.length > 0);
  await assert.rejects(send('continue', {site: 'example.com'}), /not complete/);
});
test('messages from ordinary webpages are rejected', () => {
  assert.equal(listeners.message({type: 'reset'}, {id: 'test', url: 'https://example.com/'}, () => assert.fail('must not respond')), false);
});

test('check-in opens, answers and completion leave protection state intact', async () => {
  const site = 'example.com';
  await send('save', {settings: {...DEFAULTS, mode: 'cooldown', minutes: 1, maxAccessMinutes: 10, customDomains: [site]}});
  const {cooldown, episodeId} = await send('visit', {site});
  const popup = {id: 'test', url: 'chrome-extension://test/pages/popup.html'};
  await send('action', {episodeId, site, action: 'checkin'});
  await send('action', {episodeId, site, action: 'checkin'}, popup);
  assert.deepEqual(local.events[0].actions, ['checkin']);
  assert.deepEqual(await send('checkin-history'), []);
  await assert.rejects(send('action', {episodeId, site, action: 'activity'}), /Unknown action/);
  const started = Date.now();
  await Promise.all([
    send('checkin', {site, episodeId, rating: 'mild'}),
    send('checkin', {site, episodeId, answer: 'strong', completed: true}),
    send('checkin', {site, targetTabId: sender.tab.id, answer: 'strong', completed: true}, popup)
  ]);
  assert.deepEqual(local.events[0].actions, ['checkin', 'checkin-completed']);
  assert.deepEqual(local.checkins.map(entry => entry.rating), ['strong', 'strong', 'mild']);
  assert.ok(local.checkins.every(entry => entry.episodeId === episodeId));
  assert.ok(local.checkins.every(({recordedAt}) => recordedAt >= started && recordedAt <= Date.now()));
  assert.deepEqual(local.cooldown, cooldown);
  await assert.rejects(send('checkin', {site, rating: 'invalid'}), /Choose a valid check-in answer/);
  await assert.rejects(send('checkin', {site: 'unlisted.test', rating: 'mild'}), /no longer covered/);
  await send('clear');
  assert.deepEqual(local.checkins, []);
  assert.deepEqual(local.cooldown, cooldown);
  await send('save', {settings: {...DEFAULTS, customDomains: [site]}});
  await send('checkin', {site, rating: 'moderate'});
  assert.equal(local.checkins[0].rating, 'moderate');
  assert.equal(local.checkins[0].episodeId, undefined);
  assert.equal(local.cooldown, null);
  const extra = {site, question: 'confidence', answer: 'unsure'};
  await assert.rejects(send('checkin', extra), /unavailable here/);
  await send('save', {settings: {...DEFAULTS, customDomains: [site], extendedCheckin: true}});
  const extendedVisit = await send('visit', {site});
  await assert.rejects(send('checkin', extra, popup), /unavailable here/);
  await send('checkin', {...extra, episodeId: extendedVisit.episodeId});
  assert.deepEqual(local.events[0].actions, []);
  await send('checkin', {site, episodeId: extendedVisit.episodeId, question: 'motivation', answer: null, completed: true});
  assert.deepEqual(local.events[0].actions, ['checkin-completed']);
  await send('checkin', {site, episodeId: extendedVisit.episodeId, question: 'motivation', answer: 'escape'});
  const history = await send('checkin-history');
  assert.deepEqual(history.map(({question, answer, rating}) => [question, answer ?? rating]), [
    ['motivation', 'escape'], ['confidence', 'unsure'], [undefined, 'moderate']
  ]);
  assert.deepEqual(history.map(({episodeId}) => episodeId), [extendedVisit.episodeId, extendedVisit.episodeId, undefined]);
  await send('reset');
  assert.equal(local.checkins, undefined);
});

test('a popup check-in is linked to its paused tab even when the same site has a newer visit', async t => {
  const site = 'example.com';
  await send('save', {settings: {...DEFAULTS, customDomains: [site]}});
  const earlier = Date.now() - 31 * 60000;
  const clock = t.mock.method(Date, 'now', () => earlier);
  const oldVisit = await send('visit', {site});
  clock.mock.restore();
  const newVisit = await send('visit', {site}, {...sender, tab: {id: 2}});
  assert.notEqual(oldVisit.episodeId, newVisit.episodeId);

  const popup = {id: 'test', url: 'chrome-extension://test/pages/popup.html'};
  await send('action', {site, targetTabId: sender.tab.id, action: 'checkin'}, popup);
  await send('checkin', {site, targetTabId: sender.tab.id, answer: 'strong', completed: true}, popup);
  assert.deepEqual(local.events.map(({actions}) => actions), [[], ['checkin', 'checkin-completed']]);
  assert.equal(local.checkins[0].episodeId, oldVisit.episodeId);

  listeners.tabRemoved(sender.tab.id);
  await send('state');
  assert.equal(session[`paused-visit:${sender.tab.id}`], undefined);
  await send('reset');
});
