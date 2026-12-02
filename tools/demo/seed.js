import {validateSettings} from '../../scripts/core.js';
import demo from './steady-demo.json';

let checked = false;

function sampleDate(daysAgo, time) {
  const date = new Date();
  const [hours, minutes] = time.split(':').map(Number);
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hours, minutes, 0, 0);
  return date.getTime();
}

// The development worker calls this inside its serialized state reader.
export async function seedDemoData(syncRules) {
  if (checked) return;
  const {settings, events = [], checkins = [], devDemoSeeded} =
    await chrome.storage.local.get(['settings', 'events', 'checkins', 'devDemoSeeded']);
  if (devDemoSeeded === demo.version) {
    checked = true;
    return;
  }

  const recorded = events.filter(({id}) => !/^demo-\d+$/.test(id));
  const update = {devDemoSeeded: demo.version};
  // Refresh old samples only when they are still present. Clear Activity should stay cleared.
  if (!devDemoSeeded || recorded.length !== events.length) {
    const visits = demo.events.slice(0, Math.max(0, 500 - recorded.length))
      .map(({daysAgo, time, site, actions}, index) => ({
        id: `demo-${index}`, site, actions, startedAt: sampleDate(daysAgo, time)
      }));
    update.events = [...recorded, ...visits].sort((a, b) => b.startedAt - a.startedAt);
  }
  if (!devDemoSeeded) {
    const responses = demo.checkins.map(({daysAgo, time, ...answer}) => ({
      ...answer, recordedAt: sampleDate(daysAgo, time)
    }));
    update.checkins = [...checkins, ...responses.slice(0, Math.max(0, 500 - checkins.length))]
      .sort((a, b) => b.recordedAt - a.recordedAt);
    if (!settings) {
      update.settings = validateSettings(demo.settings);
      await syncRules(update.settings);
    }
  }
  await chrome.storage.local.set(update);
  checked = true;
}
