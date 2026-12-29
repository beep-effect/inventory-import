/**
 * What `ci relevance` decides of this host's local check runs, as pure functions: which runs of the check record fall
 * in the window, which turbo summaries a worktree kept are a run's, what the record makes of the paths its change
 * covered, each run's task time and what of it the change could not fail by the report's own task rules, the window's
 * local totals, and the lines it prints. No line is set for local runs yet: the share is printed, never judged.
 *
 * **Details**
 *
 * A local run has no jobs and no billed minutes. Its task time is the minutes its turbo tasks ran, the tasks running
 * at one moment sharing it equally (`overlapShares`), from the summaries turbo wrote in its worktree's `.turbo/runs`
 * while it ran; time outside turbo's tasks is not in it. A task is judged as in CI (`taskFactsOf`, `taskVerdicts`):
 * reached through a changed path among the files turbo hashed for it or a task it waits for, a whole-tree law shown
 * apart, a replay not counted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"

import { alignedRows, groupedCount } from "../../internal/reportFormatting.ts"
import { wallOf } from "../Check/CheckHistory.schema.ts"
import type { CheckRecordLine } from "../Check/CheckRecord.schema.ts"
import { HistoryRun, RunKind, RunSubject, ofAChange } from "../Check/CheckRecord.schema.ts"
import { secondText } from "./Census.rules.ts"
import type { CensusSpan } from "./Census.schema.ts"
import type { TaskReach } from "./Relevance.rules.ts"
import {
  addCauses,
  causesTotal,
  minutesCell,
  overlapShares,
  percentCell,
  sharesByVerdict,
  taskVerdicts
} from "./Relevance.rules.ts"
import type { KeptSummary, TaskFacts } from "./Relevance.schema.ts"
import { Causes, LocalApart, LocalPaths, LocalRelevance, LocalRunRelevance, LocalTotals } from "./Relevance.schema.ts"

/** How long after a run's end line a summary of its own may be stamped: the file system's clock is the record's. */
const writtenSlack = Duration.seconds(1)

/** Milliseconds as minutes. */
const minutesOfMillis = (millis: number): number => millis / 60_000

/**
 * The finished runs of the window: started in it, on this host's workstation and not on CI.
 *
 * @category getters
 */
export const localRunsIn = (input: {
  readonly runs: ReadonlyArray<HistoryRun>
  readonly span: CensusSpan
}): ReadonlyArray<HistoryRun> =>
  A.filter(
    input.runs,
    (run) =>
      !run.started.ci && DateTime.between(run.started.at, { minimum: input.span.since, maximum: input.span.until })
  )

/**
 * The turbo summaries that are each finished run's own: written in its worktree while it ran, by a run that noted a
 * turbo run. A summary written while two such runs of one worktree ran is given to the one that started last, the
 * innermost.
 *
 * @category getters
 */
export const summariesByRun = (input: {
  readonly runs: ReadonlyArray<HistoryRun.Finished>
  readonly kept: ReadonlyArray<KeptSummary>
}): HashMap.HashMap<string, ReadonlyArray<KeptSummary>> => {
  const owners = A.filter(input.runs, (run) => A.isReadonlyArrayNonEmpty(run.ended.turbo))
  const ownerOf = (summary: KeptSummary): O.Option<HistoryRun.Finished> =>
    pipe(
      owners,
      A.filter(
        (run) =>
          run.started.worktree === summary.worktree &&
          DateTime.between(summary.written, {
            minimum: run.started.at,
            maximum: DateTime.addDuration(run.ended.at, writtenSlack)
          })
      ),
      A.sort(Order.flip(Order.mapInput(DateTime.Order, (run: HistoryRun.Finished) => run.started.at))),
      A.head
    )
  return A.reduce(input.kept, HashMap.empty<string, ReadonlyArray<KeptSummary>>(), (byRun, summary) =>
    O.match(ownerOf(summary), {
      onNone: () => byRun,
      onSome: (run) => {
        const before = byRun.pipe(
          HashMap.get(run.started.id),
          O.getOrElse(() => A.empty<KeptSummary>())
        )
        return byRun.pipe(HashMap.set<string, ReadonlyArray<KeptSummary>>(run.started.id, A.append(before, summary)))
      }
    })
  )
}

/**
 * The finished runs whose task time is their own: every one but a push, whose record notes the turbo runs of its
 * steps, which are runs of their own.
 *
 * @category predicates
 */
export const ownWork = (run: HistoryRun.Finished): boolean => !RunSubject.guards.Push(run.started.subject)

/**
 * What a finished run's record makes of the paths its change covered, and the paths: its own, or for a push's step
 * its push's.
 *
 * @category getters
 */
