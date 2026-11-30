---
type: History
title: "The experiment: effect-tanstack-react-form"
description: The note of the scratchpad experiment the form layer came from, its rounds and what each found, kept when the experiment graduated at step 2.
from: goals/forms
---

# effect-tanstack-react-form

The note of `scratchpad/experiments/effect-tanstack-react-form`, moved here word for word when the experiment graduated
(step 2, [notes](2026-11-29-step-2-form-package.md)). `Form.ts` is now `packages/foundation/ui-system/form/src/Form.ts`
and `Form.screen.tsx` is `packages/foundation/ui-system/form/src/FormHook.component.tsx`; every other file it names
is in history at f9cc7787 (`git show f9cc7787:scratchpad/experiments/effect-tanstack-react-form/<file>`).

What is the smallest layer that joins `@tanstack/react-form` to Effect 4 (Schema, an Effect for the submit, atoms)
so that a form here is declared from one schema, and what of Lucas Barake's `make-form-options.ts` (Effect 3) does
it still need?

Asked by Benjamin, 2026-11-29, before any screen moves to TanStack Form.

## What is here

- `Form.ts`: the layer, with no React in it. `makeForms(words).make({ schema, across, submit, refused })` gives a
  form's definition: `blank` (the fields it opens with), `read` (what was typed into what is sent, or every
  problem), `options` (TanStack's, with the house rule for when a box shows its problem), `validator` (the codec's
  problems and `across`'s as one Standard Schema), `submit` (an `Atom.fn`), `onSubmit`, `refusal` (a failure as
  `Problems`) and `put`. `fieldCodec(to)({ read, show })` makes one field's codec from a reader of typed text;
  `across<Values>()(path, problem)` is a rule over two fields. `formState(form)` is a form's state as an atom.
- `Form.screen.tsx`: the React half. `createFormHook` bound to the kit's fields (`TextField`, `LongTextField`,
  `ChoiceField`, `SwitchField`, `FormProblem`, `SubmitButton`), and `useForm`, which opens a defined form on a
  screen.
- `ItemEdit.form.ts`: the item editor declared from schemas. A codec for each field (`NameField`, `CostField`,
  `QuantityField`, ...) built on the import's own readers; `ItemFields` holds the eleven with their blanks;
  `ItemEditForm` reads them into the contract's `ItemEdit`; `itemAcross` holds the one rule over two fields.
- `ItemEditor.atoms.ts`, `ItemEditor.screen.tsx`: one stored item, a server that refuses three ways, and the form
  on screen with the save shown at once and "Edit again".
- `ItemEdit.test.ts`: 14 tests, on Node.

## What was found by building

1. **The old file is gone in full.** `validateWithSchema`, the `Paths` type and the `Match` over three validator
   keys have no successor. `S.toStandardSchemaV1(schema)` goes into `validators.onDynamic` with no cast: the
   mismatch others cast around does not show when the form's values are the codec's encoded side.
2. **A schema says a rule across two boxes only after every box passes.** With a codec in each field, "a
   discontinued item cannot be active" stayed silent while the cost was wrong. The first build answered with a
   struct of plain boxes and one whole-form check for each rule. Round four replaced that: each field keeps its
   codec, a rule over two fields is an `across` entry read from the typed values, and the layer runs both and joins
   their problems in one hand-built Standard Schema, so all are said at once, as `readItemForm` says them. The test
   holds the two equal: the same six sentences for the same bad form, and the same edit on the wire for a good one.
3. **The codec's other direction replaces `formOf`.** Encoding a stored `ItemEdit` through `ItemEditForm` gives its
   boxes ("12.50" comes back "12.5"), which is the forty lines of `ItemEditor.state.ts` that open a form.
4. **TanStack types each slot's errors from that slot's validator**, so `setErrorMap({ onSubmit: ... })` refuses a
   refusal. The layer writes past that type in one place (`putProblems`). The route TanStack documents, doing the
   write inside `validators.onSubmitAsync` and returning `{ form, fields }`, keeps the type and was not taken: it
   makes the save a validation, and it cannot mark a form that is only now opening.
5. **`setErrorMap` puts a problem only on a box the form has drawn**, and drops the rest without a word. The layer
   says a problem with no box of the form (`shownOn`); a test holds it.
6. **A form opened on a refusal** gets its marks from the form's `onMount` listener, under `onServer`. The boxes are
   registered by then, and TanStack clears the mark as the box is corrected, before the next Save.
7. **`isDirty` is against what the form opened with**, so a form opened by "Edit again" reads "Nothing changed"
   though it differs from what is stored. A screen that wants "differs from stored" compares the values itself.
8. **The submit's Effect may ask for the registry** (`AtomRegistry`), which is how the save shown at once writes
   the row, closes the editor and forks the server's answer. Its failure type is then written by hand on `submit`:
   the Effect itself never fails, and `refused` is typed from it.
