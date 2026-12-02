import {$, request, report, setContactButton, SUPPORT, setButtonLabel} from './ui.js';
import {CHECKIN_QUESTIONS} from './checkin-questions.js';
import {renderActivityChart} from './activity-chart.js';
import {activityPeriodBounds, bindActivityPeriod} from './activity-period.js';
import {bindCheckinRadar} from './checkin-radar.js';
import {bindDashboardDropdown} from './dashboard-dropdown.js';

if (performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  const scrollRestoration = history.scrollRestoration;
  history.scrollRestoration = 'manual';
  window.addEventListener('pageshow', () => {
    requestAnimationFrame(() => {
      window.scrollTo({top: 0, left: 0, behavior: 'instant'});
      history.scrollRestoration = scrollRestoration;
    });
  }, {once: true});
}

let state;
let recentEvents = [];
let checkinsByEpisode = new Map();
const expandedCheckins = new Set();
let recentDay = null;
let clearChartDay;
let selectedMetric = null;
const metricCards = [...document.querySelectorAll('.metrics [data-metric]')];
const showAllLines = $('#chart-all');
const dateKey = date => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
const recentDateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'});
const percentage = new Intl.NumberFormat(undefined, {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: 'exceptZero'
});
const number = new Intl.NumberFormat();

function activityTotals(events) {
  return {
    interruptions: events.length,
    left: events.filter(event => event.actions.includes('left')).length,
    continued: events.filter(event => event.actions.includes('continued')).length
  };
}

function renderMetrics(events, previousEvents, days) {
  const totals = activityTotals(events);
  const previousTotals = activityTotals(previousEvents);
  for (const card of metricCards) {
    const metric = card.dataset.metric;
    const current = totals[metric];
    const previous = previousTotals[metric];
    const change = card.querySelector('.metric-change');
    const icon = change.querySelector('svg');
    const label = change.querySelector('span');
    const difference = current - previous;
    card.querySelector('strong').textContent = number.format(current);
    change.dataset.direction = previous && difference ? (difference > 0 ? 'up' : 'down') : 'flat';
    icon.toggleAttribute('hidden', change.dataset.direction === 'flat');
    label.textContent = previous ? percentage.format(difference / previous) : current ? 'No baseline' : 'No change';
    change.hidden = false;
    const baseline = card.querySelector('.metric-baseline');
    baseline.textContent = `${number.format(previous)} in previous ${days === 1 ? 'day' : `${days} days`}`;
    baseline.hidden = false;
  }
}

function renderActivity(revealSeries = false) {
  const {start, end, days} = activityRange();
  const dates = Array.from({length: days}, (_, i) => {const d = new Date(start); d.setDate(d.getDate() + i); return d;});
  const now = Date.now();
  const {previousStart, endExclusive} = activityPeriodBounds({start, end, days});
  const events = state.events.filter(e => e.startedAt >= start && e.startedAt < endExclusive && e.startedAt <= now).sort((a,b) => b.startedAt-a.startedAt);
  const previousEvents = state.events.filter(e => e.startedAt >= previousStart.getTime() && e.startedAt < start);
  renderMetrics(events, previousEvents, days);
  const eventsByDay = Map.groupBy(events, event => dateKey(new Date(event.startedAt)));
  const activityDays = dates.map(date => ({date, counts: activityTotals(eventsByDay.get(dateKey(date)) ?? [])}));
  const visibleMetrics = metricCards.filter(card => !card.hidden).map(card => card.dataset.metric);
  if (!visibleMetrics.includes(selectedMetric)) selectedMetric = null;
  for (const card of metricCards) card.setAttribute('aria-pressed', String(card.dataset.metric === selectedMetric));
  showAllLines.setAttribute('aria-pressed', String(selectedMetric === null));
  if (recentDay && (recentDay < start || recentDay > end)) recentDay = null;
  clearChartDay = renderActivityChart($('#chart'), activityDays, selectedMetric ? [selectedMetric] : visibleMetrics,
    recentDay, date => {
      recentDay = date;
      renderRecent();
    }, revealSeries);
  const year = start.getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric';
  const format = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year});
  $('#chart-description').textContent = format.formatRange(start, end);
  $('#chart-empty').hidden = events.length > 0;
  recentEvents = events;
  renderRecent();
}

function renderCheckinAnswer({question = 'urge', answer, rating}) {
  const definition = CHECKIN_QUESTIONS[question];
  const entry = document.createElement('div');
  entry.className = 'checkin-history-entry';
  const questionLabel = document.createElement('span');
  questionLabel.className = 'checkin-history-question';
  questionLabel.textContent = definition.label;
  const label = document.createElement('strong');
  label.className = 'checkin-history-answer';
  label.textContent = definition.options[answer ?? rating];
  entry.append(questionLabel, label);
  return entry;
}

