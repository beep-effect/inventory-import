/**
 * The local execution of the pull request workflow jobs. Every step is selected by the same plan as Actions
 * (`ci plan`, from the partition table), and each step's workspace filters and slow-test sets are read from that
 * table. Workflow fingerprints make a change in the hosted plan an explicit review of this projection.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { localFolderOf } from "../Cache/CacheEnrollment.schema.ts"
import type { LocalStage } from "../Check/CheckChanged.schema.ts"
import { RunSubject, recordVariable, recordedByVariable } from "../Check/CheckRecord.schema.ts"
import { CurrentRecording, expectingPeakOf } from "../Check/CheckRecorder.service.ts"
import { CheckTier } from "../Check/CheckTier.schema.ts"
import type { LeftOut, PartitionId } from "../Check/CiPartition.schema.ts"
import { Allocation, CiPlan, PartitionWork, SlowSetName } from "../Check/CiPartition.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import {
  allocates,
  documentsOnlyFor,
  firstStage,
  packageFilters,
  partitionOf,
  selectionOf
} from "../Check/CiPlan.rules.ts"
import { Ceilings, PushHost, ceilingsEnv, ceilingsWords, hostRunEnv } from "../Check/HostBudget.schema.ts"
import { HostBudget } from "../Check/HostBudget.service.ts"
import { workflowDrift } from "../Laws/WorkflowFingerprints.check.ts"
import { PushCache, pushCacheOf } from "./PrePushCache.schema.ts"
import type { PrePushProcessResult } from "./PrePushProcess.task.ts"
import { mustPrePushProcess, prePushProcess } from "./PrePushProcess.task.ts"
import { WorkflowDrift, WorkflowFingerprint } from "./PrePushWorkflows.schema.ts"
import { PushedPlan } from "./PushedPlan.schema.ts"

/** The table of fingerprints, from the root of a checkout. */
const fingerprintTable = "packages/tooling/tool/cli/src/commands/Ci/PrePushWorkflows.data.ts"

/**
 * Refuses to claim CI coverage until the current workflows have been reviewed alongside the local plan. It reads the
 * difference through `workflowDrift`, as `laws workflow-fingerprints` does, so the hook and the law cannot disagree.
 *
 * **Details**
 *
 * The fingerprints are those of the checkout under test, in `cwd`, read as text. This program can be `main`'s, whose own
 * table names `main`'s workflows: by that one, every branch that changes a workflow would be refused, whatever
 * fingerprint it wrote. Nothing else of the checkout has a say here. A table that is missing or cannot be read refuses.
 *
 * @category programs
 */
export const verifyPrePushWorkflows = Effect.fn("PrePush.verifyWorkflows")(function* (
  cwd: string
): Effect.fn.Return<void, PlatformError.PlatformError | RepoError, Repo | FileSystem.FileSystem> {
  const dir = `${cwd}/.github/workflows`
  const repo = yield* Repo
  const source = yield* repo.text(`${cwd}/${fingerprintTable}`)
  const planned = yield* WorkflowFingerprint.inSource(source).pipe(
    Effect.fromOption,
    Effect.mapError(() =>
      RepoError.make({
        path: fingerprintTable,
        message:
          "The workflows' fingerprints could not be read. Write each row as a file name and a SHA-256, both as plain strings."
      })
    )
  )
  const drifts = yield* workflowDrift({ folder: dir, planned })
  if (A.isReadonlyArrayNonEmpty(drifts))
    return yield* RepoError.make({ path: dir, message: A.join(A.map(drifts, WorkflowDrift.driftSentence), " ") })
})

const beep = (...args: ReadonlyArray<string>) => ["run", "--silent", "beep", ...args]
// Every turbo step goes through the check's runner, which counts it among the host's runs and gives it its widths.
const checked = (args: ReadonlyArray<string>) => beep("check", "run", "--", "turbo", "run", ...args)
const packageOptions = ["--summarize", "--continue"]
// CI's sets start in separate checkouts. Reusing Vitest's timings here would reorder every set after the first.
const slowOptions = [...packageOptions, "--", "--no-cache"]
// A step's widths are ceilings, which the host's budget and the runs beside the push may lower and never raise.
const lawsWidth = Ceilings.make({ turbo: 10, vitest: O.some(1) })
const oneWorker = Ceilings.make({ turbo: 2, vitest: O.some(1) })
const twoWorkers = Ceilings.make({ turbo: 2, vitest: O.some(2) })
const twoTasks = Ceilings.make({ turbo: 2, vitest: O.none() })

