import {normalizeDomain, validateSettings} from './core.js';
import {request} from './ui.js';

const actions = new Set(['left', 'activity', 'contact', 'support', 'continued']);

function parseDemo(text) {
  const demo = JSON.parse(text);
  if (demo?.format !== 'steady-demo-v1' || !demo.settings || !Array.isArray(demo.events) || demo.events.length > 500) {
    throw new Error('Choose a Steady demo JSON file with a plan and up to 500 visits.');
  }
  const settings = validateSettings(demo.settings);
  const today = new Date();
  const events = demo.events.map((row, index) => {
    if (!row || !Number.isInteger(row.daysAgo) || row.daysAgo < 1 || row.daysAgo > 29 ||
        typeof row.time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time) ||
        !Array.isArray(row.actions) || row.actions.some(action => !actions.has(action))) {
      throw new Error(`Check the date, time, and actions for visit ${index + 1}.`);
    }
    const site = normalizeDomain(row.site);
    const [hours, minutes] = row.time.split(':').map(Number);
    const date = new Date(today);
    date.setDate(today.getDate() - row.daysAgo);
    date.setHours(hours, minutes, 0, 0);
    return {id: `demo-${index}`, site, startedAt: date.getTime(), actions: [...new Set(row.actions)]};
  });
  events.sort((a, b) => b.startedAt - a.startedAt);
  return {settings, events};
}

const form = document.querySelector('#demo-import');
const fileInput = document.querySelector('#demo-file');
const button = document.querySelector('#import-button');
const status = document.querySelector('#import-status');
const openPlan = document.querySelector('#open-plan');

function showStatus(message, error = false) {
  status.hidden = false;
  status.setAttribute('role', error ? 'alert' : 'status');
  status.textContent = message;
}

const isDemo = chrome.runtime?.getManifest().name.endsWith(' (Showcase demo)');
if (!isDemo) {
  button.disabled = true;
  showStatus('Open this page in the Steady showcase copy to import demo data.', true);
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!isDemo || button.disabled || !fileInput.files.length) return;

  button.disabled = true;
  openPlan.hidden = true;
  showStatus('Importing…');
  try {
    const {settings, events} = parseDemo(await fileInput.files[0].text());
    await request('save', {settings});
    await chrome.storage.local.set({events});
    showStatus(`Imported ${events.length} sample visits and the demo plan.`);
    openPlan.hidden = false;
  } catch (error) {
    showStatus(`Could not import demo data. ${error.message}`, true);
  } finally {
    button.disabled = false;
  }
});
