export const CHECKIN_QUESTIONS = {
  urge: {
    prompt: 'How strong is the urge right now?',
    label: 'Urge strength',
    options: {mild: 'Mild', moderate: 'Moderate', strong: 'Strong'}
  },
  confidence: {
    prompt: 'How confident do you feel about stepping away right now?',
    label: 'Confidence stepping away',
    options: {ready: 'I can step away', unsure: 'I’m unsure', support: 'I’d like support'}
  },
  motivation: {
    prompt: 'What are you hoping gambling will do for you right now?',
    label: 'What you hoped for',
    options: {
      excitement: 'Feel excitement',
      escape: 'Take my mind off things',
      money: 'Win money',
      other: 'Something else'
    }
  }
};
