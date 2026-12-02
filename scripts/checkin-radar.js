import {activityPeriodBounds} from './activity-period.js';
import {CHECKIN_QUESTIONS} from './checkin-questions.js';
import {bindDashboardDropdown} from './dashboard-dropdown.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RADIUS = 94;
const percent = new Intl.NumberFormat(undefined, {style: 'percent', maximumFractionDigits: 1});
const dateFormat = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric'});
const dateFormatWithYear = new Intl.DateTimeFormat(undefined, {month: 'short', day: 'numeric', year: 'numeric'});

function svg(tag, attributes, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function drawRadar(graphic, axes, series, revealSeries) {
  const fourAxes = axes.length === 4;
  const radius = fourAxes ? 74 : RADIUS;
  graphic.setAttribute('viewBox', fourAxes ? '0 -8 360 292' : '0 -8 360 236');
  function point(index, proportion, distance = radius) {
    const angle = index * 2 * Math.PI / axes.length;
    return [180 + Math.sin(angle) * proportion * distance, 141 - Math.cos(angle) * proportion * distance];
  }
  const rings = [0.25, 0.5, 0.75, 1].map(proportion => svg('polygon', {
    class: 'radar-grid', points: axes.map((_, index) => point(index, proportion).join(',')).join(' ')
  }));
  const spokes = axes.map((_, index) => {
    const [x, y] = point(index, 1);
    return svg('line', {class: 'radar-grid', x1: 180, y1: 141, x2: x, y2: y});
  });
  const labels = axes.map(([answer, label], index) => {
    const sideLabel = fourAxes && index % 2 === 1;
    const [x, y] = point(index, 1, radius + (sideLabel ? 10 : 24));
    const wrapAt = sideLabel ? 9 : 12;
    const words = label.split(' ');
    const lines = [''];
    for (const word of words) {
      const last = lines.at(-1);
      if (last && last.length + word.length + 1 > wrapAt) lines.push(word);
      else lines[lines.length - 1] = last ? `${last} ${word}` : word;
    }
    const lineHeight = 18;
    const anchor = sideLabel ? (index === 1 ? 'start' : 'end') : 'middle';
    const text = svg('text', {
      class: 'radar-label', 'data-radar-answer': answer,
      x, y: y - (lines.length - 1) * lineHeight / 2,
      'text-anchor': anchor, 'dominant-baseline': 'middle'
    });
    lines.forEach((line, lineIndex) => text.append(svg('tspan', {x, dy: lineIndex ? lineHeight : 0}, line)));
    return text;
  });
  const plots = series.filter(({total}) => total).map(({name, total, counts}) => {
    const vertices = axes.map(([key], index) => point(index, counts[key] / total));
    const group = svg('g', {class: `radar-series checkin-${name}`});
    group.toggleAttribute('data-reveal', revealSeries);
    group.append(svg('polygon', {points: vertices.map(vertex => vertex.join(',')).join(' ')}));
    for (const [index, [x, y]] of vertices.entries()) {
      const answer = axes[index][0];
      if (!counts[answer]) continue;
      const marker = svg('g', {class: 'radar-point', 'data-radar-answer': answer});
      marker.append(
        svg('circle', {class: 'radar-point-hit', cx: x, cy: y, r: 16}),
        svg('circle', {class: 'radar-point-halo', cx: x, cy: y, r: 8}),
        svg('circle', {class: 'radar-point-dot', cx: x, cy: y, r: 3.5})
      );
      group.append(marker);
    }
    return group;
  });
  graphic.replaceChildren(...rings, ...spokes, ...labels, ...plots);
}

export function bindCheckinRadar(getRange) {
  const questionTrigger = document.querySelector('#checkin-question');
  const questionLabel = document.querySelector('#checkin-question-label');
  const questionMenu = document.querySelector('#checkin-question-options');
  const status = document.querySelector('#checkin-chart-status');
  const chart = document.querySelector('#checkin-chart');
  const graphic = document.querySelector('#checkin-radar');
  const table = document.querySelector('#checkin-comparison');
  const totals = document.querySelector('#checkin-totals');
  const selectedDates = document.querySelector('#checkin-selected-dates');
  const previousDates = document.querySelector('#checkin-previous-dates');
  const hoverPointer = matchMedia('(hover: hover) and (pointer: fine)');
  let responses;
  let awaitingFirstView = true;
  let hoveredAnswer;
  let pinnedAnswer;

  const firstViewObserver = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < 0.2) return;
    for (const series of graphic.querySelectorAll('.radar-series')) series.setAttribute('data-reveal', '');
    finishFirstView();
  }, {threshold: 0.2});
  graphic.setAttribute('data-reveal-pending', '');
  firstViewObserver.observe(graphic);

  function finishFirstView() {
    awaitingFirstView = false;
    graphic.removeAttribute('data-reveal-pending');
    firstViewObserver.disconnect();
  }

  function answerAt(target) {
    return target.closest('[data-radar-answer]')?.dataset.radarAnswer;
  }

  function highlightAnswers(animate = false) {
    const focusedButton = table.querySelector('.radar-answer-button:focus-visible');
    const focusedAnswer = focusedButton ? answerAt(focusedButton) : undefined;
    chart.toggleAttribute('data-point-motion', animate);
    for (const target of chart.querySelectorAll('[data-radar-answer]')) {
      const answer = target.dataset.radarAnswer;
      const pinned = answer === pinnedAnswer;
      target.toggleAttribute('data-pinned', pinned);
      target.toggleAttribute('data-highlighted', pinned || answer === hoveredAnswer || answer === focusedAnswer);
      target.querySelector('.radar-answer-button')?.setAttribute('aria-pressed', String(pinned));
    }
  }

  chart.addEventListener('pointerover', event => {
    if (!hoverPointer.matches || event.pointerType === 'touch') return;
    const answer = answerAt(event.target);
    if (answer === hoveredAnswer) return;
    hoveredAnswer = answer;
    highlightAnswers(true);
  });
  chart.addEventListener('pointerleave', () => {
    if (!hoveredAnswer) return;
    hoveredAnswer = undefined;
    highlightAnswers(true);
  });
  chart.addEventListener('click', event => {
    const answer = answerAt(event.target);
    if (!answer && !graphic.contains(event.target)) return;
    pinnedAnswer = pinnedAnswer === answer ? undefined : answer;
    highlightAnswers(event.detail > 0);
  });
  chart.addEventListener('focusin', event => {
    if (event.target.matches('.radar-answer-button:focus-visible')) highlightAnswers();
  });
  chart.addEventListener('focusout', event => {
    if (event.target.matches('.radar-answer-button')) highlightAnswers();
  });
  chart.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !pinnedAnswer) return;
    pinnedAnswer = undefined;
    highlightAnswers();
  });

  for (const [key, {label}] of Object.entries(CHECKIN_QUESTIONS)) {
    const choice = document.createElement('button');
    choice.type = 'button';
    choice.className = 'static';
    choice.dataset.question = key;
    choice.setAttribute('aria-pressed', String(key === 'urge'));
    choice.textContent = label;
    questionMenu.append(choice);
  }
  const questionDropdown = bindDashboardDropdown(questionTrigger, questionMenu, (choice, event) => {
    const changed = choice !== questionDropdown.selected;
    questionLabel.textContent = choice.textContent;
    questionDropdown.select(choice);
    if (!changed) return;
    if (awaitingFirstView) finishFirstView();
    render(event.detail > 0);
  });
  questionLabel.textContent = questionDropdown.selected.textContent;

  function render(revealSeries = false) {
    if (responses === undefined) return;
    const focusedAnswer = table.contains(document.activeElement) ? answerAt(document.activeElement) : undefined;
    hoveredAnswer = undefined;
    chart.hidden = true;
    status.hidden = false;
    if (!responses) {
      status.textContent = 'Check-in chart couldn’t load. Refresh the page to try again.';
      if (focusedAnswer) questionTrigger.focus({preventScroll: true});
      return;
    }
    const question = questionDropdown.selected.dataset.question;
    if (!Object.hasOwn(CHECKIN_QUESTIONS[question].options, pinnedAnswer)) pinnedAnswer = undefined;
    const axes = Object.entries(CHECKIN_QUESTIONS[question].options);
    const range = getRange();
    const {previousStart, endExclusive} = activityPeriodBounds(range);
    const now = Date.now();
    const [previous, current] = ['previous', 'current'].map(name => ({
      name, total: 0, counts: Object.fromEntries(axes.map(([key]) => [key, 0]))
    }));
    for (const response of responses) {
      const {question: key = 'urge', answer, rating, recordedAt} = response;
      const value = answer ?? rating;
      if (key !== question || !Object.hasOwn(current.counts, value) ||
          !Number.isFinite(recordedAt) || recordedAt < previousStart || recordedAt >= endExclusive || recordedAt > now) continue;
      const period = recordedAt < range.start ? previous : current;
      period.counts[value]++;
      period.total++;
    }

    if (!current.total && !previous.total) {
      status.textContent = 'No answers to this question in either period.';
      if (focusedAnswer) questionTrigger.focus({preventScroll: true});
      return;
    }
    status.hidden = true;
    chart.hidden = false;
    const priorEnd = new Date(range.start);
    priorEnd.setDate(priorEnd.getDate() - 1);
    const format = previousStart.getFullYear() === new Date(now).getFullYear() ? dateFormat : dateFormatWithYear;
    selectedDates.textContent = format.formatRange(range.start, range.end);
    previousDates.textContent = format.formatRange(previousStart, priorEnd);
    drawRadar(graphic, axes, [current, previous], revealSeries && !awaitingFirstView);
    table.replaceChildren();
    for (const [key, label] of axes) {
      const row = table.insertRow();
      row.dataset.radarAnswer = key;
      const heading = document.createElement('th');
      heading.scope = 'row';
      const answerButton = document.createElement('button');
      answerButton.type = 'button';
      answerButton.className = 'radar-answer-button static';
      answerButton.textContent = label;
      heading.append(answerButton);
      row.append(heading);
      for (const period of [current, previous]) {
        const cell = row.insertCell();
        if (!period.total) {
          cell.textContent = '—';
          continue;
        }
        const count = period.counts[key];
        const countLabel = document.createElement('strong');
        countLabel.textContent = count;
        const share = document.createElement('span');
        share.className = 'checkin-share';
        share.textContent = `(${percent.format(count / period.total)})`;
        cell.append(countLabel, ' ', share);
      }
    }
    totals.replaceChildren();
    const row = totals.insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = 'Total answers';
    row.append(heading);
    for (const period of [current, previous]) row.insertCell().textContent = period.total;
    if (focusedAnswer) {
      const button = table.querySelector(`[data-radar-answer="${CSS.escape(focusedAnswer)}"] button`);
      (button ?? questionTrigger).focus({preventScroll: true});
    }
    highlightAnswers();
  }

  return {render, update(records) {responses = records; render();}};
}
