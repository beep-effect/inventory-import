---
type: History
title: "Running less that a change cannot fail"
description: "The reading before the plan was narrowed, what each cut should save by simulation, what the mend to the measure changes, and the replay over merged pull requests."
---

# Running less that a change cannot fail

The share of billed minutes a change could not fail stood at 17.3%, against a line of 10%. This page holds the reading
from before the cuts, what each should save, and the replay that shows none of them hides a red check. The reading
after them comes from at least 20 pull requests merged once they are on `main`.

## Before

Pull requests merged from 13:34 to 20:00 UTC on 29 December 2026, read with `bun run beep ci relevance`: 6,063 billed
minutes, 1,046.4 of them irrelevant by declared inputs, **17.3%**.

## What each cut should save

**These shares are simulated**, by arithmetic over the minutes of that window. No run has measured them. Each line
includes the ones above it.

| Cut | Share after it, simulated |
| --- | --- |
| The reading, less what had landed on `main` since | 16.4% |
| `generated:write` takes about two thirds of the time | about 15.5% |
| `Census.schema.ts` no longer makes every check run: it decides nothing about what runs | about 14% |
| A task runs only for the workspaces whose inputs changed | about 13% |
| Jobs that only fetch stored results share runners on `main`'s push after the merge queue | about 11% |
| Only the workflows that ask for the plan make every check run | about 9.5% |

The last two were agreed first. Benjamin chose [the packing](../../../explorations/ci-sharding/decisions/2026-12-29-jobs-that-only-fetch-results-share-runners-on-main.md)
by dialog. His answers of 29 November and 5 December already named "the workflows that ask", and the rule was wider than
his words, so the orchestrator agreed that he need not be asked again.

About 2 points of the 17.3% are root laws that ran though their inputs had not changed. Benjamin decided on 5 December
that [a law runs only when its inputs changed](../../../explorations/check-selection/decisions/2026-12-05-a-law-runs-when-its-inputs-changed-and-file-laws-by-file.md).
The plan does not do that yet. It is the next cut if the reading after these misses the line.

## A fault in the measure

One push can bring several merges. The report judged it by the last one's paths alone, so a push that brought code and
then documents counted as documents. It is now judged by the paths of all of them. The definition is the same.

For the window above:

| Reading | Irrelevant minutes | Share |
| --- | --- | --- |
| Before the mend | 1,046.4 | 17.3% |
| The mend alone (run 52575506748, #2554 with #2555) | 1,012.1 | 16.7% |
| With 38 jobs read whose times had been missing | 1,047.6 | 17.3% |
| With `Census.schema.ts` off the list, which judges #2556 more strictly | 1,079.9 | 17.8% |

So **0.6 points of any later drop come from the mend and save nothing**. The other two lines raise the share, since the
old reading had missed minutes and the narrower rule finds more that a change could not fail.

## The replay

These counts are from after the repairs named below. `bun run beep check replay --last 100` classified the last 100
merged pull requests (#2478 to #2579): 328 commits, 160 of them with checks. **It would have skipped 132 job runs, none
of them red.** It would have run five red jobs in part, and
each part held every task that failed. The command could not see that second case before: it now reads the log of such a
job and names a failed task the part leaves out.

A wider run over the last 300 merged pull requests, with a throwaway script around the same rules, classified 1,776
commits, 681 of them with checks. The plan was narrower on 398. It would have run 91 red jobs in part. Turbo's own line
in each job's log names the tasks that failed, and every one was in the part.

It would have skipped one red job: "Check, test and build (other workspaces)" on #2402, where `@beep/infra#test` failed.
That package has since moved to another job, "rest-app-companions", which today's plan starts for that change with
`@beep/infra` in it. So the failure would still have been seen.

The kinds of change the replay had to hold:

| Change | Pull request | What the plan gives it |
| --- | --- | --- |
| A shared package with dependants | #2513, `@beep/glob` | `@beep/glob` and the six workspaces that depend on it, in five jobs |
| One entry of the lockfile, with four files | #2517 | The app and the CLI: the entry belongs to `@inventory/app` |
| The lockfile and the root's catalog | #2391 | Everything: the catalog is written for every workspace |

No merged pull request, of 2,407, changed a lockfile entry and nothing else. The tests of the plan hold that case.

## What a replay cannot show

A replay finds a miss only where a check was red. A narrower plan trusts each task to name what it reads, and some did
not. Four reviews of the branch and a new law found the kinds below. All that were found are declared now.

| What was read and not declared | By the tests of | What the plan now does |
| --- | --- | --- |
| The app's migrations and seeds | `@inventory/access-host`, `@inventory/catalog-host`, `@inventory/knowledge-host` and `@inventory/model-app` (slow tests), and `@beep/infra` (seeds) | Runs those tests |
| The catalog screens' sample files, and two decisions | `@inventory/app`, `@inventory/ontology` | Runs those tests |
| What a started command or worker is made of, and two files that register a server with an agent | `@beep/agent-record`, `@beep/duckdb` | Runs those tests; for one command of a hundred files, only on the three that decide its answer |
| The packages that experiments' templates import (the kit, the languages and the roles), and the root files they copy | `@beep/repo-cli` (the slow tests that make a package or an experiment) | Runs those tests |
| Eight source files of the client, the review and the catalog screens | `@beep/repo-cli` (fast tests) | Runs those tests |
| Files that seven packages export from their `test` folder, such as `@inventory/client/TestWorld` | Every workspace that imports them | Runs every dependant's tasks, as for a file of `src` |

One of them the narrower plan had made worse: a change to `TestWorld` used to run the app's tests and no longer did. The
rest were missed before it too.

`bun run beep laws test-reads` now refuses such a read. It follows each test's relative imports and holds every file
that they import or name in another workspace, and every file a package exports from outside `src`, to what the tasks
declare. With the declaration taken out of any one of the four workspaces that build the app's database, it fails and
names the test, the folder and the line to add.

It does not see a file that a started command reads (`bun run beep agents`), a path written from the root, or one built
while the test runs. The last review found those by logging every file about 90 tests opened, and they are declared by
hand. It did not log every test, so more may be undeclared. The night runs everything and would find a miss there, a day
late.

A pull request of documents that changes one of the two decisions the ontology's tests read counts as code, as one that
changes their older decision log did before.

Two reads are left undeclared on purpose. A fast test of the CLI reads one decision, and passes whatever becomes of it.
A slow test of the CLI copies the whole checkout and runs the commit hooks in it, so it reads every documentation page.
It would then run for each pull request of documents alone. It used to depend on one page's title and no longer does,
and the root laws check the generated pages on every change.

## A workflow that is no longer on the list

A change to `fleet-fallow.yml` alone still reaches every root law and each test that reads the workflows, and starts no
screen or proof. A test of the plan holds that case. Another test fails when a workflow asks for
the plan, or calls one that does, and is not listed.
