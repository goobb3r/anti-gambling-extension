import {$, request} from './ui.js';
import {ACCESS_LIMIT_ERROR, DEFAULTS, MAX_ACCESS_MINUTES, MAX_DOMAINS, domainsFor, isAccessDuration, normalizeDomain} from './core.js';

const TEXT_LIMIT = 240;
const ASKS_MS = 15000;
const MINUTE_OPTIONS = ['prototype', '5', '10', '15', '30', '60'];
const MODE_OPTIONS = ['block', 'cooldown'];
const REGION_OPTIONS = ['us', 'uk', 'international'];

let settings;
let ready = false;
let busy = false;
let dirty = false;
let loadSeq = 0;
const accessLimit = $('#maxAccessMinutes');
accessLimit.max = MAX_ACCESS_MINUTES;
$('#access-limit-help').textContent = `Enter up to ${MAX_ACCESS_MINUTES} minutes of access time. After the pause, you can choose a shorter time or leave.`;

function withTimeout(promise, ms, message) {
  let timer;
  let settled = false;
  return new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      settled = true;
      reject(new Error(message));
    }, ms);
    promise.then(value => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    }, error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
  });
}
function ask(type, payload) {
  return withTimeout(request(type, payload), ASKS_MS, 'Steady took too long to respond. Reload this page and try again.');
}
const numberFormat = new Intl.NumberFormat();
function formatCount(value) {
  return numberFormat.format(value);
}
function readable(error) {
  const message = error?.message || 'Something went wrong. Try again.';
  const disconnected = [
    'chrome is not defined', 'Cannot read properties of undefined', 'Extension context invalidated',
    'The extension did not respond', 'Could not establish connection', 'Receiving end does not exist'
  ];
  if (disconnected.some(part => message.includes(part))) {
    return 'Steady is not responding. Reload this page. If it still fails, reload Steady at chrome://extensions.';
  }
  if (/quota/i.test(message)) return 'This browser cannot store more Steady data. Remove some extra domains or clear activity, then try again.';
  return message;
}
function setStatus(message, kind) {
  const status = $('#status');
  status.classList.remove('is-error', 'is-success', 'is-pending');
  if (kind) status.classList.add(`is-${kind}`);
  status.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  status.textContent = message;
}
function setFieldError(id, message) {
  const error = document.getElementById(`${id}-error`);
  if (error) {
    error.textContent = message || '';
    error.hidden = !message;
  }
  const field = document.getElementById(id);
  if (field && /^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) field.setAttribute('aria-invalid', message ? 'true' : 'false');
}
function setFormEnabled(on) {
  for (const id of ['enabled', 'mode', 'minutes', 'maxAccessMinutes', 'reason', 'activity', 'extendedCheckin', 'contact', 'region', 'custom', 'save', 'clear', 'reset']) {
    document.getElementById(id).disabled = !on;
  }
  for (const button of document.querySelectorAll('.site-list button')) button.disabled = !on;
}
function showLoadBanner(message, failed) {
  const banner = $('#load-banner');
  banner.hidden = !message;
  banner.classList.toggle('is-loading', Boolean(message) && !failed);
  banner.classList.toggle('is-error', Boolean(failed));
  banner.setAttribute('role', failed ? 'alert' : 'status');
  $('#load-message').textContent = message || '';
  $('#retry').hidden = !failed;
  $('#retry').disabled = !failed;
}
function clip(value, max) {
  const chars = Array.from(value);
  return chars.length <= max ? value : `${chars.slice(0, max - 1).join('')}…`;
}
function updateCounters(announce = false) {
  const announcements = [];
  for (const id of ['reason', 'activity']) {
    const length = document.getElementById(id).value.length;
    const counter = document.getElementById(`${id}-count`);
    const atLimit = length >= TEXT_LIMIT;
    counter.textContent = `${formatCount(length)} / ${formatCount(TEXT_LIMIT)}`;
    counter.classList.toggle('is-near-limit', length >= TEXT_LIMIT - 20);
    if (announce && atLimit && counter.dataset.announced !== 'limit') {
      counter.dataset.announced = 'limit';
      const label = document.querySelector(`label[for="${id}"]`)?.textContent || 'This field';
      announcements.push(`${label} is at ${formatCount(TEXT_LIMIT)} characters.`);
    } else if (!atLimit) delete counter.dataset.announced;
    else if (atLimit) counter.dataset.announced = 'limit';
  }
  const live = $('#limit-live');
  if (live && announcements.length) live.textContent = announcements.join(' ');
}
function minutesValue(minutes) {
  if (minutes === 'prototype' || minutes === 1 || Math.abs(Number(minutes) - 1 / 6) < 1e-6) return 'prototype';
  return String(minutes ?? '');
}
function normalizeStored(input) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    ...source,
    customDomains: Array.isArray(source.customDomains) ? source.customDomains.map(String) : [],
    excludedDomains: Array.isArray(source.excludedDomains) ? source.excludedDomains.map(String) : []
  };
}
function fillSelect(id, value, allowed, message) {
  const field = document.getElementById(id);
  if (allowed.includes(value)) {
    field.value = value;
    setFieldError(id, '');
    return false;
  }
  field.selectedIndex = -1;
  setFieldError(id, message);
  return true;
}
function fillForm(stored) {
  $('#enabled').checked = Boolean(stored.enabled);
  $('#extendedCheckin').checked = stored.extendedCheckin === true;
  const savedDelay = minutesValue(stored.minutes);
  const delay = stored.mode === 'block' && !MINUTE_OPTIONS.includes(savedDelay) ? String(DEFAULTS.minutes) : savedDelay;
  const unrecognized = [
    fillSelect('mode', stored.mode, MODE_OPTIONS, 'This saved goal is not recognized. Choose Stop gambling or Reduce gambling, then save.'),
    fillSelect('minutes', delay, MINUTE_OPTIONS, 'This saved pause length is not recognized. Choose one from the list, then save.'),
    fillSelect('region', stored.region, REGION_OPTIONS, 'This saved support region is not recognized. Choose a region from the list, then save.')
  ].some(Boolean);
  $('#reason').value = String(stored.reason ?? '');
  accessLimit.value = stored.maxAccessMinutes ?? '';
  $('#activity').value = String(stored.activity ?? '');
  $('#contact').value = String(stored.contact ?? '');
  $('#custom').value = stored.customDomains.join('\n');
  setFieldError('reason', $('#reason').value.length > TEXT_LIMIT ? `Shorten this reminder to ${TEXT_LIMIT} characters before saving.` : '');
  setFieldError('activity', $('#activity').value.trim() ? ($('#activity').value.length > TEXT_LIMIT ? `Shorten this next step to ${TEXT_LIMIT} characters before saving.` : '') : 'Write a next step you can take away from the site.');
  const emailProblem = contactError($('#contact').value);
  const domainProblem = customError($('#custom').value);
  setFieldError('contact', emailProblem);
  setFieldError('custom', domainProblem);
  const activityProblem = !$('#activity').value.trim() || $('#activity').value.length > TEXT_LIMIT;
  if (unrecognized || emailProblem || domainProblem || activityProblem || $('#reason').value.length > TEXT_LIMIT) {
    setStatus('Review the highlighted fields, then save your plan.', 'error');
  }
}
function updateMode() {
  const stop = $('#mode').value !== 'cooldown';
  $('#stop-goal-help').hidden = !stop;
  $('#delay-field').hidden = stop;
  $('#access-limit-field').hidden = stop;
  accessLimit.required = !stop;
  if (stop) {
    setFieldError('maxAccessMinutes', '');
    setFieldError('minutes', '');
    if (!$('#minutes').value) $('#minutes').value = String(DEFAULTS.minutes);
  }
}
function domainEntries(value) {
  const invalid = [];
  const valid = [];
  const seen = new Set();
  value.split('\n').forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    try {
      const domain = normalizeDomain(line);
      if (seen.has(domain)) return;
      seen.add(domain);
      valid.push(domain);
    } catch (error) {
      invalid.push({line, index: index + 1, message: error.message});
    }
  });
  return {valid, invalid};
}
function customError(value) {
  const {valid, invalid} = domainEntries(value);
  if (invalid.length) {
    const first = invalid[0];
    const lead = `Line ${first.index} (${clip(first.line, 42)}): ${first.message}`;
    const rest = invalid.slice(1).map(item => item.index);
    if (!rest.length) return lead;
    const listed = rest.slice(0, 8).map(formatCount).join(', ');
    const tail = rest.length > 8 ? ` … ${formatCount(invalid.length)} total` : '';
    return `${lead} Line numbers to fix: ${listed}${tail}.`;
  }
  if (valid.length > MAX_DOMAINS) {
    return `Steady keeps ${formatCount(MAX_DOMAINS)} additional domains. This list has ${formatCount(valid.length)}. Remove extras before saving.`;
  }
  return '';
}
function exclusionError() {
  const invalid = [];
  const seen = new Set();
  for (const domain of settings?.excludedDomains || []) {
    try {
      seen.add(normalizeDomain(domain));
    } catch (error) {
      invalid.push({domain, message: error.message});
    }
  }
  if (invalid.length) return `${clip(String(invalid[0].domain), 42)}: ${invalid[0].message} Restore or remove it before saving.`;
  if (seen.size > MAX_DOMAINS) {
    return `Steady can exclude ${formatCount(MAX_DOMAINS)} domains. This list has ${formatCount(seen.size)}. Restore extras, then save.`;
  }
  return '';
}
function contactError(value) {
  const contact = value.trim();
  if (!contact) return '';
  if (contact.length > 254) return 'Email addresses need to be 254 characters or fewer.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) return 'Enter an email address like name@example.com, or leave this blank.';
  return '';
}
function validateForm() {
  for (const id of ['mode', 'minutes', 'maxAccessMinutes', 'reason', 'activity', 'contact', 'region', 'custom', 'excluded']) setFieldError(id, '');
  const problems = [];
  if (!MODE_OPTIONS.includes($('#mode').value)) {
    setFieldError('mode', 'Choose Stop gambling or Reduce gambling.');
    problems.push('mode');
  }
  if (!MINUTE_OPTIONS.includes($('#minutes').value)) {
    setFieldError('minutes', 'Choose a pause length from the list.');
    problems.push('minutes');
  }
  if (accessLimit.required && !isAccessDuration(accessLimit.valueAsNumber)) {
    setFieldError('maxAccessMinutes', ACCESS_LIMIT_ERROR);
    problems.push('maxAccessMinutes');
  }
  const reason = $('#reason').value;
  if (reason.length > TEXT_LIMIT) {
    setFieldError('reason', `Shorten this reminder to ${TEXT_LIMIT} characters before saving.`);
    problems.push('reason');
  }
  const activity = $('#activity').value;
  if (!activity.trim()) {
    setFieldError('activity', 'Write a next step you can take away from the site.');
    problems.push('activity');
  } else if (activity.length > TEXT_LIMIT) {
    setFieldError('activity', `Shorten this next step to ${TEXT_LIMIT} characters before saving.`);
    problems.push('activity');
  }
  const emailProblem = contactError($('#contact').value);
  if (emailProblem) {
    setFieldError('contact', emailProblem);
    problems.push('contact');
  }
  if (!REGION_OPTIONS.includes($('#region').value)) {
    setFieldError('region', 'Choose International, United States, or United Kingdom.');
    problems.push('region');
  }
  const domainsProblem = customError($('#custom').value);
  if (domainsProblem) {
    setFieldError('custom', domainsProblem);
    problems.push('custom');
  }
  const exclusionProblem = exclusionError();
  if (exclusionProblem) {
    setFieldError('excluded', exclusionProblem);
    problems.push('excluded');
  }
  return problems;
}
function reveal(target) {
  const scroller = document.querySelector('main');
  if (!scroller || !target) return;
  const margin = 16;
  const place = () => {
    const rect = target.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    if (rect.bottom > view.bottom - margin) scroller.scrollTop += rect.bottom - (view.bottom - margin);
    const next = target.getBoundingClientRect();
    const box = scroller.getBoundingClientRect();
    if (next.top < box.top + margin) scroller.scrollTop -= (box.top + margin) - next.top;
  };
  place();
}
function focusProblem(id) {
  if (id === 'excluded') {
    const summary = $('#excluded-summary');
    summary.closest('details').open = true;
    summary.focus({preventScroll: true});
    reveal(summary);
    return;
  }
  const field = document.getElementById(id);
  const error = document.getElementById(`${id}-error`);
  field.focus({preventScroll: true});
  reveal(error && !error.hidden ? error : field);
}
function placeServerError(error) {
  const message = readable(error);
  if (message === ACCESS_LIMIT_ERROR) setFieldError('maxAccessMinutes', message);
  else if (/email/i.test(message)) setFieldError('contact', message);
  else if (/domain|website/i.test(message)) setFieldError('custom', message);
  else if (/delay/i.test(message)) setFieldError('minutes', message);
  else if (/mode/i.test(message)) setFieldError('mode', message);
  else if (/region/i.test(message)) setFieldError('region', message);
  setStatus(message, 'error');
  const field = document.querySelector('[aria-invalid="true"]');
  if (field) focusProblem(field.id);
}
function emptyItem(text) {
  const item = document.createElement('li');
  item.className = 'site-empty';
  item.textContent = text;
  return item;
}
function siteLists(options = {}) {
  if (!settings) return;
  const scrolls = new Map([...document.querySelectorAll('.site-list')].map(list => [list.id, list.scrollTop]));
  const preview = {...settings, customDomains: domainEntries($('#custom').value).valid};
  const groups = [
    ['#domains', domainsFor(preview), false, 'No listed domains. Restore an excluded domain or add one above.'],
    ['#excluded', [...new Set(settings.excludedDomains || [])], true, 'No domains are excluded.']
  ];
  for (const [selector, domains, excluded, empty] of groups) {
    const list = $(selector);
    list.replaceChildren();
    if (!domains.length) {
      list.append(emptyItem(empty));
      continue;
    }
    for (const domain of domains) {
      const item = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'site-name';
      label.dir = 'auto';
      label.textContent = domain;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'secondary small';
      button.dataset.domain = domain;
      button.textContent = excluded ? 'Restore' : 'Exclude';
      button.setAttribute('aria-label', `${button.textContent} ${domain}`);
      button.disabled = busy || !ready;
      button.addEventListener('click', () => toggleDomain(domain, excluded));
      item.append(label, button);
      list.append(item);
    }
  }
  $('#domains-summary').textContent = `Listed domains (${formatCount(groups[0][1].length)})`;
  $('#excluded-summary').textContent = `Excluded domains (${formatCount(groups[1][1].length)})`;
  for (const [id, top] of scrolls) document.getElementById(id).scrollTop = top;
  if (options.focusDomain) {
    [...document.querySelectorAll('.site-list button')].find(button => button.dataset.domain === options.focusDomain)?.focus();
  }
}
function toggleDomain(domain, excluded) {
  if (busy || !ready) return;
  const current = settings.excludedDomains || [];
  settings.excludedDomains = excluded ? current.filter(item => item !== domain) : [...current, domain];
  dirty = true;
  if ((settings.excludedDomains || []).length <= MAX_DOMAINS) setFieldError('excluded', '');
  siteLists({focusDomain: domain});
  setStatus('Website list changed. Save your plan to apply.', 'pending');
}
function showListsUnavailable() {
  $('#domains').replaceChildren(emptyItem('Your website list will appear when your plan loads.'));
  $('#excluded').replaceChildren(emptyItem('Excluded domains will appear when your plan loads.'));
}
async function load() {
  const seq = ++loadSeq;
  if (!ready) {
    showLoadBanner('Loading your plan…', false);
    setFormEnabled(false);
    $('#settings').setAttribute('aria-busy', 'true');
  }
  try {
    const data = (await ask('state')).settings;
    if (seq !== loadSeq) return;
    settings = normalizeStored(data);
    if (!dirty) fillForm(settings);
    updateMode();
    updateCounters();
    siteLists();
    ready = true;
    $('#settings').setAttribute('aria-busy', 'false');
    showLoadBanner('', false);
    if (!busy) setFormEnabled(true);
  } catch (error) {
    if (seq !== loadSeq) return;
    if (!ready) {
      showListsUnavailable();
      showLoadBanner(`${readable(error)} Your plan is still stored on this device.`, true);
      setFormEnabled(false);
      $('#settings').setAttribute('aria-busy', 'false');
      $('#retry').focus();
      return;
    }
    throw error;
  }
}
async function runAction(button, pendingLabel, work) {
  if (busy || !ready) return;
  busy = true;
  setFormEnabled(false);
  const previous = button.textContent;
  button.textContent = pendingLabel;
  button.setAttribute('aria-busy', 'true');
  $('#settings').setAttribute('aria-busy', 'true');
  try {
    await work();
  } finally {
    button.textContent = previous;
    button.removeAttribute('aria-busy');
    $('#settings').setAttribute('aria-busy', 'false');
    busy = false;
    if (ready) setFormEnabled(true);
  }
}

