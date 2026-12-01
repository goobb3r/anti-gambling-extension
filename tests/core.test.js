import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULTS, MAX_DOMAINS, normalizeDomain, matchingDomain, domainsFor, blockRules, validateSettings, beginEpisode, EPISODE_MS} from '../scripts/core.js';
test('domain validation rejects schemes, paths, credentials and malformed hostnames', () => {
  assert.equal(normalizeDomain('https://WWW.Example.com/'), 'example.com');
  for (const input of ['javascript:alert(1)', 'https://user@example.com', 'example.com/path', 'example.com?q=1', '*.com', '-bad.com', 'localhost', 'example.com:8080']) assert.throws(() => normalizeDomain(input));
});
test('subdomains match without matching lookalikes or non-web URLs', () => {
  assert.equal(matchingDomain('https://sports.example.com/play', ['example.com']), 'example.com');
  for (const url of ['https://notexample.com', 'https://example.com.evil.test', 'file://example.com/test', 'bad']) assert.equal(matchingDomain(url, ['example.com']), null);
});
test('custom sites and exclusions build navigation-only rules', () => {
  const settings = {...DEFAULTS, customDomains: ['example.com', 'example.com'], excludedDomains: ['stake.com']};
  assert.equal(domainsFor(settings).filter(d => d === 'example.com').length, 1);
  assert.ok(!domainsFor(settings).includes('stake.com'));
  const rules = blockRules(settings, 'chrome-extension://test/');
  assert.equal(new Set(rules.map(r => r.id)).size, rules.length);
  assert.deepEqual(rules[0].condition.resourceTypes, ['main_frame']);
  assert.ok(rules.every(r => r.action.redirect.url.startsWith('chrome-extension://test/pages/pause.html?site=')));
  assert.deepEqual(blockRules({...settings, enabled: false}, ''), []);
});
test('settings validation refuses unsupported delays and contact URLs', () => {
  assert.throws(() => validateSettings({...DEFAULTS, minutes: 0}));
  assert.throws(() => validateSettings({...DEFAULTS, contact: 'javascript:alert(1)'}));
  assert.equal(validateSettings({...DEFAULTS, minutes: '15'}).minutes, 15);
  assert.equal(validateSettings({...DEFAULTS, minutes: String(1 / 6)}).minutes * 60000, 10000);
  assert.throws(() => validateSettings({...DEFAULTS, mode: 'cooldown'}), /maximum access time/);
  assert.throws(() => validateSettings({...DEFAULTS, mode: 'cooldown', maxAccessMinutes: 16}), /maximum access time/);
  assert.equal(validateSettings({...DEFAULTS, mode: 'cooldown', maxAccessMinutes: 15}).maxAccessMinutes, 15);
  assert.equal(validateSettings({...DEFAULTS, mode: 'cooldown', maxAccessMinutes: 7}).maxAccessMinutes, 7);
});
test('refreshes and simultaneous visits deduplicate for 30 minutes, per site', () => {
  const events = [];
  const first = beginEpisode(events, 'example.com', 1000);
  assert.equal(beginEpisode(events, 'example.com', 2000), first);
  beginEpisode(events, 'other.com', 2000);
  beginEpisode(events, 'example.com', 1000 + EPISODE_MS);
  assert.equal(events.length, 3);
});
test('domain lists keep the first 100 unique entries', () => {
  const customDomains = Array.from({length: MAX_DOMAINS + 1}, (_, index) => `site${index}.example`);
  const saved = validateSettings({...DEFAULTS, customDomains, excludedDomains: customDomains});
  assert.equal(saved.customDomains.length, MAX_DOMAINS);
  assert.equal(saved.excludedDomains.length, MAX_DOMAINS);
  assert.equal(saved.customDomains[0], 'site0.example');
  assert.equal(saved.customDomains.at(-1), `site${MAX_DOMAINS - 1}.example`);
});
test('activity retention is bounded', () => {
  const events = [];
  for (let i = 0; i < 550; i++) beginEpisode(events, 'example.com', i * EPISODE_MS);
  assert.equal(events.length, 500);
});
