import {createCountdown} from './countdown.js';

export function createAccessFlow(container, timerElement, {getTarget, continueAccess, onTick = () => {}}) {
  const stage = document.createElement('div'); stage.className = 'completion-stage';
  timerElement.before(stage); stage.append(timerElement);
  const check = document.createElement('div'); check.className = 'completion-check'; check.hidden = true;
  check.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><path d="M28 51 43 66 73 35"/></svg><span>Cooling-off complete</span>';
  const menu = document.createElement('form'); menu.className = 'access-menu'; menu.hidden = true;
  menu.innerHTML = '<p class="access-destination"></p><label>How long would you like access?<select class="access-duration"><option value="5">5 minutes</option><option value="10" selected>10 minutes</option><option value="15">15 minutes</option><option value="30">30 minutes</option></select></label><p class="muted">The site will be blocked again when your time ends.</p><button class="confirm-access" type="submit" disabled>Continue for 10 minutes</button><p class="access-error" role="alert"></p>';
  const announcement = document.createElement('p'); announcement.className = 'sr-only'; announcement.setAttribute('role', 'status');
  stage.append(check, menu); container.append(announcement);
  const duration = menu.querySelector('.access-duration');
  const confirm = menu.querySelector('.confirm-access');
  const error = menu.querySelector('.access-error');
  let completed = false, timeout, target = null, generation = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function showMenu(version) {
    check.hidden = true; menu.hidden = false; stage.classList.add('menu-ready');
    duration.value = '10'; confirm.textContent = 'Continue for 10 minutes'; confirm.disabled = true;
    error.textContent = ''; menu.querySelector('.access-destination').textContent = '';
    try {
      const current = await getTarget();
      if (version !== generation) return;
      target = current;
      confirm.disabled = !target;
      menu.querySelector('.access-destination').textContent = target ? `Access to ${target.site}` : '';
      error.textContent = target ? '' : 'Switch to the paused website and reopen Steady to continue.';
    } catch (err) {if (version === generation) error.textContent = err.message;}
    if (!reduced()) menu.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}], {duration:250});
  }
  function finish() {
    if (completed) return;
    completed = true; timerElement.hidden = true; check.hidden = false;
    announcement.textContent = 'Cooling-off complete. Choose an access time or leave this site.';
    if (!reduced()) check.animate([{opacity:0,transform:'scale(.8)'},{opacity:1,transform:'scale(1)'}], {duration:300});
    const version = generation;
    timeout = setTimeout(() => showMenu(version), reduced() ? 0 : 1100);
  }
  const dial = createCountdown(timerElement, ms => {onTick(ms); if (ms === 0) finish();});
  duration.addEventListener('change', () => {confirm.textContent = `Continue for ${duration.value} minutes`;});
  menu.addEventListener('submit', async event => {
    event.preventDefault(); if (!completed || !target) return;
    confirm.disabled = true; error.textContent = '';
    try {
      const current = await getTarget();
      if (!current || current.site !== target.site || current.targetTabId !== target.targetTabId) throw new Error('The paused website changed. Reopen Steady on the website you want to access.');
      await continueAccess({...target, minutes:Number(duration.value)});
    } catch (err) {error.textContent = err.message;}
    finally {confirm.disabled = false;}
  });
  function reset() {
    generation++; clearTimeout(timeout); completed = false; target = null; dial.stop();
    check.hidden = true; menu.hidden = true; timerElement.hidden = false;
    stage.classList.remove('menu-ready'); announcement.textContent = '';
  }
  return {
    update(until, durationMs) {if(until > Date.now() && completed) reset(); timerElement.hidden = completed; dial.update(until,durationMs);},
    stop() {reset(); timerElement.hidden = true;}
  };
}
