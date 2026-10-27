import {$, request, report} from './ui.js';
import {createAccessFlow} from './access-flow.js';
let configured = true;
let latestState;
async function currentTarget() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
  if (!tab?.url?.startsWith(chrome.runtime.getURL('pause.html?'))) return null;
  return {site:new URL(tab.url).searchParams.get('site'), targetTabId:tab.id};
}
const dial = createAccessFlow($('.popup-cooling'), $('#popup-timer'), {
  getTarget: currentTarget,
  continueAccess: async target => {await request('continue', target); window.close();},
  onTick: remaining => {
  $('#cooldown-heading').textContent = remaining > 0 ? 'Time to step away' : 'Cooling-off complete';
  $('#cooldown-message').textContent = remaining > 0 ? 'Your pause continues even when you close this popup.' : 'You can still choose to leave. Nothing opens automatically.';
  }
});
$('#options').addEventListener('click', () => configured ? chrome.runtime.openOptionsPage() : chrome.tabs.create({url: chrome.runtime.getURL('settings.html')}));
async function load() {
  latestState = await request('state');
  const {settings, events, domains, cooldown} = latestState;
  $('#popup-actions').hidden = !(await currentTarget());
  $('#popup-activity-text').textContent = settings.activity;
  configured = settings.configured;
  $('#heading').textContent = settings.enabled ? 'A little breathing room.' : 'Protection is off.';
  $('#protection').textContent = settings.enabled ? `${settings.mode === 'block' ? 'Blocking' : `${settings.minutes}-minute cooling-off`} · ${domains.length} listed domains` : 'Open your plan to turn protection back on.';
  $('#reminder').textContent = settings.reason || 'Make room for what matters.';
  $('#count').textContent = events.length;
  $('#left').textContent = events.filter(e => e.actions.includes('left')).length;
  $('#options').textContent = settings.configured ? 'Open my plan & activity' : 'Set up my personal plan';
  const active = settings.enabled && settings.mode === 'cooldown' && cooldown;
  $('.popup-cooling').classList.toggle('has-countdown', Boolean(active));
  if (active) dial.update(cooldown.until, settings.minutes * 60000);
  else {
    dial.stop();
    $('#cooldown-heading').textContent = !settings.enabled ? 'Protection is off' : settings.mode === 'block' ? 'Full blocking is on' : 'No active cooling-off period';
    $('#cooldown-message').textContent = !settings.enabled ? 'Enable protection in your settings.' : settings.mode === 'block' ? 'Listed sites stay blocked. No countdown is needed.' : 'The timer starts when you visit a listed site.';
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
    await chrome.tabs.update(target.targetTabId, {url:chrome.runtime.getURL('left.html')});
    window.close();
  } catch (error) {report(error);}
});
$('#popup-activity-button').addEventListener('click', async () => {
  $('#popup-activity').hidden = false; $('#popup-activity').focus();
  try {await recordAction('activity', await currentTarget());} catch(error) {report(error);}
});
