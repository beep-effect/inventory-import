/**
 * The partition table: each job of CI's check as the workflow runs it, and each job of its own a pull request starts
 * beside it (the preview, the Fallow audit) and the night's scan for similar functions, with the required name it answers to,
 * what it runs, its runner's settings, the profile rule that says which change reaches it and its weight. The
 * workflow's plan job allocates its matrices and lists the started jobs from it (`ci plan --github`), and the pre-push
 * hook selects its steps from the same plan.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { MatrixJob } from "./CiPartition.schema.ts"
import {
  LawSelection,
  PackageSelection,
  Partition,
  PartitionReach,
  PartitionWork,
  RunnerSettings,
  SlowSet
} from "./CiPartition.schema.ts"

/**
 * The package checks and the catalog's screens: three tasks at a time by default (the app runs two tasks with three
 * test workers), one test worker each except the CLI, the catalog's domain, the CLI's second and third test sets, the
 * app, the app's tests of the page, and the catalog's screens, which take three, the slowest modeling packages, the app's
 * companions and the other workspaces, which take two, and the agent record, which takes four. Thirty minutes, since a
 * limit close to a job's own time cancels it on a slow day.
 */
const packageChecks = ({
  times,
  concurrency = 3,
  workers = 1
}: {
  readonly times: string
  readonly concurrency?: number
  readonly workers?: number
}) =>
  RunnerSettings.make({
    timeoutMinutes: 30,
    concurrency: O.some(concurrency),
    vitestWorkers: O.some(workers),
    forced: true,
    sharedCache: true,
    continueOnFailure: true,
    propertyRuns: "ShortWhileNoCache",
    readsRuns: false,
    times: O.some(times)
  })

/** The slow tests: two tasks at a time, two test workers by default (three for the app's sets), 25 minutes. */
const slowTests = ({ times, workers = 2 }: { readonly times: string; readonly workers?: number }) =>
  RunnerSettings.make({
    timeoutMinutes: 25,
    concurrency: O.some(2),
    vitestWorkers: O.some(workers),
    forced: true,
    sharedCache: true,
    continueOnFailure: true,
    propertyRuns: "Full",
    readsRuns: false,
    times: O.some(times)
  })

/** The model's parts: two tasks at a time, an hour. */
const modelPart = ({
  times,
  propertyRuns,
  workers = O.none<number>()
}: {
  readonly times: string
  readonly workers?: O.Option<number>
  readonly propertyRuns: RunnerSettings["propertyRuns"]
}) =>
  RunnerSettings.make({
    timeoutMinutes: 60,
    concurrency: O.some(2),
    vitestWorkers: workers,
    forced: false,
    sharedCache: true,
    continueOnFailure: true,
    propertyRuns,
    readsRuns: false,
    times: O.some(times)
  })

/**
 * The root laws' runner: the laws' own width, one test worker, and the workflow runs the ledgers' base is read from.
 * Fifteen minutes is far above the five a job is held to, so a slow runner still reports what it found.
 */
