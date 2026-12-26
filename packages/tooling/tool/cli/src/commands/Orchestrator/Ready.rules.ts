/**
 * The rules of `orchestrator ready`, pure over what GitHub and the role's record gave: which checks speak for a head,
 * everything that blocks one pull request, the list of all of them, and the lines the list and the queue print.
 *
 * **Details**
 *
 * Must not break: ready means no blocker at all. Each rule here gives the blockers of one kind, and a fact that could
 * not be read gives `NotKnown`, so a failed read can only hold a pull request back. A run on a head speaks only while
 * it is the newest of its workflow there, as in the sweep, so a cancelled or red run a newer one replaced counts for
 * nothing, and neither do the checks inside it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { flow } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { mainRedFor, mendsOf } from "../Pr/PrMerge.rules.ts"
import { MainRun } from "../Pr/PrMerge.schema.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { FrozenFiles, OrchestratorReady, ReadyPull, ReadySuite } from "./Ready.schema.ts"
import { ReadyBlocker, ReadyCheck, ReadyQueueState, ReadyRow, ReadySubmission } from "./Ready.schema.ts"
import type { RoleRecord } from "./Role.schema.ts"
import { routeOf } from "./Route.rules.ts"
import { isCiRun, latestRuns, mainRunWords, ownerWords, runStateOf } from "./Sweep.rules.ts"
import { SweepMergeable, SweepRunState } from "./Sweep.schema.ts"

/** `main`'s last push run and last night, or why one of them could not be read. */
type MainRead = Result.Result<{ readonly push: MainRun; readonly night: MainRun }, string>

/** What one pull request is weighed against. */
type ReadyAsk = {
  readonly pull: ReadyPull
  readonly frozen: ReadonlyArray<FrozenFiles>
  readonly now: DateTime.Utc
  readonly main: MainRead
}

/** One blocker when it holds, and none otherwise. */
const when = (fact: { readonly holds: boolean; readonly blocker: ReadyBlocker }): ReadonlyArray<ReadyBlocker> =>
  fact.holds ? A.of(fact.blocker) : A.empty()

/** The suites that are workflow runs, each as its run. */
const runsOf = (suites: ReadonlyArray<ReadySuite>) =>
  A.getSomes(A.map(suites, (suite) => O.map(suite.run, (run) => ({ ...run, suite }))))

/** A run's checks, and the run itself under its workflow's name when no check of it stands as the run does. */
const runChecks = (run: { readonly name: string; readonly suite: ReadySuite }): ReadonlyArray<ReadyCheck> => {
  const state = runStateOf(run.suite)
  return A.some(run.suite.checks, (check) => Str.Equivalence(check.state, state))
    ? run.suite.checks
    : A.append(run.suite.checks, ReadyCheck.make({ name: run.name, state }))
}

/**
 * The checks that speak for a head: those of the newest run of each workflow, those of every other app, and the commit
 * statuses. Another app's suite counts by its checks alone.
 *
 * @category getters
 */
export const checksOf = (pull: ReadyPull): ReadonlyArray<ReadyCheck> =>
  A.flatten([
    A.flatMap(latestRuns(runsOf(pull.suites)), runChecks),
    A.flatMap(pull.suites, (suite) => (O.isNone(suite.run) ? suite.checks : A.empty())),
    pull.statuses
  ])

/** The names of the checks that stand one way, each once. */
const namesIn = (ask: { readonly checks: ReadonlyArray<ReadyCheck>; readonly state: SweepRunState }) =>
  A.dedupe(
    A.map(
      A.filter(ask.checks, (check) => Str.Equivalence(check.state, ask.state)),
      (check) => check.name
    )
  )

