/**
 * The rules of `orchestrator sweep`, pure over what GitHub and the role's record gave: which runs on a head speak for
 * it, which red runs' jobs are worth a read, where each open pull request stands, who owns it, which register units
 * are past their lease, which goals the pull requests name, and the lines the report prints.
 *
 * **Details**
 *
 * Must not break: a run on a head speaks only while it is the newest of its workflow there, so a hold run cancelled by
 * a later label or edit is superseded, never red. A red job is inherited only when `main`'s
 * last push run shows every check it holds red, in jobs that held no check beside those; a red run whose jobs were not
 * read is counted introduced, since nothing shows it is `main`'s. Where both runs packed the same checks into one job,
 * neither says which failed: it is counted inherited, and shows itself introduced once `main` is mended.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Line } from "../../Report.schema.ts"
import { out } from "../../Report.schema.ts"
import { bareJobName, checksInJob } from "../Check/CiPartition.schema.ts"
import { requiredNames } from "../Ci/Census.rules.ts"
import type { WorkflowJob } from "../Ci/Census.schema.ts"
import { Conclusion } from "../Ci/Census.schema.ts"
import { isCompleted } from "../Pr/PrMerge.rules.ts"
import { JobState, MainRun } from "../Pr/PrMerge.schema.ts"
import { findFooter } from "../Pr/Provenance.rules.ts"
import type { Session } from "../Pr/Provenance.schema.ts"
import { titleOf } from "./Role.rules.ts"
import type { RoleRecord } from "./Role.schema.ts"
import { helperWords, routeOf } from "./Route.rules.ts"
import { RouteFinding } from "./Route.schema.ts"
import type { SweepHead, SweepRun, SweepSource, SweepThreads } from "./Sweep.schema.ts"
import {
  OrchestratorSweep,
  SweepGoal,
  SweepMergeable,
  SweepRow,
  SweepRunState,
  SweepStaleUnit,
  SweepStanding
} from "./Sweep.schema.ts"

/**
 * The most red runs' jobs one sweep reads: the account's quota is shared, so the rest are counted introduced.
 *
 * @category constants
 */
export const SWEEP_JOB_READS = 10

/** Where an ended run or job stands, from how it ended. */
const endedState = Conclusion.match({
  success: (): SweepRunState => "Passed",
  skipped: (): SweepRunState => "Passed",
  neutral: (): SweepRunState => "Passed",
  cancelled: (): SweepRunState => "Cancelled",
  stale: (): SweepRunState => "Cancelled",
  failure: (): SweepRunState => "Red",
  timed_out: (): SweepRunState => "Red",
  action_required: (): SweepRunState => "Red",
  startup_failure: (): SweepRunState => "Red"
})

/**
 * Where a workflow run, a check suite or a check stands: running until its latest attempt completed, then by how it
 * ended.
 *
 * @category getters
 */
export const runStateOf = (run: Pick<SweepRun, "status" | "conclusion">): SweepRunState =>
  isCompleted(run.status)
    ? O.match(run.conclusion, { onNone: (): SweepRunState => "Running", onSome: endedState })
    : "Running"

/** Whether a run is in this state. */
const inState =
  (state: SweepRunState) =>
  (run: SweepRun): boolean =>
    Str.Equivalence(runStateOf(run), state)

/** Whether a job ended red. */
const jobIsRed = (job: WorkflowJob): boolean =>
  O.exists(job.conclusion, (ended) => SweepRunState.is.Red(endedState(ended)))

/** Newest run first: a run's id grows with each run made. */
const newestFirst = Order.flip(Order.mapInput(Order.Number, (run: Pick<SweepRun, "id">) => run.id))

/**
 * The runs that speak for a head: the newest of each workflow on it. The others were superseded.
 *
 * @category combinators
 */
