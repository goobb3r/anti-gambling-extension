# Steady design

## Your plan dashboard — approved Option A

The user approved the Balanced Overview mockup in .impeccable/mocks/overview-a.png, explicitly overriding its mint colors with the existing Settings and blocking-page colors. This supersedes the rejected Mint Slate dashboard.

- Keep shared tokens from styles/ui-tokens.css: slate-blue ground #eef2f8, near-white surfaces #fbfcff, dark navy text and primary actions #1a1f33, muted text #3c4660, lavender #e4e9f6, borders #d7deea, chart bars #3a4268.
- Preserve the existing self-hosted Figtree type family and Steady logo. Rounded panels use16px radii; controls12px. No remote fonts.
- Persistent labeled sidebar with Your plan and Settings; Support and Privacy links below. On narrow screens navigation wraps into the header.
- The first row pairs a lavender personal reminder with a white panel internally divided between protection status and the saved next step. Protection is a status with a Settings link, never an instant toggle.
- The middle row pairs a wide activity panel (period selector, three shallow summary cells, daily bar chart) with a support panel. Support opens an email draft only, and absent contacts get a setup link.
- Recent activity occupies a full-width panel, followed by the counting explanation. Native disclosure and period controls remain keyboard accessible.
- Mobile stacks these groups in the same reading order, wraps user-authored text, and adapts the recent table without truncating content.
- Real data only: render current browser records, meaningful empty states and errors. Never ship mockup sample records. All recorded-choice chips remain neutral.
- Respect reduced motion; provide visible keyboard focus and a skip link.

## Implementation scope

styles/dashboard-overview.css is scoped to the dashboard. Its composition replaces the earlier dashboard-only Mint Slate stylesheet, without introducing a new theme to Settings or interruption screens. Existing shared theme merge resolutions preserve the slate color system and existing behavior.
