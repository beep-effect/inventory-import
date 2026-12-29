---
type: History
title: "The shared type checker replaces its own compiler"
description: "Why the compiler is replaced at 1.25 GiB instead of 1.5 GiB, and a trial of 731 questions on the DankStation service."
---

# The shared type checker replaces its own compiler

The compiler keeps memory from every project it has answered for. It filled the service's 2 GiB limit in 6 to 9 hours of
use, and a user timer restarted the service every four hours. The [type server](../../../packages/tooling/tool/cli/src/commands/Check/TypeServer.command.ts)
now closes its compiler and opens a new one when an answer leaves more than 1.25 GiB of anonymous memory in use. The
2 GiB limit is unchanged, and at the limit the service still stops.

## Why 1.25 GiB

A question can need far more memory for a moment than it keeps. A throwaway script loaded each of the repository's 249
TypeScript projects in a fresh compiler, then switched 30 times between the five that needed the most:

| Measured on December 29 | Result |
| --- | --- |
| Most memory one project kept in a fresh compiler | 540 MiB |
| Most memory one question needed above what was in use | 532 MiB |
| Time until a closed compiler's memory was free | at most 11 ms |
| First answer of a new compiler | under 0.6 s |

At 1.5 GiB a question could reach 2,068 MiB, above the limit of 2,048 MiB. At 1.25 GiB the same question reaches
1,812 MiB. The hook waits 3.5 seconds for an answer, so the project is not loaded again before the next question.

## The trial on the service

For about a minute and a half `inventory-type-check.service` ran this code on DankStation with its real limit. One client asked
questions back to back about files from two checkouts. It gave up after 3.5 seconds, as the hook does.

| Trial | Result |
| --- | --- |
| Questions answered | 731 of 731 |
| Questions after the first replacement | 463, all answered |
| Compiler replacements | 2, at 1,282 and 1,281 MiB |
| Median, 95th percentile and slowest answer | 50 ms, 230 ms, 827 ms |
| Questions asked right after a replacement | 37 ms and 28 ms, both answered |
| Six questions at once | all answered, the slowest in 316 ms |
| The service's peak memory | 1,930,207,232 bytes (1.80 GiB) |

Afterwards the service went back to its normal checkout. The trial did not measure a day of real edits, or answers on a
host short of memory or processors.
