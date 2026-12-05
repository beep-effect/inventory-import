/**
 * The run guard (`RunGuard.schema.ts`, `Guard.task.ts`, `Guard.command.ts`, `RunGuard.service.ts`): a process is the
 * one recorded only while its pid has the stamped start and is not a zombie; the run is the target and what is below
 * it by parent, kept until proved ended; a poll waits while the owner lives and, once it is dead, stops the group,
 * gives the grace and then kills, only what a read at that moment proves; a live owner whose `bun run` launcher is
 * dead is sent SIGTERM, and the kills follow only past the grace and its margin; the owner starts the guard as its own
 * process with no stdio and none of the hook's variables, unref'd at once, names its launcher when a `bun run` is its
 * parent, and ends the guard only while it runs.
 *
 * **Details**
 *
 * Every table is held in memory and every signal and spawn is a stand-in that records it: no real process is started,
 * read or signalled, and the test clock alone drives a guard.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, it } from "@effect/vitest"
import { assertInclude, assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import type * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import type { RepoError } from "../src/Cli.errors.ts"
import type { ProcStat, ProcessState } from "../src/commands/Check/ProcessTable.schema.ts"
import {
  ProcessIdentity,
  argvOf,
  groupWitnessOf,
  identityStateOf,
  isBunRun,
  procStatOf,
  runOf
} from "../src/commands/Check/ProcessTable.schema.ts"
import type { ProcUnreadable } from "../src/commands/Check/ProcessTable.service.ts"
import { prePushProcess } from "../src/commands/Ci/PrePushProcess.task.ts"
import { guardCommand } from "../src/commands/Guard/Guard.command.ts"
import { keepGuard } from "../src/commands/Guard/Guard.task.ts"
import type { GuardEnd } from "../src/commands/Guard/RunGuard.schema.ts"
import {
  GuardOrder,
  GuardPhase,
  GuardStep,
  SignalTarget,
  guardStepOf,
  guardWordsOf,
  provedNow
} from "../src/commands/Guard/RunGuard.schema.ts"
import { RunGuard } from "../src/commands/Guard/RunGuard.service.ts"
import type { FixtureProcess } from "./support/proc.ts"
import { guardRecorded, guardSpawner, signalsRecorded, statLine, tableOver } from "./support/proc.ts"

/** The stat a fixture process's line reads as. */
const statOf = (process: FixtureProcess): ProcStat => O.getOrThrow(procStatOf(statLine(process)))

/** The identity of a process: its pid and the tick it started at. */
const id = (input: { readonly pid: number; readonly start: number }): ProcessIdentity =>
  ProcessIdentity.make({ pid: input.pid, startTicks: input.start })

// The host: init, a shell, the owner (the CLI), turbo under it in its own group, a task of turbo's in a group of its
// own with a Vitest worker, a process of the shell's that is not the run's, and the guard, a child of the owner.
const init: FixtureProcess = { pid: 1, name: "systemd", ppid: 0, start: 1 }
const shell: FixtureProcess = { pid: 50, name: "zsh", ppid: 1, start: 4000 }
const owner: FixtureProcess = { pid: 100, name: "bun", ppid: 50, start: 5000 }
const turbo: FixtureProcess = { pid: 200, name: "turbo", ppid: 100, group: 200, start: 5100 }
const task: FixtureProcess = { pid: 300, name: "bun", ppid: 200, group: 300, start: 5200 }
const worker: FixtureProcess = { pid: 301, name: "node", ppid: 300, group: 300, start: 5300 }
const unrelated: FixtureProcess = { pid: 500, name: "vim", ppid: 50, start: 4500 }
const guard: FixtureProcess = { pid: 900, name: "bun", ppid: 100, group: 900, start: 5050 }
const host: ReadonlyArray<FixtureProcess> = [init, shell, owner, turbo, task, worker, unrelated, guard]

/** The identities of the run as the owner stamps and the guard records them. */
const turboId = id({ pid: 200, start: 5100 })
const taskId = id({ pid: 300, start: 5200 })
const workerId = id({ pid: 301, start: 5300 })

/** What the owner tells the guard of turbo: SIGINT, and twenty seconds; no launcher. */
const order = GuardOrder.make({
  owner: id({ pid: 100, start: 5000 }),
  launcher: O.none(),
  target: turboId,
  signal: "SIGINT",
  grace: Duration.seconds(20)
})

// The `bun run check` a person typed, the owner's parent when it launched the owner.
const launcher: FixtureProcess = { pid: 60, name: "bun", ppid: 50, start: 4900, cmdline: ["bun", "run", "check"] }
const launcherId = id({ pid: 60, start: 4900 })

/** The same order with the launcher named. */
const launchedOrder = GuardOrder.make({
  owner: order.owner,
  launcher: O.some(launcherId),
  target: order.target,
  signal: order.signal,
  grace: order.grace
})

/** The pids of a run, in its order. */
const pidsOf = (run: ReadonlyArray<ProcessIdentity>): string =>
  A.join(
    A.map(run, (identity) => `${identity.pid}`),
    ","
  )

/** A phase as one line. */
const phaseLine = (phase: GuardPhase): string =>
  GuardPhase.$match(phase, {
    Watching: ({ run }) => `Watching ${pidsOf(run)}`,
    Ending: ({ run, until }) => `Ending ${pidsOf(run)} until ${DateTime.toEpochMillis(until)}`,
    Killing: ({ run, round }) => `Killing ${pidsOf(run)} round ${round}`
  })

/** Where a signal goes, as one word or two. */
const targetLine = (target: SignalTarget): string =>
  SignalTarget.$match(target, {
    Process: ({ identity }) => `${identity.pid}`,
    Group: ({ group }) => `group ${group}`
  })

