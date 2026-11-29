---
type: Research
title: The words for the model's refusals
description: One table for Benjamin to read in one sitting, for move 3's question Q3 (answered 2026-11-29, "One table, read once"). Every refusal the catalog model declares, the usage model's three and the five cases Q3 names, each with when a person meets it, what they can do next, and its sentence, either today's word for word with its file or a draft with one alternative. No draft reaches a screen before he has read it.
---

# The words for the model's refusals

Read-only pass on branch `feat/alchemy-domain-uptake`, 2026-11-29. No source file was changed and nothing was run but
`grep`, `sed` and `bun run docs:check`. No sentence here was seen on a screen: the drafts are text only.

His answer (root `DECISIONS.md`, 2026-11-29, "One table, read once"): today's sentences stay word for word wherever a
model refusal maps to one, and the rest are drafted as one table he reads once before any reaches a screen.

## The count

The catalog model declares **25** refusals, the number [research 09](09-move-3-against-the-code.md) gives in Q3:
6 in `packages/catalog/model/src/Import/Import.rejection.ts`, 8 in the import's command files (`ConfirmImport` 3,
`TakeBackImport` 2, `StageImport` 1, `ReopenImport` 1, `RemoveImport` 1), 5 in `Review/Review.rejection.ts` and 6 in
the review's command files (`DecideRow` 3, `UndoRowStep` 2, `DecideGroup` 1). The 25 include `NotPermitted`.

Where this page differs from research 09's split of "eleven with no sentence":

- Of its eleven, five are proposed to have no words of their own because no screen can cause them (section 3):
  `CountsDoNotAddUp`, `AlreadyStaged`, `MoreKeptThanInForce`, `StepTaken`, `NotWhatWasUnder`. The other six are drafts.
- Four tags it counted as mapped are drafts here. `NotClosed` and `NotImported` are answered without a word today (the
  handler returns the import as it is), so there is no sentence to keep. `PutBackSince` and `UndoneSince` must not read
  "someone decided since": the list "Decided by the rule, for him to overrule" says the screen says the decision it
  showed was taken back.
- Four tags map to one of today's sentences for one act and need a draft for another: `NotOpen`, `ReviewMovedOn`,
  `ConfirmedSince`, `MatchedSince`. One tag is several sentences, so the table has more rows than tags.

So, by tag: 10 keep today's words where a person meets them most (4 of those also need a draft for another act), 10
are drafts only, 5 read the general sentence. By row of the table: 37 rows, 14 today's, 18 drafts, 5 general.

## How to read the table

- **Sentence** is a title, then a body, as `sayError` shapes them (`Said`: `title`, `sentence`). The examples use
  `items_messy.csv`, row 12, and the people Ana and Dana.
- **today's** is quoted exactly, with its file. Where today's sentence names the file, the name comes from the screen:
  no refusal carries it (section 4).
- **draft** is new text. Each has one alternative.
- A refusal means nothing was written for that press. That is why a draft may say "nothing was ..." and may offer a
  second press, where a failure with no answer (rows 36 and the server-error sentence) may not.
- A decision on a row that is refused is never dropped: it is held and listed above the review (row 37), by the rule
  "a press from a screen that is behind is never silently dropped or applied, it is held and shown".

## The table