/**
 * One local step selected for the candidate tree.
 *
 * @category models
 */
export interface PrePushStep {
  readonly name: string
  readonly args: ReadonlyArray<string>
  readonly env?: R.ReadonlyRecord<string, string>
  readonly directory?: string
  /** The most the step's turbo run may start, handed on as `BEEP_TURBO_CEILING` and `BEEP_VITEST_CEILING`. */
  readonly ceilings?: Ceilings
  /**
   * Whether a draft push may carry this step's failure when untouched main reproduces it. Only the laws and the
   * packages steps may: the steps that reached the draft path through the check's runner before their widths became
   * ceilings. The others now print the runner's failure summary too, but a draft still refuses them as it did.
   */
  readonly draftable?: boolean
}

/** The words that give `check laws` the partitions it runs, each after its own `--part`. */
const partWords = (parts: ReadonlyArray<PartitionId>): ReadonlyArray<string> =>
  A.flatMap(parts, (part) => ["--part", part])

/**
 * The steps of a plan's first stage: one for each half of the laws whose partitions the plan allocates
 * (`firstStage`), the documentation laws first, each running those partitions as CI's laws job runs them.
 *
 * @category getters
 */
export const firstStageSteps = (plan: CiPlan): ReadonlyArray<PrePushStep> => {
  const documentation = firstStage({ plan, table: partitions, shard: "Documentation" })
  const root = firstStage({ plan, table: partitions, shard: "Root" })
  return [
    ...(A.isReadonlyArrayNonEmpty(documentation)
      ? [
          {
            name: "CI documentation laws",
            args: beep("check", "laws", "--shard", "documentation", ...partWords(documentation)),
            ceilings: oneWorker,
            draftable: true
          }
        ]
      : []),
    ...(A.isReadonlyArrayNonEmpty(root)
      ? [
          {
            name: "CI root laws",
            args: beep("check", "laws", "--shard", "root", ...partWords(root)),
            ceilings: lawsWidth,
            draftable: true
          }
        ]
      : [])
  ]
}

/** The partitions that run laws: the plan's first stage. */
const lawPartitions: ReadonlyArray<PartitionId> = A.map(
  A.filter(partitions, ({ work }) => PartitionWork.guards.Laws(work)),
  ({ id }) => id
)

/**
 * A plan with every law partition it leaves out allocated whole, for a plan this copy reads in part: what a partition
 * it does not know took from the others cannot be told, so no law is left out. A law partition the plan does not name
 * is not in the pushed branch's table, which could not run it.
 */
const withEveryLaw = (plan: CiPlan): CiPlan => {
  const isLaw = (entry: LeftOut) => A.contains(lawPartitions, entry.partition)
  return CiPlan.make({
    event: plan.event,
    allocated: [
      ...plan.allocated,
      ...A.map(A.filter(plan.leftOut, isLaw), ({ partition }) =>
        Allocation.make({ partition, why: "the plan names a partition this copy does not know" })
      )
    ],
    leftOut: A.filter(plan.leftOut, (entry) => !isLaw(entry))
  })
}

/**
 * The push being checked, among the host's check runs, in this fiber; none outside a push. A reference, so a step
 * reads it without asking for a service, and a step run on its own (a test) is counted by nobody.
 *
 * @category services
 */
export const CurrentPush = Context.Reference<O.Option<PushHost>>($I.id("CurrentPush"), { defaultValue: O.none })

/** A push of no particular ref: the memory it is expected to hold depends only on its being a push. */
const anyPush = RunSubject.cases.Push.make({ via: "Hook", destination: "HEAD", head: "HEAD", base: "HEAD" })