/** What a poll decided, as one line. */
const stepLine = (step: GuardStep): string =>
  GuardStep.$match(step, {
    Wait: ({ next }) => `Wait, ${phaseLine(next)}`,
    Send: ({ signal, targets, next }) =>
      `Send ${signal} to ${A.join(A.map(targets, targetLine), ", ")}, ${phaseLine(next)}`,
    Exit: ({ end }) => `Exit ${end}`
  })

/**
 * What one poll decides over `processes`, the guard being pid 900 and the clock at `now` milliseconds. With a
 * `launcher` state the order names the launcher; without one it names none.
 */
const stepOf = (input: {
  readonly phase: GuardPhase
  readonly owner: ProcessState
  readonly launcher?: ProcessState
  readonly processes: O.Option<ReadonlyArray<FixtureProcess>>
  readonly provedGone?: ReadonlyArray<number>
  readonly now?: number
}): string =>
  stepLine(
    guardStepOf({
      order: P.isUndefined(input.launcher) ? order : launchedOrder,
      phase: input.phase,
      owner: input.owner,
      launcher: O.fromUndefinedOr(input.launcher),
      reading: O.map(input.processes, (processes) => ({
        stats: A.map(processes, statOf),
        provedGone: HashSet.fromIterable(input.provedGone ?? [])
      })),
      self: 900,
      now: DateTime.makeUnsafe(input.now ?? 4000)
    })
  )

/** The whole run as the guard records it. */
const wholeRun = [turboId, taskId, workerId]

/** The host with `pids` gone and the processes of `changed` in place of theirs. */
const hostWith = (input: {
  readonly gone?: ReadonlyArray<number>
  readonly changed?: ReadonlyArray<FixtureProcess>
}): ReadonlyArray<FixtureProcess> => {
  const changed = input.changed ?? []
  const kept = A.filter(
    host,
    (process) => !A.contains(input.gone ?? [], process.pid) && !A.some(changed, (other) => other.pid === process.pid)
  )
  return A.appendAll(kept, changed)
}

describe("a recorded process", () => {
  it("is Live only while its pid has the stamped start and is not a zombie", () => {
    const state = (input: { readonly stat: O.Option<ProcStat>; readonly gone: boolean }) =>
      identityStateOf({ identity: workerId, stat: input.stat, gone: input.gone })
    strictEqual(state({ stat: O.some(statOf(worker)), gone: false }), "Live")
    strictEqual(state({ stat: O.some(statOf({ ...worker, start: 9999 })), gone: false }), "Dead")
    strictEqual(state({ stat: O.some(statOf({ ...worker, state: "Z" })), gone: false }), "Dead")
    strictEqual(state({ stat: O.none(), gone: true }), "Dead")
    // A row that could not be read where `/proc` hides processes proves nothing.
    strictEqual(state({ stat: O.none(), gone: false }), "Unknown")
  })
})

describe("the run", () => {
  it("is the target and everything below it by parent, a reused pid and a zombie left out, an orphan kept", () => {
    const stats = A.map(
      [
        init,
        shell,
        owner,
        turbo,
        { pid: 201, name: "esbuild", ppid: 200, start: 5110 },
        { pid: 202, name: "tsrs", ppid: 200, start: 5120, state: "Z" as const },
        { pid: 210, name: "sibling", ppid: 100, start: 5150 },
        { ...task, ppid: 1 },
        worker,
        { pid: 400, name: "reused", ppid: 1, start: 7000 },
        { pid: 600, name: "bun", ppid: 200, start: 5400 }
      ],
      statOf
    )
    const run = runOf({
      stats,
      recorded: [turboId, taskId, id({ pid: 400, start: 6000 })],
      provedGone: HashSet.empty(),
      self: 600
    })
    deepStrictEqual(pidsOf(run), "200,300,201,301")
  })

  it("keeps a recorded process missing from one scan until it is proved gone", () => {
    const watching = GuardPhase.Watching({ run: wholeRun })
    const scanMissed = O.some(hostWith({ gone: [300, 301] }))
    strictEqual(stepOf({ phase: watching, owner: "Live", processes: scanMissed }), "Wait, Watching 200,300,301")
    strictEqual(
      stepOf({ phase: watching, owner: "Live", processes: scanMissed, provedGone: [300, 301] }),
      "Wait, Watching 200"
    )
    // The target missing from one scan, unproved, with the owner alive: the guard waits, it does not stop.
    strictEqual(
      stepOf({
        phase: GuardPhase.Watching({ run: [] }),
        owner: "Live",
        processes: O.some(hostWith({ gone: [200, 300, 301] }))
      }),
      "Wait, Watching 200"
    )
  })

  it("rejects a mixed-age parent edge while preserving younger children and previously recorded orphans", () => {
    const stats = A.map(
      [turbo, { ...task, start: 5500 }, worker, { ...worker, pid: 302, start: 5600 }, { ...worker, pid: 303, ppid: 1 }],
      statOf
    )
    const run = runOf({
      stats,
      recorded: [turboId, id({ pid: 303, start: 5300 })],
      provedGone: HashSet.empty(),
      self: 900
    })
    deepStrictEqual(pidsOf(run), "200,303,300,302")
  })
})

describe("a group", () => {
  it("is the run's only while a live recorded process sits in it", () => {
    const run = [turboId, taskId]
    assertSome(groupWitnessOf({ stats: A.map(host, statOf), run, group: 200 }), turboId)
    assertNone(
      groupWitnessOf({ stats: A.map(hostWith({ changed: [{ ...turbo, start: 9999 }] }), statOf), run, group: 200 })
    )
    assertNone(
      groupWitnessOf({ stats: A.map(hostWith({ changed: [{ ...turbo, state: "Z" }] }), statOf), run, group: 200 })
    )
  })
})