/** What the pull request itself says: where its branch is, what it merges into, and a wait written on it. */
const standingBlockers = ({ pull }: ReadyAsk): ReadonlyArray<ReadyBlocker> =>
  A.flatten([
    when({ holds: pull.closed, blocker: ReadyBlocker.cases.Closed.make({}) }),
    when({ holds: pull.fork, blocker: ReadyBlocker.cases.Fork.make({}) }),
    when({ holds: pull.draft, blocker: ReadyBlocker.cases.Draft.make({}) }),
    when({
      holds: A.some(pull.labels, (label) => Str.toLowerCase(label) === "hold"),
      blocker: ReadyBlocker.cases.Held.make({})
    }),
    when({ holds: pull.base !== "main", blocker: ReadyBlocker.cases.OtherBase.make({ base: pull.base }) })
  ])

/** What GitHub says of merging it: a conflict, not known yet, in the queue, or out of it again at this head. */
const mergeBlockers = ({ pull }: ReadyAsk): ReadonlyArray<ReadyBlocker> =>
  A.flatten([
    when({ holds: SweepMergeable.is.CONFLICTING(pull.mergeable), blocker: ReadyBlocker.cases.Conflicting.make({}) }),
    when({
      holds: SweepMergeable.is.UNKNOWN(pull.mergeable),
      blocker: ReadyBlocker.cases.MergeabilityUnknown.make({})
    }),
    pull.queue.pipe(
      O.map((place) => ReadyBlocker.cases.InQueue.make(place)),
      A.fromOption
    ),
    pull.leftQueue.pipe(
      O.map((left) => ReadyBlocker.cases.LeftQueue.make({ number: pull.number, head: pull.head, ...left })),
      A.fromOption
    )
  ])

const threadBlockers = ({ pull }: ReadyAsk): ReadonlyArray<ReadyBlocker> =>
  pull.unresolved > 0 ? A.of(ReadyBlocker.cases.ThreadsOpen.make({ count: pull.unresolved })) : A.empty()

/** The checks that have not passed, a head with none, and a head CI has not started on. */
const checkBlockers = ({ pull }: ReadyAsk): ReadonlyArray<ReadyBlocker> => {
  const checks = checksOf(pull)
  const red = namesIn({ checks, state: "Red" })
  const cancelled = namesIn({ checks, state: "Cancelled" })
  const running = namesIn({ checks, state: "Running" })
  const none = A.isReadonlyArrayEmpty(checks)
  return A.flatten([
    when({ holds: none, blocker: ReadyBlocker.cases.NoChecks.make({}) }),
    when({ holds: !none && !A.some(runsOf(pull.suites), isCiRun), blocker: ReadyBlocker.cases.NoCiRun.make({}) }),
    when({ holds: A.isReadonlyArrayNonEmpty(red), blocker: ReadyBlocker.cases.ChecksRed.make({ names: red }) }),
    when({
      holds: A.isReadonlyArrayNonEmpty(cancelled),
      blocker: ReadyBlocker.cases.ChecksCancelled.make({ names: cancelled })
    }),
    when({
      holds: A.isReadonlyArrayNonEmpty(running),
      blocker: ReadyBlocker.cases.ChecksRunning.make({ names: running })
    })
  ])
}

/** Whether a freeze has ended by a moment: at its last instant it blocks nothing any more. */
const thawedBy =
  (now: DateTime.Utc) =>
  (entry: FrozenFiles): boolean =>
    DateTime.isGreaterThanOrEqualTo(now, entry.until)

const frozenBlockers = ({ pull, frozen, now }: ReadyAsk): ReadonlyArray<ReadyBlocker> =>
  A.flatMap(frozen, (entry) => {
    const files = A.intersection(pull.files, entry.paths)
    return when({
      holds: !thawedBy(now)(entry) && A.isReadonlyArrayNonEmpty(files),
      blocker: ReadyBlocker.cases.Frozen.make({
        files,
        until: entry.until,
        reason: entry.reason,
        goal: entry.goal
      })
    })
  })

/** A red `main`, as the gate itself weighs it for this pull request, or a `main` that could not be read. */
const mainBlockers = ({ pull, main }: ReadyAsk): ReadonlyArray<ReadyBlocker> =>
  Result.match(main, {
    onFailure: (said) => A.of(ReadyBlocker.cases.NotKnown.make({ said })),
    onSuccess: ({ push, night }) =>
      when({
        holds: O.isSome(mainRedFor({ main: push, night, number: pull.number, mends: mendsOf(pull.body) })),
        blocker: ReadyBlocker.cases.MainRed.make({})
      })
  })

