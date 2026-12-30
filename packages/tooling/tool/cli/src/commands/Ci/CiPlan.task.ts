/**
 * `ci plan`: the partitions a run of CI allocates from the partition table for its event and change, printed for a
 * person and, for a workflow, written as each job's matrix, packed by weight, and the lists each required name waits
 * for; with `--verify`, the check an allocated job runs on the plan it was given.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readChange } from "../Check/CheckProfile.command.ts"
import { ChangeRead } from "../Check/CheckProfile.schema.ts"
import {
  CiPlan,
  MatrixJob,
  MatrixRow,
  PartitionId,
  PlanEvent,
  PlanGap,
  StartedJob
} from "../Check/CiPartition.schema.ts"
import { packingCeilings, partitions, replayCeiling } from "../Check/CiPartitions.data.ts"
import {
  allocatedFor,
  firstStage,
  jobsFor,
  lawPartFlags,
  leftOut,
  markLabelDiff,
  matrixFor,
  planBase,
  planFor,
  planLines,
  planMarks,
  planSummaryMarkdown,
  runsLawsInPlan,
  skippedFor,
  startedFor,
  verificationSelection
} from "../Check/CiPlan.rules.ts"
import { RunnerLine } from "./Ci.schema.ts"
import { CiGitHub, IssueRef, LabelChange, LabelRemoval } from "./CiGitHub.service.ts"
import { replayQuestions } from "./CiReplays.rules.ts"
import { partitionsStored } from "./CiReplays.task.ts"
import { Runner } from "./Runner.service.ts"
import { fleetRevision, uncoveredPartitions } from "./WorkflowCoverage.rules.ts"

/** The run's event, `GITHUB_EVENT_NAME`; a workstation, which names none, plans as a pull request does. */
const eventOfRun = Config.schema(PlanEvent, "GITHUB_EVENT_NAME").pipe(Config.withDefault("pull_request"))

/** The plan the plan job published, `PLAN`, when the job was given one. */
const publishedPlan = Config.option(Config.schema(CiPlan.FromJson, "PLAN"))

/** A setting that could not be read, as the CLI's own failure. */
const unreadSetting = (cause: Config.ConfigError) =>
  RepoError.make({ path: "GITHUB_EVENT_NAME", message: `The plan's settings could not be read: ${cause.message}` })

/** An output the plan could not encode, as the CLI's own failure. */
const unwritten = (cause: S.SchemaError) =>
  RepoError.make({ path: "GITHUB_OUTPUT", message: `The plan could not be written: ${cause.message}` })

/** The commit a merge group was built on, `GROUP_BASE`: the group ahead, or main. Empty on any other event. */
const groupBase = Config.String("GROUP_BASE").pipe(Config.withDefault(""))

/** Whether a push event is a merge-queue landing onto `main`, `"true"` when so. */
const queuePush = Config.String("QUEUE_PUSH").pipe(Config.withDefault(""))

/** The base commit of a push event (`github.event.before`), empty when unavailable or all zeros. */
const pushBase = Config.String("PUSH_BASE").pipe(Config.withDefault(""))

/**
 * Whether the workflow of this run lets the plan job run the laws in a merge group and on a push, `"true"` when so. The
 * workflow comes from `main` and this command from the commit under test, so a group queued behind a change of both
 * still runs `main`'s older workflow, whose plan job skips them: without the setting the `laws` job keeps them.
 */
const planRunsLaws = Config.String("PLAN_RUNS_LAWS").pipe(Config.withDefault(""))

/** The repository name (`<owner>/<name>`), `GITHUB_REPOSITORY`, when running in GitHub Actions. */
const githubRepository = Config.String("GITHUB_REPOSITORY").pipe(Config.withDefault(""))

/**
 * The change a run's plan reads, once: a pull request's against the base given, a merge group's whole change, and a
 * queue push's change since `PUSH_BASE` (or `base`); any other push and the nightly run read none.
 */
