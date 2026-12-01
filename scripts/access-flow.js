import {createCountdown} from './countdown.js';
import {isAccessDuration} from './core.js';
import {setButtonLabel} from './ui.js';

export function createAccessFlow(container, timerElement, {getTarget, continueAccess, getMode = () => 'cooldown', getMaxAccessMinutes, onTick = () => {}, previewCompletionMotion = false}) {
  const stage = document.createElement('div'); stage.className = 'completion-stage'; stage.dataset.phase = 'timer';
  timerElement.before(stage); stage.append(timerElement);
  const check = document.createElement('div'); check.className = 'completion-check'; check.hidden = true;
  check.innerHTML = '<svg class="completion-icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="m4 10 4 4 8-8"/></svg>';
  const menu = document.createElement('form'); menu.className = 'access-menu'; menu.hidden = true;
  menu.innerHTML = '<p class="access-destination"></p><label>How long would you like access?<span class="select-field"><select class="access-duration"><option value="" disabled selected>Choose a duration</option></select><svg class="ui-icon select-chevron" aria-hidden="true" width="20" height="20"><use href="../assets/ui-icons.svg#chevron"></use></svg></span></label><p class="muted">The site will be blocked again when your time ends.</p><button class="confirm-access" type="submit" disabled><span class="button-label">Continue</span><svg class="ui-icon icon-directional" aria-hidden="true" width="20" height="20"><use href="../assets/ui-icons.svg#arrow"></use></svg></button><p class="access-error" role="alert"></p><a class="access-settings" href="settings.html#boundaries" target="_blank" rel="noopener" hidden>Open Settings</a>';
  const announcement = document.createElement('p'); announcement.className = 'sr-only'; announcement.setAttribute('role', 'status');
  const checkin = document.createElement('section'); checkin.className = 'access-menu urge-checkin'; checkin.hidden = true;
  checkin.innerHTML = '<h2>How is the urge now?</h2><p class="muted">This check-in is optional. Your site stays blocked.</p><div class="actions"><button type="button" class="secondary">Less intense</button><button type="button" class="secondary">About the same</button><button type="button" class="secondary">More intense</button></div><p class="checkin-response" role="status">You can leave, try your next step, or draft an email to your support person below.</p>';
  for (const button of checkin.querySelectorAll('button')) {
    const selectedIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    selectedIcon.setAttribute('class', 'ui-icon choice-check');
    selectedIcon.setAttribute('aria-hidden', 'true');
    selectedIcon.innerHTML = '<use href="../assets/ui-icons.svg#check"></use>';
    button.append(selectedIcon);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      for (const choice of checkin.querySelectorAll('button')) choice.setAttribute('aria-pressed', String(choice === button));
      checkin.querySelector('.checkin-response').textContent = button.textContent === 'Less intense'
        ? 'Take this moment to step away. You can leave this site whenever you are ready.'
        : 'You can try your next step again or reach out to someone. You do not have to wait here.';
    });
  }
  stage.append(check, menu, checkin); container.append(announcement);
  const duration = menu.querySelector('.access-duration');
  // Native selects may match :focus-visible on pointer clicks. Keep the
  // keyboard ring without drawing an extra box for mouse/touch interaction.
  duration.addEventListener('pointerdown', () => duration.classList.add('pointer-focus'));
  duration.addEventListener('keydown', () => duration.classList.remove('pointer-focus'));
  duration.addEventListener('blur', () => duration.classList.remove('pointer-focus'));
  const confirm = menu.querySelector('.confirm-access');
  const error = menu.querySelector('.access-error');
  const settingsLink = menu.querySelector('.access-settings');
  let completed = false, timeout, target = null, generation = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => motion.matches;
  const animations = new Map();
  const tokens = getComputedStyle(container);
  const easing = tokens.getPropertyValue('--ease-out').trim() || 'cubic-bezier(0.23, 1, 0.32, 1)';
  const enterMs = parseFloat(tokens.getPropertyValue('--motion-duration-enter')) || 250;
  const exitMs = parseFloat(tokens.getPropertyValue('--motion-duration-exit')) || 150;
  const contentMs = parseFloat(tokens.getPropertyValue('--motion-duration-content')) || 200;
  function animate(element, frames, duration, {curve = easing, onFinish} = {}) {
    return new Promise(resolve => {
      const animation = element.animate(frames, {duration, easing:curve, fill:'both'});
      // A wall-clock fallback keeps hidden/background tabs from waiting on paint.
      const settle = () => {
        if (!animations.delete(animation)) return;
        clearTimeout(end);
        // Hide an outgoing view before canceling its filled frames.
        onFinish?.();
        animation.cancel();
        resolve();
      };
      const end = setTimeout(settle, duration + 50);
      animations.set(animation, settle);
      animation.finished.then(settle, settle);
    });
  }
  function reveal(element) {
    animate(element, [{opacity:0}, {opacity:1}], contentMs);
  }
  motion.addEventListener('change', () => {
    if (!reduced() || previewCompletionMotion) return;
    check.removeAttribute('data-tracing');
    for (const settle of [...animations.values()]) settle();
  });
  async function showMenu(version) {
    if (version !== generation) return;
    await animate(check, [{opacity:1}, {opacity:0}], exitMs, {onFinish: () => { check.hidden = true; }});
    if (version !== generation) return;
    stage.dataset.phase = 'content';
    if (getMode() === 'block') {
      checkin.hidden = false; stage.classList.add('menu-ready');
      reveal(checkin);
      return;
    }
    menu.hidden = false; stage.classList.add('menu-ready');
    reveal(menu);
    const maximum = getMaxAccessMinutes();
    const hasMaximum = isAccessDuration(maximum);
    settingsLink.hidden = hasMaximum;
    duration.options.length = 1;
    if (hasMaximum) {
      for (let minutes = 1; minutes <= maximum; minutes++) {
        duration.add(new Option(formatDuration(minutes), minutes));
      }
    }
    duration.value = '';
    duration.disabled = true;
    updateChoice();
    error.textContent = ''; menu.querySelector('.access-destination').textContent = '';
    try {
      const current = await getTarget();
      if (version !== generation) return;
      target = current;
      duration.disabled = !target || !hasMaximum;
      updateChoice();
      menu.querySelector('.access-destination').textContent = target ? `Access to ${target.site}` : '';
      if (maximum === undefined) {
        error.textContent = 'Reload Steady at chrome://extensions, then reopen this page.';
      } else if (!hasMaximum) {
        error.textContent = 'Set a maximum access time in Settings.';
      } else if (!target) {
        error.textContent = 'Switch to the paused website and reopen Steady to continue.';
      }
    } catch (err) {if (version === generation) error.textContent = err.message;}
  }
  async function finish() {
    if (completed) return;
    completed = true;
    const version = generation;
    dial.stop();
    stage.dataset.phase = 'transition';
    check.toggleAttribute('data-tracing', previewCompletionMotion || !reduced());
    check.hidden = false;
    const stop = getMode() === 'block';
    announcement.textContent = stop ? 'You took a moment. An optional check-in is available. This site stays blocked.' : 'Your pause is complete. Choose an access time or leave this site.';
    await Promise.all([
      animate(timerElement, [{opacity:1}, {opacity:0}], enterMs, {onFinish: () => { timerElement.hidden = true; }}),
      animate(check, [{opacity:0}, {opacity:1}], enterMs)
    ]);
    if (version !== generation) return;
    stage.dataset.phase = 'check';
    if (check.hasAttribute('data-tracing')) {
      // Match the reference's draw, hold, wipe, and blank interval.
      await animate(check.querySelector('.completion-icon path'), [
        {strokeDashoffset:1.06, offset:0},
        {strokeDashoffset:0, offset:0.28},
        {strokeDashoffset:0, offset:0.54},
        {strokeDashoffset:-1.06, offset:0.78},
        {strokeDashoffset:-1.06, offset:1}
      ], 1175, {curve:'linear'});
      await showMenu(version);
      return;
    }
    timeout = setTimeout(() => showMenu(version), 2000);
  }
  const dial = createCountdown(timerElement, ms => {onTick(ms); if (ms === 0) finish();});
  function formatDuration(minutes) {
    return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  }
  function updateChoice() {
    const minutes = Number(duration.value);
    const chosen = isAccessDuration(minutes, getMaxAccessMinutes());
    confirm.disabled = duration.disabled || !target || !chosen;
    setButtonLabel(confirm, chosen ? `Continue for ${formatDuration(minutes)}` : 'Continue');
  }
  duration.addEventListener('change', updateChoice);
  menu.addEventListener('submit', async event => {
    event.preventDefault();
    const minutes = Number(duration.value);
    if (!completed || !target || confirm.disabled || getMode() !== 'cooldown' ||
        !isAccessDuration(minutes, getMaxAccessMinutes())) return;
    const version = generation;
    duration.disabled = true;
    confirm.disabled = true; error.textContent = '';
    try {
      const current = await getTarget();
      if (version !== generation) return;
      if (!current || current.site !== target.site || current.targetTabId !== target.targetTabId) throw new Error('The paused website changed. Reopen Steady on the website you want to access.');
      await continueAccess({...target, minutes});
    } catch (err) {
      if (version === generation) {
        error.textContent = err.message;
        duration.disabled = false;
        updateChoice();
      }
    }
  });
  function reset() {
    generation++; clearTimeout(timeout); completed = false; target = null; dial.stop();
    for (const settle of [...animations.values()]) settle();
    check.hidden = true; menu.hidden = true; checkin.hidden = true; timerElement.hidden = false;
    stage.classList.remove('menu-ready'); stage.dataset.phase = 'timer'; announcement.textContent = '';
  }
  return {
    update(until, durationMs) {
      if (until > Date.now() && completed) reset();
      if (completed) return;
      timerElement.hidden = false;
      dial.update(until, durationMs);
    },
    stop() {reset(); timerElement.hidden = true;}
  };
}
