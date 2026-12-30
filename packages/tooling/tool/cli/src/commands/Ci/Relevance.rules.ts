/**
 * What `ci relevance` decides, as pure functions: which runs of `ci.yml` belong to a merged pull request, what each of
 * their jobs is to the change by the plan's partition rules, what each timed task is to it by the inputs turbo hashed,
 * how a job's billed minutes are shared among its tasks, each pull request's minutes by event and cause, the window's
 * totals against the lines, and the lines it prints.
 *
 * **Details**
 *
 * A job is reached when the plan, asked as for a pull request with the pull request's paths, allocates one of the
 * partitions its name holds; that is the plan's rule today, over the workspaces of the checkout the report runs in. The
 * run of a push that brought several merges is judged by the paths of them all. A task is reached when a changed path is
 * among the files turbo hashed for it in that run, or a task it waits for is reached; a task turbo's summary leaves out,
 * because it has no script, is read as the plan reads it. A task listed by name as reading the whole tree counts as
 * reached and is shown apart.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { normalizedPath } from "../../Specifier.schema.ts"
import { alignedRows, groupedCount } from "../../internal/reportFormatting.ts"
import type { ProfilePackage, TaskRead } from "../Check/CheckProfile.schema.ts"
import { ChangeRead, unmappedRootFiles } from "../Check/CheckProfile.schema.ts"
import type { Partition, PartitionId } from "../Check/CiPartition.schema.ts"
import { bareJobName } from "../Check/CiPartition.schema.ts"
import { previousPartitionNames } from "../Check/CiPartitions.data.ts"
import { planFor } from "../Check/CiPlan.rules.ts"
import type { TaskSpec } from "../Check/TaskInputs.schema.ts"
import { TaskDep, decodeTaskDep, workspaceTaskReached } from "../Check/TaskInputs.schema.ts"
import { WholeTreeLaw } from "../Check/WholeTreeLaws.schema.ts"
import { requiredNames, secondText } from "./Census.rules.ts"
import type { CensusSpan, RunRead, WorkflowJob, WorkflowRun } from "./Census.schema.ts"
import { CiEvent } from "./Census.schema.ts"
import { billedMinutes, classOf, pullRequestOf } from "./CensusPulls.rules.ts"
import type { PullRequestRead } from "./CensusPulls.schema.ts"
import { PullChangeClass } from "./CensusPulls.schema.ts"
import { partialText } from "./CensusQuota.rules.ts"
import { CallPlan } from "./CensusQuota.schema.ts"
import type { JobTimes, LocalRelevance, RunTimes, TurboRunTimes } from "./Relevance.schema.ts"
import {
  BroughtMerge,
  Causes,
  DocumentsCost,
  EventRelevance,
  JobVerdict,
  NamedMinutes,
  PullRelevance,
  RelevanceReport,
  RelevanceTotals,
  TaskFacts,
  TaskVerdict
} from "./Relevance.schema.ts"

/**
 * The planning job's name in `ci.yml`: its minutes are billed and never irrelevant.
 *
 * @category constants
 */
export const planningJob = "The plan of this run"

/**
 * The share of billed minutes a week may spend on work its changes could not fail: 10%.
 *
 * @category constants
 */
export const irrelevantLine = 0.1

/**
 * The billed minutes a documents-only change may cost at the week's median: 5.
 *
 * @category constants
 */
export const documentsLine = 5

/** The lockfile: a change to it changes the hash of what every task installs. */
const lockfile = "bun.lock"

/** Whether one event's verdict is one of the merged pull request's. */
const sameNumber = (number: number) => (pull: PullRequestRead) => pull.number === number

/**
 * The pull request a merge group's run is for, read from the queue's branch, `gh-readonly-queue/<base>/pr-<n>-<sha>`.
 *
 * @category getters
 */
export const mergeGroupPull = (run: WorkflowRun): O.Option<number> =>
  pipe(
    run.head_branch,
    O.flatMap((branch) => O.fromNullishOr(/^gh-readonly-queue\/.+\/pr-(\d+)-[0-9a-f]+$/.exec(branch))),
    O.flatMap((match) => A.get(match, 1)),
    O.map(Number)
  )

/** Whether a run is one the push to `main` made. */
const isMainPush = (run: WorkflowRun): boolean => run.event === CiEvent.Enum.push && O.contains(run.head_branch, "main")

/**
 * The runs of a merged pull request, each with its event: its own pull request runs (the census's rule: its branch,
 * made in its life), its merge groups' runs (by the queue's branch) and the push its merge made.
 *
 * **Details**
 *
 * A push run is the merge's when it checked the merge's own commit, so merges that land seconds apart never take each
 * other's. Where one push brought several merges, the last of them has the run and the others have none, so its
 * minutes count once; {@link mergesBroughtWith} names the others, whose paths judge the run too.
 *
 * @category getters
 */
export const runsOfPull = (input: {
  readonly pull: PullRequestRead
  readonly runs: ReadonlyArray<WorkflowRun>
  readonly pulls: ReadonlyArray<PullRequestRead>
}): ReadonlyArray<WorkflowRun> => {
  const own = A.filter(
    input.runs,
    (run) =>
      run.event === CiEvent.Enum.pull_request &&
      O.exists(pullRequestOf({ run, pulls: input.pulls }), sameNumber(input.pull.number))
  )
  const groups = A.filter(
    input.runs,
    (run) => run.event === CiEvent.Enum.merge_group && O.contains(mergeGroupPull(run), input.pull.number)
  )
  const pushes = A.filter(
    input.runs,
    (run) => isMainPush(run) && O.exists(input.pull.mergeCommit, (commit) => O.contains(run.head_sha, commit))
  )
  return pipe(own, A.appendAll(groups), A.appendAll(pushes))
}

interface RunBoundary {
  readonly at: DateTime.Utc
  readonly apply: () => void
}

const byBoundary = Order.mapInput(DateTime.Order, (boundary: RunBoundary) => boundary.at)

// A branch can be reused. Only a unique open pull owns a run, including at either endpoint of its life.
const branchOwners = () => {
  let active = HashMap.empty<string, HashSet.HashSet<number>>()
  const onBranch = (branch: string) => HashMap.get(active, branch).pipe(O.getOrElse(() => HashSet.empty<number>()))
  const open = (pull: PullRequestRead) => {
    active = HashMap.set(active, pull.headRefName, HashSet.add(onBranch(pull.headRefName), pull.number))
  }
  const close = (pull: PullRequestRead) => {
    active = HashMap.set(active, pull.headRefName, HashSet.remove(onBranch(pull.headRefName), pull.number))
  }
  const owner = (branch: string) => {
    const candidates = onBranch(branch)
    return HashSet.size(candidates) === 1 ? Iterable.head(candidates) : O.none<number>()
  }
  return { open, close, owner }
}

/** Each merged pull request's number, by the commit its merge made. */
const numbersByCommit = (pulls: ReadonlyArray<PullRequestRead>): HashMap.HashMap<string, number> =>
  HashMap.fromIterable(
    A.flatMap(pulls, (pull) =>
      pull.mergeCommit.pipe(
        O.toArray,
        A.map((commit) => [commit, pull.number] as const)
      )
    )
  )

/**
 * Group the listing by pull number for both job selection and billing.
 *
 * **Details**
 *
 * A chronological sweep assigns each run once. The result follows {@link runsOfPull} order,
 * preserving listing order within pull requests and queue runs even when the listing is newest first.
 *
 * @category getters
 */