describe("a signal", () => {
  it("is sent only to what a read at that moment proves", () => {
    const toWorker = SignalTarget.Process({ identity: workerId })
    const toGroup = SignalTarget.Group({ group: 200, witness: turboId })
    assertTrue(provedNow({ target: toWorker, stat: O.some(statOf(worker)) }))
    assertTrue(provedNow({ target: toGroup, stat: O.some(statOf(turbo)) }))
    deepStrictEqual(
      [
        provedNow({ target: toWorker, stat: O.some(statOf({ ...worker, start: 9999 })) }),
        provedNow({ target: toWorker, stat: O.some(statOf({ ...worker, state: "Z" })) }),
        provedNow({ target: toWorker, stat: O.none() }),
        provedNow({ target: toGroup, stat: O.some(statOf({ ...turbo, group: 777 })) })
      ],
      [false, false, false, false]
    )
  })
})

describe("a poll", () => {
  const all = O.some(host)

  it("waits while the owner lives, and the run grows by a new child", () => {
    const watching = GuardPhase.Watching({ run: [] })
    strictEqual(stepOf({ phase: watching, owner: "Live", processes: all }), "Wait, Watching 200,300,301")
    const born: FixtureProcess = { pid: 302, name: "node", ppid: 300, group: 300, start: 5400 }
    strictEqual(
      stepOf({ phase: GuardPhase.Watching({ run: wholeRun }), owner: "Live", processes: O.some(A.append(host, born)) }),
      "Wait, Watching 200,300,301,302"
    )
  })

  it("keeps watching an orphan of the run once the target has ended", () => {
    strictEqual(
      stepOf({
        phase: GuardPhase.Watching({ run: wholeRun }),
        owner: "Live",
        processes: O.some(hostWith({ gone: [200], changed: [{ ...task, ppid: 1 }] })),
        provedGone: [200]
      }),
      "Wait, Watching 300,301"
    )
  })

  it("never sends while the owner is unknown, and keeps its phase when /proc cannot be listed", () => {
    const watching = GuardPhase.Watching({ run: wholeRun })
    strictEqual(stepOf({ phase: watching, owner: "Unknown", processes: all }), "Wait, Watching 200,300,301")
    strictEqual(stepOf({ phase: watching, owner: "Dead", processes: O.none() }), "Wait, Watching 200,300,301")
    const ending = GuardPhase.Ending({ run: wholeRun, until: DateTime.makeUnsafe(24000) })
    strictEqual(stepOf({ phase: ending, owner: "Dead", processes: O.none() }), "Wait, Ending 200,300,301 until 24000")
    // A grace that is over goes on to the kill rounds even blind, so a guard that has begun to end a run stops.
    strictEqual(
      stepOf({ phase: ending, owner: "Unknown", processes: O.none(), now: 24000 }),
      "Wait, Killing 200,300,301 round 1"
    )
  })

  it("stops the group once the owner is dead, and gives the grace", () => {
    strictEqual(
      stepOf({ phase: GuardPhase.Watching({ run: wholeRun }), owner: "Dead", processes: all }),
      "Send SIGINT to group 200, Ending 200,300,301 until 24000"
    )
  })

  it("stops each orphan of the run when no live process of it is left in the group", () => {
    strictEqual(
      stepOf({
        phase: GuardPhase.Watching({ run: wholeRun }),
        owner: "Dead",
        processes: O.some(hostWith({ gone: [100, 200], changed: [{ ...task, ppid: 1 }] })),
        provedGone: [200]
      }),
      "Send SIGINT to 300, 301, Ending 300,301 until 24000"
    )
  })

  it("waits out the grace, then kills the group and each process, three rounds", () => {
    const ending = GuardPhase.Ending({ run: wholeRun, until: DateTime.makeUnsafe(24000) })
    strictEqual(
      stepOf({ phase: ending, owner: "Unknown", processes: all, now: 22000 }),
      "Wait, Ending 200,300,301 until 24000"
    )
    strictEqual(
      stepOf({ phase: ending, owner: "Unknown", processes: all, now: 24000 }),
      "Send SIGKILL to group 200, 200, 300, 301, Killing 200,300,301 round 1"
    )
    strictEqual(
      stepOf({ phase: GuardPhase.Killing({ run: wholeRun, round: 1 }), owner: "Unknown", processes: all }),
      "Send SIGKILL to group 200, 200, 300, 301, Killing 200,300,301 round 2"
    )
    strictEqual(
      stepOf({ phase: GuardPhase.Killing({ run: wholeRun, round: 3 }), owner: "Unknown", processes: all }),
      "Exit KillsSent"
    )
  })

  it("counts a kill round it could not read, so a blind guard still ends", () => {
    strictEqual(
      stepOf({ phase: GuardPhase.Killing({ run: wholeRun, round: 1 }), owner: "Unknown", processes: O.none() }),
      "Wait, Killing 200,300,301 round 2"
    )
    strictEqual(
      stepOf({ phase: GuardPhase.Killing({ run: wholeRun, round: 3 }), owner: "Unknown", processes: O.none() }),
      "Exit KillsSent"
    )
  })

  it("stops when every process of the run is proved ended, in any phase", () => {
    const ended = O.some(hostWith({ gone: [200, 300, 301] }))
    const provedGone = [200, 300, 301]
    deepStrictEqual(
      A.map(
        [
          GuardPhase.Watching({ run: wholeRun }),
          GuardPhase.Ending({ run: wholeRun, until: DateTime.makeUnsafe(24000) }),
          GuardPhase.Killing({ run: wholeRun, round: 1 })
        ],
        (phase) => stepOf({ phase, owner: "Live", processes: ended, provedGone })
      ),
      ["Exit RunEnded", "Exit RunEnded", "Exit RunEnded"]
    )
  })

  it("reports uncertainty when an unrecorded orphan is visible in the old group", () => {
    const orphan = { ...worker, ppid: 1, group: 200 }
    const phases = [
      GuardPhase.Watching({ run: [turboId] }),
      GuardPhase.Ending({ run: [turboId], until: DateTime.makeUnsafe(24000) }),
      GuardPhase.Killing({ run: [turboId], round: 1 })
    ]
    const observed = hostWith({ gone: [100, 200, 300], changed: [orphan] })
    for (const phase of phases) {
      strictEqual(
        stepOf({ phase, owner: "Dead", processes: O.some(observed), provedGone: [200] }),
        "Exit UnverifiedGroup"
      )
    }
  })
})

