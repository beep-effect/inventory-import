/**
 * The plan a run of CI allocates from the partition table, the check each allocated job runs again on it, the packing
 * of short partitions by weight into each job's matrix, and the plan's lines for a person and for the workflow.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { isDocLedgerTask, lawPackage } from "../../Turbo.schema.ts"
import type { ChangeProfile, ProfileJob, ProfilePackage, SettingTouch, TaskKind } from "./CheckProfile.schema.ts"
import {
  ChangeKind,
  ChangeRead,
  ChangeTaskScope,
  LockReach,
  changeTaskScope,
  changedSettingReach,
  profileOfRead,
  savedCallersReached,
  skipsWork
} from "./CheckProfile.schema.ts"
import { CheckTier } from "./CheckTier.schema.ts"
import type { Journey, LawsShard, PartitionExtra, PartitionId, PlanEvent, RequiredName } from "./CiPartition.schema.ts"
import {
  Allocation,
  CiPlan,
  FLEET_JOB_PREFIX,
  LawSelection,
  LeftOut,
  LeftOutReason,
  MatrixJob,
  MatrixRow,
  PackageSelection,
  Partition,
  PartitionBin,
  PartitionReach,
  PartitionWork,
  PlanGap,
  StartedJob
} from "./CiPartition.schema.ts"
import { workspaceTaskReached } from "./TaskInputs.schema.ts"

const inAnyFolder = (input: { readonly dir: string; readonly folders: ReadonlyArray<string> }): boolean =>
  A.some(input.folders, (folder) => input.dir === folder || Str.startsWith(`${folder}/`)(input.dir))

const selectionTakesPackage = (pkg: ProfilePackage): ((selection: PackageSelection) => boolean) =>
  PackageSelection.match({
    All: () => true,
    Named: ({ packages: names }) => A.contains(names, pkg.name),
    Under: ({ folders, except, packages: added }) =>
      (inAnyFolder({ dir: pkg.dir, folders }) && !A.contains(except, pkg.name)) || A.contains(added, pkg.name),
    AllBut: ({ packages: excluded, folders }) =>
      !A.contains(excluded, pkg.name) && !inAnyFolder({ dir: pkg.dir, folders })
  })

/**
 * The workspaces a partition's selection takes.
 *
 * @category getters
 */
export const partitionWorkspaces = (input: {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly selection: PackageSelection
}): ReadonlyArray<ProfilePackage> => A.filter(input.packages, (pkg) => selectionTakesPackage(pkg)(input.selection))

/**
 * Tasks of workspaces a partition does not hold whose reach also keeps one of its own tasks, for the extra step that
 * task carries: the documentation site's static reference, the grid's typing and the app's kit and Result controls.
 * The static reference is read from what the `build` task wrote, so that task runs with it; the other two steps build
 * what they open themselves, and start no turbo task.
 */
const partitionExtraTargets: ReadonlyArray<{
  readonly partitionId: PartitionId
  readonly task: string
  readonly workspace: string
  readonly targetTask: string
}> = [
  { partitionId: "rest-docs", task: "build", workspace: "@inventory/docs", targetTask: "test:reference" },
  { partitionId: "slow-grid", task: "test:slow", workspace: "@inventory/app", targetTask: "transit" },
  { partitionId: "slow-grid", task: "test:slow", workspace: "@beep/repo-cli", targetTask: "test:slow" },
  { partitionId: "slow-grid", task: "test:slow", workspace: "@inventory/access-host", targetTask: "test:slow" },
  { partitionId: "rest-app", task: "test", workspace: "@beep/agent-record", targetTask: "test" },
  { partitionId: "rest-app", task: "test", workspace: "@inventory/model-app", targetTask: "test" },
  { partitionId: "rest-app", task: "test", workspace: "@inventory/patches", targetTask: "test" },
  { partitionId: "rest-app", task: "test", workspace: "@inventory/review", targetTask: "test" },
  { partitionId: "rest-app", task: "test", workspace: "@inventory/client", targetTask: "test" },
  { partitionId: "rest-app", task: "test", workspace: "@beep/vocabulary", targetTask: "test" },
  { partitionId: "rest-app", task: "test", workspace: "@inventory/catalog-contract", targetTask: "test" }
]

const extraTaskTargets = (input: {
  readonly partitionId: PartitionId
  readonly task: string
}): ReadonlyArray<{ readonly workspace: string; readonly task: string }> =>
  A.map(
    A.filter(partitionExtraTargets, (entry) => entry.partitionId === input.partitionId && entry.task === input.task),
    (entry) => ({ workspace: entry.workspace, task: entry.targetTask })
  )

const workSelection = PartitionWork.match({
  Packages: ({ selection }) => O.some(selection),
  Turbo: ({ selection }) => O.some(selection),
  Laws: () => O.none(),
  Journeys: () => O.none(),
  Started: () => O.none()
})

/** What a change reaches of one task of a partition: nothing of it, each workspace that has it, or those named. */
interface TaskReach {
  readonly task: string
  readonly kept: boolean
  readonly everyWorkspace: boolean
  readonly workspaces: ReadonlyArray<string>
}

/**
 * The workspaces an allocation's tasks run for: none, which is each of them, when a kept task is reached whole or the
 * kept tasks reach every workspace that has one of them. A workspace the change removed is not one turbo can be asked
 * for, though it still reaches what depended on it.
 */
const workspacesOf = (input: {
  readonly kept: ReadonlyArray<TaskReach>
  readonly holding: ReadonlyArray<string>
  readonly removed: ReadonlyArray<string>
}): O.Option<ReadonlyArray<string>> => {
  if (A.some(input.kept, ({ everyWorkspace }) => everyWorkspace)) return O.none()
  const reached = A.filter(
    input.holding,
    (name) => !A.contains(input.removed, name) && A.some(input.kept, ({ workspaces }) => A.contains(workspaces, name))
  )
  return reached.length === input.holding.length ? O.none() : O.some(reached)
}

const allocationForKeptTasks = (input: {
  readonly partitionId: PartitionId
  readonly allocation: Allocation
  readonly reaches: ReadonlyArray<TaskReach>
  readonly workspaces: ReadonlyArray<ProfilePackage>
  readonly removed: ReadonlyArray<string>
}): Result.Result<Allocation, LeftOut> => {
  const kept = A.filter(input.reaches, (reach) => reach.kept)
  if (!A.isReadonlyArrayNonEmpty(kept)) {
    return Result.fail(
      LeftOut.make({
        partition: input.partitionId,
        reason: LeftOutReason.cases.NotReached.make({
          sentence: `skips: no task of ${input.partitionId} declares any changed file as an input.`
        })
      })
    )
  }
  const tasks = A.map(kept, ({ task }) => task)
  const holding = A.dedupe(
    A.map(
      A.filter(input.workspaces, (pkg) => A.some(tasks, (task) => A.contains(pkg.scripts, task))),
      (pkg) => pkg.name
    )
  )
  const allKept = kept.length === input.reaches.length
  return Result.succeed(
    Allocation.make({
      partition: input.partitionId,
      why: allKept ? input.allocation.why : `runs ${A.join(tasks, ", ")}: declared task inputs read a changed file.`,
      tasks: allKept ? O.none() : O.some(tasks),
      workspaces: workspacesOf({ kept, holding, removed: input.removed })
    })
  )
}

