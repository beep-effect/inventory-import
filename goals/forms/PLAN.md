---
type: Plan
title: Forms plan
description: The steps that move the kit, graduate the form layer and move the five forms, with what each must show.
from: explorations/ideal-architecture
---

# Forms plan

[Specification and acceptance checks](SPEC.md) ·
[The experiment's note](../../scratchpad/experiments/effect-tanstack-react-form/NOTE.md)

| Step | What | Finish and record | Status |
| --- | --- | --- | --- |
| 0. Benjamin reads the design | The experiment's pull request: the note, `Form.ts`, `ItemEdit.form.ts` | A rule's place is answered (round four of the note: a codec for each field, and `across`). Pull request 168 merged, 2026-11-29 | Done |
| 1. The kit moves | `git mv packages/ui packages/foundation/ui-system/ui`; the workspace globs, the lint profiles, the `@source` lines, the documents | `bun run check`; the app opened once in the browser | Done: `forms/step-1-kit-move`. The tooling tests whose fixtures use `packages/ui` as a made-up path under `packages/*` keep it (`Boundaries`, `ConfigSync`, `Strict`) |
| 2. `@inventory/form` | The experiment's `Form.ts` and `Form.screen.tsx` as a package at `packages/foundation/ui-system/form`, under the repository's lint (no React state hook of our own, imports by path); the lint's exception named; the kind `form` added to `Kinds.schema.ts` (module-taxonomy decision 37); `resolve.dedupe` not needed in a workspace package | Its tests; `bun run scratch:graduate effect-tanstack-react-form` | Open |
| 3. Add person | The smallest form: two boxes in a dialog, a refusal as data | Seen on screen: a bad email on Save, the refusal on its box | Open |
| 4. Sign-in and sign-up | Four boxes, two modes, Better Auth's failures through the words | Seen on screen in both modes | Open |
| 5. Dimensions and Vendors | The cell popovers; Vendors is the first array of boxes (`mode: "array"`) | Parity tests against `readDimensions` and `readVendors`; seen on screen | Open |
| 6. The item editor | `ItemEdit.form.ts` into `packages/catalog/web`, over `optimisticWrite`; "Edit again" opens on the refusal's problems; someone else's save keeps its notice | Parity with `readItemForm`, then its deletion with `formOf`; seen on screen, the conflict included | Open |
| 7. The kit's `form.tsx` | Delete it and react-hook-form; correct `docs/kit.md`'s two stale form entries; write `docs/standards/` a page for forms | `bun run check:full` | Open |

## Current blocker

Step 0 is done: the experiment's pull request (168) merged on 2026-11-29, and so did pull request 156, which step 1
waited for.

## Choices made along the way

- The experiment kept `revision` among the boxes, so the codec's target is the contract's `ItemEdit` as it is.
  Step 6 keeps that unless the editor's state needs the base item apart.
- Not tried in the experiment, so first met in a step: an array of boxes (step 5), a dialog around a form (step
  3), a second person's save (step 6).
- Seen twice in the experiment and not explained: after a refused save, "Edit again" and a good Save, the row
  stayed "Saving" (the note's "What was seen on screen"). Step 6 holds the save shown at once with a browser test
  that repeats those clicks.
