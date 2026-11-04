import {$, request, report, contactLink, SUPPORT, setButtonLabel} from './ui.js';
import {createAccessFlow} from './access-flow.js';
let configured = true;
let latestState;
async function currentTarget() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  if (!tab?.url?.startsWith(chrome.runtime.getURL('pages/pause.html?'))) return null;
  return {site:new URL(tab.url).searchParams.get('site'), targetTabId:tab.id};
}
const dial = createAccessFlow($('.popup-cooling'), $('#popup-timer'), {
  getMode: () => latestState?.settings.mode,
  getTarget: currentTarget,
  continueAccess: async target => {await request('continue', target); window.close();},
  onTick: remaining => {
  $('#cooldown-heading').textContent = remaining > 0 ? 'Take a moment' : 'You took a moment';
  $('#cooldown-message').textContent = remaining > 0 ? 'Your pause continues even when you close this popup.' : latestState?.settings.mode === 'block' ? 'This site stays blocked. You can leave or reach out.' : 'You can still choose to leave. Nothing opens automatically.';
  }
});
$('#options').addEventListener('click', () => configured ? chrome.runtime.openOptionsPage() : chrome.tabs.create({url: chrome.runtime.getURL('pages/settings.html')}));
async function load() {
  latestState = await request('state');
  const {settings, events, domains, cooldown} = latestState;
  $('#popup-actions').hidden = !(await currentTarget());
  $('#popup-activity-text').textContent = settings.activity;
  $('#popup-contact').hidden = !settings.contact;
  if (settings.contact) $('#popup-contact').href = contactLink(settings.contact);
  const [supportLabel, supportURL] = SUPPORT[settings.region];
  setButtonLabel($('#popup-support'), supportLabel); $('#popup-support').href = supportURL;
  configured = settings.configured;
  $('#heading').textContent = settings.enabled ? 'A little breathing room.' : 'Protection is off.';
  $('#protection').textContent = settings.enabled ? `${settings.mode === 'block' ? 'Stop gambling' : settings.minutes < 1 ? `${Math.round(settings.minutes * 60)}-second cooling-off` : `${settings.minutes}-minute cooling-off`} · ${domains.length} listed domains` : 'Open your plan to turn protection back on.';
  $('#reminder').textContent = settings.reason || 'Make room for what matters.';
  $('#count').textContent = events.length;
  $('#left').textContent = events.filter(e => e.actions.includes('left')).length;
  setButtonLabel($('#options'), settings.configured ? 'Open my plan & activity' : 'Set up my personal plan');
  const active = settings.enabled && cooldown;
  $('.popup-cooling').classList.toggle('has-countdown', Boolean(active));
  if (active) dial.update(cooldown.until, settings.minutes * 60000);
  else {
    dial.stop();
    $('#cooldown-heading').textContent = !settings.enabled ? 'Protection is off' : settings.mode === 'block' ? 'Stop gambling plan' : 'No active cooling-off period';
    $('#cooldown-message').textContent = !settings.enabled ? 'Enable protection in your settings.' : settings.mode === 'block' ? 'Listed sites stay blocked. A coping timer starts when you visit one.' : 'The timer starts when you visit a listed site.';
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
  $('#popup-activity').hidden = false; $('#popup-activity').focus();
  try {await recordAction('activity', await currentTarget());} catch(error) {report(error);}
});
