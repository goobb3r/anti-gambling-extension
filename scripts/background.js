import {DEFAULTS, MAX_ACCESS_MINUTES, domainsFor, blockRules, matchingDomain, validateSettings, beginEpisode, isAccessDuration} from './core.js';
import {CHECKIN_QUESTIONS} from './checkin-questions.js';

// Serialize all mutations: simultaneous tabs must share one deadline and episode.
let queue = Promise.resolve();
function serial(work) {
  const result = queue.then(work);
  queue = result.catch(console.error);
  return result;
}
async function readState() {
  const stored = await chrome.storage.local.get(['settings', 'events', 'cooldown']);
  const settings = {...DEFAULTS, ...stored.settings};
  // Older plans may predate personal limits or use the previous ceiling.
  if (settings.mode === 'cooldown' && !Object.hasOwn(stored.settings, 'maxAccessMinutes')) {
    settings.maxAccessMinutes = MAX_ACCESS_MINUTES;
  } else if (Number.isInteger(settings.maxAccessMinutes) && settings.maxAccessMinutes > MAX_ACCESS_MINUTES) {
    settings.maxAccessMinutes = MAX_ACCESS_MINUTES;
  }
  const cooldown = settings.mode === 'cooldown' ? stored.cooldown ?? null : null;
  return {settings, events: stored.events || [], cooldown};
}
async function grants() {
  return (await chrome.storage.session.get('grants')).grants || {};
}
const pausedVisitKey = tabId => `paused-visit:${tabId}`;
async function checkinEpisode(events, {site, episodeId, targetTabId}) {
  // The popup needs the paused tab's visit, even if the same site has a newer visit.
  if (!episodeId && Number.isInteger(targetTabId)) {
    const key = pausedVisitKey(targetTabId);
    episodeId = (await chrome.storage.session.get(key))[key];
  }
  return events.find(event => event.id === episodeId && event.site === site);
}
async function syncGrants(settings) {
  const active = await grants();
  for (const [site, until] of Object.entries(active)) {
    if (until <= Date.now() || settings.mode !== 'cooldown' || !settings.enabled || !domainsFor(settings).includes(site)) delete active[site];
  }
  const old = await chrome.declarativeNetRequest.getSessionRules();
  await chrome.declarativeNetRequest.updateSessionRules({removeRuleIds: old.map(r => r.id), addRules:
    Object.keys(active).map((site, i) => ({id: 10001 + i, priority: 2, action: {type: 'allow'},
      condition: {requestDomains: [site], resourceTypes: ['main_frame']}}))});
  await chrome.storage.session.set({grants: active});
  await chrome.alarms.clear('access-expiry');
  if (Object.keys(active).length) await chrome.alarms.create('access-expiry', {when: Math.min(...Object.values(active))});
  return active;
}
async function enforceOpenTabs(settings, active) {
  if (!settings.enabled) return;
  for (const tab of await chrome.tabs.query({})) {
    const site = matchingDomain(tab.url, domainsFor(settings));
    if (site && !active[site]) {
      await chrome.tabs.update(tab.id, {url: chrome.runtime.getURL(`pages/pause.html?site=${encodeURIComponent(site)}`)}).catch(() => {});
    }
  }
}
async function syncRules(settings) {
  const old = await chrome.declarativeNetRequest.getDynamicRules();
  await chrome.declarativeNetRequest.updateDynamicRules({removeRuleIds: old.map(r => r.id), addRules: blockRules(settings, chrome.runtime.getURL(''))});
  const active = await syncGrants(settings);
  await enforceOpenTabs(settings, active);
}
async function handle(message, sender) {
  const state = await readState();
  const {settings} = state;
  switch (message.type) {
    case 'state': return {...state, domains: domainsFor(settings), grants: await grants()};
    case 'checkin-history': {
      const {checkins = []} = await chrome.storage.local.get('checkins');
      return checkins;
    }
    case 'checkin': {
      const {site, question = 'urge', answer = message.rating, completed} = message;
      const skippedFinal = completed === true && question === 'motivation' && answer === null;
      if (typeof question !== 'string' || !Object.hasOwn(CHECKIN_QUESTIONS, question) ||
          (!skippedFinal && (typeof answer !== 'string' || !Object.hasOwn(CHECKIN_QUESTIONS[question].options, answer)))) {
        throw new Error('Choose a valid check-in answer.');
      }
      if (!settings.enabled || !domainsFor(settings).includes(site)) {
        throw new Error('This site is no longer covered by your plan.');
      }
      if (question !== 'urge' && (!settings.extendedCheckin || new URL(sender.url).pathname !== '/pages/pause.html')) {
        throw new Error('Extra check-in questions are unavailable here.');
      }
      const episode = await checkinEpisode(state.events, message);
      const changes = {};
      if (!skippedFinal) {
        const {checkins = []} = await chrome.storage.local.get('checkins');
        const recordedAt = Date.now();
        const response = question === 'urge' ? {rating: answer, recordedAt} : {question, answer, recordedAt};
        if (episode) response.episodeId = episode.id;
        checkins.unshift(response);
        changes.checkins = checkins.slice(0, 500);
      }
      if (completed === true && episode && !episode.actions.includes('checkin-completed')) {
        episode.actions.push('checkin-completed');
        changes.events = state.events;
      }
      if (Object.keys(changes).length) await chrome.storage.local.set(changes);
      return {ok: true};
    }
    case 'save': {
      const next = validateSettings(message.settings);
      await chrome.storage.session.set({grants: {}});
      await syncRules(next);
      await chrome.storage.local.set({settings: next, cooldown: null});
      return {ok: true};
    }
    case 'visit': {
      if (!settings.enabled || !domainsFor(settings).includes(message.site)) return {...state, inactive: true};
      const episode = beginEpisode(state.events, message.site, Date.now());
      if (settings.mode === 'cooldown' && !state.cooldown) {
        state.cooldown = {until: Date.now() + settings.minutes * 60000};
      }
      await chrome.storage.local.set({events: state.events, cooldown: state.cooldown});
      if (Number.isInteger(sender.tab?.id)) {
        await chrome.storage.session.set({[pausedVisitKey(sender.tab.id)]: episode.id});
      }
      return {...state, episodeId: episode.id};
    }
    case 'action': {
      if (!['left', 'checkin', 'contact', 'support'].includes(message.action)) throw new Error('Unknown action.');
      const episode = message.action === 'checkin' ? await checkinEpisode(state.events, message) :
        state.events.find(e => e.id === message.episodeId);
      if (episode && !episode.actions.includes(message.action)) episode.actions.push(message.action);
      const site = message.site ?? episode?.site;
      const resetCooldown = message.action === 'left' && state.cooldown &&
        settings.enabled && domainsFor(settings).includes(site);
      await chrome.storage.local.set({
        events: state.events,
        ...(resetCooldown ? {cooldown: null} : {})
      });
      return {ok: true};
    }
    case 'continue': {
      if (settings.mode !== 'cooldown' || !settings.enabled || !domainsFor(settings).includes(message.site) ||
          !state.cooldown || Date.now() < state.cooldown.until) throw new Error('The cooling-off period is not complete.');
      const {minutes} = message;
      if (!isAccessDuration(settings.maxAccessMinutes)) throw new Error('Set a maximum access time in Settings.');
      if (!isAccessDuration(minutes, settings.maxAccessMinutes)) {
        throw new Error(`Choose an access time up to ${settings.maxAccessMinutes} minutes.`);
      }
      const tabId = message.targetTabId ?? sender.tab?.id;
      const target = (await chrome.tabs.query({})).find(tab => tab.id === tabId);
      if (!target?.url?.startsWith(chrome.runtime.getURL('pages/pause.html?')) || new URL(target.url).searchParams.get('site') !== message.site) {
        throw new Error('That paused tab is no longer available. Open the site again to continue.');
      }
      const active = await grants();
      active[message.site] = Date.now() + minutes * 60000;
      await chrome.storage.session.set({grants: active});
      await syncGrants(settings);
      try { await chrome.tabs.update(tabId, {url: `https://${message.site}/`, active: true}); }
      catch (error) {
        delete active[message.site];
        await chrome.storage.session.set({grants: active});
        await syncGrants(settings);
        throw error;
      }
      const episode = state.events.find(e => e.id === message.episodeId || (!message.episodeId && e.site === message.site));
      if (episode && !episode.actions.includes('continued')) episode.actions.push('continued');
      await chrome.storage.local.set({events: state.events, cooldown: null});
      return {ok: true};
    }
    case 'clear':
      await chrome.storage.local.set({events: [], checkins: []});
      return {ok: true};
    case 'reset':
      await chrome.storage.session.clear();
      await syncRules(DEFAULTS);
      await chrome.storage.local.clear();
      return {ok: true};
    default: throw new Error('Unknown request.');
  }
}
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return false;
  serial(() => handle(message, sender)).then(data => respond({data}), error => respond({error: error.message}));
  return true;
});
chrome.runtime.onInstalled.addListener(({reason}) => serial(async () => {
  await chrome.storage.local.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'});
  await syncRules((await readState()).settings);
  if (reason === 'install') await chrome.tabs.create({url: chrome.runtime.getURL('pages/settings.html')});
}));
chrome.runtime.onStartup.addListener(() => serial(async () => {
  await chrome.storage.session.set({grants: {}});
  await syncRules((await readState()).settings);
}));
chrome.tabs.onRemoved.addListener(tabId => serial(() => chrome.storage.session.remove(pausedVisitKey(tabId))));
chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'access-expiry') serial(async () => {
    const {settings} = await readState();
    const active = await syncGrants(settings);
    await enforceOpenTabs(settings, active);
  });
});
// Reconcile temporary access whenever the worker wakes, including after suspension.
serial(async () => {
  const {settings} = await readState();
  const active = await syncGrants(settings);
  await enforceOpenTabs(settings, active);
});