export const latestRuns = <Run extends Pick<SweepRun, "id" | "name">>(runs: ReadonlyArray<Run>): ReadonlyArray<Run> =>
  A.dedupeWith(A.sort(runs, newestFirst), (one, other) => Str.Equivalence(one.name, other.name))

/**
 * The jobs red on a run of `main`; none when it has no finished run.
 *
 * @category getters
 */
export const mainRedJobs = (run: MainRun): HashSet.HashSet<string> =>
  MainRun.match(run, {
    None: () => HashSet.empty<string>(),
    Found: (main) =>
      HashSet.fromIterable(
        A.map(
          A.filter(main.jobs, (job) => JobState.is.Red(job.state)),
          (job) => bareJobName(job.name)
        )
      )
  })

/**
 * Whether a run is one of `ci.yml`, the workflow `main`'s push run is a run of.
 *
 * @category predicates
 */
export const isCiRun = (run: Pick<SweepRun, "path">): boolean => Str.startsWith(".github/workflows/ci.yml")(run.path)

/**
 * The red runs whose jobs a sweep wants, in the pull requests' order: the latest red runs of `ci.yml`, and only while
 * `main`'s last push run is red, since with `main` green no red job can be inherited.
 *
 * @category getters
 */
export const jobReadsOf = (ask: {
  readonly heads: ReadonlyArray<SweepHead>
  readonly mainRed: HashSet.HashSet<string>
}): ReadonlyArray<number> =>
  HashSet.size(ask.mainRed) > 0
    ? A.flatMap(ask.heads, (head) =>
        A.map(
          A.filter(latestRuns(head.runs), (run) => isCiRun(run) && inState("Red")(run)),
          (run) => run.id
        )
      )
    : A.empty()

/**
 * The names of the red jobs of a run read. A required name only adds up the results of the others, and a push to `main`
 * has no such job, so it is named only when no other job of the run is red.
 */
const redNames = (jobs: ReadonlyArray<WorkflowJob>): ReadonlyArray<string> => {
  const red = A.map(A.filter(jobs, jobIsRed), (job) => job.name)
  const causes = A.filter(red, (name) => !A.contains(requiredNames, bareJobName(name)))
  return A.isReadonlyArrayNonEmpty(causes) ? causes : red
}

/** The workflow names of some runs, each once. */
const workflowNames = (runs: ReadonlyArray<SweepRun>): ReadonlyArray<string> => A.dedupe(A.map(runs, (run) => run.name))

/** What a standing is decided from: the row's facts, before the row is made. */
type StandingFacts = {
  readonly mergeable: SweepMergeable
  readonly introduced: ReadonlyArray<string>
  readonly inherited: ReadonlyArray<string>
  readonly running: ReadonlyArray<string>
  readonly cancelled: ReadonlyArray<string>
  readonly unresolved: number
  readonly runs: number
}

/** The standings in the order they are weighed, each with the test that gives it; the first that holds wins. */
const STANDING_TESTS: ReadonlyArray<readonly [SweepStanding, (row: StandingFacts) => boolean]> = [
  ["Conflicting", (row) => SweepMergeable.is.CONFLICTING(row.mergeable)],
  ["RedIntroduced", (row) => A.isReadonlyArrayNonEmpty(row.introduced)],
  ["RedInherited", (row) => A.isReadonlyArrayNonEmpty(row.inherited)],
  ["Running", (row) => A.isReadonlyArrayNonEmpty(row.running)],
  ["Cancelled", (row) => A.isReadonlyArrayNonEmpty(row.cancelled)],
  ["NoRuns", (row) => row.runs === 0],
  ["WaitingOnThreads", (row) => row.unresolved > 0]
]

/**
 * Where a pull request stands, the most pressing fact first; green when no other standing holds.
 *
 * @category getters
 */
export const standingOf = (row: StandingFacts): SweepStanding =>
  A.findFirst(STANDING_TESTS, ([, holds]) => holds(row)).pipe(
    O.match({ onNone: (): SweepStanding => "Green", onSome: ([standing]) => standing })
  )

