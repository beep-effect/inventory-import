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

Filled in by the orchestrating session.
