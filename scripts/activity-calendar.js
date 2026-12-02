const DAY_MS = 86_400_000;
const ACTIVITY_WINDOW_DAYS = 30;
const monthName = new Intl.DateTimeFormat(undefined, {month: 'long'});
const monthHeading = new Intl.DateTimeFormat(undefined, {month: 'long', year: 'numeric'});
const weekdayName = new Intl.DateTimeFormat(undefined, {weekday: 'short'});
const fullDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'full'});
const shortDate = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium'});

function addDays(date, offset) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}

function dayNumber(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
}

export function bindActivityCalendar(panel, onApply) {
  const year = panel.querySelector('#calendar-year');
  const month = panel.querySelector('#calendar-month');
  const heading = panel.querySelector('#calendar-heading');
  const previous = panel.querySelector('#calendar-previous');
  const next = panel.querySelector('#calendar-next');
  const weekdays = panel.querySelector('#calendar-weekdays');
  const grid = panel.querySelector('#calendar-days');
  const summary = panel.querySelector('#calendar-summary');
  const clear = panel.querySelector('#calendar-clear');
  const apply = panel.querySelector('#calendar-apply');
  let earliest, today, cursor, start, end;

  for (let index = 0; index < 12; index++) {
    month.add(new Option(monthName.format(new Date(2000, index)), index));
  }
  for (let index = 0; index < 7; index++) {
    const day = document.createElement('th');
    day.scope = 'col';
    day.textContent = weekdayName.format(new Date(2023, 0, 1 + index));
    weekdays.append(day);
  }

  function render(focusDay = false, monthDirection = '') {
    const visibleYear = cursor.getFullYear();
    const visibleMonth = cursor.getMonth();
    const first = new Date(visibleYear, visibleMonth, 1);
    const firstCell = addDays(first, -first.getDay());
    year.value = visibleYear;
    month.value = visibleMonth;
    for (const option of month.options) {
      const index = Number(option.value);
      const monthStart = new Date(visibleYear, index, 1);
      const nextMonth = new Date(visibleYear, index + 1, 1);
      option.disabled = monthStart > today || nextMonth <= earliest;
    }
    heading.textContent = monthHeading.format(first);
    previous.disabled = first <= earliest;
    next.disabled = new Date(visibleYear, visibleMonth + 1, 1) > today;
    clear.disabled = !start;
    apply.disabled = !end;
    summary.textContent = end ? shortDate.formatRange(start, end) :
      start ? 'Choose an end date.' : `Choose a start date in the last ${ACTIVITY_WINDOW_DAYS} days.`;

    const rows = [];
    let activeDay;
    for (let week = 0; week < 6; week++) {
      const row = document.createElement('tr');
      for (let weekday = 0; weekday < 7; weekday++) {
        const date = addDays(firstCell, week * 7 + weekday);
        const cell = row.insertCell();
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'calendar-day static';
        button.textContent = date.getDate();
        button.dataset.date = date.getTime();
        button.setAttribute('aria-label', fullDate.format(date));
        button.disabled = date < earliest || date > today;
        button.tabIndex = +date === +cursor ? 0 : -1;
        if (button.tabIndex === 0) activeDay = button;
        if (+date === +today) button.setAttribute('aria-current', 'date');
        cell.toggleAttribute('data-other-month', date.getMonth() !== visibleMonth);
        const selected = start && date >= start && date <= (end || start);
        cell.setAttribute('aria-selected', String(Boolean(selected)));
        cell.toggleAttribute('data-start', Boolean(start && +date === +start));
        cell.toggleAttribute('data-end', Boolean(end && +date === +end));
        cell.append(button);
      }
      rows.push(row);
    }
    if (monthDirection) grid.dataset.monthMotion = monthDirection;
    else grid.removeAttribute('data-month-motion');
    grid.replaceChildren(...rows);
    if (focusDay) activeDay.focus({preventScroll: true});
  }

  function moveTo(date, focusDay = false, monthDirection = '') {
    cursor = date < earliest ? earliest : date > today ? today : date;
    render(focusDay, monthDirection);
  }

  function moveMonth(offset, event) {
    const button = event.currentTarget;
    const hadFocus = button === document.activeElement;
    const direction = event.detail > 0 ? (offset < 0 ? 'previous' : 'next') : '';
    moveTo(new Date(cursor.getFullYear(), cursor.getMonth() + offset, 1), false, direction);
    if (hadFocus && button.disabled) (offset < 0 ? next : previous).focus({preventScroll: true});
  }

  previous.addEventListener('click', event => moveMonth(-1, event));
  next.addEventListener('click', event => moveMonth(1, event));
  for (const control of [year, month]) {
    control.addEventListener('change', () => {
      moveTo(new Date(Number(year.value), Number(month.value), 1));
    });
  }
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-date]');
    if (!button || button.disabled) return;
    const date = new Date(Number(button.dataset.date));
    if (!start || end) {
      start = date;
      end = null;
    } else {
      end = date;
      if (start > end) [start, end] = [end, start];
    }
    moveTo(date, true);
  });
  grid.addEventListener('keydown', event => {
    if (!event.target.matches('[data-date]')) return;
    const offsets = {ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -cursor.getDay(), End: 6 - cursor.getDay()};
    if (!Object.hasOwn(offsets, event.key)) return;
    event.preventDefault();
    moveTo(addDays(cursor, offsets[event.key]), true);
  });
  clear.addEventListener('click', () => {
    start = end = null;
    render(true);
  });
  apply.addEventListener('click', event => {
    if (end) onApply({start, end, days: dayNumber(end) - dayNumber(start) + 1}, event);
  });

  return function open(appliedRange) {
    const now = new Date();
    today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    earliest = addDays(today, 1 - ACTIVITY_WINDOW_DAYS);
    const inWindow = appliedRange && appliedRange.start >= earliest && appliedRange.end <= today;
    start = inWindow ? appliedRange.start : null;
    end = inWindow ? appliedRange.end : null;
    cursor = start || today;
    year.replaceChildren();
    for (let value = today.getFullYear(); value >= earliest.getFullYear(); value--) year.add(new Option(value, value));
    render(true);
  };
}
