import {$, request, report, setContactButton, SUPPORT, setButtonLabel} from './ui.js';
import {createAccessFlow} from './access-flow.js';
import {bindUrgeCheckin} from './urge-checkin.js';
const site = new URLSearchParams(location.search).get('site');
let state;
const showCheckin = bindUrgeCheckin($('#stop-checkin'));
const dial = createAccessFlow($('#timer'), {
  getMode: () => state?.settings.mode,
  getMaxAccessMinutes: () => state?.settings.maxAccessMinutes,
  getTarget: async () => ({site, episodeId: state.episodeId}),
  continueAccess: target => request('continue', target),
  onTick: remaining => { if (remaining === 0) updateExplanation(); }
});
async function action(name) {
  if (name === 'left' || state?.episodeId) {
    await request('action', {episodeId: state?.episodeId, action: name, site});
  }
}
function updateExplanation() {
  const {inactive, settings, cooldown} = state;
  const waiting = cooldown && cooldown.until > Date.now();
  const blocking = settings.mode === 'block';
  const waitingCopy = 'When the timer ends, you can choose how long to access the site. You can leave anytime.';
  const explanation = $('#explanation');
  explanation.dataset.waitingCopy = inactive || blocking ? '' : waitingCopy;
  explanation.querySelector('span').textContent = inactive ? 'Review your plan to see which sites it covers.' :
    blocking ? 'Your plan keeps this site blocked. You can step away now.' :
    !cooldown ? 'Open this site again to start a new cooling-off period, or leave anytime.' :
    waiting ? waitingCopy : 'Choose how long to access the site, or leave anytime.';
}
function tick() {
  updateExplanation();
  const active = !state.inactive && state.settings.mode === 'cooldown' && Boolean(state.cooldown);
  $('#cooling').hidden = !active;
  if (active) dial.update(state.cooldown.until, state.settings.minutes * 60000);
  else dial.stop();
}
async function load() {
  state = await request('visit', {site});
  const {settings} = state;
  showCheckin(!state.inactive && settings.mode === 'block');
  $('#site').textContent = site || '';
  $('#site').hidden = !site;
  $('#pause-heading').textContent = state.inactive ? 'Protection is off for this site' :
    settings.mode === 'block' ? 'This site is blocked' : 'Take a pause';
  $('#reason').textContent = settings.reason;
  $('#personal').hidden = !settings.reason;
  $('#activity-text').textContent = settings.activity;
  $('#activity-button').hidden = !settings.activity;
  if (!settings.activity) {
    $('#activity').hidden = true;
    $('#activity-button').setAttribute('aria-expanded', 'false');
  }
  setContactButton($('#contact'), settings.contact);
  const [label, url] = SUPPORT[settings.region];
  setButtonLabel($('#support'), 'Find gambling support');
  $('#support').title = label + ' (opens in a new tab)';
  $('#support').href = url;
  $('#support').hidden = false;
  tick();
}
$('#leave').addEventListener('click', async () => {
  try { await action('left'); } catch (error) { console.error(error); }
  location.replace(chrome.runtime.getURL('pages/left.html'));
});
$('#activity-button').addEventListener('click', async () => {
  $('#activity').hidden = false;
  $('#activity-button').setAttribute('aria-expanded', 'true');
  $('#activity').focus();
  try { await action('activity'); } catch (error) { report(error); }
});
for (const name of ['contact', 'support']) $(`#${name}`).addEventListener('click', () => action(name).catch(report));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) load().catch(report);
  else if (area === 'local' && changes.cooldown && state?.settings.mode === 'cooldown') {
    state.cooldown = changes.cooldown.newValue;
    tick();
  }
});
load().catch(report);