function renderVisitCheckin(episodeId, label, answers = []) {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'choice recent-checkin-toggle static';
  toggle.dataset.action = 'checkin-completed';
  toggle.id = `recent-checkin-${episodeId}`;
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const glyph = document.createElementNS(icon.namespaceURI, 'use');
  icon.setAttribute('aria-hidden', 'true');
  glyph.setAttribute('href', '../assets/ui-icons.svg#chevron');
  icon.append(glyph);
  toggle.append(label, icon);

  const details = document.createElement('tr');
  details.className = 'recent-checkin-details';
  details.id = `recent-answers-${episodeId}`;
  const cell = document.createElement('td');
  cell.colSpan = 3;
  if (answers.length) {
    const list = document.createElement('ul');
    list.className = 'recent-checkin-answers';
    list.setAttribute('aria-label', 'Saved check-in answers');
    for (const answer of answers.toReversed()) {
      const item = document.createElement('li');
      item.append(renderCheckinAnswer(answer));
      list.append(item);
    }
    cell.append(list);
  } else {
    const note = document.createElement('p');
    note.className = 'caption recent-checkin-note';
    const historyLink = document.createElement('a');
    historyLink.href = '#individual-checkin-responses';
    historyLink.textContent = 'View saved responses in Check-in history';
    historyLink.addEventListener('click', () => {
      const history = $('#individual-checkin-responses').closest('details');
      history.removeAttribute('data-disclosure-motion');
      history.open = true;
    });
    note.append('Linked answers are unavailable for this visit. ', historyLink);
    cell.append(note);
  }
  details.append(cell);
  toggle.setAttribute('aria-controls', details.id);
  function setExpanded(expanded) {
    details.inert = !expanded;
    details.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
  }
  setExpanded(expandedCheckins.has(episodeId));
  toggle.addEventListener('click', event => {
    const animate = event.detail > 0;
    toggle.toggleAttribute('data-disclosure-motion', animate);
    details.toggleAttribute('data-disclosure-motion', animate);
    const expanded = details.hidden;
    if (expanded) expandedCheckins.add(episodeId);
    else expandedCheckins.delete(episodeId);
    setExpanded(expanded);
  });
  return {toggle, details};
}

for (const summary of document.querySelectorAll('.activity-help > summary')) {
  summary.addEventListener('click', event => {
    summary.parentElement.toggleAttribute('data-disclosure-motion', event.detail > 0);
  });
}

function renderRecent(revealMore = false) {
  const selectedDay = recentDay ? dateKey(recentDay) : null;
  const entries = selectedDay ? recentEvents.filter(event => dateKey(new Date(event.startedAt)) === selectedDay) : recentEvents;
  const total = entries.length;
  const limit = recentLimit.selected.dataset.limit;
  const shown = selectedDay || limit === 'all' ? total : Math.min(Number(limit), total);
  $('#recent-empty').hidden = total > 0 || Boolean(selectedDay);
  $('#recent-day-empty').hidden = total > 0 || !selectedDay;
  $('#recent-day-filter').hidden = !selectedDay;
  if (selectedDay) $('#recent-day-label').textContent = `Showing ${recentDateFormat.format(recentDay)}`;
  $('#recent-table').hidden = !total;
  $('#recent-limit-picker').hidden = !total || Boolean(selectedDay);
  if (!total || selectedDay) recentLimit.show(null);
  const text = limit === 'all' ? `All ${number.format(total)}` :
    shown < total ? `Latest ${number.format(shown)} of ${number.format(total)}` : `Latest ${number.format(shown)}`;
  const count = $('#recent-count');
  if (count.textContent !== text) count.textContent = text;
  const body = $('#recent');
  const previouslyShown = revealMore ? body.querySelectorAll('.recent-visit').length : shown;
  const focusedId = body.contains(document.activeElement) ? document.activeElement.id : null;
  body.replaceChildren();
  const labels = {
    left: 'Left the site',
    checkin: 'Opened check-in',
    'checkin-completed': 'Completed check-in',
    contact: 'Opened an email draft',
    support: 'Opened a support page',
    continued: 'Continued onto the site',
    paused: 'No action recorded'
  };
  for (const [index, event] of entries.slice(0, shown).entries()) {
    const row = document.createElement('tr');
    row.className = 'recent-visit';
    const revealIndex = index - previouslyShown;
    if (revealIndex >= 0 && revealIndex < 5) {
      row.setAttribute('data-recent-reveal', '');
      row.style.setProperty('--recent-reveal-index', revealIndex);
    }
    const site = document.createElement('td'); site.className = 'site-cell'; site.textContent = event.site;
    const when = document.createElement('td'); when.textContent = new Date(event.startedAt).toLocaleString(undefined, {month:'short', day:'numeric', hour:'numeric', minute:'2-digit'});
    const choices = document.createElement('td');
    const completedCheckin = event.actions.includes('checkin-completed');
    const actions = event.actions.filter(name => name !== 'activity' && !(completedCheckin && name === 'checkin'));
    const answers = checkinsByEpisode.get(event.id);
    let details;
    for (const name of actions.length ? actions : ['paused']) {
      if (name === 'checkin-completed') {
        const disclosure = renderVisitCheckin(event.id, labels[name], answers);
        choices.append(disclosure.toggle);
        details = disclosure.details;
        continue;
      }
      const chip = document.createElement('span');
      chip.className = 'choice';
      chip.dataset.action = name;
      chip.textContent = Object.hasOwn(labels, name) ? labels[name] : 'Recorded action';
      choices.append(chip);
    }
    row.append(site, when, choices);
    body.append(row);
    if (details) body.append(details);
  }
  if (focusedId) (document.getElementById(focusedId) ?? $('#recent-heading')).focus({preventScroll: true});
}

