---
type: History
title: "Two hook clients and one temporary type checker"
description: "A hard stop at 2 GiB, the corrected measurement on DankStation, and what remains unmeasured."
---

# Two hook clients and one temporary type checker

On December 20 in Chicago (December 21 UTC), the [temporary measurement](../../../explorations/check-selection/decisions/2026-12-20-measure-one-type-checker-on-dankstation.md)
ran on DankStation. A transient systemd user service named `inventory-type-check` ran the CLI's
`check type-server` with `MemoryMax=2G`, `MemorySwapMax=0`, `RuntimeMaxSec=600` and a private runtime
directory (`RuntimeDirectory=inventory-type-check`, mode 0700). The command refused an uncapped launch.
The service implements the [contract](2026-12-17-step-3-contract.md) and is stopped. No persistent unit was installed and no permanent ceiling has been set.

The coordinating agent chose the temporary limit and the retry. Benjamin did not choose either limit
or approve a permanent service. These measurements cover manual clients only.

## What failed first

The named harness selected the clean merged hook, which knew nothing about the server. Manual local
calls exercised the worktree instead. A first transport error left the calls silent. After repair, two
clients saw TS2322 and cleared it after correction. The first implementation retained a compiler program
but built another copy of its sources and lacked the installed standard library. A CLI query gave false
diagnostics. At 03:38:27 UTC the next query reached the limit and systemd reported an OOM kill at 2 GiB.
Those results do not establish a usable ceiling.

## The retry

The [retry](../../../explorations/check-selection/decisions/2026-12-20-retry-the-checker-under-two-gib.md)
used the checkout's installed TypeScript libraries and a language service for one project at a time.
The first host adapter returned no verdict until its case-sensitivity callback was fixed.

Two concurrent manual `bun run beep hook edit` processes supplied different session IDs for one
temporary TypeScript file in the CLI help package. With the harness variable unset, the record defaults
to Claude Code. These were fixture clients, not two live agent conversations. The file declared a number
with a string value. Both clients received TS2322 at line 7, column 14. Both passed after replacing the
string with a number. The file was removed. All four rows had hook digest prefix `0d749dfcf4` and
server `f1e71d22-dcaa-4876-9f3c-df0346e7b45e`. Times below come from the original record.

| Session hash prefix | UTC start | Result | Hook ms | Written to delivered ms | Hook peak bytes |
| --- | --- | --- | ---: | ---: | ---: |
| a55835bf11 | 03:40:09.302 | Refused | 1,439 | 1,456 | 203,182,080 |
| 8527df5979 | 03:40:09.302 | Refused | 1,452 | 1,470 | 208,343,040 |
| 8527df5979 | 03:40:10.978 | Passed | 710 | — | 230,486,016 |
| a55835bf11 | 03:40:10.978 | Passed | 730 | — | 216,072,192 |

The service cgroup peaked at 408,354,816 bytes for the refusals and 412,549,120 after correction.
Five direct single-file requests in the repository CLI then took 2.51, 0.05, 0.36, 0.02 and 0.02 seconds.
All returned Clean. The combined service peak was 1,501,315,072 bytes (1.40 GiB). The compiler is the
TypeScript API shipped with ts-morph. It does not establish parity with tsrs or Effect diagnostics.

The measurement predates the final callback and codec refactor. It gives neither a week of real work
nor a percentile for the final hook. Preserve the before week and all historical calls. The last three
non-skipped, peak-bearing calls of digest `d23dee7fa6` through 03:33:26 UTC had a nearest-rank 95th
percentile of 12,378 ms and 1,240 MiB (rounded down). That small mixed sample cannot close step 2.
