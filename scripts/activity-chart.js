const SVG_NS = 'http://www.w3.org/2000/svg';
const PLOT_WIDTH = 1000;
const PLOT_HEIGHT = 200;
const SCALE_HEIGHT = 160;
const SWEEP_RESPONSE_MS = 210;
const SNAP_RESPONSE_MS = 65;
const SNAP_ENTER_PX = 14;
const SNAP_EXIT_PX = 20;
const metricLabels = {interruptions: 'Interruptions', left: 'Times you left', continued: 'Times you continued'};
const shortMetricLabels = {interruptions: 'Stepped in', left: 'Left', continued: 'Continued'};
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

export function renderActivityChart(chart, days, metrics, pinnedDay, onDaySelect, revealSeries = false) {
  const activeIndex = chart.contains(document.activeElement) ? Number(document.activeElement.dataset.day) : -1;
  const maximum = Math.max(1, ...days.map(({counts}) => counts.interruptions));
  const step = axisStep(maximum);
  const ceiling = Math.ceil(maximum / step) * step;
  const yFor = count => PLOT_HEIGHT - count / ceiling * SCALE_HEIGHT;
  const today = new Date().toDateString();
  const interruptionsOnly = metrics.length === 1 && metrics[0] === 'interruptions';
  const points = days.map((day, index) => ({
    ...day,
    isToday: day.date.toDateString() === today,
    x: (index + 0.5) / days.length * PLOT_WIDTH,
    y: yFor(Math.max(...metrics.map(metric => day.counts[metric])))
  }));

  const axis = element('div', 'chart-axis');
  axis.setAttribute('aria-hidden', 'true');
  axis.append(element('span', 'chart-axis-title', interruptionsOnly ? 'Interruptions' : 'Visits'));
  const plot = element('div', 'chart-plot');
  plot.toggleAttribute('data-multiple', metrics.length > 1);
  plot.style.setProperty('--series-count', metrics.length);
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
  defs.append(fade, mask);
  const series = svg('g', {class: 'chart-series', mask: `url(#${maskId})`});
  const selection = `${+days[0].date}/${+days.at(-1).date}/${metrics.join(',')}`;
  const previousSeries = chart.querySelector('.chart-series');
  series.dataset.selection = selection;
  if (revealSeries && previousSeries && previousSeries.dataset.selection !== selection) {
    series.setAttribute('data-reveal', '');
    if (previousSeries.getAnimations().some(animation => animation.transitionProperty === 'opacity')) {
      series.style.setProperty('--chart-series-start', getComputedStyle(previousSeries).opacity);
    }
  }
  const trends = [];
  const revealAreas = !chart.hasAttribute('data-area-revealed') && days.some(({counts}) => counts.interruptions > 0);
  if (revealAreas) chart.setAttribute('data-area-revealed', '');
  for (const metric of metrics) {
    const fillId = `${chart.id}-area-${metric}`;
    const fill = svg('linearGradient', {
      id: fillId, 'data-series': metric, x1: 0, x2: 0, y1: 0, y2: PLOT_HEIGHT, gradientUnits: 'userSpaceOnUse'
    });
    fill.append(
      svg('stop', {class: 'chart-fill-top', offset: '0%'}),
      svg('stop', {class: 'chart-fill-middle', offset: '58%'}),
      svg('stop', {class: 'chart-fill-bottom', offset: '100%'})
    );
    defs.append(fill);
    const line = smoothLine(points.map(({x, counts}) => ({x, y: yFor(counts[metric])})));
    series.append(svg('path', {
      class: revealAreas ? 'chart-area chart-area-enter' : 'chart-area',
      fill: `url(#${fillId})`,
      d: `${line} L ${points.at(-1).x} ${PLOT_HEIGHT} L ${points[0].x} ${PLOT_HEIGHT} Z`
    }));
    trends.push(svg('path', {class: 'chart-trend', 'data-series': metric, d: line}));
  }
  series.append(...trends);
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
  const sweepGuide = element('span', 'chart-sweep-guide');
  const sweepCard = element('div', 'chart-sweep-card');
  sweep.append(sweepGuide, sweepCard);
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

  function tooltipContents({date, counts, isToday}) {
    const dateLabel = element('span', 'chart-tooltip-date', isToday ? 'Today · so far' : dateFormat.format(date));
    if (interruptionsOnly) {
      const count = counts.interruptions;
      return [dateLabel, element('strong', 'chart-tooltip-count', `${count} ${count === 1 ? 'interruption' : 'interruptions'}`)];
    }
    const rows = metrics.map(metric => {
      const row = element('span', 'chart-tooltip-series');
      row.dataset.series = metric;
      const label = metrics.length > 1 ? shortMetricLabels[metric] : metricLabels[metric];
      row.append(element('span', '', label), element('strong', 'chart-tooltip-count', counts[metric]));
      return row;
    });
    return [dateLabel, ...rows];
  }

  function drawSweep() {
    const split = sweepX / PLOT_WIDTH * 100;
    fullStop.setAttribute('offset', `${split}%`);
    dimStop.setAttribute('offset', `${split}%`);
    sweepGuide.style.transform = `translateX(${split}cqw)`;
    sweepCard.style.setProperty('--card-x', `${split}cqw`);
    const nextDot = points.findIndex(({x}) => x > sweepX);
    const boundary = nextDot === -1 ? points.length : nextDot;
    for (let index = Math.min(firstDimmed, boundary); index < Math.max(firstDimmed, boundary); index++) {
      buttons[index].toggleAttribute('data-after-sweep', index >= boundary);
    }
    firstDimmed = boundary;
    const showCard = snappedIndex !== -1 && Math.abs(targetX - sweepX) <= cardRange;
    if (showCard && snappedIndex !== labelIndex) {
      sweepCard.replaceChildren(...tooltipContents(points[snappedIndex]));
      labelIndex = snappedIndex;
    }
    sweepCard.classList.toggle('is-visible', showCard);
  }

  function animateSweep(time) {
    frame = 0;
    if (!plot.isConnected) return;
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
  const tooltips = points.map(point => {
    const tooltip = element('div', 'chart-tooltip');
    tooltip.append(...tooltipContents(point));
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.style.setProperty('--point-x', point.x / PLOT_WIDTH * 100);
    tooltip.style.setProperty('--point-y', (1 - point.y / PLOT_HEIGHT) * 100);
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
  const buttons = points.map(({date, counts, isToday, x, y}, index) => {
    const button = element('button', 'chart-day static');
    button.type = 'button';
    button.dataset.day = index;
    button.toggleAttribute('data-empty', y === PLOT_HEIGHT);
    button.tabIndex = index === tabIndex ? 0 : -1;
    button.style.setProperty('--point-y', `${y / PLOT_HEIGHT * 100}%`);
    const dateLabel = dateFormat.format(date);
    const values = metrics.map(metric => `${metricLabels[metric]}: ${counts[metric]}`).join(', ');
    button.setAttribute('aria-label', isToday ? `Today, ${dateLabel}, ${values} so far` : `${dateLabel}, ${values}`);
    button.setAttribute('aria-pressed', 'false');
    for (const metric of metrics) {
      const marker = element('span', 'chart-marker');
      marker.dataset.series = metric;
      marker.style.setProperty('--marker-y', `${yFor(counts[metric]) / PLOT_HEIGHT * 100}%`);
      button.append(marker);
    }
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
