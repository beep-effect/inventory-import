/**
 * `orchestrator sweep --deliver`, `orchestrator timer install` and `orchestrator timer status`: the sweep sent to the
 * thread the role's record names, the systemd user timer that runs that send every half hour, and the one that runs
 * `orchestrator tell` every minute.
 *
 * **Details**
 *
 * Must not break: a delivery reads the record when it sends, so a handover needs nothing rebound, and it renews
 * nothing. The record of the last sweep sent is removed before a send and written after it, so a send that is refused,
 * or taken and then not recorded, costs at most one message sent twice and never one kept back; a record that cannot
 * be written is said beside the delivery, which stands. A lapsed lease starts at most one successor thread a sweep's
 * interval, however many timers find it. Install writes a unit file only when its text differs from what is there, and
 * a dry run writes nothing and runs nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { readLines } from "../../Text.schema.ts"
import type { MergeGitHub } from "../Pr/MergeGitHub.service.ts"
import { LookupFailed } from "../Pr/Sources.schema.ts"
import { RoleStore } from "./RoleStore.service.ts"
import type { SuccessorAccount } from "./Successor.schema.ts"
import { orchestratorSuccessor } from "./Successor.task.ts"
import type { OrchestratorSweep } from "./Sweep.schema.ts"
import { orchestratorSweep } from "./Sweep.task.ts"
import type { SweepGitHub } from "./SweepGitHub.service.ts"
import type { SweptRecordShape } from "./SweptRecord.service.ts"
import { SweptRecord } from "./SweptRecord.service.ts"
import type { ThreadSendShape } from "./ThreadSend.service.ts"
import { ThreadSend } from "./ThreadSend.service.ts"
import type { ThreadStart } from "./ThreadStart.service.ts"
import {
  alreadySaid,
  deliveryMessage,
  deliveryOf,
  fileStateLine,
  fileStateOf,
  installCommands,
  leftLines,
  pairOf,
  sweptOf,
  timerFiles,
  timerStateLine,
  timersOf
} from "./Wake.rules.ts"
import type { SweepTarget, SweptEntry, TimerUnitFile } from "./Wake.schema.ts"
import {
  OrchestratorDelivery,
  SweepDelivery,
  ThreadPost,
  TimerFileState,
  TimerName,
  TimerSetting
} from "./Wake.schema.ts"

/** Sends the sweep to the target's thread, and says what became of it; a send that fails is said, never raised. */
const sendTo = (ask: {
  readonly threads: ThreadSendShape
  readonly report: OrchestratorSweep
  readonly target: SweepTarget
}): Effect.Effect<SweepDelivery> =>
  ask.threads.send(ThreadPost.make({ threadId: ask.target.threadId, message: deliveryMessage(ask) })).pipe(
    Effect.match({
      onFailure: (failed) =>
        SweepDelivery.cases.SendFailed.make({
          generation: ask.target.generation,
          threadId: ask.target.threadId,
          machine: ask.target.machine,
          said: failed.said
        }),
      onSuccess: () =>
        SweepDelivery.cases.Sent.make({
          generation: ask.target.generation,
          threadId: ask.target.threadId,
          machine: ask.target.machine
        })
    })
  )

/** What became of a sweep that was to be sent, and why its record could not be written when it was sent without one. */
type Recorded = { readonly delivery: SweepDelivery; readonly unrecorded: O.Option<string> }

/**
 * Sends the sweep with no record of an earlier one left, and records it once it was sent. The send stands whatever
 * becomes of the record: a removal that failed matters only when the write that would have replaced the file failed too.
 */
const sendRecorded = Effect.fn("Orchestrator.sendRecorded")(function* (ask: {
  readonly threads: ThreadSendShape
  readonly record: SweptRecordShape
  readonly report: OrchestratorSweep
  readonly target: SweepTarget
  readonly swept: SweptEntry
}): Effect.fn.Return<Recorded> {
  const forgotten = yield* Effect.result(ask.record.forget)
  const delivery = yield* sendTo(ask)
  if (!SweepDelivery.guards.Sent(delivery)) return { delivery, unrecorded: O.none() }
  const written = yield* Effect.result(ask.record.write(ask.swept))
  const kept = forgotten.pipe(
    Result.getFailure,
    A.fromOption,
    A.map((failed) => `; the record of an earlier sweep could not be removed either: ${failed.message}`),
    A.join("")
  )
  const unrecorded = written.pipe(
    Result.getFailure,
    O.map((failed) => `${failed.message}${kept}`)
  )
  return { delivery, unrecorded }
})

