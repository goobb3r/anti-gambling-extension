import {$, request, report, setContactButton, SUPPORT, setButtonLabel} from './ui.js';
import {createAccessFlow} from './access-flow.js';
const site = new URLSearchParams(location.search).get('site');
let state;
const dial = createAccessFlow($('#cooling'), $('#timer'), {
  previewCompletionMotion: document.body.hasAttribute('data-preview-completion-motion'),
  getMode: () => state?.settings.mode,
  getMaxAccessMinutes: () => state?.settings.maxAccessMinutes,
  getTarget: async () => ({site, episodeId: state.episodeId}),
  continueAccess: target => request('continue', target),
  onTick: remaining => { if (remaining === 0) updateExplanation(); }
});
async function action(name) {
  if (state?.episodeId) await request('action', {episodeId: state.episodeId, action: name});
}
function updateExplanation() {
  const {inactive, settings, cooldown} = state;
  const waiting = cooldown && cooldown.until > Date.now();
  const blocking = settings.mode === 'block';
  const waitingCopy = blocking ? 'Your plan keeps this site blocked after the timer ends. You can step away now.' :
    'When the timer ends, you can choose how long to access the site. You can leave anytime.';
  const finishedCopy = blocking ? 'Your plan keeps this site blocked. You can step away now.' :
    'Choose how long to access the site, or leave anytime.';
  const explanation = $('#explanation');
  explanation.dataset.waitingCopy = inactive ? '' : waitingCopy;
  explanation.querySelector('span').textContent = inactive ? 'Review your plan to see which sites it covers.' :
    waiting ? waitingCopy : finishedCopy;
}
function tick() {
  updateExplanation();
  const active = !state?.inactive && Boolean(state?.cooldown);
  $('#cooling').hidden = !active;
  if (active) dial.update(state.cooldown.until, state.settings.minutes * 60000);
  else dial.stop();
}
async function load() {
  state = await request('visit', {site});
  const {settings} = state;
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
  else if (area === 'local' && changes.cooldown && state) {
    state.cooldown = changes.cooldown.newValue;
    if (state.cooldown) tick();
    else {
      tick();
      // Saving a plan or ending access in another tab clears the shared timer.
      // An open protected page must establish the next pause, just like a visit.
      if (state.settings.mode === 'block') load().catch(report);
    }
  }
});
load().catch(report);
