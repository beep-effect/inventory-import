---
type: History
title: "Parts built on the night of 2026-12-01"
description: The pull requests that built parts 9, 10, 12, 15, 18, 23, 26, 30, 31, 35, 36 and 42, where a status's one link cannot hold them all, and what each showed.
from: goals/quality-shortlist-build
---

# Parts built on the night of 2026-12-01

Each part below merged through the gate. Parts 21, 24, 25, 29 and 34 are one pull request each, and their status links it. The
word for parts 9, 10, 12, 15 and 18 is the orchestrator's, under Benjamin's delegation
([decision](../decisions/2026-12-01-the-orchestrator-gives-the-word-for-rows-9-10-12-15-18.md)).

## Part 9, `@beep/openrouter` (answer 12)

- [#576](https://github.com/kriegcloud/inventory-import/pull/576): a spent quota is refused at once, not tried again as
  busy. Not seen against the real API with a spent key.
- [#577](https://github.com/kriegcloud/inventory-import/pull/577): the model asked is never reported as its own fallback.
- [#580](https://github.com/kriegcloud/inventory-import/pull/580): AI turned off is said as off, never as a missing key.
  It was seen on screen on port 1345 with `AI_ENABLED=false` and no key. The assistant read "AI is turned off, so the
  rules answered." The words from before are quoted from main's code, not seen.
- [#581](https://github.com/kriegcloud/inventory-import/pull/581): a reply whose created time is no date is a bad answer,
  not a crash.

## Part 10, `@beep/openrouter` (answer 22)

- [#574](https://github.com/kriegcloud/inventory-import/pull/574): a blank API key decodes to no key, so AI is off. The
  app's host already read a blank key as none, so the screen reads the same before and after. The walk is in a comment
  on the pull request.
- [#575](https://github.com/kriegcloud/inventory-import/pull/575): an infinite attempt timeout or deadline is refused,
  naming the setting.

## Part 12, `@beep/better-auth` (answer 6)

- [#585](https://github.com/kriegcloud/inventory-import/pull/585): an abandoned organization switch aborts its request.
  Not seen on screen. What the screen shows while a switch is pending is part 37's (`@inventory/access-web`), and its
  walk covers it.

## Part 15, `@beep/d1` (answer 24)

- [#582](https://github.com/kriegcloud/inventory-import/pull/582): a batch answered for fewer statements than it sent
  dies, naming both counts.
- [#583](https://github.com/kriegcloud/inventory-import/pull/583): `D1Instant` reads only the text it writes. The audit's
  count for the local stores is in the pull request. **The deployed stages (preview, production) are not audited.**
  That audit is on the morning list, since it needs the Cloudflare account.

## Part 18, `@inventory/model-app` (answer 23)

- [#572](https://github.com/kriegcloud/inventory-import/pull/572): the confirm-plan sweep retries a step that D1 failed in
  SQL, and lets a real defect stop the run.
- [#573](https://github.com/kriegcloud/inventory-import/pull/573): a served event gets the Worker's configured logging,
  beside its OTLP logger.

## Part 23, `@inventory/catalog-domain`, `@inventory/catalog-web` and the app (answer 1)

- [#659](https://github.com/kriegcloud/inventory-import/pull/659): Confirm is refused when an item it would replace was edited after the preview, and says which.
- [#660](https://github.com/kriegcloud/inventory-import/pull/660): the review shows that refusal, naming each changed item, and does not wait for a newer import.
- [#663](https://github.com/kriegcloud/inventory-import/pull/663): a confirm D1 refuses after the model took it lets the next press through.
- [#666](https://github.com/kriegcloud/inventory-import/pull/666): the app's test of that case, with Activity reading one "Import failed, nothing was written" line.

## Part 26, `@inventory/catalog-domain` (answers 19 and 9)

- [#653](https://github.com/kriegcloud/inventory-import/pull/653) (answer 19): a spreadsheet table's kind and format must agree.
- [#651](https://github.com/kriegcloud/inventory-import/pull/651) (answer 9): a search past 200 characters is refused with the length sentence, not a column named
  "undefined".

## Part 30, `@inventory/access-host` and `@inventory/access-domain` (answer 16)

- [#587](https://github.com/kriegcloud/inventory-import/pull/587): a role change records only a real change to a current
  member. Three D1 tests fail on main: a change after a removal, two identical requests, and a change made in between.
  No screen: a race cannot be reached from one screen on purpose.
- [#589](https://github.com/kriegcloud/inventory-import/pull/589): an invited email decodes as the key that sign-up
  compares with. Seen on screen with `SIGN_UP` in upper case with spaces. The screen behaves the same on main, since
  the walk goes through the parser that already normalised.

## Part 31, `@inventory/access-domain` and `@inventory/access-host` (answer 24)

- [#590](https://github.com/kriegcloud/inventory-import/pull/590), [#592](https://github.com/kriegcloud/inventory-import/pull/592),
  [#593](https://github.com/kriegcloud/inventory-import/pull/593), [#594](https://github.com/kriegcloud/inventory-import/pull/594):
  the memory twin orders people, memberships, test accounts and recent Activity as D1 does.
- [#595](https://github.com/kriegcloud/inventory-import/pull/595): sign-in hooks fail as named defects, and a malformed
  membership signs in with no organization.
- [#597](https://github.com/kriegcloud/inventory-import/pull/597): a refused request's warning writes a forged `Origin`
  or `Sec-Fetch-Site` as unreadable.

## Part 33, `@inventory/review` (answers 3, 4, 8, 14, 19 and 9)

Built on 2026-12-02, one pull request per answer.

- [#682](https://github.com/kriegcloud/inventory-import/pull/682) (answer 3): an edit is CellText after trimming.
  Seen on screen: a value of 32,768 characters keeps Save disabled under "A cell holds at most 32,767 characters.";
  at 32,767 the sentence is gone and Save is enabled.
- [#684](https://github.com/kriegcloud/inventory-import/pull/684) (answer 4): history keeps the newest 200 steps and
  every decision, and a group choice's label shortens a long value. Seen on screen: past 210 steps and a reload the
  review kept its state with no failure sentence. The cap itself was not seen, since the model-backed review keeps
  its own history.
- [#685](https://github.com/kriegcloud/inventory-import/pull/685) (answer 8): empty rivals and choices are refused, a
  blank reason or help falls back to the status word or the kind's label, and a Why shows at most 25 words. No
  sample produces these cases, so tests only.
- [#687](https://github.com/kriegcloud/inventory-import/pull/687) (answer 14, nine fixes): IndexedDB refusals are
  `FileNotKept` (open, upgrade, blocked, transaction), the open is interruptible, a cancelled save is aborted, only
  the current save's failure is said, `__proto__` spellings and columns count, and frames are cancelled on unmount.
  Seen on screen with `indexedDB.open` refusing: the review opened, a leave-out of 2 rows survived a reload ("Left
  out 2", "Undo: 2 rows left out"), and no crash.
- [#688](https://github.com/kriegcloud/inventory-import/pull/688) (answer 19, the review's part): a group act names
  each row once, and an ImportChange's source and decider follow its `how`. Problem and ReviewRow were already
  tagged by ui-grammar step 10; RowView waits. No screen.
- [#690](https://github.com/kriegcloud/inventory-import/pull/690) (answer 9, the review's part): the held-row
  download's missing chunk says "A newer version is out. Reload to carry on." with Reload, a defect is logged once
  and said as one, and an interrupt says nothing. Seen on screen with the writer's chunk blocked.

## Part 35, `@inventory/ui` (answers 9 and 13)

- [#673](https://github.com/kriegcloud/inventory-import/pull/673) (answer 9): the upload, the grid's clipboard and the row toasts say the app's own sentence, never a
  thrown text.
- [#675](https://github.com/kriegcloud/inventory-import/pull/675) (answer 13): the screen kit's 17 fixes, so the latest thing the person did wins.

## Part 36, `@inventory/client` (answers 6 and 16)

- [#667](https://github.com/kriegcloud/inventory-import/pull/667) (answer 6): a pending edit stays with the organization it was made in. The rest of answer 6 is access-web's, part 37.
- [#669](https://github.com/kriegcloud/inventory-import/pull/669) (answer 16): the 13 client findings: one crash report per failure, requests that cancel as asked, and
  a lost save said truly.

## Part 42, `@inventory/catalog-domain` and `@inventory/catalog-web` (keep or replace)

- [#676](https://github.com/kriegcloud/inventory-import/pull/676): the keep-or-replace question names every value that differs, as stored and as in the file, and each
  button names its own side's values, at most three and then "and N more"
  ([decision](../decisions/2026-12-01-keep-or-replace-shows-the-stored-values.md)). Seen on screen with one field and
  with five, and at 390 px.
- [#678](https://github.com/kriegcloud/inventory-import/pull/678): those values read as Items shows them. Before, "Unit cost is “9.5” in Items, “8.03” in this file";
  after, "Unit cost is “$9.50” in Items, “$8.03” in this file; Quantity on hand is “300 BX” in Items, “295 EA” in this
  file".