const unreadBlockers = ({ pull }: ReadyAsk): ReadonlyArray<ReadyBlocker> =>
  A.map(pull.unread, (said) => ReadyBlocker.cases.NotKnown.make({ said }))

/** Every rule, in the order its blockers are printed. */
const RULES: ReadonlyArray<(ask: ReadyAsk) => ReadonlyArray<ReadyBlocker>> = [
  unreadBlockers,
  standingBlockers,
  mergeBlockers,
  threadBlockers,
  checkBlockers,
  frozenBlockers,
  mainBlockers
]

/**
 * Everything that blocks one pull request now. None means it is ready.
 *
 * @category getters
 */
export const blockersOf = (ask: ReadyAsk): ReadonlyArray<ReadyBlocker> => A.flatMap(RULES, (rule) => rule(ask))

/**
 * One pull request's row: what blocks it, and its owner as `orchestrator route` finds it.
 *
 * @category constructors
 */
export const readyRowOf = (
  ask: ReadyAsk & { readonly record: Result.Result<O.Option<RoleRecord>, string> }
): ReadyRow =>
  ReadyRow.make({
    number: ask.pull.number,
    title: ask.pull.title,
    head: ask.pull.head,
    blockers: blockersOf(ask),
    owner: routeOf({ number: ask.pull.number, place: findFooter(ask.pull.body), record: ask.record })
  })

/**
 * The rows that nothing blocks, in the list's order.
 *
 * @category getters
 */
export const readyRows = (rows: ReadonlyArray<ReadyRow>): ReadonlyArray<ReadyRow> =>
  A.filter(rows, (row) => A.isReadonlyArrayEmpty(row.blockers))

/**
 * The freezes whose time has ended.
 *
 * @category getters
 */
export const thawedOf = (ask: {
  readonly frozen: ReadonlyArray<FrozenFiles>
  readonly now: DateTime.Utc
}): ReadonlyArray<FrozenFiles> => A.filter(ask.frozen, thawedBy(ask.now))

/** Where an entry of the merge queue stands, in words. */
const queueWords = ReadyQueueState.match({
  QUEUED: () => "queued",
  AWAITING_CHECKS: () => "waiting for its checks",
  MERGEABLE: () => "about to merge",
  UNMERGEABLE: () => "UNMERGEABLE: the queue cannot merge it, so read why and route it",
  LOCKED: () => "locked"
})

const listed: (names: ReadonlyArray<string>) => string = A.join(", ")

/**
 * A blocker in words, as the list prints it.
 *
 * @category formatting
 */
export const blockerWords = (blocker: ReadyBlocker): string =>
  ReadyBlocker.match(blocker, {
    Closed: () => "it is closed or merged",
    Fork: () => "its branch is in a fork: read it whole and ask Benjamin",
    Draft: () => "it is a draft",
    Held: () => "it carries the hold label",
    OtherBase: ({ base }) => `it merges into ${base}, not main`,
    Conflicting: () => "it conflicts with main",
    MergeabilityUnknown: () => "GitHub has not worked out yet whether it conflicts: run this again",
    InQueue: ({ position, state }) => `it is in the merge queue at place ${position}, ${queueWords(state)}`,
    LeftQueue: ({ number, head, at, reason }) =>
      `it left the merge queue unmerged at ${DateTime.formatIso(at)} (${reason}) and has no commit since: read why, and only then send this head again with \`bun run beep pr merge ${number} --wait --head ${head}\``,
    ThreadsOpen: ({ count }) => `${count} unresolved review thread${count === 1 ? "" : "s"}`,
    ChecksRed: ({ names }) => `red: ${listed(names)}`,
    ChecksCancelled: ({ names }) => `cancelled and not run again: ${listed(names)}`,
    ChecksRunning: ({ names }) => `still running: ${listed(names)}`,
    NoChecks: () => "its head has no checks",
    NoCiRun: () => "CI has not started on its head",
    Frozen: ({ files, until, reason, goal }) =>
      `it changes files frozen until ${DateTime.formatIso(until)} for ${goal} (${reason}): ${listed(files)}`,
    MainRed: () => "main is red and it does not say it mends it",
    NotKnown: ({ said }) => `not known: ${said}`
  })