9. **Two copies of React.** `bun add --cwd scratchpad @tanstack/react-form` installs `react`, `react-dom` and
   `scheduler` under `scratchpad/node_modules` for the peer dependency, and the page fails with "Invalid hook
   call". Deleting those three folders after an install mends it here; `resolve.dedupe` in the scratchpad's Vite
   file would mend it for good, and a package of the workspace does not have the problem.
10. **A generic `useForm`** keeps TanStack's field paths: `itemForm.useForm({ initial })` returns a form whose
    `<form.AppField name="...">` is checked against the fields.
11. **What a form opens with is typed from the schema.** `Opening<Schema>` asks for every field that has no blank
    of its own and leaves the rest optional; a test holds that leaving out `name` does not compile.

## What was seen on screen

Headless browser, `bun run scratch:serve experiments/effect-tanstack-react-form`, 2026-11-29.

- Edit item: eleven boxes open on the stored item. Typed "abc" in Unit cost, cleared Quantity on hand, typed
  2026-03-04 in Discontinued on: no box was marked, and the line under the form read "Changed, not saved" (read
  from the atom over TanStack's store).
- Save item: three problems at once, on Unit cost, Quantity on hand and Active ("A discontinued item cannot be
  active..."). The stored item was unchanged.
- Typed 12.50 in Unit cost: its problem went as it was typed; the other two stayed. Corrected those: none left.
- Name "Taken", Save item: the form closed, then "Taken was not saved. 1 box needs a change." with the stored item
  as before. Edit again: the form opened on what was typed (Quantity on hand 8), Name marked "Taken is another
  item's name. Give this one its own." Typing a new name cleared it before any Save.
- Description "a < b", Save item: the row read Pine Foam Insert, Unit cost 12.5, Quantity on hand 8, "Saving";
  then not saved. Edit again: Description marked "Description holds an angle bracket. Take it out."
- Quantity on hand 200000, Save item: "It may not have gone through. Reload the page..." in the alert, and above
  the boxes ("Not saved") after Edit again.
- Quantity on hand 9, Save item: the row read 9, "Foam insert, pine", revision 4, "Stored".

Seen again after round four's rework (a codec for each field, `across`, `useForm`), same day: "abc" in Unit cost,
Quantity on hand cleared, 2026-03-04 in Discontinued on: nothing marked before Save; Save item marked all three at
once, Active with "A discontinued item cannot be active. Switch Active off, or clear the discontinued date."; 12.50
and 8 typed, those two marks went and Active's stayed. Name "Taken", Save, "Edit again": Name marked "Taken is
another item's name. Give this one its own.", Quantity on hand 8, "Nothing changed". Name "Pine Foam Insert", Save
item: revision 4, "Stored". Three saves in a row: revisions 4, 5, 6. Description, the 200000 quantity and the
`BadRequest` path were not typed again after the rework; tests hold them.

**Seen twice and not explained:** after a refused save, "Edit again" and a good Save, the row read the new name,
revision 3 and "Saving" for four seconds, with no notice: the forked save neither finished nor failed. Twenty-two
replays of the same clicks afterwards, on a warm and on a freshly started server, all reached "Stored". The fork
runs on the registry's scheduler, which `@effect/atom-react` hands to React's `scheduler` at low priority; that is
a guess, not a finding. The goal's first form with a save shown at once must hold this with a browser test.

Not seen: a second person's save in between (the notice above the form), a form with an array of boxes (vendors),
the kit's dialog around the form, the dark theme.

## Left open, Benjamin's

- **A rule's place** was answered in round four (a codec for each field, `across` for a rule over two) and built.
- **The save that stayed "Saving"**, above: not reproduced, not explained.
- **`formState` for more than one form.** It is keyed by the form, so two open forms have two atoms; nothing names
  "the item editor's form" from outside React. No screen needs that yet.

## What was found before building

- TanStack Form 1.33.6 takes a Standard Schema in any validator slot and sends each issue to its field's path
  (`items[0].name`); `Schema.toStandardSchemaV1` is in effect 4.1.7. The old `validateWithSchema` and `Paths` are
  not needed: `DeepKeys` gives the paths.
- A check on the whole struct (`Schema.makeFilter`) can report against one path, so a rule across fields stays in
  the schema.
- No React library joins the two. effect-app's OmegaForm does for Vue; `@lucas-barake/effect-form` left TanStack
  Form for atoms of its own; Effect's `SCHEMA.md` decodes again at submit and keeps the value in a ref.
- Open, and what this experiment is for: the decoded value at submit (version 1 never hands it over), the submit
  as an Effect, a typed failure put back on its field, the form's state read from an atom, the type of
  `toStandardSchemaV1` against TanStack's generics (others cast).

## Decisions

Benjamin chose; the agent recommended the same each time.

### Round one, 2026-11-29

- **Who owns a form's state.** React owns, atoms bridge: `createFormHook` owns the `FormApi`, so field components,
  `withForm` and the devtools work as documented. Atoms meet it at two seams: the submit runs as an `Atom.fn`, and
  a readable atom mirrors `form.store`. The atoms lint gets one named exception, for the integration module only.
  Not chosen: an atom owning a `form-core` `FormApi`; building both; plain `useForm` with no bridge.
- **Which version.** 1.33.6, stable. The layer's submit decodes once more and hands the handler the decoded value
  and the typed values, in one place, so version 2's `validatorOutputs` changes that place only. Not chosen:
  `2.0.0-alpha.3`; version 1 with a probe of version 2.
- **Which screens move.** The five real forms: sign-in and sign-up, Add person, the item editor, and the
  Dimensions and Vendors popovers. The four one-box actions, the five edits in a cell and the three search boxes
  stay on their atoms.
- **What the experiment is proved on.** A copy of the item editor's eleven fields, on screen (the `screen`
  template): text, a count, money in whole cents, dates, two switches, a write shown at once and a refusal from
  the server. Seen in the headless browser.

### Round two, 2026-11-29

- **The shape.** A form definition value, one for each form, in a `*.form.ts` beside its atoms:
  `Form.make({ schema, submit })`. The schema is a `Codec<Payload, FormValues>`; `submit` gets the decoded value
  and the typed values and returns an Effect. The definition carries the submit as an atom (`waiting`, the typed
  `Cause`) and the form's state as an atom; the screen calls `itemForm.use({ initial })` and renders. Not chosen:
  an options factory spread into `useAppForm` (the old shape); fields and labels declared in the definition, with
  the screen derived.
- **Where the item editor's rule lives.** In the codec. Its transformations call the readers `readItemForm` calls
  (`readUnitCost`, `readCount`, `readDate`) and say the same sentences; a test holds the two equal on the same
  typed values. `readItemForm` is deleted at the migration, not here. Not chosen: keeping the rule and letting the
  layer take a plain function; a codec written without the import's readers.
- **When a box shows its problem.** On Save, every problem at once, as today; after that, as the person types
  (`revalidateLogic`). The house default; not an option each form sets. Not chosen: on leaving a box; on Save
  only; each form chooses.
- **A refusal from the server.** A `BadRequestProblem`'s paths go on their boxes without a line written. Any other
  tagged failure is the form's own message through `sayError`, unless the definition maps that tag to a field
  path the compiler checks. A path that matches no box becomes the form's message. Not chosen: every tag mapped by
  hand; everything as one message.

### Round three, 2026-11-29

- **Where it lives afterwards.** A new package, `@inventory/form`, of the ui-system family, at
  `packages/foundation/ui-system/form` beside the kit once the kit has moved to `packages/foundation/ui-system/ui`
  (its own pull request, the first step of `goals/forms`; `@inventory/review` stays where it is): `Form.make`, the bridge atoms, the form contexts and the bound field components. It never
  imports `sayError`: a context's web package builds its forms from a factory handed the words once. It is the one
  place the lint lets TanStack's store in. So the experiment keeps the words injected. Not chosen: the engine in
  `@inventory/client` and the fields in `@inventory/ui`; all of it in `@inventory/ui`; deciding later.
- **"Edit again" after a refused save.** The save stays optimistic and the toast stays. "Edit again" opens the
  editor on what the person typed with each refused box already marked with its reason; someone else's save keeps
  its notice above the form. Not chosen: as today, no marks; waiting for the server with the dialog open.
- **What a form opens with.** Each box's blank is a constructor default on the schema of the typed values (SF-5),
  so a form for a new record opens with nothing passed; an edit passes what differs, checked against the typed
  side: `itemForm.use({ initial: formOf(item) })`. Not chosen: every value written out; the stored record passed
  and encoded.
- **Afterwards.** A pull request with the experiment and this note, the design and what was seen on screen, and a
  draft of `goals/forms` (the package, the five forms smallest first, then the kit's react-hook-form `form.tsx`
  removed). No real screen changes before Benjamin has read it.

### Round four, 2026-11-29, after the first build

- **Where one box's rule lives.** A codec for each field (`CountField`, `CostField`, `DateField`, a wrapper for a
  box that may be empty), read once and shared between forms; a rule over two fields in `across`, a schema of the
  typed values. The layer runs both and says every problem at once. This replaces finding 2's shape (every rule a
  check of the whole form, each box read twice). Not chosen: whole-form checks, as first built; a codec for each
  field with the rule across fields said second.
- **The file.** `<Name>.form.ts` is a new kind, `form`: decision 37 of `explorations/module-taxonomy`. Not chosen:
  the form split over `.state.ts` and `.atoms.ts`; the form inside `.atoms.ts`.
- **When the kit moves.** After pull request 156, which rewrites 52 files under `packages/foundation/ui-system/ui`. Not chosen: now,
  with 156 merging main; the form package first and the kit later.
- **The words.** Field in code, as TanStack and the kit say it (`TextField`, `SwitchField`, `FieldProblem`); box
  in what a person reads and in comments. `use` becomes `useForm`: the hooks lint refuses a hook called in a
  function named `use`. Not chosen: box everywhere; values and controls.

This replaces decision A4 of `explorations/ideal-architecture/DECISIONS.md` for react-hook-form, recorded in
`explorations/ideal-architecture/decisions/2026-11-29-forms-tanstack-form-replaces-react-hook-form-a4-in-part.md`.
