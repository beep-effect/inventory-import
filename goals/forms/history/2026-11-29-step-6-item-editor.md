---
type: History
title: "Step 6: The item editor"
description: How Items saves through the form package, what Edit again opens, and the parity recorded before the old reader and opener were deleted.
from: goals/forms
---

# Step 6, 2026-11-29

Built on `forms/step-6-item-editor`, from step 5's head.

## What was built

- `ItemEdit.form.ts` declares the eleven boxes, their codecs using the import's readers, and the rule on Active and
  the discontinued date. `boxesOf` opens on what is stored, even if an imported description is too long to save
  as an edit. The dialog comes from `catalogForms`, with `useSave` pressing its form and `onDone` handing the
  decoded edit and the exact draft to the editor's atoms.
- The dialog closes on a valid Save. The row shows the draft and reads Saving while the request is out, even
  when the row leaves the table and comes back. A refusal rolls the row back. Edit again opens on the draft with
  the reasons on their boxes. A reason about the whole form is shown in its alert, with a reference when the app
  has one. If the row is away, Edit again goes to Items searched for its SKU.
- When another save won, the row is read again and Edit again opens with the person's draft on the newer revision.
  The dialog keeps the Changed by someone else notice. Tags, dimensions and vendors remain readable in the
  dialog. Saving still has the same effect on whether the import can be taken back.
- The form package gained dates and placeholders for text boxes, rows for long text, and focus on the first marked
  box when a form opens on a refusal. Its `useForm` can hand the whole draft to an editor on change, so an open
  editor can keep it when its row leaves. The form keeps server field errors on blur, so the dialog's initial
  focus move cannot erase a mark. The optimistic-write retry receives the cause.

## What the tests hold

The parity test passed with both versions present. It compared wire edits and field sentences for 5,380 typed
cases and opening values for 1,620 stored items. The test still runs the same sweeps against the recorded
fingerprints of those verdicts, with explicit checks for the field sentences and the stored-item round trips.
`readItemForm`, `formOf`, the legacy form schemas and the domain test were then removed. The open/closed state now lives with the editor atoms.

The catalog web test presses the TanStack form through the real submit and editor atoms with a stand-in catalog
client. It holds the save, refuses the unit cost, presses Edit again, corrects the cost and saves. The browser
journey, `bun run --cwd apps/inventory cli/src/bin.main.ts journey item-editor --origin http://localhost:5173`,
does that through Chromium on an already running dev app after the clean sample is imported in Example Works
(test). It intercepts just the first item save, and the corrected save goes to the server and is checked after
a reload. A separate Chromium smoke test loaded the real dialog and atoms from a static fixture with a
stand-in client. It checked focus, the corrected save, and the conflict notice without starting a dev server.

## Checks

The affected packages' type-checks and lints passed. Catalog web had 463 passing tests, catalog domain had
479 passing tests and one expected failure, and the form package had 41 passing tests. Module headers,
config sync, import sorting and encoded test generation passed. The single changed check reported 136 of 147
tasks successful. The code laws that initially failed passed individually after their fixes. The linked worktree
index and Bun temporary directory were read-only in the session. The changed check's encoded generation and
two repo-CLI lockfile tests also failed in that run.

## What changed for the person

- Errors are shown on Save and followed as the person types. The first marked box receives focus on a refused
  Save or on Edit again when a box was refused. The old dialog waited for another Save to check its boxes.
- Edit again opens with the refusal already shown in the dialog. The conflict notice stays while the person
  corrects a local validation problem. The problem sentences sit under the boxes they concern.
- The row says Saving where its Edit control was until the request finishes.

## Seen on screen

Headless browser, the dev server of this branch on port 5174, a fresh database, signed in as Dana Whitfield,
`items_clean.csv` imported from "Use items_clean.csv" (25 items), 2026-11-29. Items, searched for SHH-9574, "Edit
Oak Foam Insert".

A save the form refuses:

- The editor opened with focus in Name. Name emptied, `abc` in Unit cost, `21.5` in Qty on hand: nothing marked.
- Save: "Name is empty. Every item needs a name.", "Unit cost is not an amount in dollars with up to 4 decimals.
  Write it as digits, for example 12.50." and "Quantity on hand is not a whole number. Write it as digits, for
  example 120.", the three boxes marked; focus was in Name.
- Typed `Oak Foam Insert XL` with no click: the name's sentence and mark went, the other two stayed. `12.50` and
  `3846`: both went.

A good save, the request held four seconds in the browser to read the row:

- Save: the editor closed; the row read "Oak Foam Insert XL, $12.50, 3,846 EA" and "Saving" where its Edit button
  was. After the answer: the Edit button again and "Saved SHH-9574". After a reload: the same values.

A save the server refuses (`journey item-editor --origin http://localhost:5174`, Chromium on this app, the first
save answered in the browser with a 400 about Unit cost, the second sent to the real API):

- It printed "SHH-9574: saw Saving, the refusal on Unit cost, focus on that box, and the corrected cost after
  reload." It checks: "Oak Foam Insert was not saved." with "Edit again"; the editor reopened with `0.21` still
  typed, Unit cost marked with "Unit cost was not accepted. Check it and try again.", focus in it; the sentence
  still there after Tab, gone once the cost was retyped; "Saved SHH-9574"; the corrected cost after a reload.
  Seen through the command's checks, not read by eye.

Someone else's save:

- Dana opened the editor, typed "Dana wrote this." in Description and `410` in Reorder point. In a second browser
  session Marcus Oyelaran (Editor) opened the same item, typed `3848` in Qty on hand and saved: "Saved SHH-9574".
- Dana pressed Save: the editor closed, the row read 3,848 EA (Marcus's), and a notice read "Changed by someone
  else: Oak Foam Insert XL was changed by someone else just before you saved, so your change was not saved. Their
  values are showing." with "Edit again". On an earlier try it was no longer there five seconds after the Save.
- Edit again: the editor with "Changed by someone else: Someone changed SHH-9574 while you were editing it. Here is
  the item as it is now: make your change again." above the boxes; Dana's description and `410` kept; no box
  marked; focus in Name.
- `x` in Qty on hand, Save: the box marked with its sentence, focus in it, the notice still above.
- `3848`, Save: "Saved SHH-9574". After a reload the editor read the description "Dana wrote this.", 410 and 3848.

Seen and not mended, the same on main: after "Edit again" on someone else's save, every box holds what the person
had typed, Qty on hand included (it read 3847, the value Dana's editor opened with, while the row read Marcus's
3,848), under a notice that says "Here is the item as it is now". Pressing Save there would have stored 3847 over
Marcus's 3848 without a word. Benjamin chose that "Edit again" keeps only the boxes the person changed ([decision](../../../decisions/2026-11-29-what-edit-again-keeps-after-someone-elses-save.md)); that is step 6a of the plan.

Not seen: the dark theme, a phone's width, "Edit again" pressed after paging away from the row, a switch of
organization between the save and "Edit again".