/**
 * The push joins the host once, for its whole life: its run is counted among the host's until the scope closes, and
 * its steps are told that run's file and the budget file it read, since they run with a home of their own.
 *
 * @category programs
 */
export const pushHost = Effect.fn("PrePush.host")(function* (): Effect.fn.Return<
  PushHost,
  never,
  HostBudget | Scope.Scope
> {
  const budget = yield* HostBudget
  const readings = yield* budget.readings
  const run = yield* expectingPeakOf(budget.joined, anyPush)
  return PushHost.make({ run, env: hostRunEnv({ readings, run }) })
})

/**
 * Runs `self` as a push among the host's check runs: it joins the host once for all of `self`, and every step run
 * inside it is counted as that push.
 *
 * @category combinators
 */
export const asPush = <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, E, R | HostBudget | Scope.Scope> =>
  Effect.flatMap(pushHost(), (push) => Effect.provideService(self, CurrentPush, O.some(push)))

/**
 * The turbo cache the hook's own environment names for its steps: the machine's local folder, read only, which is the
 * one `bun run check` uses (`localFolderOf`: `TURBO_CACHE_DIR` when it is set, else `~/.cache/beep/turbo`), or the
 * clone's own when neither it nor `HOME` names an absolute folder.
 *
 * @category programs
 */
export const prePushCache = Effect.fn("PrePush.cache")(function* (): Effect.fn.Return<PushCache, Config.ConfigError> {
  const turboCacheDir = yield* Config.option(Config.String("TURBO_CACHE_DIR"))
  const home = yield* Config.option(Config.String("HOME"))
  return pushCacheOf(localFolderOf({ turboCacheDir, home }))
})

/**
 * Prepares one cache directory for a checkout's steps. Turbo replaces restore manifests even on a read-only hit.
 * Only archives and their duration metadata are linked from the shared cache. Restored manifests stay in the lease.
 *
 * @category programs
 */
export const prepareStepCache = Effect.fn("PrePush.prepareStepCache")(function* (
  tmp: string
): Effect.fn.Return<
  R.ReadonlyRecord<string, string>,
  Config.ConfigError | PlatformError.PlatformError,
  FileSystem.FileSystem
> {
  const cache = yield* prePushCache()
  if (PushCache.guards.Own(cache)) {
    const own: R.ReadonlyRecord<string, string> = R.singleton("TURBO_CACHE", "local:rw")
    return own
  }
  const fs = yield* FileSystem.FileSystem
  const folder = yield* fs.makeTempDirectory({ directory: tmp, prefix: "turbo-" })
  const names = yield* fs
    .readDirectory(cache.folder)
    .pipe(Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(A.empty<string>())))
  const artifacts = A.filter(names, (name) => /^[a-f0-9]{16}(?:\.tar\.zst|-meta\.json)$/.test(name))
  yield* Effect.forEach(artifacts, (name) => fs.symlink(`${cache.folder}/${name}`, `${folder}/${name}`), {
    concurrency: 8,
    discard: true
  })
  return { TURBO_CACHE: "local:r", TURBO_CACHE_DIR: folder }
})

/**
 * A step's environment: its own variables, its ceilings, the push's host variables, the recording that measures it,
 * the push's cache policy, the lease's short TMPDIR and the clone's home. The last three take precedence.
 *
 * @category converting
 */
export const prePushStepEnv = (input: {
  readonly step: PrePushStep
  readonly home: string
  readonly tmp: string
  readonly push: O.Option<PushHost>
  readonly recordedBy: R.ReadonlyRecord<string, string>
  readonly cacheEnv: R.ReadonlyRecord<string, string>
}): R.ReadonlyRecord<string, string> => ({
  ...input.step.env,
  ...O.match(O.fromNullishOr(input.step.ceilings), { onNone: () => ({}), onSome: ceilingsEnv }),
  ...O.match(input.push, { onNone: () => ({}), onSome: (push) => push.env }),
  ...input.recordedBy,
  ...input.cacheEnv,
  TMPDIR: input.tmp,
  HOME: input.home
})

