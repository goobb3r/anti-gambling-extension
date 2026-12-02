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
    const responses = devDemoSeeded ? [] : demo.checkins.map(({daysAgo, time, ...answer}) => ({
      ...answer, recordedAt: sampleDate(daysAgo, time)
    }));
    const linked = new Set(checkins.map(({episodeId}) => episodeId));
    const savedStarts = new Map(events.map(({id, startedAt}) => [id, startedAt]));
    const visits = demo.events
      .map(({daysAgo, time, site, actions, checkin = []}, index) => {
        const id = `demo-${index}`;
        // Keep the visit and its saved answers on the same date when refreshing demo data.
        const startedAt = (linked.has(id) ? savedStarts.get(id) : undefined) ?? sampleDate(daysAgo, time);
        return {id, site, actions, startedAt, checkin};
      })
      .sort((a, b) => b.startedAt - a.startedAt)
      .slice(0, Math.max(0, 500 - recorded.length))
      .map(({checkin, ...visit}) => {
        if (!linked.has(visit.id)) {
          for (const [questionIndex, answer] of checkin.entries()) {
            responses.push({...answer, episodeId: visit.id, recordedAt: visit.startedAt + questionIndex * 60000});
          }
        }
        return visit;
      });
    update.events = [...recorded, ...visits].sort((a, b) => b.startedAt - a.startedAt);
    update.checkins = [...checkins, ...responses.slice(0, Math.max(0, 500 - checkins.length))]
      .sort((a, b) => b.recordedAt - a.recordedAt);
  }
  if (!devDemoSeeded && !settings) {
    update.settings = validateSettings(demo.settings);
    await syncRules(update.settings);
  }
  await chrome.storage.local.set(update);
  checked = true;
}
