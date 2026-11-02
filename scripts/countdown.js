// Both surfaces render the same stored deadline; opening the popup never starts a timer.
export function createCountdown(element, onTick = () => {}) {
  const circumference = 2 * Math.PI * 46;
  element.classList.add('countdown-dial');
  element.setAttribute('role', 'timer');
  element.setAttribute('aria-live', 'off');
  element.innerHTML = `<svg viewBox="0 0 112 112" aria-hidden="true"><circle class="dial-track" cx="56" cy="56" r="46"/><circle class="dial-progress" cx="56" cy="56" r="46" transform="rotate(-90 56 56)"/></svg><div class="dial-center"><span class="dial-time">00:00</span><span class="dial-label">remaining</span></div>`;
  const ring = element.querySelector('.dial-progress');
  const time = element.querySelector('.dial-time');
  const label = element.querySelector('.dial-label');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let deadline = null, duration = 1, animation;
  ring.style.strokeDasharray = `${circumference}`;
  function remaining() { return Math.max(0, (deadline || 0) - Date.now()); }
  function offset(ms) { return circumference * (1 - Math.min(1, ms / duration)); }
  function tick() {
    if (deadline === null) return;
    if (motion.matches && animation) { animation.cancel(); animation = null; }
    const ms = remaining();
    const seconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const text = `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    if (time.textContent !== text) time.textContent = text;
    label.textContent = ms > 0 ? 'remaining' : 'complete';
    element.classList.toggle('complete', ms === 0);
    element.setAttribute('aria-label', ms > 0 ? `${minutes} minutes ${seconds % 60} seconds remaining` : 'Cooling-off period complete');
    if (motion.matches || !animation || ms === 0) ring.style.strokeDashoffset = `${offset(ms)}`;
    onTick(ms);
  }
  function sync() {
    animation?.cancel(); animation = null;
    if (deadline === null) return;
    const ms = remaining();
    ring.style.strokeDashoffset = `${offset(ms)}`;
    if (!motion.matches && ms > 0) animation = ring.animate([
      {strokeDashoffset: `${offset(ms)}`}, {strokeDashoffset: `${circumference}`}
    ], {duration: ms, easing: 'linear', fill: 'forwards'});
    tick();
  }
  const interval = setInterval(tick, 250);
  const onVisibility = () => {if (!document.hidden) sync();};
  document.addEventListener('visibilitychange', onVisibility);
  motion.addEventListener('change', sync);
  return {
    update(until, totalMilliseconds) { deadline = until; duration = Math.max(1, totalMilliseconds); sync(); },
    stop() { deadline = null; animation?.cancel(); animation = null; },
    destroy() { clearInterval(interval); animation?.cancel(); document.removeEventListener('visibilitychange', onVisibility); motion.removeEventListener('change', sync); }
  };
}