export const runsByPull = (input: {
  readonly runs: ReadonlyArray<WorkflowRun>
  readonly pulls: ReadonlyArray<PullRequestRead>
}): HashMap.HashMap<number, ReadonlyArray<WorkflowRun>> => {
  const branches = branchOwners()
  const merges = numbersByCommit(input.pulls)
  const ownerOf = (run: WorkflowRun) => {
    if (run.event === CiEvent.Enum.pull_request) return O.flatMap(run.head_branch, branches.owner)
    if (run.event === CiEvent.Enum.merge_group) return mergeGroupPull(run)
    if (isMainPush(run)) return O.flatMap(run.head_sha, (commit) => HashMap.get(merges, commit))
    return O.none<number>()
  }
  let owners = HashMap.empty<number, number>()
  const visits = A.map(input.runs, (run, position) => ({
    at: run.created_at,
    apply: () => {
      const owner = ownerOf(run)
      if (O.isSome(owner)) owners = HashMap.set(owners, position, owner.value)
    }
  }))
  // Stable ties put openings before runs and closings after them.
  const timeline = [
    ...A.map(input.pulls, (pull) => ({ at: pull.createdAt, apply: () => branches.open(pull) })),
    ...visits,
    ...A.flatMap(input.pulls, (pull) =>
      pull.closedAt.pipe(
        O.toArray,
        A.map((at) => ({ at, apply: () => branches.close(pull) }))
      )
    )
  ]
  A.forEach(A.sort(timeline, byBoundary), (boundary) => boundary.apply())
  const owned = A.flatMap(input.runs, (run, position) =>
    owners.pipe(
      HashMap.get(position),
      O.toArray,
      A.map((number) => ({ number, run }))
    )
  )
  const groups = A.groupBy(owned, (one) => String(one.number))
  return HashMap.fromIterable(
    A.map(R.values(groups), (group) => {
      const runs = A.map(group, (one) => one.run)
      const ordered = A.flatMap([CiEvent.Enum.pull_request, CiEvent.Enum.merge_group, CiEvent.Enum.push], (event) =>
        A.filter(runs, (run) => run.event === event)
      )
      return [group[0].number, ordered] as const
    })
  )
}

/**
 * How long after a merge the push that brought it may have made its run: 10 minutes.
 *
 * **Details**
 *
 * GitHub makes the run seconds after the merge, and a few minutes after it at worst. A merge with no run in that time is
 * joined to no push, so one GitHub never made a run for is not read as part of whatever `main` is given hours later.
 *
 * @category constants
 */
export const broughtWithin = Duration.minutes(10)

const byMade = Order.mapInput(DateTime.Order, (run: WorkflowRun) => run.created_at)

/**
 * The other merges each push brought, by the number of the pull request that has the push's run, the last of them. A
 * push that brought one merge has no entry.
 *
 * **Details**
 *
 * A merge whose own commit no push run checked was brought by the next push run on `main` made within
 * {@link broughtWithin} of it.
 *
 * **Gotchas**
 *
 * The pull requests given must reach back before the first merge that is judged, or a merge the same push brought just
 * before it is missed. The runs hold ended ones alone, so `pushed` names the commit of every push run on `main`: a merge
 * whose own push still runs, or is run again, was brought by no other. One that landed before such a merge may have come
 * with its push, so it is joined to no later one.
 *
 * @see {@link changesOfPull} for the change the push's run is judged by
 * @category getters
 */
export const mergesBroughtWith = (input: {
  readonly runs: ReadonlyArray<WorkflowRun>
  readonly pulls: ReadonlyArray<PullRequestRead>
  readonly pushed: ReadonlyArray<string>
}): HashMap.HashMap<number, ReadonlyArray<PullRequestRead>> => {
  const pushes = A.sort(A.filter(input.runs, isMainPush), byMade)
  const ended = HashSet.fromIterable(A.flatMap(pushes, (run) => O.toArray(run.head_sha)))
  const checked = HashSet.union(HashSet.fromIterable(input.pushed), ended)
  const merges = numbersByCommit(input.pulls)
  // When each merge landed whose own push run has not ended.
  const awaited = A.flatMap(input.pulls, (pull) =>
    O.exists(pull.mergeCommit, (commit) => HashSet.has(checked, commit) && !HashSet.has(ended, commit))
      ? O.toArray(pull.mergedAt)
      : []
  )
  const pushAfter = (merged: DateTime.Utc) =>
    A.findFirst(pushes, (run) =>
      DateTime.between(run.created_at, { minimum: merged, maximum: DateTime.addDuration(merged, broughtWithin) })
    ).pipe(
      O.filter(
        (run) => !A.some(awaited, (landed) => DateTime.between(landed, { minimum: merged, maximum: run.created_at }))
      )
    )
  const intoMain = A.filter(input.pulls, (pull) => pull.baseRefName === "main")
  const brought = A.flatMap(intoMain, (pull) =>
    O.all({ commit: pull.mergeCommit, merged: pull.mergedAt }).pipe(
      O.filter(({ commit }) => !HashSet.has(checked, commit)),
      O.flatMap(({ merged }) => pushAfter(merged)),
      O.flatMap((run) => run.head_sha),
      O.flatMap((commit) => HashMap.get(merges, commit)),
      O.map((last) => ({ last, pull })),
      O.toArray
    )
  )
  return HashMap.fromIterable(
    A.map(
      R.values(A.groupBy(brought, (one) => String(one.last))),
      (group) => [group[0].last, A.map(group, (one) => one.pull)] as const
    )
  )
}

/** The partitions that answer for a job an earlier layout of the table named. */
type Heirs = (previous: (typeof previousPartitionNames)[number]) => ReadonlyArray<PartitionId>

/** The partition whose runner settings and times artifact the earlier job's are read as. */
const primaryHeir: Heirs = (previous) => [previous.id]

/** Every partition the earlier job's work went to. */
const everyHeir: Heirs = (previous) => previous.ids

/**
 * The partitions each part of a job's name holds: a matrix row names its partitions joined by " + ". A part is a
 * partition of the table by its name, or an earlier job's name, answered by its heirs.
 */
const partitionsNamed = (input: {
  readonly name: string
  readonly table: ReadonlyArray<Partition>
  readonly heirs: Heirs
}): ReadonlyArray<O.Option<A.NonEmptyReadonlyArray<Partition>>> =>
  A.map(Str.split(" + ")(bareJobName(input.name)), (part) => {
    const ids = A.findFirst(previousPartitionNames, (previous) => previous.name === part).pipe(
      O.map(input.heirs),
      O.getOrElse(A.empty<PartitionId>)
    )
    const current = A.filter(input.table, (partition) => partition.name === part)
    const held = A.isReadonlyArrayNonEmpty(current)
      ? current
      : A.filter(input.table, (partition) => A.contains(ids, partition.id))
    return A.isReadonlyArrayNonEmpty(held) ? O.some(held) : O.none()
  })

/** The id a part of a job's name kept its times under, where that partition has since been folded into another. */
const formerId = (part: string): O.Option<string> =>
  A.findFirst(previousPartitionNames, (previous) => previous.name === part).pipe(
    O.flatMap((previous) => O.fromUndefinedOr(previous.former))
  )

/**
 * What a job is to a change: the planning job, a required gate, or by the partitions its name holds, reached when the
 * plan allocates one of them, not reached when it allocates none, and unmapped when the table holds a part not.
 *
 * @category getters
 */
export const jobVerdict = (input: {
  readonly name: string
  readonly allocated: ReadonlyArray<PartitionId>
  readonly table: ReadonlyArray<Partition>
}): JobVerdict => {
  const bare = bareJobName(input.name)
  if (bare === planningJob) return JobVerdict.Enum.Planning
  if (A.contains(requiredNames, bare)) return JobVerdict.Enum.Gate
  const named = partitionsNamed({ name: input.name, table: input.table, heirs: everyHeir })
  if (!A.every(named, O.isSome)) return JobVerdict.Enum.Unmapped
  return A.some(A.flatten(A.getSomes(named)), (partition) => A.contains(input.allocated, partition.id))
    ? JobVerdict.Enum.Reached
    : JobVerdict.Enum.NotReached
}

/**
 * The artifact a job's turbo times are kept under, as the plan names it for the matrix row: its one partition's that
 * keeps times, else one named by the ids of all of them. None when no partition of it keeps times, or its name is not
 * the table's.
 *
 * @category getters
 */
export const timesArtifactOf = (input: {
  readonly name: string
  readonly table: ReadonlyArray<Partition>
}): O.Option<string> => {
  const named = partitionsNamed({ name: input.name, table: input.table, heirs: primaryHeir })
  if (!A.every(named, O.isSome)) return O.none()
  const former = A.map(Str.split(" + ")(bareJobName(input.name)), formerId)
  const members = A.flatten(
    A.zipWith(A.getSomes(named), former, (held, earlier) =>
      A.map(held, (partition) =>
        O.match(earlier, {
          onNone: () => ({ id: `${partition.id}`, times: partition.runner.times }),
          onSome: (id) => ({ id, times: O.some(`turbo-runs-${id}`) })
        })
      )
    )
  )
  const kept = A.flatMap(members, (member) => O.toArray(member.times))
  if (!A.isReadonlyArrayNonEmpty(kept)) return O.none()
  return kept.length === 1
    ? O.some(A.headNonEmpty(kept))
    : O.some(
        `turbo-runs-${A.join(
          A.map(members, (member) => member.id),
          "-"
        )}`
      )
}