/**
 * The goals a text names, each once, in the order first named: the folder name after the word goals and a slash.
 *
 * @category getters
 */
export const goalsNamed = (text: string): ReadonlyArray<string> =>
  A.dedupe(
    A.getSomes(A.map(A.fromIterable(Str.matchAll(/goals\/([a-z0-9][a-z0-9-]*)/gu)(text)), (found) => A.get(found, 1)))
  )

/**
 * One open pull request's row: its latest runs sorted into red introduced, red inherited, cancelled and running, its
 * threads and mergeability, its owner from its footer or the register, and the goals it names.
 *
 * @category constructors
 */
export const sweepRowOf = (ask: {
  readonly incomplete: boolean
  readonly head: SweepHead
  readonly threads: O.Option<SweepThreads>
  readonly jobs: HashMap.HashMap<number, ReadonlyArray<WorkflowJob>>
  readonly mainRed: HashSet.HashSet<string>
  readonly record: Result.Result<O.Option<RoleRecord>, string>
}): SweepRow => {
  const pull = ask.head.pull
  const latest = latestRuns(ask.head.runs)
  const red = A.filter(latest, inState("Red"))
  const readJobs = A.dedupe(
    A.flatMap(red, (run) => HashMap.get(ask.jobs, run.id).pipe(O.match({ onNone: () => A.empty(), onSome: redNames })))
  )
  const unexplained = A.filter(red, (run) =>
    HashMap.get(ask.jobs, run.id).pipe(
      O.match({
        onNone: () => true,
        onSome: (jobs) => A.isReadonlyArrayEmpty(redNames(jobs))
      })
    )
  )
  // The plan packs checks onto runners as each run needs. Main's red job that held a check beside others does not say
  // which of them failed, so it shows this one inherited only when this one holds them all.
  const mainChecks = ask.mainRed.pipe(A.fromIterable, A.map(checksInJob))
  const isInherited = (name: string) => {
    const checks = checksInJob(name)
    const shown = A.flatten(A.filter(mainChecks, (held) => A.every(held, (check) => A.contains(checks, check))))
    return A.every(checks, (check) => A.contains(shown, check))
  }
  const inherited = A.filter(readJobs, isInherited)
  const introduced = A.appendAll(
    A.filter(readJobs, (name) => !isInherited(name)),
    A.map(unexplained, (run) => `${run.name} (run ${run.id})`)
  )
  const cancelled = workflowNames(A.filter(latest, inState("Cancelled")))
  const running = workflowNames(A.filter(latest, inState("Running")))
  const superseded =
    A.length(A.filter(ask.head.runs, inState("Cancelled"))) - A.length(A.filter(latest, inState("Cancelled")))
  const mergeable = O.match(ask.threads, {
    onNone: (): SweepMergeable => "UNKNOWN",
    onSome: (found) => found.mergeable
  })
  const unresolved = O.match(ask.threads, { onNone: () => 0, onSome: (found) => found.unresolved })
  const text = pull.body.pipe(A.fromOption, A.prepend(pull.title), A.join("\n"))
  return SweepRow.make({
    number: pull.number,
    title: pull.title,
    draft: pull.draft,
    labels: A.map(pull.labels, (label) => label.name),
    standing: ask.incomplete
      ? "Incomplete"
      : standingOf({
          mergeable,
          introduced,
          inherited,
          running,
          cancelled,
          unresolved,
          runs: A.length(latest)
        }),
    owner: routeOf({ number: pull.number, place: pull.body.pipe(O.flatMap(findFooter)), record: ask.record }),
    introduced,
    inherited,
    cancelled,
    superseded,
    running,
    unresolved,
    mergeable,
    goals: goalsNamed(text)
  })
}

/**
 * The register's units not heard from for longer than the role's lease, twice the sweep's interval.
 *
 * @category getters
 */