export const localPathsOf = (input: {
  readonly run: HistoryRun.Finished
  readonly covered: (id: string) => CheckRecordLine.Ended["covered"]
}): { readonly paths: LocalPaths; readonly covered: CheckRecordLine.Ended["covered"] } => {
  const { subject } = input.run.started
  const covered = O.orElse(input.run.ended.covered, () =>
    RunSubject.guards.PushStep(subject) ? input.covered(subject.push) : O.none()
  )
  return O.match(covered, {
    onNone: () => ({ paths: ofAChange(subject) ? LocalPaths.Enum.NotRecorded : LocalPaths.Enum.WholeTree, covered }),
    onSome: (some) => ({
      paths: some.count > some.paths.length ? LocalPaths.Enum.NotAllKept : LocalPaths.Enum.Kept,
      covered
    })
  })
}

/** The kind of a run, as `check history --kind` names it. */
const kindOf = (started: CheckRecordLine.Started): RunKind =>
  O.getOrElse(
    A.findFirst(RunKind.literals, (kind) => RunSubject.isAnyOf([kind])(started.subject)),
    () => RunKind.Enum.Command
  )

/**
 * One finished run's task time and what of it its change could not fail, from the facts of its own summaries' tasks.
 *
 * **Details**
 *
 * The tasks are judged only when the record kept every path of the change; any other run keeps its task time and no
 * verdict. A forced run is read from each turbo command, as in CI.
 *
 * @category getters
 */
export const localRunOf = (input: {
  readonly run: HistoryRun.Finished
  readonly paths: LocalPaths
  readonly pathCount: number
  readonly timesFound: number
  readonly tasks: ReadonlyArray<TaskFacts>
  readonly reach: TaskReach
}): LocalRunRelevance => {
  const shares = A.map(overlapShares(input.tasks), minutesOfMillis)
  const judged =
    input.paths === LocalPaths.Enum.Kept
      ? sharesByVerdict({
          verdicts: taskVerdicts({ tasks: input.tasks, forced: false, reach: input.reach }),
          shares
        })
      : { wholeTree: 0, causes: Causes.none }
  return LocalRunRelevance.make({
    id: input.run.started.id,
    kind: kindOf(input.run.started),
    worktree: input.run.started.worktree,
    startedAt: input.run.started.at,
    wallMinutes: O.match(wallOf(input.run), { onNone: () => 0, onSome: (wall) => Duration.toMinutes(wall) }),
    paths: input.paths,
    pathCount: input.pathCount,
    turboRuns: input.run.ended.turbo.length,
    timesFound: input.timesFound,
    stopped: A.filter(input.run.ended.turbo, (note) => note.stopped).length,
    taskMinutes: Num.sumAll(shares),
    wholeTree: judged.wholeTree,
    causes: judged.causes
  })
}

/** Some runs counted apart: how many, and their task time. */
const apartOf = (runs: ReadonlyArray<LocalRunRelevance>): LocalApart =>
  LocalApart.make({ runs: runs.length, taskMinutes: Num.sumAll(A.map(runs, (run) => run.taskMinutes)) })

/**
 * The window's local runs: each finished run with a turbo run, and the totals, the judged runs' share printed with no
 * line, the rest counted apart.
 *
 * @category getters
 */
export const localRelevanceOf = (input: {
  readonly file: string
  readonly runs: ReadonlyArray<LocalRunRelevance>
  readonly finished: number
  readonly pushes: number
  readonly notEnded: number
}): LocalRelevance => {
  const withPaths = (paths: LocalPaths) => A.filter(input.runs, (run) => run.paths === paths)
  const judged = withPaths(LocalPaths.Enum.Kept)
  const judgedApart = apartOf(judged)
  const causes = addCauses(A.map(judged, (run) => run.causes))
  const irrelevant = causesTotal(causes)
  return LocalRelevance.make({
    file: input.file,
    runs: A.filter(input.runs, (run) => run.turboRuns > 0),
    totals: LocalTotals.make({
      runs: input.finished,
      judged: judgedApart,
      irrelevantMinutes: irrelevant,
      share:
        judgedApart.taskMinutes === 0
          ? O.none()
          : O.some(Num.clamp(irrelevant / judgedApart.taskMinutes, { minimum: 0, maximum: 1 })),
      wholeTree: Num.sumAll(A.map(judged, (run) => run.wholeTree)),
      causes,
      notAllKept: apartOf(withPaths(LocalPaths.Enum.NotAllKept)),
      notRecorded: apartOf(withPaths(LocalPaths.Enum.NotRecorded)),
      wholeTreeRuns: apartOf(withPaths(LocalPaths.Enum.WholeTree)),
      pushes: input.pushes,
      timesNotFound: A.filter(input.runs, (run) => run.timesFound < run.turboRuns).length,
      stoppedUntimed: A.filter(input.runs, (run) => run.stopped > 0 && run.timesFound < run.turboRuns).length,
      notEnded: input.notEnded
    })
  })
}