function clearRecentDay() {
  recentDay = null;
  clearChartDay();
  renderRecent();
}
async function load() {
  state = await request('state');
  const {settings, domains} = state;
  $('[data-metric="continued"]').hidden = settings.mode !== 'cooldown';
  $('#setup-notice').hidden = settings.configured;
  const reminder = settings.reason?.trim() || '';
  $('#reason').textContent = reminder;
  $('#reason').hidden = !reminder;
  $('#reminder-prompt').hidden = Boolean(reminder);
  $('#reminder-link').textContent = reminder ? 'Edit reminder' : 'Add your reminder';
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
  const savedCount = $('#checkin-saved-count');
  try {
    const checkins = await request('checkin-history');
    const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'});
    const timeFormat = new Intl.DateTimeFormat(undefined, {timeStyle: 'short'});
    list.replaceChildren(...checkins.map(checkin => {
      const {recordedAt} = checkin;
      const row = document.createElement('li');
      const time = document.createElement('time');
      time.dateTime = new Date(recordedAt).toISOString();
      const dateLabel = document.createElement('span');
      dateLabel.textContent = dateFormat.format(recordedAt);
      const timeLabel = document.createElement('span');
      timeLabel.textContent = timeFormat.format(recordedAt);
      time.append(dateLabel, ' ', timeLabel);
      row.append(renderCheckinAnswer(checkin), time);
      return row;
    }));
    list.hidden = checkins.length === 0;
    savedCount.textContent = `${number.format(checkins.length)} saved`;
    savedCount.hidden = checkins.length === 0;
    status.textContent = checkins.length ? 'All saved responses, latest first.' : 'No check-ins recorded yet.';
    checkinRadar.update(checkins);
    checkinsByEpisode = Map.groupBy(checkins.filter(checkin => checkin.episodeId), checkin => checkin.episodeId);
    if (state) renderRecent();
  } catch {
    list.hidden = true;
    savedCount.hidden = true;
    status.textContent = 'Check-in history couldn’t load. Refresh the page to try again.';
    checkinRadar.update(null);
    checkinsByEpisode.clear();
    if (state) renderRecent();
  }
}
const activityRange = bindActivityPeriod(revealSeries => {
  recentDay = null;
  if (state) renderActivity(revealSeries);
  checkinRadar.render(revealSeries);
});
const checkinRadar = bindCheckinRadar(activityRange);
const recentLimit = bindDashboardDropdown($('#recent-limit'), $('#recent-limit-options'), (choice, event) => {
  recentLimit.select(choice);
  renderRecent(event.detail > 0);
});
for (const card of metricCards) card.addEventListener('click', event => {
  if (!state) return;
  selectedMetric = selectedMetric === card.dataset.metric ? null : card.dataset.metric;
  renderActivity(event.detail > 0);
});
showAllLines.addEventListener('click', event => {
  if (!selectedMetric) return;
  selectedMetric = null;
  renderActivity(event.detail > 0);
});
$('#clear-recent-day').addEventListener('click', () => {
  clearRecentDay();
  $('#recent-heading').focus({preventScroll: true});
});
document.addEventListener('click', event => {
  if (recentDay && !event.target.closest('#chart, #recent-activity, .metrics .metric, #chart-all')) clearRecentDay();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings || changes.events) load().catch(report);
  if (changes.checkins) loadCheckins();
});
load().catch(report);
loadCheckins();
