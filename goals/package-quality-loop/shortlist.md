---
type: Plan
title: "Package quality loop, the shortlist for Benjamin"
description: Every held finding of the loop, re-checked against main and grouped into AskUserQuestion rounds, four questions a round, the recommendation first, with the law candidates and the beep-effect list.
from: goals/package-quality-loop
---

# The shortlist

Benjamin chose on 2026-11-30 to hear the held findings at the end, as a ranked shortlist ([PLAN](PLAN.md), "Choices made along the way"). This is it. Each of the 257 rows of [held.md](held.md) was re-checked against `main` at bb44ede5 on 2026-12-01 by seven read-only reviewers on Claude Opus 5.5: 103 stand at the cited line, 152 stand at another line, 2 are fixed (the promises law no longer names `Effect.async`; `SIGN_UP` is a secret since #437). The other 255 are settled by the 27 questions below, each finding by exactly one (checked by script). They are ranked by what the person using the app feels first, then by changes to a published or stored contract, then the rest.

held.md keeps each finding's text; the line after each question names where the findings it settles stand on `main` today. A critic pass over the drafted rounds did not run (the spend limit refused it); round 1's seven findings were re-read against `main` by hand and stand as written.

He answered all 27 on 2026-12-01, by dialog, seven rounds; each answer is its own decision file, linked under its question. He chose the recommendation every time. Nothing here is built yet.

## Round 1: import data the person confirms

### Confirm race

1 finding (catalog-domain, Imports.handler.ts:975). Confirm builds its write plan from one read and guards the commit with a different read. If someone edits an item on the Items page between the preview and Confirm, 'Replace by SKU' can overwrite the newer item without a word. What should Confirm do when an item it would replace has changed since the preview?

- **Ask again first (Recommended)**: Confirm refuses and shows the refreshed review, naming each item that changed. The person sees what they would overwrite before anything is written. The item revisions read for the plan go into the commit's atomic guard.
- **Keep the newer item**: Confirm writes the other rows and leaves each changed item as it is. The Result step names those items as kept.
- **Overwrite, but name it**: The file's values replace the newer edit, and the Result step lists every item it overwrote.
- **Leave as is**: A newer edit can still be overwritten silently.

Settles: `packages/catalog/domain/src/Import/Imports.handler.ts:975`.

**His answer (2026-12-01):** Ask again first, the recommendation. [Decision](../../decisions/2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview.md).

### Lead time

1 finding (catalog-domain, CellReading.rules.ts:307) about one kind of row: a vendor lead time above the stored cap (Count). The reader checks only 'whole number, 0 or more' and builds the vendor with checks off, so the row shows Ready. The stored schema then refuses the item, and the failure comes after Confirm instead of in review. What outcome does a row with a lead time over the cap get?

- **Cannot import, cap named (Recommended)**: The row counts as Cannot import, with a reason naming the column, the value and the cap. It is in the left-out download, and the totals still add up before Confirm.
- **Needs a decision**: The row waits with the lead-time cell open for the person to correct. It is not imported until they settle it.
- **Leave as is**: The row reads Ready and then fails at Confirm.

Settles: `packages/catalog/domain/src/Review/CellReading.rules.ts:307`.

**His answer (2026-12-01):** Cannot import, cap named, the recommendation. [Decision](../../decisions/2026-12-01-a-lead-time-over-the-cap-cannot-be-imported-and-the-reason-names-the-cap.md).

### Long values

3 findings (review). Typing a value (ReviewDraft.rules.ts:218), choosing a group value (:214) and a picker's choice (ReviewRegion.schema.ts:474) all accept any length. The decision they write is capped at 32,767 characters (CellText, the spreadsheet cell limit). A longer value throws during the press, so the edit fails without a word. What should happen to a value over 32,767 characters?

- **Refuse in the form (Recommended)**: The cell says it holds at most 32,767 characters and keeps the draft. A choice over the limit is never offered as a button. A spreadsheet cell cannot hold more, so no real file loses anything.
- **Offer a shortened value**: The value is proposed shortened, with before and after shown, for the person to accept or reject.
- **Leave as is**: An over-long edit still fails silently during the press.

Settles: `packages/review/src/ReviewDraft.rules.ts:218`, `packages/review/src/ReviewDraft.rules.ts:214`, `packages/review/src/ReviewRegion.schema.ts:472-474`.

**His answer (2026-12-01):** Refuse in the form, the recommendation. [Decision](../../decisions/2026-12-01-a-value-over-32767-characters-is-refused-in-the-form.md).

### Undo history

2 findings (review, SavedProgress.schema.ts:84 and :56). Saved progress caps undo history at 200 steps and each undo label at 200 characters, but the live review has neither cap. From the 201st edit (or one group choice with a long value), saving progress throws, and from then on a refresh loses the person's work without a word. Which rule?

- **Newest 200, shorter labels (Recommended)**: Live and saved history both keep the newest 200 undo steps, and a label shortens the chosen value with an ellipsis. Row decisions are stored apart from history, so nothing decided is lost; only undo past 200 steps.
- **Keep everything**: Both caps are lifted. Saved progress grows with every edit, which a long session can make large.
- **Leave as is**: Progress silently stops saving after edit 200.

Settles: `packages/review/src/SavedProgress.schema.ts:84`, `packages/review/src/SavedProgress.schema.ts:56`.

**His answer (2026-12-01):** Newest 200, shorter labels, the recommendation. [Decision](../../decisions/2026-12-01-review-history-keeps-the-newest-200-steps-and-labels-shorten-the-value.md).

## Round 2: saves, switching organization, stored import records

### Form saves

11 findings in the shared form package (@inventory/form), for example Form.ts:443. When Save itself fails, the person sees nothing. When the save succeeded but a follow-up callback throws, the form says it failed, which invites a second save. A form-level refusal, or one aimed at a field no longer on screen, shows no words while Save stays blocked. Two open forms of the same kind interrupt each other's save. A draft that fails one field check hides every cross-field rule. Apply the loop's fixes?

- **Apply all 11 (Recommended)**: One pull request to @inventory/form. Every failed Save shows the app's sayError sentence at the form, a success is never reported as a failure, every problem shows at once, and each open form saves on its own.
- **Only the 7 person-visible**: Fix the silent and misattributed failures and the shared submit; leave the validator gating and the cancelled-save marks.
- **Decide one by one**: Each of the 11 comes back as its own question.

Settles: `packages/foundation/ui-system/form/src/Form.ts:443`, `packages/foundation/ui-system/form/src/Form.ts:424`, `packages/foundation/ui-system/form/src/FormHook.component.tsx:292`, `packages/foundation/ui-system/form/src/Form.ts:400`, `packages/foundation/ui-system/form/src/Form.ts:529`, `packages/foundation/ui-system/form/src/Form.ts:529`, `packages/foundation/ui-system/form/src/Form.ts:417`, `packages/foundation/ui-system/form/src/Form.ts:406`, `packages/foundation/ui-system/form/src/Form.ts:348`, `packages/foundation/ui-system/form/src/Form.ts:318`, `packages/foundation/ui-system/form/src/Form.ts:424`.

**His answer (2026-12-01):** Apply all 11, the recommendation. [Decision](../../decisions/2026-12-01-the-shared-form-applies-all-eleven-save-fixes.md).

### Org switch

7 findings about switching organization and signing in as another account, for example client Optimistic.atoms.ts:59: an edit still pending when the person switches is drawn on the new organization's screen. Its receipt can be sent with the new organization's reads (Model.atoms.ts:468). A session read already under way can unblock writes mid-switch (Session.atoms.ts:436). A second pick can land after the newer one (:688). An abandoned switch still completes (BetterAuthClient.service.ts:75). 'Sign in as' can sign the first account out, fail the second, and still say 'Still signed in as' the first (:728). Which rule?

- **Lock until the session answers (Recommended)**: The organization picker is disabled and writes are blocked from the press until the session answers for the chosen organization. A pending edit stays with the organization it was made in. A failed 'sign in as' lands signed out. Nothing is written to the wrong organization.
- **Latest pick wins**: A new pick cancels the earlier request and ignores its answer, with the same tagging of pending edits. More freedom, more states to get right.
- **Leave as is**: Edits can still show on, and leak into, the wrong organization.

Settles: `packages/client/src/Optimistic.atoms.ts:59`, `packages/client/src/Model.atoms.ts:468`, `packages/access/web/src/Session.atoms.ts:436`, `packages/access/web/src/Session.atoms.ts:436`, `packages/access/web/src/Session.atoms.ts:688`, `packages/access/web/src/Session.atoms.ts:728`, `packages/drivers/better-auth/src/BetterAuthClient.service.ts:75`.

**His answer (2026-12-01):** Lock until the session answers, the recommendation. [Decision](../../decisions/2026-12-01-switching-organization-locks-until-the-session-answers.md).

### Upload rows

7 findings in catalog-contract on stored import records, for example UploadHead.value.ts:28: an upload head can name two columns at the same index, and the Match step offers only the first, so the person cannot pick the second heading. A column letter can disagree with its index (StagedColumn.value.ts:21). A column move can point at itself (ColumnMove.value.ts:35), which silently changes which decisions apply. Note rows and take-back entries can repeat. One stored suggestion with an over-long model name aborts the read, and the review loses every suggestion (Suggestion.value.ts:213). Which rule for these records?

- **Check new, read old leniently (Recommended)**: New uploads and writes are refused when they break these rules. Stored records keep reading as they are, and a single bad stored suggestion is dropped instead of hiding all of them.
- **Check on read too**: A stored import with one bad entry fails to open until someone repairs it.
- **Leave as is**: These cases can still mislead the Match step and the review.

Settles: `packages/catalog/contract/src/Staging/values/UploadHead.value.ts:28`, `packages/catalog/contract/src/values/StagedColumn.value.ts:21`, `packages/catalog/contract/src/Import/values/ColumnMove.value.ts:35`, `packages/catalog/contract/src/Suggestion/values/Suggestion.value.ts:213`, `packages/catalog/contract/src/Staging/values/StagedNote.value.ts:25`, `packages/catalog/contract/src/Import/values/ChangeRecord.value.ts:21 (part at 22)`, `packages/catalog/contract/src/Import/values/MatchTakeBack.value.ts:51`.

**His answer (2026-12-01):** Check new, read old leniently, the recommendation. [Decision](../../decisions/2026-12-01-stored-import-records-new-writes-checked-old-read-leniently.md).

### Empty values

4 findings in the review schema, for example ReviewRegion.schema.ts:555. A problem with an empty rivals list makes the row Ready without a word, so a row that may be wrong is auto-accepted, and an empty choices list draws a picker with no answers. An empty left-out reason or empty help text puts an empty Reason cell in the left-out download (words.ts:67, ReviewRegion.schema.ts:106). The 25-word limit on a Why is documented but not enforced (:333). Which rules?

- **Refuse empty lists, blank is absent (Recommended)**: Empty rivals or choices are refused. A blank reason or help text falls back to the status word or the kind's label, so no Reason cell is empty. A Why's 25 words become a display cap, so a model's 26-word evidence never holds a row back.
- **Refuse all of them**: Blank reasons and help are refused too, and a Why over 25 words is refused, which holds rows back over wording.
- **Leave as is**: Rows can still turn Ready silently, and Reason cells can be empty.

Settles: `packages/review/src/ReviewRegion.schema.ts:555-569`, `packages/review/src/internal/draft/words.ts:67`, `packages/review/src/ReviewRegion.schema.ts:106-113`, `packages/review/src/ReviewRegion.schema.ts:333-345`.

**His answer (2026-12-01):** Refuse empty lists, blank is absent, the recommendation. [Decision](../../decisions/2026-12-01-review-refuses-empty-rivals-and-choices-and-a-blank-reason-falls-back.md).

## Round 3: what the person is told

### Failure words

12 findings where a failure reaches the person in the wrong words, for example ui file-upload.tsx:512, which shows a thrown Error.message as is (so do the grid's clipboard and row toasts). Better Auth's own text is shown on the sign-in screen (BetterAuthClient.service.ts:34), and a blank one shows nothing (authWords.ts:19). An agent refused for its role gets no next step (Actor.context.ts:55). The search-length refusal names a column 'undefined' (TableView.test.ts:179). An interrupted organization create says 'Something went wrong' (SignIn.screen.tsx:76). After a deploy, a missing code chunk says 'Try again', which cannot work, in four places (Session.atoms.ts:64, ResultStep.screen.tsx:173, ReviewRegion.atoms.ts:624, BetterAuthClient.service.ts:110). One rule?

- **App words, Reload for chunks (Recommended)**: Every failure shows an app-owned sentence with its cause logged. A missing chunk says a newer version is out and offers Reload. The agent refusal adds 'Do this yourself to continue.' Better Auth refusals map by code to app sentences, keeping wrong-password only if it already meets the standard.
- **Keep provider text**: Fix the raw Error.message, chunk and blank cases, but keep showing Better Auth's own sentences.
- **Decide one by one**: Each of the 12 comes back as its own question.

Settles: `packages/foundation/ui-system/ui/src/components/file-upload.tsx:512`, `packages/foundation/ui-system/ui/src/components/data-grid/data-grid-features.ts:1864`, `packages/foundation/ui-system/ui/src/components/data-grid/use-data-grid.ts:278`, `packages/drivers/better-auth/src/BetterAuthClient.service.ts:34`, `packages/access/web/src/internal/authWords.ts:19`, `packages/kernel/src/Actor.context.ts:55`, `packages/catalog/domain/test/TableView.test.ts:179`, `packages/access/web/src/SignIn.screen.tsx:76`, `packages/access/web/src/Session.atoms.ts:64`, `packages/catalog/web/src/ResultStep.screen.tsx:173`, `packages/review/src/ReviewRegion.atoms.ts:623-634`, `packages/drivers/better-auth/src/BetterAuthClient.service.ts:110`.

**His answer (2026-12-01):** App words, Reload for chunks, the recommendation. [Decision](../../decisions/2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload.md).

### Import counts

6 findings where the import's numbers can say something impossible, for example ImportResult.value.ts:95. The result accepts values fixed in 0 rows but 1 cell, or fixed rows that were never written, so the Result step could say values were fixed in no rows. Progress, past-import, event and take-back counts, and the Items page total, accept negatives (Import.read.ts:73, ItemQuery.payload.ts:54, TakeBackState.value.ts:32). A facet range over one item can have two different ends (ItemQuery.payload.ts:165). Refuse impossible counts?

- **Refuse in responses (Recommended)**: Counts are natural numbers and must add up. The stores already compute them consistently, so a real response never breaks; a broken one fails as the response-decode failure the screens already put in words.
- **Negatives only**: Counts become natural numbers, but the cross-field rules (fixed rows, take-back totals, facet ends) are left out.
- **Leave as is**: An impossible number can still reach the Result step or Items page.

Settles: `packages/catalog/contract/src/Import/values/ImportResult.value.ts:95`, `packages/catalog/contract/src/Import/values/ImportResult.value.ts:95 (the cited Import.read.ts:95 has no such check`, `packages/catalog/contract/src/Import/Import.read.ts:73 (progress)`, `packages/catalog/contract/src/Item/ItemQuery.payload.ts:54`, `packages/catalog/contract/src/Item/ItemQuery.payload.ts:164 (spans 161-168)`, `packages/catalog/contract/src/Import/values/TakeBackState.value.ts:32`.

**His answer (2026-12-01):** Refuse in responses, the recommendation. [Decision](../../decisions/2026-12-01-import-counts-are-natural-numbers-that-add-up.md).

### Item fields

3 findings on one kind of record, an item's own fields (catalog-contract ItemFields.value.ts). The name is promised trimmed, but ' Bolt ' is kept (:42). Vendors promise at most one preferred, but two can be stored (:90). Tags promise lower case, each once, but ['Fragile', 'Fragile', ''] is stored (:78). The Items page shows what is stored. Which rule?

- **Enforce on writes (Recommended)**: Item edits trim the name, refuse a second preferred vendor, and lower-case and de-duplicate tags. Items already stored keep reading as they are, with tags normalised on read.
- **Enforce and migrate**: A one-off migration also rewrites stored items to the rule.
- **Fix the descriptions only**: The descriptions are changed to say what the schema accepts. No behaviour changes.

Settles: `packages/catalog/contract/src/Item/values/ItemFields.value.ts:42 (description at 47)`, `packages/catalog/contract/src/Item/values/ItemFields.value.ts:90`, `packages/catalog/contract/src/Item/values/ItemFields.value.ts:78`.

**His answer (2026-12-01):** Enforce on writes, the recommendation. [Decision](../../decisions/2026-12-01-item-name-preferred-vendor-and-tags-enforced-on-writes.md).

### AI off words

7 findings on what the person is told when AI cannot answer, for example OpenRouter.test.ts:836: the quota test uses a transport production does not, so in production an 'insufficient quota' 429 is retried three times as busy and the person waits. With AI_ENABLED false and no key, the admin is asked for a key (OpenRouter.schema.ts:186). A malformed provider reply crashes instead of giving the usual AI-unavailable sentence (plan.ts:178, OpenRouter.service.ts:109). A requested model whose name starts like a fallback's is reported as a fallback (plan.ts:183). AiUnavailable says a bad answer is not retryable, while its sentence says 'try again' (AiUnavailable.rejection.ts:38). Apply?

- **Apply as proposed (Recommended)**: Quota counts as refused and AI unavailable is said at once, tested on the production transport. Turning AI off takes precedence over a missing key. Malformed replies get the bad-answer sentence. An exact primary match wins. The description says a bad answer may be retried.
- **Keep quota as busy**: Apply the rest, but keep retrying a quota 429 as busy.
- **Decide one by one**: Each of the 7 comes back as its own question.

Settles: `packages/drivers/openrouter/test/OpenRouter.test.ts:836`, `packages/drivers/openrouter/test/OpenRouter.test.ts:836`, `packages/drivers/openrouter/src/OpenRouter.schema.ts:186`, `packages/drivers/openrouter/src/internal/plan.ts:178`, `packages/drivers/openrouter/src/OpenRouter.service.ts:109`, `packages/drivers/openrouter/src/internal/plan.ts:183`, `packages/catalog/contract/src/Answer/AiUnavailable.rejection.ts:38 (domain call now packages/catalog/domain/src/Answer/Answerer.port.ts:131)`.

**His answer (2026-12-01):** Apply as proposed, the recommendation. [Decision](../../decisions/2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once.md).

## Round 4: screen plumbing the person feels

### Table screens

17 findings in the shared screen kit (@inventory/ui) behind every table, search and upload, for example use-data-table.ts:335: after Back, a filter typed earlier is written over the filters Back restored. A stale search draft can reappear and be sent (TableSearch.atoms.ts:150). A finished upload flips back to 'uploading' or keeps an old 'Error' (file-upload.tsx:478, :112). A slow step check moves the stepper after a newer click (stepper.tsx:415). A link with '?' in the search loses part of it (Route.atoms.ts:37). A closing tour steals focus from a reopened one, and page scroll and selection are not restored. Values like '__proto__' or 'constructor' break facets and filters. Apply the loop's fixes?

- **Apply all 17, latest wins (Recommended)**: One pull request to @inventory/ui. The latest thing the person did wins, a change from elsewhere discards stale drafts, body styles are restored exactly, and malformed entries are dropped where they enter.
- **Only the 12 person-visible**: Leave the five crash-path and input-check fixes for later.
- **Decide one by one**: Each of the 17 comes back as its own question.

Settles: `packages/foundation/ui-system/ui/src/hooks/use-data-table.ts:335`, `packages/foundation/ui-system/ui/src/hooks/use-data-table.ts:412`, `packages/foundation/ui-system/ui/src/internal/TableSearch.atoms.ts:150`, `packages/foundation/ui-system/ui/src/internal/TableSearch.atoms.ts:137`, `packages/foundation/ui-system/ui/src/Route.atoms.ts:37`, `packages/foundation/ui-system/ui/src/hooks/use-data-table.ts:491`, `packages/foundation/ui-system/ui/src/components/file-upload.tsx:112`, `packages/foundation/ui-system/ui/src/components/file-upload.tsx:478`, `packages/foundation/ui-system/ui/src/components/stepper.tsx:415`, `packages/foundation/ui-system/ui/src/components/tour.tsx:458`, `packages/foundation/ui-system/ui/src/components/tour.tsx:480`, `packages/foundation/ui-system/ui/src/components/data-grid/use-data-grid.ts:1464`, `packages/foundation/ui-system/ui/src/components/data-table/data-table-utils.ts:343`, `packages/foundation/ui-system/ui/src/hooks/use-data-table.ts:398`, `packages/foundation/ui-system/ui/src/ListTable.component.tsx:88`, `packages/foundation/ui-system/ui/src/components/data-grid/data-grid-utils.ts:112`, `packages/foundation/ui-system/ui/src/components/file-upload.tsx:473`.

**His answer (2026-12-01):** Apply all 17, latest wins, the recommendation. [Decision](../../decisions/2026-12-01-the-screen-kit-applies-all-seventeen-fixes-and-the-latest-action-wins.md).

### Review screen

9 findings in the review screen's own behaviour (@inventory/review), for example SavedProgress.hook.ts:43. In a private window, or with storage off, saving progress crashes instead of quietly not saving, and a blocked open from a second tab hangs the resume forever. A cancelled save can still write back a file the person dropped. A stale save failure shows 'file not kept' beside a replacement file (:207). A column or spelling named '__proto__' drops a cell write or picks the wrong facet label (standing.ts:191, ReviewRegion.atoms.ts:307). Focus moves and grid redraws run after the region unmounts. Apply?

- **Apply all 9 (Recommended)**: One pull request to @inventory/review. Saving fails quietly where storage is off, a cancelled write is aborted, only the current save's failure is shown, keys go in a HashMap, and pending frames are cancelled on unmount.
- **Only the 7 person-visible**: Leave the abort-on-cancel and grid-frame fixes.
- **Decide one by one**: Each of the 9 comes back as its own question.

Settles: `packages/review/src/SavedProgress.hook.ts:40-47`, `packages/review/src/SavedProgress.hook.ts:43-44`, `packages/review/src/SavedProgress.hook.ts:207-216`, `packages/review/src/internal/draft/standing.ts:191`, `packages/review/src/ReviewRegion.atoms.ts:307`, `packages/review/src/ReviewRegion.atoms.ts:307`, `packages/review/src/internal/atoms/regionTable.ts:194-207`, `packages/review/src/SavedProgress.hook.ts:59-65`, `packages/review/src/internal/ReviewGrid.atoms.ts:454`.

**His answer (2026-12-01):** Apply all 9, the recommendation. [Decision](../../decisions/2026-12-01-the-review-screen-applies-all-nine-fixes.md).

### File readers

26 findings in the two file readers every import goes through (@beep/xlsx 19, @beep/csv 7), for example xlsx sheet.ts:561: a blank shared-string index shows the sheet's first string in that cell, a silent wrong value. An hour of 99 rolls into another valid-looking date (sheet.ts:574). A style index of -1 turns a number into a date with no warning (:481). A serial past year 9999 in a 1904 workbook fails the whole import (XlsxSerial.schema.ts:104). A valid workbook whose main part has another name is called not-a-workbook. A part that is not a worksheet reads as an empty sheet. A file the writer produced fails its own cell limit. The rest turn crashes into typed errors and close CSV cap gaps. Which rule?

- **Unreadable cell, with warning (Recommended)**: Any value the reader cannot read faithfully becomes an unreadable cell that the review shows with its reason, never a wrong value or a failed import. maxCellChars measures decoded text. A selected alias sheet is refused as malformed. All 26 fixes go in one pull request per package.
- **Fail the whole file**: Any such cell refuses the file with a typed error naming the cell. Simpler, but one bad cell blocks every other row.
- **Decide one by one**: Each of the 26 comes back as its own question.

Settles: `packages/foundation/modeling/xlsx/src/internal/sheet.ts:561`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:574`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:481`, `packages/foundation/modeling/xlsx/src/XlsxSerial.schema.ts:104`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:180`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:359`, `packages/foundation/modeling/xlsx/src/internal/workbookPart.ts:276`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:500`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:538`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:177`, `packages/foundation/modeling/xlsx/src/XlsxCell.schema.ts:252`, `packages/foundation/modeling/xlsx/src/internal/sheet.ts:582`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:216`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:567`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:567`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:321`, `packages/foundation/modeling/xlsx/src/XlsxWorkbook.schema.ts:470`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:246`, `packages/foundation/modeling/xlsx/src/Xlsx.ts:248`, `packages/foundation/modeling/csv/src/internal/machine.ts:638`, `packages/foundation/modeling/csv/src/internal/machine.ts:633`, `packages/foundation/modeling/csv/src/Csv.ts:409`, `packages/foundation/modeling/csv/src/Csv.ts:503`, `packages/foundation/modeling/csv/src/Csv.ts:514`, `packages/foundation/modeling/csv/src/Csv.ts:497`, `packages/foundation/modeling/csv/src/internal/machine.ts:291`.

**His answer (2026-12-01):** Unreadable cell, with warning, the recommendation. [Decision](../../decisions/2026-12-01-a-cell-the-readers-cannot-read-faithfully-is-unreadable-with-its-reason.md).

### Web & access

26 findings across the browser client, people, sign-in and upload plumbing, for example access-host PeopleStore.adapter.ts:119: a role change racing a removal updates the removed person and logs it in Activity, and two identical requests log the change twice. An invited email in upper case never matches, so that person is locked out (SignUpRule.value.ts:38). A large upload piece passes the character check but breaks D1's byte limit and answers 500 instead of a sentence (importUploads.ts:230). Permanent upload refusals are retried with backoff (Upload.atoms.ts:136). One crash shows two reference codes (SayError.rules.ts:391). A prediction failure can stop a press reaching the server (Model.atoms.ts:146). The import page placeholder can show a different step from the page (Workspace.component.tsx:116). Apply?

- **Apply all 26 (Recommended)**: One pull request per package, with the recommendations as written. Activity records only real changes to current members, invited emails are normalised, upload failures reach the person in words, and the client mirrors Alchemy's number shapes.
- **Only the 16 person-visible**: Leave the 10 developer-side ones (cancellation signals, status checks, tab id, number parity, the test).
- **Decide one by one**: Each of the 26 comes back as its own question.

Settles: `packages/access/host/src/PeopleStore.adapter.ts:119`, `packages/access/host/src/PeopleStore.adapter.ts:131`, `packages/access/domain/src/People/PeopleStore.port.ts:220 (setRole`, `packages/access/domain/src/Session/values/SignUpRule.value.ts:38`, `packages/catalog/host/src/internal/importUploads.ts:230`, `packages/catalog/host/src/internal/importUploads.ts:198`, `packages/catalog/web/src/Upload.atoms.ts:136`, `packages/catalog/web/src/Upload.atoms.ts:260`, `packages/catalog/web/src/internal/reader.worker.ts:178`, `packages/catalog/web/src/MatchStep.screen.tsx:103`, `packages/catalog/web/src/Notices/values/Notice.value.ts:28`, `packages/access/web/src/SignIn.screen.tsx:314`, `packages/access/web/src/Session.atoms.ts:328`, `packages/client/src/Locks.browser.ts:61`, `packages/client/src/Http.runtime.ts:76`, `packages/client/src/Http.runtime.ts:75`, `packages/client/src/SayError.rules.ts:391`, `packages/client/src/SayError.rules.ts:570`, `packages/client/src/Tab.atoms.ts:30`, `packages/client/src/internal/readFrame.schema.ts:12`, `packages/client/src/Model.atoms.ts:146`, `packages/client/src/Api.atoms.ts:613`, `packages/client/src/internal/receipt.schema.ts:20`, `packages/client/src/internal/consistencyTimeout.schema.ts:22`, `packages/client/test/Reference.test.ts:122`, `apps/inventory/src/web/Workspace.component.tsx:116`.

**His answer (2026-12-01):** Apply all 26, the recommendation. [Decision](../../decisions/2026-12-01-the-client-people-sign-in-and-upload-plumbing-apply-all-twenty-six-fixes.md).

## Round 5: published and stored contracts

### Bad states

12 findings where a published or stored schema accepts combinations the code never builds, for example ReviewRegion.schema.ts:509: a Problem can carry a fix and choices at once, which its own description rules out. A ReviewRow can be both stored and blocked. One group act can keep and leave out the same row (:879). A catalog column can list values or operators its type cannot have, or repeat an id (CatalogColumn.value.ts:23, ColumnCatalog.value.ts:12). A table can be kind csv with an xlsx format (SpreadsheetTable.value.ts:36). A stored assistant conversation entry can mix outcomes. Nothing the person does today produces these. Tighten?

- **Tighten, read stored leniently (Recommended)**: Each becomes tagged cases or a check, with the field names kept. Stored data (saved conversations, old rows) keeps reading, with today's precedence made explicit. RowView and FilterChange wait: one is derived and costly, the other is already refused in words.
- **Tighten all now**: Includes RowView and FilterChange, which costs more contract churn now.
- **Leave as is**: The schemas keep admitting the impossible states.

Settles: `packages/review/src/ReviewRegion.schema.ts:509-571`, `packages/review/src/ReviewRegion.schema.ts:602-672`, `packages/review/src/ReviewRegion.schema.ts:879-900`, `packages/review/src/ReviewRegion.schema.ts:1418-1471`, `packages/review/src/ReviewRegion.schema.ts:1060-1103`, `packages/catalog/contract/src/Assistant/values/CatalogColumn.value.ts:26`, `packages/catalog/contract/src/Assistant/values/CatalogColumn.value.ts:23`, `packages/catalog/contract/src/Assistant/values/ColumnCatalog.value.ts:12`, `packages/catalog/contract/src/Assistant/values/ViewChange.value.ts:43`, `packages/catalog/domain/src/values/SpreadsheetTable.value.ts:36`, `packages/catalog/web/src/Conversation.state.ts:51`, `packages/catalog/web/src/internal/protocol.ts:82`.

**His answer (2026-12-01):** Tighten, read stored leniently, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-schemas-admitting-impossible-states-tightened-stored-data-read-leniently.md).

### API document

14 findings in the published API document (OpenAPI), none changing what the app itself sends, for example SessionState.read.ts:111. Session, people and import fields show no description, because the annotation sits after a default (MappingChoice.value.ts:21) or is dropped by a wrapper (Wire.schema.ts:65). The decisions example shows the decoded shape, not the wire's (DecisionDelta.value.ts:39). 'default: []' is advertised on fields that stay required. List caps of 5 and 50 are described but not set. page and perPage accept '0x10' and '1e2', though they are described as digits (Catalog.contract.ts:273). Apply?

- **Apply all 14 (Recommended)**: Descriptions restored, examples in the wire shape, caps set, and page and perPage digits only, with a 400 otherwise. The app's own links always write digits.
- **Descriptions only**: Skip the three that refuse input (caps, page digits).
- **Leave as is**: The published document stays incomplete.

Settles: `packages/access/contract/src/Session/SessionState.read.ts:111 (features at 60`, `packages/access/contract/src/Session/SessionState.read.ts:60`, `packages/access/contract/src/Session/values/Membership.value.ts:29`, `packages/access/contract/src/People/values/AddPersonProblem.value.ts:49`, `packages/access/contract/src/People/People.payload.ts:29 and :47`, `packages/access/contract/src/People/People.payload.ts:64`, `packages/catalog/contract/src/Import/values/MappingChoice.value.ts:21`, `packages/catalog/contract/src/Catalog.contract.ts:196`, `packages/catalog/contract/src/Import/values/RowDecision.value.ts:63 (flags 63-90)`, `packages/catalog/contract/src/Import/values/DecisionDelta.value.ts:39`, `packages/catalog/contract/src/Import/Import.read.ts:67 (suggestions`, `packages/catalog/contract/src/Import/Import.read.ts:186 (views) and :212 (imports)`, `packages/catalog/contract/src/Catalog.contract.ts:273 (page)`, `packages/kernel/src/Wire.schema.ts:62-72`.

**His answer (2026-12-01):** Apply all 14, the recommendation. [Decision](../../decisions/2026-12-01-the-published-api-document-applies-all-fourteen-fixes.md).

### AI status API

2 findings in the published /system/status document (Api.contract.ts:61 and :117). AiStatus says whether AI is on in three ways (available, provider 'none', an empty routes list). AiCheck names the model twice and types answeredBy wider than it ever returns. Fixing either breaks outside callers. When?

- **Batch in version 2 (Recommended)**: Both changes go out together in one version bump, so callers take one break. Nothing changes today, and the redundancy harms no one.
- **Change now**: Bump the document now for these two alone.
- **Leave for good**: Keep both shapes as published.

Settles: `apps/inventory/src/api/v1/Api.contract.ts:61`, `apps/inventory/src/api/v1/Api.contract.ts:117`.

**His answer (2026-12-01):** Batch in version 2, the recommendation. [Decision](../../decisions/2026-12-01-system-status-shape-changes-wait-for-api-version-two.md).

### Diagnostics

4 findings where an exported diagnostic schema accepts findings its reader never emits, for example csv CsvDiagnostic.schema.ts:126: MixedTerminators with two identical endings. Others are RaggedRecord with zero width and TooManyBytes under its own cap (:104), DuplicateHeader with an empty name (:189), and vocabulary SeveralMarks with keys in any order (Pointer.ts:488). Nothing stores these, and generated tests can pass on impossible findings. Tighten them?

- **Tighten all 4 (Recommended)**: The schemas refuse what the readers never produce, so nothing valid is refused and generated tests stop passing on impossible findings.
- **Leave as is**: The codecs keep admitting impossible findings.

Settles: `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:126`, `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:104`, `packages/foundation/modeling/csv/src/CsvDiagnostic.schema.ts:189`, `packages/foundation/modeling/vocabulary/src/Pointer.ts:488`.

**His answer (2026-12-01):** Tighten all 4, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-diagnostic-schemas-refuse-findings-their-readers-never-emit.md).