const partitionTaskReach = (input: {
  readonly partitionId: PartitionId
  readonly selection: PackageSelection
  readonly change: ChangeRead.Read
  readonly workspaces: ReadonlyArray<ProfilePackage>
  readonly lockNames: ReadonlyArray<string>
  readonly settingKinds: ReadonlyArray<TaskKind>
  readonly settingTouches: ReadonlyArray<SettingTouch>
  readonly task: string
}): TaskReach => {
  const { partitionId, selection, change, workspaces, lockNames, settingKinds, settingTouches, task } = input
  const reaches = (target: { readonly workspace: string; readonly task: string }): boolean =>
    workspaceTaskReached({
      workspace: target.workspace,
      task: target.task,
      changedFiles: change.changedFiles,
      packages: change.packages,
      lockNames,
      specs: change.taskSpecs
    })
  const bySettings =
    O.exists(taskKindOfPartitionTask(task), (kind) => A.contains(settingKinds, kind)) ||
    selectionHitsTouchForTask({ packages: change.packages, selection, touches: settingTouches, task })
  if (bySettings) return { task, kept: true, everyWorkspace: true, workspaces: [] }
  const own = A.map(
    A.filter(workspaces, (pkg) => A.contains(pkg.scripts, task) && reaches({ workspace: pkg.name, task })),
    (pkg) => pkg.name
  )
  const byExtra = A.some(extraTaskTargets({ partitionId, task }), reaches)
  return {
    task,
    kept: byExtra || A.isReadonlyArrayNonEmpty(own),
    everyWorkspace: byExtra && task === "build",
    workspaces: own
  }
}

/** What a plan asks of its change once, for every partition: each job's profile, and what its settings reach. */
interface ChangeAnswers {
  readonly profileOf: (job: ProfileJob) => ChangeProfile
  readonly settingReach: ReturnType<typeof changedSettingReach>
}

const answersOf = (change: ChangeRead): ChangeAnswers => ({
  profileOf: profileOfRead(change),
  settingReach: ChangeRead.guards.Read(change)
    ? changedSettingReach(change)
    : { kinds: A.empty<TaskKind>(), touches: A.empty<SettingTouch>() }
})

const codeTaskPartition = (input: {
  readonly change: ChangeRead.Read
  readonly settingReach: ChangeAnswers["settingReach"]
  readonly partition: Partition
  readonly allocation: Allocation
}): Result.Result<Allocation, LeftOut> => {
  const { change, settingReach, partition, allocation } = input
  const selection = workSelection(partition.work)
  if (O.isNone(selection)) return Result.succeed(allocation)
  const workspaces = partitionWorkspaces({ packages: change.packages, selection: selection.value })
  const lockNames = LockReach.guards.Workspaces(change.lock) ? change.lock.names : A.empty<string>()
  const reaches = A.map(partitionTasks(partition), (task) =>
    partitionTaskReach({
      partitionId: partition.id,
      selection: selection.value,
      change,
      workspaces,
      lockNames,
      settingKinds: settingReach.kinds,
      settingTouches: settingReach.touches,
      task
    })
  )
  return allocationForKeptTasks({
    partitionId: partition.id,
    allocation,
    reaches,
    workspaces,
    removed: change.removed
  })
}

/** The allocation of one partition by a job's profile rule, or its leaving out with the profile's reason. */
const byProfile =
  (input: { readonly change: ChangeRead; readonly answers: ChangeAnswers; readonly partition: Partition }) =>
  (job: ProfileJob): Result.Result<Allocation, LeftOut> => {
    const profile = input.answers.profileOf(job)
    if (!skipsWork(profile)) {
      const allocation = Allocation.make({ partition: input.partition.id, why: profile.sentence })
      return ChangeKind.guards.Code(profile.change) &&
        ChangeRead.guards.Read(input.change) &&
        A.isReadonlyArrayNonEmpty(input.change.taskSpecs)
        ? codeTaskPartition({
            change: input.change,
            settingReach: input.answers.settingReach,
            partition: input.partition,
            allocation
          })
        : Result.succeed(allocation)
    }
    const reason = ChangeKind.guards.Documents(profile.change)
      ? LeftOutReason.cases.DocumentsOnly.make({ files: profile.change.files })
      : LeftOutReason.cases.NotReached.make({ sentence: profile.sentence })
    return Result.fail(LeftOut.make({ partition: input.partition.id, reason }))
  }

const partitionTaskKindMap: R.ReadonlyRecord<string, TaskKind> = {
  check: "Types",
  lint: "Lint",
  test: "Test",
  "test:second": "Test",
  "test:third": "Test",
  "test:slow": "Test",
  "test:slow:second": "Test",
  "test:live": "Test",
  build: "Build",
  prove: "Proof",
  verify: "Proof",
  fold: "Proof",
  "fold:second": "Proof",
  "mutants:sample": "Proof"
}

/**
 * The `TaskKind` of a turbo task inside a partition (`reason` has none and runs on workspace or rule reach alone).
 *
 * @category getters
 */
export const taskKindOfPartitionTask = (task: string): O.Option<TaskKind> => R.get(partitionTaskKindMap, task)

/**
 * The turbo tasks a partition runs when allocated whole, empty for laws, journeys, and started jobs.
 *
 * @category getters
 */
export const partitionTasks = (partition: Partition): ReadonlyArray<string> =>
  PartitionWork.match({
    Packages: () => CheckTier.tierTasks("ci"),
    Turbo: ({ tasks }) => tasks,
    Laws: () => A.empty<string>(),
    Journeys: () => A.empty<string>(),
    Started: () => A.empty<string>()
  })(partition.work)

const extraRequiredTask: R.ReadonlyRecord<PartitionExtra, O.Option<string>> = {
  StaticReference: O.some("build"),
  StartupCpu: O.some("build"),
  DataGrid: O.some("test:slow"),
  UiVerification: O.some("test"),
  SystemChrome: O.none(),
  Ripgrep: O.some("test:second"),
  JavaFromPin: O.some("reason")
}

/**
 * The extra steps a runner runs for a partition given its allocated tasks (all extras when `tasks` is none).
 *
 * @category getters
 */
export const partitionExtrasFor = (input: {
  readonly partition: Partition
  readonly tasks: O.Option<ReadonlyArray<string>>
}): ReadonlyArray<PartitionExtra> => {
  const workExtras = PartitionWork.match({
    Packages: ({ extras }) => extras,
    Turbo: ({ extras }) => extras,
    Journeys: ({ extras }) => extras,
    Laws: () => A.empty<PartitionExtra>(),
    Started: () => A.empty<PartitionExtra>()
  })(input.partition.work)
  return O.match(input.tasks, {
    onNone: () => workExtras,
    onSome: (selected) =>
      A.filter(workExtras, (extra) => {
        const required = extraRequiredTask[extra]
        return O.isNone(required) || A.contains(selected, required.value)
      })
  })
}