/**
 * Whether a job ran every task again whatever the cache held: a merge group's job whose partition's runner forces, as
 * the workflow gives a merge group `--force` (a runner may pass it on without turbo writing it back in its command).
 *
 * @category predicates
 */
export const forcedJob = (input: {
  readonly name: string
  readonly event: string
  readonly table: ReadonlyArray<Partition>
}): boolean =>
  input.event === CiEvent.Enum.merge_group &&
  A.some(
    A.flatten(A.getSomes(partitionsNamed({ name: input.name, table: input.table, heirs: primaryHeir }))),
    (partition) => partition.runner.forced
  )

/** What the plan reads of a checkout to allocate partitions: its workspaces, their tasks' inputs and the table. */
interface PlanRead {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly taskReads: ReadonlyArray<TaskRead>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
  readonly table: ReadonlyArray<Partition>
}

/**
 * The change a run is judged by: its paths, whether all of them were read, the partitions the plan allocates for it,
 * and what it reaches beyond the facts of the tasks that ran.
 *
 * @see {@link judgedChangeOf} for the change some pull requests make together
 * @category models
 */
export interface JudgedChange {
  readonly paths: ReadonlyArray<string>
  readonly whole: boolean
  readonly allocated: ReadonlyArray<PartitionId>
  readonly reach: TaskReach
}

/** The numbers of some pull requests, as a sentence names them. */
const numbersText = (pulls: ReadonlyArray<{ readonly number: number }>): string =>
  A.join(
    A.map(pulls, (pull) => `#${pull.number}`),
    ", "
  )

/**
 * The change some pull requests make together, one of them or the several one push brought: the paths of all of them,
 * and the partitions the plan allocates for those, asked as a pull request is, over the workspaces and task inputs
 * given.
 *
 * **Details**
 *
 * Where the paths of one of them were not all read, the change is not whole: it is unread, and the plan runs everything
 * for it.
 *
 * @category getters
 */
export const judgedChangeOf = (
  input: PlanRead & { readonly pulls: A.NonEmptyReadonlyArray<PullRequestRead> }
): JudgedChange => {
  const { packages, taskReads, taskSpecs } = input
  const paths = A.dedupe(A.flatMap(input.pulls, (pull) => pull.paths))
  const cut = A.filter(input.pulls, (pull) => !pathsWhole(pull))
  const whole = !A.isReadonlyArrayNonEmpty(cut)
  const change = whole
    ? ChangeRead.cases.Read.make({
        base: numbersText(input.pulls),
        packages,
        taskReads,
        taskSpecs,
        changedFiles: paths
      })
    : ChangeRead.cases.Unread.make({ why: `the paths of ${numbersText(cut)} were not all read` })
  const plan = planFor({ event: CiEvent.Enum.pull_request, change, table: input.table })
  return {
    paths,
    whole,
    allocated: A.map(plan.allocated, (entry) => entry.partition),
    reach: taskReachOf({ changed: paths, packages, taskSpecs })
  }
}

/**
 * The changes a merged pull request's runs are judged by: its own, and for the push its merge made, that of every merge
 * the push brought. `broughtWith` holds the others of those, none for a push that brought this one alone.
 *
 * @see {@link changeOfRun} for the one a run is judged by
 * @category models
 */
export interface PullChanges {
  readonly own: JudgedChange
  readonly push: JudgedChange
  readonly broughtWith: ReadonlyArray<PullRequestRead>
}

/**
 * The changes a merged pull request's runs are judged by, given the other merges its push brought.
 *
 * @see {@link mergesBroughtWith} for those other merges
 * @category getters
 */
export const changesOfPull = (
  input: PlanRead & { readonly pull: PullRequestRead; readonly broughtWith: ReadonlyArray<PullRequestRead> }
): PullChanges => {
  const { pull, broughtWith } = input
  const own = judgedChangeOf({ ...input, pulls: [pull] })
  const push = A.isReadonlyArrayNonEmpty(broughtWith)
    ? judgedChangeOf({ ...input, pulls: A.prepend(broughtWith, pull) })
    : own
  return { own, push, broughtWith }
}

/**
 * The change one run of a merged pull request is judged by: the push's for its push run, its own for every other.
 *
 * @category getters
 */
export const changeOfRun = (input: { readonly changes: PullChanges; readonly run: WorkflowRun }): JudgedChange =>
  input.run.event === CiEvent.Enum.push ? input.changes.push : input.changes.own

/**
 * Whether every path a pull request changes was read.
 *
 * @category predicates
 */
export const pathsWhole = (pull: PullRequestRead): boolean => O.contains(pull.fileCount, pull.paths.length)

/**
 * A path from the repository's root, from a task's folder and a path relative to it, `..` and `.` resolved.
 *
 * @category getters
 */
export const fromRoot = (input: { readonly directory: string; readonly path: string }): string =>
  normalizedPath(`${input.directory}/${input.path}`)

/** The last part of a path: what follows its last `/`, or the whole path when it has none. */
const fileNameOf = (path: string): string =>
  O.match(Str.lastIndexOf("/")(path), { onNone: () => path, onSome: (at) => Str.slice(at + 1)(path) })

/**
 * The facts of every task of one turbo run for a change: the changed paths among its own inputs and among what every
 * task hashed, the tasks it waits for, whether it was replayed and forced, and when it ran.
 *
 * **Gotchas**
 *
 * The facts are kept on disk. Raise `runTimesVersion` with any change to what this answers.
 *
 * @category getters
 */
export const taskFactsOf = (input: {
  readonly run: TurboRunTimes
  readonly changed: ReadonlyArray<string>
}): ReadonlyArray<TaskFacts> => {
  const changed = HashSet.fromIterable(input.changed)
  // A run's files name hundreds of thousands of inputs, and resolving a path costs far more than comparing its file
  // name. A path resolves to a changed one only when both end in the same file name, so only those are resolved.
  const names = HashSet.fromIterable(A.map(input.changed, fileNameOf))
  const forced = Str.includes("--force")(input.run.execution.command)
  const global = A.filter(R.keys(input.run.globalCacheInputs.files), (path) => HashSet.has(changed, path))
  const lockChanged = A.contains(input.changed, lockfile) ? A.of(lockfile) : A.empty<string>()
  return A.map(input.run.tasks, (task) =>
    TaskFacts.make({
      taskId: task.taskId,
      task: task.task,
      touched: A.filter(
        A.map(
          A.filter(R.keys(task.inputs), (path) => HashSet.has(names, fileNameOf(path))),
          (path) => fromRoot({ directory: task.directory, path })
        ),
        (path) => HashSet.has(changed, path)
      ),
      globalTouched: A.dedupe(A.appendAll(global, lockChanged)),
      dependencies: task.dependencies,
      replayed: task.cache.status === "HIT",
      forced,
      span: task.execution
    })
  )
}

/**
 * Whether a change reaches a task turbo's summary leaves out, asked by turbo's id for it.
 *
 * **Details**
 *
 * Turbo lists only tasks with a script. A task that only orders others and folds their sources into a hash
 * (`transit`) has none, so it appears only among what the listed tasks wait for. It is read as the plan reads it, from
 * the workspaces and the `turbo.json` files of the checkout the report runs in. A workspace that checkout does not hold
 * counts as reached. The lockfile is left to `globalTouched`. Each id is worked out once.
 */
const unlistedReach = (input: {
  readonly changed: ReadonlyArray<string>
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
}): ((taskId: string) => boolean) => {
  let known = HashMap.empty<string, boolean>()
  const reaches = (taskId: string): boolean =>
    decodeTaskDep(taskId).pipe(
      O.filter(TaskDep.guards.Package),
      O.exists(({ workspace, task }) =>
        workspaceTaskReached({
          workspace,
          task,
          changedFiles: input.changed,
          packages: input.packages,
          lockNames: [],
          specs: input.taskSpecs
        })
      )
    )
  return (taskId) =>
    HashMap.get(known, taskId).pipe(
      O.getOrElse(() => {
        const reached = reaches(taskId)
        known = HashMap.set(known, taskId, reached)
        return reached
      })
    )
}

/**
 * What a change reaches that a task's own facts do not say, each asked by turbo's id for a task: `unlisted` for one
 * turbo's summary leaves out, and `beyondInputs` for one that reads more than its inputs name, which only the reading
 * by sources asks (`verdictsBySources`).
 *
 * @see {@link taskReachOf} for the answers of one change
 * @category models
 */
export interface TaskReach {
  readonly unlisted: (taskId: string) => boolean
  readonly beyondInputs: (taskId: string) => boolean
}