describe("a launcher", () => {
  it("is read from a command line, each argument ended by NUL", () => {
    deepStrictEqual(argvOf("bun\u0000run\u0000check\u0000"), ["bun", "run", "check"])
    deepStrictEqual(argvOf("a\u0000\u0000b\u0000"), ["a", "", "b"])
    deepStrictEqual(argvOf(""), [])
  })

  it("is a bun run, by its program's base name and its first word that is not a flag", () => {
    const cli = "packages/tooling/tool/cli/src/bin.main.ts"
    deepStrictEqual(
      A.map(
        [
          ["bun", "run", "check"],
          ["bun", "run", "beep", "ci", "preflight", "HEAD"],
          ["bun", "run", "--silent", "beep", "check", "run", "--", "turbo", "run", "lint"],
          ["/opt/bun/bin/bun.native", "run", "check"],
          ["bun", "run", cli, "--", "ci", "preflight", "HEAD"]
        ],
        isBunRun
      ),
      [true, true, true, true, true]
    )
    deepStrictEqual(
      A.map(
        [
          ["/usr/bin/zsh"],
          ["lefthook", "run", "pre-push"],
          ["git", "push", "origin", "HEAD"],
          ["node", "/work/repo/node_modules/.bin/vitest"],
          ["bun", "x", "fallow", "check"],
          ["bun", cli, "check"],
          ["bun", "--cwd", "apps", "run", "x"],
          []
        ],
        isBunRun
      ),
      [false, false, false, false, false, false, false, false]
    )
  })
})

describe("a poll with a launcher", () => {
  const launched = O.some(hostWith({ changed: [launcher, { ...owner, ppid: 60 }] }))
  const watching = GuardPhase.Watching({ run: wholeRun })

  it("sends the owner SIGTERM when the launcher is dead and the owner lives, and gives the grace and a margin", () => {
    strictEqual(
      stepOf({ phase: watching, owner: "Live", launcher: "Dead", processes: launched }),
      "Send SIGTERM to 100, Ending 200,300,301 until 29000"
    )
  })

  it("stops the owner from starting another step when the launcher and last recorded child have just exited", () => {
    strictEqual(
      stepOf({
        phase: watching,
        owner: "Live",
        launcher: "Dead",
        processes: O.some(hostWith({ gone: [200, 300, 301] })),
        provedGone: [200, 300, 301]
      }),
      "Send SIGTERM to 100, Ending  until 29000"
    )
  })

  it("waits while the launcher lives or is unknown, or while the owner is unknown", () => {
    deepStrictEqual(
      A.map(
        [
          { owner: "Live", launcher: "Live" },
          { owner: "Live", launcher: "Unknown" },
          { owner: "Unknown", launcher: "Dead" }
        ] as const,
        (states) => stepOf({ phase: watching, ...states, processes: launched })
      ),
      ["Wait, Watching 200,300,301", "Wait, Watching 200,300,301", "Wait, Watching 200,300,301"]
    )
  })

  it("stops the group as before when the owner itself is dead, whatever the launcher", () => {
    strictEqual(
      stepOf({ phase: watching, owner: "Dead", launcher: "Dead", processes: launched }),
      "Send SIGINT to group 200, Ending 200,300,301 until 24000"
    )
  })

  it("with no launcher, decides as before", () => {
    deepStrictEqual(
      [
        stepOf({ phase: watching, owner: "Live", processes: launched }),
        stepOf({ phase: watching, owner: "Dead", processes: launched })
      ],
      ["Wait, Watching 200,300,301", "Send SIGINT to group 200, Ending 200,300,301 until 24000"]
    )
  })
})

/** The services a guard runs on: a table over `processes` with the guard as pid 900, and signals written to `sent`. */
const guardContext = (input: {
  readonly processes: Ref.Ref<ReadonlyArray<FixtureProcess>>
  readonly sent: Ref.Ref<ReadonlyArray<string>>
  readonly direct?: Ref.Ref<ReadonlyArray<FixtureProcess>>
  readonly listed?: Ref.Ref<boolean>
  readonly hidden?: ReadonlyArray<number>
}) => Layer.build(Layer.merge(tableOver({ ...input, self: 900 }), signalsRecorded(input.sent)))