const allWords: (blockers: ReadonlyArray<ReadyBlocker>) => string = flow(A.map(blockerWords), A.join("; "))

const readyLine = (row: ReadyRow): Line => out(`#${row.number} ready at ${Str.slice(0, 7)(row.head)}: ${row.title}.`)

const blockedLine = (row: ReadyRow): Line =>
  out(`#${row.number} blocked: ${allWords(row.blockers)}. ${row.title}. Owner: ${ownerWords(row.owner)}.`)

/** The queue's entries in their order, or that it has none. */
const queueLines = (rows: ReadonlyArray<ReadyRow>): ReadonlyArray<Line> => {
  const places = A.flatMap(rows, (row) =>
    A.map(A.filter(row.blockers, ReadyBlocker.guards.InQueue), ({ position, state }) => ({
      position,
      words: `${position}. #${row.number}, ${queueWords(state)}`
    }))
  )
  const inOrder = A.sort(
    places,
    Order.mapInput(Order.Number, (place: { readonly position: number }) => place.position)
  )
  return A.isReadonlyArrayNonEmpty(inOrder)
    ? A.prepend(
        A.map(inOrder, (place) => out(`  ${place.words}.`)),
        out(`The merge queue holds ${A.length(inOrder)}:`)
      )
    : A.of(out("The merge queue is empty."))
}

const mainLines = (report: OrchestratorReady): ReadonlyArray<Line> => [
  A.contains(report.unavailable, "Push")
    ? out("main's last push run could not be read, so nothing is ready.")
    : out(`main's last push run: ${mainRunWords(report.mainPush)}.`),
  A.contains(report.unavailable, "Night")
    ? out("main's last night run could not be read, so nothing is ready.")
    : out(`main's last night run: ${mainRunWords(report.night)}.`)
]

const thawedLine = (entry: FrozenFiles): Line =>
  out(
    `The freeze for ${entry.goal} ended at ${DateTime.formatIso(entry.until)} and blocks nothing: remove its entry from FrozenFiles.data.ts.`
  )

/** The pull requests' part: a count, the ready ones, the blocked ones, then the merge queue. */
const pullLines = (report: OrchestratorReady): ReadonlyArray<Line> => {
  const ready = readyRows(report.rows)
  const blocked = A.filter(report.rows, (row) => A.isReadonlyArrayNonEmpty(row.blockers))
  return A.flatten([
    A.of(
      out(
        `Ready at ${DateTime.formatIso(report.at)}: ${A.length(ready)} of ${A.length(report.rows)} open pull requests.`
      )
    ),
    A.map(ready, readyLine),
    A.map(blocked, blockedLine),
    queueLines(report.rows)
  ])
}

/**
 * The lines the list prints. A blocked pull request is what the list reports, not a failure of it. A list that could
 * not be read goes to standard error, so the command fails.
 *
 * @category formatting
 */
export const readyLines = (report: OrchestratorReady): ReadonlyArray<Line> =>
  A.flatten([
    O.match(report.listSaid, {
      onNone: () => pullLines(report),
      onSome: (said) => A.of(err(`The open pull requests could not be read, so none is known to be ready: ${said}`))
    }),
    mainLines(report),
    A.map(report.thawed, thawedLine)
  ])

/**
 * The line each submission prints. A refusal goes to standard error, with the gate's own words.
 *
 * @category formatting
 */
export const submissionLine = (done: ReadySubmission): Line =>
  ReadySubmission.match(done, {
    Queued: ({ said }) => out(said),
    Refused: ({ number, said }) => err(`#${number} was refused: ${said}`),
    NowBlocked: ({ number, blockers }) =>
      out(`#${number} was not submitted, since it changed after the list was read: ${allWords(blockers)}.`)
  })
