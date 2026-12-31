---
type: History
title: "Twenty runs of the sharing journey"
description: "The 20 runs that passed back to back on one unchanged revision, one more after the Review began to hold its Import button, what was seen in the pictures, and the known limits the readiness goal starts from."
---

# Twenty runs of the sharing journey

The [SPEC](../SPEC.md#acceptance) asks for at least 20 runs of the drills, back to back on one unchanged revision.
[The journey's record](2026-12-30-journey.md) says what each drill does and what was found before these runs.

## The 20 runs

Each run is one whole `bun run beep app journey offline-import-sharing` at `40a3792d8ce4aef9f04a71c9d182c08326a9e661`, on the
shared workstation with a local D1 and Chromium 159. A run starts its own app and removes it at its end. All 20 passed and
none failed. No run was repeated or left out, and there was no earlier series.

| # | Started (UTC) | Ended | Seconds | Result | Confirm requests | At start: spare memory, idle processors, agent runs |
| ---: | --- | --- | ---: | --- | ---: | --- |
| 1 | 22:07:29 | 22:13:27 | 358 | passed | 4 | 22 GiB, 50, 18 |
| 2 | 22:13:27 | 22:19:41 | 374 | passed | 4 | 32 GiB, 50, 10 |
| 3 | 22:19:41 | 22:25:50 | 369 | passed | 4 | 25 GiB, 50, 20 |
| 4 | 22:25:50 | 22:32:04 | 374 | passed | 4 | 22 GiB, 50, 17 |
| 5 | 22:32:04 | 22:38:10 | 366 | passed | 4 | 18 GiB, 48, 18 |
| 6 | 22:38:10 | 22:44:19 | 369 | passed | 4 | 22 GiB, 48, 17 |
| 7 | 22:44:19 | 22:50:26 | 367 | passed | 4 | 26 GiB, 48, 16 |
| 8 | 22:50:26 | 22:56:28 | 362 | passed | 4 | 25 GiB, 50, 13 |
| 9 | 22:56:28 | 23:02:47 | 379 | passed | 4 | 23 GiB, 47, 15 |
| 10 | 23:02:47 | 23:08:33 | 346 | passed | 4 | 26 GiB, 46, 12 |
| 11 | 23:08:33 | 23:14:51 | 378 | passed | 4 | 26 GiB, 50, 11 |
| 12 | 23:14:51 | 23:20:32 | 341 | passed | 4 | 33 GiB, 42, 16 |
| 13 | 23:20:32 | 23:26:46 | 374 | passed | 4 | 35 GiB, 49, 14 |
| 14 | 23:26:46 | 23:32:32 | 346 | passed | 4 | 30 GiB, 43, 18 |
| 15 | 23:32:32 | 23:40:31 | 479 | passed | 4 | 37 GiB, 48, 13 |
| 16 | 23:40:31 | 23:48:15 | 464 | passed | 4 | 35 GiB, 26, 14 |
| 17 | 23:48:16 | 23:55:12 | 416 | passed | 4 | 37 GiB, 26, 12 |
| 18 | 23:55:12 | 00:01:37 | 385 | passed | 4 | 23 GiB, 41, 9 |
| 19 | 00:01:37 | 00:07:37 | 360 | passed | 4 | 19 GiB, 45, 11 |
| 20 | 00:07:37 | 00:13:44 | 367 | passed | 4 | 28 GiB, 47, 7 |

The runs went from 22:07:29 on December 30 to 00:13:44 on December 31. A run took 341 to 479 seconds, with a median of 369.
Runs 15, 16 and 17 were the slowest. Fewer processors were idle when runs 16 and 17 started. Why run 15 was slow was not looked into.

**The time between the runs.** The loop starts a run only when enough memory is free and the checkout is still clean and at
this revision. It never had to wait. No run started more than a second after the one before it had ended.

**What every run read.** The report after the verdict was the same, word for word, in all 20. So were the names and the
order of the 60 pictures.

- Begin, piece, finish, match and edit: each was dropped once before the server had it and answered once without the browser
  getting the answer, and the browser was closed after each. One import, one match and one edit were stored.
- Four imports were confirmed with four Confirm requests. Each of the three imports whose presses the journey counts took one press.
- No request that the journey did not expect.

**What was left afterwards.** No process of a run. The checkout was clean and at the same revision.

**The rest of the revision.** `offline-import-draft` and `inventory-comparison-feed` each passed once on it, just before the
series, at 21:59:53 and 22:03:19. `import-sample` passed on it after the
series, played by `import-series` on an empty app started at 00:14:18. It confirmed 155 items. Its counts are Ready 155, Needs a
decision 24 and Cannot import 21, which add up to the 200 rows read. The series went on with a repeat and a take-back, and Items
went from 0 to 155, 310, 465 and back to 310.

## One more run, with the held Import button

After the series the online Review changed. A press of Import that meets it behind the import now sends nothing, says so and
holds the button until the import has been read again ([#2603](https://github.com/beep-effect/inventory-import/pull/2603)).
Each journey also says for itself whether its site offers sharing, whatever the shell has set
([#2604](https://github.com/beep-effect/inventory-import/pull/2604)).

On `cee19f5972ac187e3cf69a2a9247cdfd36695db1`, which has both, the journey was played once, ending at 01:10:11 UTC on December 31.
It passed in 451 seconds with four Confirm requests, and its report was the same as that of run 1. After it
`inventory-comparison-feed` and `offline-import-draft` each passed once with `INVENTORY_SHARING=on` in the shell.

**No press met a held button in that run.** Each of the three imports whose presses are counted took one press. The run shows that
the journey passes with the change. It does not show the held button, its words or a second press. The pictures of this run
were not looked at.

## What was seen in the pictures

I looked at twelve pictures of run 1 and the same twelve of run 20. The words, counts and values are the same. Only the times
differ, and a button that waits for a read is disabled in one and not in the other.

- **Shared.** "Every choice has its answer", with the match of SKU to Bin X7 and 3846 in row 2 as "Reached the import". Dana's
  Match page has SKU matched "By a person". Elena reads "This import is not here any more".
- **Import refused.** "Nothing was imported", with 2 choices or undos that may not be in the import yet. The page keeps Ready 25.
- **Held.** "Dana Whitfield decided this row in the import. The import reads 290. Yours reads 311.", with "Use mine" and "Use theirs".
- **Both costs.** "$13.45" in Items and "$12.33" in this file, Needs a decision 1, Ready 24, All 25.
- **Own confirm.** The copy is gone and another file can be chosen.
- **A colleague confirmed first.** "This import lacks 2 choices or undos made on this device", each with its reason, and
  "Imported 25 = 25 rows". The copy stays until the late choice is answered, and is gone in the next picture.
- **Sign-out.** It asks first and says "1 file not uploaded."
- **Viewer.** "Read only", sending is paused, and the cells and Undo are disabled.
- **Removed member.** "This membership ended. Its local files and unsent changes were removed."

The pictures of runs 2 to 19 were not looked at. The journey checked their words and stored rows itself.

## Not seen on screen

- **Typed text when the network comes back.** That it stays, and that the header says the page sends while its check waits, is held
  by tests with a simulated tab. No drill of the journey types while the network returns.
- **The copy that waits for a cell.** That it does not go while somebody types, and goes after another tab's press has ended,
  is held by the same kind of test.
- **The held Import button in this journey**, as said above.
- All data is synthetic and all services are local. Nothing hosted was tried.

## Known limits, for readiness step 5

[Step 5 of the readiness goal](../../offline-import-readiness/PLAN.md#step-5-the-page) changes the page these belong to. Read
first [which fields of the prepared record it must keep](2026-12-30-journey.md#for-readiness-step-5).

| Where the limits are written | What they are about |
| --- | --- |
| [Known gaps of the journey](2026-12-30-journey.md#known-gaps-left-as-they-are) | A removal that arrives while the copy goes, two windows side by side, a tab closed in the middle of its press, a late answer in one tab, and an upload under way during the migration |
| [Known limits of the screens](2026-12-30-screens.md#known-and-left-as-it-is) | What signing out asks, the words for a choice after a removal, a setting read as off, and a lock that does not say to sign in |
| [A limit of the worker](2026-12-29-delivery-worker.md#a-known-limit-for-step-7) | Redo of an edit while the draft waits on Match |
| [What the upload binding leaves open](2026-12-29-upload-binding.md#what-stays-open) | A row that can stay after a server stopped, and the migration. Settle the migration before deployments resume |

These were found by the journey or in its reviews and are in none of those lists:

- **A page closed in the middle of its access check stays locked** until the access is checked online. Nothing is lost.
- **One browser has one active member.** Going back to an earlier member takes another preparation, which finds the draft again.
- **A choice typed just after the network went** may read "Sent, not confirmed yet" and not "Waiting to send". It is asked about again
  and recorded once.
- **A new share or a refresh in the same tab can disable the cell being typed in.** The text stays in it.
- **A colleague's Review names the wrong person.** For a row Dana left out, Marcus reads "You left this row out." beside "Changed by
  Dana Whitfield". The online Review draws it, not the offline page.

The journey's record also says that a press of Import can do nothing and say nothing. #2603 ended that.
