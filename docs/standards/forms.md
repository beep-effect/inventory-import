---
type: Standard
title: Forms
description: Declare a form from its schemas, say problems where they belong, and keep the right values when an item save is refused.
tags: [ui, forms, effect]
status: stable
reach: own
---

## FO-1. Each form has a definition in `<Name>.form.ts`

Build the definition on `@inventory/form` with `make` from the context's forms module (made with `makeForms` of
`@inventory/form/Form.runtime`). Give it the schema and
an Effect for the submit. The screen opens the definition with `<form>.useForm(...)` and draws its bound fields.
An independent one-box action, an edit in a cell or a search box can keep its existing atoms.

For a native action with named text inputs, pass the submitted form to a reader built with
`readScalarForm(Fields)` from `@inventory/form/ScalarForm.browser`. Declare the fields for the active step and
redact secrets in their schemas. A managed editor submits its existing typed fields. The
[Change Email decision](../../explorations/ideal-architecture/decisions/2026-12-09-change-email-keeps-native-validation.md)
keeps the current-address confirmation native. The [submission trait](../../.agents/traits/decode-the-active-form-submission.md)
guides this choice. Run `bun run beep laws schema-operations` to check native reads.

Read the definition, the context's `<Context>Forms.runtime.ts` and the screen together. Compare their wiring
with the [item editor](../../packages/catalog/web/src/Items/ItemEdit.form.ts).
[Form layer decision](../../explorations/ideal-architecture/decisions/2026-11-29-forms-tanstack-form-replaces-react-hook-form-a4-in-part.md)

Judged: the reviewer (`.claude/agents/reviewer.md`)

## FO-2. Start with the schema and the field codecs

Declare what the boxes hold and what goes on the wire before wiring the screen. A field codec reads one box
and encodes its value back for display. Put each blank on the typed side as a constructor default. Put a rule
over more than one box in `across`, where it can run on the typed values even if another box is invalid.

Test the same form with an invalid box and a failing `across` rule. Expect both sentences from one
Save. Test what the form opens with and what a valid submission sends. See the
[form layer tests](../../packages/foundation/ui-system/form/test/Form.test.ts).

Judged: the reviewer (`.claude/agents/reviewer.md`)

## FO-3. TanStack owns the boxes

Keep each box in the form. Atoms bridge the submit and expose a read of the store through `formStateOf`
(`@inventory/form/Form.atoms`). An editor
may keep a whole draft for reopening after a refusal. The form layer is the only place that reads the store
through TanStack's React hook.

Read the form and its neighbouring atoms for per-box state. Run lint for the owning package and
`@inventory/form`. The atoms lint restricts direct store imports and TanStack's store hooks. The one exception,
`Form.component.tsx`, is an `overrides` entry of `@inventory/form`'s `.oxlintrc.json`, not a comment on the import.

Judged: the reviewer (`.claude/agents/reviewer.md`)

## FO-4. A parity test comes before deletion

Before deleting a rule the form used, prove the new codec reads the same typed values to the same payload or
says the same problems, sentence for sentence. If the codec also replaces the way an editor opens, compare
the boxes it produces for the same stored records.

Run the parity test with both implementations present before removing the old rule. Keep the cases
and their verdicts after the removal. See the [item editor cutover](../../goals/forms/history/2026-11-29-step-6-item-editor.md)
and the [popover cutover](../../goals/forms/history/2026-11-29-step-5-cell-popovers.md).

Judged: the reviewer (`.claude/agents/reviewer.md`)

## FO-5. The context supplies the words

Pass the context's words to `makeForms` once in its forms module. Give the layer the words for a failed cause
and the sentences for issues in a refused request. Keep `sayError` and `sayCause` on the context side.

`git grep -nE '@inventory/client/(SayError|Toast)' -- packages/foundation/ui-system/form/src`
gives no hits. Follow the words from
[the catalog forms module](../../packages/catalog/web/src/Catalog/CatalogForms.runtime.ts) into the form definition and
check the sentence shown for a refused request.

Judged: the reviewer (`.claude/agents/reviewer.md`)

## FO-6. Mark every problem on Save and focus the first marked box

The first Save shows every problem at once. After Save the form checks the boxes as the person types. When
the form or the server refuses a Save, focus goes to the first marked box in screen order. A refusal said of
the whole form alone moves no focus.

Make two boxes invalid, press Save and type without clicking. Both problems appear, the typing
lands in the first box, and correcting it clears its mark while the other stays. Repeat with a server refusal
that names a box. [When a box shows its problem](../../decisions/2026-11-29-when-a-form-field-shows-its-problem.md)
· [Where focus goes](../../decisions/2026-11-29-where-focus-goes-when-a-form-refuses-a-save.md)

Judged: on screen, by the `qa` agent (`.claude/agents/qa.md`)

## FO-7. A refusal about a box is said on that box

Use the request's issue paths or the form's typed refusal mapping for problems that belong to drawn boxes.
Use `FormProblem` for a refusal of the whole form or an issue whose box is absent. A duplicate sign-up email
belongs on Email, a breached password on Password, and “Invalid email or password” belongs on the form.

Exercise a refusal of a drawn box, an issue with no drawn box and a refusal of the whole form. Read
where each sentence appears. [Sign-up refusals](../../decisions/2026-11-29-where-a-sign-up-refusal-about-one-box-is-said.md)

Judged: on screen, by the `qa` agent (`.claude/agents/qa.md`)

## FO-8. Edit again keeps the draft and respects someone else's save

After a refused item save, Edit again reopens on exactly what the person typed, with each refused box marked.
After someone else saves first, reopen on their latest revision and keep the conflict notice above the form.
Compare each box with what this editor originally opened on. A changed box keeps the exact typed value,
including when both people changed it. An untouched box takes the latest saved value. If another conflict
occurs, use the latest values from the previous retry as the comparison point.

Refuse one box on Save and check that Edit again restores the draft and marks and focuses that box.
Then use two sessions to save first in the other session. Check that Edit again keeps the typed values only
in changed boxes, shows the notice, and sends the merged values and the latest revision on Save.
[Refused save](../../decisions/2026-11-29-what-edit-again-opens-after-a-refused-save.md)
· [Someone else's save](../../decisions/2026-11-29-what-edit-again-keeps-after-someone-elses-save.md)

Judged: on screen, by the `qa` agent (`.claude/agents/qa.md`)
