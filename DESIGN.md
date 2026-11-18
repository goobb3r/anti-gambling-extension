# Steady design

## Your plan dashboard — Mint Slate

The user supplied the Mint Slate reference and requested a dashboard composition that avoids the familiar hero, three metric cards, chart and sidebar template. This direction replaces PR #4's slate-and-ice dashboard styling. Other screens retain their existing styles until separately requested.

- Near-black canvas `#0d0d10`; surface `#111114`; borders `#303036`.
- Mint `#85adad` identifies links, selection, focus and chart data. Plum `#25212d` groups the saved coping step and recorded choices. Primary text `#dedee5`; secondary text `#a5a5b5`.
- Self-hosted IBM Plex Mono, weights 400, 500 and 600. The font license is bundled in `assets/fonts/IBM-Plex-Mono-OFL.txt`. No external font requests.
- Square controls and surfaces, with no decorative gradients or shadows. Color is restrained and functional. Protection off has a distinct red-tinted status with text.
- Horizontal navigation over a split workspace: personal reminder, next step and protection on the left; activity totals as rows, counting explanation, daily chart and recent records on the right. Support spans a separate area below. No individual metric cards.
- Below 850px the personal plan precedes activity in one column; support reflows, navigation wraps, and long user content wraps without truncation.
- Existing IDs and event handlers remain the behavior contract. Keep the native period select, native disclosure, local activity updates, regional support link and optional email draft.
- A single subtle workspace entrance is allowed when reduced motion is not requested. Reduced-motion users get immediate content. Visible focus and a skip link are required.

## Scope boundary

`styles/dashboard-mint.css` belongs only to `pages/options.html`. Shared tokens, Settings, interruption, popup and leave screens are not restyled by this dashboard pass. The Steady name and logo remain established assets.
