---
type: History
title: Where the 67 slow cases of two writes meeting on an import are held now
description: Each case of the five slow test files about two people at once, the test that holds its rule today and the mutant that breaks it.
---

# Where the 67 slow cases of two writes meeting on an import are held now

The lines and names are those of commit `69445adcb5` (2026-11-26), the version the audit counted. The map was made by
reading the old case and the new one. The tests were not run for it. “Same name” means the case is still there.
In the lists of cases a number is a rule of the first table and a letter a reason of the second.

Rules marked “none” in the last column have no mutant. `packages/catalog/domain/mutants/mutants.json` changes the model's
commands and states only. The reader's rules are held by its own pure tests and a property, and the lines and the
store's write by the tests named.

A map of the endpoint tests over the same rules is in [the 96 endpoint cases](2026-12-25-the-96-endpoint-cases.md).

## The rules, and what holds each

| Rule | What holds | Cases that hold it now | Mutants |
| --- | --- | --- | --- |
| 1 | An act names the decision its sender saw. When another person decided the row since, it is refused with whose decision is there, and nothing is written. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “when someone else decided the row first, the act is refused” | `row-saw` |
| 3 | A save that leaves the row as it is records nothing, so it never changes whose decision the row holds. No decision and an empty one are the same. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a save that leaves the row as it is records nothing, seen or not”; [`ActReplies.api.test.ts`](../../../packages/catalog/domain/test/ActReplies.api.test.ts), “a DecideRow that changes the row names its change; the same press again answers 0” | `row-same`, `row-same-untouched-unseen` |
| 4 | A press sent twice is answered as the first time. | [`ActReplies.api.test.ts`](../../../packages/catalog/domain/test/ActReplies.api.test.ts), “the same commandId sent twice returns the first reply”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a press sent twice with a match landing between is answered as the first time” | `row-resend-matched` |
| 5 | An act made before the import's last match is refused `MatchedSince`, whatever it decides. It is never written over what the match left, and the person presses again on the new columns. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an act made on an older matching is refused, whatever it decides”; [`MatchColumn.api.test.ts`](../../../packages/catalog/domain/test/MatchColumn.api.test.ts), “a DecideRow made on the matching before another person's match is refused MatchedSince” | `row-madeon` |
| 6 | The same decision made again after a match is a change of its own. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “the same decision made again on a newer matching is a change” | `row-same-matching` |
| 7 | When the decision its sender saw was taken back since, the act is refused. If an older decision stands there again, the refusal says whose. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a decision its sender saw that was taken back since is no longer there”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “when the decision its sender saw was taken back and an older one is there again” | `row-nolonger`, `row-putback` |
| 8 | An undo takes back only what its sender put there. It stops at another person's decision. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a clear must name the decision it clears”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an undo that puts back another person's decision stops there” | `undo-own` |
| 9 | Each row is its own act, so a refused row leaves the others free. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a stale row leaves the next row free, even when both tabs belong to Dana” | `row-saw` |
| 10 | A confirmed or taken-back import takes no act until it is opened again, and an act made before the confirm is not taken then either. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “on a confirmed import nothing is reviewed, matched, suggested, confirmed again or removed”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an act made before a confirm is not taken after the import is opened again” | `row-open`, `row-opening` |
| 11 | A viewer is refused. A member of another organization is answered as for an import that does not exist. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a viewer changes nothing: no match, suggestion, confirm, remove, row act”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “an id no import has, and another organization's import in any state”; [`CatalogApis.api.test.ts`](../../../packages/catalog/domain/test/CatalogApis.api.test.ts), “a viewer is refused every command of either Api”; [`CatalogApis.api.test.ts`](../../../packages/catalog/domain/test/CatalogApis.api.test.ts), “a member of another organization is answered every command” | `row-permitted`, `row-notfound` |
| 13 | A match made over one its sender never saw is refused. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a match made over one its sender never saw is refused”; [`MatchColumn.api.test.ts`](../../../packages/catalog/domain/test/MatchColumn.api.test.ts), “a match sent from a screen one match behind is refused MatchedSince” | `match-saw` |
| 14 | Picking the column a field already reads, or none for a field that reads none, records no match and takes nothing back. | [`MatchColumn.api.test.ts`](../../../packages/catalog/domain/test/MatchColumn.api.test.ts), “a hand pick of every column its heading already gave records nothing”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “picked by hand to the very column its heading gave”; [`OutOfForce.test.ts`](../../../packages/catalog/domain/test/OutOfForce.test.ts), “a field that reads no column, said on purpose to read none” | `match-same` |
| 15 | A confirm from a screen that lacks another person's act is refused `ReviewMovedOn` and writes nothing. An import the model has no record of cannot be confirmed at all: the Review screen offers no Confirm there, and a request sent straight to the endpoint is refused and writes nothing. | [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “another person's act lands before the screen's own waiting act”; [`Review.story.test.ts`](../../../packages/catalog/domain/test/Review.story.test.ts), “a confirm is refused until the screen has the match”; [`ConfirmRevision.slow.test.ts`](../../../apps/inventory/test/server/ConfirmRevision.slow.test.ts), “made on an older picture it is refused and writes nothing”; [`ModelFallback.slow.test.ts`](../../../apps/inventory/test/server/ModelFallback.slow.test.ts), “is not confirmed: the press is refused with the words of its page” | `confirm-seen` |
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
| 28 | A match and the take-backs it causes are one write, and writing it twice changes nothing. | [`DraftRows.test.ts`](../../../packages/catalog/domain/test/DraftRows.test.ts), “takes back the parts on it, the group's included, and names them”; [`DraftRowsTwice.slow.test.ts`](../../../apps/inventory/test/server/DraftRowsTwice.slow.test.ts), “a row's accept then a match that moves its field, the match handed twice” | none |