/** Whether a step starts turbo, and so has widths to share: one with ceilings, or one that names turbo. */
const startsTurbo = (step: PrePushStep): boolean => step.ceilings !== undefined || A.contains(step.args, "turbo")

/**
 * The first line of a step: what it runs, where it is counted among the host's check runs, and its ceilings.
 *
 * @category formatting
 */
export const prePushStepLine = (input: { readonly step: PrePushStep; readonly push: O.Option<PushHost> }): string => {
  const { step } = input
  const command = `LOCAL ${step.name}: bun ${A.join(step.args, " ")}.`
  const ceilings = O.match(O.fromNullishOr(step.ceilings), {
    onNone: () => "",
    onSome: (each) => `, ${ceilingsWords(each)}`
  })
  const turbo = startsTurbo(step)
  return input.push.pipe(
    O.flatMap((push) => push.run.file),
    O.match({
      onNone: () =>
        turbo
          ? `${command} The push is not counted among the host's check runs, so the step counts itself under the clone's home, where no other run looks, and takes the widths of a run alone${ceilings}.`
          : `${command} Not counted among the host's check runs; it starts no turbo, so it has no width to share.`,
      onSome: (file) =>
        `${command} Counted among the host's check runs as ${file} (this push); ${turbo ? `takes its part of the host's widths${ceilings}.` : "it starts no turbo, so it has no width to share."}`
    })
  )
}

/** The line `ci plan --github` prints the whole plan on, where no runner's file is named. */
const planOutput = "plan="

/** The turbo filters of a partition of the table, as CI's job hands them to turbo. */
const filtersOf = Effect.fn("PrePush.filters")(function* (
  partition: PartitionId
): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
  const selection = partitionOf({ table: partitions, partition }).pipe(O.flatMap(selectionOf))
  if (O.isNone(selection))
    return yield* RepoError.make({
      path: partition,
      message: "The partition table holds no turbo run of this partition for the hook to select its workspaces from"
    })
  return packageFilters(selection.value)
})

/** The partitions that run the app's slow tests, one for each set of its files, in the sets' order. */
const slowSetPartitions: ReadonlyArray<PartitionId> = A.getSomes(
  A.map(SlowSetName.literals, (set) =>
    A.findFirst(
      partitions,
      ({ work }) => PartitionWork.guards.Turbo(work) && O.exists(work.slowSet, (entry) => entry.set === set)
    ).pipe(O.map(({ id }) => id))
  )
)

/** Every partition that runs slow tests: the app's sets, and the other workspaces' beside them. */
const slowPartitions: ReadonlyArray<PartitionId> = [
  ...slowSetPartitions,
  "slow-grid",
  "slow-cli-access",
  "slow-app-map-attack"
]

/** The step of one set of the app's slow tests: its workspaces and its `SLOW_SET`, as the table gives CI's job both. */
const slowSetStep = Effect.fn("PrePush.slowSetStep")(function* (
  partition: PartitionId
): Effect.fn.Return<PrePushStep, RepoError> {
  const filters = yield* filtersOf(partition)
  const slowSet = partitionOf({ table: partitions, partition }).pipe(
    O.flatMap((found) => (PartitionWork.guards.Turbo(found.work) ? found.work.slowSet : O.none()))
  )
  if (O.isNone(slowSet))
    return yield* RepoError.make({ path: partition, message: "The partition table gives this partition no SLOW_SET" })
  const { set } = slowSet.value
  return {
    name: `CI slow tests (${set})`,
    args: checked(["test:slow", ...filters, ...slowOptions]),
    env: R.singleton("SLOW_SET", set),
    ceilings: twoWorkers
  }
})

/** The tasks `web` runs when the plan carries no narrowed list for it. */
const defaultWebTasks: ReadonlyArray<string> = ["check", "lint", "test"]

/** The sets of the CLI's fast tests that have a partition of their own; the first runs with the CLI's other checks. */
const cliTestSets: ReadonlyArray<PartitionId> = ["cli-tests-second", "cli-tests-third"]

/** The package and follow-up partitions grouped into the non-document step block. */
const restPartitions: ReadonlyArray<PartitionId> = A.map(
  A.filter(partitions, ({ id, work }) => PartitionWork.guards.Packages(work) || A.contains(cliTestSets, id)),
  ({ id }) => id
)

