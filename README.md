# Steady — browser extension MVP

A dependency-free Chrome Manifest V3 extension for interrupting visits to listed gambling websites. All personal data stays in `chrome.storage.local`. No telemetry, remote code, or backend.

## Install locally

1. Open `chrome://extensions` in Chrome 120 or newer.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this folder.
4. Settings opens on first installation. Stop gambling is enabled by default; choose Stop gambling or Reduce gambling, reminder, coping action, optional email contact, and resource region. Save the plan.
5. Pin Steady from Chrome's Extensions menu for quick access.

For a dashboard preloaded with sample activity, follow the [feedback development setup](#preview-the-feedback-development-extension).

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

## Preview the feedback development extension

The feedback development build includes a sample plan, demo visits and check-ins, and the Agentation toolbar. The demo loads on first use in a fresh Chrome profile. Build the extension on each computer from the repository source.

### 1. Get the source on the preview computer

Use a current desktop version of Chrome and install Node.js LTS, which includes `npm` and `npx`. [Download Node.js](https://nodejs.org/en/download/)

If you want to preview changes from another computer, push the commits you want to try to GitHub first. Once the repository is public, choose **Code → Download ZIP** and extract it. [Steady on GitHub](https://github.com/goobb3r/anti-gambling-extension)

If you have Git installed, you can clone the repository instead.

```sh
git clone https://github.com/goobb3r/anti-gambling-extension.git
cd anti-gambling-extension
```

### 2. Build the feedback copy

Open a terminal in the folder containing `package.json` and `pnpm-lock.yaml`. Run both commands from that folder.

```sh
npx --yes pnpm@11.25.0 install --frozen-lockfile
npm run dev:feedback
```

The build prints `Feedback extension ready` and the path to the generated `.dev-extension` folder. That folder contains the Chrome manifest, the toolbar, and the demo data bundle.

### 3. Load it in Chrome

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the generated `.dev-extension` folder. The extension card should say **Steady — on your terms (Feedback development)**. [Chrome's unpacked extension guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)
3. If Settings opens automatically, click **Your plan** in its sidebar. You can also open **Steady** from Chrome's Extensions menu and click **Open my plan & activity**.
4. Look for sample counts under **Your activity** and saved answers under **Check-in history**. The sample data is added automatically and dated relative to the day it is loaded. Open `https://example.com` in that Chrome profile if you also want to preview the interruption page.

Use a separate Chrome profile if you have the regular Steady extension installed, or disable the regular copy in the preview profile to avoid overlapping blockers.

### Preview again or share feedback

- After updating the source, run `npm run dev:feedback` again. Click **Reload** on the feedback development card at `chrome://extensions`, then refresh any open Steady pages. Keep `.dev-extension` local to the preview computer.
- To start the demo over, use a fresh Chrome profile. If you want to clear what you recorded in the development copy, choose **Delete all data & reset** in its Settings, then reload the extension to seed a new demo.
- To leave a note, open a Steady screen, activate the Agentation toolbar, select an element, and add your feedback. Use **Copy** to share the note. If you're annotating the popup, copy the note before switching windows because the popup closes when it loses focus.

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
