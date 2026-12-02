import {CHECKIN_QUESTIONS} from './checkin-questions.js';

const CHECKIN_FADE_MS = 500;

const guidanceByQuestion = {
  urge: {
    mild: 'If you’re ready, leave the site and take your next step.',
    moderate: 'Try your next step or reach out for support.',
    strong: 'Try your next step or reach out for support.'
  },
  confidence: {
    ready: 'You can leave this site and take your next step.',
    unsure: 'Try the next step you saved in your plan.',
    support: 'Use Reach out for support to contact someone you trust or find gambling support.'
  }
};

function createQuestion(question, submit) {
  const {prompt, options} = CHECKIN_QUESTIONS[question];
  const section = document.createElement('section');
  const heading = document.createElement('h2');
  heading.id = `checkin-${question}`;
  heading.textContent = prompt;
  heading.tabIndex = -1;
  section.setAttribute('aria-labelledby', heading.id);
  const actions = document.createElement('div');
  actions.className = 'actions';
  const response = document.createElement('p');
  response.className = 'checkin-response';
  response.setAttribute('role', 'status');
  section.append(heading, actions, response);

  for (const [answer, label] of Object.entries(options)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = label;
    if (question === 'urge') button.dataset.rating = answer;
    button.addEventListener('click', event => submit(question, answer, event));
    actions.append(button);
  }
  if (question !== 'urge') {
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.className = 'secondary checkin-skip';
    skip.textContent = 'Skip question';
    skip.addEventListener('click', event => submit(question, null, event));
    section.append(skip);
  }

  return {section, heading, response};
}

export function bindUrgeCheckin(disclosure, saveAnswer, {allowExtra = false, onOpen} = {}) {
  const panel = document.createElement('div');
  panel.className = 'access-menu urge-checkin';
  const privacy = document.createElement('p');
  privacy.className = 'checkin-response';
  privacy.textContent = 'Answers you select are saved in this browser.';
  const keys = allowExtra ? ['urge', 'confidence', 'motivation'] : ['urge'];
  const questions = keys.map(question => createQuestion(question, submit));
  const done = document.createElement('section');
  const doneHeading = document.createElement('h2');
  doneHeading.textContent = 'Thanks for checking in';
  doneHeading.tabIndex = -1;
  const confirmation = document.createElement('p');
  confirmation.className = 'checkin-response';
  confirmation.id = 'checkin-completion';
  confirmation.textContent = 'Your responses were saved to Check-in history on your dashboard.';
  doneHeading.setAttribute('aria-describedby', confirmation.id);
  const nextStep = document.createElement('p');
  nextStep.className = 'checkin-response';
  const restart = document.createElement('button');
  restart.type = 'button';
  restart.className = 'secondary';
  restart.textContent = 'Check in again';
  done.append(doneHeading, confirmation, nextStep, restart);
  panel.append(privacy, ...questions.map(({section}) => section), done);
  disclosure.append(panel);

  const views = [...questions, {section: done, heading: doneHeading}];
  let index = 0, extended = false, busy = false, generation = 0, animation;
  let guidance = '';

  function display(indexToShow) {
    for (const [position, {section}] of views.entries()) section.hidden = position !== indexToShow;
    privacy.hidden = indexToShow === questions.length;
  }

  function fade(element, from, to) {
    if (document.hidden || !disclosure.open) return Promise.resolve();
    animation = element.animate([{opacity: from}, {opacity: to}], {
      duration: CHECKIN_FADE_MS,
      easing: 'linear',
      fill: 'both'
    });
    const running = animation;
    return running.finished.catch(() => {}).finally(() => {
      running.cancel();
      if (animation === running) animation = undefined;
    });
  }

  async function advance(next, animate, version) {
    const current = views[index].section;
    // Pointer transitions use only opacity, including when reduced motion is enabled.
    if (animate) await fade(current, 1, 0);
    if (version !== generation) return;
    const moveFocus = current.contains(document.activeElement);
    index = next;
    display(index);
    const view = views[index];
    if (moveFocus && disclosure.open) view.heading.focus({preventScroll: true});
    if (animate) await fade(view.section, 0, 1);
  }

  async function submit(question, answer, event) {
    if (busy || question !== keys[index]) return;
    const version = generation;
    const view = views[index];
    const control = event.currentTarget;
    const animate = event.detail > 0;
    const next = extended && index + 1 < questions.length ? index + 1 : questions.length;
    const completed = next === questions.length;
    busy = true;
    control.setAttribute('aria-disabled', 'true');
    view.response.textContent = '';
    try {
      if (answer !== null || completed) {
        await saveAnswer(question, answer, completed);
        if (version !== generation) return;
        guidance = guidanceByQuestion[question]?.[answer] ?? guidance;
      }
      if (completed) nextStep.textContent = guidance;
      await advance(next, animate, version);
    } catch {
      if (version === generation) {
        view.response.textContent = answer === null ? 'This check-in couldn’t be completed. Try again.' : 'This answer couldn’t be saved. Try again.';
      }
    } finally {
      if (version === generation) {
        control.removeAttribute('aria-disabled');
        busy = false;
      }
    }
  }

  function reset() {
    generation++;
    animation?.cancel();
    index = 0;
    busy = false;
    guidance = '';
    for (const {response} of questions) response.textContent = '';
    for (const control of panel.querySelectorAll('[aria-disabled]')) control.removeAttribute('aria-disabled');
    display(index);
  }

  restart.addEventListener('click', () => {
    if (busy) return;
    reset();
    questions[0].heading.focus({preventScroll: true});
  });
  disclosure.querySelector('summary').addEventListener('click', () => {
    if (!disclosure.open && !disclosure.hidden) onOpen?.();
  });
  disclosure.addEventListener('toggle', () => {
    if (!disclosure.open) animation?.cancel();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) animation?.cancel();
  });
  display(index);

  return (visible, extendedEnabled = false) => {
    const nextExtended = allowExtra && extendedEnabled;
    disclosure.hidden = !visible;
    if (!visible) disclosure.open = false;
    if (!visible || nextExtended !== extended) reset();
    extended = nextExtended;
  };
}
