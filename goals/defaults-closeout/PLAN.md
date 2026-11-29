---
type: Plan
title: Defaults close-out, plan
description: The steps that bring the rest of the defaults sweep to main, one pull request each, with where each stands.
from: explorations/ideal-architecture
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance. Status is one of `todo`, `doing`, `done`. A step is done when its
pull request is merged, not when it is opened.

| # | Step | Pull request | Status |
| --- | --- | --- | --- |
| 1 | The five rulings, and this packet | 17 | done: merged 2026-11-26 |
| 2 | The draft machine's failing property | 19 | done: merged 2026-11-26. The machine was wrong in both orderings, not the property (below) |
| 3 | A test of the facet filter on a table with rows | 18 | done: merged 2026-11-26 |
| 4, 5 | `packages/review` src and tests: 110 places to 64 | 21 | done: merged 2026-11-26 |
| 6, 7 | Outside the review package: 48 places to 36 | 20 | done: merged 2026-11-26 |
| 7b | What was left, 104 places in 30 files, by Benjamin's rulings of 2026-11-26 (below): the baseline names no file | 22 | done: merged 2026-11-26, seen on screen (below) |
| 8 | Close: both goals' closing notes and `status: done`; `bun run check:full` on main; the merged worktrees and branches removed | 25 | done: `bun run check:full` passes on `main` at `e71f2b5d` and on this pull request's branch, which also carries pull request 22's review fix (closing note, below). Six merged worktrees and their local branches removed on Benjamin's word, 2026-11-26; `defaults-last`, where this pull request was made, after it merged |

## The failing property (step 2)

Both seeds failed one check: a row only this tab wrote was shown as "decided since by someone else or another tab".
The machine was wrong twice over, and the test's world was right. After somebody else's confirm the waiting rows
were let go together with what their sends might already have stored; and a line compared a remembered decision
exactly, though a match may leave only part of it. Both seeds are replayed in the suite.

## Rulings of 2026-11-26 on what is left (step 7b)

- A React component checking its own optional prop in its body (`props.line === undefined`): the law stops counting
  it. `??` in a body stays refused. 34 places.
- The tests' stand-in for the browser's storage (`kept[key] ?? null`): one shared file, on the exemptions list. 10
  places in 8 files.
- Another library handing back nothing (the table, the virtual list, an atom's first read of itself, a portal
  target, the Web Locks default): each behind a small adapter file of ours, and only those files exempted. About 17
  places in 5 files.
- The three public APIs that run `Effect.runSync` (`stringify`, the one Reactivity, the workbook writer): their three
  files on the exemptions list. 3 places.
- `TotalCells.text` returns an Option, and the screen decides at its last step. 1 place.
- The four starting values the lane kept (`CountStart`, `FacetStart`, and in test support `TabIdentity` and
  `WriterStart`): ratified as they were.
- A lane may lower a strict ceiling: the earlier lanes put seven good moves back because they were told not to.

## Seen on screen

2026-11-26, on the branch of pull request 21 (main with the review lane), a fresh database, port 5174, signed in as
Dana Whitfield.