/**
 * `orchestrator sweep --deliver`: the sweep, then the record read again and the sweep sent to the thread of the
 * generation held now, unless it says what the last one sent said and the holder's lease outlasts the next sweep; an
 * empty, released or lapsed record, or a holder with no thread, is said instead. A lapsed
 * lease is then filled: one successor thread is started on the account given, unless one started less than a sweep
 * ago.
 *
 * @category programs
 */
export const orchestratorDeliver = Effect.fn("Orchestrator.deliver")(function* <R>(ask: {
  readonly account: Effect.Effect<SuccessorAccount, RepoError, R>
}): Effect.fn.Return<
  OrchestratorDelivery,
  RepoError,
  SweepGitHub | MergeGitHub | RoleStore | SweptRecord | ThreadSend | ThreadStart | R
> {
  const report = yield* orchestratorSweep()
  const store = yield* RoleStore
  const threads = yield* ThreadSend
  const sweptRecord = yield* SweptRecord
  const now = yield* DateTime.now
  const tip = yield* Effect.result(store.read)
  const target = tip.pipe(
    Result.mapError((failed) => SweepDelivery.cases.RecordUnread.make({ said: failed.said })),
    Result.flatMap((read) => deliveryOf({ current: read.record, now }))
  )
  const { delivery, unrecorded } = yield* target.pipe(
    Result.match({
      onFailure: (unsent) => Effect.succeed<Recorded>({ delivery: unsent, unrecorded: O.none() }),
      onSuccess: Effect.fnUntraced(function* (found): Effect.fn.Return<Recorded> {
        const swept = sweptOf({ report, target: found, now })
        const last = yield* sweptRecord.read
        const record = tip.pipe(
          Result.getSuccess,
          O.flatMap((read) => read.record)
        )
        const said = alreadySaid({ last, swept, record })
        if (O.isSome(said)) {
          const unchanged = SweepDelivery.cases.Unchanged.make({
            generation: found.generation,
            threadId: found.threadId,
            machine: found.machine,
            sentAt: said.value.sentAt
          })
          return { delivery: unchanged, unrecorded: O.none() }
        }
        return yield* sendRecorded({ threads, record: sweptRecord, report, target: found, swept })
      })
    })
  )
  const successor = yield* tip.pipe(
    Result.match({
      onFailure: () => Effect.succeedNone,
      onSuccess: (read) =>
        SweepDelivery.guards.Lapsed(delivery)
          ? ask.account.pipe(
              Effect.flatMap((account) => orchestratorSuccessor({ tip: read, account })),
              Effect.asSome
            )
          : Effect.succeedNone
    })
  )
  return OrchestratorDelivery.make({ report, delivery, unrecorded, successor })
})

/** Each unit file install writes, at its place in the systemd user folder, built from this clone and the T3 CLI. */
const timerPlace = Effect.fn("Orchestrator.timerPlace")(function* (
  names: ReadonlyArray<TimerName>
): Effect.fn.Return<ReadonlyArray<readonly [string, TimerUnitFile]>, RepoError, Repo> {
  const repo = yield* Repo
  const home = yield* Config.schema(S.NonEmptyString, "HOME").pipe(
    Effect.mapError(() =>
      RepoError.make({ path: "HOME", message: "HOME is not set, so the systemd user folder could not be found" })
    )
  )
  const t3Cli = yield* Config.option(Config.schema(S.NonEmptyString, "T3CODE_CLI_PATH")).pipe(
    Effect.orElseSucceed(() => O.none<string>())
  )
  const folder = repo.join(home, ".config", "systemd", "user")
  const setting = TimerSetting.make({ root: repo.root, t3Cli })
  return A.map(timerFiles({ setting, names }), (unit) => Tuple.make(repo.join(folder, unit.name), unit))
})

/** A unit file's text on disk, when there is one. */
const foundText = Effect.fn("Orchestrator.foundText")(function* (
  file: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  if (!(yield* repo.exists(file))) return O.none()
  const text = yield* repo.text(file)
  return O.some(text)
})

