/**
 * The plan a run of CI allocates from the partition table, the check each allocated job runs again on it, the packing
 * of short partitions by weight into each job's matrix, and the plan's lines for a person and for the workflow.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { isDocLedgerTask } from "../../Turbo.schema.ts"
import type { ProfileJob } from "./CheckProfile.schema.ts"
import { ChangeKind, ChangeRead, profileOfRead, skipsWork } from "./CheckProfile.schema.ts"
import type { LawsShard, Partition, PartitionId, PlanEvent, RequiredName } from "./CiPartition.schema.ts"
import {
  Allocation,
  CiPlan,
  LawSelection,
  LeftOut,
  LeftOutReason,
  MatrixJob,
  MatrixRow,
  PackageSelection,
  PartitionBin,
  PartitionReach,
  PartitionWork,
  PlanGap,
  StartedJob
} from "./CiPartition.schema.ts"

/** The allocation of one partition by a job's profile rule, or its leaving out with the profile's reason. */
const byProfile =
  (input: { readonly change: ChangeRead; readonly partition: Partition }) =>
  (job: ProfileJob): Result.Result<Allocation, LeftOut> => {
    const profile = profileOfRead(job)(input.change)
    if (!skipsWork(profile))
      return Result.succeed(Allocation.make({ partition: input.partition.id, why: profile.sentence }))
    const reason = ChangeKind.guards.Documents(profile.change)
      ? LeftOutReason.cases.DocumentsOnly.make({ files: profile.change.files })
      : LeftOutReason.cases.NotReached.make({ sentence: profile.sentence })
    return Result.fail(LeftOut.make({ partition: input.partition.id, reason }))
  }

/** The allocation of one partition on a pull request, or its leaving out, by its profile rule. */
const onPullRequest =
  (change: ChangeRead) =>
  (partition: Partition): Result.Result<Allocation, LeftOut> =>
    PartitionReach.match({
      Every: (): Result.Result<Allocation, LeftOut> =>
        Result.succeed(Allocation.make({ partition: partition.id, why: "every change runs it, documents included" })),
      Profiled: ({ job }) => byProfile({ change, partition })(job),
      PullRequests: ({ job }) => byProfile({ change, partition })(job),
      GroupChange: ({ job }) => byProfile({ change, partition })(job)
    })(partition.reach)

/**
 * The allocation of one partition on a merge group, a push or the nightly run: every one, but those that start on a
 * pull request alone, and on a merge group a partition its rule asks of the group's whole change.
 */
const onOtherEvent =
  (input: { readonly event: PlanEvent; readonly change: ChangeRead }) =>
  (partition: Partition): Result.Result<Allocation, LeftOut> => {
    const { event, change } = input
    if (PartitionReach.guards.PullRequests(partition.reach))
      return Result.fail(
        LeftOut.make({ partition: partition.id, reason: LeftOutReason.cases.PullRequestsOnly.make({ event }) })
      )
    if (PartitionReach.guards.GroupChange(partition.reach) && event === "merge_group")
      return byProfile({ change, partition })(partition.reach.job)
    return Result.succeed(Allocation.make({ partition: partition.id, why: `a ${event} event runs every partition` }))
  }

/**
 * `main` as the checkout fetched it: the base of a merge group's change.
 *
 * @category constants
 */
export const MAIN_BASE = "origin/main"

/**
 * The commit a run's change is read against: the base the step gives, except for a merge group, whose base is `main`
 * (`MAIN_BASE`), never the group ahead of it.
 *
 * **Details**
 *
 * The queue builds a group stacked on another as the merge of its pull request onto the group ahead, so the group's
 * `HEAD^1` is that group's head. Read against it, the change would leave out what the group ahead changed, and that
 * group may yet leave the queue without landing. Read against `main`, it holds both.
 *
 * **Example** (A stacked group's base)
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

/**
 * The plan of one run: a pull request allocates each partition its change reaches by the partition's profile rule,
 * the rule `check profile` answers each job with today, and leaves out the rest with the reason; a merge group, a
 * push and the nightly run (`schedule`, or `workflow_dispatch` when asked for again) allocate every partition,
 * whatever the change, but those that start on a pull request alone; a merge group asks a partition that reads the
 * group's whole change (`GroupChange`) its rule.
 *
 * @category getters
 */
