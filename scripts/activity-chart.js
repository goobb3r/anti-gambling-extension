const SVG_NS = 'http://www.w3.org/2000/svg';
const PLOT_WIDTH = 1000;
const PLOT_HEIGHT = 200;
const SCALE_HEIGHT = 160;
const SWEEP_RESPONSE_MS = 210;
const SNAP_RESPONSE_MS = 65;
const SNAP_ENTER_PX = 14;
const SNAP_EXIT_PX = 20;
const dateFormat = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'});
const weekdayFormat = new Intl.DateTimeFormat(undefined, {weekday: 'short'});

function element(tag, className, content) {
  const node = document.createElement(tag);
  node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function svg(tag, attributes) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function axisStep(maximum) {
  const target = Math.max(1, maximum / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  return [1, 2, 5, 10].find(value => value * magnitude >= target) * magnitude;
}

function smoothLine(points) {
  let line = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const current = points[index];
    // Evenly spaced control points make x linear along each cubic.
    const third = (current.x - previous.x) / 3;
    line += ` C ${previous.x + third} ${previous.y}, ${current.x - third} ${current.y}, ${current.x} ${current.y}`;
  }
  return line;
}

export function renderActivityChart(chart, days, pinnedDay, onDaySelect) {
  const activeIndex = chart.contains(document.activeElement) ? Number(document.activeElement.dataset.day) : -1;
  const maximum = Math.max(1, ...days.map(({count}) => count));
  const step = axisStep(maximum);
  const ceiling = Math.ceil(maximum / step) * step;
  const yFor = count => PLOT_HEIGHT - count / ceiling * SCALE_HEIGHT;
  const today = new Date().toDateString();
  const points = days.map((day, index) => ({
    ...day,
    isToday: day.date.toDateString() === today,
    x: (index + 0.5) / days.length * PLOT_WIDTH,
    y: yFor(day.count)
  }));

  const axis = element('div', 'chart-axis');
  axis.setAttribute('aria-hidden', 'true');
  axis.append(element('span', 'chart-axis-title', 'Interruptions'));
  const plot = element('div', 'chart-plot');
  const graphic = svg('svg', {viewBox: `0 0 ${PLOT_WIDTH} ${PLOT_HEIGHT}`, preserveAspectRatio: 'none', 'aria-hidden': 'true'});
  for (let value = 0; value <= ceiling; value += step) {
    const y = yFor(value);
    const tick = element('span', 'chart-tick', value);
    tick.style.top = `${y / PLOT_HEIGHT * 100}%`;
    axis.append(tick);
    graphic.append(svg('line', {
      class: value === 0 ? 'chart-gridline chart-baseline' : 'chart-gridline',
      x1: 0, x2: PLOT_WIDTH, y1: y, y2: y
    }));
  }
  const line = smoothLine(points);
  const fillId = `${chart.id}-area-fill`;
  const fill = svg('linearGradient', {id: fillId, x1: 0, x2: 0, y1: 0, y2: PLOT_HEIGHT, gradientUnits: 'userSpaceOnUse'});
  fill.append(
    svg('stop', {class: 'chart-fill-top', offset: '0%'}),
    svg('stop', {class: 'chart-fill-middle', offset: '58%'}),
    svg('stop', {class: 'chart-fill-bottom', offset: '100%'})
  );
  const defs = svg('defs', {});
  const maskId = `${chart.id}-hover-mask`;
  const fadeId = `${chart.id}-hover-fade`;
  const fade = svg('linearGradient', {id: fadeId});
  const fullStop = svg('stop', {offset: '100%', 'stop-color': 'white'});
  const dimStop = svg('stop', {class: 'chart-dim-stop', offset: '100%', 'stop-color': 'white'});
  fade.append(svg('stop', {offset: '0%', 'stop-color': 'white'}), fullStop, dimStop);
  const maskBounds = {x: 0, y: -PLOT_HEIGHT, width: PLOT_WIDTH, height: PLOT_HEIGHT * 3};
  const mask = svg('mask', {id: maskId, maskUnits: 'userSpaceOnUse', 'mask-type': 'alpha', ...maskBounds});
  mask.append(svg('rect', {...maskBounds, fill: `url(#${fadeId})`}));
  defs.append(fill, fade, mask);
  const area = svg('path', {
    class: 'chart-area',
    fill: `url(#${fillId})`,
    d: `${line} L ${points.at(-1).x} ${PLOT_HEIGHT} L ${points[0].x} ${PLOT_HEIGHT} Z`
  });
  if (!chart.hasAttribute('data-area-revealed') && days.some(({count}) => count > 0)) {
    chart.setAttribute('data-area-revealed', '');
    area.classList.add('chart-area-enter');
  }
  const series = svg('g', {class: 'chart-series', mask: `url(#${maskId})`});
  series.append(area, svg('path', {class: 'chart-trend', d: line}));
  graphic.append(defs, series);

  const labels = element('div', 'chart-dates');
  labels.setAttribute('aria-hidden', 'true');
  const targets = element('div', 'chart-targets');
  const showEveryDay = days.length <= 7;
  const labelIndices = new Set(Array.from({length: 6}, (_, index) => Math.round(index * (days.length - 1) / 5)));
  targets.classList.toggle('is-dense', !showEveryDay);
  labels.classList.toggle('is-dense', !showEveryDay);
  targets.style.setProperty('--chart-days', days.length);
  const sweep = element('div', 'chart-sweep');
  sweep.setAttribute('aria-hidden', 'true');
  sweep.hidden = true;
  const sweepCard = element('div', 'chart-sweep-card');
  const sweepDate = element('span', 'chart-tooltip-date');
  const sweepCount = element('strong', 'chart-tooltip-count');
  sweepCard.append(sweepDate, sweepCount);
  sweep.append(element('span', 'chart-sweep-guide'), sweepCard);
  const last = points.at(-1);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let sweepX = last.x;
  let targetX = last.x;
  let frame = 0;
  let previousTime = 0;
  let labelIndex = -1;
  let snappedIndex = -1;
  let cardRange = 0;
  let firstDimmed = points.length;
  let pinnedIndex = -1;

  function drawSweep() {
    const split = `${sweepX / PLOT_WIDTH * 100}%`;
    fullStop.setAttribute('offset', split);
    dimStop.setAttribute('offset', split);
    sweep.style.setProperty('--sweep-x', split);
    const nextDot = points.findIndex(({x}) => x > sweepX);
    const boundary = nextDot === -1 ? points.length : nextDot;
    for (let index = Math.min(firstDimmed, boundary); index < Math.max(firstDimmed, boundary); index++) {
      buttons[index].toggleAttribute('data-after-sweep', index >= boundary);
    }
    firstDimmed = boundary;
    const showCard = snappedIndex !== -1 && Math.abs(targetX - sweepX) <= cardRange;
    if (showCard && snappedIndex !== labelIndex) {
      const {date, count, isToday} = points[snappedIndex];
      sweepDate.textContent = isToday ? 'Today · so far' : dateFormat.format(date);
      sweepCount.textContent = `${count} ${count === 1 ? 'interruption' : 'interruptions'}`;
      labelIndex = snappedIndex;
    }
    sweepCard.classList.toggle('is-visible', showCard);
  }

  function animateSweep(time) {
    frame = 0;
    const remaining = targetX - sweepX;
    const elapsed = previousTime ? time - previousTime : 1000 / 60;
    const settled = reducedMotion.matches || Math.abs(remaining) < 2;
    const response = snappedIndex === -1 ? SWEEP_RESPONSE_MS : SNAP_RESPONSE_MS;
    sweepX = settled ? targetX : sweepX + remaining * (1 - Math.exp(-elapsed / response));
    drawSweep();
    previousTime = settled ? 0 : time;
    if (!settled) frame = requestAnimationFrame(animateSweep);
  }

  function hideSweep() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousTime = 0;
    sweepX = last.x;
    snappedIndex = -1;
    sweepCard.classList.remove('is-visible');
    sweep.hidden = true;
    plot.removeAttribute('data-sweeping');
  }
  const tooltips = points.map(({date, count, isToday, x, y}) => {
    const tooltip = element('div', 'chart-tooltip');
    tooltip.append(
      element('span', 'chart-tooltip-date', isToday ? 'Today · so far' : dateFormat.format(date)),
      element('strong', 'chart-tooltip-count', `${count} ${count === 1 ? 'interruption' : 'interruptions'}`)
    );
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.style.setProperty('--point-x', x / PLOT_WIDTH * 100);
    tooltip.style.setProperty('--point-y', (1 - y / PLOT_HEIGHT) * 100);
    return tooltip;
  });

  let highlighted = -1;
  function highlight(index) {
    if (highlighted === index) return;
    buttons[highlighted]?.classList.remove('is-highlighted');
    tooltips[highlighted]?.classList.remove('is-visible');
    highlighted = index;
    buttons[index]?.classList.add('is-highlighted');
    tooltips[index]?.classList.add('is-visible');
  }

  let tabIndex = activeIndex >= 0 ? Math.min(activeIndex, points.length - 1) : points.length - 1;
  const buttons = points.map(({date, count, isToday, x, y}, index) => {
    const button = element('button', 'chart-day static');
    button.type = 'button';
    button.dataset.day = index;
    button.toggleAttribute('data-empty', count === 0);
    button.tabIndex = index === tabIndex ? 0 : -1;
    button.style.setProperty('--point-y', `${y / PLOT_HEIGHT * 100}%`);
    const countLabel = `${count} ${count === 1 ? 'interruption' : 'interruptions'}`;
    const dateLabel = dateFormat.format(date);
    button.setAttribute('aria-label', isToday ? `Today, ${dateLabel}, ${countLabel} so far` : `${dateLabel}, ${countLabel}`);
    button.setAttribute('aria-pressed', 'false');
    button.append(element('span', 'chart-marker'));
    if (showEveryDay || labelIndices.has(index)) {
      const label = element('span', 'chart-date', isToday ? 'Today' : showEveryDay ? weekdayFormat.format(date) : dateLabel);
      if (isToday) {
        label.classList.add('chart-date-today');
        label.append(element('span', 'chart-date-partial', 'so far'));
      }
      const position = `${x / PLOT_WIDTH * 100}%`;
      label.style.left = showEveryDay ? position : `clamp(1.5rem, ${position}, 100% - 1.5rem)`;
      labels.append(label);
    }
    return button;
  });

  function select(index) {
    buttons[tabIndex].tabIndex = -1;
    tabIndex = index;
    buttons[tabIndex].tabIndex = 0;
  }

  function pin(index) {
    hideSweep();
    highlight(-1);
    buttons[pinnedIndex]?.setAttribute('aria-pressed', 'false');
    pinnedIndex = index;
    plot.toggleAttribute('data-pinned', index !== -1);
    if (index === -1) return;
    buttons[index].setAttribute('aria-pressed', 'true');
    snappedIndex = index;
    sweepX = targetX = points[index].x;
    drawSweep();
    sweep.hidden = false;
    plot.setAttribute('data-sweeping', '');
  }

  function togglePin(index) {
    pin(pinnedIndex === index ? -1 : index);
    onDaySelect(points[pinnedIndex]?.date ?? null);
  }

  for (const [index, button] of buttons.entries()) {
    button.addEventListener('focus', () => {
      select(index);
      if (pinnedIndex !== -1) return;
      if (button.matches(':focus-visible')) hideSweep();
      highlight(index);
    });
    button.addEventListener('click', () => togglePin(index));
    button.addEventListener('keydown', event => {
      const next = {
        ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(points.length - 1, index + 1),
        Home: 0, End: points.length - 1
      }[event.key];
      if (event.key === 'Escape') {
        if (pinnedIndex !== -1) {
          event.preventDefault();
          togglePin(pinnedIndex);
          return;
        }
        hideSweep();
        highlight(-1);
      }
      if (next === undefined) return;
      event.preventDefault();
      if (pinnedIndex === -1) hideSweep();
      buttons[next].focus();
    });
  }
  plot.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse') return;
    if (pinnedIndex !== -1) return;
    const {left, width} = plot.getBoundingClientRect();
    const unitsPerPixel = PLOT_WIDTH / width;
    const cursorX = (event.clientX - left) * unitsPerPixel;
    const spacing = PLOT_WIDTH / points.length;
    const index = Math.max(0, Math.min(points.length - 1, Math.floor(cursorX / spacing)));
    const point = points[index];
    const radius = index === snappedIndex ? SNAP_EXIT_PX : SNAP_ENTER_PX;
    snappedIndex = Math.abs(cursorX - point.x) <= Math.min(radius * unitsPerPixel, spacing * 0.42) ? index : -1;
    cardRange = Math.min(8 * unitsPerPixel, spacing * 0.24);
    targetX = snappedIndex === -1 ? Math.max(points[0].x, Math.min(last.x, cursorX)) : point.x;
    if (sweep.hidden) {
      drawSweep();
      sweep.hidden = false;
      plot.setAttribute('data-sweeping', '');
    }
    if (!frame) frame = requestAnimationFrame(animateSweep);
  });
  plot.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse' || sweep.hidden) return;
    if (pinnedIndex !== -1) return;
    if (targets.querySelector(':focus-visible')) {
      hideSweep();
      return;
    }
    targetX = last.x;
    snappedIndex = -1;
    sweepCard.classList.remove('is-visible');
    if (!frame) frame = requestAnimationFrame(animateSweep);
  });
  targets.addEventListener('focusout', event => {
    if (!targets.contains(event.relatedTarget)) highlight(-1);
  });
  targets.append(...buttons);
  plot.append(graphic, targets, sweep, ...tooltips);
  chart.replaceChildren(axis, plot, labels);
  if (pinnedDay) pin(points.findIndex(({date}) => +date === +pinnedDay));
  if (activeIndex >= 0) buttons[tabIndex].focus({preventScroll: true});
  return () => pin(-1);
}
