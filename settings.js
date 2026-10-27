import {$, request, report} from './ui.js';
import {domainsFor, normalizeDomain} from './core.js';
let settings;
function updateMode() {
  const stop = $('#mode').value === 'block';
  $('#delay-label').textContent = stop ? 'Time to take a moment' : 'Cooling-off period';
  $('#delay-help').textContent = stop
    ? 'The timer ends with an optional check-in. Listed sites stay blocked. You can leave or get support at any time.'
    : 'After the pause, you may choose 5, 10, 15, or 30 minutes of access, or leave. Nothing opens automatically.';
}
function siteLists() {
  const preview = {...settings, customDomains: $('#custom').value.split('\n').map(s => s.trim()).filter(Boolean).flatMap(s => {try {return [normalizeDomain(s)];} catch {return [];}})};
  for (const [selector, domains, excluded] of [['#domains', domainsFor(preview), false], ['#excluded', settings.excludedDomains, true]]) {
    $(selector).replaceChildren();
    for (const domain of domains) {
      const li = document.createElement('li');
      const label = document.createElement('span'); label.textContent = domain;
      const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary small';
      button.textContent = excluded ? 'Restore' : 'Exclude'; button.setAttribute('aria-label', `${button.textContent} ${domain}`);
      button.addEventListener('click', () => {
        settings.excludedDomains = excluded ? settings.excludedDomains.filter(d => d !== domain) : [...settings.excludedDomains, domain];
        siteLists(); $('#status').textContent = 'Website list changed. Save your plan to apply.';
      }); li.append(label, button); $(selector).append(li);
    }
  }
}
async function load() {
  settings = (await request('state')).settings;
  for (const key of ['mode', 'minutes', 'reason', 'activity', 'contact', 'region']) $(`#${key}`).value = key === 'minutes' && [1, 1 / 6].includes(settings[key]) ? 'prototype' : settings[key];
  $('#enabled').checked = settings.enabled;
  $('#custom').value = settings.customDomains.join('\n');
  updateMode(); siteLists();
}
$('#mode').addEventListener('change', updateMode);
$('#custom').addEventListener('input', siteLists);
$('#settings').addEventListener('submit', async event => {
  event.preventDefault(); $('#save').disabled = true;
  try {
    const next = {...settings, enabled: $('#enabled').checked, customDomains: $('#custom').value.split('\n').map(s => s.trim()).filter(Boolean)};
    for (const key of ['mode', 'minutes', 'reason', 'activity', 'contact', 'region']) next[key] = $(`#${key}`).value;
    await request('save', {settings: next}); await load(); $('#status').textContent = 'Your plan is saved.';
  } catch (error) {
    if ($('#minutes').value === 'prototype' && error.message === 'Choose a supported delay.') {
      report(new Error('Chrome is running an older version of Steady. Reload Steady at chrome://extensions, reopen Settings, and save the 10-second option again.'));
    } else report(error);
  } finally { $('#save').disabled = false; }
});
$('#clear').addEventListener('click', async () => {
  if (!confirm('Clear recorded activity? Your plan and active cooling-off period will stay in place.')) return;
  try { await request('clear'); $('#status').textContent = 'Activity cleared.'; } catch (error) { report(error); }
});
$('#reset').addEventListener('click', async () => {
  if (!confirm('Delete your plan, support email, custom sites, and activity? Default blocking will be restored.')) return;
  try { await request('reset'); await load(); $('#status').textContent = 'Personal data deleted. Default blocking is active.'; } catch (error) { report(error); }
});
load().catch(report);
