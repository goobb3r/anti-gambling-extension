import {createCountdown} from './countdown.js';
import {isAccessDuration} from './core.js';
import {setButtonLabel} from './ui.js';

export function createAccessFlow(timerElement, {getTarget, continueAccess, getMode = () => 'cooldown', getMaxAccessMinutes, onTick = () => {}}) {
  const stage = document.createElement('div'); stage.className = 'completion-stage';
  timerElement.before(stage); stage.append(timerElement);
  const status = document.createElement('p');
  status.className = 'completion-message';
  status.setAttribute('role', 'status');
  const menu = document.createElement('form'); menu.className = 'access-menu'; menu.hidden = true;
  menu.innerHTML = '<p class="access-destination"></p><label>How long would you like access?<span class="select-field"><select class="access-duration"><option value="" disabled selected>Choose a duration</option></select><svg class="ui-icon select-chevron" aria-hidden="true" width="20" height="20"><use href="../assets/ui-icons.svg#chevron"></use></svg></span></label><p class="muted">The site will be blocked again when your time ends.</p><button class="confirm-access" type="submit" disabled><span class="button-label">Continue</span><svg class="ui-icon icon-directional" aria-hidden="true" width="20" height="20"><use href="../assets/ui-icons.svg#arrow"></use></svg></button><p class="access-error" role="alert"></p><a class="access-settings" href="settings.html#boundaries" target="_blank" rel="noopener" hidden>Open Settings</a>';
  stage.append(status, menu);
  const duration = menu.querySelector('.access-duration');
  // Native selects may match :focus-visible on pointer clicks. Keep the
  // keyboard ring without drawing an extra box for mouse/touch interaction.
  duration.addEventListener('pointerdown', () => duration.classList.add('pointer-focus'));
  duration.addEventListener('keydown', () => duration.classList.remove('pointer-focus'));
  duration.addEventListener('blur', () => duration.classList.remove('pointer-focus'));
  const confirm = menu.querySelector('.confirm-access');
  const error = menu.querySelector('.access-error');
  const settingsLink = menu.querySelector('.access-settings');
  let completed = false, target = null, generation = 0;
  async function finish() {
    if (completed) return;
    completed = true;
    const version = generation;
    dial.stop();
    timerElement.hidden = true;
    status.textContent = 'Cooling-off period complete';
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
    menu.hidden = false;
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
    generation++; completed = false; target = null; dial.stop();
    menu.hidden = true; status.textContent = '';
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
