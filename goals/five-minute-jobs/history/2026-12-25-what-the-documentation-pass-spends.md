---
type: History
title: "What the documentation laws' pass spends"
description: "Where the pass that reads every package's documentation spends its time and memory, and three ways to shorten it that did not work."
---

# What the documentation laws' pass spends

`docs model --workspace-inputs-only` reads the documentation of all 120 packages. It is most of the job "The
documentation laws". Reading several packages in one program took it from 169 to 151 seconds on one runner and from 222
to 194 on another.

| Runner | Seconds |
| --- | --- |
| EPYC 7763, the slowest seen | 195 |
| Xeon 8573C | 191 to 200 |
| EPYC 9V74 | 170 |
| Xeon 6975P-C, EPYC 9V45 | 143 to 164 |

About 50 seconds of setup come on top, so the job should take about 250 on the slowest. On #2376's first run it took 210.

## No single cause

Four packages take about 30% of it: `apps/inventory` (18 to 25 seconds), the CLI (8 to 14), `apps/model` (7 to
12) and access's web package (7 to 12). The questions to the type checker add up to about 70 seconds over thousands of
calls, and only one declaration takes more than 4: the stack in `packages/infra`.

## What did not help

- **Two or three processes on one runner.** Two jobs got as far as two processes, and both lost their runner there. A third
  was cancelled unread. With three processes, one share alone took 179 seconds, nearly the whole pass.
- **Smaller groups, with memory released between them.** Groups of 5 and 13 took 215 and 196 seconds on the slowest
  runner, against 195 for groups of 26. The peak stayed at 14 GB.
- **Asking what an object is written against only for a member that is read.** It took more than half off those questions and changed the
  whole by 2% at most, in either direction: the types were worked out later instead. It was taken back out.

## What to watch

**Memory is the nearer limit.** The pass peaks at about 14 GB on a runner with 16, and left 781 MB free when it was
measured. `apps/inventory`, read last, adds 6 to 7 GB. If the job starts to end with "The runner has received a shutdown
signal", that package needs a process of its own after the others have ended.