/**
 * The browser journeys a partition runs, in the table's order: none where its work is not journeys.
 *
 * @category getters
 */
export const journeysOf = (partition: Partition): ReadonlyArray<Journey> =>
  PartitionWork.guards.Journeys(partition.work) ? partition.work.journeys : A.empty<Journey>()

/** True when a partition's workspace selection holds a workspace whose task reads one of the changed settings. */
const selectionHitsTouchForTask = (input: {
  readonly packages: ReadonlyArray<ProfilePackage>
  readonly selection: PackageSelection
  readonly touches: ReadonlyArray<SettingTouch>
  readonly task: string
}): boolean => {
  const hitsWorkspace = (workspace: string): boolean =>
    PackageSelection.match({
      All: () => true,
      Named: ({ packages: names }) => A.contains(names, workspace),
      Under: () =>
        A.some(input.packages, (pkg) => pkg.name === workspace && selectionTakesPackage(pkg)(input.selection)),
      AllBut: () =>
        A.some(input.packages, (pkg) => pkg.name === workspace && selectionTakesPackage(pkg)(input.selection))
    })(input.selection)
  return A.some(
    input.touches,
    (touch) => (O.isNone(touch.task) || O.contains(touch.task, input.task)) && hitsWorkspace(touch.workspace)
  )
}

/** Allocates or leaves out a partition when only root settings files (and optionally documents) changed. */
const settingsPartition = (input: {
  readonly scope: ChangeTaskScope.SettingsOnly
  readonly change: ChangeRead.Read
  readonly partition: Partition
}): Result.Result<Allocation, LeftOut> => {
  const { scope, change, partition } = input
  const { kinds, touches, firstSetting } = scope
  const skip = (sentence: string) =>
    Result.fail(LeftOut.make({ partition: partition.id, reason: LeftOutReason.cases.NotReached.make({ sentence }) }))
  const runAll = (why: string) => Result.succeed(Allocation.make({ partition: partition.id, why }))
  if (PartitionReach.guards.Every(partition.reach)) {
    return runAll("every change runs it, root settings included")
  }
  const filterTasks = ({
    allTasks,
    selection
  }: {
    readonly allTasks: ReadonlyArray<string>
    readonly selection: PackageSelection
  }): Result.Result<Allocation, LeftOut> => {
    const kept = A.filter(
      allTasks,
      (task) =>
        O.exists(taskKindOfPartitionTask(task), (k) => A.contains(kinds, k)) ||
        selectionHitsTouchForTask({ packages: change.packages, selection, touches, task })
    )
    if (!A.isReadonlyArrayNonEmpty(kept)) {
      return skip(`skips: ${firstSetting} reaches no task in ${partition.id}.`)
    }
    const narrow = kept.length === allTasks.length ? O.none() : O.some(kept)
    return Result.succeed(
      Allocation.make({
        partition: partition.id,
        why: `runs ${A.join(kept, ", ")}: ${firstSetting} reaches it.`,
        tasks: narrow
      })
    )
  }
  return PartitionWork.match({
    Packages: ({ selection }) => filterTasks({ allTasks: CheckTier.tierTasks("ci"), selection }),
    Turbo: ({ tasks: allTasks, selection }) => filterTasks({ allTasks, selection }),
    Laws: ({ shard }) => {
      if (shard === "Documentation" || partition.id === "laws-companions")
        return skip(`skips: ${firstSetting} reaches no documentation ledger.`)
      const runs =
        A.contains(kinds, "Laws") ||
        A.contains(kinds, "Format") ||
        (partition.id === "laws-scratch" && A.contains(kinds, "Lint"))
      return runs
        ? runAll(`runs: ${firstSetting} reaches the root laws.`)
        : skip(`skips: ${firstSetting} reaches no root law in ${partition.id}.`)
    },
    Journeys: () => skip(`skips: ${firstSetting} reaches no browser journey.`),
    Started: ({ job }) =>
      job === "preview"
        ? A.contains(kinds, "Preview")
          ? runAll(`runs: ${firstSetting} reaches the preview deployment.`)
          : skip(`skips: ${firstSetting} reaches no preview deployment.`)
        : A.contains(kinds, "Fallow")
          ? runAll(`runs: ${firstSetting} reaches Fallow.`)
          : skip(`skips: ${firstSetting} reaches no Fallow check.`)
  })(partition.work)
}

/** Why a partition of the night's is left out on any other event: no change reaches it. */
const atNightAlone = LeftOutReason.cases.NotReached.make({ sentence: "skips: it starts at night alone." })

/** A partition of the night's, left out on any other event. */
const nightOnly = (partition: Partition): Result.Result<never, LeftOut> =>
  Result.fail(LeftOut.make({ partition: partition.id, reason: atNightAlone }))

/** The allocation of one partition on a selected event (`pull_request`, `merge_group`, or queue `push`). */
const onSelectedEvent =
  (input: {
    readonly event: PlanEvent
    readonly change: ChangeRead
    readonly answers: ChangeAnswers
    readonly scope: ChangeTaskScope
  }) =>
  (partition: Partition): Result.Result<Allocation, LeftOut> => {
    const { event } = input
    if (PartitionReach.guards.Night(partition.reach)) return nightOnly(partition)
    if (PartitionReach.guards.PullRequests(partition.reach) && event !== "pull_request") {
      return Result.fail(
        LeftOut.make({
          partition: partition.id,
          reason: LeftOutReason.cases.PullRequestsOnly.make({ event })
        })
      )
    }
    if (ChangeTaskScope.guards.SettingsOnly(input.scope) && ChangeRead.guards.Read(input.change)) {
      return settingsPartition({ scope: input.scope, change: input.change, partition })
    }
    const reached = byProfile({ change: input.change, answers: input.answers, partition })
    return PartitionReach.match({
      Every: (): Result.Result<Allocation, LeftOut> =>
        Result.succeed(Allocation.make({ partition: partition.id, why: "every change runs it, documents included" })),
      Profiled: ({ job }) => reached(job),
      PullRequests: ({ job }) => reached(job),
      Night: () => nightOnly(partition)
    })(partition.reach)
  }

/**
 * The allocation of one partition on an unselected run (`schedule`, `workflow_dispatch`, or non-queue `push`):
 * every one, except those that start on a pull request alone and, on a push, those that start at night alone.
 */
const onOtherEvent =
  (input: { readonly event: PlanEvent }) =>
  (partition: Partition): Result.Result<Allocation, LeftOut> => {
    const { event } = input
    if (PartitionReach.guards.PullRequests(partition.reach))
      return Result.fail(
        LeftOut.make({ partition: partition.id, reason: LeftOutReason.cases.PullRequestsOnly.make({ event }) })
      )
    if (PartitionReach.guards.Night(partition.reach) && event === "push") return nightOnly(partition)
    return Result.succeed(Allocation.make({ partition: partition.id, why: `a ${event} event runs every partition` }))
  }