export const staleUnits = (ask: {
  readonly record: O.Option<RoleRecord>
  readonly now: DateTime.Utc
}): ReadonlyArray<SweepStaleUnit> =>
  O.match(ask.record, {
    onNone: () => A.empty<SweepStaleUnit>(),
    onSome: (record) =>
      A.flatMap(record.register, (unit) => {
        const lapsedAt = DateTime.add(unit.lastContact, { minutes: 2 * record.sweepMinutes })
        return DateTime.isGreaterThanOrEqualTo(ask.now, lapsedAt)
          ? A.of(SweepStaleUnit.make({ unit, lapsedAt }))
          : A.empty<SweepStaleUnit>()
      })
  })

/**
 * The open pull requests per goal, the goals in name order.
 *
 * @category getters
 */
export const goalCounts = (rows: ReadonlyArray<SweepRow>): ReadonlyArray<SweepGoal> =>
  A.map(A.sort(A.dedupe(A.flatMap(rows, (row) => row.goals)), Order.String), (goal) =>
    SweepGoal.make({
      goal,
      pulls: A.map(
        A.filter(rows, (row) => A.contains(row.goals, goal)),
        (row) => row.number
      )
    })
  )

/**
 * The whole sweep, from what GitHub and the role's store gave.
 *
 * @category constructors
 */
export const sweepOf = (ask: {
  readonly at: DateTime.Utc
  readonly heads: ReadonlyArray<SweepHead>
  readonly threads: ReadonlyArray<SweepThreads>
  readonly jobs: HashMap.HashMap<number, ReadonlyArray<WorkflowJob>>
  readonly mainPush: MainRun
  readonly night: MainRun
  readonly record: Result.Result<O.Option<RoleRecord>, string>
  readonly unavailable: ReadonlyArray<SweepSource>
  readonly failedHeads: ReadonlyArray<number>
  readonly failedJobs: ReadonlyArray<number>
  readonly unreadRuns: number
}): OrchestratorSweep => {
  const threads = HashMap.fromIterable(A.map(ask.threads, (found) => [found.number, found] as const))
  const mainRed = mainRedJobs(ask.mainPush)
  const rows = A.map(ask.heads, (head) =>
    sweepRowOf({
      incomplete: A.contains(ask.failedHeads, head.pull.number) || A.contains(ask.unavailable, "Threads"),
      head,
      threads: HashMap.get(threads, head.pull.number),
      jobs: ask.jobs,
      mainRed,
      record: ask.record
    })
  )
  const current = Result.getOrElse(ask.record, (): O.Option<RoleRecord> => O.none())
  return OrchestratorSweep.make({
    at: ask.at,
    rows,
    stale: staleUnits({ record: current, now: ask.at }),
    goals: goalCounts(rows),
    mainPush: ask.mainPush,
    night: ask.night,
    registerSaid: Result.match(ask.record, { onFailure: O.some, onSuccess: () => O.none() }),
    unavailable: ask.unavailable,
    failedHeads: ask.failedHeads,
    failedJobs: ask.failedJobs,
    unreadRuns: ask.unreadRuns
  })
}

/**
 * A standing in words, as the report prints it.
 *
 * @category formatting
 */
export const standingWords = SweepStanding.match({
  Incomplete: () => "incomplete",
  Conflicting: () => "conflicting",
  RedIntroduced: () => "red introduced",
  RedInherited: () => "red inherited",
  Running: () => "still running",
  Cancelled: () => "cancelled and superseded",
  NoRuns: () => "no run on its head",
  WaitingOnThreads: () => "waiting on threads",
  Green: () => "green"
})

/** A session of a footer in a few words: its title and its T3 thread. */
const sessionWords = (session: Session): string => {
  const title = titleOf(session)
  const thread = O.match(session.threadId, {
    onNone: () => "no T3 thread",
    onSome: (id) => `thread ${id}${helperWords(session)}`
  })
  return `"${title}" (${thread})`
}

