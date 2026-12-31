---
type: History
title: "The app's tests share their modules"
description: "Two jobs came near or over 300 seconds on 31 December. What grew in each, what was changed, and why the count of runs starts again."
---

# The app's tests share their modules

From 30 December 12:12Z to 31 December 14:50Z every job was at or under 300 seconds at p95 on each event, over 48 pull
request, 34 merge group and 31 push runs. The app's job was the closest: 297 in merge groups and 288 on pull requests.
Two first attempts were over the ceiling in jobs that this change mends.

| Run | Event | Job | Seconds |
| --- | --- | --- | --- |
| 52960569831 | Merge group | Check, test and build (other workspaces) | 320 |
| 52981639945 | Merge group | Check, test and build of the app | 302 |

## The app's job grew with the offline import

Between the first and the last quarter of those runs the app's fast tests went from 115 files to 133, and the time the
files report from 163 to 213 seconds, added up. These files account for most of it, each at its median.

| Test file | Before, s | After, s | Brought or changed by |
| --- | --- | --- | --- |
| `TwoTabs.test.ts` | none | 10.8 | #2608 |
| `TabWords.test.ts` | none | 10.0 | #2611 |
| `Reopening.test.ts` | none | 8.6 | #2608 |
| `Preparing.test.ts` | none | 6.3 | #2614 |
| `offlineSignOut.test.ts` | none | 6.1 | #2614 |
| `session.test.ts` | 20.5 | 24.4 | nothing in this time |
| `LettingGo.test.ts` | 9.2 | 12.9 | #2593, #2600, #2602, #2608, #2611, #2614 |
| `Prepare.test.ts` | 3.1 | 5.7 | #2593, #2614, #2618, #2622 |
| `OfflineMeasure.test.ts` | 21.9 | 24.5 | #2613 |
| `TypedText.test.ts` | none | 2.6 | #2600 |

None of these tests is waste, and more are coming. The waste is around them: each file loaded every module again, and
imports were about half of the run on this repository's development machine.

## The other workspaces' job waited for one package

The 320 seconds were neither a slow runner nor a job that had grown. The install took 13 seconds, against 13 to 33 in
the other runs. `catalog-local`'s tests had the same 17 files as before and took 174 seconds, within their usual 95 to
201. They have one test worker. In this run turbo started them 110 seconds into its work, where it usually starts them
after about 10, so the job waited for them alone.

## What changed

- The app's fast tests are two projects that run in one command. `fast` lets the files of a worker share the modules it
  has loaded. `fresh` gives each file its own.
- `catalog-local` and the other workspaces of its job have two test workers instead of one.

No test was dropped, no limit was raised and no job was added.

## Why the page's tests stay apart

The offline page keeps who it belongs to, its worker and its open draft in its modules. The tracer keeps there whether it
may send. With shared modules a test meets what the last one left: three of three shuffled orders failed, all in the
offline page's tests. The other page modules hold state of that kind too, such as the session and the page's runtime. So
every test under `test/web/` and `test/doc-examples/web/` keeps its own modules, not only the ones that failed.

A new test of the page is isolated by the folder it is in. `test/SharedModules.test.ts` fails when a file elsewhere loads
the app's web code, the page tests' helpers, or a page package: the `-web` packages, the client, the components and the
browser package. Their files named `.rules` are free, since they only work a value out. It also fails on a module stand-in,
a stubbed global or fake timers, which now last into the worker's next file. It was seen to fail on a helper planted in
`test/server/`.

**Known limits.** The check reads what a file itself imports, not what those modules import in turn. Three tests reach the
page's runtime that way today, and none of them sets it. It reads nothing of the server's modules: two keep the time of a
warning they gave, and one keeps organizations by device code. State added there would be found only by a test that
fails, and CI runs the files in one order. By hand:
`bunx vitest run --project fast --project fresh --sequence.shuffle.files` in `apps/inventory`.

## Time on the development machine

The same 1,083 tests with two workers, twice each way, one after another on an otherwise quiet machine:

| Layout | First, s | Second, s |
| --- | --- | --- |
| Every file loads its own modules | 170 | 166 |
| The new split | 91 | 94 |

Shuffled file orders passed too, with the seeds 101, 202, 303, 404 and 505. They ran again on the `main` that holds
#2626, whose offline tests are new, and all 1,099 tests passed in each.

## Time and memory on GitHub's runners

Before, over the runs of 30 December 12:12Z to 31 December 14:50Z in which these tests ran:

| Job | Runs | Median, s | p95, s | Slowest, s | Most memory, GiB | Least free, GiB |
| --- | --- | --- | --- | --- | --- | --- |
| The app, to 31 December 12:00Z | 51 | 240 | 286 | 297 | 10.1 | 3.9 |
| The app, after it | 18 | 251 | 302 | 302 | 10.7 | 3.3 |
| Other workspaces | 51 | 198 | 247 | 320 | 1.9 | 11.4 |

After: read from this change's own pull request run, and added here before it lands.

## The count

The five-minute count starts again where this change lands, since it changes the time of two jobs.