/** The task that writes every package's generated tests, by turbo's id. */
const generatedWrite = "@inventory/patches#generated:write"

/**
 * Whether one of the changed paths is a source `generated:write` reads: a package's `package.json`, a `tsconfig` file
 * beside it, or its TypeScript under `src/`.
 */
const generatedSourceChanged = (input: {
  readonly changed: ReadonlyArray<string>
  readonly packages: ReadonlyArray<ProfilePackage>
}): boolean => {
  const folders = HashSet.fromIterable(A.map(input.packages, (one) => one.dir))
  return A.some(input.changed, (path) => {
    const source = Str.match(/^(.+?)\/(?:package\.json|tsconfig(?:\.[^/]+)?\.json|src\/.+(?<!\.d)\.tsx?)$/)(path)
    return O.exists(source, ([, folder]) => folder !== undefined && HashSet.has(folders, folder))
  })
}

/**
 * What one change reaches beyond the facts of the tasks that ran.
 *
 * **Details**
 *
 * `generated:write` alone reads more than its inputs name. A task that waits for it takes its hash, so its inputs leave
 * out the packages' sources, or an edit to one package would run every package's checks again.
 *
 * @category getters
 */
export const taskReachOf = (input: {
  readonly changed: ReadonlyArray<string>
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly taskSpecs: ReadonlyArray<TaskSpec>
}): TaskReach => {
  const generated = generatedSourceChanged(input)
  return { unlisted: unlistedReach(input), beyondInputs: (taskId) => generated && taskId === generatedWrite }
}

/**
 * The ids of the tasks reached through their own inputs or, at any depth, through a task they wait for, one the
 * summary leaves out among them.
 */
const reachedIds = (input: {
  readonly tasks: ReadonlyArray<TaskFacts>
  readonly unlisted: (taskId: string) => boolean
}): HashSet.HashSet<string> => {
  const { tasks, unlisted } = input
  const listed = HashSet.fromIterable(A.map(tasks, (task) => task.taskId))
  const step = (reached: HashSet.HashSet<string>): HashSet.HashSet<string> => {
    const next = HashSet.fromIterable(
      A.map(
        A.filter(
          tasks,
          (task) =>
            HashSet.has(reached, task.taskId) ||
            A.some(task.dependencies, (dependency) => HashSet.has(reached, dependency))
        ),
        (task) => task.taskId
      )
    )
    return HashSet.size(next) === HashSet.size(reached) ? reached : step(next)
  }
  return step(
    HashSet.fromIterable(
      A.map(
        A.filter(
          tasks,
          (task) =>
            A.isReadonlyArrayNonEmpty(task.touched) ||
            A.some(task.dependencies, (dependency) => !HashSet.has(listed, dependency) && unlisted(dependency))
        ),
        (task) => task.taskId
      )
    )
  )
}

/** Why a task ran that the change did not reach. */
const needlessCause = (input: { readonly task: TaskFacts; readonly forced: boolean }) => {
  if (input.task.forced || input.forced) return "ForcedRun"
  return A.isReadonlyArrayNonEmpty(input.task.globalTouched) ? "WiderInputs" : "NoCacheResult"
}

/**
 * What each task of a job is to the change, in the order given.
 *
 * **Details**
 *
 * A law listed as reading the whole tree is `WholeTree`; a task with a changed path among its own inputs, or that waits
 * for such a task at any depth, is `Reached`. So is one that waits for a task turbo's summary leaves out, where
 * `unlisted` says so. A task turbo replayed is `Replayed`. Any other task ran though the change did not reach it: `ForcedRun` when its turbo run or its whole job
 * was forced, `WiderInputs` when the change reached it only through what every task hashes, and `NoCacheResult`
 * otherwise.
 *
 * @category getters
 */
export const taskVerdicts = (input: {
  readonly tasks: ReadonlyArray<TaskFacts>
  readonly forced: boolean
  readonly reach: TaskReach
}): ReadonlyArray<TaskVerdict> => {
  const { tasks, reach } = input
  const reached = reachedIds({ tasks, unlisted: reach.unlisted })
  return A.map(tasks, (task): TaskVerdict => {
    if (WholeTreeLaw.is(task.task)) return TaskVerdict.cases.WholeTree.make({})
    if (HashSet.has(reached, task.taskId)) return TaskVerdict.cases.Reached.make({})
    if (task.replayed) return TaskVerdict.cases.Replayed.make({})
    return TaskVerdict.cases.Irrelevant.make({ cause: needlessCause({ task, forced: input.forced }) })
  })
}

/**
 * The same verdicts read by the sources a task reads as well as by its declared inputs: one that reads more than its
 * inputs name is `Reached` when the change touches such a source and a task that waits for it ran.
 *
 * **Details**
 *
 * The reading is printed as information beside the share, and no line is judged on it.
 *
 * **Gotchas**
 *
 * Where turbo replayed every task that waits for it, nothing read what it wrote, so it was not needed. A task that waits
 * for it is not reached through it: its own package's sources are among its own inputs.
 *
 * @category getters
 */
export const verdictsBySources = (input: {
  readonly tasks: ReadonlyArray<TaskFacts>
  readonly verdicts: ReadonlyArray<TaskVerdict>
  readonly reach: TaskReach
}): ReadonlyArray<TaskVerdict> => {
  const needed = (taskId: string): boolean =>
    input.reach.beyondInputs(taskId) &&
    A.some(input.tasks, (task) => !task.replayed && A.contains(task.dependencies, taskId))
  return A.map(A.zip(input.tasks, input.verdicts), ([task, verdict]) =>
    TaskVerdict.guards.Irrelevant(verdict) && needed(task.taskId) ? TaskVerdict.cases.Reached.make({}) : verdict
  )
}

/**
 * Each task's share of the time its job's tasks ran, in milliseconds: at every moment, the tasks running then share it
 * equally. A task that never started has none. The shares add up to the time at least one task ran.
 *
 * @category getters
 */
export const overlapShares = (tasks: ReadonlyArray<TaskFacts>): ReadonlyArray<number> => {
  const points = A.dedupe(
    A.sort(
      A.flatMap(tasks, (task) =>
        O.match(task.span, { onNone: () => A.empty<number>(), onSome: (span) => [span.startTime, span.endTime] })
      ),
      Order.Number
    )
  )
  const pieces = A.map(A.zip(points, A.drop(points, 1)), ([from, to]) => ({
    from,
    to,
    running: A.length(
      A.filter(tasks, (task) => O.exists(task.span, (span) => span.startTime <= from && span.endTime >= to))
    )
  }))
  return A.map(tasks, (task) =>
    O.match(task.span, {
      onNone: () => 0,
      onSome: (own) =>
        Num.sumAll(
          A.map(
            A.filter(pieces, (piece) => own.startTime <= piece.from && own.endTime >= piece.to),
            (piece) => O.getOrElse(Num.divide(piece.to - piece.from, piece.running), () => 0)
          )
        )
    })
  )
}

/**
 * A job's billed minutes shared among its tasks: each task's share of the time its job's tasks ran, over all of that
 * time, of the job's billed minutes. The job's time outside its tasks (its runner's setup, the install) is shared in
 * the same proportions, so a job whose every task the change could not fail is irrelevant whole. When no task ran,
 * every share is 0.
 *
 * @category getters
 */
export const billedShares = (input: {
  readonly billed: number
  readonly tasks: ReadonlyArray<TaskFacts>
}): ReadonlyArray<number> => {
  const shares = overlapShares(input.tasks)
  const busy = Num.sumAll(shares)
  return A.map(shares, (share) => O.getOrElse(Num.divide(input.billed * share, busy), () => 0))
}

/**
 * What some tasks' shares of time come to: the minutes in tasks listed as reading the whole tree, and the minutes the
 * change could not fail by cause, each task's share counted by its verdict. `jobNotReached` is 0: the tasks are of a
 * job, or a local run, that was reached.
 *
 * @category getters
 */
export const sharesByVerdict = (input: {
  readonly verdicts: ReadonlyArray<TaskVerdict>
  readonly shares: ReadonlyArray<number>
}): { readonly wholeTree: number; readonly causes: Causes } => {
  const of = (keep: (verdict: TaskVerdict) => boolean) =>
    Num.sumAll(A.map(A.zip(input.verdicts, input.shares), ([verdict, share]) => (keep(verdict) ? share : 0)))
  const cause = (named: string) => (verdict: TaskVerdict) =>
    TaskVerdict.guards.Irrelevant(verdict) && verdict.cause === named
  return {
    wholeTree: of(TaskVerdict.guards.WholeTree),
    causes: Causes.make({
      jobNotReached: 0,
      forcedRun: of(cause("ForcedRun")),
      widerInputs: of(cause("WiderInputs")),
      noCacheResult: of(cause("NoCacheResult"))
    })
  }
}

