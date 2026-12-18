---
type: History
title: "back-pressure: the first reading of the hook that holds the six laws"
description: On 2026-12-17 the two hook versions that hold the six by-file laws ran 202 calls; the time holds at the 95th percentile and the memory does not, as it already did not in the version before them.
---

# The first reading of the hook that holds the six laws

[The six by-file laws](2026-12-17-step-2-laws-at-the-edit.md) reached `main` on 2026-12-17 at 08:03Z
([#2118](https://github.com/beep-effect/inventory-import/pull/2118)). The ceiling of a call is 5 seconds and 1 GiB,
each read at the 95th percentile of one hook version's calls
([decision](../../../explorations/check-selection/decisions/2026-12-17-the-edit-call-ceiling-is-read-at-the-95th-percentile.md)).

This is DankStation's edit record (`.git/beep/edit-hook.ndjson`) read on 2026-12-17 at 19:01Z, grouped by the
record's `hookDigest`. A version is counted as holding the six laws when every `hookRevision` its lines name has
the merge of #2118 as an ancestor. Calls that were skipped are left out; none of these versions' calls was. The peak
is the hook process's own high-water mark of resident memory.

| Hook digest | Holds the six laws | Calls | From, to (UTC) | Time, median | Time, 95th | Calls of 5 s or more | Peak, median | Peak, 95th | Calls of 1 GiB or more |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `0194f50a8e` | no | 103 | 12-16 19:37 on | 4,060 ms | 14,519 ms | not counted | 570 MiB | 2,004 MiB | 9 |
| `dd78faa367` | no | 216 | 12-17 03:02 to 07:58 | 1,668 ms | 3,841 ms | not counted | 444 MiB | 1,197 MiB | 19 |
| `5da9e57453` | not known: its lines name no revision | 38 | 12-17 08:43 to 09:31 | 1,574 ms | 5,319 ms | 3 | 558 MiB | 2,337 MiB | 16 |
| `ddd146a612` | yes | 72 | 12-17 14:59 to 16:47 | 1,806 ms | 3,971 ms | 1 | 541 MiB | 1,274 MiB | 8 |
| `fb78d84d08` | yes | 130 | 12-17 16:19 to 18:59 | 1,749 ms | 3,862 ms | 4 | 550 MiB | 1,228 MiB | 10 |

## What it says

- **The time holds.** Both versions that hold the six laws are under 5 seconds at the 95th percentile, by more than
  a second, and no slower than the version before them (3,841 ms).
- **The memory does not hold.** Both are over 1 GiB at the 95th percentile, by 204 MiB and 250 MiB.
- **The six laws did not put it over.** The version just before them was already at 1,197 MiB. Beside it, the two
  later versions are 31 MiB and 77 MiB higher at the 95th percentile and about 100 MiB higher at the median.
- **The before week read lower for another reason.** Its 791 MiB counted every recorded call. Its 3,960 calls on a
  `.ts` file alone were at 817 MiB; today's calls are nearly all `.ts`.

Step 2 is therefore not done: its laws are at the edit, and the hook is not under the ceiling.

## What it does not say

- Every call here is from one machine and one day, and every one is Claude Code's. A 95th percentile of 72 or
  130 calls rests on four to seven of them.
- All 18 calls of 1 GiB or more in the two versions passed and named no law. The record holds no path and no size,
  so a heavy call cannot be tied to the file that caused it, nor to a law.
- Nothing was run to measure this: no hook call was made for the purpose, and no law was timed on its own. The cost
  of each of the six laws alone is not known.

## What is owed

The hook under 1 GiB at the 95th percentile. What the record needs first is the edited file's size in bytes on each
line (a number, no path), so the heavy calls can be told apart from the ordinary ones; then the cut that follows
from it; then this reading again on one version.