| Letter | Why the case has no holder |
| --- | --- |
| A | No longer a case: nothing is retried against a revision. The model decides one command at a time, in one decision, so there is no gap between reading and writing for another write to fall into, and `DraftBusy` has no counterpart. |
| B | No longer a case: an earlier try's answer was held only by the optimistic write. Its reader went in this branch. |
| C | No longer a case: no save is judged against the stored items or suggestions. A row act records the decision, each match is judged once when its line is written, and a confirm is refused when it would do something else than its button said. |
| D | No longer a case: it read a shape stored before the domain model. [Decision 37](../../../explorations/alchemy-domain/DECISIONS.md), “Start empty”, carries nothing stored in. |
| F | No longer a case: a confirm plans from the rows, their decisions and the stored items. A suggestion is a proposal and writes nothing, so one stored meanwhile changes nothing. |
| G | No longer a case: it tested the harness (`waitingNow`), which is gone. |

## MatchAtomic.slow.test.ts, 24 cases

| Line | Case | Held by |
| --- | --- | --- |
| 324 | a save between the match's read and its batch: the batch writes nothing, the match is worked out again and stamped with the revision it writes | 13, 28 |
| 371 | a match between a save's check and its write: the save is checked again, and its accept is named and not applied | 5 |
| 409 | a save between the match's read and its batch, on a row the match takes back: the save stands, and the take-back lands with the match's own batch | 13, 28 |
| 457 | a save between the match's read and its batch, on rows of every kind the match takes back: every leave-out stands, every take-back is named | 13, 28, 27 |
| 506 | a stored item taken back between the match's read and its batch: the match is judged again against the items as they are | C, 22 |
| 567 | a save on another row and an item stocked between the match's read and its batch: what the first try answered stands | B |
| 618 | another person's match between the match's read and its batch: the answers start afresh, and a take-back its column causes is made | 13 |
| 678 | a match overtaken on every try: refused with DraftBusy after `draftTries` batches, nothing written | A |
| 705 | a stored item created between a save's judgement and its write: the save is worked out again, and the item takes nothing back | C |
| 727 | a stored item created between a confirm's judgement and its batch: the confirm is worked out again, the item takes nothing back, and it is imported | 17 |
| 748 | the confirm's judgement reads item X, X is edited, the confirm is worked out again: nothing is taken back, and X is replaced as edited | 17 |
| 824 | a suggestion stored between a save's judgement and its write: storing it moves no revision, and the save is still worked out again | C |
| 845 | a suggestion stored between a confirm's judgement and its batch: the confirm is worked out again, and imported | F |
| 871 | a created row taken back between a save's judgement and its write, its item under a SKU typed on another row: the save is worked out again | C |
| 918 | a suggestion stored between a save's judgement and its batch, and a column matched before its next try: the take-back the column causes is made | C, 5 |
| 971 | an item stocked between the match's read and its batch, and the same Replace taken back and made again: the one made again is taken back, the one that stood is not | B, C |
| 1034 | a colleague's decision between a save's comparison of a row that waited and its batch: compared again, named with theirs, the other row written | 1, 9 |
| 1061 | a match between a save's comparison of a row that waited and its batch: compared again, and written | 5 |
| 1076 | a confirm between a save's comparison of a row that waited and its batch: refused, and nothing of it written | 10 |
| 1097 | a save of rows that waited overtaken on every try: refused with DraftBusy after `draftTries` batches, nothing written; a live one is not | A |
| 1130 | a colleague's save of exactly what is stored between a save's comparison of a row that waited and its batch: it moves no revision, and the save is compared again | 3 |
| 1154 | a test starts with nothing waiting, and may leave entries, a count and a stand-in behind (one) | G |
| 1161 | a test starts with nothing waiting, and may leave entries, a count and a stand-in behind (two) | G |
| 1170 | compared again, and judged by what the match took back, not by the items the take-back changed | 10 |

## WaitedRows.slow.test.ts, 24 cases