/**
 * The sum of some causes.
 *
 * @category combinators
 */
export const addCauses = (all: ReadonlyArray<Causes>): Causes =>
  Causes.make({
    jobNotReached: Num.sumAll(A.map(all, (one) => one.jobNotReached)),
    forcedRun: Num.sumAll(A.map(all, (one) => one.forcedRun)),
    widerInputs: Num.sumAll(A.map(all, (one) => one.widerInputs)),
    noCacheResult: Num.sumAll(A.map(all, (one) => one.noCacheResult))
  })

/**
 * The minutes some causes add up to.
 *
 * @category getters
 */
export const causesTotal = (causes: Causes): number =>
  causes.jobNotReached + causes.forcedRun + causes.widerInputs + causes.noCacheResult

/**
 * A reached job's billed minutes its change could not fail when the time outside its tasks (its runner's setup, the
 * install) is waste only if none of its tasks was relevant: the irrelevant tasks' own time and, in such a job, the
 * time outside its tasks. A task the change reached and a law that reads the whole tree are relevant.
 *
 * **Details**
 *
 * It is the second reading of the share, printed after the one `billedShares` gives, which is the reported figure. The
 * tasks' own time counts for no more than the minutes billed.
 *
 * @category getters
 */
export const irrelevantSetupApart = (input: {
  readonly billed: number
  readonly tasks: ReadonlyArray<TaskFacts>
  readonly verdicts: ReadonlyArray<TaskVerdict>
}): number => {
  if (!A.isReadonlyArrayNonEmpty(input.tasks)) return 0
  const minutes = A.map(overlapShares(input.tasks), (millis) => Duration.toMinutes(millis))
  const busy = Num.sumAll(minutes)
  const shares = busy > input.billed ? billedShares(input) : minutes
  const own = causesTotal(sharesByVerdict({ verdicts: input.verdicts, shares }).causes)
  return A.some(input.verdicts, TaskVerdict.isAnyOf(["Reached", "WholeTree"]))
    ? own
    : own + Math.max(0, input.billed - busy)
}

/** What one job adds to its pull request's event. */
interface JobPart {
  readonly jobName: string
  readonly billed: number
  readonly planning: number
  readonly wholeTree: number
  readonly causes: Causes
  readonly irrelevantSetupApart: number
  readonly irrelevantBySources: number
  readonly irrelevantTasks: ReadonlyArray<NamedMinutes>
  readonly unmapped: O.Option<string>
  readonly timesUnread: number
}

const byNameDesc: Order.Order<NamedMinutes> = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (item: NamedMinutes) => item.minutes),
  Order.mapInput(Str.Order, (item: NamedMinutes) => item.name)
)

/**
 * Combines named irrelevant minute totals by name, drops non-positive entries, and orders largest first.
 *
 * @category getters
 */
export const sumNamedMinutes = (items: ReadonlyArray<NamedMinutes>): ReadonlyArray<NamedMinutes> => {
  const totals = A.reduce(items, HashMap.empty<string, number>(), (acc, item) =>
    item.minutes <= 0
      ? acc
      : HashMap.set(
          acc,
          item.name,
          acc.pipe(
            HashMap.get(item.name),
            O.getOrElse(() => 0)
          ) + item.minutes
        )
  )
  return totals.pipe(
    HashMap.toEntries,
    A.map(([name, total]) => NamedMinutes.make({ name, minutes: total })),
    A.sort(byNameDesc)
  )
}

/** Task-level irrelevant minutes inside one reached job's timed tasks. */
const irrelevantTasksOf = (input: {
  readonly tasks: ReadonlyArray<TaskFacts>
  readonly verdicts: ReadonlyArray<TaskVerdict>
  readonly shares: ReadonlyArray<number>
}): ReadonlyArray<NamedMinutes> => {
  const verdictShares = A.zip(input.verdicts, input.shares)
  return A.flatMap(A.zip(input.tasks, verdictShares), ([task, [verdict, share]]) =>
    TaskVerdict.guards.Irrelevant(verdict) && share > 0
      ? [NamedMinutes.make({ name: task.taskId, minutes: share })]
      : []
  )
}

/** Job-level irrelevant minutes contributed by one judged job part. */
const partJobMinutes = (part: JobPart): ReadonlyArray<NamedMinutes> => {
  const total = causesTotal(part.causes)
  return total > 0 ? [NamedMinutes.make({ name: part.jobName, minutes: total })] : []
}

/**
 * What one job of a run adds to its pull request: its billed minutes, and of them the minutes the change could not
 * fail by cause and those in whole-tree tasks.
 *
 * **Details**
 *
 * The planning job's minutes are billed, never irrelevant, and shown apart too. A job the plan leaves out is
 * irrelevant whole. A reached job with kept times shares its minutes among its tasks; one whose times were not found
 * counts as reached.
 *
 * @category getters
 */
export const jobPart = (input: {
  readonly job: WorkflowJob
  readonly verdict: JobVerdict
  readonly times: O.Option<JobTimes>
  readonly timesWanted: boolean
  readonly forced: boolean
  readonly reach: TaskReach
}): JobPart => {
  const billed = billedMinutes(input.job)
  const bare = bareJobName(input.job.name)
  const part = (fields: Partial<JobPart>): JobPart => ({
    jobName: bare,
    billed,
    planning: 0,
    wholeTree: 0,
    causes: Causes.none,
    irrelevantSetupApart: 0,
    irrelevantBySources: 0,
    irrelevantTasks: [],
    unmapped: O.none(),
    timesUnread: 0,
    ...fields
  })
  return JobVerdict.match(input.verdict, {
    Planning: () => part({ planning: billed }),
    Gate: () => part({}),
    Unmapped: () => part({ unmapped: O.some(bare) }),
    NotReached: () =>
      part({
        causes: Causes.make(Struct.assign(Causes.none, { jobNotReached: billed })),
        irrelevantSetupApart: billed,
        irrelevantBySources: billed
      }),
    Reached: () =>
      O.match(input.times, {
        onNone: () => part({ timesUnread: input.timesWanted && billed > 0 ? 1 : 0 }),
        onSome: (times) => {
          const verdicts = taskVerdicts({ tasks: times.tasks, forced: input.forced, reach: input.reach })
          const shares = billedShares({ billed, tasks: times.tasks })
          const bySources = verdictsBySources({ tasks: times.tasks, verdicts, reach: input.reach })
          return part({
            ...sharesByVerdict({ verdicts, shares }),
            irrelevantSetupApart: irrelevantSetupApart({ billed, tasks: times.tasks, verdicts }),
            irrelevantBySources: causesTotal(sharesByVerdict({ verdicts: bySources, shares }).causes),
            irrelevantTasks: irrelevantTasksOf({ tasks: times.tasks, verdicts, shares })
          })
        }
      })
  })
}

/** A run with what each of its jobs adds. */
interface JudgedRun {
  readonly run: WorkflowRun
  readonly parts: ReadonlyArray<JobPart>
}

/** The jobs of a run read, each with its verdict and its kept times. */
interface RunParts {
  readonly read: RunRead
  readonly times: O.Option<RunTimes>
}

/** The kept times of one job of a run, by the artifact its name keeps them under. */
const timesOfJob = (input: {
  readonly name: string
  readonly times: O.Option<RunTimes>
  readonly table: ReadonlyArray<Partition>
}): O.Option<JobTimes> =>
  O.flatMap(O.all({ artifact: timesArtifactOf(input), times: input.times }), ({ artifact, times }) =>
    A.findFirst(times.jobs, (job) => job.artifact === artifact)
  )

/**
 * A merged pull request's relevance: for each event, its runs, their billed minutes, the minutes in cancelled runs,
 * the planning job's, the whole-tree tasks' and the minutes its change could not fail by cause.
 *
 * **Details**
 *
 * A cancelled run's minutes count, as the census counts them, and are shown apart; its jobs are judged as any other.
 * Its push run is judged by the paths of every merge the push brought ({@link changeOfRun}). When not every path a run is
 * judged by was read, no task of it is judged and every job counts as reached.
 *
 * @category getters
 */