| # | Refusal (fields) | When a person meets it | What they can do | Sentence | Mark | Alternative (drafts) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `NotPermitted` (`required`: the lowest role that may do it). Catalog and usage alike | Their role was changed to viewer while a page was open, and they press a button that writes. Example: Dana, now a viewer, presses Import | Ask an admin for the role | **Your role does not allow this.** "You are a viewer in {organization}. This needs the editor role: ask an admin there." | today's: title `packages/client/src/SayError.rules.ts:187`, body `packages/kernel/src/Actor.context.ts:37`. The role and the organization's name come from the session, not the refusal; with neither known, today's short form: "Ask an admin in your organization for the editor role." (`SayError.rules.ts:186`) | |
| 2 | `ImportNotFound` (`reason`: the sentence) | They open or act on an import that is not in their organization: an old link after switching organization. Example: a bookmark to an import of the other organization | Go to the imports list | **That did not work.** "No import with that id in your organization." | today's: `packages/catalog/model/src/Import/Import.rejection.ts:29`, said by `SayError.rules.ts:246` | |
| 3 | `NotOpen` (no fields), on Confirm of a confirmed import. Q3's "a second confirm" | Ana and Dana both have the review open; Ana confirms, then Dana presses Import | Open the result | **That did not work.** "items_messy.csv was already imported. Nothing was written a second time." | today's: `packages/catalog/model/src/Import/Imports.handler.ts:650` (`AlreadyImported`) | |
| 4 | `NotOpen`, on a decision, a group change, an undo or a column match of a confirmed import | Dana accepts a fix on row 12 a moment after Ana confirmed | Open the result; reopen the import to go on | **Your last decision was not saved.** "items_messy.csv was already imported. Nothing was written a second time. It is listed above the review until you decide that row again or dismiss it; the review shows what was saved." | today's: `packages/catalog/web/src/ReviewDraft.atoms.ts:287`, with the reason of row 3 | |
| 5 | `NotOpen`, on Remove of a confirmed import | Dana presses Remove on a card whose import Ana confirmed a moment ago | Nothing: it stays. Take it back first to remove it | **That did not work.** "items_messy.csv was confirmed, so it stays with the items and results it wrote. Nothing was removed." | today's: `Imports.handler.ts:682` (`ImportKept`) | |
| 6 | `NotOpen`, on any press of an import that was taken back | Dana accepts a fix on row 12 just after Ana took the import back from its result | Reopen the import | **items_messy.csv was taken back.** "It is closed, so your decision on row 12 was not saved. Open the import again to go on with its rows." | draft | "Nothing was written: items_messy.csv was taken back while you worked. Its result shows what was removed and kept." |
| 7 | `NotOpen`, on a waiting decision of an import that was removed | Dana's decision on row 12 waits (she was offline); Ana removes the import | Upload the file again | **items_messy.csv was removed.** "Your decisions on it that were not saved went with it. {each row and its decision}." | today's: `packages/catalog/web/src/internal/notices.ts:81` | |
| 8 | `NotOpen`, on any other press of a removed import (Confirm, Match, Remove) | Dana presses Import on a page left open after Ana removed the import | Upload the file again | **items_messy.csv was removed.** "Nothing was written. Choose the file again to import it." | draft. By the rule a second Remove is shown as removed, not as an error | "It was removed in another tab or by someone else, so nothing was imported. Upload the file again to start over." |
| 9 | `ReviewMovedOn` (`last`: the import's last change), on Confirm | Dana presses Import while Ana's decision on row 9 has not reached Dana's page | Look at what changed, then confirm again | **That did not work.** "Someone else changed this import while you were reviewing it. Nothing was imported: look at what changed, then confirm again." | today's: `Imports.handler.ts:655` (`DraftMoved`) | |
| 10 | `ReviewMovedOn`, on a change to a group of rows, or its undo | Dana accepts a fix on 14 rows at once while Ana's decision on row 9 has not reached her page | Check the rows as they now show, then make the change again | **Your change to 14 rows was not applied.** "The import changed before your change arrived, in another tab or by someone else. The rows show what is saved now: check them, then make the change again." | draft | "14 rows were not changed. This page was behind by one change. It is up to date now: look at the rows, then repeat your change." |
| 11 | `ReviewMovedOn`, on Take back, Reopen or Remove | Dana presses Take back on a result page that has not received Ana's reopen | Look at the import as it is now, then press again | **Nothing was taken back.** (or "opened again", "removed") "items_messy.csv changed before your press arrived, in another tab or by someone else. This page shows it as it is now: check it, then press Take back again." | draft | "This page was behind: the import had changed. Nothing was taken back. Look at it as it is now before taking it back." |
| 12 | `ConfirmedSince` (no fields), on a decision of a row | Dana's decision on row 12 waited; meanwhile Ana confirmed the import and opened it again | Decide the row again in the reopened import if still wanted | **1 decision of yours was not part of this import.** "The import was confirmed, and opened again, before it was saved, so it was not sent: {row 12 and its decision}. The review shows the import as it is now." | today's: `ReviewDraft.atoms.ts:320` (`Outlived`) | |
| 13 | `ConfirmedSince`, on a column match, a group change or an undo | Dana's match of the Unit column waited while Ana confirmed and reopened | Do it again if still wanted | **Your change was not part of this import.** "items_messy.csv was confirmed, and opened again, before your column match was saved, so it was not applied. The review shows the import as it is now." | draft, after row 12's words | "The import was confirmed and reopened before your column match arrived. Nothing was changed. Match the column again if it is still wrong." |
| 14 | `MatchedSince` (`matching`: the import's matching now), on a decision, a group change or an undo | Dana accepted "pcs" for Unit on row 55; Ana matched the Unit column again before it was saved | Decide the row again from what it reads now | **An accept was taken back.** "The column was matched again after you accepted: Unit on row 55. Each row shows its proposal again." For another kind of decision: **A decision was taken back.** "A column was matched again after you decided: the keep-or-replace on row 7 (SKU matched again). Each row shows what it reads now, to decide again." | today's: `ReviewDraft.atoms.ts:304` to `:311` | |
| 15 | `MatchedSince`, on a column match | Ana and Dana both change a column's match in the same minute; Dana's arrives second | Check the columns as they are now, then match again | **Your column match was not saved.** "A column was matched again before yours arrived, in another tab or by someone else. The Match step shows the columns as they are now: check them, then match again." | draft. The page's own earlier match is never shown this way (research 09, "Decided by the rule, not asked") | "Columns changed while you chose. Nothing was matched. The columns on this page are up to date now." |
| 16 | `HasItemsInForce` (no fields) | They press Remove on an open import that still has items: it was confirmed once and reopened, or taken back with a changed item kept | Take the import back; an item someone changed is kept and keeps the import | **That did not work.** "items_messy.csv has items in the system, so it stays with them. Nothing was removed." | today's: `Imports.handler.ts:681` (`ImportKept`) | |
| 17 | `PlanBehind` (`last`) | They press Import a moment after a decision, before the server's copy of the rows has that decision, and the server's own tries run out | Wait a moment, press Import again | **Nothing was imported yet.** "The import's latest changes are still being saved. Wait a moment, then press Import again." | draft | Today's busy sentence (`Imports.handler.ts:668`): "This import kept being changed (in another tab or by someone else) while your request was worked out, so nothing was written. Try again in a moment." |
| 18 | `NotWhatWasShown` (no fields) | The button said "Import 149 items"; an item it would change was edited on the Items page before the press landed, so the import would now do something else | Read the totals again, then confirm | **Nothing was written.** "Items this would change kept being changed elsewhere (by another import, on the Items page or by a take-back), or suggestions kept arriving for this import, while your request was worked out, so nothing was written. The import itself did not change. Try again in a moment." | today's: `Imports.handler.ts:667` (`DraftBusy`, the items case), title `SayError.rules.ts:213`. Least sure, see the note under the table | |
| 19 | `NotClosed` (no fields) | Dana presses "Open again" on a result page after Ana already opened the import again | Go on in the review | **items_messy.csv is already open.** "It was opened again before your press arrived. Nothing was changed: the review shows it as it is now." | draft. Today nothing is said: the import is shown as it is (`Imports.handler.ts:923`) | No message: the review opens, as today. |
| 20 | `NotImported` (no fields). Q3's "a second take-back" | Dana presses Take back after Ana already took the import back | Read the result | **items_messy.csv was already taken back.** "Nothing more was taken back. The result shows what was removed, restored and kept." | draft. Today nothing is said: the import is shown as it is (`Imports.handler.ts:906`) | No message: the result shows "Taken back", as today. |
| 21 | `GroupedSince` (no fields) | Dana's decision on row 12 waited while Ana changed a group of rows that includes row 12. (Where Ana's group does not touch the row, the page sends Dana's decision again by itself and she reads nothing) | Pick which stands, on the line above the review | **1 row was decided since.** "Someone else or another tab decided row 12 while your decision waited, so it was not saved over theirs. The import's review asks you which stands." | today's: `ReviewDraft.atoms.ts:291` | |
| 22 | `GroupedAfter` (`last`: the import's last group change in force) | Dana presses Undo on her decision of row 12, or on her own group change, after Ana's later group change ("Accept all units", 12 rows) that still stands | Wait until the later change is taken back; only its author can undo it | **Not undone: a later change still stands.** "Ana's "Accept all units" on 12 rows was made after yours and still stands. Yours can be undone once that one is taken back." | draft. The label, the name and the row count come from the import's list of changes, by `last` | "Undo the later change first. "Accept all units", by Ana, covers row 12; once it is taken back, your undo will work." |
| 23 | `UndoneSince` (`by`, `change`: who undid, and what) | Dana's decision on row 12 waited; meanwhile Ana undid a decision on row 12 | Pick which stands | **Row 12 changed while your decision waited.** "Ana undid a decision on row 12 before yours arrived, so yours was not saved over what the undo put back. The review asks you which stands." | draft | Today's decided-since sentence of row 21, unchanged. |
| 24 | `NotYourStep` (no fields) | Dana presses Undo for her decision of row 12 on a page that has not received Ana's later decision of the same row; or she undoes in two tabs | Nothing: the row shows what stands | **Nothing was undone.** "Row 12 no longer holds the decision you made: it was decided again, or undone already. The review shows the row as it is now." For a group: "That change to 14 rows is no longer yours to undo: ..." | draft | "There is nothing of yours to undo on row 12 any more. Someone decided it after you, or your undo already went through." |
| 25 | `DecidedBeforeTheConfirm` (no fields) | The import was confirmed and opened again; Dana presses Undo on a step she made before the confirm | Decide the row again, edit the item, or take back the import | **Not undone: this was imported.** "You decided row 12 before items_messy.csv was confirmed, and that confirm stands. To change it, decide the row again, edit the item, or take back the import." | draft | "Undo stops at the confirm. What the confirm wrote for row 12 is changed on the row itself, on the item, or by taking the import back." |
| 26 | `DecidedSince` (`by`, `change`: whose decision is there) | Dana's decision on row 12 waited while Ana decided row 12 | Pick which stands | **1 row was decided since.** "Someone else or another tab decided row 12 while your decision waited, so it was not saved over theirs. The import's review asks you which stands." | today's: `ReviewDraft.atoms.ts:291`; the line above the review says "decided since by someone else or another tab" (`packages/catalog/web/src/internal/leftOver.ts:164`) | |
| 27 | `PutBackSince` (`by`, `change`: whose older decision is there again) | Dana saw Ana's Keep on row 12 and decided over it; before hers arrived, Ana took her Keep back, so Carl's earlier fix is there again | Pick which stands | **Row 12 changed while your decision waited.** "The decision you saw on row 12 was taken back, and Carl's earlier one is there again. Yours was not saved over it: the review asks you which stands." | draft. The rule's line asks for these words, not "decided since" | "Row 12 is back to Carl's earlier decision: the one you saw was undone. Yours waits above the review for you to pick." |
| 28 | `NoLongerThere` (no fields) | Dana saw Ana's fix on row 12 and decided over it; before hers arrived, Ana undid her fix and the row has no decision | Use the held decision, or dismiss it | **Row 12 changed while your decision waited.** "The decision you saw on row 12 was taken back, and the row has none now. Yours was not saved: it is listed above the review, to use or dismiss." | draft | "Row 12 is open again: the decision you saw was undone. Yours waits above the review for you to use or dismiss." |
| 29 | `HistoryEnds` (no fields) | Dana presses Undo on a row with a very long history, past the point where its oldest decisions were let go | Decide the row again to change it | **Nothing further to undo on row 12.** "The row's earlier decisions are no longer kept, so undo stops here. Row 12 stays as it is; decide it again to change it." | draft | "Undo has reached the end of row 12's history. The row keeps its decision; change it by deciding it again." |
| 30 | `CountsDoNotAddUp` (no fields) | Never from a screen (section 3) | | The general sentence | general | |
| 31 | `AlreadyStaged` (no fields) | Never from a screen (section 3) | | The general sentence | general | |
| 32 | `MoreKeptThanInForce` (no fields) | Never from a screen (section 3) | | The general sentence | general | |
| 33 | `StepTaken` (no fields) | Never from a screen (section 3) | | The general sentence | general | |
| 34 | `NotWhatWasUnder` (no fields) | Never from a screen (section 3) | | The general sentence | general | |
| 35 | `ItemsStillBeingWritten` (proposed in research 09, catalog-23; not declared yet). Q3's "a take-back while items are written" | Dana presses Take back while the result still says "Writing your items" | Wait for the last item, then take back | **Your items are still being written.** "Nothing was taken back. Take back once this page shows the last item written." | draft, with his words "Writing your items" (root `DECISIONS.md`, 2026-11-29) | If the held press is sent by itself: "Your take-back is waiting. It runs once the last item is written, and this page will show it." |
| 36 | No refusal: a decision that got no answer because the import was busy (Q3's "an act that timed out waiting on a busy import") | Dana accepts a fix on row 12 while a change to many rows is being written; her press waits about 13 seconds and gets no answer | Press Save again: the same decision is sent, never a second one | **Not saved yet.** "Your last decision is kept in this browser. The server did not answer in time, so it may or may not be saved. Save again sends the same decision; it is never written twice." | draft. Today's title (`ReviewDraft.atoms.ts:271`); today's body says "the server did not take it", which this failure does not tell. For Confirm, Take back, Reopen and Remove the same failure reads the server-error sentence he chose: "Something went wrong on our side. It may not have gone through. Reload the page to see what is stored before trying again." (`SayError.rules.ts:293`) | Today's busy sentence (`Imports.handler.ts:668`), which says "nothing was written": true only if the host can tell this failure from any other. |
| 37 | Each refusal the queue shows (rows 4, 6, 12 to 14, 21 to 29) | A decision of theirs was refused; it stays on a line above the review until they decide the row again or dismiss it | Use mine, Keep theirs, Keep what is saved, or Dismiss | **Your last decision was not saved.** "{the refusal's sentence} It is listed above the review until you decide that row again or dismiss it; the review shows what was saved." The line: "Row 12: you {the decision}. Not saved: {the refusal's sentence}" | today's: `ReviewDraft.atoms.ts:287` to `:289`, `leftOver.ts:111`; the buttons `leftOver.ts:137`, `:170`, `:175` | |

Notes on single rows:

- **Row 18.** Today's sentence ends "Try again in a moment", and today the server works the confirm out again on each
  try. Under the model a second press with the same totals is refused again until the page has read them again. The
  sentence is word for word only if the page reads the totals again before it lets the button be pressed. A draft, if
  he prefers one: **Nothing was imported.** "Items this import would change were changed elsewhere, so the totals on
  this page were out of date. They are up to date now: check them, then import again."
- **Rows 21 and 26.** "Someone else or another tab" stays, though `DecidedSince` now carries whose decision it is: naming
  the person is a change of words and is his.
- **Rows 19 and 20.** The alternative is today's behaviour. The draft exists because the rule says a press is shown,
  never silently dropped.

## The usage model's three

| Refusal (fields) | When a person meets it | Sentence | Mark |
| --- | --- | --- | --- |
| `NotPermitted` (`required`) | A viewer asks for suggestions (the table assistant's call is theirs to make) | Row 1's | today's |
| `DayUsedUp` (`day`) | The organization has used its 40 calls today; they ask for suggestions | "The day's 40 AI calls are used. They come back at midnight UTC." | today's: `packages/usage/contract/src/Allowance/ModelAllowance.port.ts:73` and `:80`; his words of 2026-11-27 |
| `AllowanceNotFound` (no fields) | Never from a screen: the site's Worker always names the person's own organization | The general sentence | general, as the file itself says (`packages/usage/model/src/Allowance/Allowance.rejection.ts`) |

## 2. The rules the drafts follow

Each draft says what happened and what is stored ("Nothing was taken back", "was not saved over theirs"); names the
file, the row, the column and the value where the refusal or the page has them; says what the person can do; and
blames nobody ("in another tab or by someone else", since a person's own second tab moves an import as anyone does:
`Imports.handler.ts:660`). None uses "command", "revision", "version", "stale" or "conflict". The outcome and status
words are the app's: Imported, Already there, Not imported, Taken back (`importWords`,
`packages/catalog/web/src/internal/format.tsx:15`); no draft needs Ready, Needs a decision or Cannot import. A second
press is offered only after a refusal, which wrote nothing; row 36, where there was no answer, offers only the page's
own "Save again", which sends the same decision under the same id.

## 3. Refusals no screen can cause

Proposed to read the general sentence, today's last words of `sayError` (`SayError.rules.ts:247`): **Something went
wrong.** "Try again, and reload the page if it keeps happening." A refusal wrote nothing, so this sentence fits better
than the server-error one, which says "It may not have gone through".

- `CountsDoNotAddUp`: the four counts of a confirm are worked out by the server's handler from the stored rows, never
  typed or sent by a page. Only a crafted call, or a fault of ours, reaches it.
- `MoreKeptThanInForce`: the same for a take-back's kept counts.
- `AlreadyStaged`: the import's id is made by the server when an upload finishes; a retry is the same request and gets
  the first answer.
- `StepTaken`: a group change is sent once under its step; a retry carries the same id and gets the first answer. It
  would take a page that kept the step and lost the id.
- `NotWhatWasUnder`: what an undo brings to put back is what the page received from the server. A page that is behind
  is refused earlier, as rows 23 and 24.
- `AllowanceNotFound` (usage): above.

`installRejectionSentences` refuses, at the type-check, a tag with no entry, so each of these gets an entry that
returns the general sentence.

## 4. What the code did not tell

- **The file's name, the row and the act are not in a refusal.** `RefusalSentences` words a refusal from its fields
  alone (`SayError.rules.ts:60`), and today's sentences name the file. `NotOpen` is five sentences by act and by the
  import's status (rows 3 to 8), `ReviewMovedOn` three, `ConfirmedSince` and `MatchedSince` two each. Word for word
  therefore needs the screen that made the press to supply the file, the row and which act it was. How (a words table
  per act in `packages/catalog/web/src`, or the screen wording it where it catches) is catalog-03's and web-21's design.
- **Names.** `by` is a member's id. Rows 22, 23 and 27 name a person; where the page has no name for the id, the draft
  would read "someone". Whether the review has every member's name at hand was not checked.
- **Row 36.** Whether the host tells "waited on a busy import and gave up" from any other failure was not determined.
  As read, it ends as a failure with no declared refusal, which `sayError` says as the server-error sentence.
  Whether that press was stored cannot be told from it. The time (about 13 seconds) is from this repository's notes on
  the library, not measured.
- **Row 35.** "Kept by the screen and shown" (research 09) does not say whether a held take-back is sent by itself once
  the items are written. The two wordings differ on exactly that.
- **Row 6.** Whether a page can still be in the review of an import that was taken back from its result, and so meet
  this, depends on screens not built.
- **Rows 10, 17, 22.** Whether the page catches up and sends again by itself before the person reads anything is the
  queue's design (web-19, web-22). If it does, these are read only when it gives up.
- **Row 29.** Whether the Undo button is switched off at the end of a row's kept history, so the sentence is never
  read, is not built.
- **Section 3.** "No screen can cause it" is read from the model's `decide` and today's handlers, not from the move 3
  handlers, which do not exist yet.
- **Titles.** Today a refusal with a sentence of its own gets the title "That did not work" (`SayError.rules.ts:246`).
  The drafts give each its own title; whether he wants one shared title is his.