const changeOf = Effect.fn("Ci.plan.change")(function* (input: {
  readonly event: PlanEvent
  readonly base: string
  readonly selectPush: boolean
}): Effect.fn.Return<ChangeRead, RepoError, Repo> {
  if (input.event === "pull_request") return yield* readChange(input.base)
  if (input.event === "merge_group") {
    // A merge group's whole change since the group ahead of it, or since main when none is ahead: the queue lands it
    // only after that group, whose own run checks what it brought. With no base named, the base `planBase` gives.
    const base = yield* groupBase.pipe(Effect.mapError(unreadSetting))
    return yield* readChange(Str.isEmpty(base) ? input.base : base)
  }
  if (input.event === "push" && input.selectPush) {
    const base = yield* pushBase.pipe(Effect.mapError(unreadSetting))
    return yield* readChange(Str.isEmpty(base) ? input.base : base)
  }
  return ChangeRead.cases.Unread.make({ why: `a ${input.event} event runs every partition` })
})

/** One job's matrix, as `strategy.matrix` takes it: its rows under `include`. */
const matrixOutput = Effect.fn("Ci.plan.matrix")(function* (input: {
  readonly plan: CiPlan
  readonly job: MatrixJob
  readonly stored: ReadonlyArray<PartitionId>
}): Effect.fn.Return<RunnerLine, RepoError> {
  const { plan, job, stored } = input
  const rows = yield* MatrixRow.Collection.FromJson.encodeEffect(
    matrixFor({
      plan,
      table: partitions,
      job,
      ceiling: packingCeilings[job],
      stored: { held: stored, ceiling: replayCeiling }
    })
  ).pipe(Effect.mapError(unwritten))
  return RunnerLine.cases.Plain.make({ name: job, value: `{"include":${rows}}` })
})

/**
 * Each job's matrix, as the plan's step writes it out. On the merge queue's push (`queuePush`) the shared cache is asked
 * first, and the partitions whose every result it holds share runners.
 *
 * @category programs
 */
export const matrixOutputs = Effect.fn("Ci.plan.matrices")(function* (input: {
  readonly plan: CiPlan
  readonly queuePush: boolean
}): Effect.fn.Return<ReadonlyArray<RunnerLine>, RepoError, Repo> {
  const { plan, queuePush } = input
  const stored = yield* partitionsStored(replayQuestions({ plan, table: partitions, queuePush }))
  return yield* Effect.forEach(MatrixJob.literals, (job) => matrixOutput({ plan, job, stored }), { concurrency: 1 })
})

/**
 * Writes the jobs the plan gives work, each job's matrix, the started jobs it allocates, the partitions each required
 * name waits for, what the plan left out of each in words, and the plan itself to the step's outputs.
 */
