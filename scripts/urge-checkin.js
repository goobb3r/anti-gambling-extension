export function bindUrgeCheckin(disclosure) {
  const panel = document.createElement('div');
  panel.className = 'access-menu urge-checkin';
  panel.innerHTML = '<h2>How strong is the urge right now?</h2><div class="actions"><button type="button" class="secondary" aria-pressed="false">Mild</button><button type="button" class="secondary" aria-pressed="false">Moderate</button><button type="button" class="secondary" aria-pressed="false">Strong</button></div><p class="checkin-response" role="status"></p>';
  disclosure.append(panel);

  const choices = panel.querySelectorAll('button');
  const response = panel.querySelector('.checkin-response');
  for (const button of choices) {
    button.addEventListener('click', () => {
      for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button));
      response.textContent = button.textContent === 'Mild'
        ? 'If you’re ready, leave the site and take your next step.'
        : 'Try your next step or reach out for support.';
    });
  }

  return visible => {
    disclosure.hidden = !visible;
    if (!visible && disclosure.open) {
      disclosure.open = false;
      for (const choice of choices) choice.setAttribute('aria-pressed', 'false');
      response.textContent = '';
    }
  };
}
