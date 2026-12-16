---
type: History
title: "Step 5: memory in the budget"
description: What a check run now reads of the host's memory before it starts, the floor it waits above and the figure a task holds, what CI does, how the record says a run waited, and what was tested and what was not measured.
date: 2026-12-05
---

# Step 5, memory in the budget

Before this step a check run read only the host's total memory, through a term of the CPU budget that never bound
on the workstation ([AUDIT](../AUDIT.md), "Nothing bounds memory"). No run read what was available, and nothing
waited. [The decision of 2026-12-04](../../../explorations/ideal-architecture/decisions/2026-12-04-check-footprint-may-a-check-wait-for-memory.md)
chose that a run waits only when memory is short, and never for CPU.

## What a run does now

Every turbo run of the check runner (`checkRunIn` in `CheckRunner.task.ts`) reads `/proc/meminfo` before it starts
turbo: `MemTotal`, `MemAvailable` and `SwapFree` (`HostBudget.memory`, read anew each time it is asked).

- **Above the floor** it starts at once and prints one line, for example `Memory: started at once: 61.0 GiB available
  and 30.0 GiB of swap free, at or above the floor of 24 GiB (the workstation's; BEEP_MEMORY_FLOOR_GIB overrides it);
  the memory above the floor carries 12 tasks at once, as a task of a check holds about 3 GiB (...)`.
- **Under the floor** it prints one line saying it waits, with the reading, the floor and the per-task figure, reads
  the memory again every 5 seconds (`memoryPollEvery`), and starts when available memory is back at the floor,
  printing `Memory returned after <time>, so it starts: ...`. Nothing else is printed while it waits.