const writeOutputs = Effect.fn("Ci.plan.outputs")(function* (input: {
  readonly plan: CiPlan
  readonly change: ChangeRead
  readonly lawsInPlan: boolean
  readonly queuePush: boolean
}): Effect.fn.Return<void, RepoError, Runner | Repo> {
  const { plan, lawsInPlan, queuePush } = input
  const verification = verificationSelection(input)
  const runner = yield* Runner
  const jobs = yield* MatrixJob.Collection.FromJson.encodeEffect(jobsFor({ plan, table: partitions, lawsInPlan })).pipe(
    Effect.mapError(unwritten)
  )
  const matrices = yield* matrixOutputs({ plan, queuePush })
  const check = yield* PartitionId.Collection.FromJson.encodeEffect(
    allocatedFor({ plan, table: partitions, required: "Check" })
  ).pipe(Effect.mapError(unwritten))
  const proofs = yield* PartitionId.Collection.FromJson.encodeEffect(
    allocatedFor({ plan, table: partitions, required: "Proofs" })
  ).pipe(Effect.mapError(unwritten))
  const started = yield* StartedJob.Collection.FromJson.encodeEffect(startedFor({ plan, table: partitions })).pipe(
    Effect.mapError(unwritten)
  )
  const rootLawParts = lawsInPlan ? lawPartFlags(firstStage({ plan, table: partitions, shard: "Root" })) : ""
  const docsLawParts = lawsInPlan ? lawPartFlags(firstStage({ plan, table: partitions, shard: "Documentation" })) : ""
  const whole = yield* CiPlan.FromJson.encodeEffect(plan).pipe(Effect.mapError(unwritten))
  yield* runner.output([
    RunnerLine.cases.Plain.make({ name: "jobs", value: jobs }),
    RunnerLine.cases.Plain.make({ name: "saved_callers", value: String(verification.savedCallers) }),
    RunnerLine.cases.Plain.make({ name: "verify_inline", value: String(verification.inline) }),
    RunnerLine.cases.Plain.make({ name: "started", value: started }),
    ...matrices,
    RunnerLine.cases.Plain.make({ name: "check", value: check }),
    RunnerLine.cases.Plain.make({ name: "proofs", value: proofs }),
    RunnerLine.cases.Plain.make({
      name: "check_skipped",
      value: skippedFor({ plan, table: partitions, required: "Check" })
    }),
    RunnerLine.cases.Plain.make({
      name: "proofs_skipped",
      value: skippedFor({ plan, table: partitions, required: "Proofs" })
    }),
    RunnerLine.cases.Plain.make({ name: "root_law_parts", value: rootLawParts }),
    RunnerLine.cases.Plain.make({ name: "docs_law_parts", value: docsLawParts }),
    RunnerLine.cases.Plain.make({ name: "plan", value: whole })
  ])
  yield* runner.summary(planSummaryMarkdown({ plan, table: partitions, lawsInPlan }))
})

/**
 * Mirrors the plan's computed marks (`lane:*`, `skipped:*`) as GitHub labels on a pull request. Advisory only: a
 * failure to read or write labels warns and never fails the run.
 */
const syncMarks = Effect.fn("Ci.plan.marks")(function* (input: {
  readonly plan: CiPlan
  readonly pr: number
}): Effect.fn.Return<void, never, CiGitHub> {
  const work = Effect.gen(function* () {
    const repository = yield* githubRepository.pipe(Effect.mapError(unreadSetting))
    if (Str.isEmpty(repository)) return
    const github = yield* CiGitHub
    const pull = IssueRef.make({ repository, number: input.pr })
    const current = yield* github.pullRequestLabels(pull)
    const desired = planMarks({ plan: input.plan, table: partitions })
    const diff = markLabelDiff({
      current: A.map(current.labels, (label) => label.name),
      desired
    })
    if (A.isReadonlyArrayNonEmpty(diff.toAdd)) {
      yield* github.addLabels(LabelChange.make({ repository, number: input.pr, labels: diff.toAdd }))
    }
    yield* Effect.forEach(
      diff.toRemove,
      (label) => github.removeLabel(LabelRemoval.make({ repository, number: input.pr, label })),
      { concurrency: 1, discard: true }
    )
  })
  yield* work.pipe(
    Effect.catch((error) => Console.warn(`ci plan: could not mirror marks on #${input.pr}: ${error.message}`))
  )
})

/** The gaps the plan a job was given has for one of its partitions, each printed with its sentence. */
const gapsOf = Effect.fn("Ci.plan.gaps")(function* (input: {
  readonly plan: CiPlan
  readonly derived: CiPlan
  readonly partition: PartitionId
}): Effect.fn.Return<ReadonlyArray<PlanGap>> {
  const gaps = leftOut({ plan: input.plan, derived: input.derived, partition: input.partition, table: partitions })
  yield* Effect.forEach(
    gaps,
    (gap) => Console.error(`ci plan --verify ${input.partition}: ${PlanGap.gapSentence(gap)}`),
    { concurrency: 1, discard: true }
  )
  if (!A.isReadonlyArrayNonEmpty(gaps))
    yield* Console.log(
      `ci plan --verify ${input.partition}: the plan holds this partition and leaves out no partition with work`
    )
  return gaps
})