describe("the guard command", () => {
  const cli = Command.runWith(Command.make("beep").pipe(Command.withSubcommands([guardCommand])), {
    version: "0.0.0"
  })

  it.effect(
    "reads back the order the owner writes: whose death, which run, which signal and how long a grace",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The owner is gone and turbo, given to init, still runs. The owner and turbo started at other ticks, so a flag
      // read into another's place reads a run that is not there, and the guard sends nothing.
      const processes = yield* Ref.make<ReadonlyArray<FixtureProcess>>([
        init,
        shell,
        { ...turbo, ppid: 1 },
        { ...guard, ppid: 1 }
      ])
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const platform = yield* Layer.build(NodeServices.layer)
      const running = yield* cli(guardWordsOf(order)).pipe(
        Effect.provideContext(guarded),
        Effect.provideContext(platform),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      const stopped = yield* Ref.get(sent)
      deepStrictEqual(stopped, ["SIGINT group 200"])
      // Twenty seconds after the stop, and not before, the grace is over.
      yield* TestClock.adjust("18 seconds")
      const killed = yield* Ref.get(sent)
      deepStrictEqual(killed, ["SIGINT group 200", "SIGKILL group 200", "SIGKILL 200"])
      yield* Fiber.interrupt(running)
    })
  )

  it.effect(
    "reads back the launcher the owner writes, by its pid and its start",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      // The launcher, the owner and turbo each started at another tick than any pid here: a launcher's flag read into
      // another's place names a process that is not there, which reads as dead and sends SIGTERM while it lives; the
      // launcher read as the owner sends the group SIGINT once it dies.
      const processes = yield* Ref.make(hostWith({ changed: [launcher, { ...owner, ppid: 60 }] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const platform = yield* Layer.build(NodeServices.layer)
      const running = yield* cli(guardWordsOf(launchedOrder)).pipe(
        Effect.provideContext(guarded),
        Effect.provideContext(platform),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      const whileLaunched = yield* Ref.get(sent)
      deepStrictEqual(whileLaunched, [])
      // The launcher is killed; the kernel gives the owner to init.
      yield* Ref.set(processes, hostWith({ changed: [{ ...owner, ppid: 1 }] }))
      yield* TestClock.adjust("2 seconds")
      const afterLauncher = yield* Ref.get(sent)
      deepStrictEqual(afterLauncher, ["SIGTERM 100"])
      yield* Fiber.interrupt(running)
    })
  )
})

describe("a guard whose owner is killed outright", () => {
  it.effect(
    "stops turbo's group, then kills it and every process of the run, and touches nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ProcUnreadable, Scope.Scope> {
      const processes = yield* Ref.make<ReadonlyArray<FixtureProcess>>(host)
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const running = yield* keepGuard(order).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      const whileOwnerLives = yield* Ref.get(sent)
      deepStrictEqual(whileOwnerLives, [])
      // The owner is killed; the kernel gives turbo to init.
      yield* Ref.set(processes, hostWith({ gone: [100], changed: [{ ...turbo, ppid: 1 }] }))
      yield* TestClock.adjust("2 seconds")
      const afterDeath = yield* Ref.get(sent)
      deepStrictEqual(afterDeath, ["SIGINT group 200"])
      // Turbo is still there when the grace is over.
      yield* TestClock.adjust("20 seconds")
      const afterGrace = yield* Ref.get(sent)
      deepStrictEqual(afterGrace, [
        "SIGINT group 200",
        "SIGKILL group 200",
        "SIGKILL 200",
        "SIGKILL 300",
        "SIGKILL 301"
      ])
      yield* Ref.set(processes, hostWith({ gone: [100, 200, 300, 301] }))
      yield* TestClock.adjust("200 millis")
      const end = yield* Fiber.join(running)
      strictEqual(end, "RunEnded")
      const sentAtEnd = yield* Ref.get(sent)
      strictEqual(A.length(sentAtEnd), 5)
    })
  )

  it.effect(
    "never signals a pid that another process took after the owner's death",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const processes = yield* Ref.make<ReadonlyArray<FixtureProcess>>(host)
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const running = yield* keepGuard(order).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* Ref.set(processes, hostWith({ gone: [100], changed: [{ ...turbo, ppid: 1 }] }))
      yield* TestClock.adjust("2 seconds")
      // The worker ends and its pid goes to a process of the shell's.
      yield* Ref.set(
        processes,
        hostWith({
          gone: [100],
          changed: [
            { ...turbo, ppid: 1 },
            { pid: 301, name: "ssh", ppid: 50, start: 9999 }
          ]
        })
      )
      yield* TestClock.adjust("20 seconds")
      const afterReuse = yield* Ref.get(sent)
      deepStrictEqual(afterReuse, ["SIGINT group 200", "SIGKILL group 200", "SIGKILL 200", "SIGKILL 300"])
      yield* Fiber.interrupt(running)
    })
  )

  it.effect(
    "signals nothing more once it is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const processes = yield* Ref.make<ReadonlyArray<FixtureProcess>>(host)
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const running = yield* keepGuard(order).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* Ref.set(processes, hostWith({ gone: [100], changed: [{ ...turbo, ppid: 1 }] }))
      yield* TestClock.adjust("2 seconds")
      yield* Fiber.interrupt(running)
      yield* TestClock.adjust("30 seconds")
      const afterInterrupt = yield* Ref.get(sent)
      deepStrictEqual(afterInterrupt, ["SIGINT group 200"])
    })
  )

  it.effect(
    "stops recorded descendants when the group witness changes after the listing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ProcUnreadable, Scope.Scope> {
      // The poll's listing still shows turbo; a read of pid 200 a moment later finds another process there.
      const processes = yield* Ref.make(hostWith({ gone: [100], changed: [{ ...turbo, ppid: 1 }] }))
      const direct = yield* Ref.make(hostWith({ gone: [100], changed: [{ ...turbo, ppid: 1, start: 9999 }] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent, direct })
      const running = yield* keepGuard(order).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      const stopped = yield* Ref.get(sent)
      deepStrictEqual(stopped, ["SIGINT 300", "SIGINT 301"])
      yield* TestClock.adjust("20 seconds")
      const end = yield* Fiber.join(running)
      strictEqual(end, "KillsSent")
      const killed = yield* Ref.get(sent)
      deepStrictEqual(killed, [
        "SIGINT 300",
        "SIGINT 301",
        "SIGKILL 300",
        "SIGKILL 301",
        "SIGKILL 300",
        "SIGKILL 301",
        "SIGKILL 300",
        "SIGKILL 301"
      ])
    })
  )

  it.effect(
    "polls again before starting grace when nobody accepted the initial signal",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const present = hostWith({ gone: [100, 300, 301], changed: [{ ...turbo, ppid: 1 }] })
      const processes = yield* Ref.make(present)
      const direct = yield* Ref.make(hostWith({ gone: [100, 200, 300, 301] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent, direct })
      const running = yield* keepGuard(order).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      deepStrictEqual(yield* Ref.get(sent), [])
      yield* Ref.set(direct, present)
      yield* TestClock.adjust("2 seconds")
      deepStrictEqual(yield* Ref.get(sent), ["SIGINT group 200"])
      yield* TestClock.adjust("18 seconds")
      deepStrictEqual(yield* Ref.get(sent), ["SIGINT group 200"])
      yield* Fiber.interrupt(running)
    })
  )

  it.effect(
    "takes an owner whose pid another process now holds, or a zombie owner, as killed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const owners: ReadonlyArray<FixtureProcess> = [
        { ...owner, name: "ssh", start: 7777 },
        { ...owner, state: "Z" }
      ]
      const stoppedBy = yield* Effect.forEach(
        owners,
        Effect.fnUntraced(function* (
          killed: FixtureProcess
        ): Effect.fn.Return<ReadonlyArray<string>, never, Scope.Scope> {
          const processes = yield* Ref.make(hostWith({ changed: [killed] }))
          const sent = yield* Ref.make<ReadonlyArray<string>>([])
          const guarded = yield* guardContext({ processes, sent })
          const running = yield* keepGuard(order).pipe(
            Effect.provideContext(guarded),
            Effect.forkChild({ startImmediately: true })
          )
          yield* TestClock.adjust("2 seconds")
          yield* Fiber.interrupt(running)
          return yield* Ref.get(sent)
        }),
        { concurrency: 1 }
      )
      deepStrictEqual(stoppedBy, [["SIGINT group 200"], ["SIGINT group 200"]])
    })
  )

  it.effect(
    "goes on to its kill rounds and stops when /proc cannot be listed past the grace, sending nothing blind",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ProcUnreadable, Scope.Scope> {
      const processes = yield* Ref.make(hostWith({ gone: [100], changed: [{ ...turbo, ppid: 1 }] }))
      const listed = yield* Ref.make(true)
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent, listed })
      const running = yield* keepGuard(order).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      yield* Ref.set(listed, false)
      yield* TestClock.adjust("20 seconds")
      const end = yield* Fiber.join(running)
      strictEqual(end, "KillsSent")
      const blind = yield* Ref.get(sent)
      deepStrictEqual(blind, ["SIGINT group 200"])
    })
  )

  it.effect(
    "fails, sending nothing, when it cannot read its own stat",
    // A guard that ends instead of failing fails the test with its end.
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GuardEnd, Scope.Scope> {
      const processes = yield* Ref.make(hostWith({ gone: [100, 900], changed: [{ ...turbo, ppid: 1 }] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const refused = yield* keepGuard(order).pipe(Effect.provideContext(guarded), Effect.flip)
      strictEqual(refused.reason, "900/stat could not be read")
      const nothing = yield* Ref.get(sent)
      deepStrictEqual(nothing, [])
    })
  )
})

