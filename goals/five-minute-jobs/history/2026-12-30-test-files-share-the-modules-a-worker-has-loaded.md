---
type: History
title: "Test files share the modules a worker has loaded"
description: "Two jobs came near 300 seconds, and a third to a half of many suites' time was loading the same modules again for each file. The suites behind the near jobs now load them once."
---

# Test files share the modules a worker has loaded

Two jobs came too close to the ceiling. Read from the pull request and merge group runs of 29 December 15:00Z to
30 December 10:40Z, setup included:

| Job | Runs | Median, s | p95, s | Slowest, s |
| --- | --- | --- | --- | --- |
| The catalog's domain and the catalog's screens, on one runner | 54 | 224 | 282 | 303 |
| The CLI, the first of three sets of tests | 64 | 220 | 261 | 299 |
| Other workspaces | 73 | 166 | 271 | 302 |
| The slowest modeling packages | 25 | 180 | 270 | 272 |
| The app | 85 | 216 | 255 | 269 |

A merge group that runs every check already starts the 41 jobs it may, so none of them could be given a runner more.

## Where the time went

Vitest gives each test file a fresh set of modules. In a package of many short files that load is most of what a file
does: 38% of the time in the catalog's domain, 45% in its screens and 54% in the app.

A worker can keep what it has loaded and hand it to the next file (`isolate: false`). Tried on this machine with the same
files on both sides:

| Suite | Apart | Shared | Measure |
| --- | --- | --- | --- |
| The catalog's domain | 164 s | 67 s | processor time, user |
| The CLI's first set | 394 s | 309 s | processor time |

## What changed

`sharedModules` in `vitest.shared.ts` is the setting. The fast tests of the catalog's, access and usage domains, the
CLI's three sets and the six slowest modeling packages take it. No test was taken out or changed.

The danger is a test that passes only because of the file that ran before it. Each of these suites was therefore run
whole, the generated examples included, in two shuffled orders of its files, and passed in both.

The catalog's screens failed in three files, the access screens in one and the app in one, among them tests that ask
what happens before a module was first used. The app's failed in both of its last orders after it had passed in an earlier
one, which is why one passing order is not enough. All three keep a fresh set of modules for each file.

## What it means for the count

It changes how long jobs take, so the count of 20 answered runs for each event starts again when it lands. The scheduled
night of 30 December, run 52734500331, was green before it: 61 jobs, the slowest 276 seconds.
