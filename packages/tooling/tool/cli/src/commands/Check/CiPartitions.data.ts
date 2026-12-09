/**
 * The partition table: each job of CI's check as the workflow runs it, with the required name it answers to, what it
 * runs, its runner's settings, the profile rule that says which change reaches it and its weight. The workflow's plan
 * job allocates its matrices from it (`ci plan --github`), and the pre-push hook selects its steps from the same
 * plan.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import {
  PackageSelection,
  Partition,
  PartitionReach,
  PartitionWork,
  RunnerSettings,
  SlowShard
} from "./CiPartition.schema.ts"

/** The halves of the package checks and the catalog's screens: two tasks at a time, one test worker each. */
const packageChecks = (times: string) =>
  RunnerSettings.make({
    timeoutMinutes: 15,
    concurrency: O.some(2),
    vitestWorkers: O.some(1),
    forced: true,
    sharedCache: true,
    continueOnFailure: true,
    propertyRuns: "ShortWhileNoCache",
    readsRuns: false,
    times: O.some(times)
  })

/** The slow tests: two tasks at a time, two test workers each, 25 minutes. */
const slowTests = (times: string) =>
  RunnerSettings.make({
    timeoutMinutes: 25,
    concurrency: O.some(2),
    vitestWorkers: O.some(2),
    forced: true,
    sharedCache: true,
    continueOnFailure: true,
    propertyRuns: "Full",
    readsRuns: false,
    times: O.some(times)
  })

/** The model's parts: two tasks at a time, no forced run, an hour. */
const modelPart = ({
  times,
  propertyRuns
}: {
  readonly times: string
  readonly propertyRuns: RunnerSettings["propertyRuns"]
}) =>
  RunnerSettings.make({
    timeoutMinutes: 60,
    concurrency: O.some(2),
    vitestWorkers: O.none(),
    forced: false,
    sharedCache: true,
    continueOnFailure: false,
    propertyRuns,
    readsRuns: false,
    times: O.some(times)
  })

/**
 * The root laws' runner: the laws' own width, one test worker, and the workflow runs the ledgers' base is read from.
 * Thirty minutes: a merge group forces, so the root laws run uncached in every group, about fourteen minutes.
 */
const laws = ({ concurrency, times }: { readonly concurrency: number; readonly times: string }) =>
  RunnerSettings.make({
    timeoutMinutes: 30,
    concurrency: O.some(concurrency),
    vitestWorkers: O.some(1),
    forced: true,
    sharedCache: true,
    continueOnFailure: false,
    propertyRuns: "Full",
    readsRuns: true,
    times: O.some(times)
  })

/** A job that runs no turbo of its own width and keeps no times. */
const plain = (timeoutMinutes: number) =>
  RunnerSettings.make({
    timeoutMinutes,
    concurrency: O.none(),
    vitestWorkers: O.none(),
    forced: false,
    sharedCache: false,
    continueOnFailure: false,
    propertyRuns: "Full",
    readsRuns: false,
    times: O.none()
  })

/**
 * The most work, in seconds, that short partitions are packed onto one runner up to: eight minutes, the ceiling past
 * which a job is cut.
 *
 * @category constants
 */
export const packingCeiling = 480

const longest = ["@beep/repo-cli", "@inventory/catalog-domain"]
const screens = "@inventory/catalog-web"
const profiled = (job: PartitionReach.Profiled["job"]) => PartitionReach.cases.Profiled.make({ job })
const all = PackageSelection.cases.All.make({})

/**
 * Every partition of CI's check, in the order the workflow lists its jobs. Each weight is a first measurement, one
 * run's work in seconds from the report on where a run's time goes (the merge group's, or the forced push's where the
 * merge group replayed the job), and the census replaces it.
 *
 * @category constants
 */