describe("a guard whose owner's launcher is killed outright", () => {
  it.effect(
    "sends the owner SIGTERM, never the launcher, and kills the run only past the grace and its margin",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ProcUnreadable, Scope.Scope> {
      const processes = yield* Ref.make(hostWith({ changed: [launcher, { ...owner, ppid: 60 }] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const running = yield* keepGuard(launchedOrder).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      const whileLaunched = yield* Ref.get(sent)
      deepStrictEqual(whileLaunched, [])
      // The launcher is killed; the owner, given to init, lives on with turbo. The guard keeps no parent link.
      yield* Ref.set(processes, hostWith({ changed: [{ ...owner, ppid: 1 }] }))
      yield* TestClock.adjust("2 seconds")
      const asked = yield* Ref.get(sent)
      deepStrictEqual(asked, ["SIGTERM 100"])
      // The owner does not end its run: twenty seconds of grace and five of margin pass, and nothing more is sent.
      yield* TestClock.adjust("24 seconds")
      const duringGrace = yield* Ref.get(sent)
      deepStrictEqual(duringGrace, ["SIGTERM 100"])
      yield* TestClock.adjust("2 seconds")
      const afterGrace = yield* Ref.get(sent)
      deepStrictEqual(afterGrace, ["SIGTERM 100", "SIGKILL group 200", "SIGKILL 200", "SIGKILL 300", "SIGKILL 301"])
      yield* Ref.set(processes, hostWith({ gone: [200, 300, 301], changed: [{ ...owner, ppid: 1 }] }))
      yield* TestClock.adjust("200 millis")
      const end = yield* Fiber.join(running)
      strictEqual(end, "RunEnded")
    })
  )

  it.effect(
    "takes a launcher whose pid another process now holds as killed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const reused: FixtureProcess = { pid: 60, name: "ssh", ppid: 50, start: 7777 }
      const processes = yield* Ref.make(hostWith({ changed: [reused, { ...owner, ppid: 1 }] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent })
      const running = yield* keepGuard(launchedOrder).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("2 seconds")
      yield* Fiber.interrupt(running)
      const asked = yield* Ref.get(sent)
      deepStrictEqual(asked, ["SIGTERM 100"])
    })
  )

  it.effect(
    "waits on a launcher it cannot read and nothing proves gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const processes = yield* Ref.make(hostWith({ changed: [launcher, { ...owner, ppid: 60 }] }))
      const sent = yield* Ref.make<ReadonlyArray<string>>([])
      const guarded = yield* guardContext({ processes, sent, hidden: [60] })
      const running = yield* keepGuard(launchedOrder).pipe(
        Effect.provideContext(guarded),
        Effect.forkChild({ startImmediately: true })
      )
      yield* TestClock.adjust("30 seconds")
      yield* Fiber.interrupt(running)
      const nothing = yield* Ref.get(sent)
      deepStrictEqual(nothing, [])
    })
  )
})

