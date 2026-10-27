import {$, request, report} from './ui.js';
import {createCountdown} from './countdown.js';
let configured = true;
const dial = createCountdown($('#popup-timer'), remaining => {
  $('#cooldown-heading').textContent = remaining > 0 ? 'Time to step away' : 'Cooling-off complete';
  $('#cooldown-message').textContent = remaining > 0 ? 'Your pause continues even when you close this popup.' : 'You can still choose to leave. Nothing opens automatically.';
});
$('#options').addEventListener('click', () => configured ? chrome.runtime.openOptionsPage() : chrome.tabs.create({url: chrome.runtime.getURL('settings.html')}));
async function load() {
  const {settings, events, domains, cooldown} = await request('state');
  configured = settings.configured;
  $('#heading').textContent = settings.enabled ? 'A little breathing room.' : 'Protection is off.';
  $('#protection').textContent = settings.enabled ? `${settings.mode === 'block' ? 'Blocking' : `${settings.minutes}-minute cooling-off`} · ${domains.length} listed domains` : 'Open your plan to turn protection back on.';
  $('#reminder').textContent = settings.reason || 'Make room for what matters.';
  $('#count').textContent = events.length;
  $('#left').textContent = events.filter(e => e.actions.includes('left')).length;
  $('#options').textContent = settings.configured ? 'Open my plan & activity' : 'Set up my personal plan';
  const active = settings.enabled && settings.mode === 'cooldown' && cooldown;
  $('#popup-timer').hidden = !active;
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
