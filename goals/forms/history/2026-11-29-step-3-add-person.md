---
type: History
title: "Step 3: Add person"
description: What step 3 of the forms plan did, the names it chose, the parity it holds, what the layer gained and what changed for the person.
from: goals/forms
---

# Step 3, 2026-11-29

Done on branch `forms/step-3-add-person`, on top of step 2's package.

## What was built

- `packages/access/web/src/internal/forms.ts`: `accessForms`, the `make` of every access form, from `makeForms`. It
  is handed the app's words (`sayCause`) and a reader of a refused request's issues (`requestIssues`): a
  `BadRequestProblem` issue under `payload` goes on its box, any other on the form, each said in `sayError`'s
  sentence for that issue, never in the server's schema text. Step 4 makes its forms from it too.
- `packages/access/web/src/AddPerson.form.ts` (kind `form`, exported as `@inventory/access-web/AddPerson`):
  - `AddPersonFields`, the boxes: `email` blank, `role` "editor" by a constructor default;
  - `EmailField`, a codec of the email box: blank is "Give the email the person signed up with."; one the
    contract's `EmailToFind` refuses is "Email was not accepted. Check it and try again."; the role's refusal is
    "Choose a role: viewer, editor or admin." (`emailMissing`, `emailRefused`, `roleRefused`);
  - `AddPersonForm`, the boxes decoded to the contract's `AddPerson`;
  - `add`, the submit as an Effect: it sets the context's write atom (`sendAdd`) and waits for its answer, toasts
    "<name> added as <role>" and closes the dialog (`addOpen`);
  - `addPersonForm`, with `refused` putting an `AddPersonProblem` on the email box as its problem and its to-do.
- `packages/access/web/src/People.screen.tsx`: `AddPersonDialog` around `AddPersonFields`, drawn with `useForm`,
  `AppField`, `TextField`, `ChoiceField`, `FormProblem` ("Not added") and `SubmitButton` with `waiting`. The box
  atoms `addEmail` and `addRole` and the old write are gone; `git grep -n -E "addEmail|addRole"` gives none.
- The layer (`packages/foundation/ui-system/form`):
  - `TextField` takes `type`, `autoComplete` and `required`;
  - `ChoiceField` takes `labelOf`, and says a problem put on it under it;
  - the four bound fields are exported;
  - `Words.say` is handed the cause of a failed submit, not the failure alone, so the app says a defect of a write
    as one that may have gone through (`failureOf`).

## Parity

The old dialog checked the boxes with the contract: `S.decodeEffect(AddPersonCommand)` before the write.
`packages/access/web/test/AddPerson.form.test.ts` holds the form's `read` equal to
`S.decodeUnknownResult(AddPerson)` on eleven pairs of boxes (four accepted: a trimmed, upper-case email; the longest
the contract takes, 254 characters; each role), and on a pair the contract refuses in both boxes, which the form
marks in both. Then the old rule was deleted. The server keeps its own check. The sentences are held too: the
contract's missing-key message of each box is the form's, and `sayError`'s sentence for a refused `payload.email`
is `emailRefused`.

The refusal mapping has a test for each: `noAccount` and `alreadyMember` on the email box; a `BadRequestProblem` on
`payload.email` or `payload.role` on that box and on `params.memberId` on the form; one with no issues, `Forbidden`
and `NotSentElsewhere` on the form in the app's words; a defect as "It may not have gone through. …"; an interrupt as
nothing. Three tests save through the typed client over a stand-in `HttpClient`: a bad email is marked and nothing
is sent; `noAccount` lands on the email box, the dialog stays open, and the mark goes as the box is typed in; a good
add sends the email trimmed and lower-cased and closes the dialog.

## After the merge of main: the reference of a failure on our side

Main gave a failure on our side a reference, drawn under its sentence (`ReferenceLine`, `docs/standards/errors.md`),
and the old dialog's alert drew it. The merge kept the form for the dialog and every other change of main's to
`People.screen.tsx` (the reference under "The people could not be loaded"). So that the form loses nothing:

- The layer says the form as a whole with `FormSentence` (`Form.ts`): the sentence and `reference: Option<string>`.
  `Problems.form` holds one; `plainSentence` makes one with none, for a refusal, a schema's issue of no box and the
  stray sentences of boxes not on screen.
- `Words.say` gives the sentence with its reference (`FormSentence.Encoded`); the access forms hand it
  `sayCause({ fields: {} })` as it is.
- `FormProblem` draws the reference with the app's `ReferenceLine` from `@inventory/ui`, which the layer already
  depends on; it is exported, as the fields are.
- A box shows its sentence only: what is put on a box is a refusal (a mapped tag, or a request's issue by path),
  and main gives a refusal no reference ("only the 'on our side' sentence carries one").
- `sayRequestIssue` (`packages/client/src/SayError.rules.ts`) is the sentence of one issue of a refused request,
  taken out of `requestProblems` unchanged. The access forms say each box with it and say the refusal itself once
  with `sayError`: since main, `sayError` writes each failure it says to the app's log, and saying a made-up
  `BadRequestProblem` for each box would have written one line per box and none for the refusal.

Tests: in the form package, a failure on our side is put on the form with its reference and a refusal without one
(`Form.test.ts`), and `FormProblem` draws the reference on a line of its own, a refusal alone and nothing for none
(`FormHook.test.ts`). In `AddPerson.form.test.ts`, a 500 carrying `x-reference` is said with that reference and a
`Forbidden` with none; a Save the endpoint answers with that 500 keeps the dialog open with the reference on the
form; a refused request naming two boxes is one line of the app's log.

## Focus on a refused save

Benjamin chose the first marked box ([decision](../../../decisions/2026-11-29-where-focus-goes-when-a-form-refuses-a-save.md)),
built once in `FormHook.component.tsx`, so every form on the layer gets it with no line of its own:

- Each bound box (`TextField`, `LongTextField`, `ChoiceField`, `SwitchField`) has a ref, `boxRef`, that keeps
  against its TanStack form how to find the form's first box marked `aria-invalid="true"`: a `querySelector` on the
  `<form>` element the box is drawn in (`HTMLInputElement.form`, and the select's, the text area's, the switch
  button's), so in document order. The layer reaches the element from its boxes, not from the submit event, so it
  does not matter who writes the `<form>`'s submit; and a box in an array (`vendors[1].unit_cost`) is found the same
  way, by its mark, not its path. The ref is one function for each form, held by an atom keyed by the form
  (`boxRefOf`, read with `useAtomValue`), since the refs law refuses a ref made on each draw.
- `focusFirstMarked(form)` flushes React's render first (`flushSync`), so the marks TanStack's store just took are
  drawn, then focuses. A problem said only of the form marks no box, and nothing moves.
- `useForm` hands TanStack `saving(send)`: the definition's submit, `onSubmitInvalid` focusing for the form's own
  check, and the form the submit puts a server's refusal on wrapped (`focusingOnRefusal`), so focus follows the
  refusal once it is put. `saving` is on the made form so a test hands it a `FormApi`.
- Focus stays inside the form's own element, so a dialog's or a popover's focus scope keeps it.

Tests: `FormHook.test.ts` on a form drawn lead time first and name second, the schema's order reversed: the form's
own check focuses the lead time; a server refusal of the name focuses the name; a refusal said of the form focuses
nothing; a Save that goes through moves nothing; each after React's flush. `AddPerson.form.test.ts`: a bad email and
an email nobody signed up with each focus Email. Node has no document, so where a form is drawn is a stand-in there
that reads TanStack's marks; the document order of a real page and Radix's focus scope are not proven by a test.

The other two answers of that round need no code: Add person keeps "Email was not accepted. Check it and try
again." ([decision](../../../decisions/2026-11-29-what-a-malformed-email-says-in-add-person.md)) and opens blank after
a Cancel ([decision](../../../decisions/2026-11-29-what-add-person-opens-on-after-a-cancel.md)).

## What changed for the person

- The boxes are checked on Add, then as typed (the house default), in the form's words; before, the browser's own
  check stopped a malformed email and its bubble moved focus to the box. Focus goes to the first marked box, as
  before for the email and now for a server's refusal too.
- A reopened dialog is blank, the role "editor"; before, a Cancel kept the email typed and the role chosen.
- A refusal from the server is said under the email box, not in a toast.

## Checks

- `bun run sort-imports:fix`, `bun run beep laws module-headers`, `bun run config-sync:check` ("536 places
  agree"), `bun run beep laws encoded --write` (it wrote the access web Encoded test for `AddPersonForm.Encoded`).
- Access web: `tsrs -p tsconfig.json` with no errors, its lint clean, its tests 18 passed in 2 files.
- The form package: its tests 27 passed, its type-check clean.
- `bun run check:changed`: its result is in the session's hand-back.
- After the merge: config-sync ("540 places agree"), module-headers OK, `encoded --write` (it wrote the form
  package's Encoded test for `FormSentence.Encoded`); access web type-check clean and 21 tests passed; the form
  package's type-check clean and 31 tests passed.

## Seen on screen

Headless browser, the dev server of this branch on port 5174, a fresh database, signed in as Dana Whitfield (admin),
`/people`, "Add a person", 2026-11-29.

- Email left blank, Add: under Email, "Give the email the person signed up with."; the box marked invalid. Nothing
  was sent.
- Typed `dana`: the sentence became "Email was not accepted. Check it and try again." Typed on to
  `dana@example-works.test`: the sentence and the mark went, before any Add.
- `nobody@example.test`, Add: under Email, "Nobody has signed up with nobody@example.test yet. Ask them to create an
  account, then add them here."; the dialog stayed open. One more letter typed: the sentence went.
- `marcus@example-works.test`, role Viewer, Add: under Email, "Marcus Oyelaran is already in Example Works (test) as
  an editor. Change their role in the list instead."
- ` Tom@Sample-Supply.TEST ` with its spaces and capitals, role Editor, Add: the dialog closed, the toast read "Tom
  Becker added as editor", and Tom Becker was in the list.
- "Add a person" again: Email blank, role Editor.

Not seen: Cancel, the button reading "Adding" (the add answered too fast to read it), a refusal said of the form
("Not added"), the dark theme, a phone's width.

Seen and not explained: in the first minutes after the dev server started, the open dialog was gone three times
between two steps of the browser's script. A dialog watched for 20 seconds stayed open, and the whole run above
then passed in one go. The guess is the dev server reloading the page as it prepared its dependencies; that was not
checked.

## Seen on screen, second look

Headless browser, port 5174, a fresh database, after the merge of main and the focus work, 2026-11-29.

- Focus put in Role, Add pressed with Email blank: "Give the email the person signed up with.", and focus was in
  Email. Typed `nobody@example.test` on the keyboard with no click: it landed in Email.
- Tab twice to Add, Enter: "Nobody has signed up with nobody@example.test yet. Ask them to create an account, then
  add them here.", and focus was back in Email.
- The add's request answered 500 with a reference by the browser's own route (no server code fails on purpose):
  the alert "Not added" read "It may not have gone through. Reload the page to see what is stored before trying
  again." and, under it, "Reference 7c6fb59b0e2d4a1f9c3b5d7e8f0a1b2c". Email was not marked; the dialog stayed open.
- Close, then "Add a person": Email blank.

Seen and not mended: after that 500, pressed with the mouse, focus was on the page's body, not on Add: the button
is disabled while the add waits and the browser drops focus from it. Six presses of Tab ended on Add, inside the
dialog. The old dialog disabled its button the same way.
