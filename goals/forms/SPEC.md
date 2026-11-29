---
type: Goal
title: The five forms on TanStack Form, through one Effect layer
description: Move the kit under packages/foundation/ui-system, graduate the form layer into @inventory/form, and move the five real forms onto it.
status: active
from: explorations/ideal-architecture
---

# Forms

## Objective

Every real form of the app is declared from schemas and drawn with `@tanstack/react-form` through one layer,
`@inventory/form`: the schema of what its boxes hold, the codec that reads them into what is sent, and the submit
as an Effect. Asked for by Benjamin on 2026-11-29; the design was tried in
[the experiment](../../scratchpad/experiments/effect-tanstack-react-form/NOTE.md), whose note holds what was found
and what was seen on screen.

## Non-goals

The four one-box actions (create organization, the assistant's prompt, the file upload, the sheet chooser), the
five edits in a cell and the three search boxes stay on their atoms. TanStack Form version 2 is not adopted while
it is an alpha. `@inventory/review` does not move. No rule of an import changes, and no stored data changes.

## Constraints

- The layer never imports `sayError`: a context's web package builds its forms from `makeForms`, handed the words
  once. `@inventory/form` is of the ui-system family and is the one package the atoms lint lets `@tanstack/store`
  into.
- A form's rule is deleted only when a test holds its codec equal to it on the same typed values, sentence for
  sentence.
- A box shows its problem on Save, every problem at once, then as the person types. A refusal from the server is
  put on its box; one with no box on screen is said of the form.
- One pull request for each step, each from `main`, each seen on screen where a person sees the change.

## Acceptance

- [ ] `packages/ui` is at `packages/foundation/ui-system/ui`, its manifest still family `ui-system`, and
  `bun run check` passes with no path naming the old folder (`git grep -n "packages/ui\b"` gives none outside
  history files).
- [ ] `@inventory/form` is at `packages/foundation/ui-system/form` with the experiment's tests as its own;
  `bun run check` passes with `@tanstack/store` refused everywhere else; the experiment is ended with
  `bun run scratch:graduate`.
- [ ] Add person, sign-in and sign-up, the Dimensions and Vendors popovers and the item editor each use
  `<form>.useForm(...)`; none holds a box in an atom of its own (`git grep` of the old atoms gives none).
- [ ] Each of the five is seen in the headless browser: a bad box marked on Save and cleared as it is typed, and a
  refusal from the server on its box. What was typed and read is written in the plan.
- [ ] "Edit again" after a refused save of an item opens the editor on what was typed, each refused box marked.
- [ ] `readItemForm`, `formOf`, `readDimensions`' and `readVendors`' form halves, and the kit's react-hook-form
  `form.tsx` with its dependency, are gone, each after its parity test passed.
- [ ] `bun run check:full` passes on the last pull request.

## Decisions

[TanStack Form replaces react-hook-form](../../explorations/ideal-architecture/decisions/2026-11-29-forms-tanstack-form-replaces-react-hook-form-a4-in-part.md),
[the kit moves](../../explorations/ideal-architecture/decisions/2026-11-29-the-kit-moves-to-packages-foundation-ui-system.md)
and [a kind for a form](../../explorations/module-taxonomy/decisions/2026-11-29-decision-37-a-kind-for-a-form.md).
The rounds of the experiment are in [its note](../../scratchpad/experiments/effect-tanstack-react-form/NOTE.md).
The two the person feels are in the root `decisions/`:
[when a box shows its problem](../../decisions/2026-11-29-when-a-form-field-shows-its-problem.md) and
[what "Edit again" opens](../../decisions/2026-11-29-what-edit-again-opens-after-a-refused-save.md).