/**
 * `main` as the checkout fetched it: the base of a merge group's change when the run names none.
 *
 * @category constants
 */
export const MAIN_BASE = "origin/main"

/**
 * The commit a run's change is read against when its event names none: the base the step gives, except for a merge
 * group, whose base is `main` (`MAIN_BASE`).
 *
 * **Details**
 *
 * GitHub names each merge group's base (`GROUP_BASE`), and `ci plan` reads the change against that: the group ahead in
 * the queue, or `main` when none is ahead. The group ahead checks what it brought, and no group lands before the ones
 * ahead of it. Without a named base the step's `HEAD^1` says nothing of which it is, so `main` is read, which holds
 * both groups' changes.
 *
 * **Example** (The base of an event that names none)
 *
 * ```ts
 * import { planBase } from "./CiPlan.rules.ts"
 *
 * planBase({ event: "merge_group", given: "HEAD^1" }) // => "origin/main"
 * planBase({ event: "pull_request", given: "HEAD^1" }) // => "HEAD^1"
 * ```
 *
 * @category getters
 */
export const planBase = (input: { readonly event: PlanEvent; readonly given: string }): string =>
  input.event === "merge_group" ? MAIN_BASE : input.given

const eventSelectsByProfile = (input: { readonly event: PlanEvent; readonly selectPush?: boolean }): boolean =>
  input.event === "pull_request" ||
  input.event === "merge_group" ||
  (input.event === "push" && input.selectPush === true)

/**
 * The plan of one run: a pull request, merge group, or queue-pushed `main` run (`selectPush: true`) allocates each
 * partition its change reaches by the partition's profile rule and declared task inputs, leaving out the rest with the
 * reason; the nightly run (`schedule`, or `workflow_dispatch` when asked for again) allocates every partition but the pull
 * request's own whatever the change, and a non-queue push the same but the night's own.
 *
 * @category getters
 */
export const planFor = (input: {
  readonly event: PlanEvent
  readonly change: ChangeRead
  readonly table: ReadonlyArray<Partition>
  readonly selectPush?: boolean
}): CiPlan => {
  const { event, change, table, selectPush } = input
  const selects = eventSelectsByProfile(selectPush === undefined ? { event } : { event, selectPush })
  const scope = selects ? changeTaskScope(change) : ChangeTaskScope.cases.All.make({})
  const entries: ReadonlyArray<Result.Result<Allocation, LeftOut>> = selects
    ? A.map(table, onSelectedEvent({ event, change, scope, answers: answersOf(change) }))
    : A.map(table, onOtherEvent({ event }))
  const allocated = A.flatMap(entries, (entry) => entry.pipe(Result.getSuccess, O.toArray))
  const leftOut = A.flatMap(entries, (entry) => entry.pipe(Result.getFailure, O.toArray))
  return CiPlan.make({ event, allocated, leftOut })
}

/** The partitions a plan allocates, by id. */
const held = (plan: CiPlan): ReadonlyArray<PartitionId> => A.map(plan.allocated, (entry) => entry.partition)

/** The workspaces one allocation of a partition runs for and another does not. */
const workspacesMissing = (input: { readonly want: Allocation; readonly have: Allocation }): ReadonlyArray<PlanGap> => {
  const { want, have } = input
  const gap = (workspace: O.Option<string>): PlanGap =>
    PlanGap.cases.LeftOutWorkspace.make({ partition: want.partition, workspace })
  return O.match(have.workspaces, {
    onNone: () => [],
    onSome: (held) =>
      O.match(want.workspaces, {
        onNone: () => [gap(O.none())],
        onSome: (wanted) =>
          A.map(
            A.filter(wanted, (name) => !A.contains(held, name)),
            (name) => gap(O.some(name))
          )
      })
  })
}

/**
 * The check an allocated job runs before its work: the plan it derived again from its own event and change (`derived`),
 * compared with the plan it was given (`plan`). A gap is the asking partition missing from the given plan, a partition the plan
 * derived again allocates and the given one does not, or a task or a workspace the derived plan requires inside an
 * allocated partition that the given plan left out. None when the plan holds.
 *
 * @category getters
 */
