---
type: History
title: "Twenty runs of the feed journey"
description: "Twenty runs of the earlier drills and what they did not show, the series before that ended at a failed run, what each drill does now and what was read on screen."
---

# Twenty runs of the feed journey

The [SPEC](../SPEC.md#acceptance) asks for at least 20 runs of the crash, race and refetch drills, back to back on one
unchanged revision. Runs 1 to 20 below did that on `e757994ccb`. All 20 passed and none failed.

**They ran the drills as they were then.** A review of the journey found that some drills proved less than this page said, and
the drills were made stronger afterwards. The 20 runs did not show these things:

- **A change made while Electric was down.** The cost was stored after Electric had come back. A copy that skipped the
  changes of the gap would have passed.
- **That a refused copy leaves the screen alone.** The page was often read before it had asked its copy again.
- **An edit that survives the crash.** The quantity was typed after the crash drill.
- **A change applied a second time.** The pass after the crash only acknowledged and pruned.
- **An organization that stops alone,** at an unreadable or a missed change, and **a session that ended.** Neither was in the journey.
- **A feed of somebody else.** The journey asked whether one was there before it held the lock that starts one. A feed started in
  that moment could have been taken for its own and removed. None of the runs met one.

[What the drills do](#what-the-drills-do) describes them as they are now. The 20 runs of those are still to be made and are not on this page yet.

## The 20 runs of the earlier drills

Each run is one whole `bun run beep app journey inventory-comparison-feed` at `e757994ccb`, on the shared workstation
with a local D1, PostgreSQL 18, Electric and Chromium 159. A run starts its own services and removes them at its end.
First sync is the time from choosing the file to the comparison on screen, see
[the costs](2026-12-29-what-the-feed-costs-an-import.md#first-sync).

| # | Started (UTC) | Seconds | Result | First sync | Relay passes | Load at start and end |
| ---: | --- | ---: | --- | ---: | ---: | --- |
| 1 | 03:44:15 | 338 | passed | 5,672 ms | 471 and 368 ms | 66 (35 GiB free), 56 |
| 2 | 03:49:53 | 338 | passed | 5,764 ms | 518 and 474 ms | 56 (34 GiB free), 78 |
| 3 | 03:55:31 | 308 | passed | 4,776 ms | 627 and 282 ms | 78 (38 GiB free), 52 |
| 4 | 04:00:39 | 276 | passed | 1,030 ms | 356 and 160 ms | 52 (45 GiB free), 43 |
| 5 | 04:05:15 | 322 | passed | 1,318 ms | 387 and 348 ms | 43 (34 GiB free), 59 |
| 6 | 04:10:37 | 301 | passed | 6,296 ms | 677 and 378 ms | 59 (44 GiB free), 52 |
| 7 | 04:15:38 | 238 | passed | 6,794 ms | 373 and 227 ms | 52 (41 GiB free), 31 |
| 8 | 04:19:36 | 266 | passed | 6,761 ms | 929 and 188 ms | 31 (38 GiB free), 28 |
| 9 | 04:24:02 | 277 | passed | 891 ms | 524 and 183 ms | 28 (42 GiB free), 32 |
| 10 | 04:28:39 | 255 | passed | 741 ms | 372 and 338 ms | 32 (39 GiB free), 29 |
| 11 | 04:32:54 | 261 | passed | 764 ms | 521 and 256 ms | 29 (34 GiB free), 37 |
| 12 | 04:37:15 | 242 | passed | 720 ms | 216 and 1,331 ms | 37 (37 GiB free), 36 |
| – | 04:41:17 | 109 | cut short, not counted | – | – | 36, – |
| 13 | 04:45:01 | 281 | passed | 5,771 ms | 2,625 and 651 ms | 41 (48 GiB free), 54 |
| 14 | 04:49:43 | 257 | passed | 6,243 ms | 320 and 243 ms | 54 (50 GiB free), 54 |
| 15 | 04:54:00 | 280 | passed | 1,607 ms | 328 and 530 ms | 54 (47 GiB free), 66 |
| 16 | 04:58:40 | 245 | passed | 928 ms | 328 and 247 ms | 66 (54 GiB free), 44 |
| 17 | 05:02:46 | 251 | passed | 6,265 ms | 353 and 260 ms | 44 (44 GiB free), 43 |
| 18 | 05:06:57 | 232 | passed | 6,335 ms | 324 and 275 ms | 43 (45 GiB free), 41 |
| 19 | 05:10:49 | 262 | passed | 5,780 ms | 364 and 227 ms | 41 (53 GiB free), 45 |
| 20 | 05:15:11 | 237 | passed | 6,798 ms | 259 and 208 ms | 45 (51 GiB free), 48 |

The runs went from 03:44:15 on December 30 to 05:19:08. One stands in the list without a number. The program that had started the
series restarted at about 04:43 and ended the run after its crash drill. Its record says "INTERRUPTED", with no verdict,
and it removed its own services. Run 13 started at 04:45:01 on the same revision. Between the other runs nothing happened.

The load is the one-minute average on 48 threads. Type checks and tests of other work ran at the same time. SPEC and
PLAN set no time for a run.

`main` at `ef90445bd3` was not part of this revision. It landed during the runs.

## One more run after the merge

After the 20 runs, `main` changed the offline page's worker, its local database and the way they start. The branch took that
in, and the journey ran once more at `f8b033d049`. It started at 05:48:58 on December 30, took 260 seconds and passed with
a first sync of 6,260 ms. It is not one of the 20. `offline-import-draft` passed on that revision too.

I looked at six of its pictures. With the relay held, the review reads Ready 24 and Already there 1, and SHH-9574 is
"Inventory check pending". After the relay it reads Ready 23, Needs a decision 1 and Already there 1, with "$13.45" in Items
and "$12.33" in this file. After the page was reopened and after the log was replaced, the costs are $16.75 and $18.95 and the
typed 3846 is still there. The failed check offers "Check again" alone, and the removed member reads that the membership ended.

## The first series, which does not count

An earlier series ran at `1cebe67cf2` and ended at its 13th run. Twelve runs passed. Because the repair changed the
revision, none of them counts and the series above started again from 1.

| # | Started (UTC) | Seconds | Result | First sync |
| ---: | --- | ---: | --- | ---: |
| 1 | 23:05:51 | 232 | passed | 7,816 ms |
| 2 | 23:09:43 | 235 | passed | 7,292 ms |
| 3 | 23:13:38 | 232 | passed | 631 ms |
| 4 | 23:17:30 | 235 | passed | 600 ms |
| 5 | 23:21:25 | 241 | passed | 6,878 ms |
| 6 | 23:25:26 | 229 | passed | 7,794 ms |
| 7 | 00:41:46 | 223 | passed | 703 ms |
| 8 | 00:45:29 | 217 | passed | 7,780 ms |
| 9 | 01:30:31 | 249 | passed | 1,046 ms |
| 10 | 01:34:40 | 244 | passed | 7,284 ms |
| 11 | 01:38:44 | 240 | passed | 7,798 ms |
| 12 | 01:42:44 | 255 | passed | 673 ms |
| 13 | 01:46:59 | 117 | failed | not read |

**Why run 13 failed.** The mistake was in the journey. It changed a stored cost, the app saved it, and the picture
shows the message and the new $14.55. The journey then looked for the words "Saved SHH-9574" anywhere on the page.
About 0.2 seconds after the message appears, the page holds those words a second time, for screen readers. The lookup
refuses two matches, so it passed or failed by when it looked.

**The repair.** The three journeys that wait for this message now share one lookup, `itemSaved`, which reads the message
a person sees. In the running app, with both copies on the page, the old lookup failed and the new one passed. With
the screen-reader copy alone, the new one failed, as it should. That was done by hand in 3 saves. No automated test holds it.

The series also stopped twice between runs, because the machine was wanted for something else: after run 6, from 23:29:16
to 00:36:59, and after run 8, from 00:49:07 to 01:30:29. Three diagnostic runs at the end of the first pause (00:37:00,
00:38:52 and 00:40:19) had temporary logging and stopped on purpose after the first sync. They explained
[the first sync](2026-12-29-what-the-feed-costs-an-import.md#first-sync).

## The series that ended at its third run, which does not count

The first series of the stronger drills ran at `87397bcfa3`. Two runs passed and the third failed. The repair changed the
revision, so neither of the two counts.

| # | Started (UTC) | Seconds | Result | First sync | Relay passes | Load at start |
| ---: | --- | ---: | --- | ---: | ---: | --- |
| 1 | 09:40:45 | 259 | passed | 6,797 ms | 285 and 369 ms | 21 (46 GiB free) |
| 2 | 09:45:04 | 253 | passed | 6,733 ms | 263 and 140 ms | 27 (44 GiB free) |
| 3 | 09:50:07 | 224 | failed | not read | not read | 17 (26 GiB free) |

**What failed.** "The held read ended without an answer." The drill removes a member while Electric holds the member's read,
and then looks for the 403. In run 3 the browser had dropped that read before the inventory changed.

**The mistake was in the drill.** When a held read is answered, the page asks for the next one at once. It also stores the answer
and then asks for the place of the organization's change log. The drill took the first request as its sign to remove the member.
If the removal comes before the second request, the server refuses it with 403. The page then stops reading and drops the held
read. That is what the page should do, and nothing was released to the removed member.

Run 3 kept no list of its requests, so this order was not read from it. It was made to happen on purpose afterwards. With
temporary logging and the question about the log's place delayed by 1.5 seconds, the drill failed with the same message.
The log shows the removal, the 403 and the dropped read in that order. Without the delay the question came 0.1 seconds after
the held read began.

**The repair.** The drill now removes the member only after the page has had its answer about the log's place. The
rest of the drill is unchanged. The read must still be open when the inventory changes, and must still answer 403 without the item.
Under the same delay the repaired drill passed twice.
No automated test holds this order.

## What the drills do

| Drill | How the fault is made | What must hold |
| --- | --- | --- |
| Relay held back | The relay runs only when the journey calls it | Changed and new rows read "Inventory check pending" and the verified time stays |
| Crash | The relay pass is interrupted after PostgreSQL has committed and before D1 is told. No process is killed. The drill then hands the change to the next pass a second time | The row is still the one the first pass wrote, by its PostgreSQL transaction. The entry is pruned and the edit typed before the crash is kept |
| Electric restarted | Its container is stopped, a cost is stored and relayed, and it is started | The copy is verified again with that cost and the unsent edit is kept |
| Slot lost | Electric is stopped, its replication slot is dropped, a cost is stored and relayed, and it is started | The browser's place in the copy is refused, it reads from the start, and the rest is the same |
| Missed update | One row of the copy is given an older cost by hand in PostgreSQL | The digest is refused. A question the page asks after that still shows the old cost and the old verified time. The relay then rebuilds the copy |
| Log replaced | The change log gets a new source by hand in the local D1 file | The old place is refused and a new generation is read |
| Member removed | The member is removed while their read is held open and the page has checked the answer before it | The held read answers 403 without the item |
| Two organizations | One browser asks for one address as a member of each in turn | Each answer holds that organization's cost alone |
| Unreadable change, missed change | One waiting entry of the change log is spoiled, and later one is removed, by hand in the local D1 file | Its own organization stops and keeps its last copy. The other takes its change in the same pass. With the entry back, the first goes on |
| Session ended | Every session is ended by hand in the local D1 file | The read that answered 200 a moment before answers 401 with nothing in it |

After a real crash the relay asks for the changes after the place the copy holds, so it does not apply the change again. It only
acknowledges and prunes. The journey therefore hands the change over again itself, to show that a repeat writes nothing.

Every run counted no request it did not expect.

Three runs were made while the drills were changed, on code that was not committed. The first two failed, each by a mistake in a new drill.
The first compared two lists the wrong way round, after the right organization had stopped. The second tried to end a session
before it began, which the table refuses. The third passed in 270 seconds. After the restart the browser went on from its place, with no
read from the start. After the lost slot its place was refused once and it read from the start once.

Two more runs were made on committed code, each after `main` was merged in. Both passed, in 257 and 260 seconds. The second is
of revision `bb44f37227`. These are single runs and do not count towards the 20.

## What was read on screen

I looked at the pictures of one full run of the earlier drills. The journey chose the 25-row sample as the file and typed 3846 in one
Quantity cell.

- **Prepare.** While the page asks what it would keep, its button is disabled and reads "Checking what this browser
  would keep…". After the question failed it reads "The app could not find out what this browser would keep." with
  "Check again" and no way to consent.
- **Control.** Ready 24, Needs a decision 0, Cannot import 0, Left out 0, Already there 1. GZN-1338 is Already there and
  no row is pending.
- **SHH-9574 stored at $13.45, relay held.** The same counts. SHH-9574 and the 23 other Ready rows read "Inventory
  check pending". The verified time is the old one.
- **Relayed.** Ready 23, Needs a decision 1, Already there 1. For SHH-9574 the Unit cost is "$13.45" in Items and
  "$12.33" in this file.
- **After each fault from the restart on.** The new stored cost is shown ($15.65, $16.75, $17.85, $18.95), the counts are 23, 1
  and 1, and the quantity typed before them still reads 3,846 with one pending action.
- **Removed member.** "This membership ended. Its local files and unsent changes were removed."

In the first run of the stronger drills I looked at two more pictures. After the crash, SHH-9574 reads "$14.55" in Items and the
3846 typed before it is there. After the refused digest it still reads "$16.75", and the Ready
rows in view read "Inventory check pending".

In the run of `bb44f37227` I looked at the pictures after the lost slot and after the replaced log. SHH-9574 reads "$16.75" and
then "$18.95" in Items. Both show Ready 23, Needs a decision 1, Already there 1, and the 3846 with one pending action.

## Faults the journey found

The first run that waited for a live change found that the proxy refused it. Electric's client sends an empty cursor
the first time, and the proxy answered 422. The browser fell back to reading with growing pauses. The proxy now takes
an empty cursor, and a route test fails without that. The fix is part of the revision the runs used.

## Limits

- **An open offline page does not notice at once that its member was removed.** It asks about access when it is
  focused, reconnected or opened again. The feed refuses the member straight away.
- **A review can show a finished check up to ten seconds late.** The page asks for its comparison every ten seconds.
- **A terminal that is closed during `bun run beep app` can leave services running.** The journey cleans up after a
  failure, not after a hangup.
- **A journey that is killed while it starts the feed can leave the feed behind.** Its containers and secrets stay, and the
  next start is refused with the command that removes them, `bun run beep app feed down`. After Ctrl-C in those seconds the
  started command still cleans up, but no longer holds the lock.
- All data is synthetic and all services are local. Nothing hosted was tried.
