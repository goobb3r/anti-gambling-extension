import {$, request, report, setContactButton, SUPPORT, setButtonLabel} from './ui.js';
import {createAccessFlow} from './access-flow.js';
import {bindUrgeCheckin} from './urge-checkin.js';
let configured = true;
let latestState;
let loadVersion = 0;
const showCheckin = bindUrgeCheckin($('#stop-checkin'));
async function currentTarget() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  if (!tab?.url?.startsWith(chrome.runtime.getURL('pages/pause.html?'))) return null;
  return {site:new URL(tab.url).searchParams.get('site'), targetTabId:tab.id};
}
const dial = createAccessFlow($('.popup-cooling'), $('#popup-timer'), {
  previewCompletionMotion: document.body.hasAttribute('data-preview-completion-motion'),
  getMode: () => latestState?.settings.mode,
  getMaxAccessMinutes: () => latestState?.settings.maxAccessMinutes,
  getTarget: currentTarget,
  continueAccess: async target => {await request('continue', target); window.close();},
  onTick: remaining => {
    $('#cooldown-heading').textContent = remaining > 0 ? 'Take a moment' : 'You took a moment';
    $('#cooldown-message').textContent = remaining > 0 ? 'Your timer keeps running if you close this popup.' :
      'Choose an access time or leave the site.';
  }
});
$('#options').addEventListener('click', () => configured ? chrome.runtime.openOptionsPage() : chrome.tabs.create({url: chrome.runtime.getURL('pages/settings.html')}));
async function load() {
  const version = ++loadVersion;
  const [state, target] = await Promise.all([request('state'), currentTarget()]);
  if (version !== loadVersion) return;
  latestState = state;
  const {settings, events, domains, cooldown} = state;
  const blocked = settings.enabled && settings.mode === 'block' && domains.includes(target?.site);
  showCheckin(blocked);

  $('#popup-actions').hidden = !target;
  $('#popup-activity-text').textContent = settings.activity;
  const activityButton = $('#popup-activity-button');
  activityButton.hidden = !settings.activity;
  if (!target || !settings.activity) {
    $('#popup-activity').hidden = true;
    activityButton.setAttribute('aria-expanded', 'false');
  }

  setContactButton($('#popup-contact'), settings.contact);
  const [supportLabel, supportURL] = SUPPORT[settings.region];
  setButtonLabel($('#popup-support'), supportLabel);
  $('#popup-support').href = supportURL;
  $('#popup-support').hidden = false;
  const badge = $('#popup-protection-state');
  badge.textContent = settings.enabled ? 'Protection on' : 'Protection off';
  badge.classList.toggle('off', !settings.enabled);
  badge.hidden = false;

  $('#reminder').textContent = settings.reason;
  $('.reminder-card').hidden = !settings.reason;
  $('#count').textContent = events.length;
  $('#left').textContent = events.filter(event => event.actions.includes('left')).length;
  configured = settings.configured;
  setButtonLabel($('#options'), configured ? 'Open my plan & activity' : 'Set up my personal plan');

  const active = settings.enabled && settings.mode === 'cooldown' && Boolean(cooldown);
  $('.popup-cooling').classList.toggle('has-countdown', active);
  $('.stats').hidden = active || blocked;
  const protection = $('#protection');
  protection.textContent = domains.length === 1 ? '1 listed site' : domains.length + ' listed sites';
  protection.hidden = active || blocked || !settings.enabled;
  $('#status').textContent = '';
  if (active) dial.update(cooldown.until, settings.minutes * 60000);
  else {
    dial.stop();
    $('#cooldown-heading').textContent = !settings.enabled ? 'Protection is off' :
      blocked ? 'This site is blocked' : settings.mode === 'block' ? 'Stop gambling plan' : 'No active cooling-off period';
    $('#cooldown-message').textContent = !settings.enabled ? 'Open your plan to turn protection back on.' :
      blocked ? 'Your plan keeps this site blocked. You can step away now.' :
      settings.mode === 'block' ? 'Listed sites stay blocked.' :
      'Your timer starts when you visit a listed site.';
  }
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.cooldown || changes.settings || changes.events)) load().catch(report);
});
load().catch(report);
async function recordAction(action, target) {
  const episode = latestState?.events.find(e => e.site === target?.site);
  if (episode) await request('action', {episodeId:episode.id, action});
}
$('#popup-leave').addEventListener('click', async () => {
  try {
    const target = await currentTarget();
    if (!target) return;
    await recordAction('left', target);
    await chrome.tabs.update(target.targetTabId, {url:chrome.runtime.getURL('pages/left.html')});
    window.close();
  } catch (error) {report(error);}
});
$('#popup-activity-button').addEventListener('click', async () => {
  $('#popup-activity').hidden = false;
  $('#popup-activity-button').setAttribute('aria-expanded', 'true');
  $('#popup-activity').focus();
  try {await recordAction('activity', await currentTarget());} catch(error) {report(error);}
});
