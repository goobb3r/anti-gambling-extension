// Both surfaces render the same stored deadline; opening the popup never starts a timer.
export function createCountdown(element, onTick = () => {}) {
  element.classList.add('countdown-bar');
  element.setAttribute('role', 'timer');
  element.setAttribute('aria-live', 'off');
  element.innerHTML = '<div class="countdown-caption"><span>Time remaining</span><span class="countdown-time">00:00</span></div><div class="countdown-track" aria-hidden="true"><div class="countdown-fill"></div></div>';
  const fill = element.querySelector('.countdown-fill');
  const time = element.querySelector('.countdown-time');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let deadline = null, duration = 1, animation;
  function remaining() { return Math.max(0, (deadline || 0) - Date.now()); }
  function fillTransform(ms) { return `scaleX(${Math.min(1, ms / duration)})`; }
  function tick() {
    if (deadline === null) return;
    if (motion.matches && animation) { animation.cancel(); animation = null; }
    const ms = remaining();
    const seconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const text = `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    if (time.textContent !== text) time.textContent = text;
    element.setAttribute('aria-label', ms > 0 ? `${minutes} minutes ${seconds % 60} seconds remaining` : 'Cooling-off period complete');
    if (motion.matches || !animation || ms === 0) fill.style.transform = fillTransform(ms);
    onTick(ms);
  }
  function sync() {
    animation?.cancel(); animation = null;
    if (deadline === null) return;
    const ms = remaining();
    fill.style.transform = fillTransform(ms);
    if (!motion.matches && ms > 0) animation = fill.animate([
      {transform: fillTransform(ms)}, {transform: 'scaleX(0)'}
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
