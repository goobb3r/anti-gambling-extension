import {$, request, report, setContactButton, SUPPORT, setButtonLabel} from './ui.js';
import {CHECKIN_QUESTIONS} from './checkin-questions.js';
import {renderActivityChart} from './activity-chart.js';
let state;
const dateKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
function renderActivity() {
  const days = Number($('#period').value);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const dates = Array.from({length: days}, (_, i) => {const d = new Date(today); d.setDate(d.getDate() - days + 1 + i); return d;});
  const now = Date.now();
  const events = state.events.filter(e => e.startedAt >= dates[0].getTime() && e.startedAt <= now).sort((a,b) => b.startedAt-a.startedAt);
  $('#interruptions').textContent = events.length;
  $('#left').textContent = events.filter(e => e.actions.includes('left')).length;
  $('#continued').textContent = events.filter(e => e.actions.includes('continued')).length;
  const counts = new Map();
  for (const e of events) {const key = dateKey(new Date(e.startedAt)); counts.set(key, (counts.get(key) || 0) + 1);}
  renderActivityChart($('#chart'), dates.map(date => ({date, count: counts.get(dateKey(date)) || 0})));
  $('#chart-description').textContent = `${dates[0].toLocaleDateString(undefined, {month:'short', day:'numeric'})} – ${today.toLocaleDateString(undefined, {month:'short', day:'numeric'})}`;
  $('#chart-empty').hidden = events.length > 0;
  $('#recent-empty').hidden = events.length > 0; $('#recent-table').hidden = !events.length;
  const shown = Math.min(5, events.length);
  $('#recent-count').textContent = !events.length ? '' : events.length > shown ? `Latest ${shown} of ${events.length}` : `Latest ${shown}`;
  $('#recent').replaceChildren();
  const actions = {left:'Left the site', activity:'Tried your next step', contact:'Opened an email draft', support:'Opened a support page', continued:'Continued onto the site'};
  for (const event of events.slice(0,5)) {
    const row = document.createElement('tr');
    const site = document.createElement('td'); site.className = 'site-cell'; site.textContent = event.site;
    const when = document.createElement('td'); when.textContent = new Date(event.startedAt).toLocaleString(undefined, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
    const choices = document.createElement('td');
    for (const name of event.actions.length ? event.actions : ['paused']) {const chip = document.createElement('span'); chip.className = 'choice'; chip.textContent = actions[name] || (name === 'paused' ? 'No choice recorded' : 'Recorded choice'); choices.append(chip);}
    row.append(site, when, choices); $('#recent').append(row);
  }
}
async function load() {
  state = await request('state');
  const {settings, domains} = state;
  $('#setup-notice').hidden = settings.configured;
  const reminder = settings.reason?.trim() || '';
  $('#reason').textContent = reminder;
  $('#reason').hidden = !reminder;
  $('#add-reminder').hidden = Boolean(reminder);
  $('#next-step').textContent = settings.activity;
  $('#protection-badge').textContent = settings.enabled ? 'On' : 'Off';
  $('#protection-badge').classList.toggle('off', !settings.enabled);
  $('#mode-name').textContent = !settings.enabled ? 'Protection is off' : settings.mode === 'block' ? 'Stop gambling' : `Reduce gambling · ${settings.minutes < 1 ? Math.round(settings.minutes * 60) + "-second" : settings.minutes + "-minute"} pause`;
  $('#protection-detail').textContent = !settings.enabled ? 'Turn protection on in Settings to interrupt listed sites.' : settings.mode === 'block' ? 'Listed websites stay blocked.' : 'You choose whether to continue after the pause.';
  $('#domain-count').textContent = domains.length;
  setContactButton($('#contact'), settings.contact);
  $('#add-contact').hidden = Boolean(settings.contact);
  $('#contact-caption').textContent = settings.contact ? 'Steady never sends emails.' : 'Steady uses this address only to open email drafts.';
  const [label, url] = SUPPORT[settings.region]; setButtonLabel($('#support'), label); $('#support').href = url;
  renderActivity();
}
async function loadCheckins() {
  const status = $('#checkin-history-status');
  const list = $('#checkin-history-list');
  try {
    const checkins = await request('checkin-history');
    const format = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'});
    list.replaceChildren(...checkins.map(({question = 'urge', answer, rating, recordedAt}) => {
      const definition = CHECKIN_QUESTIONS[question];
      const row = document.createElement('li');
      const entry = document.createElement('div');
      const questionLabel = document.createElement('span');
      questionLabel.className = 'checkin-history-question';
      questionLabel.textContent = definition.label;
      const label = document.createElement('strong');
      label.textContent = definition.options[answer ?? rating];
      entry.append(questionLabel, label);
      const time = document.createElement('time');
      time.dateTime = new Date(recordedAt).toISOString();
      time.textContent = format.format(recordedAt);
      row.append(entry, time);
      return row;
    }));
    list.hidden = checkins.length === 0;
    status.textContent = checkins.length ? 'Latest first. Answers are saved in this browser.' : 'No check-ins recorded yet.';
  } catch {
    list.hidden = true;
    status.textContent = 'Check-in history couldn’t load. Refresh the page to try again.';
  }
}
$('#period').addEventListener('change', () => {if(state) renderActivity();});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings || changes.events) load().catch(report);
  if (changes.checkins) loadCheckins();
});
load().catch(report);
loadCheckins();
