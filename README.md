# Steady — browser extension MVP

A dependency-free Chrome Manifest V3 extension for interrupting visits to listed gambling websites. All personal data stays in `chrome.storage.local`. No telemetry, remote code, or backend.

## Install locally

1. Open `chrome://extensions` in Chrome 120 or newer.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Settings opens on first installation. Stop gambling is enabled by default; choose Stop gambling or Reduce gambling, reminder, coping action, optional email contact, and resource region. Save the plan.
5. Pin Steady from Chrome's Extensions menu for quick access.

## Dashboard and settings

**Your plan** is the dashboard: your personal reminder, protection status, domain count, coping action, support links, daily interruption chart, and five most recent episodes. Use the period selector to view the last 7 or 30 calendar days, including today, in your browser's local timezone. Data updates when activity or settings change. All figures use real local records; a new installation displays an empty state.

**Settings** is a separate page accessible from the sidebar and dashboard edit links. It contains protection controls, reminders, support contact, domain management, and privacy/data deletion. Existing saved settings and activity are preserved. The toolbar opens setup for an unconfigured installation and the dashboard after setup.

In Stop gambling, listed sites stay blocked. In Reduce gambling, the interruption screen and popup share a countdown bar before optional timed access. Reopening the popup preserves the deadline. Reduced motion disables the smooth bar animation while keeping the time current. Both modes offer the saved reminder, leaving, a next step, support, and an immediate optional check-in. Enable **Show two extra check-in questions** in Settings to add skippable confidence and motivation questions on the pause page. Check-ins show one question at a time, fading out for 500 ms and in for 500 ms after a pointer response. The dashboard’s **Check-in history** shows the latest 500 locally saved answers with their timestamps. Clear activity also removes those answers.

After editing source files, click **Reload** on the extension card and refresh any open extension pages.

## Safe smoke test

Use `example.com` as a custom blocked domain so testing does not require opening a gambling website.

- Save Stop gambling with `example.com` added. Opening it should redirect to Steady before the site loads. Confirm that Leave this site, the saved next step, and support are available immediately, and the check-in opens only when selected.
- Select Reduce gambling and the 10-second prototype test setting. Refresh and open a second tab: the deadline must remain the same. Restart Chrome during the pause: its deadline persists.
- Try the coping action, support link, and optional email draft. Messages are never sent automatically.
- In Reduce gambling mode, Continue must be unavailable before the deadline. At the deadline, the bar gives way to “Cooling-off period complete” and the access menu opens with no duration selected. Set a maximum of 1 to 15 minutes in Settings. The menu offers every whole-minute duration up to that maximum. Only the final confirmation opens the site's homepage. The popup applies to the currently active paused website only; there is no website selector or fallback to another tab. Other listed domains remain blocked. At access expiry, open tabs on that site return to Steady. Browser restart revokes temporary access.
- Repeated attempts on the same domain within 30 minutes count once. Activity records button choices, not verified prevention.
- Save block mode during temporary access: site tabs should return to Steady.
- Exclude the test domain and save: it should load normally. Restore it and save to block again.
- Clear activity: counts disappear but the plan and current deadline remain. Reset: personal data is deleted and default blocking restored.
- Check the extension card and service-worker console for errors.

## Visual feedback during development

Agentation is available in a separate development copy of Steady. Install development dependencies with `pnpm install`, then run `pnpm dev:feedback` (or `npm run dev:feedback`). Load the generated `.dev-extension` folder using **Load unpacked** at `chrome://extensions`. Disable the regular Steady extension while testing this copy to avoid overlapping blockers.

The development copy loads built-in sample visits and check-ins once. It keeps existing development activity and only creates a sample plan if you haven't saved one. The sample plan includes `example.com` so you can test the pause screen. To start a fresh demo, use **Delete all data & reset** in the development copy, then reload it at `chrome://extensions`.

