---
type: Decision
title: "Fifteen refusals are said in research 11's drafted words"
date: 2026-12-03
state: answered
---

**Decision:** the table of the model's refusals ([research 11](../explorations/alchemy-domain/research/11-the-refusals-words.md))
drafted a sentence, with one alternative, for each refusal that has no sentence today. I held every draft off the
screens until I had read it
([hold the wording only](../explorations/alchemy-domain/decisions/2026-11-30-hold-the-refusals-wording-only.md)). I read
fifteen of them on 2026-12-03, four at a time, each with when a person meets it and its alternative. Rows 19 and 20
and rows 21 and 26 are their own decisions of the same day; row 35 was settled on 2026-11-30
([the Result step's new refusals](2026-11-30-the-words-of-the-result-step-s-new-refusals.md)).

**Answer:** the draft, for each of the fifteen. Each keeps its own title. I chose; the agent recommended the same.

| Row | Refusal | The sentence I chose |
| --- | --- | --- |
| 6 | `NotOpen`, on any press of an import that was taken back | **items_messy.csv was taken back.** "It is closed, so your decision on row 12 was not saved. Open the import again to go on with its rows." |
| 8 | `NotOpen`, on any other press of a removed import (Confirm, Match, Remove) | **items_messy.csv was removed.** "Nothing was written. Choose the file again to import it." |
| 10 | `ReviewMovedOn`, on a change to a group of rows, or its undo | **Your change to 14 rows was not applied.** "The import changed before your change arrived, in another tab or by someone else. The rows show what is saved now: check them, then make the change again." |
| 11 | `ReviewMovedOn`, on Take back, Reopen or Remove | **Nothing was taken back.** (or "opened again", "removed") "items_messy.csv changed before your press arrived, in another tab or by someone else. This page shows it as it is now: check it, then press Take back again." |
| 13 | `ConfirmedSince`, on a column match, a group change or an undo | **Your change was not part of this import.** "items_messy.csv was confirmed, and opened again, before your column match was saved, so it was not applied. The review shows the import as it is now." |
| 15 | `MatchedSince`, on a column match | **Your column match was not saved.** "A column was matched again before yours arrived, in another tab or by someone else. The Match step shows the columns as they are now: check them, then match again." |
| 17 | `PlanBehind` (`last`) | **Nothing was imported yet.** "The import's latest changes are still being saved. Wait a moment, then press Import again." |
| 22 | `GroupedAfter` (`last`: the import's last group change in force) | **Not undone: a later change still stands.** "Ana's "Accept all units" on 12 rows was made after yours and still stands. Yours can be undone once that one is taken back." |
| 23 | `UndoneSince` (`by`, `change`: who undid, and what) | **Row 12 changed while your decision waited.** "Ana undid a decision on row 12 before yours arrived, so yours was not saved over what the undo put back. The review asks you which stands." |
| 24 | `NotYourStep` (no fields) | **Nothing was undone.** "Row 12 no longer holds the decision you made: it was decided again, or undone already. The review shows the row as it is now." For a group: "That change to 14 rows is no longer yours to undo: ..." |
| 25 | `DecidedBeforeTheConfirm` (no fields) | **Not undone: this was imported.** "You decided row 12 before items_messy.csv was confirmed, and that confirm stands. To change it, decide the row again, edit the item, or take back the import." |
| 27 | `PutBackSince` (`by`, `change`: whose older decision is there again) | **Row 12 changed while your decision waited.** "The decision you saw on row 12 was taken back, and Carl's earlier one is there again. Yours was not saved over it: the review asks you which stands." |
| 28 | `NoLongerThere` (no fields) | **Row 12 changed while your decision waited.** "The decision you saw on row 12 was taken back, and the row has none now. Yours was not saved: it is listed above the review, to use or dismiss." |
| 29 | `HistoryEnds` (no fields) | **Nothing further to undo on row 12.** "The row's earlier decisions are no longer kept, so undo stops here. Row 12 stays as it is; decide it again to change it." |
| 36 | No refusal: a decision that got no answer because the import was busy (Q3's "an act that timed out waiting on a busy import") | **Not saved yet.** "Your last decision is kept in this browser. The server did not answer in time, so it may or may not be saved. Save again sends the same decision; it is never written twice." |

**Why:** each says what happened and what is stored, names the file and the row, says the one thing the person can do
and blames nobody. Rejected for each: its alternative in the table, and keeping the general "Something went wrong"
line. For row 17 and row 36 the rejected one was today's busy sentence, which blames another tab or person (17) or says
nothing was written when that is not known (36).

**Where:** web-21 and catalog-03 (`goals/alchemy-domain-uptake/INVENTORY.md`); the words are installed with
`installRejectionSentences` (`packages/client/src/SayError.rules.ts`) and worded per act in `packages/catalog/web/src`.
Not built by this decision. The example names (items_messy.csv, row 12, Ana, Carl) stand for the real file, row and
member.