- Pressed "Use items_messy.csv". The page reloaded once (the dev server's first build of the reader) and showed
  "Stopped before it was saved"; pressed Continue. Review read: "200 rows read · 20 values fixed for you", Needs a
  decision 24, Cannot import 21, Ready 155, All 200.
- Pressed "Import 155, skip 45", then "Import 155 items". Result read: Not imported 45, Imported 155, Already there
  0, All 200. The Items page read "155 items".
- Items, "Edit Brass Washer M6": cleared Qty on hand (it read 2455), pressed Save. The dialog stayed open, the box
  was marked, and it read "Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is
  none." Closed it: the row still read 2,455 BX.
- "Fix 45 not imported": Review read Needs a decision 24, Cannot import 21, Ready 0, Already there 155, All 200.
  Pressed "Accept for the 2 ticked" (SKU, rows 148 and 195): the undo button read "Undo: 2 fixes accepted" and both
  rows still waited, as decided for them. Pressed "Leave out 3": Needs a decision 21, Left out 3. Undo twice:
  Needs a decision 24 again.
- Not seen on screen: "Not recorded" and a suggestion with no confidence. A fresh import records an author and a
  confidence for every decision, so neither can be reached without a row edited by hand.

2026-11-26, on the branch of pull request 22 (the adapters and the Option reader), a fresh database, port 5174,
signed in as Dana Whitfield. No error in the browser's console.

- Pressed "Use items_messy.csv". It read "Stopped before it was saved" again, as on the first look; pressed
  Continue. The steps sat in the top bar beside the breadcrumb. Review read: "200 rows read · 20 values fixed for
  you", Needs a decision 24, Cannot import 21, Ready 155, All 200.
- Pressed "All 200": row 2 read "Fiberglass Crate, XRR-0266, Ready", row 4 "Oak Cutting Oil, YDR-8742, SKU clash
  row 10". Pressed the Category filter: Component 1, components 38, Finished Good 2, finished-goods 29, Misc 2,
  packaging 34, raw-materials 44, supplies 50, which add to 200. Picked "Misc 2": two rows, 40 Steel Planter and
  116 Rubber Sheet 4x8.
- Pressed "Import 155, skip 45", then "Import 155 items". Result read: Not imported 45, Imported 155, Already there
  0, All 200. The Items page read "155 items", 20 rows, "Page 1 of 8".
- Activity read Decisions 20, Events 2, Imports 1. People read "3 people", and its Role filter Admin 1, Editor 1,
  Viewer 1.
- Not seen on screen: a column a row does not hold, the case the reader's None is for. No file reaches it.

2026-11-26, on the branch of pull request 25, a fresh database in its worktree, port 5174, signed in as Dana
Whitfield. Seen on rows edited by hand, as Benjamin chose for the last acceptance line.

- Pressed "Use items_messy.csv", picked "Category: 3 left", pressed "Use finished-goods for the 2 ticked": Ready read
  157. Pressed "Import 157, skip 43", then "Import 157 items". The stored changes of rows 135 (XEF-3241) and 172
  (FJK-4550) read decided by a person, Dana Whitfield, confidence medium.
- Activity, Decisions, before any edit: both rows read "Rule · medium" and "Dana Whitfield".
- Cleared row 135's `decidedByName` and row 172's `confidence` in `importChange` with an `UPDATE` on that local
  database. Reloaded Activity: row 135 read "Rule · medium" and "Not recorded"; row 172 read "Rule", with no
  confidence word, and "Dana Whitfield".
- Not seen on screen: the review region asking a fix with no confidence (the last decision, below). The import
  always passes a confidence, and a stored suggestion's column refuses none, so no row of the app reaches it. A
  test holds it (`Review.test.ts`, "a fix with no confidence").

## Blocker

None.

## Closing note

2026-11-26. Everything the defaults sweep left open is on `main`, in pull requests 17 to 22 and 25, which carries 22's review fix
(below). The baseline
names no file: `defaults-baseline.json` holds `files: {}`, and `bun run beep laws defaults` passes on `main` at
`e71f2b5d`.

What changed. The five rulings reached the screens and `DECISIONS.md`. The draft machine was wrong, not its
property, and both seeds are replayed. The facet filter has a test on a table with rows. Of the last 162 places,
58 moved onto schemas in pull requests 20 and 21. The other 104 went by the rulings (above): the law stopped
counting a component's check of its own optional prop; each library that hands back nothing sits behind one small
adapter file of ours; the tests' storage stand-in is one shared file; `TotalCells.text` is an Option; and the four
starting values the last lane kept are schemas (`CountStart`, `FacetStart`, `TabIdentity`, `WriterStart`). The files left on
`exemptions` are each there by Benjamin's word, with its reason in `Defaults.rules.ts`.

What was learned. The law reading a component's own prop had to learn where a prop's name stops being the prop: a
static computed key is a prop, a renderer factory is not a component, and a `catch` or loop that binds the same
name ends it (CodeRabbit found the three on pull request 22; the tests are in `Defaults.test.ts`). That fix was
pushed to 22's branch after 22 had merged, so it reached `main` only with pull request 25: a pull request is merged
at the commit GitHub had when the button was pressed, and a push after that goes nowhere. And a lane told
not to lower a strict ceiling puts good moves back: seven were, until the ruling let a lane lower one.

Checked: `bun run check:full` on `main` at `e71f2b5d` (114 of 114 tasks, 93 replayed by turbo from runs on the same inputs), and again on pull request 25's branch at `89da8db6`, `main` at `64885a89` with 22's review fix, 114 of 114 with none replayed; SF-3's, SF-4's and SF-5's `rg` lines over every swept
package find only schema definitions and files on `exemptions`; the messy sample on screen on the branch of each
pull request that changed what the browser sends (above). "Stopped before it was saved" on a dev server just
started was the dev server reloading the page, and is fixed in this pull request (below).

## Choices made along the way

- 2026-11-26. "Use items_messy.csv" on a dev server just started read "Stopped before it was saved" on both looks,
  and Continue went on. Diagnosed on this pull request's branch, each run on a fresh database with Vite's cache
  cleared. A production build (`bun run preview`, signed in as Dana Whitfield): one press read "200 rows read · 20
  values fixed for you", Needs a decision 24, Cannot import 21, Ready 155, All 200, and no "Stopped". A dev server on
  port 5174: the press logged `dependency optimized: effect/MutableList` and `optimized dependencies changed.
  reloading`, and the page read "Stopped before it was saved". The readers took `effect/MutableList` and
  `effect/MutableRef` in `436478d2` (every property readonly), and the list of the worker's modules in
  `vite.config.ts` did not name them. The list is gone: the worker is now one of Vite's scan entries, so whatever it
  imports is ready at start. Pressed again on a cold dev server: no reload, and Review read Needs a decision 24,
  Cannot import 21, Ready 155, All 200.

- 2026-11-26. The last open decision, Benjamin's: a fix with no confidence in the review region follows the ruling
  on stored proposals. It was a one-press answer that a group accept could take; `choicesOf` now makes it a
  question between its value and the alternatives, as a `low` fix is.
- 2026-11-26. The stored change's `confidence` and a left-out row's `name` became optional on the wire, so absence
  is carried as absence. Stored columns are unchanged.
- 2026-11-26. A stored left-out row whose name cannot be read used to show as "nobody settled it". It now shows as
  left out by a person, name not recorded: the ruling's own consequence, noted because old rows read differently.