export const planFor = (input: {
  readonly event: PlanEvent
  readonly change: ChangeRead
  readonly table: ReadonlyArray<Partition>
}): CiPlan => {
  const { event, change, table } = input
  const entries: ReadonlyArray<Result.Result<Allocation, LeftOut>> =
    event === "pull_request" ? A.map(table, onPullRequest(change)) : A.map(table, onOtherEvent({ event, change }))
  const allocated = A.flatMap(entries, (entry) => entry.pipe(Result.getSuccess, O.toArray))
  const leftOut = A.flatMap(entries, (entry) => entry.pipe(Result.getFailure, O.toArray))
  return CiPlan.make({ event, allocated, leftOut })
}

/** The partitions a plan allocates, by id. */
const held = (plan: CiPlan): ReadonlyArray<PartitionId> => A.map(plan.allocated, (entry) => entry.partition)

/**
 * The check an allocated job runs before its work: the plan derived again from the same event and change, compared
 * with the plan the job was given. A gap is the asking partition missing from the given plan, or a partition the
 * plan derived again allocates and the given one does not: a check that would not run. None when the plan holds.
 *
 * @category getters
 */
export const leftOut = (input: {
  readonly plan: CiPlan
  readonly partition: PartitionId
  readonly change: ChangeRead
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<PlanGap> => {
  const given = held(input.plan)
  const derived = held(planFor({ event: input.plan.event, change: input.change, table: input.table }))
  const missing = A.contains(given, input.partition)
    ? A.empty<PlanGap>()
    : A.of<PlanGap>(PlanGap.cases.NotHeld.make({ partition: input.partition }))
  const withWork = A.map(
    A.filter(derived, (id) => !A.contains(given, id)),
    (partition): PlanGap => PlanGap.cases.LeftOutWithWork.make({ partition })
  )
  return A.appendAll(missing, withWork)
}

const heaviestFirst = Order.mapInput(Order.flip(Order.Number), (partition: Partition) => partition.weight)

/** One partition in a bin of its own. */
const binOf = (partition: Partition): PartitionBin =>
  PartitionBin.make({ partitions: [partition.id], weight: partition.weight })

/** A bin with one more partition in it. */
const added = (partition: Partition) => (bin: PartitionBin) =>
  PartitionBin.make({ partitions: A.append(bin.partitions, partition.id), weight: bin.weight + partition.weight })

/** The bins with a partition placed in the first that has room under the ceiling, or in a new one. */
const placed = (ceiling: number) => (partition: Partition) => (bins: ReadonlyArray<PartitionBin>) =>
  O.match(
    A.findFirstIndex(bins, (bin) => bin.weight + partition.weight <= ceiling),
    {
      onNone: () => A.append(bins, binOf(partition)),
      onSome: (at) => A.map(bins, (bin, index) => (index === at ? added(partition)(bin) : bin))
    }
  )

/**
 * Packs partitions onto runners by weight, first fit, heaviest first: each goes into the first bin whose weight it
 * keeps at or under the ceiling, in seconds, or opens a new one. A partition with a recorded reason to run alone, or
 * heavier than the ceiling by itself, is a bin of its own; the bins that run alone come after the packed ones, in the
 * order they were given.
 *
 * @category getters
 */
export const packByWeight = (input: {
  readonly partitions: ReadonlyArray<Partition>
  readonly ceiling: number
}): ReadonlyArray<PartitionBin> => {
  const shared = A.sort(
    A.filter(input.partitions, (partition) => O.isNone(partition.alone)),
    heaviestFirst
  )
  const packed = A.reduce(shared, A.empty<PartitionBin>(), (bins, partition) => placed(input.ceiling)(partition)(bins))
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
  const runs = A.map(plan.allocated, (entry) =>
    O.match(partitionIn(table)(entry.partition), {
      onNone: () => `  runs      ${entry.partition}: ${entry.why}`,
      onSome: (partition) =>
        `  runs      ${partition.name} [${partition.id}, ${partition.required}, ${partition.weight} s]: ${entry.why}`
    })
  )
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
const jobOfRequired: { readonly [Name in RequiredName]: MatrixJob } = {
  Check: "parts",
  Proofs: "model",
  Itself: "reason",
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
 * had them; a row of several names them all, joined by " + ", and adds their timeouts.
 *
 * @category getters
 */
export const matrixFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly job: MatrixJob
  readonly ceiling: number
}): ReadonlyArray<MatrixRow> => {
  const bins = packByWeight({ partitions: allocatedTo(input), ceiling: input.ceiling })
  return A.map(bins, (bin) => {
    const members = A.flatMap(bin.partitions, (id) => O.toArray(partitionIn(input.table)(id)))
    return MatrixRow.make({
      partitions: bin.partitions,
      name: A.join(
        A.map(members, (partition) => partition.name),
        " + "
      ),
      timeoutMinutes: Math.min(
        longestTimeout,
        A.reduce(members, 0, (total, partition) => total + partition.runner.timeoutMinutes)
      ),
      times: timesOf(members)
    })
  })
}

/**
 * Whether the `plan` job runs the first-stage laws inline on this run instead of allocating the 5-runner `laws`
 * matrix job.
 *
 * **Details**
 *
 * True on a pull request whose change was read, is not a run-everything plan (`leftOut` is non-empty), and does not
 * modify the CLI workspace (`@beep/repo-cli`, which invalidates every law task and takes ~20 minutes cold on one
 * runner). On those pull requests, `plan` runs the warm/scoped laws in 1–3 minutes before any heavy job takes a
 * runner; merge groups, pushes, nights, run-everything plans and CLI edits keep the 5-runner `laws` matrix.
 *
 * @category predicates
 */
export const runsLawsInPlan = (input: { readonly plan: CiPlan; readonly change: ChangeRead }): boolean =>
  input.plan.event === "pull_request" &&
  ChangeRead.guards.Read(input.change) &&
  A.isReadonlyArrayNonEmpty(input.plan.leftOut) &&
  !A.some(input.change.changedFiles, Str.startsWith("packages/tooling/tool/cli/"))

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

/**
 * The turbo filters of a selection of workspaces: none for every workspace, `--filter=<name>` for each named one and
 * `--filter=!<name>` for each left out, as words handed to turbo with no shell between.
 *
 * @category getters
 */
export const packageFilters: (selection: PackageSelection) => ReadonlyArray<string> = PackageSelection.match({
  All: (): ReadonlyArray<string> => [],
  Named: ({ packages }): ReadonlyArray<string> => A.map(packages, (name) => `--filter=${name}`),
  AllBut: ({ packages }): ReadonlyArray<string> => A.map(packages, (name) => `--filter=!${name}`)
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
  if (A.isReadonlyArrayEmpty(input.plan.leftOut)) return "lane:full"
  const onlyDocuments =
    !input.anyHeavy && A.every(input.plan.leftOut, (entry) => LeftOutReason.guards.DocumentsOnly(entry.reason))
  return onlyDocuments ? "lane:documents" : "lane:selected"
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
  const hasFallow = A.contains(started, "audit") || A.contains(started, "similar-code-review")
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
  const allocatedRows = A.map(plan.allocated, (entry) =>
    O.match(partitionIn(table)(entry.partition), {
      onNone: () => `| ${escapeCell(entry.partition)} | - | - | ${escapeCell(entry.why)} |`,
      onSome: (partition) =>
        `| ${escapeCell(partition.name)} (\`${partition.id}\`) | ${escapeCell(stageOf({ lawsInPlan, partition }))} | ${partition.required} | ${escapeCell(entry.why)} |`
    })
  )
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
