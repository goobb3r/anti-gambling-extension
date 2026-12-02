import {$, request, report, setContactButton, SUPPORT, setButtonLabel} from './ui.js';
import {createAccessFlow} from './access-flow.js';
import {bindUrgeCheckin} from './urge-checkin.js';
let configured = true;
let latestState;
let loadVersion = 0;
const INLINE_STEP_MAX_LENGTH = 100;
const activityButton = $('#popup-activity-button');
const activityPanel = $('#popup-activity');
const activityText = $('#popup-activity-text');
let activityTarget;
const showCheckin = bindUrgeCheckin($('#stop-checkin'), async (question, answer, completed) => {
  const target = await currentTarget();
  await request('checkin', {...target, question, answer, completed});
}, {
  onOpen: () => currentTarget().then(target => target && request('action', {...target, action: 'checkin'})).catch(report)
});
function setActivityExpanded(expanded) {
  activityButton.setAttribute('aria-expanded', String(expanded));
  activityButton.textContent = expanded ? 'Hide my next step' : 'Try my next step';
}

async function currentTarget() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  const url = tab?.pendingUrl || tab?.url;
  if (!url?.startsWith(chrome.runtime.getURL('pages/pause.html?'))) return null;
  return {site:new URL(url).searchParams.get('site'), targetTabId:tab.id};
}
const dial = createAccessFlow($('#popup-timer'), {
  getMode: () => latestState?.settings.mode,
  getMaxAccessMinutes: () => latestState?.settings.maxAccessMinutes,
  getTarget: currentTarget,
  continueAccess: async target => {await request('continue', target); window.close();},
  onTick: remaining => {
    $('#cooldown-heading').textContent = 'Take a moment';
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
  const interrupted = settings.enabled && domains.includes(target?.site);
  const blocked = interrupted && settings.mode === 'block';
  showCheckin(interrupted);

  $('#popup-actions').hidden = !target;
  const nextStep = settings.activity?.trim() || '';
  const targetKey = target ? `${target.targetTabId}:${target.site}` : null;
  const hasStep = Boolean(target && nextStep);
  const needsExpansion = hasStep && nextStep.length > INLINE_STEP_MAX_LENGTH;
  if (targetKey !== activityTarget || activityText.textContent !== nextStep || !needsExpansion) {
    setActivityExpanded(false);
  }
  activityTarget = targetKey;
  activityText.textContent = nextStep;
  activityButton.hidden = !needsExpansion;
  activityPanel.hidden = !hasStep || (needsExpansion && activityButton.getAttribute('aria-expanded') === 'false');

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
chrome.tabs.onUpdated.addListener((_tabId, change, tab) => {
  if (tab.active && change.url) load().catch(report);
});
load().catch(report);
async function recordAction(action, target) {
  const episode = latestState?.events.find(e => e.site === target?.site);
  if (target && (action === 'left' || episode)) {
    await request('action', {episodeId:episode?.id, action, site:target.site});
  }
}
$('#popup-leave').addEventListener('click', async () => {
  const button = $('#popup-leave');
  button.disabled = true;
  try {
    const target = await currentTarget();
    if (!target) return;
    await recordAction('left', target);
    await chrome.tabs.update(target.targetTabId, {url:chrome.runtime.getURL('pages/left.html')});
    await load();
  } catch (error) {
    report(error);
  } finally {
    button.disabled = false;
  }
});
activityButton.addEventListener('click', () => {
  const expanded = activityPanel.hidden;
  activityPanel.hidden = !expanded;
  setActivityExpanded(expanded);
});