export const partitions: ReadonlyArray<Partition> = [
  Partition.make({
    id: "rest-longest",
    name: "Check, test and build of the CLI and the catalog's domain",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: longest }),
      extras: ["Ripgrep"]
    }),
    runner: packageChecks("turbo-runs-rest-longest"),
    reach: profiled("rest"),
    // A first measurement: the merge group's 582 s. The census replaces it.
    weight: 582,
    alone: O.none()
  }),
  Partition.make({
    id: "rest-others",
    name: "Check, test and build (all but the two longest)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.AllBut.make({ packages: [screens, ...longest] }),
      extras: ["StaticReference", "StartupCpu"]
    }),
    runner: packageChecks("turbo-runs-rest"),
    reach: profiled("rest"),
    // A first measurement: the merge group's 438 s. The census replaces it.
    weight: 438,
    alone: O.none()
  }),
  Partition.make({
    id: "laws-root",
    name: "The root laws",
    required: "Check",
    work: PartitionWork.cases.Laws.make({ shard: "Root" }),
    runner: laws({ concurrency: 10, times: "turbo-runs-laws" }),
    reach: PartitionReach.cases.Every.make({}),
    // A first measurement: the merge group's 600 s. The census replaces it.
    weight: 600,
    alone: O.none()
  }),
  Partition.make({
    id: "laws-documentation",
    name: "The documentation laws",
    required: "Check",
    work: PartitionWork.cases.Laws.make({ shard: "Documentation" }),
    runner: laws({ concurrency: 2, times: "turbo-runs-documentation" }),
    reach: PartitionReach.cases.Every.make({}),
    // A first measurement: the merge group's 370 s. The census replaces it.
    weight: 370,
    alone: O.some("its compilers would compete with the root laws for the runner's cores")
  }),
  Partition.make({
    id: "web",
    name: "Check and test the catalog's screens",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["check", "lint", "test"],
      selection: PackageSelection.cases.Named.make({ packages: [screens] }),
      slowShard: O.none(),
      extras: []
    }),
    runner: packageChecks("turbo-runs-web"),
    reach: profiled("web"),
    // A first measurement: the merge group's 107 s. The census replaces it.
    weight: 107,
    alone: O.none()
  }),
  Partition.make({
    id: "slow-grid",
    name: "Slow tests and the data grid",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow", "test:live"],
      selection: all,
      slowShard: O.some(SlowShard.make({ index: 2, count: 2, package: "@inventory/app", task: "test:slow" })),
      extras: ["DataGrid"]
    }),
    runner: slowTests("turbo-runs-slow"),
    reach: profiled("slow"),
    // A first measurement: the merge group's 386 s. The census replaces it.
    weight: 386,
    alone: O.none()
  }),
  Partition.make({
    id: "slow-app-first",
    name: "The app's slow tests, the first half",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/app"] }),
      slowShard: O.some(SlowShard.make({ index: 1, count: 2, package: "@inventory/app", task: "test:slow" })),
      extras: []
    }),
    runner: slowTests("turbo-runs-slow-2"),
    reach: profiled("slow"),
    // A first measurement: the merge group's 324 s. The census replaces it.
    weight: 324,
    alone: O.some("the app's write-limits test takes most of this half on a cold run and is given the runner alone")
  }),
  Partition.make({
    id: "two-reviewers",
    name: "Two reviewers on one draft",
    required: "Check",
    work: PartitionWork.cases.Journeys.make({
      journeys: ["TwoReviewers", "ApiReference", "BrowserAccounts", "Username", "BrowserHandoff"]
    }),
    runner: plain(15),
    reach: profiled("two-reviewers"),
    // A first measurement: the merge group's 129 s. The census replaces it.
    weight: 129,
    alone: O.none()
  }),
  Partition.make({
    id: "prove",
    name: "The model's proofs",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["prove"], selection: all, slowShard: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-prove", propertyRuns: "Full" }),
    reach: profiled("prove"),
    // A first measurement: the merge group's 28 s. The census replaces it.
    weight: 28,
    alone: O.none()
  }),
  Partition.make({
    id: "verify",
    name: "The search of the model",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["verify"], selection: all, slowShard: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-verify", propertyRuns: "ShortOnPullRequest" }),
    reach: profiled("verify"),
    // A first measurement: the forced push's 317 s, the merge group having replayed it. The census replaces it.
    weight: 317,
    alone: O.none()
  }),
  Partition.make({
    id: "fold",
    name: "The model against the review region",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["fold"], selection: all, slowShard: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-fold", propertyRuns: "Full" }),
    reach: profiled("fold"),
    // A first measurement: the forced push's 433 s, the merge group having replayed it. The census replaces it.
    weight: 433,
    alone: O.some("the fold and the sample of mutants were given runners apart for their load")
  }),
  Partition.make({
    id: "mutants",
    name: "A sample of the models' mutants",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["mutants:sample"],
      selection: all,
      slowShard: O.none(),
      extras: []
    }),
    runner: modelPart({ times: "turbo-runs-mutants", propertyRuns: "Full" }),
    reach: profiled("fold"),
    // A first measurement: the merge group's 389 s. The census replaces it.
    weight: 389,
    alone: O.some("the fold and the sample of mutants were given runners apart for their load")
  }),
  Partition.make({
    id: "reason",
    name: "The reasoner on the vocabulary",
    required: "Neither",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["reason"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/ontology"] }),
      slowShard: O.none(),
      extras: ["JavaFromPin"]
    }),
    runner: plain(20),
    reach: profiled("reason"),
    // A first measurement: the merge group's 65 s. The census replaces it.
    weight: 65,
    alone: O.some("the reasoner needs Java and its jar")
  })
]
