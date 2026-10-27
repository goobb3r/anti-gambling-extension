import {createCountdown} from './countdown.js';

export function createAccessFlow(container, timerElement, {getTarget, continueAccess, getMode = () => 'cooldown', onTick = () => {}}) {
  const stage = document.createElement('div'); stage.className = 'completion-stage';
  timerElement.before(stage); stage.append(timerElement);
  const check = document.createElement('div'); check.className = 'completion-check'; check.hidden = true;
  check.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><path d="M28 51 43 66 73 35"/></svg><span>Cooling-off complete</span>';
  const menu = document.createElement('form'); menu.className = 'access-menu'; menu.hidden = true;
  menu.innerHTML = '<p class="access-destination"></p><label>How long would you like access?<select class="access-duration"><option value="5">5 minutes</option><option value="10" selected>10 minutes</option><option value="15">15 minutes</option><option value="30">30 minutes</option></select></label><p class="muted">The site will be blocked again when your time ends.</p><button class="confirm-access" type="submit" disabled>Continue for 10 minutes</button><p class="access-error" role="alert"></p>';
  const announcement = document.createElement('p'); announcement.className = 'sr-only'; announcement.setAttribute('role', 'status');
  const checkin = document.createElement('section'); checkin.className = 'access-menu urge-checkin'; checkin.hidden = true;
  checkin.innerHTML = '<h2>How is the urge now?</h2><p class="muted">This check-in is optional. Your site stays blocked.</p><div class="actions"><button type="button" class="secondary">Less intense</button><button type="button" class="secondary">About the same</button><button type="button" class="secondary">More intense</button></div><p class="checkin-response" role="status">You can leave, try your next step, or contact your support person below.</p>';
  for (const button of checkin.querySelectorAll('button')) {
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
  let completed = false, timeout, target = null, generation = 0;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  async function showMenu(version) {
    if (version !== generation) return;
    if (getMode() === 'block') {
      check.hidden = true; checkin.hidden = false; stage.classList.add('menu-ready');
      return;
    }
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
    const stop = getMode() === 'block';
    check.querySelector('span').textContent = stop ? 'You took a moment.' : 'Your pause is complete. What would you like to do next?';
    announcement.textContent = stop ? 'You took a moment. An optional check-in is available. This site stays blocked.' : 'Your pause is complete. Choose an access time or leave this site.';
    if (!reduced()) check.animate([{opacity:0,transform:'scale(.92)'},{opacity:1,transform:'scale(1)'}], {duration:800, easing:'cubic-bezier(.22, 1, .36, 1)'});
    const version = generation;
    timeout = setTimeout(() => showMenu(version), reduced() ? 0 : 2500);
  }
  const dial = createCountdown(timerElement, ms => {onTick(ms); if (ms === 0) finish();});
  duration.addEventListener('change', () => {confirm.textContent = `Continue for ${duration.value} minutes`;});
  menu.addEventListener('submit', async event => {
    event.preventDefault(); if (!completed || !target || getMode() !== 'cooldown') return;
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
    check.hidden = true; menu.hidden = true; checkin.hidden = true; timerElement.hidden = false;
    stage.classList.remove('menu-ready'); announcement.textContent = '';
  }
  return {
    update(until, durationMs) {if(until > Date.now() && completed) reset(); timerElement.hidden = completed; dial.update(until,durationMs);},
    stop() {reset(); timerElement.hidden = true;}
  };
}
