/**
 * Ask every machine that reads the store's list of erased sessions to wait while an erase is at work, and put the
 * erased sessions on that list.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RefusalsStopped } from "./AgentRecordTool.errors.ts"
import { RebuildStopped } from "./AgentRecordTool.errors.ts"
import type { EraseJob, ListedJobs } from "./EraseWords.rules.ts"
import { jobsUnlisted, jobsWithout, sessionOfJob, stillListed } from "./EraseWords.rules.ts"
import type { RefusedSessions } from "./RefusedSessions.schema.ts"
import { RefusedSession } from "./RefusedSessions.schema.ts"
import { heldRefusals, refusalsAtHand, writeRefusals } from "./RefusedSessions.task.ts"

/**
 * An erase command that may hold the store.
 *
 * **Details**
 *
 * `id` is the same each time the same command runs, so that a second run takes over the hold of one that was killed.
 * `pause` is how long a machine that has just read the list may still go by it. `listed` follows the sessions that the
 * command puts on the list, so that a failure at any point can name those it leaves there.
 *
 * @category models
 */
export interface EraseHold {
  readonly id: string
  readonly url: string
  readonly pause: Duration.Duration
  readonly listed: Ref.Ref<ListedJobs>
}

type Failure = Config.ConfigError | PlatformError.PlatformError | RefusalsStopped
type Services = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
/** The part of a store's list that an erase goes by. */
type AtHand = O.Option<Pick<RefusedSessions, "entries" | "holds">>

interface HoldChange {
  readonly hold: EraseHold
  readonly jobs: ReadonlyArray<EraseJob>
}

/** The list's entries for the jobs that erase a session whose sender is known. */
const entriesOf = (jobs: ReadonlyArray<EraseJob>): Effect.Effect<ReadonlyArray<RefusedSession>> =>
  Effect.map(DateTime.now, (refusedAt) =>
    A.filterMap(
      jobs,
      Filter.fromPredicateOption((job) =>
        O.flatMap(sessionOfJob(job), ({ harness, sessionId, sender }) =>
          O.map(O.fromUndefinedOr(sender), (known) =>
            RefusedSession.make({ harness, sessionId, sender: known, refusedAt })
          )
        )
      )
    )
  )

/** Write the hold and the jobs' entries, and read them back. Nothing when no list is set up on this machine. */
const writeHold = Effect.fnUntraced(function* ({
  hold,
  jobs
}: HoldChange): Effect.fn.Return<O.Option<RefusedSessions>, Failure, Services> {
  const now = yield* DateTime.now
  const until = DateTime.add(now, { hours: 2 })
  // A hold with an hour left is not written again, since every agent here shares the writes that 1Password allows.
  const enough = DateTime.add(now, { hours: 1 })
  const entries = yield* entriesOf(jobs)
  return yield* writeRefusals({ url: hold.url, change: { id: hold.id, entries, hold: O.some({ until, enough }) } })
})

/**
 * Hold the store and list the jobs' sessions when that works, and else go on with the list that is at hand.
 *
 * **When to use**
 *
 * Use where stopping would be worse: an erase that is under way, or one of a secret, which needs no list.
 *
 * @category programs
 */
export const holdIfPossible = (change: HoldChange): Effect.Effect<AtHand, Failure, Services> =>
  writeHold(change).pipe(Effect.catchTag("RefusalsStopped", () => refusalsAtHand(change.hold.url)))

const noList =
  "No list of erased sessions is set up on this machine, so the next lines of a session would come back. Run " +
  "`bun run beep agents refused --worker <origin> --reference op://<vault>/<item>/<field>` first. No erase started."

/** Hold the store and list the jobs' sessions, or stop before anything is erased. */
const holdOrStop = Effect.fnUntraced(function* (
  change: HoldChange
): Effect.fn.Return<AtHand, Failure | RebuildStopped, Services> {
  const list = yield* writeHold(change).pipe(
    Effect.catchTag("RefusalsStopped", ({ reason }) =>
      RebuildStopped.make({ reason: `${reason} No erase started. Run the same command again.` })
    )
  )
  if (O.isNone(list)) {
    // Without a list on this machine nothing was written.
    yield* Ref.update(change.hold.listed, ({ sure }) => ({ sure, unsure: [] }))
    return yield* RebuildStopped.make({ reason: noList })
  }
  return list
})

/** Hold the store before the jobs are started. A session needs the list, and a secret does not. */
const holdFor = (input: HoldChange & { readonly starting: ReadonlyArray<EraseJob> }) =>
  A.some(input.starting, (job) => O.isSome(sessionOfJob(job))) ? holdOrStop(input) : holdIfPossible(input)

/**
 * Wait until every machine that read the list before has read it again.
 *
 * @category programs
 */
export const pauseFor = ({ pause }: Pick<EraseHold, "pause">): Effect.Effect<void> =>
  Duration.isZero(pause) ? Effect.void : Effect.sleep(pause)

/**
 * When this command's hold ends by itself, or nothing when this machine knows of none.
 *
 * @category getters
 */
export const heldByUs = Effect.fn("agents.heldByUs")(function* (
  hold: EraseHold
): Effect.fn.Return<O.Option<DateTime.Utc>, never, Services> {
  const now = yield* DateTime.now
  const copy = yield* heldRefusals(hold.url).pipe(
    Effect.catch(() =>
      Effect.logWarning(
        "This machine's copy of the list of erased sessions could not be read. `bun run beep agents refused` with --reference sets it up again."
      ).pipe(Effect.andThen(Effect.succeedNone))
    )
  )
  const holds = O.match(copy, { onNone: () => [], onSome: ({ list }) => list.holds })
  return A.findFirst(holds, ({ id }) => id === hold.id).pipe(
    O.map(({ until }) => until),
    O.filter(DateTime.isGreaterThan(now))
  )
})