const laws = ({
  concurrency,
  times,
  timeoutMinutes = 15
}: {
  readonly concurrency: number
  readonly times: string
  readonly timeoutMinutes?: number
}) =>
  RunnerSettings.make({
    timeoutMinutes,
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
 * The most work, in seconds, that short partitions are packed onto one runner up to, for each job.
 *
 * **Details**
 *
 * A job is held to 300 seconds at its 95th percentile, its setup included. A slow runner takes about a minute to set
 * up and half as long again as the median for the work, so work of 160 to 170 seconds is the most that fits. The laws
 * keep four cores busy throughout, so a slow runner costs them the most, and theirs is lower. The
 * model's is just high enough for the catalog's sample of mutants and the proofs, which run one after the other. That
 * job is the closest to the limit of the model's, so nothing more fits beside it.
 *
 * @category constants
 */
export const packingCeilings: { readonly [Job in MatrixJob]: number } = {
  laws: 140,
  parts: 170,
  model: 190,
  reason: 170
}

// decision: jobs-that-only-fetch-results-share-runners-on-main
/**
 * The most seconds of `replay` that partitions which only fetch stored results are packed onto one runner up to.
 *
 * **Details**
 *
 * With a setup of 45 seconds a row this full takes about three minutes, so a runner half as slow again still ends it
 * within the 300 seconds a job is held to.
 *
 * @category constants
 */
export const replayCeiling = 130

/**
 * The tasks turbo runs again on every run, by id, whose time each partition's `replay` holds: the check of the installed
 * patches, the generated tests and the app's one live test.
 *
 * **Gotchas**
 *
 * A partition that plans any other task turbo never stores is taken to do work, and keeps the runner its weight gives it.
 *
 * @category constants
 */
export const replayedWork: ReadonlyArray<string> = [
  "@inventory/patches#patches:installed",
  "@inventory/patches#generated:write",
  "@inventory/app#test:live"
]

const repoCli = "@beep/repo-cli"
const catalogDomain = "@inventory/catalog-domain"
const accessDomain = "@inventory/access-domain"
const appPackage = "@inventory/app"
const accessHost = "@inventory/access-host"
const githubActions = "@beep/github-actions"
const agentRecord = "@beep/agent-record"
const screens = "@inventory/catalog-web"
const docsSite = "@inventory/docs"
const vocabulary = "@beep/vocabulary"
const driversFolder = "packages/drivers"
const modelingFolder = "packages/foundation/modeling"
const heavyModeling = ["@beep/yaml", "@beep/markdown", "@beep/glob", "@beep/rdf", "@beep/lockfiles", "@beep/toml"]
// The longest of the workspaces that ran beside the app before it was given a runner of its own, joined by
// github-actions from drivers and by the access screens and the infrastructure package from the other workspaces, whose
// runners had less room.
const appCompanions = [
  "@inventory/model-app",
  "@inventory/patches",
  "@inventory/review",
  githubActions,
  "@inventory/access-web",
  "@beep/infra"
]
// Workspaces short enough to share the runner of another short partition, three of them once the app's companions.
const shortPackages = [
  "@inventory/data-table",
  "@beep/config-file",
  "@inventory/client",
  "@inventory/catalog-contract",
  vocabulary
]
// Workspaces outside the modeling folder that run with the modeling packages, so `rest-others` keeps within a runner.
const movedToModeling = ["@beep/app-map", "@beep/file-processing", "@beep/langextract"]
// Workspaces that run with the slowest modeling packages, whose runner has room for them. Beside them the tests of the
// catalog's local store, which hold a runner for longest, had too little of its four cores.
const movedToHeavyModeling = [
  "@inventory/access-host",
  "@inventory/catalog-host",
  "@inventory/ontology",
  "@beep/nlp-processing"
]
// A modeling package that runs with the drivers, whose runner has room for it.
const movedToDrivers = ["@beep/epistemics"]
const profiled = (job: PartitionReach.Profiled["job"]) => PartitionReach.cases.Profiled.make({ job })
const all = PackageSelection.cases.All.make({})
const law = (name: string) => `@beep/repo-cli#${name}:check`
const namedRootLaws = (names: ReadonlyArray<string>) =>
  PartitionWork.cases.Laws.make({ shard: "Root", laws: LawSelection.cases.Named.make({ laws: names }) })

/**
 * Earlier job names in reporting windows that span a rename or split. `id` names the primary partition whose settings
 * and times artifact the historical job answers to; `ids` names every partition the earlier job's work went to, so
 * relevance and replay treat the job as reached whenever any of them is allocated. `former` is the id of a partition
 * that was folded into another: the earlier job kept its times under that id.
 *
 * @category constants
 */
export const previousPartitionNames: ReadonlyArray<{
  readonly id: Partition["id"]
  readonly ids: A.NonEmptyReadonlyArray<Partition["id"]>
  readonly name: string
  readonly former?: string
}> = [
  {
    id: "laws-ledgers",
    ids: ["laws-ledgers", "laws-promises", "laws-scratch"],
    name: "The root laws, the three longest"
  },
  { id: "laws-ledgers", ids: ["laws-ledgers", "laws-promises"], name: "The root laws, promises and the ledgers" },
  { id: "laws-scratch", ids: ["laws-scratch"], name: "The root laws, the scratchpad's tests" },
  { id: "laws-scratch", ids: ["laws-scratch"], name: "The root laws, the shared parse and the scratchpad" },
  {
    id: "slow-app-first",
    ids: ["slow-app-first", "slow-others", "slow-app-third", "slow-app-fourth"],
    name: "The app's slow tests, the first half"
  },
  {
    id: "slow-others",
    ids: ["slow-app-first", "slow-others", "slow-app-third", "slow-app-fourth"],
    name: "The app's slow tests, the second half"
  },
  {
    id: "rest-longest",
    ids: ["rest-longest", "rest-catalog-domain", "cli-tests-third"],
    name: "Check, test and build of the CLI and the catalog's domain"
  },
  { id: "rest-longest", ids: ["rest-longest", "cli-tests-third"], name: "Check, test and build of the CLI" },
  {
    id: "cli-tests-second",
    ids: ["cli-tests-second", "cli-tests-third"],
    name: "The CLI's tests, the second set"
  },
  {
    id: "rest-others",
    ids: ["rest-others", "rest-modeling", "rest-modeling-heavy", "rest-short", "rest-app-companions"],
    name: "Check, test and build (all but the two longest)"
  },
  {
    id: "rest-app",
    ids: ["rest-app", "app-tests-second", "rest-app-companions", "rest-agent-record", "rest-short"],
    name: "Check, test and build of the app and the longest tests"
  },
  {
    id: "rest-app-companions",
    ids: ["rest-app-companions", "rest-agent-record", "rest-short"],
    name: "Check, test and build of the app's companions and github-actions"
  },
  {
    id: "rest-drivers",
    ids: ["rest-drivers", "rest-app-companions"],
    name: "Check, test and build (drivers)"
  },
  {
    id: "rest-modeling-heavy",
    ids: ["rest-modeling-heavy", "rest-drivers"],
    name: "Check, test and build (heaviest modeling)"
  },
  {
    id: "rest-short",
    ids: ["rest-short"],
    name: "Check, test and build of the data table and the config file reader"
  },
  {
    id: "slow-grid",
    ids: ["slow-grid", "slow-cli-access", "slow-app-map-attack", "rest-app"],
    name: "Slow tests and the data grid"
  },
  {
    id: "slow-grid",
    ids: ["slow-grid", "rest-app"],
    name: "Slow tests (app-map, small packages and the data grid)"
  },
  {
    id: "journeys-second",
    ids: ["two-reviewers", "journeys-second"],
    name: "Username and import series"
  },
  { id: "verify", ids: ["verify", "verify-access"], name: "The search of the model" },
  { id: "verify", ids: ["verify"], name: "The search of the catalog's model" },
  { id: "verify", ids: ["verify"], name: "The search of the other models", former: "verify-others" },
  { id: "mutants", ids: ["mutants", "mutants-catalog"], name: "A sample of the models' mutants" }
]

/**
 * Every partition of CI's check, in the order the workflow lists its jobs. Every weight is the partition's forced work
 * in seconds without the runner's setup, comparable with `packingCeilings`; rows not yet measured at their current split
 * or width are marked as estimates. The exception is the three started jobs (`preview`, `fallow-audit`,
 * `similar-code-review`), which are whole jobs and are never packed. The root laws are cut by the processor time each
 * took in forced merge groups: a weight is the part's forced work alone on four cores, its setup left out, or its
 * longest law where that takes longer. Two parts whose weights fit under the ceiling share a runner, and each keeps
 * the changes that reach it.
 *
 * **Details**
 *
 * `replay` is a median of pushes that fetched every result: turbo's time (about 11 seconds where the generated tests are
 * written, one to three elsewhere) and the steps beside it. A part whose work is mostly such steps has none, nor have the
 * laws, whose reasons to run alone are the memory one process takes.
 *
 * @category constants
 */
export const partitions: ReadonlyArray<Partition> = [
  Partition.make({
    id: "rest-longest",
    name: "Check, test and build of the CLI, the first of three sets of tests",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: [repoCli] }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-longest", concurrency: 3, workers: 3 }),
    reach: profiled("rest"),
    weight: 170, // Estimate until the next census.
    alone: O.none(),
    replay: O.some(14)
  }),
  Partition.make({
    id: "rest-catalog-domain",
    name: "Check, test and build of the catalog's domain",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: [catalogDomain] }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-catalog-domain", concurrency: 3, workers: 3 }),
    reach: profiled("rest"),
    weight: 80, // Estimate until the next census.
    alone: O.none(),
    replay: O.some(14)
  }),
  Partition.make({
    id: "cli-tests-second",
    name: "The CLI's tests, the second of three sets",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:second"],
      selection: PackageSelection.cases.Named.make({ packages: [repoCli] }),
      slowSet: O.none(),
      extras: ["Ripgrep"]
    }),
    runner: packageChecks({ times: "turbo-runs-cli-tests-second", concurrency: 3, workers: 3 }),
    reach: profiled("rest"),
    weight: 170, // Estimate until the next census.
    alone: O.none(),
    replay: O.some(15)
  }),
  Partition.make({
    id: "cli-tests-third",
    name: "The CLI's tests, the third of three sets",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:third"],
      selection: PackageSelection.cases.Named.make({ packages: [repoCli] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-cli-tests-third", concurrency: 3, workers: 3 }),
    reach: profiled("rest"),
    weight: 60, // Estimate until the next census.
    alone: O.none(),
    replay: O.some(14)
  }),
  Partition.make({
    id: "rest-drivers",
    name: "Check, test and build (drivers but github-actions)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Under.make({
        folders: [driversFolder],
        except: [githubActions],
        packages: movedToDrivers
      }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-drivers" }),
    reach: profiled("rest"),
    weight: 150, // Estimate until the next census.
    alone: O.some("its driver checks need headroom on a dedicated runner as new drivers land"),
    replay: O.some(20)
  }),
  Partition.make({
    id: "rest-modeling-heavy",
    name: "Check, test and build (the slowest modeling packages)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: [...heavyModeling, ...movedToHeavyModeling] }),
      extras: []
    }),
    // Few packages with long tests, and turbo may start the longest last. With one worker each, that one held the
    // runner alone for 100 seconds and more, on one core of four.
    runner: packageChecks({ times: "turbo-runs-rest-modeling-heavy", concurrency: 2, workers: 2 }),
    reach: profiled("rest"),
    weight: 165, // Estimate until the next census.
    alone: O.some("its slowest modeling checks need their own runner under the ceiling"),
    replay: O.some(17)
  }),
  Partition.make({
    id: "rest-modeling",
    name: "Check, test and build (modeling)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Under.make({
        folders: [modelingFolder],
        except: [vocabulary, ...heavyModeling, ...movedToDrivers],
        packages: movedToModeling
      }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-modeling" }),
    reach: profiled("rest"),
    weight: 170, // Estimate until the next census.
    alone: O.some("its modeling checks stay off other runners so the rest stage balances cleanly"),
    replay: O.some(17)
  }),
  Partition.make({
    id: "rest-others",
    name: "Check, test and build (other workspaces)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.AllBut.make({
        packages: [
          screens,
          repoCli,
          catalogDomain,
          docsSite,
          appPackage,
          ...appCompanions,
          agentRecord,
          ...movedToModeling,
          ...movedToHeavyModeling,
          ...shortPackages
        ],
        folders: [driversFolder, modelingFolder]
      }),
      extras: []
    }),
    // Two test workers: catalog-local's tests take two to three minutes on one, and turbo sometimes starts them late.
    runner: packageChecks({ times: "turbo-runs-rest", workers: 2 }),
    reach: profiled("rest"),
    weight: 150, // Estimate until the next census.
    alone: O.none(),
    replay: O.some(20)
  }),
  Partition.make({
    id: "rest-short",
    name: "Check, test and build of the short packages",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: shortPackages }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-short" }),
    reach: profiled("rest"),
    weight: 70, // Median of four forced hosted runs.
    alone: O.none(),
    replay: O.some(15)
  }),
  Partition.make({
    id: "rest-docs",
    name: "Check, test and build of the documentation site",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: [docsSite] }),
      extras: ["StaticReference"]
    }),
    runner: packageChecks({ times: "turbo-runs-rest-docs" }),
    reach: profiled("rest"),
    weight: 155, // Derived: the model of the published modules (about 105), the pages and their browser test (about 50).
    alone: O.none(),
    replay: O.some(31)
  }),
  Partition.make({
    id: "rest-app",
    name: "Check, test and build of the app",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: [appPackage] }),
      extras: ["StartupCpu", "UiVerification", "DataGrid"]
    }),
    runner: packageChecks({ times: "turbo-runs-rest-app", concurrency: 2, workers: 3 }),
    reach: profiled("rest"),
    weight: 170, // Derived: its hosted work without the tests of the page (about 140), then typing on the grid (about 30).
    alone: O.none(),
    replay: O.some(68)
  }),
  Partition.make({
    id: "app-tests-second",
    name: "The app's tests of the page",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:second"],
      selection: PackageSelection.cases.Named.make({ packages: [appPackage] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-app-tests-second", concurrency: 3, workers: 3 }),
    reach: profiled("rest"),
    weight: 70, // Derived from its files' hosted times on three workers, with the generated tests' one task.
    alone: O.none(),
    replay: O.some(14)
  }),
  Partition.make({
    id: "rest-app-companions",
    name: "Check, test and build of the app's longest companions and github-actions",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: appCompanions }),
      extras: []
    }),
    // Few packages with long tests, each with two test workers.
    runner: packageChecks({ times: "turbo-runs-rest-app-companions", workers: 2 }),
    reach: profiled("rest"),
    weight: 150, // Estimate: 86 in a forced merge group, before the infrastructure package, whose tests take 90 there.
    alone: O.none(),
    replay: O.some(15)
  }),
  Partition.make({
    id: "rest-agent-record",
    name: "Check, test and build of the agent record",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: [agentRecord] }),
      extras: []
    }),
    // One package whose tests took 185 seconds beside the app's companions, on two workers and often started last.
    runner: packageChecks({ times: "turbo-runs-rest-agent-record", concurrency: 2, workers: 4 }),
    reach: profiled("rest"),
    weight: 95, // The two merge groups that ran it whole took 89 and 96.
    alone: O.none(),
    replay: O.some(15)
  }),
  Partition.make({
    id: "laws-promises",
    name: "The root laws, promises",
    required: "Check",
    work: namedRootLaws([law("promises")]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-promises" }),
    reach: profiled("rest"),
    weight: 161, // Measured uncached forced work in hosted run.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-ledgers",
    name: "The root laws, the ledgers",
    required: "Check",
    work: namedRootLaws([law("ledger-laws")]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-ledgers" }),
    reach: profiled("rest"),
    weight: 54, // From the processor time it takes alone on a hosted runner.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-scratch",
    name: "The root laws, the shared parse, the scratchpad and the tests' configs",
    required: "Check",
    work: namedRootLaws([
      law("shared-laws"),
      law("scratch-tests"),
      law("scratch"),
      law("scratch-lint"),
      law("configs-tests")
    ]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-scratch" }),
    reach: profiled("rest"),
    weight: 175, // Median of three forced hosted runs: configs-tests ends each of them.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-code",
    name: "The root laws, the code",
    required: "Check",
    work: namedRootLaws([
      law("tags"),
      law("identity"),
      law("process-exits"),
      law("throw"),
      law("switch"),
      law("try"),
      law("locale-format"),
      law("plural-helpers"),
      law("schema-messages")
    ]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-code" }),
    reach: profiled("rest"),
    weight: 45, // From the processor time it takes alone on a hosted runner.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-heavy",
    name: "The root laws, the schemas",
    required: "Check",
    work: namedRootLaws([
      law("record-counts"),
      law("model-inputs"),
      law("test-reads"),
      law("collections"),
      law("deprecated"),
      law("literal-case"),
      law("utf8-byte-size"),
      law("misused-spread"),
      law("discarded-nested-effect"),
      law("logging-privacy"),
      law("ontology-terms")
    ]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-heavy" }),
    reach: profiled("rest"),
    weight: 126, // From the processor time it takes alone on a hosted runner.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-operations",
    name: "The root laws, the schema operations",
    required: "Check",
    work: namedRootLaws([law("schema-operations")]),
    runner: laws({ concurrency: 1, times: "turbo-runs-laws-operations" }),
    reach: profiled("rest"),
    weight: 130, // Measured uncached forced work in hosted run.
    alone: O.some("its TypeScript program takes most of the runner's memory: beside configs a runner was lost")
  }),
  Partition.make({
    id: "laws-configs",
    name: "The root laws, the configs",
    required: "Check",
    work: namedRootLaws([law("configs")]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-configs" }),
    reach: profiled("rest"),
    weight: 100, // From the processor time it takes alone on a hosted runner.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-companions",
    name: "The root laws, the companion links",
    required: "Check",
    work: namedRootLaws([law("companion-links")]),
    runner: laws({ concurrency: 10, times: "turbo-runs-laws-companions", timeoutMinutes: 35 }),
    reach: profiled("rest"),
    weight: 105, // Measured uncached forced work in hosted run.
    alone: O.some("the combined documentation job reached 13.8 GiB resident in run 51544776845")
  }),
  // The one part of the laws a change of documents alone runs. A law that reads a document stays here, unnamed above.
  Partition.make({
    id: "laws-root",
    name: "The root laws",
    required: "Check",
    work: PartitionWork.cases.Laws.make({ shard: "Root", laws: LawSelection.cases.Rest.make({}) }),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws" }),
    reach: PartitionReach.cases.Every.make({}),
    weight: 163, // From its processor time in three hosted runs; patches:prove proves two patches at once.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-documentation",
    name: "The documentation laws",
    required: "Check",
    work: PartitionWork.cases.Laws.make({ shard: "Documentation", laws: LawSelection.cases.Rest.make({}) }),
    runner: laws({ concurrency: 2, times: "turbo-runs-documentation", timeoutMinutes: 35 }),
    reach: profiled("rest"),
    weight: 160, // Derived: one TypeScript pass over the workspace (about 135), then the laws in one process.
    alone: O.some("its TypeScript pass over the whole workspace takes most of the runner's memory")
  }),
  Partition.make({
    id: "web",
    name: "Check and test the catalog's screens",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["check", "lint", "test"],
      selection: PackageSelection.cases.Named.make({ packages: [screens] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-web", workers: 3 }),
    reach: profiled("web"),
    weight: 78, // Its hosted work at one test worker, scaled to three workers, with the generated tests' one task.
    alone: O.none(),
    replay: O.some(14)
  }),
  Partition.make({
    id: "slow-grid",
    name: "Slow tests (app-map and small packages)",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow", "test:live"],
      selection: PackageSelection.cases.AllBut.make({ packages: [appPackage, repoCli, accessHost], folders: [] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow" }),
    reach: profiled("slow"),
    weight: 140, // Median of nine forced hosted runs, which took 107 to 181.
    alone: O.none(),
    replay: O.some(18)
  }),
  Partition.make({
    id: "slow-cli-access",
    name: "Slow tests (CLI and access host)",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow", "test:live"],
      selection: PackageSelection.cases.Named.make({ packages: [repoCli, accessHost] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow-cli-access" }),
    reach: profiled("slow"),
    weight: 178, // From the hosted times of both tasks, each beside other work.
    alone: O.none(),
    replay: O.some(2)
  }),
  Partition.make({
    id: "slow-app-map-attack",
    name: "The app-map attack slow tests",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow:second"],
      selection: PackageSelection.cases.Named.make({ packages: ["@beep/app-map"] }),
      slowSet: O.none(),
      extras: ["SystemChrome"]
    }),
    runner: slowTests({ times: "turbo-runs-slow-app-map-attack" }),
    reach: profiled("slow"),
    weight: 95, // From the two merge groups that ran it with nothing beside it: 86 and 95.
    alone: O.none(),
    replay: O.some(3)
  }),
  Partition.make({
    id: "slow-others",
    name: "The app's slow tests, the second set",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow", "test:live"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/app"] }),
      slowSet: O.some(SlowSet.make({ set: "second", package: "@inventory/app", task: "test:slow" })),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow-others", workers: 3 }),
    reach: profiled("slow"),
    weight: 160, // From its files' median hosted times on three workers.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers"),
    replay: O.some(12)
  }),
  Partition.make({
    id: "slow-app-first",
    name: "The app's slow tests, the first set",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/app"] }),
      slowSet: O.some(SlowSet.make({ set: "first", package: "@inventory/app", task: "test:slow" })),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow-2", workers: 3 }),
    reach: profiled("slow"),
    weight: 156, // From its files' median hosted times on three workers.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers"),
    replay: O.some(2)
  }),
  Partition.make({
    id: "slow-app-third",
    name: "The app's slow tests, the third set",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/app"] }),
      slowSet: O.some(SlowSet.make({ set: "third", package: "@inventory/app", task: "test:slow" })),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow-3", workers: 3 }),
    reach: profiled("slow"),
    weight: 152, // From its files' median hosted times on three workers.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers"),
    replay: O.some(2)
  }),
  Partition.make({
    id: "slow-app-fourth",
    name: "The app's slow tests, the fourth set",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/app"] }),
      slowSet: O.some(SlowSet.make({ set: "fourth", package: "@inventory/app", task: "test:slow" })),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow-4", workers: 3 }),
    reach: profiled("slow"),
    weight: 156, // From its files' median hosted times on three workers.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers"),
    replay: O.some(2)
  }),
  Partition.make({
    id: "two-reviewers",
    name: "Two reviewers on one draft",
    required: "Check",
    work: PartitionWork.cases.Journeys.make({
      journeys: ["TwoReviewers", "Username"],
      extras: []
    }),
    runner: plain(15),
    reach: profiled("two-reviewers"),
    weight: 170, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "journeys-second",
    name: "Import series and API reference",
    required: "Check",
    work: PartitionWork.cases.Journeys.make({
      journeys: ["ImportSeries"],
      extras: []
    }),
    runner: plain(15),
    reach: profiled("two-reviewers"),
    weight: 184, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "journeys-third",
    name: "Browser accounts and handoff",
    required: "Check",
    work: PartitionWork.cases.Journeys.make({
      journeys: ["BrowserAccounts", "BrowserHandoff"],
      extras: []
    }),
    runner: plain(15),
    reach: profiled("two-reviewers"),
    weight: 107, // Measured BrowserAccounts and BrowserHandoff steps.
    alone: O.none()
  }),
  Partition.make({
    id: "prove",
    name: "The model's proofs",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["prove"], selection: all, slowSet: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-prove", propertyRuns: "Full" }),
    reach: profiled("prove"),
    weight: 45, // Measured hosted work. Above 50 it no longer fits beside mutants-catalog and takes a runner more.
    alone: O.none(),
    replay: O.some(2)
  }),
  Partition.make({
    id: "verify",
    name: "The search of the catalog's and the smaller models",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["verify"],
      selection: PackageSelection.cases.AllBut.make({ packages: [accessDomain], folders: [] }),
      slowSet: O.none(),
      extras: []
    }),
    // All three searches start at once. Two at a time, the longest could wait for a short one and end last.
    runner: RunnerSettings.make(
      Struct.assign(modelPart({ times: "turbo-runs-verify", propertyRuns: "Full" }), { concurrency: O.some(3) })
    ),
    reach: profiled("verify"),
    weight: 200, // Median of six forced hosted runs, four of them on the slowest processor.
    alone: O.some("the catalog's search is one test file, and the smaller models' searches run beside it"),
    replay: O.some(2)
  }),
  Partition.make({
    id: "verify-access",
    name: "The search of the access model",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["verify"],
      selection: PackageSelection.cases.Named.make({ packages: [accessDomain] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: modelPart({ times: "turbo-runs-verify-access", propertyRuns: "Full" }),
    reach: profiled("verify"),
    weight: 175, // Median of six forced hosted runs, with the long walks beside the search in a test file of their own.
    alone: O.none(),
    replay: O.some(2)
  }),
  Partition.make({
    id: "fold",
    name: "The model against the review region",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["fold"], selection: all, slowSet: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-fold", propertyRuns: "Full" }),
    reach: profiled("fold"),
    weight: 178, // Estimate until the next census.
    alone: O.some("the fold and the sample of mutants were given runners apart for their load"),
    replay: O.some(2)
  }),
  Partition.make({
    id: "fold-second",
    name: "The model against the review region, the second set",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["fold:second"], selection: all, slowSet: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-fold-second", propertyRuns: "Full" }),
    reach: profiled("fold"),
    weight: 173, // Estimate until the next census.
    alone: O.some("the fold's two sets run on separate runners so neither competes for the other's cores"),
    replay: O.some(2)
  }),
  Partition.make({
    id: "mutants",
    name: "A sample of the other models' mutants",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["mutants:sample"],
      selection: PackageSelection.cases.AllBut.make({ packages: [catalogDomain], folders: [] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: modelPart({ times: "turbo-runs-mutants", propertyRuns: "Full", workers: O.some(2) }),
    reach: profiled("fold"),
    weight: 165, // Estimate until the next census.
    alone: O.some("the fold and the sample of mutants were given runners apart for their load"),
    replay: O.some(3)
  }),
  Partition.make({
    id: "mutants-catalog",
    name: "A sample of the catalog model's mutants",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["mutants:sample"],
      selection: PackageSelection.cases.Named.make({ packages: [catalogDomain] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: modelPart({ times: "turbo-runs-mutants-catalog", propertyRuns: "Full", workers: O.some(2) }),
    reach: profiled("fold"),
    weight: 140, // Median of twelve merge groups. The proofs that share its runner start when it ends.
    alone: O.none(),
    replay: O.some(2)
  }),
  Partition.make({
    id: "reason",
    name: "The reasoner on the vocabulary",
    required: "Neither",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["reason"],
      selection: PackageSelection.cases.Named.make({ packages: ["@inventory/ontology"] }),
      slowSet: O.none(),
      extras: ["JavaFromPin"]
    }),
    runner: plain(20),
    reach: profiled("reason"),
    weight: 50, // Slowest measured run across merge groups.
    alone: O.some("the reasoner needs Java and its jar")
  }),
  // The jobs of their own a pull request starts, each by the profile rule its job asked before the plan. They were
  // never in the census of the workflow's jobs: each weight is the longest of its job's runs on six code pull
  // requests, setup included.
  // decision: the-preview-and-the-fallow-jobs-move-into-ci
  Partition.make({
    id: "preview",
    name: "Preview",
    required: "Neither",
    work: PartitionWork.cases.Started.make({ job: "preview" }),
    runner: plain(45),
    reach: PartitionReach.cases.PullRequests.make({ job: "preview" }),
    weight: 81,
    alone: O.some("it deploys the pull request's stage with the preview environment's secrets")
  }),
  Partition.make({
    id: "fallow-audit",
    name: "Fallow audit",
    required: "Neither",
    work: PartitionWork.cases.Started.make({ job: "audit" }),
    runner: plain(15),
    reach: PartitionReach.cases.PullRequests.make({ job: "fallow" }),
    weight: 80,
    alone: O.some("it writes the pull request's comments and check run")
  }),
  // The night scans the whole repository and lists the pairs that have no verdict. Nothing waits for it.
  // decision: similar-code-is-reported-at-night-and-blocks-nothing
  Partition.make({
    id: "similar-code-review",
    name: "Fallow similar code review",
    required: "Neither",
    work: PartitionWork.cases.Started.make({ job: "similar-code-review" }),
    runner: plain(45),
    reach: PartitionReach.cases.Night.make({}),
    weight: 169, // Estimate from the hosted run until the next census.
    alone: O.some("it runs fallow's local model over the repository's functions")
  })
]
