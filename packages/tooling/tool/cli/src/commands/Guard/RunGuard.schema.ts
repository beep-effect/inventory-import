/**
 * What a guard is told, and what one poll of it decides, as pure data over one reading of the process table: the
 * order its owner writes as the guard's words, why a guard stops, the phases it goes through, and the step a poll
 * takes.
 *
 * **Details**
 *
 * A guard is a process of this CLI started beside a child that a run must not outlive. It watches the child's owner,
 * the CLI process that spawned it, and, when the CLI was started by a `bun run` (`bun run check`), that launcher too.
 * While both live it only records the run: the child and every process below it by parent. When the owner is proved
 * dead it sends the child's group the child's own stop signal, waits the child's grace, then sends SIGKILL to the
 * group and to every recorded process, in three rounds. When the launcher alone is proved dead it sends the owner
 * SIGTERM, its normal interruption, so the owner ends its own run as a Ctrl-C would and starts nothing more; the kill
 * rounds follow only if the run outlives the child's grace and a margin. Nothing here reads `/proc` or sends a
 * signal; `keepGuard` does, through `ProcessTable` and `ProcessSignals`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import type * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"
import type { ProcStat, ProcessSignal, ProcessState } from "../Check/ProcessTable.schema.ts"
import {
  ProcessIdentity,
  StopSignal,
  groupWitnessOf,
  isLiveIdentity,
  rowOf,
  runOf
} from "../Check/ProcessTable.schema.ts"

/** A process identity codec that retains the opaque type when its key annotations rebuild it. */
const GuardIdentity = S.toEncoded(ProcessIdentity).pipe(S.decodeTo(ProcessIdentity))

/**
 * What a guard is told: whose death to watch for, which child to end, and how
 *
 * @see {@link GuardOrder.Encoded} for fields such as `owner` and `launcher`
 * @category models
 */
