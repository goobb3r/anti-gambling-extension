export const STARTER_DOMAINS = [
  'bet365.com', 'betfair.com', 'betmgm.com', 'betrivers.com', 'bovada.lv',
  'draftkings.com', 'fanduel.com', 'kalshi.com', 'packdraw.com',
  'paddypower.com', 'pokerstars.com', 'polymarket.com', 'rainbet.com',
  'skybet.com', 'sportsbook.caesars.com', 'stake.com', 'stake.us',
  'unibet.com', 'williamhill.com', '888casino.com'
];
export const DEFAULTS = {
  configured: false, enabled: true, mode: 'block', minutes: 10, maxAccessMinutes: null,
  reason: '', activity: 'Step away from the screen and take a short walk.',
  contact: '', region: 'us', extendedCheckin: false, customDomains: [], excludedDomains: []
};
export const EPISODE_MS = 30 * 60 * 1000;
export const ACCESS_MS = 10 * 60 * 1000;
export const MAX_DOMAINS = 100;
export const MAX_ACCESS_MINUTES = 15;
export const ACCESS_LIMIT_ERROR = `Enter a whole number from 1 to ${MAX_ACCESS_MINUTES} for maximum access time.`;

export function isAccessDuration(minutes, maximum = MAX_ACCESS_MINUTES) {
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= maximum && minutes <= MAX_ACCESS_MINUTES;
}

export function normalizeDomain(value) {
  const input = String(value).trim().toLowerCase();
  if (!input || /[\s@?#]/.test(input)) throw new Error('Enter a domain such as example.com, without a path or query.');
  const url = new URL(input.includes('://') ? input : `https://${input}`);
  const domain = url.hostname.replace(/^www\./, '');
  if (!['http:', 'https:'].includes(url.protocol) || url.port || !['', '/'].includes(url.pathname) ||
      !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(domain)) {
    throw new Error('Enter a valid website domain, such as example.com.');
  }
  return domain;
}
export function domainsFor(settings) {
  return [...new Set([...STARTER_DOMAINS, ...settings.customDomains])]
    .filter(domain => !settings.excludedDomains.includes(domain)).sort();
}
export function matchingDomain(url, domains) {
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    return domains.find(d => parsed.hostname === d || parsed.hostname.endsWith(`.${d}`)) || null;
  } catch { return null; }
}
export function blockRules(settings, extensionURL) {
  if (!settings.enabled) return [];
  return domainsFor(settings).map((domain, index) => ({
    id: index + 1, priority: 1,
    action: {type: 'redirect', redirect: {url: `${extensionURL}pages/pause.html?site=${encodeURIComponent(domain)}`}},
    condition: {requestDomains: [domain], resourceTypes: ['main_frame']}
  }));
}
export function validateSettings(input) {
  if (!['block', 'cooldown'].includes(input.mode)) throw new Error('Choose a protection mode.');
  const minutes = input.minutes === 'prototype' ? 1 / 6 : Number(input.minutes);
  if (![1 / 6, 1, 5, 10, 15, 30, 60].includes(minutes)) throw new Error('Choose a supported delay.');
  const maxAccessMinutes = isAccessDuration(input.maxAccessMinutes) ? input.maxAccessMinutes : null;
  if (input.mode === 'cooldown' && maxAccessMinutes === null) throw new Error(ACCESS_LIMIT_ERROR);
  const contact = String(input.contact || '').trim();
  if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) throw new Error('Enter a valid support email address.');
  if (!['us', 'uk', 'international'].includes(input.region)) throw new Error('Choose a support region.');
  return {
    ...DEFAULTS, configured: true, enabled: Boolean(input.enabled), mode: input.mode,
    minutes, maxAccessMinutes, reason: String(input.reason || '').trim().slice(0, 240),
    activity: String(input.activity || DEFAULTS.activity).trim().slice(0, 240) || DEFAULTS.activity,
    contact: contact.slice(0, 254), region: input.region, extendedCheckin: input.extendedCheckin === true,
    customDomains: [...new Set(input.customDomains.map(normalizeDomain))].slice(0, MAX_DOMAINS),
    excludedDomains: [...new Set(input.excludedDomains.map(normalizeDomain))].slice(0, MAX_DOMAINS)
  };
}
export function beginEpisode(events, site, now) {
  const existing = events.find(e => e.site === site && now - e.startedAt < EPISODE_MS);
  if (existing) return existing;
  const episode = {id: `${now}-${site}`, site, startedAt: now, actions: []};
  events.unshift(episode);
  events.splice(500);
  return episode;
}
