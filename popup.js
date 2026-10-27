import {$, request, report} from './ui.js';
let configured = true;
$('#options').addEventListener('click', () => configured ? chrome.runtime.openOptionsPage() : chrome.tabs.create({url: chrome.runtime.getURL('settings.html')}));
request('state').then(({settings, events, domains}) => {
  configured = settings.configured;
  $('#heading').textContent = settings.enabled ? 'A little breathing room.' : 'Protection is off.';
  $('#protection').textContent = settings.enabled ? `${settings.mode === 'block' ? 'Blocking' : `${settings.minutes}-minute cooling-off`} · ${domains.length} listed domains` : 'Open your plan to turn protection back on.';
  $('#reminder').textContent = settings.reason || 'Make room for what matters.';
  $('#count').textContent = events.length;
  $('#left').textContent = events.filter(e => e.actions.includes('left')).length;
  if (!settings.configured) $('#options').textContent = 'Set up my personal plan';
}).catch(report);
