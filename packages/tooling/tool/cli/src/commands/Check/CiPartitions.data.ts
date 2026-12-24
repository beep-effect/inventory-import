/**
 * The partition table: each job of CI's check as the workflow runs it, and each job of its own a pull request starts
 * beside it (the preview, the Fallow audit, the Fallow similar code review), with the required name it answers to,
 * what it runs, its runner's settings, the profile rule that says which change reaches it and its weight. The
 * workflow's plan job allocates its matrices and lists the started jobs from it (`ci plan --github`), and the pre-push
 * hook selects its steps from the same plan.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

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
 * The halves of the package checks and the catalog's screens: two tasks at a time, one test worker each except the longest pair. Thirty
 * minutes: the documentation site alone takes about thirteen on a two-core runner, and a limit close to a job's own
 * time cancels it on a slow day.
 */
const packageChecks = ({ times, workers = 1 }: { readonly times: string; readonly workers?: number }) =>
  RunnerSettings.make({
    timeoutMinutes: 30,
    concurrency: O.some(2),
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

/** The model's parts: two tasks at a time, no forced run, an hour. */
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
 * The most work, in seconds, that short partitions are packed onto one runner up to.
 *
 * **Details**
 *
 * A job is held to 300 seconds at its 95th percentile, its setup included. A slow runner takes about a minute to set
 * up and half as long again as the median for the work, so work of 160 to 170 seconds is the most that fits.
 *
 * @category constants
 */
export const packingCeiling = 170

const catalogDomain = "@inventory/catalog-domain"
const longest = ["@beep/repo-cli", catalogDomain]
const screens = "@inventory/catalog-web"
const docsSite = "@inventory/docs"
const vocabulary = "@beep/vocabulary"
const driversFolder = "packages/drivers"
const modelingFolder = "packages/foundation/modeling"
const heavyModeling = [
  "@beep/yaml",
  "@beep/markdown",
  "@beep/glob",
  "@beep/annotation",
  "@beep/rdf",
  "@beep/lockfiles",
  "@beep/toml",
  "@beep/epistemics"
]
// The app with the workspaces whose fast tests take longest after it, so the rest of the package checks fits one runner
// beside them.
const appAndLongTests = [
  "@inventory/app",
  "@beep/agent-record",
  "@inventory/model-app",
  "@inventory/patches",
  "@inventory/review",
  "@inventory/client",
  vocabulary,
  "@inventory/catalog-contract"
]
const profiled = (job: PartitionReach.Profiled["job"]) => PartitionReach.cases.Profiled.make({ job })
const all = PackageSelection.cases.All.make({})
const law = (name: string) => `@beep/repo-cli#${name}:check`
const namedRootLaws = (names: ReadonlyArray<string>) =>
  PartitionWork.cases.Laws.make({ shard: "Root", laws: LawSelection.cases.Named.make({ laws: names }) })

/**
 * Earlier job names in reporting windows that span a rename. The partition ids stayed the same.
 *
 * @category constants
 */
export const previousPartitionNames: ReadonlyArray<{ readonly id: Partition["id"]; readonly name: string }> = [
  { id: "laws-ledgers", name: "The root laws, the three longest" },
  { id: "laws-ledgers", name: "The root laws, promises and the ledgers" },
  { id: "laws-scratch", name: "The root laws, the scratchpad's tests" },
  { id: "laws-scratch", name: "The root laws, the shared parse and the scratchpad" },
  { id: "slow-app-first", name: "The app's slow tests, the first half" },
  { id: "slow-others", name: "The app's slow tests, the second half" }
]

/**
 * Every partition of CI's check, in the order the workflow lists its jobs. Except for rows marked as estimates, weights start at
 * p95 on a pull request in the census of the baseline week, the run's own work without the runner's setup. The CLI's
 * tests are cut in two by their files (its vitest.config.ts). Before the journey split the CLI and the reviewers were weighed
 * as each one's own job took on a pull request after that cut, its setup included: their work alone, 224 s and 241 s,
 * let the two share a runner whose job took 497 s, over the ceiling. The other workspaces' package checks and the
 * slow tests are cut by workspace from the jobs of a forced merge group, each weight the job it should take there,
 * its setup included: the tasks' own times in that run, two at a time, and the steps beside them. The root laws are cut
 * by the processor time each took in forced merge groups: a weight is the part's forced work alone on four cores, its
 * setup left out, or its longest law where that takes longer. Two parts whose weights fit under the ceiling share a
 * runner, and each keeps the changes that reach it.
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
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-longest", workers: 2 }),
    reach: profiled("rest"),
    weight: 246,
    alone: O.none()
  }),
  Partition.make({
    id: "cli-tests-second",
    name: "The CLI's tests, the second set",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:second"],
      selection: PackageSelection.cases.Named.make({ packages: ["@beep/repo-cli"] }),
      slowSet: O.none(),
      extras: ["Ripgrep"]
    }),
    runner: packageChecks({ times: "turbo-runs-cli-tests-second", workers: 3 }),
    reach: profiled("rest"),
    weight: 256,
    alone: O.none()
  }),
  Partition.make({
    id: "rest-drivers",
    name: "Check, test and build (drivers)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Under.make({ folders: [driversFolder], except: [] }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-drivers" }),
    reach: profiled("rest"),
    weight: 210,
    alone: O.some("its driver checks need headroom on a dedicated runner as new drivers land")
  }),
  Partition.make({
    id: "rest-modeling-heavy",
    name: "Check, test and build (heaviest modeling)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: heavyModeling }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-modeling-heavy" }),
    reach: profiled("rest"),
    weight: 265,
    alone: O.some("its slowest modeling checks need their own runner under the ceiling")
  }),
  Partition.make({
    id: "rest-modeling",
    name: "Check, test and build (modeling)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Under.make({
        folders: [modelingFolder],
        except: [vocabulary, ...heavyModeling]
      }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest-modeling" }),
    reach: profiled("rest"),
    weight: 190,
    alone: O.some("its modeling checks stay off other runners so the rest stage balances cleanly")
  }),
  Partition.make({
    id: "rest-others",
    name: "Check, test and build (all but the two longest)",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.AllBut.make({
        packages: [screens, ...longest, docsSite, ...appAndLongTests],
        folders: [driversFolder, modelingFolder]
      }),
      extras: []
    }),
    runner: packageChecks({ times: "turbo-runs-rest" }),
    reach: profiled("rest"),
    weight: 280,
    alone: O.none()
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
    weight: 380, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "rest-app",
    name: "Check, test and build of the app and the longest tests",
    required: "Check",
    work: PartitionWork.cases.Packages.make({
      selection: PackageSelection.cases.Named.make({ packages: appAndLongTests }),
      extras: ["StartupCpu", "UiVerification"]
    }),
    runner: packageChecks({ times: "turbo-runs-rest-app" }),
    reach: profiled("rest"),
    weight: 280,
    alone: O.none()
  }),
  Partition.make({
    id: "laws-promises",
    name: "The root laws, promises",
    required: "Check",
    work: namedRootLaws([law("promises")]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-promises" }),
    reach: profiled("rest"),
    weight: 290, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-ledgers",
    name: "The root laws, the ledgers",
    required: "Check",
    work: namedRootLaws([law("ledger-laws")]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-ledgers" }),
    reach: profiled("rest"),
    // 100 s at the median of seven runs whose promises law replayed, its last seconds on one core.
    weight: 90,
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
    weight: 120, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-code",
    name: "The root laws, the code",
    required: "Check",
    work: namedRootLaws([
      law("tags"),
      law("logging-privacy"),
      law("identity"),
      law("process-exits"),
      law("ontology-terms"),
      law("throw"),
      law("switch"),
      law("try"),
      law("locale-format"),
      law("plural-helpers"),
      law("schema-messages")
    ]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-code" }),
    reach: profiled("rest"),
    weight: 130, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-heavy",
    name: "The root laws, the schemas",
    required: "Check",
    work: namedRootLaws([
      law("record-counts"),
      law("model-inputs"),
      law("collections"),
      law("deprecated"),
      law("literal-case")
    ]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-heavy" }),
    reach: profiled("rest"),
    weight: 45, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-operations",
    name: "The root laws, the schema operations",
    required: "Check",
    work: namedRootLaws([law("schema-operations")]),
    runner: laws({ concurrency: 1, times: "turbo-runs-laws-operations" }),
    reach: profiled("rest"),
    // 110 to 156 s in three forced merge groups, already alone in its phase.
    weight: 155,
    alone: O.some("its TypeScript program takes most of the runner's memory: beside configs a runner was lost")
  }),
  Partition.make({
    id: "laws-configs",
    name: "The root laws, the configs",
    required: "Check",
    work: namedRootLaws([law("configs")]),
    runner: laws({ concurrency: 4, times: "turbo-runs-laws-configs" }),
    reach: profiled("rest"),
    weight: 70, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-companions",
    name: "The root laws, the companion links",
    required: "Check",
    work: namedRootLaws([law("companion-links")]),
    runner: laws({ concurrency: 10, times: "turbo-runs-laws-companions", timeoutMinutes: 35 }),
    reach: profiled("rest"),
    weight: 120, // Estimate until the next census.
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
    weight: 100, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "laws-documentation",
    name: "The documentation laws",
    required: "Check",
    work: PartitionWork.cases.Laws.make({ shard: "Documentation", laws: LawSelection.cases.Rest.make({}) }),
    runner: laws({ concurrency: 2, times: "turbo-runs-documentation", timeoutMinutes: 35 }),
    reach: profiled("rest"),
    weight: 459,
    alone: O.some("its compilers would compete with the root laws for the runner's cores")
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
    runner: packageChecks({ times: "turbo-runs-web" }),
    reach: profiled("web"),
    weight: 322,
    alone: O.none()
  }),
  Partition.make({
    id: "slow-grid",
    name: "Slow tests and the data grid",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow", "test:live"],
      selection: PackageSelection.cases.AllBut.make({ packages: ["@inventory/app"], folders: [] }),
      slowSet: O.none(),
      extras: ["DataGrid"]
    }),
    runner: slowTests({ times: "turbo-runs-slow" }),
    reach: profiled("slow"),
    weight: 363,
    alone: O.none()
  }),
  Partition.make({
    id: "slow-app-map-attack",
    name: "The app-map attack slow tests",
    required: "Check",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["test:slow:second"],
      selection: PackageSelection.cases.Named.make({ packages: ["@beep/app-map"] }),
      slowSet: O.none(),
      extras: []
    }),
    runner: slowTests({ times: "turbo-runs-slow-app-map-attack" }),
    reach: profiled("slow"),
    weight: 118, // Estimate from the file's hosted reading until the next census.
    alone: O.none()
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
    weight: 183, // Estimate until the next census.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers")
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
    weight: 183, // Estimate until the next census.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers")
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
    weight: 183, // Estimate until the next census.
    alone: O.some("each set of the app's slow tests needs a dedicated runner with three workers")
  }),
  Partition.make({
    id: "two-reviewers",
    name: "Two reviewers on one draft",
    required: "Check",
    work: PartitionWork.cases.Journeys.make({
      journeys: ["TwoReviewers", "ApiReference", "BrowserAccounts", "BrowserHandoff"]
    }),
    runner: plain(15),
    reach: profiled("two-reviewers"),
    weight: 350, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "journeys-second",
    name: "Username and import series",
    required: "Check",
    work: PartitionWork.cases.Journeys.make({ journeys: ["Username", "ImportSeries"] }),
    runner: plain(15),
    reach: profiled("two-reviewers"),
    weight: 350, // Estimate until the next census.
    alone: O.none()
  }),
  Partition.make({
    id: "prove",
    name: "The model's proofs",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["prove"], selection: all, slowSet: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-prove", propertyRuns: "Full" }),
    reach: profiled("prove"),
    weight: 342,
    alone: O.none()
  }),
  Partition.make({
    id: "verify",
    name: "The search of the model",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["verify"],
      selection: all,
      slowSet: O.none(),
      ahead: O.some(catalogDomain),
      extras: []
    }),
    runner: modelPart({ times: "turbo-runs-verify", propertyRuns: "Full" }),
    reach: profiled("verify"),
    weight: 692,
    alone: O.some("it is one search of the model in one test file, which cannot be divided by file")
  }),
  Partition.make({
    id: "fold",
    name: "The model against the review region",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["fold"], selection: all, slowSet: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-fold", propertyRuns: "Full" }),
    reach: profiled("fold"),
    weight: 178, // Estimate until the next census.
    alone: O.some("the fold and the sample of mutants were given runners apart for their load")
  }),
  Partition.make({
    id: "fold-second",
    name: "The model against the review region, the second set",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({ tasks: ["fold:second"], selection: all, slowSet: O.none(), extras: [] }),
    runner: modelPart({ times: "turbo-runs-fold-second", propertyRuns: "Full" }),
    reach: profiled("fold"),
    weight: 173, // Estimate until the next census.
    alone: O.some("the fold's two sets run on separate runners so neither competes for the other's cores")
  }),
  Partition.make({
    id: "mutants",
    name: "A sample of the models' mutants",
    required: "Proofs",
    work: PartitionWork.cases.Turbo.make({
      tasks: ["mutants:sample"],
      selection: all,
      slowSet: O.none(),
      ahead: O.some(catalogDomain),
      extras: []
    }),
    runner: modelPart({ times: "turbo-runs-mutants", propertyRuns: "Full", workers: O.some(2) }),
    reach: profiled("fold"),
    weight: 400, // Estimate until the next census.
    alone: O.some("the fold and the sample of mutants were given runners apart for their load")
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
    weight: 79,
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
  // A pull request and a merge group skip it with no runner when their whole change is documents only: the one row
  // a merge group reads its change for, until a merge group's selection reads it for every row.
  // decision: a-documents-only-change-skips-the-similar-code-review-with-no-runner
  Partition.make({
    id: "similar-code-review",
    name: "Fallow similar code review",
    required: "Itself",
    work: PartitionWork.cases.Started.make({ job: "similar-code-review" }),
    runner: plain(45),
    reach: PartitionReach.cases.GroupChange.make({ job: "fallow" }),
    weight: 972,
    alone: O.some("it runs fallow's local model over the changed functions")
  })
]