export const leftOut = (input: {
  readonly plan: CiPlan
  readonly derived: CiPlan
  readonly partition: PartitionId
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<PlanGap> => {
  const given = held(input.plan)
  const derived = held(input.derived)
  const missing = A.contains(given, input.partition)
    ? A.empty<PlanGap>()
    : A.of<PlanGap>(PlanGap.cases.NotHeld.make({ partition: input.partition }))
  const withWork = A.map(
    A.filter(derived, (id) => !A.contains(given, id)),
    (partition): PlanGap => PlanGap.cases.LeftOutWithWork.make({ partition })
  )
  const tasksOf = (alloc: Allocation): O.Option<ReadonlyArray<string>> =>
    O.orElse(alloc.tasks, () => partitionIn(input.table)(alloc.partition).pipe(O.map(partitionTasks)))
  const tasksMissing = (pair: { readonly want: Allocation; readonly have: Allocation }): ReadonlyArray<PlanGap> =>
    O.match(O.all({ wantTasks: tasksOf(pair.want), haveTasks: tasksOf(pair.have) }), {
      onNone: () => A.empty<PlanGap>(),
      onSome: ({ wantTasks, haveTasks }) =>
        A.map(
          A.filter(wantTasks, (task) => !A.contains(haveTasks, task)),
          (task) => PlanGap.cases.LeftOutTask.make({ partition: pair.want.partition, task })
        )
    })
  const narrower = A.flatMap(input.derived.allocated, (want): ReadonlyArray<PlanGap> =>
    O.match(
      A.findFirst(input.plan.allocated, (have) => have.partition === want.partition),
      {
        onNone: () => A.empty<PlanGap>(),
        onSome: (have) => [...tasksMissing({ want, have }), ...workspacesMissing({ want, have })]
      }
    )
  )
  return [...missing, ...withWork, ...narrower]
}

const heaviestFirst = Order.mapInput(Order.flip(Order.Number), (partition: Partition) => partition.weight)

/** One partition in a bin of its own. */
const binOf = (partition: Partition): PartitionBin =>
  PartitionBin.make({ partitions: [partition.id], weight: partition.weight })

/** A bin with one more partition in it. */
const added = (partition: Partition) => (bin: PartitionBin) =>
  PartitionBin.make({ partitions: A.append(bin.partitions, partition.id), weight: bin.weight + partition.weight })

const lightestFirst = Order.mapInput(Order.Number, (bin: PartitionBin) => bin.weight)

/** The bins with a partition placed in the lightest that has room for it, or in a new one. */
const placed =
  (fits: (bin: PartitionBin) => boolean) => (partition: Partition) => (bins: ReadonlyArray<PartitionBin>) => {
    const withRoom = A.filter(bins, (bin) => fits(added(partition)(bin)))
    if (!A.isReadonlyArrayNonEmpty(withRoom)) return A.append(bins, binOf(partition))
    const lightest = A.min(withRoom, lightestFirst)
    return A.map(bins, (bin) => (bin === lightest ? added(partition)(bin) : bin))
  }

/**
 * Packs partitions onto runners by weight, heaviest first: each goes into the lightest bin whose weight it keeps at or
 * under the ceiling, in seconds, or opens a new one. A run lasts as long as its fullest runner, so the bins are kept
 * even rather than filled one after another. A partition with a recorded reason to run alone, or
 * heavier than the ceiling by itself, is a bin of its own; the bins that run alone come after the packed ones, in the
 * order they were given. With `allows`, a bin is filled no further than that lets it be.
 *
 * @category constructors
 */
export const packByWeight = (input: {
  readonly partitions: ReadonlyArray<Partition>
  readonly ceiling: number
  readonly allows?: (bin: PartitionBin) => boolean
}): ReadonlyArray<PartitionBin> => {
  const { ceiling, allows = () => true } = input
  const fits = (bin: PartitionBin) => bin.weight <= ceiling && allows(bin)
  const shared = A.sort(
    A.filter(input.partitions, (partition) => O.isNone(partition.alone)),
    heaviestFirst
  )
  const packed = A.reduce(shared, A.empty<PartitionBin>(), (bins, partition) => placed(fits)(partition)(bins))
  const alone = A.map(
    A.filter(input.partitions, (partition) => O.isSome(partition.alone)),
    binOf
  )
  return A.appendAll(packed, alone)
}

/** A partition of the table by id. */
const partitionIn = (table: ReadonlyArray<Partition>) => (id: PartitionId) =>
  A.findFirst(table, (partition) => partition.id === id)

/** A partition's name, or its id where the table does not hold it. */
const nameIn = (table: ReadonlyArray<Partition>) => (id: PartitionId) =>
  O.match(partitionIn(table)(id), { onNone: () => id, onSome: (partition) => partition.name })

/** What an allocation runs of its partition, as a person reads it: nothing to say when it runs all of it. */
const narrowedTo = (entry: Allocation): string =>
  O.exists(entry.workspaces, A.isReadonlyArrayEmpty)
    ? "its steps beside turbo alone"
    : A.join(
        A.getSomes([
          O.map(entry.tasks, (tasks) => `tasks: ${A.join(tasks, ", ")}`),
          O.map(entry.workspaces, (names) => `workspaces: ${A.join(names, ", ")}`)
        ]),
        "; "
      )

/**
 * The plan as a person reads it: a heading with the event and the count, each partition it allocates with its job's
 * name, required name, weight and reason, and each it leaves out with its reason.
 *
 * @category formatting
 */
export const planLines = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<string> => {
  const { plan, table } = input
  const total = plan.allocated.length + plan.leftOut.length
  const runs = A.map(plan.allocated, (entry) => {
    const note = Str.isEmpty(narrowedTo(entry)) ? "" : ` [${narrowedTo(entry)}]`
    return O.match(partitionIn(table)(entry.partition), {
      onNone: () => `  runs      ${entry.partition}: ${entry.why}${note}`,
      onSome: (partition) =>
        `  runs      ${partition.name} [${partition.id}, ${partition.required}, ${partition.weight} s]: ${entry.why}${note}`
    })
  })
  const skips = A.map(
    plan.leftOut,
    (entry) =>
      `  left out  ${nameIn(table)(entry.partition)} [${entry.partition}]: ${LeftOutReason.leftOutSentence(entry.reason)}`
  )
  return [`ci plan (${plan.event}): ${plan.allocated.length} of ${total} partitions allocated`, ...runs, ...skips]
}

/**
 * The partitions a plan allocates that answer to one required name, by id, in the table's order.
 *
 * @category getters
 */
export const allocatedFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly required: RequiredName
}): ReadonlyArray<PartitionId> =>
  A.filter(held(input.plan), (id) =>
    O.exists(partitionIn(input.table)(id), (partition) => partition.required === input.required)
  )

/** The job each required name's partitions run in, the root laws' halves apart. */
const jobOfRequired: R.ReadonlyRecord<RequiredName, MatrixJob> = {
  Check: "parts",
  Proofs: "model",
  Neither: "reason"
}

/**
 * The job of `ci.yml` whose matrix holds a partition: none for a started job, which runs its own steps; the root laws'
 * halves in `laws`, which alone reads the workflow runs; every other partition by the required name it answers to,
 * "Check, test and build" in `parts`, "Proofs and search of the model" in `model`, no other name in `reason`.
 *
 * @category getters
 */
export const jobOf = (partition: Partition): O.Option<MatrixJob> => {
  if (PartitionWork.guards.Started(partition.work)) return O.none()
  return O.some(PartitionWork.guards.Laws(partition.work) ? "laws" : jobOfRequired[partition.required])
}

/**
 * The started job a partition is, none for a partition a matrix holds.
 *
 * @category getters
 */
export const startedOf = (partition: Partition): O.Option<StartedJob> =>
  PartitionWork.guards.Started(partition.work) ? O.some(partition.work.job) : O.none()

/**
 * The started jobs a plan allocates, in the table's order: each starts when it is listed, and is left out otherwise.
 *
 * @category getters
 */
export const startedFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<StartedJob> =>
  A.flatMap(held(input.plan), (id) => partitionIn(input.table)(id).pipe(O.flatMap(startedOf), O.toArray))

/** The partitions of the table a plan allocates to one job, in the table's order. */
const allocatedTo = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly job: MatrixJob
}): ReadonlyArray<Partition> =>
  A.flatMap(held(input.plan), (id) =>
    partitionIn(input.table)(id).pipe(
      O.filter((partition) => O.contains(jobOf(partition), input.job)),
      O.toArray
    )
  )

/** The name of a row, as the checks list has it: its partitions' names joined, which every reader of a run splits. */
const rowName = (input: { readonly table: ReadonlyArray<Partition>; readonly ids: ReadonlyArray<PartitionId> }) =>
  A.join(A.map(input.ids, nameIn(input.table)), " + ")

/**
 * The longest name a row of stored results may have, the prefix GitHub puts before it included. The readers of a run
 * split a name back into its checks, so a name that was cut short would lose the checks at its end.
 */
const longestRowName = 255

/**
 * The partitions whose every result was found in the shared cache, and the ceiling they are packed under, in seconds of
 * `replay`.
 *
 * @category models
 */
export interface StoredResults {
  readonly held: ReadonlyArray<PartitionId>
  readonly ceiling: number
}

const nothingStored: StoredResults = { held: [], ceiling: 0 }

/** A partition as it weighs where it only fetches results, free of its reason to run alone. None for one that does not. */
const fetching =
  (held: ReadonlyArray<PartitionId>) =>
  (partition: Partition): O.Option<Partition> =>
    partition.replay.pipe(
      O.filter(() => A.contains(held, partition.id)),
      O.map((weight) => Partition.make(Struct.assign(partition, { weight, alone: O.none() })))
    )

