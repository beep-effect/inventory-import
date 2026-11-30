---
type: History
title: "Step 2: @inventory/form"
description: What step 2 of the forms plan did, the names it chose, where the experiment's files are now and what was left for step 6.
from: goals/forms
---

# Step 2, 2026-11-29

Done on branch `forms/step-2-form-package`, cut from main at 55026b45.

## What moved

- `scratchpad/experiments/effect-tanstack-react-form/Form.ts` is `packages/foundation/ui-system/form/src/Form.ts`,
  exported as `@inventory/form/Form`.
- `Form.screen.tsx` is `src/FormHook.component.tsx`, exported as `@inventory/form/FormHook`. A library holds
  `component` and not `screen`, and the file is TanStack's `createFormHook` bound to the kit's fields.
- The package is private, of the `ui-system` family, layer `library`, exports by path with no barrel. Its identity
  composer is `src/internal/identity.ts`.
- The experiment's note is [the experiment](2026-11-29-the-experiment.md), so the plan's and the specification's
  links still resolve. The experiment ended with `bun run scratch:graduate`. `@tanstack/react-form` left the
  scratchpad's `package.json`, and the scratchpad's `bun.lock` went with it, since no experiment adds a library now.

## The experiment's other files, for step 6

At main f9cc7787 (`git rev-parse origin/main` when the experiment graduated), read back with
`git show f9cc7787:<path>`:

- `scratchpad/experiments/effect-tanstack-react-form/ItemEdit.form.ts`: the item editor's codecs and `itemAcross`.
- `scratchpad/experiments/effect-tanstack-react-form/ItemEditor.atoms.ts`
- `scratchpad/experiments/effect-tanstack-react-form/ItemEditor.screen.tsx`
- `scratchpad/experiments/effect-tanstack-react-form/ItemEdit.test.ts`: the 14 tests, the two parity tests among them.
- `scratchpad/experiments/effect-tanstack-react-form/web.main.tsx`, `index.html`, `screen.css`: the screen's frame.

## Under the repository's lint

The experiment's code was written apart from the laws on how code is written. Brought under them:

- The submit has no Promise. `onSubmit` hands the submit atom what was typed and the form. The atom's Effect puts a
  refusal back on that form itself (`Submission`), so a screen reads `waiting` from the atom. `SubmitButton` takes it
  as `waiting`, since TanStack's own `isSubmitting` now ends as the atom starts.
- A refusal reads no cause by squashing it. A failure is read with `Cause.findErrorOption`. A defect is said in the
  app's words, which are handed the defect itself, and an interrupt says nothing.
- A refused tag is found with `Match.tags`, never by reading `_tag`.
- The form's error map is written through a method signature (`ErrorsHolder.setErrorMap`), not an assertion.
- `formState`'s family of atoms is keyed by the form, by reference (`Equal.byReferenceUnsafe`): TanStack's form
  hashes by its fields otherwise, so two forms holding the same values would share one atom.
- `React.useId` passes the atoms lint, which allows it. TanStack Form's `useSelector` was not refused, since
  `@tanstack/react-form` re-exports it from `@tanstack/react-store` under its own name. The atoms lint
  (`.oxlintrc.atoms.jsonc`) now refuses `useSelector` and `useStore` from `@tanstack/react-form`. It names
  `FormHook.component.tsx` as the one exception, which says so on its one import.

## The kind `form`

`Kinds.schema.ts` has the kind `form` (module-taxonomy decision 37): one form, held by `web`, imported by a screen.
`docs/architecture.md` counts 62 kinds and lists `form` as held by web with no file yet.

## Tests

The package has 22 tests on a fixture of its own (`test/fixtures/Supplier.form.ts`, a supplier with a name, a lead
time, a closed date and the rule across `active` and `closedOn`). Twelve of the experiment's 14 come over whole. The
layer's half of two more (3 and 4) comes over too, and seven are new:

| Test | From the experiment's |
| --- | --- |
| fills every blank from the constructor defaults | 1 |
| leaving a field with no blank out does not compile | 2 |
| says every problem at once, the rule across two fields with the fields' own | 3, the layer's half |
| says a rule across two fields when each field reads on its own | 3, the layer's half |
| reads boxes with nothing wrong into the record that is sent | 4, the layer's half |
| shows nothing while filled in, every problem on Save, then follows what is typed | 5 |
| hands the submit the decoded record | 6 |
| puts a failure the definition mapped on the box it named | 7 |
| says the server's issue of the form when its box is not on screen | 8 |
| says any other failure in the app's words | 9 |
| clears a refusal's sentence when the box is corrected | 10 |
| reads the server's own issues by path | 11 |
| says a defect of the form, handing the words the defect itself | 12 |
| runs the submit as an atom that keeps its typed failure | 13 |
| mirrors the form's store | 14 |
| the validator as a Standard Schema: the record, every issue, a value of another shape | new (3 tests) |
| `boxPath`, and `problemsOf` with `hasProblems` | new (2 tests) |
| says nothing of an interrupt | new |
| opens a form on a refusal, cleared when the box is corrected (`put` with `onServer`) | new |

`test/Encoded.types.test.ts` is generated (`bun run beep laws encoded --write`) and holds `Problems` and `Unreadable`
to their written-out `Encoded`.

Left for step 6, with the item editor's form: 3 and 4's parity with `readItemForm`, sentence for sentence and the
same edit encoded, and the item's own sentences.

## Not done

Not seen on screen: no screen uses the package yet, and no dev server was started. Step 3 is the first screen.
