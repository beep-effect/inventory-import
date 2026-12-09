---
status: open
started: 2026-12-09
template: probe
libraries: 
---

# bombadil-import-screens

Does Bombadil, exploring the import's screens by itself, catch a count on the screen that does not add up, and does it earn a place beside the tests and journeys?

## What was tried

`import-screens.spec.ts` is a Bombadil specification (Bombadil 0.8.1, its own runtime; nothing in the repository
imports it). It checks, at every state Bombadil captures:

- `outcomesAddUp`: the five outcome tabs of the review ("Show") add up to All, and All to the summary's "N rows read";
- `importButtonSaysReady`: the number on the import button is the Ready count;
- `importAndSkipAddUp`: "Import N, skip M" adds up to All less Already there;
- `noErrorScreen`: no "Something went wrong" and no Vite error overlay;
- `noApiServerErrors`: no `/api/` answer at 500 or above, read from the page's resource timing;
- Bombadil's four defaults (uncaught exceptions, unhandled rejections, console errors, the navigation's status).

Its one action generator signs in at the form, presses "Use items_messy.csv", continues a waiting draft, waits while
a file is read, and otherwise uses Bombadil's own clicks, typing, scrolling, back and reload, without the
development toolbar, the theme switch, the sample download links, or the sidebar's other pages while a review is
open.

Run from the worktree's root, with the app's dev stack on Alchemy's local providers (`bun run beep infra dev`,
empty on every start, at http://localhost:1337) and Bombadil's binary from its GitHub release:

```sh
bombadil browser test --headless --instrument-javascript inline --time-limit 6m \
  --output-path .scratch/bombadil/runs/run.bin http://localhost:1337/ \
  scratchpad/experiments/bombadil-import-screens/import-screens.spec.ts
```

`--instrument-javascript inline` is needed: with the default (`files,inline`) Bombadil rewrites every module the
dev server sends for its coverage, and the app never left its loading skeleton in three minutes.

## What was found

Paused on 2026-12-09 at 20:40Z (Benjamin's compute limit). The report
(`explorations/verification-ladder/research/03-trial-2-bombadil-on-the-imports-screens.md`) is not written yet. What
was seen so far, every run on the dev stack of `bun run beep infra dev`, headless Chrome:

- With the default instrumentation, 3 minutes, 90 states: the app never left its loading skeleton.
- 6-minute run, before the selector fix: 1,698 states, 16 on the review, no violation. Not a pass: the outcome tabs
  are a `radiogroup`, the extractor looked for a `group` and read nothing, so the two count properties held vacuously.
- After the action fixes: 6 minutes, 420 states, 37 on the review, about 110 actions besides Wait, no violation
  (still with the wrong selector).
- Planted break (not committed): `packages/review/src/Region/ReviewFilters.component.tsx`, the wide tab's count
  printed as `entry.id === "Ready" ? entry.n + 1 : entry.n`. Seen on screen first: Needs a decision 24, Cannot
  import 21, Ready 156, All 200, button "Import 155, skip 45". Bombadil, `--exit-on-violation`: exit 2 after
  178 s, 418 states, at 02:47 `outcomesAddUp` (shownCounts All 200, Cannot import 21, Needs a decision 24, Ready
  156; rowsRead 200) and `importButtonSaysReady` (importButton "Import 155, skip 45").
- Shrink of that trace, 20-minute limit: 417 to 317 actions in 23 runs, almost all Waits; the violation reproduced
  3 of 3 in calibration. No readable minimal trace.
- Break put back: first run exit 0 in 6 minutes but never reached a review (the walk signed out and its sign-in
  action re-sent the form every ~30 ms, 178 times, on a spinning button). By hand the same sequence (switch to Tom
  Becker, sign out of all accounts, sign in as Dana) signed in within seconds: unclear, not reproduced. The spec now
  waits while the sign-in button is disabled. Second run: exit 0, 6 minutes, 948 states, 52 on the review, 13 sample
  uploads, 1 sign-in, no violation. That is the pass on the code as it is.

Next: the report, the README row and Trail line. Not done: a second run to compare stability (Bombadil 0.8.1 has
no seed flag; `--reproduce` replays a trace instead), and no run of the scratchpad's checks (the edit hooks refuse
the spec on `dual`, `defaults`, `empty-checks` and `native-arrays`).