/**
 * The runners of one job: `packByWeight`'s, unless some partitions only fetch stored results and packing those by what
 * is left of their work takes fewer. A partition with work keeps the runner it has on any other run, less those that only
 * fetch. A reason to run alone does not keep such a partition apart: a runner works its
 * partitions one after another, each at its own width.
 */
const binsOf = (input: {
  readonly partitions: ReadonlyArray<Partition>
  readonly ceiling: number
  readonly stored: StoredResults
}): ReadonlyArray<PartitionBin> => {
  const { partitions, ceiling, stored } = input
  const usual = packByWeight({ partitions, ceiling })
  const fetched = fetching(stored.held)
  const working = A.filter(partitions, (partition) => O.isNone(fetched(partition)))
  const usualLessFetched = A.flatMap(usual, (bin) => {
    const [first, ...others] = A.flatMap(bin.partitions, (id) => A.filter(working, (partition) => partition.id === id))
    return first === undefined
      ? A.empty<PartitionBin>()
      : [A.reduce(others, binOf(first), (kept, partition) => added(partition)(kept))]
  })
  const shared = [
    ...usualLessFetched,
    ...packByWeight({
      partitions: A.getSomes(A.map(partitions, fetched)),
      ceiling: stored.ceiling,
      allows: (bin) =>
        Str.length(`${FLEET_JOB_PREFIX}${rowName({ table: partitions, ids: bin.partitions })}`) <= longestRowName
    })
  ]
  return shared.length < usual.length ? shared : usual
}

/** The longest a job may be given, in minutes: GitHub's own limit for a hosted runner. */
const longestTimeout = 360

/** The artifact a bin's turbo times are kept under: its one partition's that keeps times, or one named by them all. */
const timesOf = (bin: ReadonlyArray<Partition>): string => {
  const kept = A.flatMap(bin, (partition) => O.toArray(partition.runner.times))
  return kept.length === 1 && A.isReadonlyArrayNonEmpty(kept)
    ? A.headNonEmpty(kept)
    : `turbo-runs-${A.join(
        A.map(bin, (partition) => partition.id),
        "-"
      )}`
}

/**
 * The rows of one job's matrix: the partitions the plan allocates to it, packed onto runners by weight up to the
 * ceiling (`packByWeight`), a row a runner. A row of one partition carries its name, timeout and artifact as the job
 * had them; a row of several names them all, joined by " + ", and adds their timeouts, up to `longestTimeout`.
 *
 * **Details**
 *
 * The partitions `stored` names only fetch results, so they are packed apart from the others, by `replay` and whatever
 * their reason to run alone. Such a row still has its partitions' timeouts added: a result lost before the runner asks
 * for it is made again there.
 *
 * @category getters
 */
export const matrixFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly job: MatrixJob
  readonly ceiling: number
  readonly stored?: StoredResults
}): ReadonlyArray<MatrixRow> => {
  const { stored = nothingStored } = input
  const bins = binsOf({ partitions: allocatedTo(input), ceiling: input.ceiling, stored })
  const tasksForId = (id: PartitionId): O.Option<ReadonlyArray<string>> =>
    O.flatMap(
      A.findFirst(input.plan.allocated, (entry) => entry.partition === id),
      (entry) => entry.tasks
    )
  return A.map(bins, (bin) => {
    const members = A.flatMap(bin.partitions, (id) => O.toArray(partitionIn(input.table)(id)))
    const extras = A.dedupe(
      A.flatMap(members, (partition) => partitionExtrasFor({ partition, tasks: tasksForId(partition.id) }))
    )
    const webTasksList = O.match(tasksForId("web"), {
      onNone: () => ["check", "lint", "test"] as const,
      onSome: (tasks) => (A.isReadonlyArrayNonEmpty(tasks) ? tasks : (["check", "lint", "test"] as const))
    })
    const webTasks = A.join(webTasksList, " ")
    return MatrixRow.make({
      partitions: bin.partitions,
      name: rowName({ table: input.table, ids: bin.partitions }),
      timeoutMinutes: Math.min(
        longestTimeout,
        A.reduce(members, 0, (total, partition) => total + partition.runner.timeoutMinutes)
      ),
      times: timesOf(members),
      extras,
      journeys: A.flatMap(members, journeysOf),
      rootLaws: A.some(members, ({ work }) => PartitionWork.guards.Laws(work) && work.shard === "Root"),
      webTasks: Str.isNonEmpty(webTasks) ? webTasks : "check lint test"
    })
  })
}

/** The partitions a run could have started and did not. The night's own say nothing of what another event left out. */
const leftOutOf = (plan: CiPlan): ReadonlyArray<LeftOut> =>
  A.filter(
    plan.leftOut,
    ({ reason }) => !(LeftOutReason.guards.NotReached(reason) && reason.sentence === atNightAlone.sentence)
  )

/**
 * Whether the change was documents only, by why the plan left out what it did. What starts on a pull request alone is
 * left out of a merge group and a push for that, whatever changed, and says nothing here.
 */
const leftOutForDocuments = (plan: CiPlan): boolean => {
  const left = A.filter(leftOutOf(plan), ({ reason }) => !LeftOutReason.guards.PullRequestsOnly(reason))
  return A.isReadonlyArrayNonEmpty(left) && A.every(left, (entry) => LeftOutReason.guards.DocumentsOnly(entry.reason))
}

/**
 * Whether the `plan` job runs the first-stage laws itself on this run, and no other job starts.
 *
 * **Details**
 *
 * True for a change of documents only, on a pull request, in a merge group and on a queue push: the change was read,
 * something was left out, and every left-out partition but the night's and the pull request's own is `DocumentsOnly`.
 * For any other change, on any other push and at night, the `laws` matrix runs instead.
 *
 * @category predicates
 */
export const runsLawsInPlan = (input: { readonly plan: CiPlan; readonly change: ChangeRead }): boolean =>
  ChangeRead.guards.Read(input.change) && leftOutForDocuments(input.plan)

/**
 * Whether a run needs the saved-caller suites, and whether the plan job settles domain verification, so that its own job
 * does not start.
 *
 * **Details**
 *
 * A merge group runs both caller suites unless its change is documents only; a pull request runs them when its change
 * reaches the app or could not be read. The plan job settles domain verification for a readable change of documents
 * only: a pull request checks the affected domains there, and a merge group and a queue push leave them out.
 *
 * @category getters
 */
export const verificationSelection = (input: { readonly plan: CiPlan; readonly change: ChangeRead }) => {
  const documentsOnly = runsLawsInPlan(input)
  const savedCallers =
    (input.plan.event === "merge_group" && !documentsOnly) ||
    (input.plan.event === "pull_request" && savedCallersReached(input.change))
  return { savedCallers, inline: documentsOnly && !savedCallers }
}

