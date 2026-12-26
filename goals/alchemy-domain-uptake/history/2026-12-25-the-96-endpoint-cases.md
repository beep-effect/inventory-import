---
type: History
title: Where the 96 endpoint cases on the import store's twin are held now
description: Each case of the five test files that drove the import's endpoints over the in-memory store, and the test that holds its rule today.
---

# Where the 96 endpoint cases on the import store's twin are held now

The lines and names are those of commit `69445adcb5` (2026-11-26), the version the audit counted. The map was made by
reading the old case and the new one. The tests were not run for it. “Same name” means the case is still there.
In the lists of cases a number is a rule of the first table and a letter a reason of the second.

Rules marked “none” in the last column have no mutant. `packages/catalog/domain/mutants/mutants.json` changes the model's
commands and states only. The reader's rules are held by its own pure tests and a property, and the lines and the
store's write by the tests named.

Earlier parts of this map are in [the row save's removal](2026-12-04-catalog-06a-the-row-save-endpoint-goes.md) and
[the store's decide](2026-12-05-catalog-06b-the-store-decide-goes.md).

## The rules, and what holds each

| Rule | What holds | Cases that hold it now | Mutants |
| --- | --- | --- | --- |
| 1 | An act names the decision its sender saw. When another person decided the row since, it is refused with whose decision is there, and nothing is written. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “when someone else decided the row first, the act is refused” | `row-saw` |
| 2 | “Use mine” is the same act sent again, naming their decision as seen. It is taken over theirs. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “use mine: an act refused for a decision made since is sent again” | `row-saw` |
| 3 | A save that leaves the row as it is records nothing, so it never changes whose decision the row holds. No decision and an empty one are the same. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a save that leaves the row as it is records nothing, seen or not”; [`ActReplies.api.test.ts`](../../../packages/catalog/domain/test/ActReplies.api.test.ts), “a DecideRow that changes the row names its change; the same press again answers 0” | `row-same`, `row-same-untouched-unseen` |
| 4 | A press sent twice is answered as the first time. | [`ActReplies.api.test.ts`](../../../packages/catalog/domain/test/ActReplies.api.test.ts), “the same commandId sent twice returns the first reply”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a press sent twice with a match landing between is answered as the first time” | `row-resend-matched` |
| 5 | An act made before the import's last match is refused `MatchedSince`, whatever it decides. It is never written over what the match left, and the person presses again on the new columns. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an act made on an older matching is refused, whatever it decides”; [`MatchColumn.api.test.ts`](../../../packages/catalog/domain/test/MatchColumn.api.test.ts), “a DecideRow made on the matching before another person's match is refused MatchedSince” | `row-madeon` |
| 6 | The same decision made again after a match is a change of its own. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “the same decision made again on a newer matching is a change” | `row-same-matching` |
| 7 | When the decision its sender saw was taken back since, the act is refused. If an older decision stands there again, the refusal says whose. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a decision its sender saw that was taken back since is no longer there”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “when the decision its sender saw was taken back and an older one is there again” | `row-nolonger`, `row-putback` |
| 8 | An undo takes back only what its sender put there. It stops at another person's decision. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a clear must name the decision it clears”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an undo that puts back another person's decision stops there” | `undo-own` |
| 9 | Each row is its own act, so a refused row leaves the others free. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a stale row leaves the next row free, even when both tabs belong to Dana” | `row-saw` |
| 10 | A confirmed or taken-back import takes no act until it is opened again, and an act made before the confirm is not taken then either. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “on a confirmed import nothing is reviewed, matched, suggested, confirmed again or removed”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an act made before a confirm is not taken after the import is opened again” | `row-open`, `row-opening` |
| 11 | A viewer is refused. A member of another organization is answered as for an import that does not exist. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a viewer changes nothing: no match, suggestion, confirm, remove, row act”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an id no import has, and another organization's import in any state”; [`CatalogApis.api.test.ts`](../../../packages/catalog/domain/test/CatalogApis.api.test.ts), “a viewer is refused every command of either Api”; [`CatalogApis.api.test.ts`](../../../packages/catalog/domain/test/CatalogApis.api.test.ts), “a member of another organization is answered every command” | `row-permitted`, `row-notfound` |
| 12 | Every rule of a row's act holds for every state and input, by proof. | [`Deciding.prove.test.ts`](../../../packages/catalog/domain/test/Deciding.prove.test.ts), “keeps every rule of the import, of the row and its own” | `row-saw`, `row-madeon`, `row-opening` |
| 13 | A match made over one its sender never saw is refused. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a match made over one its sender never saw is refused”; [`MatchColumn.api.test.ts`](../../../packages/catalog/domain/test/MatchColumn.api.test.ts), “a match sent from a screen one match behind is refused MatchedSince” | `match-saw` |
| 14 | Picking the column a field already reads, or none for a field that reads none, records no match and takes nothing back. | [`MatchColumn.api.test.ts`](../../../packages/catalog/domain/test/MatchColumn.api.test.ts), “a hand pick of every column its heading already gave records nothing”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “picked by hand to the very column its heading gave”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “a field that reads no column, said on purpose to read none” | `match-same` |
| 15 | A confirm from a screen that lacks another person's act is refused `ReviewMovedOn` and writes nothing. An import the model has no record of is gone from the app: a confirm sent for it is answered as no such import and writes nothing. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “another person's act lands before the screen's own waiting act”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a confirm is refused until the screen has the match”; [`ConfirmRevision.slow.test.ts`](../../../apps/inventory/test/server/ConfirmRevision.slow.test.ts), “made on an older picture it is refused and writes nothing”; [`ImportGone.slow.test.ts`](../../../apps/inventory/test/server/ImportGone.slow.test.ts), “is answered as gone on every route that takes its id, is in no list, and keeps what is stored of it” | `confirm-seen` |
| 16 | A confirm whose plan was built before the last act is refused `PlanBehind`. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a plan built before the last act may not be confirmed after it” | `confirm-plan` |
| 17 | A confirm that would now do something else than its button said is refused `NotWhatWasShown`, for example when a stored item changed. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a plan that would do something else than the button said is refused”; [`ConfirmDigest.property.test.ts`](../../../packages/catalog/domain/test/ConfirmDigest.property.test.ts), “hashes the same rows and stock in any order, and changes for an edited comparison”; [`ConfirmReplaceChanged.slow.test.ts`](../../../apps/inventory/test/server/ConfirmReplaceChanged.slow.test.ts), “is refused, writes nothing, keeps the edit and names the item” | `confirm-shown` |
| 18 | Of two confirms, one writes. The other is told the import is already imported. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “two presses of Confirm on the same picture, each with its own plan”; [`ConfirmRevision.slow.test.ts`](../../../apps/inventory/test/server/ConfirmRevision.slow.test.ts), “two presses of Confirm on the same picture, sent at once”; [`Endpoints.test.ts`](../../../packages/catalog/domain/test/Endpoints.test.ts), “a confirm writes the ready rows and says so; a second confirm is AlreadyImported” | `confirm-open` |
| 19 | The store's own write refuses another revision, whatever was read before it. | [`ConfirmRevision.slow.test.ts`](../../../apps/inventory/test/server/ConfirmRevision.slow.test.ts), “the write itself refuses another revision, whatever was read before it”; [`Endpoints.test.ts`](../../../packages/catalog/domain/test/Endpoints.test.ts), “is DraftMoved at the revision the write left, and writes nothing” | none |
| 20 | Reader: an accept or undone fix made before its field's column moved is out of force and named. The rest of the decision, every other row and anything made on the new matching stand. | [`StaleDecisions.test.ts`](../../../packages/catalog/domain/test/StaleDecisions.test.ts), “are taken out and named; the rest of the decision”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “an accept: out of force and named when its field moved”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “an undone fix: out of force and named when its field moved” | none |
| 21 | Reader: when the SKU column moved, a Replace, a Keep-stored and a keep of one of two are out of force. A row left out stays left out. | [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “a Replace and a Keep-stored: out of force when the SKU moved”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “a keep of one of two: out of force when the SKU moved”; [`MatchTakeBacks.test.ts`](../../../packages/catalog/domain/test/MatchTakeBacks.test.ts), “a SKU re-match: the Replaces and Keep-storeds” | none |
| 22 | Reader: when another column moved, a Replace or Keep-stored is out of force only where the row's comparison with its stored item changed. It is named by the field that changed it. | [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is taken back only where the row's comparison with its stored item changed”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is judged at each match against the column the field read before it”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is judged on its own field only”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is named by the field whose own move changes the comparison” | none |
| 23 | Reader: a Replace is out of force when its row stops reading under the new columns. | [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is taken back when the row stops reading under the new column”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is taken back when the row agreed with its stored item and stops reading”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “is taken back when one match moves two fields and the row stops reading under both” | none |
| 24 | Reader: a field that lost its column to another field counts as moved. | [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “the unit moved off when Name takes its column”; [`StaleDecisions.test.ts`](../../../packages/catalog/domain/test/StaleDecisions.test.ts), “are stale too when their field only moved off its column” | none |
| 25 | Reader: two matches, away and back, each change the column. What was made before both is out of force, once. | [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “the SKU away and back”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “the unit away and back”; [`StaleDecisions.test.ts`](../../../packages/catalog/domain/test/StaleDecisions.test.ts), “each part is taken once, by the first match after it that changed the column” | none |
| 26 | Reader: the columns at each matching come from the import's own events, one set for each match. | [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “are the staging's, then each match's” | none |
| 27 | What a match took back is named by field and kind, in the review and in the Activity line. The review names its rows in the file's order and counts them all. | [`DraftRows.test.ts`](../../../packages/catalog/domain/test/DraftRows.test.ts), “takes back the parts on it, the group's included, and names them”; [`DraftRows.test.ts`](../../../packages/catalog/domain/test/DraftRows.test.ts), “is written once, in the legacy batch's words”; [`MatchTakeBacks.test.ts`](../../../packages/catalog/domain/test/MatchTakeBacks.test.ts), “a SKU re-match: the Replaces and Keep-storeds”; [`MatchNotices.test.ts`](../../../packages/catalog/web/test/Review/MatchNotices.test.ts), “names the rows a match took back in the file's order”; [`TakeBack.test.ts`](../../../packages/catalog/web/test/Review/TakeBack.test.ts), “names the first ten rows a match took a decision from” | none |

| Letter | Why the case has no holder |
| --- | --- |
| A | No longer a case: nothing is retried against a revision. The model decides one command at a time, in one decision, so there is no gap between reading and writing for another write to fall into, and `DraftBusy` has no counterpart. |
| B | No longer a case: an earlier try's answer was held only by the optimistic write. Its reader went in this branch. |
| C | No longer a case: no save is judged against the stored items or suggestions. A row act records the decision, each match is judged once when its line is written, and a confirm is refused when it would do something else than its button said. |
| D | No longer a case: it read a shape stored before the domain model. [Decision 37](../../../explorations/alchemy-domain/DECISIONS.md), “Start empty”, carries nothing stored in. |
| E | No longer a case: neither an act nor a confirm carries `over`, `madeOn` or `revision` beside its rows. A confirm that sends one is refused with 400. |
| F | No longer a case: a confirm plans from the rows, their decisions and the stored items. A suggestion is a proposal and writes nothing, so one stored meanwhile changes nothing. |
| H | No longer a case: the entry that named only the first 200 rows is no longer asked whose decision a row holds. Each act names the change it saw. |

## Endpoints.test.ts, 11 cases

| Line | Case | Held by |
| --- | --- | --- |
| 59 | a viewer may not stage a file; an editor's upload is an open import with its counts | [`Endpoints.test.ts`](../../../packages/catalog/domain/test/Endpoints.test.ts), same name; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a viewer may not stage a file; an editor stages it, once”, mutant `stage-viewer` |
| 69 | a confirm writes the ready rows and says so; a second confirm is AlreadyImported and writes nothing | 18 |
| 117 | an edit goes up a revision, the same edit again writes nothing, and a stale one is Changed | [`Endpoints.test.ts`](../../../packages/catalog/domain/test/Endpoints.test.ts), same name |
| 149 | a take-back removes the untouched items, keeps and names the edited one, and a second press writes nothing | [`Endpoints.test.ts`](../../../packages/catalog/domain/test/Endpoints.test.ts), same name; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an import never confirmed is not taken back…”, mutant `takeback-standing`; [`TakeBackItems.test.ts`](../../../packages/catalog/domain/test/TakeBackItems.test.ts); [`TakeBack.slow.test.ts`](../../../apps/inventory/test/server/TakeBack.slow.test.ts), “records ImportTakenBack with what D1 counts; pressed again it writes nothing…” |
| 179 | a decision is saved under a new revision, the same one again is not, and leaving a row out counts it | 3 |
| 211 | a confirm made on an older picture is DraftMoved and writes nothing; on the newer one it writes, unsent rows too | 15, 19 |
| 284 | the rules suggest a name from the description, once, with one audit line, and change no row | [`SuggestionPass.api.test.ts`](../../../packages/catalog/domain/test/SuggestionPass.api.test.ts), “with the day's calls used up, the rules answer and the model is not asked”; [`Suggestions.test.ts`](../../../apps/inventory/test/server/Suggestions.test.ts), “the rules answer and say so: a name from each description…”; [`Suggestions.slow.test.ts`](../../../packages/catalog/host/test/Suggestions.slow.test.ts), “a retried pass keeps one scored suggestion and one line…” |
| 345 | the model answers once and leaves one line; with the allowance used the rules answer and no model is asked | [`Endpoints.test.ts`](../../../packages/catalog/domain/test/Endpoints.test.ts), same name |
| 400 | is DraftMoved at the revision the save left, and writes nothing | 19 |
| 428 | a save whose row names a later madeOn, and a confirm naming a later revision, are refused and write nothing | E, 15 |
| 456 | is not applied by a save, which names it, and a confirm that carries it is refused and writes nothing | 5, 15, 20 |

## WaitedRows.test.ts, 26 cases

Two of the 26 are the wrapper `alone`, which ran many named cases. Each of those is listed by its own line.

| Line | Case | Held by |
| --- | --- | --- |
| 114 | decided by somebody else since: not written, named with theirs, and the save's other rows are written | 1, 9 |
| 135 | what is stored is one of those named: written | 1 |
| 150 | a decision that says nothing and no decision are the same, whichever is stored and whichever is named | 3 |
| 177 | cleared while somebody else decided it since: theirs stays; cleared over what was named: gone | 8, 1 |
| 203 | sent twice (the answer was lost): the second changes nothing and names nothing | 4 |
| 222 | Use mine: named again with theirs among them, it is written over theirs | 2 |
| 241 | every row of the save decided otherwise since: nothing is written, and nothing of them is taken back | 1, 9 |
| 269 | a row beside those named in `over`, and a key of `over` that names no row of the save, are not compared | E, 1 |
| 290 | the SKU matched again: the Replace named is stored as nothing, and what is left of the row is written | 5, 21 |
| 313 | another column matched again: taken back where it changed how the row compares, and only there | 5, 22 |
| 339 | several decisions named, the second the one the match rewrote: each is judged | 5 |
| 355 | a cleared row is judged on its revision too, and a revision the draft has not reached is refused | 5, E |
| 424 | a Replace the match left, put back by a colleague since: named, though an item was stocked since | 5, 7 |
| 445 | the same with no item stocked since: named | 5, 7 |
| 462 | a Replace the match took back, its item taken back since: written over what the match left | 5 |
| 483 | the same with the item still there: written | 5 |
| 502 | a colleague's Keep-stored the match took back reads as hers did: named with his, not written | 5 |
| 526 | the same with the colleague's name alone and nothing taken back: named with his | 1 |
| 545 | a colleague's Replace the match took back, a Keep-stored of hers waiting over it: named with his | 5 |
| 563 | a take-back stored before it said which decision it took from cannot say: named, not written | D |
| 597 | her own Replace she took off since, under a closed tab's press over it across a match that took nothing: named, not written | 7, 5 |
| 623 | her own save that did not apply its Replace, its item taken back since: hers, not named | 5, 3 |
| 649 | her own save that did not apply its Replace, an item stocked since: hers, not named | 5, 3 |
| 688 | as each match recorded: the Replace taken and the one that stood are both what the match left | 5 |
| 699 | a match whose take-backs a confirm let go: both named, the one the match did take and the one that stood | 5 |
| 719 | a row past those a match's entry names by row is named, whatever the match did; one it names is written | 5, H |
| 772 | hers and his past them, named as sent after the match: both named, not written | 5, H |
| 854 | a colleague's decision of the row: compared again, and named with theirs | 1, A |
| 865 | a colleague's decision of another row: compared again, and written | 9, A |
| 876 | a colleague's put-back of a row held a moment before: the answer is of one revision, and the row is written | 7, A |
| 891 | a match: compared and judged again against the columns it left | 5, A |
| 911 | a confirm: refused as any save of an import already confirmed is | 10, A |
| 923 | on every try: refused as busy after `draftTries`, with nothing written; without `over`, not at all | A |
| 947 | overtaken on every try by the same person's other tab: the words do not say it was somebody else | A |
| 971 | the store itself answers `moved` for the revision it was compared at, an empty delta included | A, 19 |
| 996 | between the comparison and the write: compared again, and judged by what the match took back, not by the items it changed | 10, A |
| 1034 | one named decision a row or eight, across a match of the cost: the same reviews, a few per save | A |
| 1099 | a viewer is refused; another organization finds no import, and is told nothing of what is stored | 11 |
| 1157 | a colleague's save of exactly what the match left of her Replace: named with it, not written (${sender.name} waits) | 3, 5 |
| 1179 | the same with his screen behind the match, still showing her Replace, and the Replace removed: named | 5, 1 |
| 1194 | the same person sending her save twice, the second after the match: still hers, and written | 4 |
| 1211 | her own other save of what is stored, from another tab: still hers, and written | 3 |
| 1225 | his save of what is stored on the very revision her screen had: named, since it may have come after it | 3 |
| 1244 | his save of what is stored on a revision before the one her screen had: her screen held it, written | 3 |
| 1264 | what a match took back of a colleague's decision she named counts as that decision: written | 5 |
| 1281 | a named decision without the Replace the match took from his: not the one taken from, named | 5, 1 |
| 1298 | a named decision with a part the match took from none: not the one stored, named | 5, 1 |
| 1316 | named as it reads now, a part of his the match took since not named: not his decision, named | 5, 1 |
| 1337 | her own decision as a match left it, named by a press made after the match: still hers, and written | 6 |
| 1356 | her own decision, two matches since, named as her screen showed it after the first: still hers, and written | 5, 6 |
| 1378 | his decision, saved again by her unchanged before the match: his still, named | 3, 5 |
| 1399 | the same decision his, named by her press made after the match: not as the match left it, named | 3, 6 |
| 1416 | her own decision as a match left it, saved again by him unchanged before her screen read it: his too, named | 3, 6 |
| 1437 | the store answers `moved` when a save of what is stored came after the rows were compared | A, 3 |

## WaitedRows.property.test.ts, 1 case

| Line | Case | Held by |
| --- | --- | --- |
| 303 | a row not named was last pressed by its sender or before her screen read it, and stored as a decision she named | 12 |

## StaleDecisions.test.ts, 39 cases

| Line | Case | Held by |
| --- | --- | --- |
| 248 | hold down a take-back a later try finds while the columns are the same (an item changed in between) | B |
| 252 | never hold down a decision made again in between, even to the same choice: it takes the later try's answer | B |
| 258 | hold it down across a save on another row, which moves the revision the match is stamped with and no column | B |
| 262 | hold it down across another person's pick of the column a field already reads, which changes none | B |
| 269 | never hold down a take-back once another person's match changed the columns between two tries | B |
| 287 | a field moved off its column by another field's match moves too, stamped with the same revision | 24, 26 |
| 296 | a field matched by hand to the column it already reads does not move | 14 |
| 301 | the first move of a field matched before moves were kept says from which revision its `was` is known | D |
| 341 | is exact after several re-matches: the `was` of the first move after the revision, else the column now | 26, 22 |
| 373 | ColumnMove generates only valid values | No longer a case: `ColumnMove` has no live writer. The columns at each matching come from the events (rule 26). |
| 396 | are taken out and named; the rest of the decision, and every other row, is applied | 20 |
| 405 | are applied when the row was decided on the revision that has the match, or a later one | 20 |
| 409 | names every accept of every field matched since, on a row decided before any match | 20 |
| 416 | are judged row by row: an old row never makes a newer row's accept stale, and a row named on no revision counts as made on 0 | 20 |
| 429 | are stale too when their field only moved off its column (another field took it), with no choice of its own | 24 |
| 451 | after a SKU re-match: Replace, keep-one-of-two taken back; the rest stands; a newer row stands whole | 21 |
| 470 | after another field's re-match: a Replace only where `changed` names its row, with that field | 22 |
| 489 | is named and not applied by a save, refuses a confirm, and is dropped by the match | 21, 5, 16 |
| 510 | the row's place is open again, a row left out stays left out, at a save, a confirm and the match | 21, 5, 16 |
| 531 | is taken back only where the row's comparison with its stored item changed; the other stands | 22 |
| 545 | is judged against the column the field read on the row's revision, after several re-matches | 22, 26 |
| 569 | is judged on its own field only: an accept or undone fix of a second field matched again changes nothing of it | 22 |
| 628 | is named by the field whose own move changes the comparison, though another field moved too | 22 |
| 684 | is named and not applied by a save, refuses a confirm, and is dropped by the match; the row shows the new value's fix | 20, 5, 16 |
| 707 | its accepts and undone fixes made before are named, refuse a confirm, and are dropped by the match | 24, 5, 16 |
| 758 | takes nothing back at the match: every kind stands, it is said to be a person's choice, and the audit line claims no take-back | 14 |
| 796 | takes nothing back at a save or a confirm of decisions made before it, whatever their kind | 14 |
| 813 | read by an earlier pick: the same pick again writes nothing, and a decision on it stands | 14 |
| 830 | a field that reads no column, said on purpose to read none, changes nothing either | 14 |
| 854 | the SKU: a Replace, a Keep-stored and a keep-one-of-two made before both are taken back | 25 |
| 875 | the unit: an accept and an undone fix made before both are taken back | 25 |
| 925 | is named by a save and refuses a confirm, and the same pick again changes nothing of that | D |
| 950 | is dropped by a further match and named in the view; one made before is still not known after it | D |
| 982 | made after the old match and stored, it is taken back by the next match of that field though the row compares the same, and the entry names it | D |
| 1016 | made after the old match and stored, it stands through a match of another field, and a confirm imports it as made | D |
| 1080 | keep the first try's answer: the item stocked takes nothing back | B, C |
| 1128 | the Replace made again takes the second try's answer: made on the column before, it is taken back | B, 6 |
| 1176 | starts the answers afresh: a take-back its column causes is not held down by the first try's | B, 13 |
| 1219 | a take-back the match causes is not held down by what the first try found | B, 5 |

## MatchTakeBacks.test.ts, 19 cases

| Line | Case | Held by |
| --- | --- | --- |
| 90 | a SKU re-match: the Replaces and Keep-storeds, and the keeps of one of two, each with its rows | 21, 27 |
| 157 | names at most 200 rows, the first in the file's order, and counts them all | Rule 27. The limit of 200 rows is gone: the line names the first ten and counts the rest. |
| 199 | is taken back when the row stops reading under the new column, though no difference of that field changed | 23 |
| 237 | is taken back when the row read and agreed with its stored item, and stops reading: no difference on either side | 23 |
| 264 | is taken back when one match moves two fields and the row stops reading under both: the row is judged as a whole | 23 |
| 302 | a field that lost its column to another, a field cleared, and one matched to another column | [`MatchTakeBacks.test.ts`](../../../packages/catalog/domain/test/MatchTakeBacks.test.ts), “whether the field named reads a column after it…” |
| 334 | an entry stored before either was kept still reads, beside one with both | D |
| 361 | the twin's match gives up after `draftTries`, never retrying without end | A |
| 401 | the match and the save answer `DraftBusy`, with nothing written | A |
| 470 | a save and a confirm whose items kept changing say so, not that the import did | A, 17 |
| 522 | a save and a confirm are judged on the rows they set only, and not refused for a key beside them | E |
| 570 | keeps every entry while the import is open: a 101st does not let go of the first | No longer a case: the review reads each match's take-backs from the rows its line was written with (rule 27). No live path writes the draft's own list. |
| 576 | counts only the rows it can name: a taken-back key that is not a row id is neither counted nor named | No longer a case: a row id is decoded before it is stored, and the names come from rows (rule 27). |
| 696 | the save is worked out again, and the item stocked takes nothing back: the Replace stands | C |
| 710 | the confirm is worked out again, the item stocked takes nothing back, and it is imported | 17 |
| 725 | the save is worked out again: storing a suggestion moves no revision, and is still caught | C |
| 737 | the confirm is worked out again, and imported | F |
| 764 | is a schema of its own: an item's id is an ItemId, and nothing read is a value it built | [`MatchTakeBacks.test.ts`](../../../packages/catalog/domain/test/MatchTakeBacks.test.ts), same name |
| 769 | is still so only while the items, the created rows and the suggestions it read are all as read | [`MatchTakeBacks.test.ts`](../../../packages/catalog/domain/test/MatchTakeBacks.test.ts), same name |

## What tests-15 still waits on

`ImportStore` still has `commit`, `takeBack`, `finishReopen` and `removePastTheModel`, because a live path calls each one in
[`Imports.handler.ts`](../../../packages/catalog/domain/src/Import/Imports.handler.ts):

- `commit` and `takeBack` are the only writers of `item`, `importBatch`, `importOutcome`, `importChange` and `importReplaced`.
  The Result step, its download, the review's comparison with stored items, past imports and Take back read those
  tables. Without the two methods a person would confirm an import and see an empty result, and the same file loaded
  again would not find its items already there. [Benjamin decided](../../../explorations/alchemy-domain/decisions/2026-11-30-import-batches-writes-tables-of-its-own.md)
  that moving the Result step onto the model's tables is a later step of its own.
- `finishReopen` opens the stored draft of an import the model holds reopened, where only the draft's own write was cut off.
  `removePastTheModel` removes an open import the model refused to remove because it still holds items in force or holds
  it closed, while the stored tables hold neither. Both leave with those tables. An import the model has no record of is gone from the app:
  [`ImportGone.slow.test.ts`](../../../apps/inventory/test/server/ImportGone.slow.test.ts), “is answered as gone on every route that takes its id, is in no list, and keeps what is stored of it”.

Three checks the audit asked for exist: [`StoryCoverage.test.ts`](../../../packages/catalog/domain/test/StoryCoverage.test.ts) fails on a command or refusal no story names, [`ImportsTwin.test.ts`](../../../apps/inventory/test/server/ImportsTwin.test.ts) imports the
messy sample through the model's Api, and [`DraftRows.test.ts`](../../../packages/catalog/domain/test/DraftRows.test.ts), [`ImportBatches.test.ts`](../../../packages/catalog/domain/test/ImportBatches.test.ts) and [`DraftRowsTwice.slow.test.ts`](../../../apps/inventory/test/server/DraftRowsTwice.slow.test.ts) hand a batch over twice.
