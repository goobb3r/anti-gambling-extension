import {activityPeriodBounds} from './activity-period.js';
import {CHECKIN_QUESTIONS} from './checkin-questions.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const RADIUS = 94;
const percent = new Intl.NumberFormat(undefined, {style: 'percent', maximumFractionDigits: 1});

function svg(tag, attributes, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}

function drawRadar(graphic, axes, series) {
  graphic.setAttribute('viewBox', axes.length === 3 ? '0 0 360 228' : '0 0 360 284');
  function point(index, proportion) {
    const angle = index * 2 * Math.PI / axes.length;
    return [180 + Math.sin(angle) * proportion * RADIUS, 141 - Math.cos(angle) * proportion * RADIUS];
  }
  const rings = [0.25, 0.5, 0.75, 1].map(proportion => svg('polygon', {
    class: 'radar-grid', points: axes.map((_, index) => point(index, proportion).join(',')).join(' ')
  }));
  const spokes = axes.map((_, index) => {
    const [x, y] = point(index, 1);
    return svg('line', {class: 'radar-grid', x1: 180, y1: 141, x2: x, y2: y});
  });
  const labels = axes.map(([_, label], index) => {
    const [x, y] = point(index, 1.24);
    const words = label.split(' ');
    const lines = [''];
    for (const word of words) {
      const last = lines.at(-1);
      if (last && last.length + word.length >= 15) lines.push(word);
      else lines[lines.length - 1] = last ? `${last} ${word}` : word;
    }
    const text = svg('text', {class: 'radar-label', x, y: y - (lines.length - 1) * 7, 'text-anchor': 'middle', 'dominant-baseline': 'middle'});
    lines.forEach((line, lineIndex) => text.append(svg('tspan', {x, dy: lineIndex ? 14 : 0}, line)));
    return text;
  });
  const plots = series.filter(({total}) => total).map(({name, total, counts}) => {
    const vertices = axes.map(([key], index) => point(index, counts[key] / total));
    const group = svg('g', {class: `radar-series checkin-${name}`});
    group.append(svg('polygon', {points: vertices.map(vertex => vertex.join(',')).join(' ')}));
    for (const [index, [x, y]] of vertices.entries()) {
      if (counts[axes[index][0]]) group.append(svg('circle', {cx: x, cy: y, r: 3.5}));
    }
    return group;
  });
  graphic.replaceChildren(...rings, ...spokes, ...plots, ...labels);
}

export function bindCheckinRadar(getRange) {
  const question = document.querySelector('#checkin-question');
  const status = document.querySelector('#checkin-chart-status');
  const chart = document.querySelector('#checkin-chart');
  const graphic = document.querySelector('#checkin-radar');
  const table = document.querySelector('#checkin-comparison');
  const totals = document.querySelector('#checkin-totals');
  let responses;

  for (const [key, definition] of Object.entries(CHECKIN_QUESTIONS)) {
    question.add(new Option(definition.label, key));
  }

  function render() {
    if (responses === undefined) return;
    chart.hidden = true;
    status.hidden = false;
    if (!responses) {
      status.textContent = 'Check-in chart couldn’t load. Refresh the page to try again.';
      return;
    }
    const axes = Object.entries(CHECKIN_QUESTIONS[question.value].options);
    const range = getRange();
    const {previousStart, endExclusive} = activityPeriodBounds(range);
    const now = Date.now();
    const [previous, current] = ['previous', 'current'].map(name => ({
      name, total: 0, counts: Object.fromEntries(axes.map(([key]) => [key, 0]))
    }));
    for (const response of responses) {
      const {question: key = 'urge', answer, rating, recordedAt} = response;
      const value = answer ?? rating;
      if (key !== question.value || !Object.hasOwn(current.counts, value) ||
          !Number.isFinite(recordedAt) || recordedAt < previousStart || recordedAt >= endExclusive || recordedAt > now) continue;
      const period = recordedAt < range.start ? previous : current;
      period.counts[value]++;
      period.total++;
    }

    if (!current.total && !previous.total) {
      status.textContent = 'No answers to this question in either period.';
      return;
    }
    status.hidden = true;
    chart.hidden = false;
    drawRadar(graphic, axes, [previous, current]);
    table.replaceChildren();
    for (const [key, label] of axes) {
      const row = table.insertRow();
      const heading = document.createElement('th');
      heading.scope = 'row';
      heading.textContent = label;
      row.append(heading);
      for (const period of [current, previous]) {
        const count = period.counts[key];
        row.insertCell().textContent = period.total ? `${count} (${percent.format(count / period.total)})` : '—';
      }
    }
    totals.replaceChildren();
    const row = totals.insertRow();
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = 'Total answers';
    row.append(heading);
    for (const period of [current, previous]) row.insertCell().textContent = period.total;
  }

  question.addEventListener('change', render);
  return {render, update(records) {responses = records; render();}};
}