| Line | Case | Held by |
| --- | --- | --- |
| 118 | decided by somebody else since is named with theirs and not written; the save's other rows are written | 1, 9 |
| 170 | finds its own decision, set or cleared: nothing changes, and nothing is named | 4, 8 |
| 197 | what the match took back of a decision named is nobody's; a colleague's own put-back is his | 5, 7 |
| 226 | a viewer is refused; another organization finds no import, and is told nothing of what is stored | 11 |
| 299 | a Replace the match left, put back by a colleague since: named with his, the item notwithstanding | 5, 7 |
| 318 | a Replace the match left, put back by a colleague since: named with his | 5, 7 |
| 333 | a Replace the match took back: written over what the match left, the item gone notwithstanding | 5 |
| 352 | a Replace the match took back: written over what the match left | 5 |
| 383 | the Replace the match took and the one that stood are both what the match left: written | 5 |
| 395 | not known: named, the Replace the match took and the one that stood alike | 5 |
| 417 | what the match left of his reads as hers would: named with his, not written | 5 |
| 437 | nothing taken back: named with his | 1 |
| 454 | a Keep-stored of hers waiting over it: named with his, not written | 5 |
| 476 | cannot say: named, not written | D |
| 495 | its item taken back since: what her save stored is hers, and the row is written | 5, 3 |
| 555 | named with what is stored, not written; who it is credited to stays | 3 |
| 580 | he removes the Replace his screen still shows: what is stored stays, and her row is named | 5, 1 |
| 599 | the second after the match changes nothing and leaves it hers: written | 4 |
| 621 | from another tab, after the match: still hers, written | 3 |
| 637 | it may have come after her screen read it: named, not written | 3 |
| 659 | what her save stored is hers, and the row is written | 5, 3 |
| 686 | named as her screen showed it between two matches: hers, and written; his, after both, named | 5, 6 |
| 714 | named as she sent it by her press made after both matches: hers, and written | 6 |
| 731 | saved again unchanged by the other one of them: not hers, named | 3, 6 |

## Rematch.slow.test.ts, 15 cases

| Line | Case | Held by |
| --- | --- | --- |
| 218 | is named and not applied by a save, refuses a confirm, and is dropped by the match | 21, 5, 16 |
| 247 | does not make the import read as busy: the rule is judged and said as without it | No longer a case: a confirm no longer judges decisions against suggestions. The stored one that breaks a rule is left out of the list: [`Suggestions.slow.test.ts`](../../../packages/catalog/host/test/Suggestions.slow.test.ts), “leaves out a stored suggestion that breaks a rule written since, and lists the others”. |
| 263 | the row's place is open again, a row left out stays left out, at a save, a confirm and the match | 21 |
| 283 | is taken back only where the row's comparison with its stored item changed; the other stands | 22 |
| 300 | is judged against the column the field read on the row's revision, kept in the draft's moves | 22, 26 |
| 326 | is named and not applied by a save, refuses a confirm, and is dropped by the match; the row shows the new value's fix | 20, 5, 16 |
| 351 | its accepts and undone fixes made before are named, refuse a confirm, and are dropped by the match | 24, 5, 16 |
| 372 | is kept by field and kind, named in every view, counted in the audit line, and let go at the confirm | 27 |
| 425 | is taken back by the match, though no difference of that field changed | 23 |
| 457 | is taken back by the match and by a save made before it, and the entry says what was matched and reads | 23, 5 |
| 487 | is still named, beside one that says both | D |
| 515 | takes nothing back, whatever the kind: at the match, at a save and at a confirm of what was made before | 14 |
| 585 | moved twice: a decision of each kind made before both picks is named, refuses a confirm, and is dropped | 25, 5, 16 |
| 629 | is named by a save, refuses a confirm, and is dropped by a further match and named in the view | D |
| 699 | stands through a match of another field, and a confirm imports it as made, not judged again | D |

## StaleAccepts.slow.test.ts, 1 case

| Line | Case | Held by |
| --- | --- | --- |
| 21 | is not applied by a save, which applies the rest and names it; and a confirm that carries it writes nothing | 5, 20, 15 |

## ConfirmRevision.slow.test.ts, 3 cases

All three are still in the file, under the names in rules 15, 19 and 18.

| Line | Case | Held by |
| --- | --- | --- |
| 35 | made on an older picture it is refused and writes nothing; made again on the newer one it writes, unsent rows too | 15 |
| 98 | the write itself refuses another revision, whatever was read before it | 19 |
| 157 | of two confirms of the same picture sent at once, one writes and the other is told so | 18 |

## What left with this branch

The second reader of what a match takes back, `withoutStaleDecisions` and its earlier tries, is removed. One reader is left, in
[`Rematch.rules.ts`](../../../packages/catalog/domain/src/Import/Rematch.rules.ts).

What a judgement read of the stored items (`ItemsAsRead`) stays, and so does the check of it in the write's own batch.
The finishing of a confirm that was cut off before its write needs both: it writes only while the items are as they
were read. [`WriteLimits.slow.test.ts`](../../../apps/inventory/test/server/WriteLimits.slow.test.ts) holds the check
at its largest: “the confirm checks everything its judgement read, however much that is, and is written”.
