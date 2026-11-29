---
status: open
started: 2026-11-29
template: screen
libraries: 
---

# effect-tanstack-react-form

What is the smallest layer that joins `@tanstack/react-form` to Effect 4 (Schema, an Effect for the submit, atoms)
so that a form here is declared from one schema, and what of Lucas Barake's `make-form-options.ts` (Effect 3) does
it still need?

Asked by Benjamin, 2026-11-29, before any screen moves to TanStack Form. `index.ts` is the start he left: the old
file's `Paths` type.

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

This replaces decision A4 of `explorations/ideal-architecture/DECISIONS.md` for react-hook-form, recorded there.