## Round 6: settings, deploy, developer-only bulk

### Vocab gate

4 findings in the vocabulary's coherence gate (Rules.rules.ts:671 C10, :426 C6, :770 C14, :351 C4). Rules like 'a scheme has a concept' or 'no class is named twice' are checked by the gate after decoding, instead of being refused by the schema. Where should they live?

- **Keep them in the gate (Recommended)**: One run reports every problem in a vocabulary at once. Nothing changes.
- **Move into the schema**: Decoding refuses at the first problem, and the gate code gets smaller, but one run shows fewer findings.

Settles: `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:671`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:426`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:770`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:351`.

**His answer (2026-12-01):** Keep them in the gate, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-vocabulary-coherence-rules-stay-in-the-gate.md).

### Settings

9 findings where a setting is accepted at start-up and fails later, for example infra Stage.schema.ts:547: a collector address with port 65536 reaches Cloudflare and both Workers. A Turbo cache API with no scheme is written to GitHub (GitHub.stack.ts:285). Blank Cloudflare account ids fail late with a provider error (:149). CI='github' is read two ways (Inventory.stack.ts:195). A blank OpenRouter key fails start-up instead of turning AI off (OpenRouter.config.ts:50). An infinite model timeout is accepted (:89). PublicUrl accepts 'https://app.example?'. Namespace IRIs accept unparseable hosts. Which rule?

- **Refuse at start, name it (Recommended)**: Each setting is decoded at the boundary (URL parse, finite durations, a 32-hex account id, one CI reader using ReferenceCI's grammar, one PREVIEW_ACCESS reader), and a refusal names the variable. A blank OpenRouter key decodes to AI off.
- **Leave as is**: Bad settings keep failing later, far from their cause.

Settles: `packages/drivers/better-auth/src/BetterAuth.config.ts:24`, `packages/drivers/openrouter/src/OpenRouter.config.ts:50`, `packages/drivers/openrouter/src/OpenRouter.config.ts:89`, `packages/foundation/modeling/vocabulary/src/Model.schema.ts:764`, `packages/infra/src/Stage.schema.ts:547`, `packages/infra/src/GitHub.stack.ts:285`, `packages/infra/src/Inventory.stack.ts:195`, `packages/infra/src/GitHub.stack.ts:175`, `packages/infra/src/GitHub.stack.ts:149`.

**His answer (2026-12-01):** Refuse at start, name it, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-settings-are-decoded-at-start-up-and-a-refusal-names-the-variable.md).

### Deploy errors

7 findings where a failure an operator can fix, in deploy or in the model Worker, becomes a crash or is swallowed, for example infra Deployment.config.ts:65: a missing model key, missing preview access or a locked 1Password vault becomes a defect instead of the config error Alchemy prints. An unreadable reference file silently falls back to the committed reference (OpReferences.stack.ts:99), so a deploy can carry the wrong secret reference. The confirm-plan sweep's four retries never fire for D1 failures, and it swallows defects (ConfirmPlanSweep.host.ts:61, :63). Served requests skip the configured logger (Telemetry.layer.ts:115). Apply?

- **Apply all 7 (Recommended)**: Fixable refusals print as config errors that name the step. Only NotFound counts as an absent file. Transient D1 failures retry as a tagged step error, and real defects stay visible.
- **Only the infra ones**: Leave the model Worker's sweep and logging for later.
- **Decide one by one**: Each of the 7 comes back as its own question.

Settles: `packages/infra/src/OpReferences.stack.ts:99`, `packages/infra/src/OpReferences.stack.ts:122`, `packages/infra/src/internal/Deployment.config.ts:65`, `packages/infra/src/InfraStage.service.ts:103`, `apps/model/src/ConfirmPlanSweep.host.ts:63`, `apps/model/src/ConfirmPlanSweep.host.ts:61`, `apps/model/src/Telemetry.layer.ts:115`.

**His answer (2026-12-01):** Apply all 7, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-an-operator-fixable-deploy-failure-is-a-named-config-error.md).

### Rest, bulk

21 developer-only findings across drivers, domain and root config, none of which a person sees today. For example, access-domain PeopleStore.port.ts:164: the in-memory test twin orders people, memberships and Activity differently from D1, so the tests prove a different app. Others: a D1 batch can succeed with fewer answers than statements (D1.service.ts:122); a broken auth setup reports success at start-up (BetterAuth.service.ts:174); the vocabulary gate can crash or run out of stack; raw header text goes into sign-in logs; the PROPERTY_RUNS test type and cache key are missing (vitest.shared.ts:35, :58). Apply the loop's fixes?

- **Apply, one PR per package (Recommended)**: With each row's recommendation as written. The ConceptScheme ordering is deferred and only its description is corrected; D1Instant requires canonical text after a one-off audit.
- **Leave them**: Record them as held and move on.
- **Decide one by one**: Each of the 21 comes back as its own question.

Settles: `packages/drivers/better-auth/src/BetterAuth.service.ts:174`, `packages/drivers/d1/src/D1.service.ts:122`, `packages/drivers/d1/src/D1Instant.schema.ts:36`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:835`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:249`, `packages/foundation/modeling/vocabulary/src/Rules.rules.ts:215`, `packages/foundation/modeling/vocabulary/src/Model.schema.ts:733`, `packages/access/domain/src/People/PeopleStore.port.ts:164 (list`, `packages/access/domain/src/internal/memory.ts:110`, `packages/access/domain/src/People/PeopleStore.port.ts:143 (candidates`, `packages/access/domain/src/Activity/AuditTrailStore.port.ts:52`, `packages/access/domain/src/Session/MemberDirectory.port.ts:81 (actorFor)`, `packages/access/domain/src/Session/MemberDirectory.port.ts:101`, `packages/access/domain/src/Session/MemberDirectory.port.ts:110`, `packages/access/host/src/internal/authOptions.ts:124`, `packages/access/host/src/SignIn.route.ts:117`, `packages/access/host/src/internal/authOptions.ts:227`, `packages/catalog/domain/src/Confirm/ConfirmDigest.rules.ts:150`, `packages/catalog/domain/src/Draft/DraftRows.projection.ts:315`, `vitest.shared.ts:35`, `vitest.shared.ts:58`.

**His answer (2026-12-01):** Apply, one PR per package, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-twenty-one-developer-only-findings-are-fixed-one-pr-a-package.md).

## Round 7: tooling, laws, beep-effect

### Tooling

39 developer-only findings in the repository CLI (@beep/repo-cli, 24) and the ontology gate (@inventory/ontology, 15), for example repo-cli DatabaseDump.task.ts:343: an interrupted database dump leaves behind a file holding every password hash, and says it was removed even when removal failed. Others: a quality check passes with no evidence when its tool prints nothing (Strict.check.ts:387); a ledger law skips on a git error; concurrent runs share scratch folders; pr body and pr footer accept out-of-range PR numbers. In ontology, Reason.service.ts:589: a stopped reasoner can pass an expected-inconsistent check, and a stalled jar download hangs gate 9 (ReasonMachine.service.ts:132). Apply?

- **Apply, one PR each (Recommended)**: With the recommendations as written: a 5-minute download deadline, relative paths resolved, symbol keys refused, canonical pins only, a unique check-log path without a lock, and the advisory hook's lock deferred. The three PrNumber rows are one change.
- **Only dump and false-pass**: Fix the leftover dump file, the false-green checks and the stopped-reasoner pass now; hold the rest.
- **Leave them**: Record them as held.

Settles: `packages/tooling/tool/cli/src/commands/Infra/DatabaseDump.task.ts:343-383`, `packages/tooling/tool/cli/src/commands/Infra/DatabaseDump.task.ts:371-383`, `packages/tooling/tool/cli/test/DatabaseDump.test.ts:230-237`, `packages/tooling/tool/cli/src/commands/Infra/Infra.command.ts:171-177`, `packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts:387-393`, `packages/tooling/tool/cli/src/commands/Laws/internal/ledger.ts:986-996`, `packages/tooling/tool/cli/src/Repo.service.ts:199`, `packages/tooling/tool/cli/src/commands/Pr/SessionSources.service.ts:143`, `packages/tooling/tool/cli/src/commands/Pr/SessionSources.service.ts:253-258`, `packages/tooling/tool/cli/src/commands/Deps/Deps.task.ts:865-891`, `packages/tooling/tool/cli/src/Sync.rules.ts:69`, `packages/tooling/tool/cli/src/commands/Patches/PatchesProve.task.ts:182`, `packages/tooling/tool/cli/src/commands/Mutants/Mutants.task.ts:968-984`, `packages/tooling/tool/cli/src/commands/Check/CheckRunner.task.ts:46`, `packages/tooling/tool/cli/src/commands/Check/CheckRunner.task.ts:79`, `packages/tooling/tool/cli/src/commands/Check/CheckRunner.task.ts:41-45`, `packages/tooling/tool/cli/src/commands/Check/CheckSummary.task.ts:113`, `packages/tooling/tool/cli/src/commands/Quality/Strict.check.ts:341-353`, `packages/tooling/tool/cli/src/commands/Vendor/Vendor.schema.ts:127-130`, `packages/tooling/tool/cli/src/commands/SchemaIdioms/SchemaIdioms.task.ts:43`, `packages/tooling/tool/cli/src/commands/Pr/Pr.command.ts:74`, `packages/tooling/tool/cli/src/commands/Pr/Pr.command.ts:74`, `packages/tooling/tool/cli/src/commands/Pr/Pr.command.ts:74`, `packages/tooling/tool/cli/src/commands/IdiomHook/IdiomHook.task.ts:218-236 (readSeen 91`, `packages/ontology/src/Reason.service.ts:589`, `packages/ontology/src/ReasonMachine.service.ts:132`, `packages/ontology/src/Lift.rules.ts:242`, `packages/ontology/src/Lift.rules.ts:471`, `packages/ontology/src/ReasonMachine.service.ts:182`, `packages/ontology/src/ReasonMachine.service.ts:118`, `packages/ontology/src/ReasonMachine.service.ts:163`, `packages/ontology/src/ReasonMachine.service.ts:144`, `packages/ontology/src/ReasonMachine.service.ts:91`, `packages/ontology/src/commands/Reason.command.ts:39`, `packages/ontology/src/ReasonMachine.service.ts:111`, `packages/ontology/src/Reason.service.ts:71`, `packages/ontology/src/Reason.service.ts:65`, `packages/ontology/test/support/ask.ts:60`, `packages/ontology/src/Lift.rules.ts:542`.

**His answer (2026-12-01):** Apply, one PR each, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-repo-cli-and-ontology-gate-findings-are-fixed-one-pr-each.md).

### Laws

8 law candidates: patterns the loop saw in three packages or more that bun run check could refuse, each starting a ledger at today's count (goals/package-quality-loop/PLAN.md, 'Law candidates'). (1+2) Tests that narrow a Result, Exit or Option by hand, or with expect(...).toBe(true): 381 and 314 lines, one rule. (3) O.match with onSome identity instead of O.getOrElse: 343 lines. (4) Spreading an S.Class or S.Opaque value instead of X.make: needs a typed lint. (5) Union-of-string-literal type aliases instead of LiteralKit: 226 lines. (6) disableChecks: true in .make with no comment: 504 lines. (7) Arrow test bodies returning Effect.gen: 66. (8) A discarded O.map or O.flatMap statement: needs a syntax scan. Which do you start?

- **Start the 4 grep laws (Recommended)**: Start 1+2 as one law, plus 3, 5 and 7. Each is mechanical, counted by git grep, and prints the fix. 4, 6 and 8 wait: they need a typed or syntax scan, or a comment convention settled first.
- **Start all eight**: Every candidate becomes a law with a ledger now, including the typed and syntax scans.
- **Start none now**: The candidates stay listed in PLAN.md.

**His answer (2026-12-01):** Start the 4 grep laws, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-four-law-candidates-start-as-laws.md).

### beep-effect

137 confirmed findings in the four packages vendored from beep-effect (types 10, identity 39, utils 51, schema 37; 85 of them break a stated rule), listed in goals/package-quality-loop/beep-effect.md. For example, types TUnsafe.types.ts:30: an exported Any alias turns off type checking where @beep/utils uses it. None is edited here; fixes come back through bun run beep vendor sync. What should happen with them?

- **One PR per package (Recommended)**: Four pull requests in beep-effect, the 85 rule-breaking findings first, then synced back with bun run beep vendor sync.
- **Issues only**: One beep-effect issue per package listing its findings, fixed later.
- **Leave them**: The list stays in beep-effect.md.

**His answer (2026-12-01):** One PR per package, the recommendation. [Decision](../../explorations/ideal-architecture/decisions/2026-12-01-the-vendored-kit-findings-go-to-beep-effect-one-pr-per-package.md).