$('#mode').addEventListener('change', () => { dirty = true; updateMode(); if ($('#mode').getAttribute('aria-invalid') === 'true') validateForm(); });
$('#minutes').addEventListener('change', () => { dirty = true; if ($('#minutes').getAttribute('aria-invalid') === 'true') validateForm(); });
accessLimit.addEventListener('input', () => {
  dirty = true;
  if (isAccessDuration(accessLimit.valueAsNumber)) setFieldError('maxAccessMinutes', '');
});
$('#region').addEventListener('change', () => { dirty = true; if ($('#region').getAttribute('aria-invalid') === 'true') validateForm(); });
$('#enabled').addEventListener('change', () => { dirty = true; });
$('#extendedCheckin').addEventListener('change', () => { dirty = true; });
for (const id of ['reason', 'activity']) {
  document.getElementById(id).addEventListener('input', () => {
    dirty = true;
    updateCounters(true);
    if (document.getElementById(id).getAttribute('aria-invalid') === 'true') validateForm();
  });
}
$('#contact').addEventListener('input', () => {
  dirty = true;
  if ($('#contact').getAttribute('aria-invalid') === 'true') setFieldError('contact', contactError($('#contact').value));
});
$('#contact').addEventListener('blur', () => setFieldError('contact', contactError($('#contact').value)));
let listTimer;
function scheduleSiteLists() {
  clearTimeout(listTimer);
  listTimer = setTimeout(() => { listTimer = 0; siteLists(); }, 200);
}
$('#custom').addEventListener('input', () => {
  dirty = true;
  scheduleSiteLists();
  if ($('#custom').getAttribute('aria-invalid') === 'true') setFieldError('custom', customError($('#custom').value));
});
$('#custom').addEventListener('blur', () => {
  clearTimeout(listTimer);
  listTimer = 0;
  siteLists();
  setFieldError('custom', customError($('#custom').value));
});
$('#retry').addEventListener('click', () => { showLoadBanner('Loading your plan…', false); load().catch(error => showLoadBanner(readable(error), true)); });
$('#settings').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  if (!ready || !settings) {
    setStatus('Your plan is still loading. Try saving again in a moment.', 'error');
    return;
  }
  clearTimeout(listTimer);
  listTimer = 0;
  siteLists();
  const problems = validateForm();
  if (problems.length) {
    setStatus('Fix the highlighted fields, then save again.', 'error');
    focusProblem(problems[0]);
    return;
  }
  const button = $('#save');
  await runAction(button, 'Saving…', async () => {
    const next = {...settings, enabled: $('#enabled').checked, customDomains: $('#custom').value.split('\n').map(line => line.trim()).filter(Boolean)};
    next.extendedCheckin = $('#extendedCheckin').checked;
    next.maxAccessMinutes = isAccessDuration(accessLimit.valueAsNumber) ? accessLimit.valueAsNumber : null;
    for (const key of ['mode', 'minutes', 'reason', 'activity', 'contact', 'region']) next[key] = document.getElementById(key).value;
    let saved = false;
    try {
      await ask('save', {settings: next});
      saved = true;
      dirty = false;
      await load();
      if (next.mode === 'cooldown' && settings.maxAccessMinutes !== next.maxAccessMinutes) {
        setStatus('Your access limit could not be saved. Reload Steady at chrome://extensions, reopen Settings, and save the limit again.', 'error');
      } else {
        setStatus('Your plan is saved.', 'success');
      }
    } catch (error) {
      if (saved) setStatus('Your plan is saved, but this page could not refresh. Reload the page to see it.', 'error');
      else if ($('#minutes').value === 'prototype' && error.message === 'Choose a supported delay.') {
        setStatus('Chrome is running an older version of Steady. Reload Steady at chrome://extensions, reopen Settings, and save the 10-second option again.', 'error');
        setFieldError('minutes', 'Choose a supported delay.');
      } else placeServerError(error);
    }
  });
});
$('#clear').addEventListener('click', async () => {
  if (busy || !ready) return;
  busy = true;
  setFormEnabled(false);
  const confirmed = confirm('Clear recorded activity? Your plan and active cooling-off period will stay in place.');
  if (!confirmed) { busy = false; setFormEnabled(true); return; }
  const button = $('#clear');
  const previous = button.textContent;
  button.textContent = 'Clearing…';
  button.setAttribute('aria-busy', 'true');
  try {
    await ask('clear');
    setStatus('Activity cleared.', 'success');
  } catch (error) {
    setStatus(readable(error), 'error');
  } finally {
    button.textContent = previous;
    button.removeAttribute('aria-busy');
    busy = false;
    if (ready) setFormEnabled(true);
  }
});
$('#reset').addEventListener('click', async () => {
  if (busy || !ready) return;
  busy = true;
  setFormEnabled(false);
  const confirmed = confirm('Delete your plan, support email, custom sites, and activity? Default blocking will be restored.');
  if (!confirmed) { busy = false; setFormEnabled(true); return; }
  const button = $('#reset');
  const previous = button.textContent;
  button.textContent = 'Deleting…';
  button.setAttribute('aria-busy', 'true');
  try {
    await ask('reset');
    dirty = false;
    await load();
    setStatus('Personal data deleted. Default blocking is active.', 'success');
  } catch (error) {
    setStatus(readable(error), 'error');
  } finally {
    button.textContent = previous;
    button.removeAttribute('aria-busy');
    busy = false;
    if (ready) setFormEnabled(true);
  }
});
window.addEventListener('beforeunload', event => {
  if (!dirty) return;
  event.preventDefault();
  event.returnValue = '';
});

load().catch(error => {
  showListsUnavailable();
  showLoadBanner(readable(error), true);
});