export const pullRelevanceOf = (input: {
  readonly pull: PullRequestRead
  readonly runs: ReadonlyArray<RunParts>
  readonly changes: PullChanges
  readonly table: ReadonlyArray<Partition>
}): PullRelevance => {
  const { changes } = input
  const judged = A.map(input.runs, (one): JudgedRun => {
    const { whole, allocated, reach } = changeOfRun({ changes, run: one.read.run })
    const parts = A.map(one.read.jobs, (job) => {
      const verdict = jobVerdict({ name: job.name, allocated, table: input.table })
      return jobPart({
        job,
        verdict,
        times: whole ? timesOfJob({ name: job.name, times: one.times, table: input.table }) : O.none(),
        timesWanted: whole && O.isSome(timesArtifactOf({ name: job.name, table: input.table })),
        forced: forcedJob({ name: job.name, event: one.read.run.event, table: input.table }),
        reach
      })
    })
    return { run: one.read.run, parts }
  })
  const events = A.map(CiEvent.literals, (event) => {
    const ofEvent: ReadonlyArray<JudgedRun> = A.filter(judged, (one: JudgedRun) => one.run.event === event)
    const parts = A.flatMap(ofEvent, (one: JudgedRun) => one.parts)
    const cancelledParts = A.flatMap(
      A.filter(ofEvent, (one: JudgedRun) => O.contains(one.run.conclusion, "cancelled")),
      (one: JudgedRun) => one.parts
    )
    return EventRelevance.make({
      event,
      runs: ofEvent.length,
      billedMinutes: Num.sumAll(A.map(parts, (part) => part.billed)),
      cancelledMinutes: Num.sumAll(A.map(cancelledParts, (part) => part.billed)),
      planningMinutes: Num.sumAll(A.map(parts, (part) => part.planning)),
      wholeTree: Num.sumAll(A.map(parts, (part) => part.wholeTree)),
      causes: addCauses(A.map(parts, (part) => part.causes)),
      irrelevantSetupApart: Num.sumAll(A.map(parts, (part) => part.irrelevantSetupApart)),
      irrelevantBySources: Num.sumAll(A.map(parts, (part) => part.irrelevantBySources))
    })
  })
  const allParts = A.flatMap(judged, (one) => one.parts)
  return PullRelevance.make({
    number: input.pull.number,
    changeClass: classOf(input.pull),
    files: input.pull.paths.length,
    pathsWhole: changes.own.whole,
    broughtWith: A.map(changes.broughtWith, (pull) =>
      BroughtMerge.make({ number: pull.number, pathsWhole: pathsWhole(pull) })
    ),
    events,
    jobsUnmapped: A.dedupe(A.flatMap(allParts, (part) => O.toArray(part.unmapped))),
    timesUnread: Num.sumAll(A.map(allParts, (part) => part.timesUnread)),
    unmappedRootFiles: unmappedRootFiles(input.pull.paths),
    irrelevantJobs: sumNamedMinutes(A.flatMap(allParts, partJobMinutes)),
    irrelevantTasks: sumNamedMinutes(A.flatMap(allParts, (part) => part.irrelevantTasks))
  })
}

/**
 * A pull request's billed minutes over every event, the planning job's among them.
 *
 * @category getters
 */
export const pullBilled = (pull: PullRelevance): number =>
  Num.sumAll(A.map(pull.events, (event) => event.billedMinutes))

/**
 * A pull request's minutes its change could not fail, over every event.
 *
 * @category getters
 */
export const pullIrrelevant = (pull: PullRelevance): number =>
  Num.sumAll(A.map(pull.events, (event) => causesTotal(event.causes)))

/**
 * The value at a percentile of some numbers, by nearest rank; none when there are none.
 *
 * @category getters
 */
export const nearestRank = (input: {
  readonly values: ReadonlyArray<number>
  readonly at: number
}): O.Option<number> => {
  const sorted = A.sort(input.values, Order.Number)
  return A.get(sorted, Math.max(0, Math.ceil((input.at / 100) * sorted.length) - 1))
}

/** Some minutes over the minutes billed, from 0 to 1; none when nothing was billed. */
const shareOf = (input: { readonly part: number; readonly billed: number }): O.Option<number> =>
  Num.divide(input.part, input.billed).pipe(O.map(Num.clamp({ minimum: 0, maximum: 1 })))

/**
 * The window's report: each merged pull request's relevance, the totals with the share irrelevant, the documents-only
 * changes' billed minutes at the median and p90, and the local runs as given.
 *
 * @category getters
 */
export const relevanceReportOf = (input: {
  readonly span: CensusSpan
  readonly pulls: ReadonlyArray<PullRelevance>
  readonly local: LocalRelevance
  readonly repoUnmappedRootFiles?: ReadonlyArray<string>
}): RelevanceReport => {
  const events = A.flatMap(input.pulls, (pull) => pull.events)
  const billed = Num.sumAll(A.map(input.pulls, pullBilled))
  const irrelevant = Num.sumAll(A.map(input.pulls, pullIrrelevant))
  const setupApart = Num.sumAll(A.map(events, (event) => event.irrelevantSetupApart))
  const bySources = Num.sumAll(A.map(events, (event) => event.irrelevantBySources))
  const documents = A.map(
    A.filter(input.pulls, (pull) => pull.changeClass === PullChangeClass.Enum.Documents),
    pullBilled
  )
  const repoUnmapped = O.getOrElse(O.fromUndefinedOr(input.repoUnmappedRootFiles), A.empty<string>)
  const combinedUnmapped = pipe(
    A.appendAll(
      repoUnmapped,
      A.flatMap(input.pulls, (pull) => pull.unmappedRootFiles)
    ),
    A.dedupe,
    A.sort(Str.Order)
  )
  return RelevanceReport.make({
    span: input.span,
    pulls: input.pulls,
    totals: RelevanceTotals.make({
      billedMinutes: billed,
      irrelevantMinutes: irrelevant,
      share: shareOf({ part: irrelevant, billed }),
      irrelevantSetupApart: setupApart,
      shareSetupApart: shareOf({ part: setupApart, billed }),
      irrelevantBySources: bySources,
      shareBySources: shareOf({ part: bySources, billed }),
      cancelledMinutes: Num.sumAll(A.map(events, (event) => event.cancelledMinutes)),
      wholeTree: Num.sumAll(A.map(events, (event) => event.wholeTree)),
      planningMinutes: Num.sumAll(A.map(events, (event) => event.planningMinutes)),
      causes: addCauses(A.map(events, (event) => event.causes))
    }),
    documents: DocumentsCost.make({
      pulls: documents.length,
      p50: nearestRank({ values: documents, at: 50 }),
      p90: nearestRank({ values: documents, at: 90 })
    }),
    local: input.local,
    unmappedRootFiles: combinedUnmapped,
    irrelevantJobs: sumNamedMinutes(A.flatMap(input.pulls, (pull) => pull.irrelevantJobs)),
    irrelevantTasks: sumNamedMinutes(A.flatMap(input.pulls, (pull) => pull.irrelevantTasks))
  })
}

/**
 * Minutes to one decimal.
 *
 * @category formatting
 */
export const minutesCell = (value: number): string => `${Num.round(value, 1)}`

/**
 * A share as a percentage to one decimal, or a dash for none.
 *
 * @category formatting
 */
export const percentCell = (share: O.Option<number>): string =>
  O.match(share, { onNone: () => "-", onSome: (some) => `${Num.round(some * 100, 1)}%` })

/** A class of change as the table names it. */
const classWord = PullChangeClass.match({ Code: () => "code", Documents: () => "documents", Unread: () => "unread" })

/** One event's billed minutes of a pull request. */
const eventMinutes = ({ pull, event }: { readonly pull: PullRelevance; readonly event: CiEvent }): number =>
  Num.sumAll(
    A.map(
      A.filter(pull.events, (one) => one.event === event),
      (one) => one.billedMinutes
    )
  )

/** The sum of one cause over a pull request's events. */
const causeOf = ({ pull, pick }: { readonly pull: PullRelevance; readonly pick: (causes: Causes) => number }): number =>
  Num.sumAll(A.map(pull.events, (event) => pick(event.causes)))

/** The other merges a pull request's push brought, and those of them whose paths were not all read. */
const broughtNotes = (pull: PullRelevance): ReadonlyArray<string> => {
  const cut = A.filter(pull.broughtWith, (one) => !one.pathsWhole)
  return [
    ...(A.isReadonlyArrayNonEmpty(pull.broughtWith) ? [`its push also brought ${numbersText(pull.broughtWith)}`] : []),
    ...(A.isReadonlyArrayNonEmpty(cut)
      ? [`paths of ${numbersText(cut)} not all read: every job of the push counted reached`]
      : [])
  ]
}