/** What a run's paths cell says. */
const pathsCell = (run: LocalRunRelevance): string =>
  LocalPaths.match(run.paths, {
    Kept: () => groupedCount(run.pathCount),
    NotAllKept: () => `${groupedCount(run.pathCount)}, not all kept`,
    NotRecorded: () => "not recorded",
    WholeTree: () => "whole tree"
  })

/** A run's row: its verdict columns are a dash unless its tasks were judged. */
const localRow = (run: LocalRunRelevance): ReadonlyArray<string> => {
  const judged = run.paths === LocalPaths.Enum.Kept
  const irrelevant = causesTotal(run.causes)
  return [
    run.id,
    run.kind,
    A.lastNonEmpty(Str.split("/")(run.worktree)),
    secondText(run.startedAt),
    pathsCell(run),
    minutesCell(run.wallMinutes),
    minutesCell(run.taskMinutes),
    judged ? minutesCell(run.wholeTree) : "-",
    judged ? minutesCell(irrelevant) : "-",
    judged ? percentCell(run.taskMinutes === 0 ? O.none() : O.some(irrelevant / run.taskMinutes)) : "-",
    A.join(
      [
        ...(run.timesFound < run.turboRuns ? [`${run.timesFound} of ${run.turboRuns} turbo runs' times found`] : []),
        ...(run.stopped > 0 ? [`stopped in ${run.stopped}`] : [])
      ],
      "; "
    )
  ]
}

/** Some runs counted apart, in words. */
const apartText = (apart: LocalApart.Encoded): string =>
  `${groupedCount(apart.runs)} ${apart.runs === 1 ? "run" : "runs"}, ${minutesCell(apart.taskMinutes)} task min`

/**
 * The local section as a person reads it: the rule, one row for each finished run that made a turbo run, the minutes
 * not reached by cause, the judged runs' share with no line, and the runs counted apart.
 *
 * @category formatting
 */
export const localLines = (input: {
  readonly span: CensusSpan
  readonly local: LocalRelevance
}): ReadonlyArray<string> => {
  const totals = input.local.totals
  return [
    `Local check runs on this host started from ${secondText(input.span.since)} to ${secondText(input.span.until)}: ${groupedCount(totals.runs)} finished, ${groupedCount(input.local.runs.length)} of them with a turbo run noted (${input.local.file}); a run stopped while turbo ran notes that turbo run with its counts unknown, and a line written before it did notes none`,
    "Task time: the minutes a run's turbo tasks ran, the tasks running at one moment sharing it equally, from the summaries its worktree kept in .turbo/runs written while it ran; time outside turbo's tasks is not counted. A task is judged as in CI, only when the record kept every path of the change. No line is set for local runs yet.",
    "",
    ...alignedRows([
      [
        "Run",
        "Kind",
        "Worktree",
        "Started",
        "Paths",
        "Wall min",
        "Task min",
        "Whole tree",
        "Not reached",
        "Share",
        "Notes"
      ],
      ...A.map(input.local.runs, localRow)
    ]),
    "",
    "Local task minutes not reached, by cause",
    ...alignedRows([
      ["a forced run", minutesCell(totals.causes.forcedRun)],
      ["task inputs wider than the change", minutesCell(totals.causes.widerInputs)],
      ["no cache result", minutesCell(totals.causes.noCacheResult)]
    ]),
    "",
    `Judged: ${apartText(totals.judged)}; not reached: ${minutesCell(totals.irrelevantMinutes)} min, ${percentCell(totals.share)} (no line is set). Whole tree: ${minutesCell(totals.wholeTree)} min.`,
    `Apart, not judged: paths not all kept ${apartText(totals.notAllKept)}; paths not recorded ${apartText(totals.notRecorded)} (written before records kept paths, or ended before reading them); runs of the whole tree recorded before they kept the branch's paths ${apartText(totals.wholeTreeRuns)}.`,
    `Turbo times not found: ${groupedCount(totals.timesNotFound)} runs, their task time a floor (the worktree or its summaries removed, or a push's step run in a clone since removed); ${groupedCount(totals.stoppedUntimed)} of them stopped while turbo ran, with incomplete summaries. Pushes: ${groupedCount(totals.pushes)}, their turbo runs counted in their steps. Not ended: ${groupedCount(totals.notEnded)}.`
  ]
}
