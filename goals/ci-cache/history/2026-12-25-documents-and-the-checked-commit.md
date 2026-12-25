---
type: History
title: Replays for documents-only pull requests and for a commit checked on the workstation
description: PR 2393 replayed all 415 cacheable tasks of a local check, three proofs computed there among them. Nine documents-only pull requests each ran again the laws that read a changed file.
---

# Replays for documents-only pull requests and for a commit checked on the workstation

The replay box of the [SPEC](../SPEC.md) has two halves. On December 25 the second was seen. The first was not:
no documents-only pull request read here replays "every cacheable task of the check". Benjamin then
[reworded that half](../decisions/2026-12-25-a-documents-only-pull-request-replays-what-reads-no-changed-document.md) to what the
readings show, and the box is ticked on the new wording.

All times are UTC. The counts come from Turbo's run summaries, joined by task ID and hash. Turbo reports a task with
`cache: false` as `MISS`, so those are counted apart as uncached.

## A commit checked on the workstation

[#2393](https://github.com/beep-effect/inventory-import/pull/2393) has its head at `d2403b1811`, committed at
09:04:39. CI tests that head merged with `main`, `50fe8d12ce`. The workstation ran `bun run check` on the same merge
commit twice, between the attempts of
[CI run 51759986397](https://github.com/beep-effect/inventory-import/actions/runs/51759986397).

| Run | Time on December 25 | Result | Remote hits | Local hits | Cacheable misses | Uncached |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| CI, attempt 1 | 09:04:51 to 09:21:37 | passed | 284 | 0 | 163 | 23 |
| Workstation, first | 10:10:12 to 10:16:08 | failed, 436 of 437 | 320 | 0 | 95 | 22 |
| CI, attempt 2 | 10:18:14 to 10:24:32 | passed | 421 | 0 | 26 | 23 |
| Workstation, second | 10:31:35 to 10:34:49 | passed, 437 of 437 | 0 | 399 | 16 | 22 |
| CI, attempt 3 | 10:34:57 to 10:42:14 | passed | 422 | 0 | 25 | 23 |

A CI row counts each task and hash once, 470 in all. Two uncached tasks repeat across the jobs, so the summaries hold
525 invocations. The "Cached" lines of attempt 3's logs add up to 422 cached of 527. No hash changed between the three
attempts.

**What attempt 3 replayed.** The local check has 415 cacheable tasks. Attempt 3 replayed all 415 from the remote cache
at the hashes of the first local run. The 25 cacheable tasks it ran are outside `bun run check`: model searches
(`verify`), samples of mutants, slow tests, folds and builds.

**Where the results came from.** A pull request's jobs only read the shared cache (`remote:r`), so attempt 1 left
nothing for attempt 2. Of the 163 tasks that missed in attempt 1, 138 were remote hits in attempt 3:

| Tasks | On the workstation |
| ---: | --- |
| 95 | Computed there, after a miss in the shared cache |
| 38 | Fetched there from the shared cache, so another run had written them. Seven were computed by the cancelled [merge group 51766224472](https://github.com/beep-effect/inventory-import/actions/runs/51766224472) |
| 5 | Never ran there: four `test:slow` tasks and Usage's `verify` |

None of the 95 hashes is in the summaries of the merge groups for #2404, #2405 and #2406 or of the first two's pushes to
main. The Worker's own record of who wrote each entry was not read, so a write from another workstation is not ruled out.

**The proofs.** Three of the four were computed on the workstation.

| Domain | Turbo hash | Attempt 1 | First local run | Attempts 2 and 3 |
| --- | --- | --- | --- | --- |
| Access | `5d8e2c0f3c0dad12` | miss | computed | remote hit |
| Catalog | `a7dccfe578b4b96c` | miss | computed | remote hit |
| Usage | `eeabf88011f759a6` | miss | computed | remote hit |
| Knowledge | `09c1673c28f05039` | remote hit | remote hit | remote hit |

Knowledge was cached before the workstation ran, so it shows a replay. It was not computed there.

### What this reading does not show

- **The first local run failed.** `@beep/repo-cli#test:second` failed in `DocLaw.test.ts`, because `TMPDIR` lay under
  the home folder. [#2406](https://github.com/beep-effect/inventory-import/pull/2406) mended the test. The local pass
  that counts is the second run's, with `TMPDIR` outside the home folder. The first run computed 94 of the 95 with
  success. The last, `test:second` at `baf4fbcf1e50258b`, still missed in attempt 2, passed in the second run and was a
  remote hit in attempt 3.
- **The two local runs differ in 24 hashes.** The passing run gave 15 cacheable laws and nine uncached tasks a new hash.
  By the passing run's own hashes, attempt 3 replayed 400 of 415. It replayed the other 15 at the first run's hashes,
  where they had passed too. The first run left Alchemy bundles in the packages, and those laws hashed them.
  [#2408](https://github.com/beep-effect/inventory-import/pull/2408) leaves the bundles out.
- **The order is not the one asked for.** The
  [readings for acceptance](2026-12-22-team-and-replay.md#readings-for-acceptance) want the local finish before the
  commit is published. Both local runs finished after the pull request was published and after attempt 1. Attempt 3 is a
  rerun of the same commit. Attempt 1's misses show what was absent before.

## Documents-only pull requests

[#826](2026-12-03-step-7-readings.md) replayed 24 of 28 cacheable laws. Four read the changed document and ran again. I
read the CI summaries of nine later pull requests that change only Markdown, merged from December 24 to 25.

| Pull request | Cacheable | Remote hits | Ran again |
| --- | ---: | ---: | ---: |
| [#2360](https://github.com/beep-effect/inventory-import/actions/runs/51644007056) | 38 | 32 | 6 |
| [#2371](https://github.com/beep-effect/inventory-import/actions/runs/51708253156) | 30 | 24 | 6 |
| [#2378](https://github.com/beep-effect/inventory-import/actions/runs/51719193517) | 30 | 24 | 6 |
| [#2385](https://github.com/beep-effect/inventory-import/actions/runs/51728494218) | 30 | 23 | 7 |
| [#2388](https://github.com/beep-effect/inventory-import/actions/runs/51740343030) | 30 | 24 | 6 |
| [#2396](https://github.com/beep-effect/inventory-import/actions/runs/51751389735) | 30 | 24 | 6 |
| [#2398](https://github.com/beep-effect/inventory-import/actions/runs/51752608948) | 30 | 24 | 6 |
| [#2399](https://github.com/beep-effect/inventory-import/actions/runs/51754665348) | 30 | 24 | 6 |
| [#2405](https://github.com/beep-effect/inventory-import/actions/runs/51766961590) | 30 | 22 | 8 |

I compared the input files in each summary with the files the pull request changed. All 57 tasks that ran again
read a changed file. None of the 221 that replayed does.

- `conflict-markers`, `decision-pointers`, `format`, `keys` and `scripts` read nearly every file, so they ran each time.
- `provenance` reads `goals/`. It ran on eight of the nine.
- `imports` and `version-sync` read the root's Markdown and `docs/`. They ran on #2385 and #2405.

A law that reads the changed document has a new hash, so it replays only if a run that may write has already checked the
same content. A pull request's own CI cannot supply that. A local check of the commit could.

## The box

- "one whose commit passed `bun run check` locally replays those tasks and the proofs: 'N cached' in its log" is met by
  #2393. The box asks for no order between the local check and publication. Here both local runs finished after the
  commit was published, and attempt 3, which replayed the results, is a rerun of the same commit. Attempt 1 ran before
  the workstation did and shows which results were missing then. The limits above hold too.
- "A pull request that touches only documents replays every cacheable task of the check" is not met. What holds in all
  nine readings is narrower: it replays every cacheable task that reads none of the changed documents. Benjamin
  [chose that wording](../decisions/2026-12-25-a-documents-only-pull-request-replays-what-reads-no-changed-document.md) the same day.
