export function bindDashboardDropdown(trigger, menu, onChoose, secondPanel = null) {
  const picker = trigger.parentElement;
  const choices = [...menu.querySelectorAll('button')];
  let selected = choices.find(choice => choice.getAttribute('aria-pressed') === 'true');

  function show(panel) {
    trigger.setAttribute('aria-expanded', String(Boolean(panel)));
    menu.inert = panel !== menu;
    if (secondPanel) secondPanel.inert = panel !== secondPanel;
    if (panel === menu) selected.focus({preventScroll: true});
  }

  function select(choice) {
    selected.setAttribute('aria-pressed', 'false');
    selected = choice;
    selected.setAttribute('aria-pressed', 'true');
    trigger.focus({preventScroll: true});
    show(null);
  }

  const isOpen = () => trigger.getAttribute('aria-expanded') === 'true';
  picker.addEventListener('click', event => {
    picker.toggleAttribute('data-dropdown-motion', event.detail > 0);
  }, {capture: true});
  trigger.addEventListener('click', () => show(isOpen() ? null : menu));
  picker.addEventListener('focusout', event => {
    if (isOpen() && event.relatedTarget && !picker.contains(event.relatedTarget)) show(null);
  });
  document.addEventListener('pointerdown', event => {
    if (isOpen() && !picker.contains(event.target)) {
      picker.setAttribute('data-dropdown-motion', '');
      show(null);
    }
  });
  picker.addEventListener('keydown', event => {
    picker.removeAttribute('data-dropdown-motion');
    if (event.defaultPrevented) return;
    if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      trigger.focus({preventScroll: true});
      show(null);
      return;
    }
    if (secondPanel?.contains(event.target) || !['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    if (menu.inert) {
      show(menu);
      return;
    }
    const active = menu.contains(document.activeElement) ? document.activeElement : selected;
    const index = choices.indexOf(active);
    const step = event.key === 'ArrowUp' ? -1 : 1;
    const next = {Home: 0, End: choices.length - 1}[event.key] ?? (index + step + choices.length) % choices.length;
    choices[next].focus();
  });
  menu.addEventListener('click', event => {
    const choice = event.target.closest('button');
    if (choice) onChoose(choice, event);
  });

  return {show, select, get selected() {return selected;}};
}
