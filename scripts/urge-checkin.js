export function bindUrgeCheckin(disclosure, saveRating) {
  const panel = document.createElement('div');
  panel.className = 'access-menu urge-checkin';
  panel.innerHTML = '<h2>How strong is the urge right now?</h2><p class="checkin-response">Your rating is saved in this browser.</p><div class="actions"><button type="button" class="secondary" aria-pressed="false" data-rating="mild">Mild</button><button type="button" class="secondary" aria-pressed="false" data-rating="moderate">Moderate</button><button type="button" class="secondary" aria-pressed="false" data-rating="strong">Strong</button></div><p class="checkin-response" role="status"></p>';
  disclosure.append(panel);

  const choices = panel.querySelectorAll('button');
  const response = panel.querySelector('[role="status"]');
  let submission = 0;
  for (const button of choices) {
    button.addEventListener('click', async () => {
      const current = ++submission;
      const {rating} = button.dataset;
      for (const choice of choices) choice.setAttribute('aria-pressed', String(choice === button));
      const guidance = rating === 'mild'
        ? 'If you’re ready, leave the site and take your next step.'
        : 'Try your next step or reach out for support.';
      response.textContent = guidance;
      try {
        await saveRating(rating);
        if (current === submission) response.textContent = `Rating saved. ${guidance}`;
      } catch {
        if (current === submission) response.textContent = `Rating couldn’t be saved. ${guidance}`;
      }
    });
  }

  return visible => {
    disclosure.hidden = !visible;
    if (!visible) {
      submission++;
      disclosure.open = false;
      for (const choice of choices) choice.setAttribute('aria-pressed', 'false');
      response.textContent = '';
    }
  };
}
