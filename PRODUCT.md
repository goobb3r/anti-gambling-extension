# Steady

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Steady is a self-directed browser extension for adults who want to stop or reduce gambling. Its primary user is the person choosing their own protection plan. A trusted support person is an optional contact, not an administrator or monitoring role.

The critical situation is an attempted visit to a gambling website: the user needs an interruption, a reminder of their own reasons, and a practical way to leave or get support. Outside that moment, they need to configure their plan and understand their recorded activity.

## Product Purpose

Interrupt gambling before a listed website opens, helping the user act on a plan chosen in advance. Stop Gambling is the default. Reduce Gambling is a separate, deliberately selected goal.

Product success means making the chosen protection work reliably and making the next action understandable and available. A blocked visit or recorded button click is not proof that gambling, spending, or harm was prevented.

## Positioning

Steady aims to provide gambling-specific support around an attempted visit, combining access restrictions, a personal reminder, a coping action, and optional contact with a support person.

The current MVP does not establish a unique market position. More gambling-specific interventions have been brainstormed but are not committed capabilities or evidence of differentiation.

## Operating Context

- A Chrome Manifest V3 extension, currently loaded unpacked for development. The manifest specifies Chrome 120 or newer; Chrome Web Store publication is not established.
- Existing implementation: plain HTML, CSS, and JavaScript modules, without a framework, backend, application dependencies, or build step.
- Setup and later configuration happen in `pages/settings.html`. `pages/options.html` is the Your Plan dashboard. `pages/pause.html` is the full-page interruption. `pages/popup.html` is the toolbar popup. `pages/left.html` confirms leaving.
- Screens depend on Chrome extension APIs. Opening their HTML as an ordinary website is not equivalent to running the extension.
- The dashboard reviews local activity over the last 7 or 30 calendar days and shows recent episodes, protection status, the user's reminder, coping action, and support resources.
- Use `example.com` as a custom protected domain when testing, rather than requiring a visit to a real gambling website. Existing checks are `node --test` and `node tests/browser-check.mjs`; the latter uses an isolated Edge profile.

## Capabilities and Constraints

### Current protection flow

- Redirect top-level navigation to listed HTTP(S) gambling domains, including their subdomains. A starter domain list and user-added domains define coverage; users can exclude incorrect matches.
- Stop Gambling keeps listed sites blocked. The reminder, exit, next step, and support are available immediately. The user can open the optional urge check-in at any time on the interruption screen or from the popup on the blocked tab.
- Reduce Gambling provides a cooling-off period followed by an explicit choice of access time for the site currently being attempted. The user can choose any whole-minute duration up to the maximum they set in Settings, with a ceiling of 15 minutes and no preselected duration.
- The full-page interruption and popup share a stored deadline. Reopening or refreshing does not restart an active pause. A 10-second prototype option exists for testing; it is not an evidence-based recommended delay.
- Leaving and trying the user's coping action remain available during the interruption. The next-step card appears directly below its action buttons.
- The optional support-person action opens an email draft for the user to review and send. External support resources are available by selected region. Steady never sends messages automatically.
- Both modes offer an optional check-in when the interruption opens. The pause page can show two additional skippable questions about confidence and motivation when enabled in Settings. The check-in shows one question at a time and gives guidance at completion. Steady keeps up to 500 timestamped answers in the browser, shows them in the dashboard’s Check-in history, and deletes them when activity is cleared.

### Privacy and measurement

- No account, telemetry, analytics service, or backend. Settings, the support email, reminders, and recorded episodes stay in the browser profile. Temporary access grants use browser session storage.
- External support websites and the user's mail application have their own privacy practices.
- Up to 500 episodes are retained. Attempts at the same domain within 30 minutes are grouped into one episode. An episode can contain multiple recorded actions.
- Activity figures describe what the extension recorded. Do not turn them into verified abstinence, prevented gambling, or money saved.
- There is no bank integration, automatic spending detection, bet or balance inspection, or general browsing-history collection.

### Coverage and enforcement boundaries

- Coverage is limited to listed sites in the enabled extension's browser profile. It does not cover every gambling website, other browsers, mobile apps, other devices, or embedded gambling experiences.
- Settings remain editable, and the user can disable or uninstall the extension. Private browsing requires separate permission. Do not present the extension as tamper-proof.
- Temporary access is time-limited and domain-specific. Browser alarms may be delayed during sleep or heavy load; this is not guaranteed exact-deadline enforcement.
- Steady is an evidence-informed support tool, not treatment or an emergency service. Neither the exact interruption flow nor a particular delay has been established as clinically effective for Steady.

### Open decisions and uncommitted ideas

- Spending tracking, money-saved estimates, bank connections, and automatic support-person alerts remain uncommitted future ideas.
- Repeated-attempt recognition across operators, loss-chasing plans, repeat-deposit interventions, and account-exit assistance remain proposals, not implemented or approved roadmap commitments.
- Monetization, public release timing, a formal accessibility certification target, and broader device/platform support are undecided.
- No claim of Chrome Web Store approval or policy compliance has been established. Assess the actual proposed distribution and functionality before making such claims.

## Brand Commitments

- The confirmed product name is Steady, replacing the former Pause name. Preserve the current Steady identity during refinements unless the user requests a rebrand.
- Existing brand assets include the continuous S logo in `assets/steady.svg`, the supporting mark in `assets/steady-path.svg`, and the generated extension icons. They are real project assets, not placeholders.
- Existing product copy is supportive and focused on the user's own plan and choices. Avoid blame, shame, wagering encouragement, or language that makes finishing a timer sound like earning permission to gamble.
- Product terminology includes Your Plan, What Matters to You, Your Next Step, Stop Gambling, Reduce Gambling, and support person. Do not imply that the support person is an emergency service or always available.

## Evidence on Hand

- A working extension implementation, source SVG assets, automated tests, and a browser smoke-check script exist in this repository. Screenshots from development runs are temporary artifacts, not committed visual specifications.
- `README.md` records implementation behavior, limitations, testing instructions, and links to research on restrictions, planning, support, and gambling interruptions. That research informs the approach; it does not validate Steady's exact implementation.
- No clinical evaluation of Steady, verified financial outcomes, customer testimonials, user-study findings, adoption figures, or comparative efficacy results have been supplied. Do not fabricate them.

## Product Principles

1. Honor the goal the user chose in advance. Stopping and reducing require different completion paths.
2. Make leaving, coping, and reaching support available without requiring the user to finish a timer.
3. Keep personal data local and sharing deliberate. Opening a draft must never be described as sending an alert.
4. Distinguish observations, self-reports, estimates, and unknown outcomes. Avoid invented savings or prevention claims.
5. Preserve clear, dependable behavior during background-tab throttling, timer resets, and interrupted transitions.

## Accessibility & Inclusion

- Preserve keyboard-operable native controls, visible keyboard focus, semantic labels, and status announcements.
- Respect reduced-motion preferences with gentler fades. Success must remain understandable through a static icon and text.
- Timers and animations must not gate exit or support actions. Completion effects must not block the underlying flow when animation frames are suspended.
- Preserve the existing regional support-resource choice. A configured contact is optional; users without one still need access to support resources.
- No formal accessibility conformance audit or certification has been completed.