/** Lets other fibers run until `ready` holds, for a hundred turns at most. */
const settled = Effect.fnUntraced(function* (ready: Effect.Effect<boolean>): Effect.fn.Return<void> {
  for (let turn = 0; turn < 100; turn += 1) {
    const done = yield* ready
    if (done) return
    yield* Effect.yieldNow
  }
})

/**
 * The owner's side over a table where pid 100 is the owner and `target` is the process to guard, having asked once for
 * a guard of it; `again` asks once more. This process is pid 100, or `self` when given. Its parent is the shell, or
 * `parent` when given.
 */
const ownerSide = Effect.fnUntraced(function* (input: {
  readonly target: O.Option<FixtureProcess>
  readonly self?: number
  readonly parent?: FixtureProcess
  readonly guardError?: string
}): Effect.fn.Return<
  {
    readonly commands: Ref.Ref<ReadonlyArray<ChildProcess.StandardCommand>>
    readonly events: Ref.Ref<ReadonlyArray<string>>
    readonly exit: Deferred.Deferred<number>
    readonly watched: Scope.Closeable
    readonly again: Effect.Effect<void>
  },
  never,
  Scope.Scope
> {
  const parent = input.parent ?? shell
  const processes = yield* Ref.make<ReadonlyArray<FixtureProcess>>(
    A.appendAll(
      A.dedupeWith([init, shell, parent, { ...owner, ppid: parent.pid }], (one, other) => one.pid === other.pid),
      O.toArray(input.target)
    )
  )
  const commands = yield* Ref.make<ReadonlyArray<ChildProcess.StandardCommand>>([])
  const events = yield* Ref.make<ReadonlyArray<string>>([])
  const exit = yield* Deferred.make<number>()
  const services = yield* Layer.build(
    RunGuard.layer.pipe(
      Layer.provide(
        Layer.mergeAll(
          tableOver({ processes, self: input.self ?? 100 }),
          guardSpawner({ commands, events, exit, stderr: input.guardError ?? "" }),
          Path.layer
        )
      )
    )
  )
  const watched = yield* Scope.make()
  const variables = ConfigProvider.fromUnknown({ HOME: "/work/home", PATH: "/usr/bin", BEEP_GIT_PRE_PUSH: "1" })
  const runGuard = Context.get(services, RunGuard)
  const again = runGuard
    .watch({ target: 200, command: "turbo", signal: "SIGINT", grace: Duration.seconds(20) })
    .pipe(Scope.provide(watched), Effect.provideService(ConfigProvider.ConfigProvider, variables))
  yield* again
  return { commands, events, exit, watched, again }
})