export class GuardOrder extends S.Opaque<GuardOrder, { readonly brand: unique symbol }>()(
  S.Struct({
    owner: GuardIdentity.pipe(
      S.annotateKey({
        description: "The process whose death the guard watches for: the CLI process that spawned the child"
      })
    ),
    launcher: GuardIdentity.pipe(
      S.annotateKey({
        description:
          "The bun run that started the owner, when one did: its death makes the guard send the owner SIGTERM"
      }),
      S.OptionFromOptionalKey
    ),
    target: GuardIdentity.pipe(
      S.annotateKey({
        description:
          "The child to end, which leads its own process group: its pid is the one group the guard may signal"
      })
    ),
    signal: StopSignal.pipe(S.annotateKey({ description: "The signal the child's normal interruption gets" })),
    grace: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "How long the child has to stop after that signal before it gets SIGKILL" })
    )
  }).pipe(
    $I.annotate("GuardOrder", {
      description: "What a guard is told: whose death to watch for, which child to end, and how"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(GuardOrder)
}

export declare namespace GuardOrder {
  /**
   * `GuardOrder` as it is written.
   *
   * @see {@link GuardOrder} for the schema that checks fields such as `owner` and `launcher`
   * @category models
   */
  export interface Encoded {
    readonly owner: ProcessIdentity.Encoded
    readonly launcher?: ProcessIdentity.Encoded
    readonly target: ProcessIdentity.Encoded
    readonly signal: StopSignal.Encoded
    readonly grace: number
  }
}

/**
 * The words of the `guard` command that carry `order`, the group's name first: what the owner starts the guard
 * with, and what the command's flags read back. `--launcher-pid` and `--launcher-start` are written only when the
 * order names a launcher.
 *
 * @category converting
 */
export const guardWordsOf = (order: GuardOrder): ReadonlyArray<string> => [
  "guard",
  "--owner-pid",
  `${order.owner.pid}`,
  "--owner-start",
  `${order.owner.startTicks}`,
  ...O.match(order.launcher, {
    onNone: (): ReadonlyArray<string> => [],
    onSome: (launcher): ReadonlyArray<string> => [
      "--launcher-pid",
      `${launcher.pid}`,
      "--launcher-start",
      `${launcher.startTicks}`
    ]
  }),
  "--target-pid",
  `${order.target.pid}`,
  "--target-start",
  `${order.target.startTicks}`,
  "--signal",
  order.signal,
  "--grace-ms",
  `${Duration.toMillis(order.grace)}`
]

/**
 * Why a guard stopped on its own: no tracked processes left, kill rounds spent, or an unverified group
 *
 * @see {@link GuardEnd.Encoded} for the input alternatives including `"RunEnded"` and `"KillsSent"`
 * @category models
 */
export const GuardEnd = LiteralKit(["RunEnded", "KillsSent", "UnverifiedGroup"]).pipe(
  $I.annotate("GuardEnd", {
    description: "Why a guard stopped on its own: no tracked processes left, kill rounds spent, or an unverified group"
  })
)

export type GuardEnd = typeof GuardEnd.Type

export declare namespace GuardEnd {
  /**
   * `GuardEnd` as it is written.
   *
   * @see {@link GuardEnd} for the schema that distinguishes the cases including `"RunEnded"` and `"KillsSent"`
   * @category models
   */
  export type Encoded = "RunEnded" | "KillsSent" | "UnverifiedGroup"
}

export type SignalTarget = Data.TaggedEnum<{
  readonly Process: { readonly identity: ProcessIdentity }
  readonly Group: { readonly group: number; readonly witness: ProcessIdentity }
}>

/**
 * What one signal is sent to: one recorded process, or the target's process group, with the recorded process whose
 * reading proves the group still the run's.
 *
 * @category models
 */
export const SignalTarget = Data.taggedEnum<SignalTarget>()

export type GuardPhase = Data.TaggedEnum<{
  readonly Watching: { readonly run: ReadonlyArray<ProcessIdentity> }
  readonly Ending: { readonly run: ReadonlyArray<ProcessIdentity>; readonly until: DateTime.Utc }
  readonly Killing: { readonly run: ReadonlyArray<ProcessIdentity>; readonly round: number }
}>

/**
 * Where a guard is: watching a live owner, giving the run its grace after the stop signal until `until`, or sending
 * SIGKILL round by round. `run` is the run recorded so far, nothing in it proved ended.
 *
 * @category models
 */
export const GuardPhase = Data.taggedEnum<GuardPhase>()

export type GuardStep = Data.TaggedEnum<{
  readonly Wait: { readonly next: GuardPhase }
  readonly Send: {
    readonly next: GuardPhase
    readonly signal: ProcessSignal
    readonly targets: ReadonlyArray<SignalTarget>
    readonly fallback?: ReadonlyArray<SignalTarget>
  }
  readonly Exit: { readonly end: GuardEnd }
}>

/**
 * What one poll decided: wait and go on in `next`, send `signal` to each of `targets` (each proved again right before
 * its send) and go on in `next`, or stop for `end`. If the initial group signal is refused, `fallback` holds the
 * recorded individual targets to try. When no initial stop is accepted the guard watches again before entering grace.
 *
 * @category models
 */
export const GuardStep = Data.taggedEnum<GuardStep>()

/** How often a guard reads the table while it watches or gives the grace: the meter's own cadence. */
const watchEvery = Duration.seconds(2)

/** How far apart the kill rounds are. */
const killEvery = Duration.millis(200)

/** How many rounds of SIGKILL a guard sends before it stops. */
const killRounds = 3

/**
 * How long past the child's grace an owner sent SIGTERM is given to end its run itself before the kill rounds: the
 * time its runtime takes to begin its interruption. An owner that ends its run ends its guard with it.
 */
const ownStopMargin = Duration.seconds(5)

/**
 * How long a guard sleeps before its next poll in `phase`: two seconds while it watches or gives the grace, 200
 * milliseconds between kill rounds.
 *
 * @category getters
 */
export const pollEvery = (phase: GuardPhase): Duration.Duration =>
  GuardPhase.$match(phase, {
    Watching: () => watchEvery,
    Ending: () => watchEvery,
    Killing: () => killEvery
  })

/**
 * A poll that could not list `/proc`: nothing is sent. Watching keeps its phase; a grace that is over still goes on to
 * the kill rounds, and a kill round is still counted, so a guard that has started to end a run always stops.
 */
const blindStep = (input: { readonly phase: GuardPhase; readonly now: DateTime.Utc }): GuardStep =>
  GuardPhase.$match(input.phase, {
    Watching: (phase) => GuardStep.Wait({ next: phase }),
    Ending: (phase) =>
      DateTime.isLessThan(input.now, phase.until)
        ? GuardStep.Wait({ next: phase })
        : GuardStep.Wait({ next: GuardPhase.Killing({ run: phase.run, round: 1 }) }),
    Killing: ({ run, round }) =>
      round >= killRounds
        ? GuardStep.Exit({ end: "KillsSent" })
        : GuardStep.Wait({ next: GuardPhase.Killing({ run, round: round + 1 }) })
  })

/**
 * What one poll of a guard decides from the owner's state, the launcher's, and one reading of the table. `launcher`
 * is none when the order names no launcher, or once the guard no longer watches; `reading` is none when `/proc` could
 * not be listed; `provedGone` holds the pids a listing proved missing.
 *
 * **Details**
 *
 * The run is the target and every process recorded so far that is not proved ended, with every process now below a
 * live one by parent (`runOf`). If the run is empty but the table still shows a live process in the target's group,
 * its ownership is unverified (`UnverifiedGroup`): the number may already belong to a different group. An empty
 * run without such a process ends as `RunEnded`. While the guard watches, a live or unknown owner only grows the
 * run: the target alone ending does not stop it, since processes of
 * the run in other groups may outlive it. An owner proved dead sends the stop signal to the target's group when a live
 * process of the run still sits in it, or else to each live process of the run, and starts the grace. A live owner
 * whose launcher is proved dead is sent SIGTERM, and the grace starts with the margin added: the owner stops its child
 * with the child's own signal and grace, as at a Ctrl-C, and ends the guard. When the grace is over, each poll sends
 * SIGKILL to the group and to each live process, three rounds; each round walks the table again, so a child born
 * since the last one is found while its parent lives.
 *
 * **Gotchas**
 *
 * The owner and the launcher are read only while the guard watches: once the grace has started, a pid of either
 * reused by another process changes nothing. A launcher that is Unknown (its stat unreadable, nothing proving it
 * gone) is waited on, as an unknown owner is, and so is a dead launcher over an owner that is Unknown: nothing is sent
 * that a read cannot prove. The owner is sent SIGTERM only, never SIGKILL, and the launcher is never signalled.
 *
 * @category getters
 */
export const guardStepOf = (input: {
  readonly order: GuardOrder
  readonly phase: GuardPhase
  readonly owner: ProcessState
  readonly launcher: O.Option<ProcessState>
  readonly reading: O.Option<{
    readonly stats: ReadonlyArray<ProcStat>
    readonly provedGone: HashSet.HashSet<number>
  }>
  readonly self: number
  readonly now: DateTime.Utc
}): GuardStep => {
  const { order, phase } = input
  if (O.isNone(input.reading)) return blindStep({ phase, now: input.now })
  const { stats, provedGone } = input.reading.value
  const run = runOf({ stats, recorded: A.prepend(phase.run, order.target), provedGone, self: input.self })
  if (GuardPhase.$is("Watching")(phase) && input.owner === "Live" && O.contains(input.launcher, "Dead"))
    return GuardStep.Send({
      signal: "SIGTERM",
      targets: [SignalTarget.Process({ identity: order.owner })],
      next: GuardPhase.Ending({
        run,
        until: DateTime.addDuration(input.now, Duration.sum(order.grace, ownStopMargin))
      })
    })
  if (A.isReadonlyArrayEmpty(run)) {
    const visibleGroup = A.some(stats, (stat) => !stat.zombie && stat.group === order.target.pid)
    return GuardStep.Exit({ end: visibleGroup ? "UnverifiedGroup" : "RunEnded" })
  }
  const each = A.map(
    A.filter(run, (identity) => isLiveIdentity({ identity, stat: rowOf({ stats, pid: identity.pid }) })),
    (identity) => SignalTarget.Process({ identity })
  )
  const group = O.map(groupWitnessOf({ stats, run, group: order.target.pid }), (witness) =>
    SignalTarget.Group({ group: order.target.pid, witness })
  )
  const kill = (round: number) =>
    GuardStep.Send({
      signal: "SIGKILL",
      targets: A.appendAll(O.toArray(group), each),
      next: GuardPhase.Killing({ run, round })
    })
  return GuardPhase.$match(phase, {
    Watching: () => {
      if (input.owner === "Dead")
        return GuardStep.Send({
          signal: order.signal,
          targets: O.match(group, { onNone: () => each, onSome: (target) => [target] }),
          ...(O.isSome(group) ? { fallback: each } : {}),
          next: GuardPhase.Ending({ run, until: DateTime.addDuration(input.now, order.grace) })
        })
      return GuardStep.Wait({ next: GuardPhase.Watching({ run }) })
    },
    Ending: ({ until }) =>
      DateTime.isLessThan(input.now, until) ? GuardStep.Wait({ next: GuardPhase.Ending({ run, until }) }) : kill(1),
    Killing: ({ round }) => (round >= killRounds ? GuardStep.Exit({ end: "KillsSent" }) : kill(round + 1))
  })
}

/**
 * Whether a read of the table at this moment proves `target` still the run's: for a process, its pid with the
 * recorded start and not a zombie; for the group, its witness so, and still in the group. `stat` is the fresh read of
 * the process's pid, or of the witness's.
 *
 * @category predicates
 */
export const provedNow = (input: { readonly target: SignalTarget; readonly stat: O.Option<ProcStat> }): boolean =>
  SignalTarget.$match(input.target, {
    Process: ({ identity }) => isLiveIdentity({ identity, stat: input.stat }),
    Group: ({ group, witness }) =>
      isLiveIdentity({ identity: witness, stat: input.stat }) && O.exists(input.stat, (stat) => stat.group === group)
  })