/** The tasks allocated to a partition in `plan`, when the plan carried a narrowed task list for it. */
const partitionTasksOf = (input: {
  readonly plan: CiPlan
  readonly partition: PartitionId
}): O.Option<ReadonlyArray<string>> =>
  O.flatMap(
    A.findFirst(input.plan.allocated, (entry) => entry.partition === input.partition),
    (entry) => entry.tasks
  )

/** The command arguments for a `rest-*` partition step, honoring its narrowed `tasks` when present. */
const packageStepArgs = (input: {
  readonly plan: CiPlan
  readonly partition: PartitionId
  readonly filters: ReadonlyArray<string>
}): ReadonlyArray<string> =>
  O.match(partitionTasksOf({ plan: input.plan, partition: input.partition }), {
    onNone: () => beep("check", "packages", "--", ...input.filters, ...packageOptions),
    onSome: (tasks) => checked([...tasks, ...input.filters, ...packageOptions])
  })

/** The non-document `rest-*`, CLI test set, and static-reference steps selected by `plan`. */
const restPackageSteps = Effect.fn("PrePush.restSteps")(function* (
  plan: CiPlan
): Effect.fn.Return<ReadonlyArray<PrePushStep>, RepoError> {
  const runs = (partition: PartitionId) => allocates({ plan, partition })
  const packageStep = Effect.fn("PrePush.packageStep")(function* (input: {
    readonly partition: PartitionId
    readonly name: string
  }): Effect.fn.Return<readonly [boolean, PrePushStep], RepoError> {
    const filters = yield* filtersOf(input.partition)
    return [
      runs(input.partition),
      {
        name: input.name,
        args: packageStepArgs({ plan, partition: input.partition, filters }),
        ceilings:
          input.partition === "rest-longest" ||
          input.partition === "rest-catalog-domain" ||
          input.partition === "rest-app"
            ? twoWorkers
            : oneWorker,
        draftable: true
      }
    ] as const
  })
  // A plan that runs every task of the CLI's checks takes the whole of its tests with them.
  const runsWholeCli = runs("rest-longest") && O.isNone(partitionTasksOf({ plan, partition: "rest-longest" }))
  const cliSetStep = Effect.fn("PrePush.cliSetStep")(function* (input: {
    readonly partition: PartitionId
    readonly task: string
    readonly name: string
  }): Effect.fn.Return<readonly [boolean, PrePushStep], RepoError> {
    const filters = yield* filtersOf(input.partition)
    return [
      runsWholeCli || runs(input.partition),
      {
        name: input.name,
        args: checked([input.task, ...filters, ...packageOptions]),
        ceilings: oneWorker,
        draftable: true
      }
    ] as const
  })
  const runsAppTests = O.match(partitionTasksOf({ plan, partition: "rest-app" }), {
    onNone: () => true,
    onSome: (tasks) => A.contains(tasks, "test")
  })
  const runsDocsBuild = O.match(partitionTasksOf({ plan, partition: "rest-docs" }), {
    onNone: () => true,
    onSome: (tasks) => A.contains(tasks, "build")
  })
  const entries: ReadonlyArray<readonly [boolean, PrePushStep]> = [
    yield* packageStep({ partition: "rest-longest", name: "CI packages (CLI)" }),
    yield* packageStep({ partition: "rest-catalog-domain", name: "CI packages (catalog domain)" }),
    yield* cliSetStep({ partition: "cli-tests-second", task: "test:second", name: "CI CLI tests (second set)" }),
    yield* cliSetStep({ partition: "cli-tests-third", task: "test:third", name: "CI CLI tests (third set)" }),
    yield* packageStep({ partition: "rest-app", name: "CI packages (the app)" }),
    yield* packageStep({
      partition: "rest-app-companions",
      name: "CI packages (app companions and github-actions)"
    }),
    yield* packageStep({ partition: "rest-docs", name: "CI packages (documentation site)" }),
    yield* packageStep({ partition: "rest-drivers", name: "CI packages (drivers)" }),
    yield* packageStep({ partition: "rest-modeling-heavy", name: "CI packages (heaviest modeling packages)" }),
    yield* packageStep({ partition: "rest-modeling", name: "CI packages (modeling packages)" }),
    yield* packageStep({ partition: "rest-short", name: "CI packages (the short packages)" }),
    yield* packageStep({ partition: "rest-others", name: "CI packages (other workspaces)" }),
    [
      runs("rest-docs") && runsDocsBuild,
      { name: "CI static reference", args: ["run", "--cwd", "apps/docs", "test:reference"] }
    ],
    [
      runs("rest-app") && runsAppTests,
      { name: "CI kit and Result controls", args: beep("app", "journey", "ui-verification") }
    ]
  ]
  return A.map(
    A.filter(entries, ([selected]) => selected),
    ([, step]) => step
  )
})

