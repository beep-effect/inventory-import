---
type: History
title: "Step 8, what one listing saves and what a warm process would save"
description: "The edit check timed on December 25 and 29: before and after listing the files once per call, and in a process that stays loaded, with what was not timed."
---

# Step 8, what one listing saves and what a warm process would save

[Step 8](../PLAN.md#step-8-a-faster-edit-check) had two parts: list the repository's files once per call, then keep one
warm process a checkout. The first was built in [#2500](https://github.com/beep-effect/inventory-import/pull/2500). On
December 29 Benjamin [dropped the second](../decisions/2026-12-29-drop-the-always-running-edit-check-process.md) on the
numbers below.

## December 25, before either part

A throwaway clone at `76f7f60c0e`, hook version `fcd63ba1d1`, three files, on a loaded machine (load about 45). Nothing
was written to the edit record.

- A whole call in a new process took 1.76 to 3.03 s over nine runs, with a peak of 195 to 360 MiB.
- The same call in a process that was already warm took about 1.1 to 1.6 s, about 40% less.
- One call started 34 to 36 programs, nearly all of them git. Nine listed files across the whole repository, at 30 to
  50 ms each. Together they took 300 to 470 ms of a warm call of 620 to 1,210 ms.
- Five of the nine were the same command, `git ls-files -z --cached --others --exclude-standard --deduplicate`, and took
  185 to 325 ms. Listing once was estimated to save 0.15 to 0.25 s.

Reading the code at `8b63250f1d` showed where the five came from. Each was a `readLedger` that listed every file to find
the parts of one ledger (`ledgerPartsIn` in `Laws/internal/ledger.ts`). Four were in the fix stage (`ledgersOf` in
`Fix/SafeFixes.service.ts`) and one in the laws stage (`unionsFiles` in `Laws/Unions.check.ts`). A file that compares a
word by hand caused one more.

## December 29, one listing per call

Two throwaway clones of `f6e0c539ee`, one with the change of #2500, were called in turn on the same 3 KB file, which
passes (`Hook/Hook.task.ts`). Each clone got 24 calls a round. Other work was running on DankStation (load about 27 to 34).

| Whole command | Before, median | Before, p95 | After, median | After, p95 |
| --- | ---: | ---: | ---: | ---: |
| Round 1 | 1,067 ms | 1,429 ms | 781 ms | 1,303 ms |
| Round 2, quieter | 993 ms | 1,094 ms | 729 ms | 765 ms |

The hook's own record, over both rounds:

| | Before | After |
| --- | ---: | ---: |
| Laws stage, median | 352 ms | 147 ms |
| Fix stage, median | 378 ms | 289 ms |
| Total, median | 804 ms | 551 ms |
| Total, p95 | 1,074 ms | 925 ms |
| Peak memory, median | 173 MiB | 187 MiB |
| Peak memory, p95 | 184 MiB | 205 MiB |

Listings with that command fell from five a call to one, or two when the fix stage adds a file. The hook's version is
now the digest of the 167 files the hook loads, found by following imports. That walk takes 15 to 22 ms of each call.

## December 29, a warm process

One process called the hook's program again and again on the same file, with the change of #2500.

- The first call took 686 to 876 ms.
- Later calls took a median of 594 ms (p95 753 ms) over 24 calls, and 617 ms (p95 1,035 ms) over 100 calls.
- Starting bun alone took 25 ms.
- The process held about 190 MiB of private memory while working, and 105 to 120 MiB idle after a garbage collection.

A warm process saves only the start, so the estimate is 0.1 to 0.15 s a call on top of the first part. For 36 checkouts
the idle memory comes to roughly 4 GiB, also an estimate.

## What was not timed

- Large files, refused edits, and calls through the shared checkout.
- A process that keeps more loaded between calls, such as its service layers.
- A real client talking to a server. The process was not built.