/** What one finding of a route says of the owner, if anything. */
const ownerPart = (finding: RouteFinding): O.Option<string> =>
  RouteFinding.match(finding, {
    FromFooter: () => O.none(),
    FromRegister: () => O.none(),
    Owner: (owner) => O.some(sessionWords(owner.session)),
    Unit: (found) => O.some(`register unit ${found.unit.id}`),
    Reach: () => O.none(),
    HelperLost: () => O.none(),
    RootUnknown: () => O.none(),
    ThreadLost: () => O.none(),
    NoOwner: () => O.some("none found"),
    RegisterUnreadable: () => O.some("not known: no footer, and the register could not be read")
  })

/**
 * Who owns a pull request, in a few words, from what its route found.
 *
 * @category formatting
 */
export const ownerWords = (findings: ReadonlyArray<RouteFinding>): string => {
  const parts = A.getSomes(A.map(findings, ownerPart))
  return A.isReadonlyArrayNonEmpty(parts) ? A.join(parts, "; ") : "none found"
}

/** A fact of a row, said only when it holds. */
const factWhen = (fact: { readonly holds: boolean; readonly words: string }): O.Option<string> =>
  fact.holds ? O.some(fact.words) : O.none()

/** A list of names as one fact, said only when there is one. */
const listed = (fact: { readonly lead: string; readonly names: ReadonlyArray<string> }): O.Option<string> =>
  factWhen({ holds: A.isReadonlyArrayNonEmpty(fact.names), words: `${fact.lead}: ${A.join(fact.names, ", ")}.` })

/** A row in one line: its number, standing and title, its owner, then the facts under its standing. */
const rowLine = (row: SweepRow): Line => {
  const facts = A.getSomes([
    listed({ lead: "Red, not on main", names: row.introduced }),
    listed({ lead: "Red, also on main", names: row.inherited }),
    listed({ lead: "Cancelled", names: row.cancelled }),
    listed({ lead: "Running", names: row.running }),
    factWhen({ holds: row.superseded > 0, words: `${row.superseded} cancelled runs superseded.` }),
    factWhen({ holds: row.unresolved > 0, words: `${row.unresolved} unresolved review threads.` }),
    factWhen({ holds: SweepMergeable.is.CONFLICTING(row.mergeable), words: "Conflicts with its base." }),
    factWhen({ holds: SweepMergeable.is.UNKNOWN(row.mergeable), words: "Mergeability not known yet." }),
    listed({ lead: "Labels", names: row.labels })
  ])
  const draft = row.draft ? " (draft)" : ""
  return out(
    A.join(
      A.prepend(
        facts,
        `#${row.number} ${standingWords(row.standing)}${draft}: ${row.title}. Owner: ${ownerWords(row.owner)}.`
      ),
      " "
    )
  )
}

/** The first line: when, how many, and how many stand each way. */
const headLine = (report: OrchestratorSweep): Line => {
  const counts = A.getSomes(
    A.map(SweepStanding.literals, (standing) => {
      const many = A.length(A.filter(report.rows, (row) => Str.Equivalence(row.standing, standing)))
      return factWhen({ holds: many > 0, words: `${many} ${standingWords(standing)}` })
    })
  )
  const tally = A.isReadonlyArrayNonEmpty(counts) ? `: ${A.join(counts, ", ")}` : ""
  return out(`Sweep at ${DateTime.formatIso(report.at)}, ${A.length(report.rows)} open pull requests${tally}.`)
}