/**
 * Selects the steps of the merge checkout from CI's plan of it: with the stage `first`, the plan's first stage alone,
 * the laws, each step CI's heavy jobs run named as CI's; with `reached`, every step CI selects. Its turbo steps read
 * the workstation's shared cache and write nothing to it (`prePushCache`).
 *
 * @category programs
 */
export const prePushPlan = Effect.fn("PrePush.plan")(function* ({
  cwd,
  base,
  stage
}: {
  readonly cwd: string
  readonly base: string
  readonly stage: LocalStage
}): Effect.fn.Return<
  ReadonlyArray<PrePushStep>,
  RepoError | Config.ConfigError,
  ChildProcessSpawner.ChildProcessSpawner
> {
  // CI's plan of this change, from the partition table: the one source the workflow's jobs are allocated from.
  const planned = Effect.fn("PrePush.ciPlan")(function* (): Effect.fn.Return<
    CiPlan,
    RepoError | Config.ConfigError,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const result = yield* mustPrePushProcess({ cwd, command: "bun", args: beep("ci", "plan", "--github", base) })
    yield* Console.log(result)
    const line = A.findFirst(Str.split("\n")(result), Str.startsWith(planOutput))
    if (O.isNone(line)) return yield* RepoError.make({ path: "ci plan", message: "The CI plan did not print the plan" })
    const { plan, unnamed } = yield* PushedPlan.fromJson(Str.slice(planOutput.length)(line.value)).pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: "ci plan", message: `The CI plan could not be read: ${cause.message}` })
      )
    )
    if (!A.isReadonlyArrayNonEmpty(unnamed)) return plan
    yield* Effect.forEach(
      unnamed,
      (name) =>
        Console.log(
          `CI ONLY: the partition ${name}, which this copy of the hook does not know: CI runs it, and every law this copy knows runs here`
        ),
      { concurrency: 1, discard: true }
    )
    return withEveryLaw(plan)
  })
  const plan = yield* planned()
  const first = firstStageSteps(plan)
  const runs = (partition: PartitionId) => allocates({ plan, partition })
  const webTasks = O.filter(partitionTasksOf({ plan, partition: "web" }), A.isReadonlyArrayNonEmpty).pipe(
    O.getOrElse(() => defaultWebTasks)
  )
  const selected = {
    documents: documentsOnlyFor({ plan, partition: "rest-longest" }),
    web: runs("web"),
    slow: A.some(slowPartitions, runs),
    reviewers: A.some(["two-reviewers", "journeys-second", "journeys-third"] as const, runs),
    prove: runs("prove"),
    verify: A.some(["verify", "verify-access"] as const, runs),
    fold: A.some(["fold", "fold-second", "mutants", "mutants-catalog"] as const, runs),
    reason: runs("reason"),
    fallow: A.some(["fallow-audit", "similar-code-review"] as const, runs),
    preview: runs("preview")
  }
  const remaining = A.filter(CheckTier.tierTasks("loop"), (task) => {
    if (task === "prove") return !selected.prove
    return selected.documents || !A.contains(["check", "lint", "test", "test:second", "test:third"], task)
  })
  const rest = !selected.documents && A.some(restPartitions, runs)
  const web = selected.web
  const restSteps = yield* restPackageSteps(plan)
  const webFilters = yield* filtersOf("web")
  const slowSetSteps = yield* Effect.forEach(slowSetPartitions, slowSetStep, { concurrency: 1 })
  const slowOthersFilters = yield* filtersOf("slow-grid")
  const slowCliAccessFilters = yield* filtersOf("slow-cli-access")
  const slowAppMapAttackFilters = yield* filtersOf("slow-app-map-attack")
  const groups: ReadonlyArray<readonly [boolean, ReadonlyArray<PrePushStep>]> = [
    [true, first],
    [true, [{ name: "CI domain verification", args: beep("check", "verification", "--base", base) }]],
    [rest, restSteps],
    [
      web || rest,
      [
        {
          name: web ? "CI catalog web" : "Workstation check for catalog web",
          args: checked([...webTasks, ...webFilters, ...packageOptions]),
          ceilings: oneWorker
        }
      ]
    ],
    [
      selected.slow,
      [
        ...slowSetSteps,
        {
          name: "CI slow tests (other workspaces)",
          args: checked(["test:slow", ...slowOthersFilters, ...slowOptions]),
          ceilings: twoWorkers
        },
        {
          name: "CI slow tests (CLI and access host)",
          args: checked(["test:slow", ...slowCliAccessFilters, ...slowOptions]),
          ceilings: twoWorkers
        },
        {
          name: "CI slow tests (app-map attack)",
          args: checked(["test:slow:second", ...slowAppMapAttackFilters, ...slowOptions]),
          ceilings: twoWorkers
        },
        { name: "CI data grid", args: ["run", "--cwd", "apps/inventory", "grid:keys"] }
      ]
    ],
    [
      selected.reviewers,
      [
        {
          name: "CI two reviewers",
          args: ["run", "--cwd", "apps/inventory", "two-reviewers", "--", "--expect", "chosen"]
        },
        { name: "CI API reference", args: ["run", "beep", "app", "journey", "api-reference"] },
        { name: "CI browser accounts", args: ["run", "beep", "app", "journey", "browser-accounts"] },
        { name: "CI username", args: ["run", "beep", "app", "journey", "username"] },
        { name: "CI browser handoff", args: ["run", "beep", "app", "journey", "browser-handoff"] },
        { name: "CI import series", args: ["run", "beep", "app", "journey", "import-series"] }
      ]
    ],
    [selected.prove, [{ name: "CI model proofs", args: checked(["prove", "--summarize"]), ceilings: twoTasks }]],
    [selected.verify, [{ name: "CI model search", args: checked(["verify", "--summarize"]), ceilings: twoTasks }]],
    [
      selected.fold,
      [
        { name: "CI model fold", args: checked(["fold", "--summarize"]), ceilings: twoTasks },
        { name: "CI model fold (second set)", args: checked(["fold:second", "--summarize"]), ceilings: twoTasks },
        { name: "CI model mutants", args: checked(["mutants:sample", "--summarize"]), ceilings: twoWorkers }
      ]
    ],
    [selected.reason, [{ name: "CI vocabulary reasoner", args: checked(["reason", "--filter=@inventory/ontology"]) }]],
    [
      selected.fallow,
      [
        {
          name: "Fallow audit",
          args: [
            "x",
            "--no-install",
            "fallow",
            "--config",
            ".fallowrc.jsonc",
            "audit",
            "--changed-since",
            base,
            "--format",
            "json",
            "--output-file",
            "fallow-results.json"
          ]
        },
        { name: "Fallow test functions", args: beep("ci", "fallow-tests", "fallow-results.json") },
        { name: "Fallow security candidates (advisory findings)", args: beep("ci", "security", base) }
      ]
    ],
    [
      selected.preview,
      [
        {
          name: "Preview production bundle",
          args: checked(["build", "--filter=@inventory/app", "--summarize"]),
          ceilings: twoTasks
        },
        {
          name: "Preview Wrangler bundle dry run",
          args: ["x", "--no-install", "wrangler", "deploy", "--dry-run", "--outdir", ".scratch/wrangler-preflight"],
          directory: "apps/inventory",
          env: R.singleton("WRANGLER_SEND_METRICS", "false")
        }
      ]
    ],
    [
      A.isReadonlyArrayNonEmpty(remaining),
      [
        {
          name: "Remaining workstation check tasks",
          args: checked([...remaining, ...packageOptions]),
          ceilings: oneWorker
        }
      ]
    ]
  ]
  // What only the hosted run does, each said when the steps it belongs to are selected.
  const hostedOnly: ReadonlyArray<readonly [boolean, string]> = [
    [true, "Actions runner image, check aggregation, artifacts, and remote cache replay"],
    [true, "Frozen install leaves tracked files unchanged in a clean checkout"],
    [true, "Not held reads the live labels of the pull request or merge queue entry"],
    [selected.slow, "live Have I Been Pwned request in test:live"],
    [selected.fallow, "Fallow annotations and PR comments"],
    // A discovery runs the local model over every function it has no cached vector for, up to fallow's fixed bound of
    // fifteen minutes, and needs the model installed: the pull request's job runs it, and before a push
    // `bun run beep ci similar-code <discovery.json>` checks a discovery made by hand.
    [selected.fallow, "Fallow similar-code discovery and its verdict review"],
    [
      selected.preview,
      "Actions email masking, Cloudflare credentials, state-backed Alchemy plan, database guard, deployment and preview access"
    ]
  ]
  yield* Effect.forEach(
    A.filter(hostedOnly, ([shown]) => shown),
    ([, said]) => Console.log(`HOSTED ONLY: ${said}`),
    { concurrency: 1, discard: true }
  )
  const steps = A.flatMap(groups, ([selected, steps]) => (selected ? steps : []))
  if (stage === "reached") return steps
  const theirs = A.filter(steps, (step) => !A.some(first, (law) => law.name === step.name))
  yield* Effect.forEach(theirs, (step) => Console.log(`CI ONLY: ${step.name}`), { concurrency: 1, discard: true })
  return first
})

