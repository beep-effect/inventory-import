---
type: Plan
title: Forms plan
description: The steps that move the kit, graduate the form layer and move the five forms, with what each must show.
from: explorations/ideal-architecture
---

# Forms plan

[Specification and acceptance checks](SPEC.md) ·
[The experiment's note](history/2026-11-29-the-experiment.md)

| Step | What | Finish and record | Status |
| --- | --- | --- | --- |
| 0. Benjamin reads the design | The experiment's pull request: the note, `Form.ts`, `ItemEdit.form.ts` | A rule's place is answered (round four of the note: a codec for each field, and `across`). Left: the pull request merged | done [notes](history/2026-11-29-step-1-kit-move.md) |
| 1. The kit moves | `git mv packages/ui packages/foundation/ui-system/ui`; the workspace globs, the lint profiles, the `@source` lines, the documents | `bun run check`; the app opened once in the browser | done [notes](history/2026-11-29-step-1-kit-move.md) |
| 2. `@inventory/form` | The experiment's `Form.ts` and `Form.screen.tsx` as a package at `packages/foundation/ui-system/form`, under the repository's lint (no React state hook of our own, imports by path); the lint's exception named; the kind `form` added to `Kinds.schema.ts` (module-taxonomy decision 37); `resolve.dedupe` not needed in a workspace package | Its tests; `bun run scratch:graduate effect-tanstack-react-form` | done [notes](history/2026-11-29-step-2-form-package.md) |
| 3. Add person | The smallest form: two boxes in a dialog, a refusal as data | Seen on screen: a bad email on Save, the refusal on its box | done [notes](history/2026-11-29-step-3-add-person.md) |
| 4. Sign-in and sign-up | Four boxes, two modes, Better Auth's failures through the words | Seen on screen in both modes | done [notes](history/2026-11-29-step-4-sign-in.md) |
| 4a. Sign-up refusals on their boxes | The Better Auth driver reads the error code; the form puts "User already exists" on Email and the breached password on Password, marked and focused; "Invalid email or password" stays on the form ([decision](../../decisions/2026-11-29-where-a-sign-up-refusal-about-one-box-is-said.md)) | Its tests; seen on screen | done [notes](history/2026-11-29-step-4a-sign-up-boxes.md) |
| 5. Dimensions and Vendors | The cell popovers; Vendors is the first array of boxes (`mode: "array"`) | Parity tests against `readDimensions` and `readVendors`; seen on screen | done [notes](history/2026-11-29-step-5-cell-popovers.md) |
| 6. The item editor | `ItemEdit.form.ts` into `packages/catalog/web`, over `optimisticWrite`; "Edit again" opens on the refusal's problems; someone else's save keeps its notice | Parity with `readItemForm`, then its deletion with `formOf`; seen on screen, the conflict included | done [notes](history/2026-11-29-step-6-item-editor.md) |
| 6a. "Edit again" keeps only my changes | After someone else's save, a box the person changed keeps what they typed and a box they left alone shows the other person's value ([decision](../../decisions/2026-11-29-what-edit-again-keeps-after-someone-elses-save.md)); the notice's words say so | Its tests; seen on screen with two people | done [notes](history/2026-11-29-step-6a-edit-again-keeps.md) |
| 7. The kit's `form.tsx` | Delete it and react-hook-form; correct `docs/kit.md`'s two stale form entries; write `docs/standards/` a page for forms | `bun run check:full` | done [notes](history/2026-11-29-step-7-kit-form.md) |

## Choices made along the way

- The experiment kept `revision` among the boxes, so the codec's target is the contract's `ItemEdit` as it is.
  Step 6 keeps that unless the editor's state needs the base item apart.
- Not tried in the experiment, so first met in a step: an array of boxes (step 5), a dialog around a form (step
  3), a second person's save (step 6).
- A dialog around a form (step 3): the form is drawn inside the dialog's content, so it opens blank each time the
  dialog opens, and its submit atom is mounted by the dialog, so closing it resets the submit as the old write was
  reset. A submit that calls the API sets the context's write atom and waits for its answer
  (`AtomRegistry.getResult`): the layer's `Atom.fn` has no runtime of the API's of its own.
- The layer's words are handed the cause of a failed submit, not the failure alone (step 3): the app's `sayCause`
  says a defect of a write as one that may have gone through, which a defect handed alone to `sayError` did not.
- Seen twice in the experiment and not explained: after a refused save, "Edit again" and a good Save, the row
  stayed "Saving" (the note's "What was seen on screen"). Step 6 holds the save shown at once with a browser test
  that repeats those clicks.

## What changed, and what was learned

The goal is closed (2026-11-30). The kit is at `packages/foundation/ui-system/ui`; `@inventory/form` is the one form
layer; Add person, sign-in and sign-up, the Dimensions and Vendors popovers and the item editor are forms on it; the
kit's react-hook-form `form.tsx` and its dependency are gone; `docs/standards/forms.md` holds the rules.

Two steps were added on the way, each from something seen on screen and decided by Benjamin: 4a (a sign-up refusal
about one box is said on that box, once the driver read Better Auth's error code) and 6a ("Edit again" after someone
else's save keeps only the boxes the person changed; before, a Save there could store an untouched box over the
other person's value, on main too).

Learned:

- Looking at a form on screen with a second person found a fault no parity test could: the old editor and the new
  agreed, and both were wrong about someone else's save.
- A parity test whose old rule is deleted keeps its verdicts as recorded data, so the sweep still runs.
- Two acceptance boxes were written before the forms were known and could not be true as worded (a path grep over
  dated records; a server refusal on the box of a form no server refuses). Each was reworded by Benjamin's decision,
  not ticked as it stood.
- Left as seen and not mended: after a server refusal pressed with the mouse, focus is on the page's body (the
  button is disabled while it waits); the Vendors popover opens with focus on Close; the breached-password sentence
  on Password was not seen on screen, since the local dev server does not ask the breach service; the dark theme and
  a phone's width were not looked at for any of the five.

## Current blocker

None. The goal is closed.
