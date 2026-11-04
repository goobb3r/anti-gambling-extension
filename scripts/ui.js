export const $ = selector => document.querySelector(selector);
export function setButtonLabel(element, text) {
  (element.querySelector('.button-label') || element).textContent = text;
}
export async function request(type, payload = {}) {
  const response = await chrome.runtime.sendMessage({type, ...payload});
  if (!response || response.error) throw new Error(response?.error || 'The extension did not respond. Please reload this page.');
  return response.data;
}
export function report(error) {
  $('#status').textContent = error.message || String(error);
}
export function contactLink(email) {
  return `mailto:${encodeURIComponent(email)}?subject=Could%20we%20check%20in%3F&body=I%27m%20having%20a%20difficult%20moment%20and%20would%20appreciate%20a%20check-in.`;
}
export const SUPPORT = {
  us: ['Find US gambling support', 'https://www.ncpgambling.org/help-treatment/'],
  uk: ['Find UK gambling support', 'https://www.gamcare.org.uk/'],
  international: ['Find international gambling support', 'https://gamblingtherapy.org/']
};