/**
 * Runs a selected check, its TMPDIR the lease's short `tmp` folder. Capture mode retains the diagnostic for comparison
 * on the draft path.
 *
 * @category programs
 */
export const runPrePushStep = Effect.fn("PrePush.step")(function* ({
  cwd,
  step,
  tmp,
  cacheEnv,
  capture = false
}: {
  readonly cwd: string
  readonly step: PrePushStep
  readonly tmp: string
  readonly cacheEnv?: R.ReadonlyRecord<string, string>
  readonly capture?: boolean
}): Effect.fn.Return<
  PrePushProcessResult,
  RepoError | Config.ConfigError | PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  // The hook owns its tree's record, so the step's child never records one of its own: it is told the recording
  // that measures it, or, when the push is not recorded (turned off, not given a recorder, or its start not
  // written), that recording is off; the child's stripped environment carries neither on its own.
  const recording = yield* CurrentRecording
  const recordedBy = O.match(recording, {
    onNone: () => R.singleton(recordVariable, "0"),
    onSome: ({ id }) => R.singleton(recordedByVariable, id)
  })
  const home = `${cwd}/.scratch/preflight-home`
  yield* fs.makeDirectory(home, { recursive: true })
  // The step is counted as the push it is part of, and reads the host's budget file, both named to it by path.
  const push = yield* CurrentPush
  const prepared = cacheEnv ?? (yield* prepareStepCache(tmp))
  yield* Console.log(prePushStepLine({ step, push }))
  const answer = yield* prePushProcess({
    cwd: step.directory === undefined ? cwd : `${cwd}/${step.directory}`,
    command: "bun",
    args: step.args,
    env: prePushStepEnv({ step, home, tmp, push, recordedBy, cacheEnv: prepared }),
    live: !capture,
    // The guard ends the step if the push is killed outright.
    guarded: true
  })
  if (capture) {
    if (Str.isNonEmpty(answer.stdout)) yield* Console.log(answer.stdout)
    if (Str.isNonEmpty(answer.stderr)) yield* Console.error(answer.stderr)
  }
  if (answer.code === 0) yield* Console.log(`PASS ${step.name}`)
  return answer
})