/**
 * The jobs of `ci.yml` a plan gives work, in the order `MatrixJob` lists them: a job it gives none is skipped by the
 * plan, and the required name that waits for it passes that skip. When `lawsInPlan` is true, the `plan` job itself
 * runs the first-stage laws before any heavy job starts, so the separate `laws` matrix job is left out.
 *
 * @category getters
 */
export const jobsFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly lawsInPlan: boolean
}): ReadonlyArray<MatrixJob> =>
  A.filter(
    MatrixJob.literals,
    (job) =>
      !(input.lawsInPlan && job === "laws") &&
      A.isReadonlyArrayNonEmpty(allocatedTo({ plan: input.plan, table: input.table, job }))
  )

/**
 * What the plan left out of one required name's work, in words: each partition's name and the reason, or "nothing"
 * where it left out none. The required name's job prints it beside the results it waited for.
 *
 * @category formatting
 */
export const skippedFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly required: RequiredName
}): string => {
  const skipped = A.filter(input.plan.leftOut, (entry) =>
    O.exists(partitionIn(input.table)(entry.partition), (partition) => partition.required === input.required)
  )
  return A.isReadonlyArrayNonEmpty(skipped)
    ? A.join(
        A.map(
          skipped,
          (entry) => `${nameIn(input.table)(entry.partition)} (${LeftOutReason.leftOutSentence(entry.reason)})`
        ),
        "; "
      )
    : "nothing"
}

const folderFilter = (folder: string): string => `./${folder}/**`

/**
 * The turbo filters of the workspaces a plan names, one `--filter=<name>` each.
 *
 * @category formatting
 */
export const workspaceFilters = (names: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.map(names, (name) => `--filter=${name}`)

/**
 * The turbo filters of a selection of workspaces: none for every workspace, `--filter=<name>` for each named one and
 * `--filter=!<name>` for each left out, as words handed to turbo with no shell between.
 *
 * @category formatting
 */
export const packageFilters: (selection: PackageSelection) => ReadonlyArray<string> = PackageSelection.match({
  All: (): ReadonlyArray<string> => [],
  Named: ({ packages }): ReadonlyArray<string> => workspaceFilters(packages),
  Under: ({ folders, except, packages: added }): ReadonlyArray<string> => [
    ...A.map(folders, (folder) => `--filter=${folderFilter(folder)}`),
    ...A.map(except, (name) => `--filter=!${name}`),
    ...workspaceFilters(added)
  ],
  AllBut: ({ packages, folders }): ReadonlyArray<string> => [
    ...A.map(packages, (name) => `--filter=!${name}`),
    ...A.map(folders, (folder) => `--filter=!${folderFilter(folder)}`)
  ]
})

/**
 * The partition of the table by id, none where the table does not hold it.
 *
 * @category getters
 */
export const partitionOf = (input: {
  readonly table: ReadonlyArray<Partition>
  readonly partition: PartitionId
}): O.Option<Partition> => partitionIn(input.table)(input.partition)

/**
 * The workspaces a partition's turbo run takes, none where its work is not a turbo run (the laws, the journeys).
 *
 * @category getters
 */
export const selectionOf = (partition: Partition): O.Option<PackageSelection> =>
  PartitionWork.guards.Packages(partition.work) || PartitionWork.guards.Turbo(partition.work)
    ? O.some(partition.work.selection)
    : O.none()

/**
 * Whether a plan allocates a partition.
 *
 * @category predicates
 */
export const allocates = (input: { readonly plan: CiPlan; readonly partition: PartitionId }): boolean =>
  A.contains(held(input.plan), input.partition)

/**
 * Whether a plan left a partition out because the change is documents only.
 *
 * @category predicates
 */
export const documentsOnlyFor = (input: { readonly plan: CiPlan; readonly partition: PartitionId }): boolean =>
  A.some(
    input.plan.leftOut,
    (entry) => entry.partition === input.partition && LeftOutReason.guards.DocumentsOnly(entry.reason)
  )

/**
 * The laws a partition names: none where it takes the rest of its half or runs no laws.
 *
 * @category getters
 */
export const lawNamesOf = (partition: Partition): ReadonlyArray<string> =>
  PartitionWork.guards.Laws(partition.work) && LawSelection.guards.Named(partition.work.laws)
    ? partition.work.laws.laws
    : A.empty<string>()

/** The laws the partitions of one half name, but the one partition given. */
const namedLaws = (input: {
  readonly table: ReadonlyArray<Partition>
  readonly shard: LawsShard
  readonly except: PartitionId
}): ReadonlyArray<string> =>
  A.flatMap(input.table, (partition) =>
    PartitionWork.guards.Laws(partition.work) && partition.work.shard === input.shard && partition.id !== input.except
      ? lawNamesOf(partition)
      : A.empty<string>()
  )

/**
 * The laws a partition runs, among the laws turbo runs for the check (`lawTasks`): none where its work is not laws;
 * the laws of its half it names; or, where it takes the rest, every law of its half no other partition of the table
 * names. A name that is not a law of its half is passed over here and refused by the partition table's law.
 *
 * @category getters
 */
export const lawsHeldBy = (input: {
  readonly table: ReadonlyArray<Partition>
  readonly laws: ReadonlyArray<string>
  readonly partition: Partition
}): ReadonlyArray<string> => {
  const { table, laws, partition } = input
  if (!PartitionWork.guards.Laws(partition.work)) return A.empty<string>()
  const shard = partition.work.shard
  const ofHalf = A.filter(laws, (law) => isDocLedgerTask(law) === (shard === "Documentation"))
  return LawSelection.match({
    Named: ({ laws: names }): ReadonlyArray<string> => A.filter(ofHalf, (law) => A.contains(names, law)),
    Rest: (): ReadonlyArray<string> => {
      const named = namedLaws({ table, shard, except: partition.id })
      return A.filter(ofHalf, (law) => !A.contains(named, law))
    }
  })(partition.work.laws)
}

/**
 * The tightest width of the selected partitions contributing laws to one turbo invocation.
 * A separate lane (for example, the long ledger checks) keeps its own budget.
 *
 * @category getters
 */
export const lawWidth = (input: {
  readonly table: ReadonlyArray<Partition>
  readonly parts: ReadonlyArray<PartitionId>
  readonly laws: ReadonlyArray<string>
}): O.Option<number> => {
  const widths = A.getSomes(
    A.map(input.table, (partition) =>
      A.contains(input.parts, partition.id) &&
      A.isReadonlyArrayNonEmpty(lawsHeldBy({ table: input.table, laws: input.laws, partition }))
        ? partition.runner.concurrency
        : O.none()
    )
  )
  return A.isReadonlyArrayNonEmpty(widths) ? O.some(A.min(widths, Order.Number)) : O.none()
}

/**
 * Schema operations keeps the TypeScript program for the whole scan. Let every other selected law finish
 * before it starts, both on the schema runner and when the first stage combines partitions.
 *
 * @category getters
 */
export const lawPhases = (laws: ReadonlyArray<string>): ReadonlyArray<ReadonlyArray<string>> => {
  const schema = `${lawPackage}#schema-operations:check`
  return laws.length > 1 && A.contains(laws, schema) ? [A.filter(laws, (law) => law !== schema), [schema]] : [laws]
}

/**
 * The first stage of a plan for one half of the laws: the law partitions of that half the plan allocates, in the
 * table's order. It is what a change is checked with before any heavy job: the laws it touches, each replayed by turbo
 * while the files it reads are unchanged. The local commands run it, and every other partition stays CI's.
 *
 * @category getters
 */
export const firstStage = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly shard: LawsShard
}): ReadonlyArray<PartitionId> =>
  A.flatMap(input.table, (partition) =>
    PartitionWork.guards.Laws(partition.work) &&
    partition.work.shard === input.shard &&
    allocates({ plan: input.plan, partition: partition.id })
      ? A.of(partition.id)
      : A.empty<PartitionId>()
  )

