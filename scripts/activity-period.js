import {bindActivityCalendar} from './activity-calendar.js';
import {bindDashboardDropdown} from './dashboard-dropdown.js';

const dateFormat = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'});

export function activityPeriodBounds({start, end, days}) {
  const previousStart = new Date(start);
  previousStart.setDate(previousStart.getDate() - days);
  const endExclusive = new Date(end);
  endExclusive.setDate(endExclusive.getDate() + 1);
  return {previousStart, endExclusive};
}

export function bindActivityPeriod(onChange) {
  const trigger = document.querySelector('#period');
  const label = document.querySelector('#period-label');
  const menu = document.querySelector('#period-options');
  const calendar = document.querySelector('#custom-period');
  let custom = null;
  const openCalendar = bindActivityCalendar(calendar, (range, event) => apply(menu.lastElementChild, event, range));
  const dropdown = bindDashboardDropdown(trigger, menu, (choice, event) => {
    if (choice.dataset.days) {
      apply(choice, event);
    } else {
      dropdown.show(calendar);
      openCalendar(custom);
    }
  }, calendar);

  function range() {
    if (custom) return custom;
    const days = Number(dropdown.selected.dataset.days);
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const start = new Date(end);
    start.setDate(start.getDate() - days + 1);
    return {start, end, days};
  }

  function apply(choice, event, selectedRange = null) {
    const before = range();
    custom = selectedRange;
    dropdown.select(choice);
    label.textContent = custom ? dateFormat.formatRange(custom.start, custom.end) : choice.textContent;
    const fullLabel = custom ? new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'}).formatRange(custom.start, custom.end) : '';
    if (custom) trigger.setAttribute('aria-label', `Activity period, ${fullLabel}`);
    else trigger.removeAttribute('aria-label');
    const after = range();
    const changed = before.start.getTime() !== after.start.getTime() || before.end.getTime() !== after.end.getTime();
    onChange(changed && event.detail > 0);
  }

  return range;
}