- **Once it starts**, turbo starts no more tasks at once than the memory above the floor carries at the per-task
  figure (`memoryWidths`, the last stage of `runWidths`, after the sharing and the ceilings). It only lowers a width,
  never vitest's (a task's figure already holds its workers), and never a width the caller named (`--concurrency`,
  which is how CI names its widths). The width's source reads `at most N by the memory above the floor, about 3 GiB a
  task`.
- The wait comes **before** the run joins the host's runs, so a run that waits takes no part of the others' widths.
  `check laws` waits once for its two turbo runs and splits what the memory carries between them. Only memory is
  waited for; how runs share the CPUs is unchanged.

The pre-push hook's steps reach this through the same runner; no `PrePush*.ts` file was edited. A step runs with
`CI=true` and only the variables the push gives it, so it is told apart by the push's run file (`BEEP_HOST_RUN`,
`HostReadings.pushStep`): the workstation's floor holds it although it sees `CI=true`, and like every run that sees
`CI=true` it waits at most 10 minutes, then starts and says so. A floor the push's caller named in
`BEEP_MEMORY_FLOOR_GIB` does not reach the steps: the step environment's allowlist is in `PrePushProcess.task.ts`,
which this lane could not edit (handing it on through `hostRunEnv` broke an exact check of the push's environment in
`PrePushPlan.test.ts`). Memory that becomes unreadable during a wait starts the run, held by no floor and with no
memory cap, and says so.

## The two figures, in one place

`memoryBudget` in `HostBudget.schema.ts` holds both, each with what it rests on (`MemoryFigure`'s `source`):

| Figure | Value | Rests on |
| --- | --- | --- |
| `floor` | 24 GiB | the floor the decision of 2026-12-04 proposed for the workstation |
| `perTask` | 3 GiB | the baseline's first pass (under node 26): a one-file `check:changed` held 9.1 GiB private at the median of ten runs, 10.8 GiB at most, at three turbo tasks: about 3 GiB a task, 3.6 at most |

The same first pass measured a warm `bun run check` at 7.3 GiB (8.7 at most), `promises:check` alone at 4.7 GiB (5.3),
the tooling package's test run alone at 1.9 GiB (2.9), and one push of 2026-12-04 at 14.5 GiB. A second pass under the
pinned node was running; its numbers replace `perTask` there and nowhere else. The three turbo tasks are the width
the budget derives on the workstation, not a number the pass reported.

How long a hook step waits was put to Benjamin:
[he chose the ten-minute cap](../../../explorations/ideal-architecture/decisions/2026-12-05-check-footprint-how-long-a-hook-step-waits-for-memory.md).

## The floor a run is held to, and CI

`memoryFloorOf` chooses, in this order:

1. `BEEP_MEMORY_FLOOR_GIB`, when set: GiB as a number (`24`, `12.5`); `0` turns the floor off. A value that is not a
   number is said and passed over, as the width variables are.
2. Otherwise, on CI no floor: CI is told apart as the recorder tells it, `CI=true` (GitHub sets it on every runner).
   A 16 GiB runner is never held by the workstation's 24 GiB.
3. Otherwise the workstation's floor, `memoryBudget.floor`.

No floor holds a run when the host's memory cannot be read, nor when the floor is at or above all of the host's
memory, which no wait could meet. On CI with a floor named by the variable, a run waits at most 10 minutes
(`ciMemoryWaitLimit`), then starts and says so: CI never waits forever. On the workstation a run waits until memory
returns, as the decision says.

## What the record says

Each turbo run's note in the `Ended` line (`TurboNote`) gains two optional keys: `waited`, the milliseconds it waited
for memory (`0` when it started at once), and `floorGib`, the floor it was held to. A line written before this step
lacks both and still decodes; `bun run beep check history` adds `after <time> waiting for memory (floor 24 GiB)` to
the widths of a run that waited. The `Started` line is unchanged: it is written before the runner starts and already
holds the available memory and swap at the start (`load`).

## Tests

`test/MemoryFloor.test.ts`, every reading a fixture `/proc/meminfo` text, never the machine's:

- above the floor the gate starts at once and prints one line with the floor and the reading;
- under the floor it prints that it is waiting, still one line after a look that finds memory still short, and
  starts when the reading rises, having waited 10 s on the test clock;
- on CI with a named floor it gives up after the limit and says so; on CI with none, and with no readable memory, it
  starts at once;
- `HostBudget.layerAt` reads the fixture folder's `meminfo` anew after it is rewritten, and `readings` reads
  `BEEP_MEMORY_FLOOR_GIB` and `CI`, passing over `24 GiB`;
- the runner itself, above the floor with 28 GiB available, starts turbo at once with `--concurrency=1`;
- the pure rules: the floor's choice, `memoryShort`, `tasksCarried`, `memoryWidths` and the last stage of `runWidths`.

None was run locally: the baseline was being measured on the workstation, so the brief allowed no test, type check or
lint here. CI ran them; the pull request says how it ended.

## Not verified

- **On the host**, the acceptance line "a check started while available memory is under the floor prints that it is
  waiting and starts when memory returns, and one started above it starts at once". To show it, hold 16 GiB in a
  process, name a floor between what is available with and without it, and let it go:

  ```sh
  avail=$(awk '/MemAvailable/ {print int($2 / 1048576)}' /proc/meminfo)   # GiB available now
  # Above the floor: starts at once, "Memory: started at once: ...".
  BEEP_MEMORY_FLOOR_GIB=8 bun run check:changed
  # Under the floor: hold 16 GiB (written, so it is resident), then start the check with a floor 8 GiB under today's.
  python3 -c 'import signal; b = b"\x01" * (16 << 30); signal.pause()' & hold=$!
  sleep 10; BEEP_MEMORY_FLOOR_GIB=$((avail - 8)) bun run check:changed &
  # It prints "Waiting for memory: ...". Let the memory go; within 5 s it prints "Memory returned after ...".
  sleep 30; kill $hold; wait
  ```

  The hold takes the host 8 GiB under the floor, and letting it go brings it 8 GiB over, so the host needs more than
  16 GiB available to begin with. A floor at or above all the host's memory is off, so name none that high.
- The per-task figure is the baseline's first pass, under node 26, not the second pass under the pinned node.
- A test that runs a real check through `HostBudget.layer` (`PrePushPlan.test.ts`, which this lane may not edit) reads
  the machine's memory: on a workstation under 24 GiB available it would wait until memory returned. On CI no floor
  holds it.

## Two real checks across the same floor

On a GitHub Linux runner at `742e49ecc`, a process held 1 GiB of resident memory. The check read 13.0 GiB available from the host, printed that it was waiting below the configured 13.399 GiB floor, and started 5.002 seconds later after the process released that memory. At startup it read 13.9 GiB available. A second invocation with the same floor started immediately at 14.0 GiB. Both ran Turbo's installed-patches check successfully with one task slot. The archived log includes each reading and the 3 GiB per-task estimate from the one-file baseline. The workstation default remains 24 GiB. [Job, process readings and both check logs](https://github.com/beep-effect/inventory-import/actions/runs/47528903527/job/145701499080)
