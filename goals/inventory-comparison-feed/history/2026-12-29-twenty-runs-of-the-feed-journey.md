---
type: History
title: "Twenty runs of the feed journey"
description: "The 20 runs that passed on one unchanged revision, the three earlier series and why they do not count, what each drill does and what was read on screen."
---

# Twenty runs of the feed journey

The [SPEC](../SPEC.md#acceptance) asks for at least 20 runs of the crash, race and refetch drills, back to back on one
unchanged revision. [The 20 runs](#the-20-runs) did that on `0302eebbf6`. All 20 passed.

Three earlier series are kept below, with their failures. [One](#the-20-runs-of-the-earlier-drills) also passed 20 times, with
weaker drills. [Two](#the-first-series-which-does-not-count) ended at a [failed run](#the-series-that-ended-at-its-third-run-which-does-not-count).

## The 20 runs

Each run is one whole `bun run beep app journey inventory-comparison-feed` at `0302eebbf60105d710e28da4a4caffc2cb9c9fd8`, on the
shared workstation with a local D1, PostgreSQL 18, Electric and Chromium 159. A run starts its own services and removes them at
its end. All 20 passed and none failed. No run was repeated or left out.

| # | Started (UTC) | Ended | Seconds | Result | First sync | Relay passes | Load at start |
| ---: | --- | --- | ---: | --- | ---: | ---: | --- |
| 1 | 10:55:17 | 10:59:10 | 233 | passed | 788 ms | 214 and 157 ms | 22 (46 GiB free) |
| 2 | 10:59:10 | 11:03:16 | 246 | passed | 7,268 ms | 272 and 240 ms | 14 (66 GiB free) |
| 3 | 11:03:16 | 11:07:08 | 232 | passed | 1,056 ms | 294 and 185 ms | 20 (47 GiB free) |
| 4 | 11:07:09 | 11:11:05 | 236 | passed | 877 ms | 295 and 152 ms | 20 (49 GiB free) |
| 5 | 11:11:05 | 11:15:25 | 260 | passed | 6,782 ms | 290 and 246 ms | 18 (50 GiB free) |
| 6 | 11:15:25 | 11:19:29 | 244 | passed | 7,287 ms | 223 and 200 ms | 25 (14 GiB free) |
| 7 | 11:19:29 | 11:24:02 | 273 | passed | 7,251 ms | 296 and 148 ms | 21 (40 GiB free) |
| 8 | 11:24:02 | 11:27:51 | 229 | passed | 979 ms | 310 and 163 ms | 29 (40 GiB free) |
| 9 | 11:27:51 | 11:32:09 | 258 | passed | 865 ms | 233 and 160 ms | 16 (44 GiB free) |
| 10 | 11:32:09 | 11:36:13 | 244 | passed | 826 ms | 282 and 181 ms | 25 (63 GiB free) |
| 11 | 11:36:13 | 11:40:03 | 230 | passed | 7,262 ms | 209 and 169 ms | 19 (39 GiB free) |
| 12 | 11:41:03 | 11:45:27 | 264 | passed | 6,226 ms | 276 and 187 ms | 17 (19 GiB free) |
| 13 | 11:45:27 | 11:49:31 | 244 | passed | 7,256 ms | 279 and 154 ms | 19 (25 GiB free) |
| 14 | 11:50:02 | 11:54:15 | 253 | passed | 645 ms | 202 and 131 ms | 13 (23 GiB free) |
| 15 | 11:54:16 | 11:58:24 | 248 | passed | 6,314 ms | 554 and 168 ms | 18 (28 GiB free) |
| 16 | 11:58:24 | 12:02:19 | 235 | passed | 802 ms | 318 and 148 ms | 17 (29 GiB free) |
| 17 | 12:02:19 | 12:06:33 | 254 | passed | 660 ms | 252 and 170 ms | 7 (29 GiB free) |
| 18 | 12:06:33 | 12:10:59 | 266 | passed | 683 ms | 239 and 258 ms | 18 (27 GiB free) |
| 19 | 12:10:59 | 12:15:28 | 269 | passed | 842 ms | 482 and 145 ms | 16 (25 GiB free) |
| 20 | 12:15:28 | 12:19:14 | 226 | passed | 7,781 ms | 184 and 120 ms | 7 (26 GiB free) |

The runs went from 10:55:17 to 12:19:14 on December 30. A run took 226 to 273 seconds, with a median of 245. The load is
the one-minute average on 48 threads. Other work ran on the machine at the same time.

**The time between the runs.** The loop starts a run only when enough memory is free. It waited 60 seconds before run 12, 31
before run 14 and about one second before runs 4 and 15. Between the others nothing happened. At 12:05, during run 17, the
session that waited for the loop was stopped and took its wait up again. That cut the wait once. The loop was a separate process
and was not cut.

**What every run read.** These were the same in all 20:

- Control: Ready 24, Already there 1. Relay held: the same, with SHH-9574 waiting and the verified time unchanged. Relayed: Ready 23,
  Needs a decision 1, Already there 1, with "$13.45" in Items and "$12.33" in this file.
- After Electric's restart the browser read from the start 0 times and no place was refused. After the lost slot it read from
  the start once and one place was refused.
- The place in the replaced copy was refused once. The removed member's held read answered 403, and the ended session 401.
- Change log entries: 1 after an import, 0 after its relay pass, 0 at the end. No request that the journey did not expect.

The browser read the copy with the wrong digest again 3 times in 17 runs and 4 times in runs 5, 7 and 12. The journey prints 5
and 6 for this. That label is wrong, and it is known: the count also takes in two reads of correct copies in every run, the
rebuilt copy and the read after the log was replaced. The numbers here come from each run's list of requests. The journey was not
changed, because that would have ended the frozen revision.

**One thing was added from outside.** Playwright's own debug log was switched on through the environment, to keep a
list of each run's requests with time, path and status. A failure could then be read instead of guessed. The checkout was the
same clean revision at the start and end of the series. The list was not needed.

**What was left afterwards.** No container, volume or process of the feed, no temporary folder and no secret. Only the empty
lock file stayed.

**The rest of the revision.** CI's push run on `main` at this revision passed. `offline-import-draft` and `import-sample` each
passed once on it, just before the series, at 10:50:01 and 10:54:06. `import-sample` confirmed 155 items. Its counts are Ready 155, Needs
a decision 24 and Cannot import 21, which add up to the 200 rows read, and Items went from 2,325 to 2,480.

## The 20 runs of the earlier drills

**These runs do not count for the SPEC.** All 20 passed, but a review of the journey then found that some drills proved less than
this page said. The drills were made stronger afterwards. These runs did not show:

- **A change made while Electric was down.** The cost was stored after Electric had come back. A copy that skipped the
  changes of the gap would have passed.
- **That a refused copy leaves the screen alone.** The page was often read before it had asked its copy again.
- **An edit that survives the crash.** The quantity was typed after the crash drill.
- **A change applied a second time.** The pass after the crash only acknowledged and pruned.
- **An organization that stops alone,** at an unreadable or a missed change, and **a session that ended.** Neither was in the journey.
- **A feed of somebody else.** The journey asked whether one was there before it held the lock that starts one. A feed started in
  that moment could have been taken for its own and removed. None of the runs met one.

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

In the 20 runs I looked at fourteen pictures of run 1 and the same fourteen of run 20, from the prepared browser to the first
organization prepared again. The two runs show the same thing at each step:

- **Control.** Ready 24, Already there 1, and the Inventory column is empty.
- **Relay held.** The same counts. SHH-9574 and the other Ready rows in view read "Inventory check pending", and GZN-1338 does not.
- **Relayed.** Ready 23, Needs a decision 1, Already there 1. Unit cost is "$13.45" in Items, "$12.33" in this file.
- **Crash, restart, lost slot, reopened offline.** Items reads "$14.55", "$15.65", "$16.75" and "$16.75". The typed 3846 stays,
  with one pending action.
- **Refused digest.** Items still reads "$16.75" and the Ready rows in view read "Inventory check pending". After the
  rebuild it reads "$17.85" and nothing is pending.
- **Replaced log.** Items reads "$18.95", with the 3846 still there.
- **The second member** reads the same counts with "$18.95" and the file's own 3845. After the removal the page reads "This membership
  ended. Its local files and unsent changes were removed."

The pictures of runs 2 to 19 were not looked at. The journey checked their counts and costs itself.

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
- **Electric was never made late on purpose.** It was stopped and it lost its slot, but no drill delays its answers while it runs.
- **No command starts one organization's copy again after it stopped for good.** The journey puts the spoiled or missing
  entry back by hand. If the entry could not be put back, the copy would have to be built again, and only the tests do that.
- **No automated test holds the order in which the removal drill waits.** The journey does, each time it runs.
- All data is synthetic and all services are local. Nothing hosted was tried.