/**
 * The notes of a pull request's row: paths not all read, the other merges its push brought, jobs not in the table,
 * unmapped root files, times not found.
 */
const notesOf = (pull: PullRelevance): string =>
  A.join(
    [
      ...(pull.pathsWhole ? [] : ["paths not all read: every job counted reached"]),
      ...broughtNotes(pull),
      ...(A.isReadonlyArrayNonEmpty(pull.jobsUnmapped) ? [`not in the table: ${A.join(pull.jobsUnmapped, ", ")}`] : []),
      ...(A.isReadonlyArrayNonEmpty(pull.unmappedRootFiles)
        ? [`unmapped root files: ${A.join(pull.unmappedRootFiles, ", ")}`]
        : []),
      ...(pull.timesUnread > 0 ? [`${pull.timesUnread} reached jobs without kept times`] : [])
    ],
    "; "
  )

/** A pull request's row. */
const pullRow = (pull: PullRelevance): ReadonlyArray<string> => {
  const billed = pullBilled(pull)
  const irrelevant = pullIrrelevant(pull)
  return [
    `#${pull.number}`,
    classWord(pull.changeClass),
    groupedCount(pull.files),
    groupedCount(eventMinutes({ pull, event: "pull_request" })),
    groupedCount(eventMinutes({ pull, event: "merge_group" })),
    groupedCount(eventMinutes({ pull, event: "push" })),
    groupedCount(billed),
    minutesCell(causeOf({ pull, pick: (causes) => causes.jobNotReached })),
    minutesCell(irrelevant - causeOf({ pull, pick: (causes) => causes.jobNotReached })),
    minutesCell(Num.sumAll(A.map(pull.events, (event) => event.wholeTree))),
    percentCell(billed === 0 ? O.none() : O.some(irrelevant / billed)),
    notesOf(pull)
  ]
}

/** Whether a measure is at or under its line, in words. */
const againstLine = (input: { readonly value: O.Option<number>; readonly line: number }): string =>
  O.match(input.value, {
    onNone: () => "nothing to judge",
    onSome: (value) => (value <= input.line ? "within the line" : "over the line")
  })

/** Formats an optional minutes metric cell or a dash when absent. */
const optionMinutesCell = (value: O.Option<number>): string =>
  O.match(value, { onNone: () => "-", onSome: minutesCell })

/** Escapes Markdown table pipes and line breaks inside an inline label. */
const markdownCell = (value: string): string => pipe(value, Str.replaceAll("|", "\\|"), Str.replaceAll("\n", " "))

/** A window's irrelevant causes ordered largest first. */
const rankedCauses = (totals: RelevanceTotals): ReadonlyArray<readonly [string, number]> =>
  A.sort(
    [
      ["a job the change did not reach", totals.causes.jobNotReached] as const,
      ["a forced run", totals.causes.forcedRun] as const,
      ["task inputs wider than the change", totals.causes.widerInputs] as const,
      ["no cache result", totals.causes.noCacheResult] as const
    ],
    Order.mapInput(Order.flip(Order.Number), (cause: readonly [string, number]) => cause[1])
  )

/**
 * The report as a person reads it: the window and the rules, one row for each merged pull request, the causes ranked,
 * the share irrelevant against the 10% line, and the documents-only changes at the median and p90 against 5 minutes.
 *
 * @category formatting
 */
export const relevanceLines = (report: RelevanceReport): ReadonlyArray<string> => {
  const totals = report.totals
  const causes = rankedCauses(totals)
  return [
    `Pull requests merged from ${secondText(report.span.since)} to ${secondText(report.span.until)}: ${groupedCount(report.pulls.length)}`,
    "Billed minutes: each job's length rounded up to a whole minute, the planning job's among them; a task's share of its job's minutes is its share of the time its job's tasks ran.",
    "Not reached: a job the plan leaves out for the change; inside a reached job, a task no changed path reaches through its own inputs or a task it waits for, which ran (was not replayed). Whole tree: laws listed as reading everything, counted as reached.",
    "",
    ...alignedRows([
      [
        "Pull",
        "Class",
        "Files",
        "PR min",
        "Queue min",
        "Push min",
        "Billed",
        "Jobs not reached",
        "Tasks not reached",
        "Whole tree",
        "Irrelevant",
        "Notes"
      ],
      ...A.map(report.pulls, pullRow)
    ]),
    "",
    "Irrelevant minutes by cause",
    ...alignedRows(A.map(causes, ([name, value]) => [name, minutesCell(value)])),
    "",
    `Billed: ${groupedCount(totals.billedMinutes)} min, ${groupedCount(totals.cancelledMinutes)} of them in cancelled runs; irrelevant: ${minutesCell(totals.irrelevantMinutes)} min, ${percentCell(totals.share)} against the ${irrelevantLine * 100}% line (${againstLine({ value: totals.share, line: irrelevantLine })}). Whole tree: ${minutesCell(totals.wholeTree)} min. Planning job: ${groupedCount(totals.planningMinutes)} min of the billed, never irrelevant.`,
    setupApartText(totals),
    bySourcesText(totals),
    `Documents-only changes: ${groupedCount(report.documents.pulls)}; billed minutes from the first push to main at the median ${optionMinutesCell(report.documents.p50)} and p90 ${optionMinutesCell(report.documents.p90)}, against the ${documentsLine}-minute line at the median (${againstLine({ value: report.documents.p50, line: documentsLine })}).`,
    ...(A.isReadonlyArrayNonEmpty(report.unmappedRootFiles)
      ? [`Unmapped root files (still running everything): ${A.join(report.unmappedRootFiles, ", ")}.`]
      : [])
  ]
}

/**
 * The label on the advisory issue opened when the weekly CI relevance report exceeds its line.
 *
 * @category constants
 */
export const relevanceIssueLabel = "ci-relevance"

/**
 * The title of the weekly CI relevance issue, when one is opened.
 *
 * @category constants
 */
export const relevanceIssueTitle = "Weekly CI relevance exceeded the line"

/**
 * The UTC weekday index on which the nightly schedule evaluates the weekly CI relevance line (Monday).
 *
 * @category constants
 */
export const weeklyReportDayUtc = 1

/**
 * Whether an instant falls on the UTC weekday when the weekly CI relevance report evaluates its line.
 *
 * @category predicates
 */
export const isReportDayUtc = (at: DateTime.Utc): boolean => DateTime.getPartUtc(at, "weekDay") === weeklyReportDayUtc

/**
 * Whether a window's relevance report exceeds the 10% irrelevant share or 5-minute documents median line.
 *
 * @category predicates
 */
export const exceedsRelevanceLine = (report: RelevanceReport): boolean =>
  O.exists(report.totals.share, (share) => share > irrelevantLine) ||
  O.exists(report.documents.p50, (median) => median > documentsLine)

/** A Markdown table section listing named irrelevant minute contributors, capped at `limit`. */
const namedMinutesSection = (input: {
  readonly heading: string
  readonly column: string
  readonly items: ReadonlyArray<NamedMinutes>
  readonly limit: number
}): ReadonlyArray<string> => {
  if (!A.isReadonlyArrayNonEmpty(input.items)) return [input.heading, "", "None."]
  const shown = A.take(input.items, input.limit)
  const rest = input.items.length - shown.length
  const rows = A.map(shown, (item) => `| \`${markdownCell(item.name)}\` | ${minutesCell(item.minutes)} |`)
  return [
    input.heading,
    "",
    `| ${input.column} | Irrelevant min |`,
    "| --- | --- |",
    ...rows,
    ...(rest > 0 ? ["", `...and ${groupedCount(rest)} more.`] : [])
  ]
}

/**
 * The second reading of the share in one sentence: a job's setup is waste only when none of its tasks was relevant.
 *
 * @category formatting
 */
export const setupApartText = (totals: RelevanceTotals): string =>
  `With a job's setup counted as waste only when none of its tasks was relevant: ${percentCell(totals.shareSetupApart)} (${minutesCell(totals.irrelevantSetupApart)} min); no line is read on it.`

/**
 * The share read by the sources a task reads, in one sentence: the time of `generated:write` is needed when a source it
 * reads changed and a task that waits for it ran.
 *
 * @category formatting
 */
export const bySourcesText = (totals: RelevanceTotals): string =>
  `For information only, with \`generated:write\` counted as needed where a source it reads changed and a task that waits for it ran: ${percentCell(totals.shareBySources)} (${minutesCell(totals.irrelevantBySources)} min); no line is read on it.`