/**
 * Say how long the other machines wait when the command ends with its hold in place.
 *
 * @category programs
 */
export const sayStillHeld = (hold: EraseHold): Effect.Effect<void, never, Services> =>
  heldByUs(hold).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => Effect.void,
        onSome: (until) =>
          Effect.logWarning(
            `Machines with the list of erased sessions send nothing until ${DateTime.formatIso(until)}. Running the same command again takes the hold over and lifts it at the end.`
          )
      })
    )
  )

/**
 * Name the sessions that a command which stopped has put on the list and not begun to erase.
 *
 * @category programs
 */
export const sayListed = ({ listed }: Pick<EraseHold, "listed">): Effect.Effect<void> =>
  listed.pipe(
    Ref.get,
    Effect.flatMap((jobs) =>
      O.match(stillListed(jobs), { onNone: () => Effect.void, onSome: (words: string) => Effect.logWarning(words) })
    )
  )

/**
 * Leave these jobs out of what a stop names: their erase has begun, or their sessions are gone.
 *
 * @category programs
 */
export const passListed = ({
  hold,
  jobs
}: {
  readonly hold: Pick<EraseHold, "listed">
  readonly jobs: ReadonlyArray<EraseJob>
}): Effect.Effect<void> =>
  Ref.update(hold.listed, ({ sure, unsure }) => ({
    sure: jobsWithout({ jobs: sure, others: jobs }),
    unsure: jobsWithout({ jobs: unsure, others: jobs })
  }))

/**
 * Lift this command's hold, and read back that the jobs' sessions are on the list.
 *
 * @category programs
 */
export const liftHold = Effect.fn("agents.liftHold")(function* ({
  hold,
  jobs
}: HoldChange): Effect.fn.Return<O.Option<RefusedSessions>, Failure, Services> {
  const entries = yield* entriesOf(jobs)
  return yield* writeRefusals({ url: hold.url, change: { id: hold.id, entries, hold: O.none() } })
})

/**
 * Lift the hold of a command that stopped with no erase of its own under way.
 *
 * **Details**
 *
 * The command's own reason to stop is the one to report, so a hold that cannot be lifted is only a warning. This
 * machine's copy is not asked then: a hold that was written and never read back is not in it.
 *
 * @category programs
 */
export const liftAfterStop = (hold: EraseHold): Effect.Effect<void, never, Services> =>
  liftHold({ hold, jobs: [] }).pipe(
    Effect.asVoid,
    Effect.catch(() =>
      Effect.logWarning(
        "This erase may still hold the store. If it does, machines with the list of erased sessions send nothing for up to two hours. Running the same command again takes the hold over and lifts it at the end."
      )
    )
  )

/**
 * Ask the other machines to wait, and give them the time to notice when a job is still to start.
 *
 * **Details**
 *
 * An erase that is under way goes on when the list cannot be written, since the Worker takes no evidence until it is
 * finished. {@link holdBeforeStart} is strict again before the next one starts.
 *
 * @category programs
 */
export const askToWait = Effect.fn("agents.askToWait")(function* (input: {
  readonly hold: EraseHold
  readonly resumed: ReadonlyArray<EraseJob>
  readonly starting: ReadonlyArray<EraseJob>
}): Effect.fn.Return<void, Failure | RebuildStopped, Services> {
  const { hold, resumed, starting } = input
  yield* A.isReadonlyArrayNonEmpty(resumed)
    ? holdIfPossible({ hold, jobs: resumed })
    : holdFor({ hold, jobs: [], starting }).pipe(Effect.tapError(() => liftAfterStop(hold)))
  const held = yield* heldByUs(hold)
  if (O.isNone(held))
    return yield* Effect.logWarning(
      "The other machines may not be waiting, because the list of erased sessions is not set up here or 1Password did not confirm this erase's hold. If the hold was written, they send nothing for up to two hours."
    )
  if (A.isReadonlyArrayNonEmpty(starting)) yield* pauseFor(hold)
})

/**
 * Put the jobs' sessions on the list and hold the store, right before the first of them is journaled.
 *
 * **Details**
 *
 * It waits as {@link askToWait} does when the store was not held until now.
 *
 * @category programs
 */
export const holdBeforeStart = Effect.fn("agents.holdBeforeStart")(function* (input: {
  readonly hold: EraseHold
  readonly jobs: ReadonlyArray<EraseJob>
}): Effect.fn.Return<void, Failure | RebuildStopped, Services> {
  const { hold, jobs } = input
  const before = yield* heldByUs(hold)
  // Noted before the writing, since 1Password can take the entries and the command stop all the same.
  yield* Ref.update(hold.listed, ({ sure }) => ({ sure, unsure: jobs }))
  yield* holdFor({ hold, jobs, starting: jobs })
  yield* Ref.update(hold.listed, ({ sure }) => ({
    sure: A.appendAll(jobsUnlisted({ jobs: sure, listed: jobs }), jobs),
    unsure: []
  }))
  const after = yield* heldByUs(hold)
  if (O.isNone(before) && O.isSome(after)) yield* pauseFor(hold)
})
