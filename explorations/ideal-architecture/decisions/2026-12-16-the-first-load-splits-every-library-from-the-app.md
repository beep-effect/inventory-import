---
type: Decision
title: "The browser's first load splits every library from the app's own code"
date: 2026-12-16
state: superseded
chose: orchestrator
asked: delegated
options:
  - "Split every library + new budget"
  - "Split the UI SDK and raise the limit"
  - "Just raise the limit"
  - "Take the catalog off the first load"
recommended: "Split every library + new budget"
answer: "Split every library + new budget"
supersedes:
  - explorations/ideal-architecture/decisions/2026-12-09-the-first-load-splits-react-and-effect
governs:
  - apps/inventory/vite.config.ts#firstLoad
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-16-the-runtime-s-clients-load-after-the-first-paint"
---

# The browser's first load splits every library from the app's own code

The agent chose, under Benjamin's instruction to work out the fix for the build's chunk-size warning and apply it
(chat, 2026-12-16); it recommended the same. He confirms or overturns it on the pull request.

## Question

`bun run build` warned again: "Some chunks are larger than 1150 kB after minification." The chunk was the app's own
first-load file, 1,478 kB minified (375 kB brotli) against the 1,102 kB it had when
[the budget](2026-12-09-the-first-load-budget-is-vites-warning.md) was set. Nearly all of the growth is libraries: the
move to the UI SDK put 305 kB of `@ui-sdk/core` and `@ui-sdk/react` on the first load (its popups, lists and
positioning, which the sign-in screens' select, dialog, drawer and toast use), beside 248 kB of other libraries
already there (`@alchemy.run/domain`, the TanStack form core, `messageformat`). With React and Effect split out
already, what happens to the rest?

## Answer

Split every library + new budget. The first load is five chunks: React, Effect, the UI SDK, the other libraries, and
the app's own code. The warning limit is 950 kB, just above the app chunk's 922 kB.

Measured on `main` at 09272ff1bf, minified and brotli:

| File | Before | After |
| --- | --- | --- |
| app (`index`) | 1,478 kB, 375 kB | 922 kB, 219 kB |
| `effect` | 436 kB, 122 kB | the same file |
| `react` | 218 kB, 58 kB | the same file |
| `ui-sdk` | in the app's | 305 kB, 89 kB |
| `vendor` | in the app's | 248 kB, 68 kB |
| First visit, brotli | 555 kB in four script files | 557 kB in six |
| Back after a deploy of app code only, brotli | 375 kB | 219 kB |

## Options

- **Split every library + new budget.** Config only. The UI SDK gets a chunk of its own, as React and Effect have, and
  the remaining libraries share one. A person who comes back after a deploy that touched no library fetches 219 kB
  instead of 375 kB. A first visit fetches 2 kB more, in two more files. The limit drops from 1,150 kB to 950 kB, so
  growth of the app's own code warns again.
- **Split the UI SDK and raise the limit.** The UI SDK alone leaves the app chunk at 1,171 kB, still over 1,150 kB, so
  the limit would rise as well.
- **Just raise the limit.** The warning goes and nothing a person downloads changes.
- **Take the catalog off the first load.** The catalog's domain and contract are most of what is left in the app chunk
  (about 680 kB before minification). Moving them is a change to the API client and the model clients, not to the
  build, and it does not remove the libraries' share.

## Reversing it

A new answered decision that supersedes this one. Taking the catalog off the first load remains open as later work.