describe("the owner's side of a guard", () => {
  it.effect(
    "starts the guard in its own group with no terminal streams or hook variables, then unrefs it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { commands, events, watched } = yield* ownerSide({ target: O.some(turbo) })
      yield* settled(
        events.pipe(
          Ref.get,
          Effect.map((now) => A.length(now) >= 2)
        )
      )
      const started = yield* Ref.get(events)
      deepStrictEqual(started, ["spawn", "unref"])
      const spawned = yield* Ref.get(commands)
      strictEqual(A.length(spawned), 1)
      const command = O.getOrThrow(A.head(spawned))
      strictEqual(command.command, Process.execPath)
      const words = A.filter(command.args, P.isString)
      strictEqual(words[0], "--smol")
      assertInclude(words[1], "bin.main.ts")
      deepStrictEqual(A.drop(words, 2), guardWordsOf(order))
      deepStrictEqual(
        [command.options.stdin, command.options.stdout, command.options.stderr, command.options.extendEnv],
        ["ignore", "ignore", "pipe", false]
      )
      deepStrictEqual(A.sort(R.keys(command.options.env ?? {}), Order.String), ["HOME", "PATH"])
      strictEqual(command.options.detached, true)
      yield* Scope.close(watched, Exit.void)
    })
  )

  it.effect(
    "names the bun run that launched it in the guard's order, and no other parent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const wordsOf = Effect.fnUntraced(function* (
        parent: FixtureProcess
      ): Effect.fn.Return<ReadonlyArray<string>, never, Scope.Scope> {
        const side = yield* ownerSide({ target: O.some(turbo), parent })
        yield* settled(side.commands.pipe(Ref.get, Effect.map(A.isReadonlyArrayNonEmpty)))
        const spawned = yield* Ref.get(side.commands)
        yield* Scope.close(side.watched, Exit.void)
        return A.drop(A.filter(O.getOrThrow(A.head(spawned)).args, P.isString), 2)
      })
      const launched = yield* wordsOf(launcher)
      deepStrictEqual(launched, guardWordsOf(launchedOrder))
      const parents: ReadonlyArray<FixtureProcess> = [
        { pid: 60, name: "lefthook", ppid: 50, start: 4900, cmdline: ["lefthook", "run", "pre-push"] },
        { pid: 60, name: "bun", ppid: 50, start: 4900, cmdline: ["bun", "x", "fallow"] },
        { ...launcher, start: 5100 },
        { ...launcher, state: "Z" }
      ]
      const others = yield* Effect.forEach(parents, wordsOf, { concurrency: 1 })
      deepStrictEqual(
        others,
        A.map(parents, () => guardWordsOf(order))
      )
    })
  )

  it.effect(
    "sends SIGTERM once to a guard still running when the run ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { events, watched } = yield* ownerSide({ target: O.some(turbo) })
      yield* settled(
        events.pipe(
          Ref.get,
          Effect.map((now) => A.length(now) >= 2)
        )
      )
      yield* Scope.close(watched, Exit.void)
      const ended = yield* Ref.get(events)
      deepStrictEqual(ended, ["spawn", "unref", "kill SIGTERM"])
    })
  )

  it.effect(
    "never signals a guard that has ended on its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { events, exit, watched } = yield* ownerSide({ target: O.some(turbo) })
      yield* settled(
        events.pipe(
          Ref.get,
          Effect.map((now) => A.length(now) >= 2)
        )
      )
      yield* Deferred.succeed(exit, 0)
      yield* Scope.close(watched, Exit.void)
      const afterExit = yield* Ref.get(events)
      deepStrictEqual(afterExit, ["spawn", "unref"])
      const errors = yield* TestConsole.errorLines
      deepStrictEqual(errors, [])
    })
  )

  it.effect(
    "says so in one line when the guard ends early with a failure",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { events, exit, watched } = yield* ownerSide({ target: O.some(turbo) })
      yield* settled(
        events.pipe(
          Ref.get,
          Effect.map((now) => A.length(now) >= 2)
        )
      )
      yield* Deferred.succeed(exit, 1)
      yield* settled(Effect.map(TestConsole.errorLines, A.isReadonlyArrayNonEmpty))
      const said = yield* TestConsole.errorLines
      deepStrictEqual(said, ["the guard of turbo ended early (status 1): a kill -9 of this run now leaves it running"])
      yield* Scope.close(watched, Exit.void)
    })
  )

  it.effect(
    "relays the guard's uncertain group ownership to the live CLI",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const guardError =
        "Process group 200 has live members of uncertain ownership. Check the processes before cleanup."
      const { events, exit, watched } = yield* ownerSide({ target: O.some(turbo), guardError })
      yield* settled(
        events.pipe(
          Ref.get,
          Effect.map((now) => A.length(now) >= 2)
        )
      )
      yield* Deferred.succeed(exit, 1)
      yield* settled(Effect.map(TestConsole.errorLines, A.isReadonlyArrayNonEmpty))
      deepStrictEqual(yield* TestConsole.errorLines, [`the guard of turbo: ${guardError}`])
      yield* Scope.close(watched, Exit.void)
    })
  )

  it.effect(
    "starts no guard over a process that is not this process's own running child",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const stranger = yield* ownerSide({ target: O.some({ ...turbo, ppid: 50 }) })
      const gone = yield* ownerSide({ target: O.none() })
      const strangerSpawned = yield* Ref.get(stranger.commands)
      const goneSpawned = yield* Ref.get(gone.commands)
      deepStrictEqual([A.length(strangerSpawned), A.length(goneSpawned)], [0, 0])
      yield* Scope.close(stranger.watched, Exit.void)
      yield* Scope.close(gone.watched, Exit.void)
    })
  )

  it.effect(
    "refuses to guard a child that does not lead its group",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { commands, watched } = yield* ownerSide({ target: O.some({ ...turbo, group: 100 }) })
      deepStrictEqual(yield* Ref.get(commands), [])
      deepStrictEqual(yield* TestConsole.errorLines, [
        "the guard of turbo could not start: the child does not lead its group: a kill -9 of this run now leaves it running"
      ])
      yield* Scope.close(watched, Exit.void)
    })
  )

  it.effect(
    "starts no guard, and says so once for the process, when this process's own stat is unreadable",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { again, commands, watched } = yield* ownerSide({ target: O.some(turbo), self: 777 })
      yield* again
      const spawned = yield* Ref.get(commands)
      strictEqual(A.length(spawned), 0)
      const said = yield* TestConsole.errorLines
      deepStrictEqual(said, [
        "the guard of turbo could not start: this process's own stat is unreadable: a kill -9 of this run now leaves it running"
      ])
      yield* Scope.close(watched, Exit.void)
    })
  )
})

describe("a pre-push call", () => {
  it.effect(
    "guards a step with SIGTERM and forty seconds, ends the step before its guard, and never guards a helper",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | Config.ConfigError, Scope.Scope> {
      const commands = yield* Ref.make<ReadonlyArray<ChildProcess.StandardCommand>>([])
      const events = yield* Ref.make<ReadonlyArray<string>>([])
      const watched = yield* Ref.make<ReadonlyArray<string>>([])
      const exit = yield* Deferred.make<number>()
      const spawner = yield* Layer.build(guardSpawner({ commands, events, exit, released: "step stop" }))
      const { spawn: spawnChild } = Context.get(spawner, ChildProcessSpawner.ChildProcessSpawner)
      const withGuard = Effect.provideService(RunGuard, guardRecorded({ watched, events, spawnChild }))
      const step = yield* prePushProcess({
        cwd: "/work/repo",
        command: "bun",
        args: ["run", "--silent", "beep", "check", "laws"],
        guarded: true
      }).pipe(withGuard, Effect.provideContext(spawner), Effect.forkChild({ startImmediately: true }))
      yield* settled(watched.pipe(Ref.get, Effect.map(A.isReadonlyArrayNonEmpty)))
      const asked = yield* Ref.get(watched)
      deepStrictEqual(asked, ["SIGTERM 40000ms bun run --silent beep check laws for 900"])
      // The push is interrupted: the step's scope closes first, so its stop and grace run while its guard still watches.
      yield* Fiber.interrupt(step)
      const ended = yield* Ref.get(events)
      deepStrictEqual(ended, ["spawn", "step stop", "guard end"])
      // A helper whose answer is read at once gets no guard.
      yield* Deferred.succeed(exit, 0)
      const helper = yield* prePushProcess({ cwd: "/work/repo", command: "git", args: ["status"] }).pipe(
        withGuard,
        Effect.provideContext(spawner)
      )
      strictEqual(helper.code, 0)
      const afterHelper = yield* Ref.get(watched)
      strictEqual(A.length(afterHelper), 1)
    })
  )
})