/** Writes one unit file unless its text is already what install writes. */
const writeUnit = Effect.fn("Orchestrator.writeUnit")(function* (
  placed: readonly [string, TimerUnitFile]
): Effect.fn.Return<Line, RepoError, Repo> {
  const repo = yield* Repo
  const [file, unit] = placed
  const found = yield* foundText(file)
  if (TimerFileState.is.Matches(fileStateOf({ wanted: unit, found }))) return out(`${file}: unchanged.`)
  yield* repo.write(file, unit.text)
  return out(`${file}: written.`)
})

/** Runs `systemctl --user` with these words, and says whether it did. */
const systemctl = Effect.fn("Orchestrator.systemctl")(function* (
  words: ReadonlyArray<string>
): Effect.fn.Return<Line, RepoError, Repo> {
  const repo = yield* Repo
  const command = `systemctl --user ${A.join(words, " ")}`
  const answer = yield* repo.run("systemctl", A.prepend(words, "--user"), { stdin: "" })
  if (answer.code === 0) return out(`${command}: done.`)
  return err(`${command} exited ${answer.code}: ${LookupFailed.reasonLine(answer.stderr)}`)
})

/** The properties `systemctl --user show` gives of one unit, one line each, prefixed with the unit's name. */
const systemdShow = Effect.fn("Orchestrator.systemdShow")(function* (ask: {
  readonly unit: string
  readonly properties: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(
    "systemctl",
    ["--user", "show", ask.unit, `--property=${A.join(ask.properties, ",")}`],
    { stdin: "" }
  )
  if (answer.code !== 0) {
    return [err(`systemctl --user show ${ask.unit} exited ${answer.code}: ${LookupFailed.reasonLine(answer.stderr)}`)]
  }
  const lines = yield* readLines(answer.stdout)
  return A.map(lines, (line) => out(`${ask.unit} ${line}`))
})

/**
 * `orchestrator timer install`: write the sweep's and the tell's services and timers into the systemd user folder when
 * they differ, reload systemd and enable and start both timers. With `only`, do that for the one timer named and leave
 * the other as it is; with `dryRun`, print the files and the commands and
 * touch nothing.
 *
 * @category programs
 */
export const orchestratorTimerInstall = Effect.fn("Orchestrator.timerInstall")(function* (ask: {
  readonly dryRun: boolean
  readonly only: O.Option<TimerName>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const names = timersOf(ask.only)
  const commands = installCommands(names)
  const placed = yield* timerPlace(names)
  if (ask.dryRun) {
    return A.flatten([
      A.map(placed, ([file, unit]) => out(`Would write ${file}:\n${unit.text}`)),
      A.map(commands, (words) => out(`Would run: systemctl --user ${A.join(words, " ")}`)),
      leftLines(names)
    ])
  }
  const written = yield* Effect.forEach(placed, writeUnit, { concurrency: 1 })
  const ran = yield* Effect.forEach(commands, systemctl, { concurrency: 1 })
  return A.flatten([written, ran, leftLines(names)])
})

/** One timer as systemd has it: whether it is on, its last and next firing, and its service's last result. */
const timerShown = Effect.fn("Orchestrator.timerShown")(function* (
  name: TimerName
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const units = pairOf(name)
  const timer = yield* systemdShow({
    unit: units.timer,
    properties: ["ActiveState", "LastTriggerUSec", "NextElapseUSecRealtime"]
  })
  const service = yield* systemdShow({
    unit: units.service,
    properties: ["ActiveState", "Result", "ExecMainStatus", "ExecMainExitTimestamp"]
  })
  const state = timerStateLine({ name, shown: A.map(timer, (line) => line.text) })
  return A.flatten([A.fromOption(state), timer, service])
})

/**
 * `orchestrator timer status`: whether each unit file is there and as install writes it, then for the sweep's timer and
 * the tell's, whether it is on, its last and next firing and its service's last result, as systemd says them.
 *
 * @category programs
 */
export const orchestratorTimerStatus = Effect.fn("Orchestrator.timerStatus")(function* (): Effect.fn.Return<
  ReadonlyArray<Line>,
  RepoError,
  Repo
> {
  const placed = yield* timerPlace(TimerName.literals)
  const files = yield* Effect.forEach(
    placed,
    ([file, unit]) =>
      foundText(file).pipe(Effect.map((found) => fileStateLine({ file, state: fileStateOf({ wanted: unit, found }) }))),
    { concurrency: 1 }
  )
  const timers = yield* Effect.forEach(TimerName.literals, timerShown, { concurrency: 1 })
  return A.appendAll(files, A.flatten(timers))
})
