---
type: History
title: "Step 5: the Dimensions and Vendors popovers"
description: What step 5 of the forms plan did, the names it chose, what was deleted and kept, the layer's additions and the checks with their results.
from: goals/forms
---

# Step 5, 2026-11-29

Done in the worktree `.claude/worktrees/forms-step-5`. The tree was left uncommitted for the orchestrating session.

## What was built

- `packages/catalog/web/src/Forms.runtime.ts`: `catalogForms`, the catalog's one `makeForms` call. It is given
  `sayError` for words and a reader that takes the issues of a refused request (`BadRequestProblem.errors`).
- `packages/catalog/web/src/Dimensions.form.ts`: `DimensionsBoxes` (three measure boxes and the unit, which opens
  on `cm`), `DimensionsForm` (the boxes decoded to the contract's `Dimensions`) and `dimensionsForm`. Its submit
  writes the cell's JSON (`dimensionsText`).
- `packages/catalog/web/src/Vendors.form.ts`: `VendorsForm` (`vendors`, up to `maxVendors` lines of `VendorDraft`,
  opening on one empty line), `vendorsAcross` (each line's name, cost and lead, then the count) and `vendorsForm`.
  Its submit writes the cell through `vendorsCell`.
- `packages/catalog/web/src/internal/CellForms.tsx`: both popovers now use `<form>.useForm`, `<form>.useSave` and the
  bound fields. The vendors lines are one `mode="array"` field, with a line removed by `removeValue`, a line added
  by `handleChange`, and the preferred radio set with `setFieldValue`. The words, the buttons and what Save and
  Remove write are the same as before.
- `packages/catalog/web/package.json`: `@inventory/form`, plus `@tanstack/react-form` for the tests. The app's
  `index.css` `@source` and `vite.config.ts` `screenPackages` now cover the form package.

## How a box gets its sentence

The domain's readers read a whole cell and say one sentence. A box's sentence is the reader's own: the reader reads
the cell the popover would write, with the other boxes, or the other lines, set to values that read. No sentence is
written twice. A vendor line with no name is said once, on its name. The count of lines is said on `vendors`.
Problems show under the house rule: nothing is marked before the first Save, and after that each mark follows what
is typed.

## Deleted and kept

- Deleted: the popovers' own atoms (the two `ScopedAtom` scopes and `makeFormScope`), the readers called on Save,
  and the single error line above the buttons.
- Moved, not deleted: `dimensionsCell` and `vendorsCell` now live in `internal/cellDrafts.ts`, beside the drafts
  they write. `DimensionsDraft.unit` is now the contract's literal.
- Kept: `readDimensions` and `readVendors` in `CellReading.rules.ts` are unchanged. They had no form half to
  delete. They read a file's cell, and the import's review uses them (`Review.rules.ts`, `faults.ts`,
  `proposals.ts`). The popover used to call them on the JSON it had built. The parity cases are now tests of the
  form's own sentences.

## Additions to `@inventory/form`

All of them are additive and tested in `test/Form.test.ts`, which has 3 new tests (26 in the package):

- `Submission.onDone`: called with what the submit returned, once it has succeeded.
- `Pressable` and the definition's `press` atom: Save pressed through an atom, with no promise left for the screen.
- `useSave(form)`: the `onSubmit` of a `<form>` element, so pressing Enter and pressing Save do the same thing.
- `useForm({ onDone })`.
- `TextField` takes `autoFocus`, `autoComplete="off"` and `touch` (44 px on a phone). `ChoiceField` takes `touch`.

## Checks

- `packages/catalog/web/test/Dimensions.form.test.ts`: 7 tests, one of which sweeps 2000 typed cases against
  `readDimensions`.
- `packages/catalog/web/test/Vendors.form.test.ts`: 9 tests, one of which sweeps 985 typed cases against
  `readVendors`.
- Form package: type-check clean, lint clean, 2 files and 26 tests passed.
- Catalog web: type-check clean, lint clean, 46 files and 434 tests passed. The first run needed one unrelated retry.
- `beep laws module-headers`: OK. `config-sync:check`: OK, 535 places.
- `bun run check:changed`: exit 0, "Tasks: 145 successful, 145 total".
- Not run: the catalog domain's tests (its files are unchanged) and the app's own tests.

## Seen on screen

Headless browser, the dev server of this branch on port 5175, a fresh database, signed in as Dana Whitfield,
"Use items_messy.csv", the Review step, "Cannot import" (21), 2026-11-29.

Dimensions, "Fix dimensions for Zinc-Plated Spring" (row 91):

- Opened on Length 31.2, Width 41.4, Height empty, Unit cm, the caret in Length, nothing marked.
- Save dimensions: under Height, "Dimensions cannot be read: the cell is cut off or is not length, width, height and
  unit."; the box marked. Nothing was saved.
- Typed 0 in Height: "Dimensions has a measurement that is not above zero." Typed 2: the sentence and the mark went.
- Enter in Height: the popover closed; Cannot import read 20 and Ready 156 (from 21 and 155), "Import 156, skip 44".

Vendors, "Fix vendors for Poly Bar Stock" (row 80):

- Opened on Vendor 1, Name "Keystone Components", Vendor SKU "KE-61504", Unit cost and Lead time empty.
- Save vendors: under Unit cost, "Vendor 1 (Keystone Components) has no unit cost."
- Typed abc in Unit cost: "Vendor 1 (Keystone Components) has the unit cost abc, not 0 or more with up to 4
  decimals." Typed 12.50: the sentence went.
- Typed 2.5 in Lead time: "Vendor 1 (Keystone Components) has the lead time 2.5, not a whole number of days."
- "Add a vendor" twice: Vendor 2 and Vendor 3 appeared with no mark, and the button was gone at three. "Remove vendor
  3", "Remove vendor 2": one line left, its lead-time sentence still there.
- Lead time 14: the sentence went. Preferred chosen, Save vendors: the popover closed; Cannot import read 19 and Ready
  157, "Import 157, skip 43".

Not seen: how either cell reads in the row afterwards (the row left the "Cannot import" tab), a line with no name,
"Remove dimensions" and "Remove vendors", undo, the dark theme, a phone's width.

## After the merge of step 3

Step 3 (Add person, PR #295, head b92776db) was merged into this branch on 2026-11-29 (6c11b36b). Four files
conflicted:

- `FormHook.component.tsx`: both sides kept. `TextField` takes step 3's `type`, `autoComplete` and `required` with
  this step's `autoFocus` and `touch`; `ChoiceField` takes `labelOf` and `touch`. `useForm` hands TanStack step 3's
  `saving` handlers, wrapping `send` to carry `onDone`, and `make` returns `saving`, `useForm` and `useSave`.
  `useSave` presses TanStack's own submit, so a refused Save in a popover still runs `onSubmitInvalid` and the focus
  rule.
- `cellDrafts.ts`: step 3's dual `capture(text, expression)` with this step's `dimensionsCell` and the `"in"` unit.
- `docs/architecture.md`: the web row counted again from the merged tree.
- `packages/catalog/web/test/Encoded.types.test.ts`: removed, as main now writes the Encoded drift tests before the
  type-check and never commits them.

`Forms.runtime.ts` now hands the layer `say` in its new shape (`sayCause`), and reads a refused request's issues as
the access screens do, each issue's sentence from `sayRequestIssue`. The popovers' submits never fail, so this path
is not reached from them today. The four `Effect.gen` callbacks in this step's tests are now `Effect.fnUntraced` with
`Effect.fn.Return` (`fn-return`).

`packages/catalog/web/test/CellFormsFocus.test.ts` adds 6 tests: a refused Save in each popover, pressed through the
`press` atom with the `saving` handlers, focuses the first marked box in drawing order (Height for LBT-5792,
`vendors[0].cost` for RCY-3664, a later line's box after an earlier one's), and a Save that goes through moves
nothing. Checks: the form package 3 files and 38 tests, catalog web 47 files and 441 tests, access web 2 files and 21
tests, each type-check and lint clean. Focus in the popovers has not been seen on screen.

## Seen on screen, after the merge of step 3

Headless browser, the dev server of this branch on port 5175, a fresh database, signed in as Dana Whitfield, "Use
items_messy.csv", Review, the "Cannot import" tab (21), 2026-11-29.

- "Fix dimensions for Zinc-Plated Spring" (row 91): focus opened in Length. "Save dimensions" pressed: focus was in
  Height, marked, under it "Dimensions cannot be read: the cell is cut off or is not length, width, height and unit."
- Typed 2 with no click: it landed in Height. Width cleared, Save: focus was in Width, marked, the first marked box.
- Typed 3 and pressed Enter: the popover closed; Cannot import read 20 and Ready 156.
- "Fix vendors for Poly Bar Stock" (row 80): a click in Name, then "Save vendors": focus was in Unit cost of vendor 1
  (`vendors[0].cost`), marked, "Vendor 1 (Keystone Components) has no unit cost."
- Typed 12.50 with no click, "Add a vendor", K-1 in vendor 2's Vendor SKU, Save: focus was in vendor 2's Name,
  marked, "Vendor 2 has no name."
- 2.5 in vendor 1's Lead time, Enter pressed in vendor 2's Vendor SKU: focus went up to vendor 1's Lead time, marked,
  "Vendor 1 (Keystone Components) has the lead time 2.5, not a whole number of days."; vendor 2's Name kept its
  sentence.
- Lead time 14, vendor 2 named Harbor Supply with unit cost 11, Save: the popover closed; Cannot import read 19 and
  Ready 157.

Seen and not mended: the Vendors popover opened with focus on its Close button, not in a box. Not seen: a cell of
four vendors (its count problem marks no box), the dark theme, a phone's width.
