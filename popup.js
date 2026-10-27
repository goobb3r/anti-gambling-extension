import {$, request, report} from './ui.js';
$('#options').addEventListener('click', () => chrome.runtime.openOptionsPage());
request('state').then(({settings, events, domains}) => {
  $('#heading').textContent = settings.enabled ? 'A little breathing room.' : 'Protection is off.';
  $('#protection').textContent = settings.enabled ? `${settings.mode === 'block' ? 'Blocking' : `${settings.minutes}-minute cooling-off`} · ${domains.length} listed domains` : 'Open your plan to turn protection back on.';
  $('#reminder').textContent = settings.reason || 'Make room for what matters.';
  $('#count').textContent = events.length;
  $('#left').textContent = events.filter(e => e.actions.includes('left')).length;
  if (!settings.configured) $('#options').textContent = 'Set up my personal plan';
}).catch(report);
