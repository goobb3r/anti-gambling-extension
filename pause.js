import {$, request, report, contactLink, SUPPORT} from './ui.js';
const site = new URLSearchParams(location.search).get('site');
let state;
let timer;
async function action(name) {
  if (state?.episodeId) await request('action', {episodeId: state.episodeId, action: name});
}
function tick() {
  const remaining = Math.max(0, (state?.cooldown?.until || 0) - Date.now());
  const seconds = Math.ceil(remaining / 1000);
  $('#timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  $('#continue').disabled = remaining > 0;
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
  const [label, url] = SUPPORT[settings.region]; $('#support').textContent = label; $('#support').href = url;
  const cooldown = !state.inactive && settings.mode === 'cooldown';
  $('#cooling').hidden = !cooldown; $('#continue-section').hidden = !cooldown;
  $('#explanation').textContent = state.inactive ? 'This site is not currently protected. You can leave this page or review your plan.' :
    settings.mode === 'block' ? 'You chose to block this website. Take this moment to return to something that matters to you.' : 'You chose to pause before visiting this website. Your next step is up to you.';
  clearInterval(timer);
  if (cooldown) { tick(); timer = setInterval(tick, 1000); }
}
$('#leave').addEventListener('click', async () => {
  try { await action('left'); } catch (error) { console.error(error); }
  location.replace(chrome.runtime.getURL('left.html'));
});
$('#activity-button').addEventListener('click', async () => {
  $('#activity').hidden = false; $('#activity').focus();
  try { await action('activity'); } catch (error) { report(error); }
});
for (const name of ['contact', 'support']) $(`#${name}`).addEventListener('click', () => action(name).catch(report));
$('#continue').addEventListener('click', async () => {
  $('#continue').disabled = true;
  try { await request('continue', {site, episodeId: state.episodeId}); }
  catch (error) { report(error); await load(); }
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.settings) load().catch(report);
  else if (area === 'local' && changes.cooldown && state) { state.cooldown = changes.cooldown.newValue; if (state.cooldown) tick(); else load().catch(report); }
});
load().catch(report);
