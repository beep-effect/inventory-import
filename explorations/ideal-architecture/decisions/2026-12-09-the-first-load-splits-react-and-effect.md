---
type: Decision
title: "The browser's first load gives React and Effect chunks of their own"
date: 2026-12-09
state: superseded
chose: benjamin
asked: dialog
options:
  - "Vendor split + budget"
  - "Also take catalog off load"
  - "Vendor split only"
  - "Just raise the limit"
recommended: "Vendor split + budget"
answer: "Vendor split + budget"
governs:
  - apps/inventory/vite.config.ts#firstLoad
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-16-the-first-load-splits-every-library-from-the-app"
---

# The browser's first load gives React and Effect chunks of their own

## Question

`bun run build` warned that a chunk was larger than 500 kB. The chunk was the browser's first load: one file of
1.7 MB minified (436 kB brotli) that held everything, including the catalog's domain, its contract and
`@alchemy.run/domain`, even on the sign-in screen. The Worker's build does not warn. Splitting React and Effect into
chunks of their own removes the vendor share, but the app's own first-load code is still 1.1 MB. How far does the
change go?

## Answer

Benjamin chose "Vendor split + budget"; the agent recommended the same (dialog, 2026-12-09).

## Options

- **Vendor split + budget.** Config only. React (218 kB) and Effect (410 kB) get chunks whose hash survives a deploy
  that does not touch them, so a person who comes back after a deploy fetches about 275 kB brotli instead of 448 kB. A
  first visit fetches 12 kB more, in four files instead of two. The warning limit is set just above the app chunk's
  1.1 MB, so growth warns.
- **Also take catalog off load.** The same, and the catalog's model clients and refusal words load with the
  workspace: about 40% off the app chunk, which still passes 500 kB because the one API client's contract holds the
  catalog's.
- **Vendor split only.** No budget; the warning stays.
- **Just raise the limit.** The warning goes and nothing a person downloads changes.

## Reversing it

A new answered decision that supersedes this one. Taking the catalog off the first load remains open as later work.