/**
 * Formats a list of law partition ids as `--part <id>` flags for `check laws`, or empty when none are allocated.
 *
 * @category formatting
 */
export const lawPartFlags = (parts: ReadonlyArray<PartitionId>): string =>
  A.join(
    A.map(parts, (part) => `--part ${part}`),
    " "
  )

/**
 * The label prefixes managed by CI plan marks (`lane:` and `skipped:`). Human workflow labels outside these prefixes
 * are never touched.
 *
 * @category constants
 */
// literal-case: GitHub label prefixes for computed CI plan marks
export const markPrefixes: ReadonlyArray<string> = ["lane:", "skipped:"]

/**
 * Whether a GitHub label is a computed CI plan mark managed by `ci plan`.
 *
 * @category predicates
 */
export const isPlanMarkLabel = (label: string): boolean =>
  A.some(markPrefixes, (prefix) => Str.startsWith(prefix)(label))

const skippedMarksOf = (input: {
  readonly hasParts: boolean
  readonly hasModel: boolean
  readonly hasReason: boolean
  readonly hasPreview: boolean
  readonly hasFallow: boolean
}): ReadonlyArray<string> => {
  // literal-case: GitHub label names for skipped CI job groups
  const entries: ReadonlyArray<readonly [boolean, string]> = [
    [input.hasParts, "skipped:parts"],
    [input.hasModel, "skipped:model"],
    [input.hasReason, "skipped:reason"],
    [input.hasPreview, "skipped:preview"],
    [input.hasFallow, "skipped:fallow"]
  ]
  return A.flatMap(entries, ([present, label]) => (present ? A.empty<string>() : A.of(label)))
}

const laneOf = (input: { readonly plan: CiPlan; readonly anyHeavy: boolean }): string => {
  // literal-case: GitHub label names for computed CI plan marks
  if (A.isReadonlyArrayEmpty(leftOutOf(input.plan))) return "lane:full"
  return !input.anyHeavy && leftOutForDocuments(input.plan) ? "lane:documents" : "lane:selected"
}

/**
 * The computed pull request marks derived from a plan: one `lane:*` label (`lane:documents`, `lane:selected`, or
 * `lane:full`) plus one `skipped:*` label for each major job group the plan leaves out. Advisory only; no gate reads
 * labels.
 *
 * @category getters
 */
export const planMarks = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<string> => {
  const { plan, table } = input
  const hasParts = A.isReadonlyArrayNonEmpty(allocatedTo({ plan, table, job: "parts" }))
  const hasModel = A.isReadonlyArrayNonEmpty(allocatedTo({ plan, table, job: "model" }))
  const hasReason = A.isReadonlyArrayNonEmpty(allocatedTo({ plan, table, job: "reason" }))
  const started = startedFor({ plan, table })
  const hasPreview = A.contains(started, "preview")
  const hasFallow = A.contains(started, "audit")
  const anyHeavy = hasParts || hasModel || hasReason || hasPreview || hasFallow
  return [laneOf({ plan, anyHeavy }), ...skippedMarksOf({ hasParts, hasModel, hasReason, hasPreview, hasFallow })]
}

/**
 * The label additions and removals needed to sync a pull request's managed CI plan marks (`lane:*`, `skipped:*`)
 * without touching any other label.
 *
 * @category getters
 */
export const markLabelDiff = (input: {
  readonly current: ReadonlyArray<string>
  readonly desired: ReadonlyArray<string>
}): { readonly toAdd: ReadonlyArray<string>; readonly toRemove: ReadonlyArray<string> } => ({
  toAdd: A.filter(input.desired, (label) => !A.contains(input.current, label)),
  toRemove: A.filter(input.current, (label) => isPlanMarkLabel(label) && !A.contains(input.desired, label))
})

const escapeCell = (text: string): string => Str.replaceAll("|", "\\|")(text)

const stageOf = (input: { readonly lawsInPlan: boolean; readonly partition: Partition }): string =>
  PartitionWork.guards.Laws(input.partition.work) && input.lawsInPlan
    ? "plan (first stage)"
    : O.getOrElse(jobOf(input.partition), () => O.getOrElse(startedOf(input.partition), () => "plan"))

/**
 * The plan formatted as Markdown for `GITHUB_STEP_SUMMARY`, including its computed marks, allocated partitions (with
 * their stage or job), and left-out partitions with reasons.
 *
 * @category formatting
 */
export const planSummaryMarkdown = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly lawsInPlan: boolean
}): string => {
  const { plan, table, lawsInPlan } = input
  const total = plan.allocated.length + plan.leftOut.length
  const marks = A.join(
    A.map(planMarks({ plan, table }), (mark) => `\`${mark}\``),
    ", "
  )
  const allocatedRows = A.map(plan.allocated, (entry) => {
    const note = Str.isEmpty(narrowedTo(entry)) ? "" : ` (${narrowedTo(entry)})`
    return O.match(partitionIn(table)(entry.partition), {
      onNone: () => `| ${escapeCell(entry.partition)} | - | - | ${escapeCell(`${entry.why}${note}`)} |`,
      onSome: (partition) =>
        `| ${escapeCell(partition.name)} (\`${partition.id}\`) | ${escapeCell(stageOf({ lawsInPlan, partition }))} | ${partition.required} | ${escapeCell(`${entry.why}${note}`)} |`
    })
  })
  const leftOutSection = A.isReadonlyArrayEmpty(plan.leftOut)
    ? []
    : [
        "",
        "### Left out",
        "",
        "| Partition | Reason |",
        "| --- | --- |",
        ...A.map(
          plan.leftOut,
          (entry) =>
            `| ${escapeCell(nameIn(table)(entry.partition))} (\`${entry.partition}\`) | ${escapeCell(LeftOutReason.leftOutSentence(entry.reason))} |`
        )
      ]
  return `${A.join(
    [
      `## CI Plan (\`${plan.event}\`): ${plan.allocated.length} of ${total} partitions allocated`,
      "",
      `Marks: ${marks}`,
      "",
      "### Allocated",
      "",
      "| Partition | Job / Stage | Required | Why |",
      "| --- | --- | --- | --- |",
      ...allocatedRows,
      ...leftOutSection
    ],
    "\n"
  )}\n`
}
