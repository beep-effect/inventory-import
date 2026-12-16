---
type: History
title: Review grid toolbar
description: Source revisions and behavior checks for the desktop and tablet controls extracted from the review region.
---

# Review grid toolbar

The opening scan measured `RegionBody` at 107 cyclomatic and 191 cognitive. The toolbar had two copies of the table controls, one beside search on a wide screen and one on the second row on a tablet. Both sets had to decide which controls to show while data loads. They now share the same table tools. The toolbar keeps the original positions of search, import, history and the view selector in each layout.

The base is `6d12c2f6e` and the changed source is `963a0481b`. Four server-rendering cases check control order, loading placeholders and separators. The hosted comparison runs the review package suite at both revisions and supplies each revision's own coverage map to Fallow. The rendered toolbar tests cover presentation. They do not drive the region's browser actions. [Paired measurement](https://github.com/beep-effect/inventory-import/actions/runs/47507509832)

The review package suite on `a4b451531` gave `RegionBody` 0% measured coverage and a CRAP score of 11,556. Two further cases render the public `ReviewRegion` with its own table and grid providers. They exercise an embedded review while rows load and when the caller supplies a failure and retry action. The toolbar also uses logical start margins for the two control groups that move to the far end of a row. [Review package coverage](https://github.com/beep-effect/inventory-import/actions/runs/47506972669/artifacts/15927079613).

Both revisions in the first toolbar comparison finished. Extracting the toolbar reduced `RegionBody` from 107/191 to 95/157 cyclomatic/cognitive. The review suite still measured 0% coverage of the parent on that revision, so measured CRAP fell from 11,556 to 9,120. The toolbar measured 6/5 and its table tools measured 3/2, both at 100% coverage. [Base report](https://github.com/beep-effect/inventory-import/actions/runs/47507509832/artifacts/15928180117), [toolbar report](https://github.com/beep-effect/inventory-import/actions/runs/47507509832/artifacts/15927811441).

The subsequent change groups the row filters and their empty-view actions. Desktop and phone cases retain a selected empty tab while hiding other empty optional tabs. Rendered cases cover a file with no rows, a search with no matches, a completed review and a problem kind whose remaining decisions are elsewhere.

On `8bbd86a76` all 355 review package tests passed. `RegionBody` measured 78 cyclomatic and 137 cognitive with 99.1% measured coverage and a CRAP score of 78.0. The six functions for the toolbar, filters and empty views all met both complexity limits and each measured 100% coverage. Rendering the public region during loading and failure accounted for the coverage improvement. [Changed source report and Istanbul map](https://github.com/beep-effect/inventory-import/actions/runs/47508549767/artifacts/15928315388).

The next revision moves import actions, held-row download, footer totals and confirmation into review components. The person still sees counts from the current review, and the page still owns the import callback, dialog state and focus return. Additional cases cover a write in progress, an empty finished review, the download in progress, optional totals and the read-only note.

At `a31b96a35`, all 361 review tests passed. Extracting the import controls brought `RegionBody` to 55 cyclomatic
and 99 cognitive, with 99.0% measured coverage and a CRAP score of 55. Every function in the import controls file
met both complexity limits. The standalone confirmation summary had no measured coverage in this suite.
[Fallow report and Istanbul map](https://github.com/beep-effect/inventory-import/actions/runs/47509934405/artifacts/15928932058)

The next change moves column visibility, file matching, facet filters and row density into their own controls.
The new public-region rendering case exercises the matching button with an unmatched file column, with and
without the caller's matching action.

The next revision moves the review heading, run summary, load failure and next-decision control out of
`RegionBody`. Public rendering cases at `cdc0b3af9` exercise the standalone heading, caller-supplied summary,
read-only action visibility and a failed load without a retry. The desktop next-decision button still switches to
the decisions view before scheduling focus for the next frame.

The next batch moves the undo and redo buttons and the flag explanation sheet into their own
components. The region still selects the end of its local undo and redo stacks or the head of the
caller's stacks. It keeps the same subscriptions and passes the selected steps into the buttons.
The flag explanation renderer is still called only when the sheet is open and the screen has
flagged rows. The test-only revision `f84715520` exercises external history labels, the read-only
toolbar, and availability of flag explanations in loaded and loading states through the public region.

The history and explanation comparison passed 366 review tests at each revision. `RegionBody` fell
from 40/77 to 36/71 cyclomatic/cognitive and from 40 to 36 measured CRAP, at 98.9% coverage on both sides.
`ReviewHistoryButtons` measured 1/1 and `ReviewFlagExplanation` measured 4/4, each at 100% coverage.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47518208027/artifacts/15932287821) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47518208027/artifacts/15932715636)

The layout comparison adds a phone-width render through the public region, including a failure with a
retry action. All 367 review tests passed on the test-only revision `fcac4784a` and the refactor at
`e8ff6502f`. The single labelled region contains either the phone queue or the table and owns their
shared panels. The queue chooses its progress total for the active filter and keeps split groups in region state.

| Function | Cyclomatic | Cognitive | Measured CRAP | Coverage |
| --- | ---: | ---: | ---: | ---: |
| `RegionBody` before | 36 | 71 | 36.0 | 100% |
| `RegionBody` after | 22 | 44 | 22.0 | 100% |
| `PhoneFrame` | 5 | 4 | 5.0 | 100% |
| `PhoneQueue` | 4 | 8 | 4.0 | 100% |
| `PhoneFooter` | 4 | 3 | 4.0 | 100% |
| `TableFrame` | 3 | 2 | 3.0 | 100% |
| `TableWithWorkList` | 3 | 2 | 3.0 | 100% |

The parent passes the CRAP target and remains above both complexity limits.
[Before](https://github.com/beep-effect/inventory-import/actions/runs/47518781782/artifacts/15931749229) · [After](https://github.com/beep-effect/inventory-import/actions/runs/47518781782/artifacts/15932770555)