Open a Steady screen, activate the Agentation toolbar, click an element, and add a note. Use its Copy action and paste the feedback into this chat. No server endpoint or live agent connection is configured. Annotations stay in the browser until you deliberately share them. The popup closes when it loses focus, so copy its feedback before switching back to this chat.

After source edits, run the feedback build again and reload the development extension. The normal project folder never loads the toolbar. Do not distribute `.dev-extension`; it includes development tools and React. Browser annotation and clipboard behavior still need a manual check in Chrome.

## Automated checks

Run `node --test` (Node 20+; no installation needed), or `npm test` if npm is installed. Tests cover domain boundaries, validation, rules, episode grouping, retention, and service-worker flows with a mocked Chrome API. Browser smoke testing is still needed: mocks do not validate Chrome's actual redirect engine.

Run `node tests/browser-check.mjs` for an optional headless Edge smoke test on Windows (Node 22+). It uses a separate temporary browser profile and `example.com`, and checks real redirection, blocking, coping actions, leaving, activity counts, and the cooling-off gate. It advances the stored deadline to test access without waiting a minute. It prints a screenshot path and the temporary profile location, which are retained for inspection. Set `PAUSE_BROWSER` to override the browser executable; the browser must support loading unpacked extensions from the command line. This does not install Steady into your normal browser profile.

Initial validation: eight automated tests passed and the headless Edge smoke test passed. Chrome-specific installation and the longer manual scenarios above should still be checked before broader distribution.

## Behavior and limitations

- Starter domains live in `scripts/core.js`. They are illustrative, not a comprehensive or automatically updated classification service. Some domains include non-gambling pages; local exclusions can correct broad matches. Custom subdomain exclusions do not override a blocked parent domain.
- Only top-level HTTP(S) navigation is redirected. This does not inspect balances, bets, page content, or banking data. It does not cover embedded gambling, unlisted sites, other browsers/apps/devices, or browser profiles without the extension.
- Broad HTTP(S) host access allows user-added sites and redirection. There is no history permission or content script. The worker checks open tab URLs to enforce protection on settings changes and temporary-access expiry; unrelated URLs are not stored.
- Cooldown is shared across blocked sites and persists across browser restarts. Leaving the site or choosing to continue clears the shared cooldown. The next blocked visit starts a new timer. Access is granted only for the chosen domain (and subdomains). Grants are session-only. Saving settings cancels grants and the previous cooldown.
- Chrome alarms are best-effort and can be delayed while a device sleeps or the browser is busy; this is not a tamper-proof or exact-deadline enforcement system. An already loaded page can remain usable until the expiry handler runs.
- Settings remain editable. Users can disable or remove the extension. Private browsing requires explicit permission in Chrome.
- Up to 500 episodes are retained. No money-saved estimates, spending tracking, automatic contact alerts, or claims of clinical effectiveness.
- Support links open external services; the contact button opens a mail client draft. External services have their own privacy policies.

## Research basis

The design uses access restrictions, personal planning, and optional support. A countdown alone is not established treatment, and no duration is claimed to be optimal. Evaluate user experience, possible craving/frustration, later return, and displacement to other platforms before making harm-reduction claims.

- [NICE gambling-related harms guideline](https://www.nice.org.uk/guidance/ng248/chapter/recommendations)
- [Mandatory breaks experiment](https://pubmed.ncbi.nlm.nih.gov/34637034/)
- [Popup intervention meta-analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC7868407/)

## Files

- `pages/`: HTML for the dashboard, settings, interruption, popup, and leave page.
- `scripts/`: page behavior, background worker, and shared logic.
- `styles/`: shared and dashboard stylesheets.
- `assets/`: logos, icons, and the icon-generation script.
- `tests/`: automated tests and the optional browser check.
- `manifest.json`: Chrome extension entry points and permissions.
- `package.json`: project metadata and test command.

Load the project root (the folder containing `manifest.json`) in Chrome.