/** The register's part: units past their lease, none, or that the register could not be read. */
const registerLines = (report: OrchestratorSweep): ReadonlyArray<Line> =>
  O.match(report.registerSaid, {
    onSome: (said) => A.of(out(`The register could not be read: ${said}`)),
    onNone: () =>
      A.isReadonlyArrayNonEmpty(report.stale)
        ? A.prepend(
            A.map(report.stale, (stale) => {
              const unit = stale.unit
              return out(
                `  ${unit.id}: ${unit.kind} ${unit.address} on ${unit.machine}, ${unit.state}; owns ${unit.owns}; last heard from ${DateTime.formatIso(unit.lastContact)}, lease lapsed ${DateTime.formatIso(stale.lapsedAt)}; if nobody can reach it: ${unit.orphanPlan}`
              )
            }),
            out(`Register units past their lease: ${A.length(report.stale)}.`)
          )
        : A.of(out("No register unit is past its lease."))
  })

/** The goals' part: the open pull requests per goal, or that none names one. */
const goalLines = (goals: ReadonlyArray<SweepGoal>): ReadonlyArray<Line> =>
  A.isReadonlyArrayNonEmpty(goals)
    ? A.prepend(
        A.map(goals, (goal) =>
          out(
            `  goals/${goal.goal}: ${A.length(goal.pulls)} (${A.join(
              A.map(goal.pulls, (number) => `#${number}`),
              ", "
            )})`
          )
        ),
        out("Open pull requests per goal:")
      )
    : A.of(out("No open pull request names a goal."))

/**
 * A run of `main` in a few words: none finished, or its id, its commit and whether it is green, red on which jobs, or
 * running.
 *
 * @category formatting
 */
export const mainRunWords = (run: MainRun): string =>
  MainRun.match(run, {
    None: () => "none finished",
    Found: (main) => {
      const red = A.map(
        A.filter(main.jobs, (job) => JobState.is.Red(job.state)),
        (job) => job.name
      )
      const running = A.some(main.jobs, (job) => JobState.is.Running(job.state))
      const state = A.isReadonlyArrayNonEmpty(red) ? `red on ${A.join(red, ", ")}` : running ? "running" : "green"
      return `run ${main.runId} on ${Str.slice(0, 7)(main.head)}: ${state}`
    }
  })

/**
 * The lines a sweep prints: a head line, one line per open pull request, the register's units past their lease, the
 * open pull requests per goal, and `main`'s last push and night runs. Every line goes to standard output: a red pull
 * request is what the sweep reports, not a failure of it.
 *
 * @category formatting
 */
export const sweepLines = (report: OrchestratorSweep): ReadonlyArray<Line> =>
  A.flatten([
    A.of(
      A.contains(report.unavailable, "Pulls")
        ? out(`Partial sweep at ${DateTime.formatIso(report.at)}: open pull requests unavailable.`)
        : headLine(report)
    ),
    A.contains(report.unavailable, "Threads")
      ? A.of(out("Partial sweep: review threads and mergeability unavailable."))
      : A.empty(),
    A.map(report.failedHeads, (number) => out(`Partial sweep: could not read runs for #${number}.`)),
    A.map(report.failedJobs, (id) =>
      out(`Partial sweep: could not read jobs for run ${id}. Its failure counts as introduced until verified.`)
    ),
    A.map(report.rows, rowLine),
    registerLines(report),
    A.contains(report.unavailable, "Pulls") ? A.empty() : goalLines(report.goals),
    [
      A.contains(report.unavailable, "Push")
        ? out("Partial sweep: main push unavailable. Red runs count as introduced until verified.")
        : out(`main's last push run: ${mainRunWords(report.mainPush)}.`),
      A.contains(report.unavailable, "Night")
        ? out("Partial sweep: night run unavailable.")
        : out(`main's last night run: ${mainRunWords(report.night)}.`)
    ],
    report.unreadRuns > A.length(report.failedJobs)
      ? A.of(
          out(
            `${report.unreadRuns - A.length(report.failedJobs)} red runs' jobs were not read (a sweep reads at most ${SWEEP_JOB_READS}); their pull requests count as red introduced.`
          )
        )
      : A.empty()
  ])
