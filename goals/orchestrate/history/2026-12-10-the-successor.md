---
type: History
title: "orchestrate, step 8: the successor"
description: What step 8 added (a lapsed lease found by `orchestrator sweep --deliver` starts one successor T3 thread with `/orchestrate` and the lapsed record, recorded in the register before it starts), the order of the write and the start and why, what was checked, and what step 10's rehearsal shows live.
---

# Step 8: the successor

When the timer's `sweep --deliver` finds the lease lapsed it no longer only says so: it starts one T3 thread on the
machine it runs on, with `/orchestrate` and the lapsed record, and that thread claims by the orchestrate skill's
take-over ([decision](../decisions/2026-12-09-a-lapsed-lease-starts-a-successor-thread.md)).

## What was built

- `sweep --deliver` on a lapsed lease, after saying it lapsed:
  1. If the register holds a row whose `owns` is `orchestrator successor for generation <N+1>` and whose last
     contact is younger than one sweep's interval (the record's `sweepMinutes`), it starts nothing and says
     "a successor was started at ...; waiting".
  2. Otherwise it writes the row `orchestrator-successor-<N+1>` (kind `thread`, address `pending`, this machine,
     state `waiting`, an orphan plan), replacing an older row for the same generation, as one commit on the tip it
     read, pushed without force.
  3. It starts the thread: `t3 thread start --title "Orchestrator successor (generation N+1)" --provider <instance>
     --model <model> . -`, run from the clone's root, the message on standard input. The message is `/orchestrate`,
     the lapsed record as text (the lapse and its holder, when the generation was taken and last renewed, the sweep's
     interval, every register row), and what to do: the skill's take-over, then `register retire` of its own row.
  4. It reads the record again and changes the row to name the new thread (address the thread id, state `running`).
- `--provider` and `--model` on `sweep`, used only for a successor. They default to `claude_gmail` and
  `claude-opus-5-5`.
- The orchestrate skill's take-over says that a thread the timer started holds a register row, and retires it once
  its claim holds.

| Found | Written | Started | Said |
| --- | --- | --- | --- |
| Lapsed, no successor row | the row (pending), then the row naming the thread | one thread | started thread `<id>` on `<machine>` |
| Lapsed, a successor row younger than one sweep | nothing | nothing | waiting |
| Lapsed, a successor row a sweep old or older | a new row in its place, then the thread | one thread | started |
| Lapsed, another session wrote the record first | nothing | nothing | waiting when the other write holds a fresh successor row; else "the next sweep looks again" |
| Lapsed, the T3 CLI refuses the start | the row, left pending | nothing | on standard error; tried again after one sweep |
| Held, released or empty | nothing | nothing | as before |

## The order: write the row, then start

The row is written before the thread is started. The record's ref only moves by fast-forward, so when two timers
(two machines, or a timer and a hand-run sweep) find the same lapse, both read the same tip and only one write lands.
The other is refused (`StaleTip`), reads the record again, finds the fresh row, and starts nothing. Starting first and
recording after would let both start a thread before either wrote. The cost of this order is a row that says
`pending` while the CLI starts the thread, and a row left `pending` when the start fails; the freshness window is what
retries it, one sweep later.

Writing the row is allowed to a session that does not hold the role. Every other write by a non-holder is still
refused (`NotHolder`): the successor rule is separate (`successorRow` in `Successor.rules.ts`), applies only while the
record is lapsed, and changes nothing but the register, not the generation, the holder or the lease. The successor's
claim is then the ordinary claim of a lapsed lease. A successor that claims before the row names its thread is not an
error: the row still says `pending` and the line says so; the successor retires it.

## The account

The account-pool skill is a procedure, not code: read the headroom file, prefer a Claude plan with usage, then a
ChatGPT plan, then the Console credits, and name the instance with `t3 thread start --provider <instance> --model
<model>`. So the choice is an input, `--provider`/`--model`, defaulting to the first it names: the first Claude plan,
`claude_gmail`, on `claude-opus-5-5`. A spent default is not an error, since T3 Code's server moves a thread off a
spent account in the pool's order by itself. The timer's command line passes no flags, so it uses the default.

## The T3 CLI's answer

`t3 thread start --help` says it prints the new thread's id; it documents no shape for `--json`. The text form is
read: the last word of the last line, decoded as a thread id. An answer with no id is a failure naming what it
printed, never a thread taken as started.

## The code

- `Successor.schema.ts`: `ProviderInstance`, `ModelSlug`, `ThreadOpening`, `SuccessorAccount`, `SuccessorOutcome`,
  the defaults. `Wake.errors.ts`: `ThreadStartFailed`.
- `T3Cli.task.ts`: `runT3`, the one run of the T3 CLI that the send and the start share.
  `ThreadSend.service.ts` now goes through it.
- `ThreadStart.service.ts`: the start's contract (`start`, and `machine`, the machine it starts on) and its layer,
  so tests stand in for it.
- `Successor.rules.ts`: `successorRow`, `successorStarted`, `successorOpening`, `successorLine` and the names, pure.
- `Successor.task.ts`: `orchestratorSuccessor`, the write, the start and the record of it.
- `Wake.schema.ts`: `OrchestratorDelivery.successor`. `Wake.rules.ts`: its line. `Wake.task.ts`:
  `orchestratorDeliver` fills a lapse. `Orchestrator.task.ts`: `machineName` exported.
- `Orchestrator.command.ts`: `--provider`, `--model`, the description. The `orchestrator` group and the whole tree
  load `ThreadStart`; the root's test layers provide it.
- `docs/commands.md` regenerated.

## Checked

Nothing was run locally (no tests, no type check, no laws, no lint); CI is the check. `bun run beep docs commands
--write` loaded the CLI with the new flags, and `orchestrator sweep --help` printed them. The tests are in
`test/OrchestratorWake.test.ts`, on `TestClock`: a lapse with no successor (the row written pending, one start with
`/orchestrate`, the lapsed record and the account, the row converted to the thread, generation and holder unchanged),
a fresh successor row (nothing written or started), a stale one (a new start in its place), a write another session
beat holding a fresh row (nothing started) and one holding none (nothing started, `Raced`), a refused start (said on
standard error, the row left pending), and a held lease (delivered as before, nothing started).

## Left

- A live lapse, in step 10's rehearsal: a holder stopped on purpose, its lease lapsing, the timer starting the
  successor on DankStation, and the successor claiming the next generation and retiring its row.
