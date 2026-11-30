---
type: History
title: "Step 3, the pilot's notices: what moved, what the pattern key needed, and what was seen on screen"
description: What step 3's status cell would say beyond its word, the notices of packages/catalog/web as the first module folder under the UI grammar, the first pattern key with a .tsx target in each tool, what three reviewers found, what was typed and read on screen, and two defects met on the way that are not this step's.
from: goals/ui-grammar
---

# The pilot's notices, 2026-11-30

Step 3's status cell in [PLAN.md](../PLAN.md) was `doing` until Benjamin read its pull request (step 5); he
[said the grammar stands](../../../explorations/module-taxonomy/decisions/2026-11-30-the-ui-grammar-stands-as-the-pilot-shows-it.md) the same day.

## What moved

```
packages/catalog/web/src/Notices/
  values/Notice.value.ts        the notice, its two cases
  values/NoticesKept.value.ts   the list as kept, with its text
  Notices.rules.ts              the functions that ask for no service, noticeWords among them
  Notices.data.ts               keptFor: 30 days, 20 tabs, 20 imports
  Notices.atoms.ts              noticesOf (keyed, perKey), notices, dismissNotice
  Notices.runtime.ts            leaveTakenUp, leaveRemoved: they work through the registry
  KeptNotices.component.tsx     the alert above every page
packages/catalog/web/test/Notices/StoredNotices.test.ts
```

Three files became seven. `internal/notices.ts` is gone; `KeptNotices.screen.tsx` is a component. The one export
renamed is the private `noticesAt` (an `Atom.family`), now `noticesOf` made with `perKey`, which holds each tab's
entry for the life of the page. No test's assertion changed: the tests changed in their import lines only, and the
step-1 test of what is stored passes with its fixtures byte for byte.

## What the pattern key needed

`"./*.component": "./src/*.component.tsx"` is the package's first pattern key, read by the app as
`@inventory/catalog-web/Notices/KeptNotices.component`.

- **Nothing in a build tool changed.** The type-check (the package's, the app's, and `tsc -b` in the build, under
  `moduleResolution: bundler`), Vite's production build of the client and of the Worker, and vitest all resolve it
  to the `.tsx` file. The dev server served it too (below).
- `laws boundaries` resolves the key; a test pins the `.tsx` case.
- `laws exports` would refuse the key as a wildcard, and only the kit runs that law.
- **Nothing yet checks a web package's keys against the registry.** The key's maker writes a `.ts` target, its check
  compares the target exactly, and it runs for a domain and a contract only. Step 6 gives the maker a `.tsx` target
  for `screen` and `component` before it reads a web package's keys, or the law refuses this key.
- The key opens every `.component.tsx` under `src` at any depth. One exists today.
- In a worktree under `.claude/worktrees`, the type-check still resolves a removed key through the primary clone's
  `node_modules`. That no importer of the old key is left was shown by search, not by the type-check.

## What the reviewers found

Three readers: the grammar, the tools and builds, and what is stored (by breaking a literal, a tag and a field in
the new files, each failing a test). Three findings held and are fixed: `NoticesKept` got a value file of its own,
`keptFor` a data file, and the note for step 6 above. Two questions are Benjamin's, in the SPEC's open list.

## Seen on screen

On `http://localhost:5174`, commit `bb853571`, in a headless browser, from a real import of the messy sample:

1. Pressed "Use items_messy.csv": read "Review items_messy.csv", "200 rows read", Needs a decision 24, Cannot
   import 21, Ready 155.
2. Offline, pressed "Leave out 2" on the Category group "Finished Good (2) → finished-goods": read "2 decisions are
   not saved yet", and the counts Needs a decision 20, Ready 157, Left out 2.
3. Closed that tab, went online, opened a second tab at the same review: it read Left out 2 and showed no alert.
4. Reopened the first tab: read "Your decisions were taken up by another tab" and "Row 148, row 195 of
   items_messy.csv: another tab of yours has your decisions now, and this tab no longer does.", with "Dismiss".
5. Pressed Dismiss by keyboard: the alert went. After a reload it did not come back, and the other tab never
   showed one.
6. Again at 390 by 844 in the dark theme, with rows 135 and 172: the same words, 358 wide, nothing past the edge.

Set by hand: the first tab's id in `sessionStorage` (`inventory:tab`) before load, to reopen a closed tab. Nothing
else was set, and no stored row was edited.

Not seen on screen: the "was removed" notice (below), two notices at once, a second organization, a screen reader.

## Met on the way, not this step's

- **Removing an open import fails.** On the Upload step, Remove on `items_messy.csv` with rows left out, then
  Remove in the dialog: `DELETE /api/v1/imports/<id>` answers 500 three times (the dev log: `D1_ERROR: FOREIGN KEY
  constraint failed`). The page read "Something went wrong on our side / items_messy.csv was not removed."
  This step changes no server file.
- **Focus is lost after Dismiss**: it goes to the page's body, so the next Tab starts from the top. The component's
  body did not change in this step.
