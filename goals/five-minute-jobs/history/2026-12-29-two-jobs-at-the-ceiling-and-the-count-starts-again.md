---
type: History
title: "Two jobs at the ceiling, and the count starts again"
description: "The readings of 27 to 29 December, the two jobs that came to 300 seconds, what changed for them, and how a job that starts rarely is judged."
---

# Two jobs at the ceiling, and the count starts again

## The reading

First attempts of `ci.yml` made from 2026-12-27T12:08:55Z to 2026-12-29T08:31Z: 30 answered pull request runs, 14 merge
groups and 15 pushes. One job was over 300 seconds: the app's companions took 307 in one of the 8 merge groups that ran
it (run 52475552222). The import series took 299 on a pull request.

## The app's companions

Agent-record's tests took 174 to 185 seconds on their two workers, and began up to 56 seconds late, behind the tests of
patches, review and github-actions. Changes to its tests and to one read brought the package's processor time from 329
to 287 seconds on a workstation. One test file, `HeldWorlds.test.ts`, takes about 63 of them by itself. So the package
has a runner of its own now, with four test workers, and the changes to its tests were dropped. The full merge group
still starts 41 jobs: the similar-code review gave up its runner in the same pull request.

The change to the read stays. Reading a file's readings opened each of the 256 shelves of the kept answers, stored or
not. It now lists the folder once and opens what is there.

## The import series

The job started the site twice, once for the API reference's journey and once for the import series. The import series
now reads the API reference first, on the site and in the browser it has open. On a workstation the whole journey took
237 seconds and passed: both reads of the reference answered, and the items went 0, 155, 310, 465, 620 and back to 465.

## The plan of a merge group and a push

The plan job fetched the repository's whole history, 19 to 35 seconds of a job of about 63. Most other jobs work out
the same plan from the last 50 commits, in 5 to 11 seconds. A merge group and a push now fetch 50. A pull request still
fetches everything, since its laws look for the commit where the branch left main.

## A job that starts rarely

Some jobs start only for a change that reaches them. After 14 answered merge groups the companions had run in 8. The
goal asks for 20 answered runs of each event, and says nothing about a job that fewer of them started.

The census now judges such a job by its slowest run. A p95 lets one run in twenty be slow, and by nearest rank the p95
of fewer than 20 runs is the slowest of them, so this is the stricter reading. The alternative was to force empty runs
until each job had 20. A forced run bills about 180 minutes and measures a change nobody made. `bun run beep ci census
--ceiling 300` prints which jobs it judged this way, with their runs and their slowest time. An event with fewer than 20
answered runs still fails, and so does a job that started and that no run measured.

This is an engineering choice, made with the orchestrator on 29 December.

## The count

It starts again when this change is on main, once for every change to the two files that set the jobs' times.
