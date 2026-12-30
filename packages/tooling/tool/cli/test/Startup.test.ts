import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

// Decision T7: one entry, and a budget. Every package's check starts the CLI, so a command that does nothing must start
// fast. Loading the whole tree grew from about 185 ms of processor time to about 330 ms over one day's merges, and
// a CI runner measured 705 ms against this budget; so `bin.main.ts` answers `--version` alone from a bare root,
// loading no command and no service, as beep-effect's fast path does.
//
// What is held to the budget is the processor time the start used (user and system, as bash's `time` reports them for
// the one process it started), not the time on the clock. The clock measures the machine as much as the CLI: on a
// four-core CI runner busy with the rest of the check, five starts took over five seconds, and on a pinned core here
// one start took 19 s on the clock for 0.13 s of work. Processor time does not grow while a process waits its turn. It
// does grow while a neighbour shares its core: beside two more test workers on a hosted runner, `laws --help` used 929
// and 1,006 ms at its fastest, where with one worker its first start had been within the budget. So this file runs once
// every other has ended (`startup`, vitest.config.ts).
//
// Measured, with the fast path: about 85 ms on the clock and 120 to 135 ms of processor time on an idle machine (five
// starts; the whole tree took about 210 ms and 320 to 350 ms there). Bun starts several threads, so its
// processor time is above its clock time. The budget was 400 ms on the clock, 3.6 times the start; it is the same
// multiple in processor time, which also leaves room for a runner's slower cores. The fastest of up to five starts is
// what is held to it, and the test stops at the first start within it.
const budgetCpu = Duration.millis(700)

// A second budget, on a command that does work: `laws --help`. The root check starts some sixty `laws` commands, each
// a start of its own, and now a call loads only the group its first word names (`Groups.command.ts`), so a
// `laws` command loads the laws and the repository and no other group. Measured with five starts on an idle machine: 224 to 232 ms of processor time, about 145 ms on the clock (the whole tree, as every call loaded it
// before, took 290 to 307 ms there). The budget is the same 3.6 times the slowest of those, rounded up to ten, so it
// holds what the first one holds, a start grown well past what it was, and not a few milliseconds' drift: the whole
// tree is within it too. The laws added since have used part of that room: measured again, 457 to 528 ms beside a
// bare start of 173 to 184 on the same machine. A law that loaded the TypeScript compiler at the start took it to 740
// there and past the budget on a slow runner, so `LawsStart.test.ts` refuses that load by the imports themselves.
// decision: 2026-12-01-a-second-start-up-budget-on-laws-help
const lawsBudgetCpu = Duration.millis(840)

/** Read Bash's user and system CPU seconds and the command exit status. */
// Nothing here stops a start by the clock: a start that is given no processor for a long time is slow on the clock
// and still right, and stopping it would make the clock a way to fail. A start that truly hangs is ended by the
// test's own limit, which says so.
const script = (args: string) =>
  `LC_ALL=C; TIMEFORMAT="cpu %3U %3S"; time bun src/bin.main.ts ${args} >/dev/null 2>&1; echo "exit $?"`

/** A start held to a budget: what the CLI is asked, and the processor time it may use. */
type Budget = { readonly args: string; readonly cpu: Duration.Duration }

/** What bash printed held no time or no end: the test cannot judge the start, a defect with a tag. */
class StartUnread extends S.TaggedError<StartUnread, { readonly brand: unique symbol }>()("StartUnread", {
  message: S.String
}) {}

const startOnce = Effect.fnUntraced(function* (
  budget: Budget
): Effect.fn.Return<StartResult, PlatformError.PlatformError, ChildProcessSpawner.ChildProcessSpawner> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const said = yield* spawner.string(ChildProcess.make("bash", ["-c", script(budget.args)]), { includeStderr: true })
  const cpu = Str.match(/cpu (\d+)\.(\d{3}) (\d+)\.(\d{3})/)(said)
  const exit = Str.match(/exit (\d+)/)(said)
  // A start whose time or end cannot be read is not a fast one: the test says what bash printed.
  if (O.isNone(cpu) || O.isNone(exit))
    return yield* Effect.die(StartUnread.make({ message: `bash did not time the start: ${said}` }))
  const [, userSeconds, userMillis, systemSeconds, systemMillis] = cpu.value
  return {
    code: Number(exit.value[1]),
    cpu: Duration.sum(
      Duration.fromInputUnsafe({ seconds: Number(userSeconds), milliseconds: Number(userMillis) }),
      Duration.fromInputUnsafe({ seconds: Number(systemSeconds), milliseconds: Number(systemMillis) })
    )
  }
})

type StartResult = { readonly code: number; readonly cpu: Duration.Duration }

/** The starts so far, and the budget they are held to. */
type Tally = { readonly budget: Budget; readonly done: ReadonlyArray<StartResult> }

/** Starts until one is within the budget, five times at most. */
const starts: {
  (
    tally: Tally
  ): (left: number) => Effect.Effect<ReadonlyArray<StartResult>, never, ChildProcessSpawner.ChildProcessSpawner>
  (
    left: number,
    tally: Tally
  ): Effect.Effect<ReadonlyArray<StartResult>, never, ChildProcessSpawner.ChildProcessSpawner>
} = dual(
  2,
  (
    left: number,
    tally: Tally
  ): Effect.Effect<ReadonlyArray<StartResult>, never, ChildProcessSpawner.ChildProcessSpawner> =>
    left === 0
      ? Effect.succeed(tally.done)
      : startOnce(tally.budget).pipe(
          Effect.orDie,
          Effect.flatMap((run) =>
            run.code === 0 && Duration.isLessThan(run.cpu, tally.budget.cpu)
              ? Effect.succeed([...tally.done, run])
              : starts(left - 1, { budget: tally.budget, done: [...tally.done, run] })
          )
        )
)

/** Holds the fastest of up to five starts to its budget, every one of them ending well. */
const heldTo = Effect.fnUntraced(function* (
  budget: Budget
): Effect.fn.Return<void, never, ChildProcessSpawner.ChildProcessSpawner> {
  const runs = yield* starts(5, { budget, done: [] })
  expect(A.map(runs, (run) => run.code)).toEqual(A.map(runs, () => 0))
  const fastest = A.reduce(runs, Duration.infinity, (least, run) => Duration.min(least, run.cpu))
  expect(
    Duration.isLessThan(fastest, budget.cpu),
    `Fastest start used ${Duration.format(fastest)} of CPU time against ${Duration.format(budget.cpu)}.`
  ).toBe(true)
})

layer(NodeServices.layer, { excludeTestServices: true })("the CLI's start-up", (it) => {
  // The limit is not the budget and judges no start's speed: it only ends a start that hangs. Measured: the slowest
  // start seen took 19 s on the clock (one pinned core, for 0.13 s of work), so five of them are 95 s; the limit is
  // three times that, and still well inside the job's 15 minutes.
  it.effect(
    "a command that does nothing starts within the budget, in processor time",
    () => heldTo({ args: "--version", cpu: budgetCpu }),
    300_000
  )

  it.effect(
    "a laws command starts within its own budget, in processor time, loading no other group",
    () => heldTo({ args: "laws --help", cpu: lawsBudgetCpu }),
    300_000
  )

  // The documentation laws and the site's build wait for `docs model`, which loads that one command and the repository,
  // not the whole tree the rest of `docs` loads (`Groups.command.ts`); it is held to the laws' budget.
  it.effect(
    "docs model starts within the laws' budget, in processor time, loading no other command",
    () => heldTo({ args: "docs model --help", cpu: lawsBudgetCpu }),
    300_000
  )
})