/**
 * The check of one job: for each partition its runner runs, fails with each gap's sentence when the plan it was given
 * does not hold the partition or leaves out work.
 */
const verifyPlan = Effect.fn("Ci.plan.verify")(function* (input: {
  readonly derived: CiPlan
  readonly partitions: ReadonlyArray<PartitionId>
}): Effect.fn.Return<void, RepoError | CheckFailed, Repo> {
  const repo = yield* Repo
  const ref = yield* Config.String("GITHUB_REF").pipe(Config.withDefault(""), Effect.mapError(unreadSetting))
  const source = `${fleetRevision({ event: input.derived.event, ref })}:.github/workflows/fleet-ci.yml`
  const workflow = yield* repo.run("git", ["show", source])
  if (workflow.code !== 0) return yield* RepoError.make({ path: source, message: workflow.stderr })
  const uncovered = uncoveredPartitions({
    workflow: workflow.stdout,
    partitions: A.filter(partitions, (part) => A.contains(input.partitions, part.id))
  })
  if (A.isReadonlyArrayNonEmpty(uncovered)) {
    return yield* RepoError.make({
      path: source,
      message: `Could not verify a work step for ${A.join(
        A.map(uncovered, (part) => part.id),
        ", "
      )}. Check the selector and command against the supported forms. After landing workflow support, push again or rerun all jobs.`
    })
  }
  const published = yield* publishedPlan.pipe(Effect.mapError(unreadSetting))
  const plan = O.getOrElse(published, () => input.derived)
  const gaps = yield* Effect.forEach(
    input.partitions,
    (partition) => gapsOf({ plan, derived: input.derived, partition }),
    {
      concurrency: 1
    }
  )
  if (A.some(gaps, A.isReadonlyArrayNonEmpty)) return yield* CheckFailed.make({})
})

/**
 * `ci plan <base>`: the plan of this run's event (`GITHUB_EVENT_NAME`, a pull request where none is named) and its
 * change since `base`, printed; with `github`, the jobs it gives work, each job's matrix, the partitions each required
 * name waits for, what it left out of each and the plan written to the step's outputs, the matrices of the merge queue's
 * push packed by what the shared cache holds; with `verify`, the plan given
 * in `PLAN` (or the plan derived here, where none is) checked for each named partition, failing with a sentence for
 * each gap.
 *
 * @category programs
 */
export const ciPlanStep = Effect.fn("Ci.plan")(function* (options: {
  readonly base: string
  readonly github: boolean
  readonly verify: ReadonlyArray<PartitionId>
  readonly pr: O.Option<number>
}): Effect.fn.Return<void, RepoError | CheckFailed, Repo | Runner | CiGitHub> {
  const event = yield* eventOfRun.pipe(Effect.mapError(unreadSetting))
  const selectPush = (yield* queuePush.pipe(Effect.mapError(unreadSetting))) === "true"
  const change = yield* changeOf({ event, base: planBase({ event, given: options.base }), selectPush })
  const plan = planFor({ event, change, table: partitions, selectPush })
  yield* Effect.forEach(planLines({ plan, table: partitions }), (line) => Console.log(line), {
    concurrency: 1,
    discard: true
  })
  if (options.github) {
    const taken = (yield* planRunsLaws.pipe(Effect.mapError(unreadSetting))) === "true"
    yield* writeOutputs({
      plan,
      change,
      lawsInPlan: runsLawsInPlan({ plan, change }) && (event === "pull_request" || taken),
      queuePush: selectPush
    })
    if (event === "pull_request" && O.isSome(options.pr)) {
      yield* syncMarks({ plan, pr: options.pr.value })
    }
  }
  if (A.isReadonlyArrayNonEmpty(options.verify)) yield* verifyPlan({ derived: plan, partitions: options.verify })
})