const issueHeaderLines = (input: {
  readonly report: RelevanceReport
  readonly address: O.Option<string>
  readonly rehearse: boolean
}): ReadonlyArray<string> => [
  `Pull requests merged from ${secondText(input.report.span.since)} to ${secondText(input.report.span.until)}: ${groupedCount(input.report.pulls.length)}.`,
  ...O.match(input.address, { onNone: () => [], onSome: (url) => [`Run: ${url}`] }),
  ...(input.rehearse
    ? ["Rehearsal (`rehearse_relevance=true`): line check overridden on purpose to verify the weekly issue flow."]
    : [])
]

const issueMetricLines = (report: RelevanceReport): ReadonlyArray<string> => {
  const totals = report.totals
  return [
    `- Share irrelevant: ${percentCell(totals.share)} (${minutesCell(totals.irrelevantMinutes)} / ${groupedCount(totals.billedMinutes)} billed min, ${groupedCount(totals.cancelledMinutes)} in cancelled runs) against the ${irrelevantLine * 100}% line (${againstLine({ value: totals.share, line: irrelevantLine })}).`,
    `- ${setupApartText(totals)}`,
    `- ${bySourcesText(totals)}`,
    `- Documents-only (${groupedCount(report.documents.pulls)} PRs): median ${optionMinutesCell(report.documents.p50)} min, p90 ${optionMinutesCell(report.documents.p90)} min against the ${documentsLine}-minute line (${againstLine({ value: report.documents.p50, line: documentsLine })}).`,
    `- Whole-tree laws: ${minutesCell(totals.wholeTree)} min; Planning job: ${groupedCount(totals.planningMinutes)} min.`
  ]
}

const issueCausesSection = (totals: RelevanceTotals): ReadonlyArray<string> => [
  "### Irrelevant minutes by cause",
  "",
  "| Cause | Irrelevant min |",
  "| --- | --- |",
  ...A.map(rankedCauses(totals), ([name, value]) => `| ${name} | ${minutesCell(value)} |`)
]

/**
 * The Markdown body of a weekly CI relevance issue or workflow summary, naming the window, totals, causes, and
 * offending jobs and tasks.
 *
 * @category formatting
 */
export const relevanceIssueBody = (input: {
  readonly report: RelevanceReport
  readonly address: O.Option<string>
  readonly rehearse: boolean
}): string =>
  A.join(
    [
      ...issueHeaderLines(input),
      "",
      ...issueMetricLines(input.report),
      "",
      ...issueCausesSection(input.report.totals),
      "",
      ...namedMinutesSection({
        heading: "### Jobs with irrelevant minutes",
        column: "Job",
        items: input.report.irrelevantJobs,
        limit: 15
      }),
      "",
      ...namedMinutesSection({
        heading: "### Tasks with irrelevant minutes",
        column: "Task",
        items: input.report.irrelevantTasks,
        limit: 15
      }),
      ...(A.isReadonlyArrayNonEmpty(input.report.unmappedRootFiles)
        ? ["", `Unmapped root files (still running everything): ${A.join(input.report.unmappedRootFiles, ", ")}.`]
        : []),
      "",
      "Advisory only: nothing is blocked by this issue (`goals/check-relevance`)."
    ],
    "\n"
  )

/**
 * The calls a read of kept times costs for one run: one to list its artifacts and one for each artifact asked for, and
 * past a run's first attempt two more, which tell the artifacts its latest attempt uploaded.
 *
 * @category getters
 */
export const timesCalls = (asked: { readonly attempt: number; readonly artifacts: number }): number =>
  1 + asked.artifacts + (asked.attempt > 1 ? 2 : 0)

/**
 * What the read of kept times does with its calls, as the census's plan says it: the runs not kept are read oldest
 * first while their calls fit in what is allowed, half of what remains, or the budget less the calls the jobs took.
 *
 * **Details**
 *
 * Without a budget the read refuses when the runs not kept need more than half of what remains, and reads none; with
 * one it reads the oldest that fit and leaves the rest for the next report. `reads` and `left` count runs.
 *
 * @category getters
 */
export const timesPlanOf = (input: {
  readonly calls: ReadonlyArray<number>
  readonly remaining: number
  readonly budget: O.Option<number>
  readonly spent: number
}): CallPlan => {
  const need = Num.sumAll(input.calls)
  const allowed = O.match(input.budget, {
    onNone: () => Math.floor(input.remaining / 2),
    onSome: (budget) => Num.clamp(budget - input.spent, { minimum: 0, maximum: input.remaining })
  })
  const refused = O.isNone(input.budget) && need > allowed
  const fit = A.reduce(input.calls, { reads: 0, used: 0, open: true }, (acc, calls) =>
    acc.open && acc.used + calls <= allowed
      ? { reads: acc.reads + 1, used: acc.used + calls, open: true }
      : { ...acc, open: false }
  )
  const reads = refused ? 0 : fit.reads
  return CallPlan.make({ need, allowed, reads, left: input.calls.length - reads, refused })
}

/**
 * The sentence of a refused or partial read of kept times: the calls it needs, what was allowed, and what to do.
 *
 * @category formatting
 */
export const timesPlanText = (plan: CallPlan): string =>
  plan.refused
    ? `The kept turbo times need ${groupedCount(plan.need)} calls to GitHub, more than half of what remains (${groupedCount(plan.allowed)}); nothing was downloaded. Run it again after the quota resets, or give --budget <calls> to read the oldest runs that fit and keep them for the next report.`
    : `Read and kept the turbo times of ${groupedCount(plan.reads)} of the ${groupedCount(plan.reads + plan.left)} runs not in the cache, the oldest first, within ${groupedCount(plan.allowed)} calls; ${groupedCount(plan.left)} are left for the next report. No table is printed until every run is read: part of the runs would read as the whole.`

export type Unfinished = Data.TaggedEnum<{
  readonly Listing: {}
  readonly Jobs: { readonly plan: CallPlan }
  readonly Planning: {}
  readonly Times: { readonly plan: CallPlan }
  readonly Judging: {}
}>

/**
 * Where a read of the window stopped before its report was made: `Listing` before the window was listed, `Jobs` with
 * runs whose jobs are not read, `Planning` before the jobs each change reaches were worked out, `Times` with runs whose
 * kept turbo times are not read, and `Judging` with every run read and the report not worked out.
 *
 * @category models
 */
export const Unfinished = Data.taggedEnum<Unfinished>()

/** How far a read of the window came, and how many runs are left. */
const progressText = Unfinished.$match({
  Listing: () => "The window is not listed yet, so the number of runs left is not known.",
  Jobs: ({ plan }) =>
    `Runs left whose jobs are not read: ${groupedCount(plan.left)} (read now: ${groupedCount(plan.reads)}). The kept turbo times come after them.`,
  Planning: () =>
    "Runs left whose jobs are not read: 0. The jobs each change reaches were not worked out, so the number of kept turbo times left is not known.",
  Times: ({ plan }) =>
    `Runs left whose kept turbo times are not read: ${groupedCount(plan.left)} (read now: ${groupedCount(plan.reads)}).`,
  Judging: () => "Runs left to read: 0. The report itself was not worked out."
})

/**
 * What a step of the weekly report says when it ends with no report: how many runs are left, and that no report was
 * made.
 *
 * **Example** (Runs left to read)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { CallPlan } from "./CensusQuota.schema.ts"
 * import { Unfinished, unfinishedText } from "./Relevance.rules.ts"
 *
 * const plan = CallPlan.make({ need: 40, allowed: 2000, reads: 10, left: 30, refused: false })
 * Str.includes("not read: 30")(unfinishedText(Unfinished.Jobs({ plan }))) // => true
 * ```
 *
 * @category formatting
 */
export const unfinishedText = (unfinished: Unfinished): string =>
  `The weekly relevance report is unfinished. ${progressText(unfinished)} What was read is kept, and the next step goes on from it. No table is printed until every run is read: part of the runs would read as the whole.`

/**
 * What `ci relevance` says when its budget ran out before every run was read.
 *
 * @category formatting
 */
export const pausedText: (unfinished: Unfinished) => string = Unfinished.$match({
  Listing: () => unfinishedText(Unfinished.Listing()),
  Jobs: ({ plan }) => partialText(plan),
  Planning: () => unfinishedText(Unfinished.Planning()),
  Times: ({ plan }) => timesPlanText(plan),
  Judging: () => unfinishedText(Unfinished.Judging())
})
