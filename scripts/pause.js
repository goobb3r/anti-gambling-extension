import {$, request, report, contactLink, SUPPORT, setButtonLabel} from './ui.js';
import {createAccessFlow} from './access-flow.js';
const site = new URLSearchParams(location.search).get('site');
let state;
const dial = createAccessFlow($('#cooling'), $('#timer'), {
  getMode: () => state?.settings.mode,
  getTarget: async () => ({site, episodeId: state.episodeId}),
  continueAccess: target => request('continue', target)
});
async function action(name) {
  if (state?.episodeId) await request('action', {episodeId: state.episodeId, action: name});
}
function tick() {
  const active = !state?.inactive && Boolean(state?.cooldown);
  $('#cooling').hidden = !active;
  if (active) dial.update(state.cooldown.until, state.settings.minutes * 60000);
  else dial.stop();
}
async function load() {
  state = await request('visit', {site});
  const {settings} = state;
  $('#site').textContent = site ? `Paused · ${site}` : 'A moment for yourself';
  $('#reason').textContent = settings.reason;
  $('#personal').hidden = !settings.reason;
  $('#activity-text').textContent = settings.activity;
  $('#contact').hidden = !settings.contact;
  if (settings.contact) $('#contact').href = contactLink(settings.contact);
  const [label, url] = SUPPORT[settings.region]; setButtonLabel($('#support'), label); $('#support').href = url;
  const cooldown = !state.inactive;
  $('#cooling').hidden = !cooldown;
  $('#explanation').textContent = state.inactive ? 'This site is not currently protected. You can leave this page or review your plan.' :
    settings.mode === 'block' ? 'You chose to stop gambling. This site stays blocked after the timer. You can leave or get support at any time.' : 'You chose to pause before visiting this website. Your next step is up to you.';
  if (cooldown) tick(); else dial.stop();
}
$('#leave').addEventListener('click', async () => {
  try { await action('left'); } catch (error) { console.error(error); }
  location.replace(chrome.runtime.getURL('pages/left.html'));
});
$('#activity-button').addEventListener('click', async () => {
  $('#activity').hidden = false; $('#activity').focus();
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
