const DAY_MS = 86_400_000;
const MIN_YEAR = 1900;
const MAX_RANGE_DAYS = 90;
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
  const earliest = new Date(MIN_YEAR, 0, 1);
  let today, cursor, start, end, message;

  for (let index = 0; index < 12; index++) {
    month.add(new Option(monthName.format(new Date(2000, index)), index));
  }
  for (let index = 0; index < 7; index++) {
    const day = document.createElement('th');
    day.scope = 'col';
    day.textContent = weekdayName.format(new Date(2023, 0, 1 + index));
    weekdays.append(day);
  }

  function render(focusDay = false) {
    const visibleYear = cursor.getFullYear();
    const visibleMonth = cursor.getMonth();
    const first = new Date(visibleYear, visibleMonth, 1);
    const firstCell = addDays(first, -first.getDay());
    const currentMonth = visibleYear === today.getFullYear();
    year.value = visibleYear;
    month.value = visibleMonth;
    for (const option of month.options) option.disabled = currentMonth && Number(option.value) > today.getMonth();
    heading.textContent = monthHeading.format(first);
    previous.disabled = first <= earliest;
    next.disabled = new Date(visibleYear, visibleMonth + 1, 1) > today;
    clear.disabled = !start;
    apply.disabled = !end;
    summary.textContent = message || (end ? shortDate.formatRange(start, end) :
      start ? 'Choose an end date within 90 days.' : 'Choose a start date.');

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
    grid.replaceChildren(...rows);
    if (focusDay) activeDay.focus({preventScroll: true});
  }

  function moveTo(date, focusDay = false) {
    cursor = date < earliest ? earliest : date > today ? today : date;
    render(focusDay);
  }

  function moveMonth(offset) {
    moveTo(new Date(cursor.getFullYear(), cursor.getMonth() + offset, 1));
  }

  previous.addEventListener('click', () => moveMonth(-1));
  next.addEventListener('click', () => moveMonth(1));
  for (const control of [year, month]) {
    control.addEventListener('change', () => {
      moveTo(new Date(Number(year.value), Number(month.value), 1));
    });
  }
  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-date]');
    if (!button || button.disabled) return;
    const date = new Date(Number(button.dataset.date));
    message = '';
    if (!start || end) {
      start = date;
      end = null;
    } else if (Math.abs(dayNumber(date) - dayNumber(start)) >= MAX_RANGE_DAYS) {
      message = 'Choose a range of 90 days or fewer.';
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
    message = '';
    render(true);
  });
  apply.addEventListener('click', () => {
    if (end) onApply({start, end, days: dayNumber(end) - dayNumber(start) + 1});
  });

  return function open(appliedRange) {
    const now = new Date();
    today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    start = appliedRange?.start ?? null;
    end = appliedRange?.end ?? null;
    message = '';
    cursor = start || today;
    year.replaceChildren();
    for (let value = today.getFullYear(); value >= MIN_YEAR; value--) year.add(new Option(value, value));
    render(true);
  };
}
