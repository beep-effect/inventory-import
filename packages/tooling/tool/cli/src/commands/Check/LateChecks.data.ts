/**
 * The checks of `ci.yml` that did not run at the edit: each refusing step, and the Fallow audit, which
 * refuses through an Action and has no step name.
 *
 * **Details**
 *
 * The census observes jobs. Keep the before week at that grain, including setup failures.
 * A step may occur in several jobs and a job may run several steps. The law checks both lists.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { $I } from "../../internal/identity.ts"
import { PressureStage } from "./Pressure.schema.ts"

/**
 * One late check: its name, the stage that first refuses it, and its share of the before week's refusals
 *
 * @see {@link LateCheck.Encoded} for fields such as `check` and `stage`
 * @category models
 */
export class LateCheck extends S.Opaque<LateCheck, { readonly brand: unique symbol }>()(
  S.Struct({
    check: S.NonEmptyString.pipe(S.annotateKey({ description: "The check, as the step is named in ci.yml" })),
    stage: PressureStage.pipe(S.annotateKey({ description: "The stage that first refuses it" })),
    share: S.Finite.pipe(
      S.annotateKey({
        description: "Its share of the before week's late refusals; none until that week is read"
      }),
      S.OptionFromOptionalKey
    )
  }).pipe(
    $I.annotate("LateCheck", {
      description:
        "One late check: its name, the stage that first refuses it, and its share of the before week's refusals"
    })
  )
) {}

export declare namespace LateCheck {
  /**
   * `LateCheck` as it is written.
   *
   * @see {@link LateCheck} for the schema that checks fields such as `check` and `stage`
   * @category models
   */
  export interface Encoded {
    readonly check: string
    readonly stage: PressureStage.Encoded
    readonly share?: number
  }
}

/**
 * One refusing step of ci.yml: a late check whose share is never missing
 *
 * @see {@link LateStep.Encoded} for fields such as `check` and `share`
 * @category models
 */
export class LateStep extends S.Opaque<LateStep, { readonly brand: unique symbol }>()(
  S.Struct(
    Struct.assign(LateCheck.fields, {
      share: S.Finite.pipe(
        S.annotateKey({
          description: "Its share of the before week's late refusals; 0 for a step that week did not have"
        })
      )
    })
  ).pipe(
    $I.annotate("LateStep", {
      description: "One refusing step of ci.yml: a late check whose share is never missing"
    })
  )
) {}

export declare namespace LateStep {
  /**
   * `LateStep` as it is written.
   *
   * @see {@link LateStep} for the schema that checks fields such as `check` and `share`
   * @category models
   */
  export interface Encoded {
    readonly check: string
    readonly stage: PressureStage.Encoded
    readonly share: number
  }
}

// Failed jobs from the December 10–17 UTC census, including every matrix partition.
// Use today's job names for the late-check law. A job's failures are those of its partition as it was cut that week:
// laws-ledgers still ran promises, laws-heavy still ran configs and the schema operations, and laws-root still ran the
// code's laws. The jobs cut from them since, the companion links and the second journeys have no recorded refusals.
const beforeWeek = [
  ["The root laws", 321],
  ["Fallow similar code review", 306],
  ["The root laws, the schemas", 299],
  ["The root laws, the ledgers", 235],
  ["Check, test and build (other workspaces)", 199],
  ["Fallow audit", 174],
  ["The documentation laws", 156],
  ["Check, test and build of the CLI, the first of three sets of tests", 128],
  ["Check, test and build of the app", 114],
  ["Slow tests (app-map, small packages and the data grid)", 68],
  ["The CLI's tests, the second of three sets", 35],
  ["The search of the catalog's and the smaller models", 35],
  ["Check and test the catalog's screens", 32],
  ["Check, test and build (drivers but github-actions)", 32],
  ["The app's slow tests, the first set", 30],
  ["The plan of this run", 28],
  ["A sample of the other models' mutants", 22],
  ["The model's proofs", 22],
  ["The app's slow tests, the second set", 20],
  ["The root laws, the shared parse, the scratchpad and the tests' configs", 20],
  ["Two reviewers on one draft", 18],
  ["Preview", 16],
  ["Check, test and build of the documentation site", 4],
  ["Domain verification", 3],
  ["The reasoner on the vocabulary", 3],
  ["The model against the review region", 2],
  ["Check, test and build (the slowest modeling packages)", 1],
  ["Check, test and build (modeling)", 1],
  ["The root laws, promises", 0],
  ["The root laws, the code", 0],
  ["The root laws, the schema operations", 0],
  ["The root laws, the configs", 0],
  ["The root laws, the companion links", 0],
  ["Import series and API reference", 0],
  ["The app's slow tests, the third set", 0],
  ["The app's slow tests, the fourth set", 0],
  ["The model against the review region, the second set", 0],
  ["The app-map attack slow tests", 0],
  ["Check, test and build of the catalog's domain", 0],
  ["Check, test and build of the app's longest companions and github-actions", 0],
  ["Check, test and build of the agent record", 0],
  ["Slow tests (CLI and access host)", 0],
  ["Browser accounts and handoff", 0],
  ["A sample of the catalog model's mutants", 0],
  ["Check, test and build of the short packages", 0],
  ["The search of the access model", 0],
  ["The CLI's tests, the third of three sets", 0]
] as const

/**
 * The late refusals of the before week: one for each failed job.
 *
 * @category constants
 */
export const lateRefusals = 2324

/**
 * Job shares of all {@link lateRefusals}. The first observed refusal of every job was in CI.
 *
 * @category constants
 */
export const lateChecks: ReadonlyArray<LateCheck> = A.map(beforeWeek, ([check, count]) =>
  LateCheck.make({ check, stage: "ci", share: O.some(count / lateRefusals) })
)

// The refusing steps of ci.yml in the order the workflow names them, each with the stage that first refused it.
const steps = [
  ["Reject tracked files changed by installation", "ci"],
  ["Reject changed or missing supported read contracts", "ci"],
  ["Require both read generators and their live trials", "ci"],
  ["Compare deployed read callers and rollback replies", "ci"],
  ["Exercise the registered reads with isolated tenants", "ci"],
  ["The plan", "ci"],
  ["The plan holds this job's work", "ci"],
  ["The commits this pull request adds", "ci"],
  ["The root laws", "ci"],
  ["The documentation laws", "ci"],
  ["The laws the plan gives this runner", "ci"],
  ["The bans' ledgers against the last passing push", "ci"],
  ["The work the plan gives this runner", "ci"],
  ["Verify kit and Result controls in Chromium", "ci"],
  ["Type on the data grid", "ci"],
  ["Read the static reference and load its graphs", "ci"],
  ["Record Website startup CPU", "ci"],
  ["Two reviewers, one draft", "ci"],
  ["Switch and sign out two accounts on one browser", "ci"],
  ["Change a sign-in username and verify both sign-in methods", "ci"],
  ["Redeem a browser handoff and refuse its reuse", "ci"],
  ["Send a read from each development API reference document", "ci"],
  ["Read the API reference, repeat sample imports and take back the final upload", "ci"],
  ["Check affected domains", "ci"],
  ["Check every domain", "ci"],
  ["Gate 9, the reasoner", "ci"],
  ["Stop a plan that loses the database", "ci"],
  ["Fallow audit", "ci"],
  ["Enforce complexity limits on introduced test functions", "ci"],
  ["Security candidates", "ci"],
  ["Similar functions across the repository", "ci"],
  ["List the pairs that have no verdict", "ci"]
] as const satisfies ReadonlyArray<readonly [string, PressureStage]>

/** Where a failure is counted when no refusing step of today does the work of the step that failed. */
const remainder = "No failed step, setup, or a step with no successor"

type Job = (typeof beforeWeek)[number][0]
type Successor = (typeof steps)[number][0] | typeof remainder

/**
 * The first failed step of every failed job of the before week, and the step of today that does its work.
 *
 * **Details**
 *
 * A row is one job (as {@link lateChecks} names it), the step as that week named it, its successor, and the failures.
 * The counts of a job add up to its count in {@link lateChecks}. "No step failed" is a job GitHub failed without one:
 * it never got a runner, or its running step was cancelled.
 *
 * @category constants
 */
export const firstFailedSteps: ReadonlyArray<readonly [Job, string, Successor, number]> = [
  ["The root laws", "The root laws", "The laws the plan gives this runner", 317],
  ["The root laws", "No step failed", remainder, 4],
  ["Fallow similar code review", "Every candidate has a verdict", "List the pairs that have no verdict", 299],
  [
    "Fallow similar code review",
    "Every candidate across the repository has a verdict",
    "List the pairs that have no verdict",
    5
  ],
  ["Fallow similar code review", "No step failed", remainder, 2],
  ["The root laws, the schemas", "The root laws", "The laws the plan gives this runner", 291],
  ["The root laws, the schemas", "No step failed", remainder, 7],
  ["The root laws, the schemas", "Install scratchpad dependencies", remainder, 1],
  ["The root laws, the ledgers", "The root laws", "The laws the plan gives this runner", 232],
  ["The root laws, the ledgers", "No step failed", remainder, 3],
  [
    "Check, test and build (other workspaces)",
    "Check, test and build (all but the two longest)",
    "The work the plan gives this runner",
    195
  ],
  ["Check, test and build (other workspaces)", "No step failed", remainder, 4],
  ["Fallow audit", "fallow-rs/fallow", "Fallow audit", 157],
  [
    "Fallow audit",
    "Enforce complexity limits on introduced test functions",
    "Enforce complexity limits on introduced test functions",
    16
  ],
  ["Fallow audit", "No step failed", remainder, 1],
  ["The documentation laws", "The documentation laws", "The laws the plan gives this runner", 153],
  ["The documentation laws", "No step failed", remainder, 3],
  [
    "Check, test and build of the CLI, the first of three sets of tests",
    "Check, test and build of the CLI and the catalog's domain",
    "The work the plan gives this runner",
    125
  ],
  ["Check, test and build of the CLI, the first of three sets of tests", "No step failed", remainder, 3],
  [
    "Check, test and build of the app",
    "Check, test and build of the app and the longest tests",
    "The work the plan gives this runner",
    111
  ],
  ["Check, test and build of the app", "No step failed", remainder, 3],
  [
    "Slow tests (app-map, small packages and the data grid)",
    "The other workspaces' slow tests",
    "The work the plan gives this runner",
    64
  ],
  ["Slow tests (app-map, small packages and the data grid)", "No step failed", remainder, 4],
  [
    "The CLI's tests, the second of three sets",
    "The CLI's tests, the second set",
    "The work the plan gives this runner",
    26
  ],
  ["The CLI's tests, the second of three sets", "Install ripgrep for the CLI's published search test", remainder, 6],
  ["The CLI's tests, the second of three sets", "No step failed", remainder, 3],
  [
    "The search of the catalog's and the smaller models",
    "The search of the model",
    "The work the plan gives this runner",
    32
  ],
  ["The search of the catalog's and the smaller models", "No step failed", remainder, 2],
  ["The search of the catalog's and the smaller models", "Keep turbo's times", remainder, 1],
  [
    "Check and test the catalog's screens",
    "Check, lint and test the catalog's screens",
    "The work the plan gives this runner",
    30
  ],
  ["Check and test the catalog's screens", "No step failed", remainder, 2],
  [
    "Check, test and build (drivers but github-actions)",
    "Check, test and build (drivers)",
    "The work the plan gives this runner",
    31
  ],
  ["Check, test and build (drivers but github-actions)", "No step failed", remainder, 1],
  [
    "The app's slow tests, the first set",
    "The app's slow tests, the first half",
    "The work the plan gives this runner",
    28
  ],
  ["The app's slow tests, the first set", "No step failed", remainder, 2],
  ["The plan of this run", "The root laws", "The root laws", 11],
  ["The plan of this run", "No step failed", remainder, 6],
  [
    "The plan of this run",
    "Reject tracked files changed by installation",
    "Reject tracked files changed by installation",
    5
  ],
  [
    "The plan of this run",
    "Compare deployed read callers and rollback replies",
    "Compare deployed read callers and rollback replies",
    2
  ],
  [
    "The plan of this run",
    "Exercise the registered reads with isolated tenants",
    "Exercise the registered reads with isolated tenants",
    2
  ],
  ["The plan of this run", "Run bun install --frozen-lockfile", remainder, 2],
  [
    "A sample of the other models' mutants",
    "A sample of the models' mutants",
    "The work the plan gives this runner",
    19
  ],
  ["A sample of the other models' mutants", "No step failed", remainder, 3],
  ["The model's proofs", "The model's proofs", "The work the plan gives this runner", 20],
  ["The model's proofs", "No step failed", remainder, 2],
  [
    "The app's slow tests, the second set",
    "The slow tests and the live one",
    "The work the plan gives this runner",
    17
  ],
  ["The app's slow tests, the second set", "No step failed", remainder, 3],
  [
    "The root laws, the shared parse, the scratchpad and the tests' configs",
    "The root laws",
    "The laws the plan gives this runner",
    17
  ],
  ["The root laws, the shared parse, the scratchpad and the tests' configs", "No step failed", remainder, 3],
  ["Two reviewers on one draft", "Two reviewers, one draft", "Two reviewers, one draft", 13],
  ["Two reviewers on one draft", "No step failed", remainder, 3],
  [
    "Two reviewers on one draft",
    "Change a sign-in username and verify both sign-in methods",
    "Change a sign-in username and verify both sign-in methods",
    2
  ],
  ["Preview", "Deploy the preview", remainder, 8],
  ["Preview", "Show the plan", remainder, 4],
  ["Preview", "No step failed", remainder, 2],
  ["Preview", "Seed the preview's people", remainder, 2],
  ["Check, test and build of the documentation site", "No step failed", remainder, 3],
  [
    "Check, test and build of the documentation site",
    "Check, test and build of the documentation site",
    "The work the plan gives this runner",
    1
  ],
  ["Domain verification", "Check affected domains", "Check affected domains", 2],
  ["Domain verification", "No step failed", remainder, 1],
  ["The reasoner on the vocabulary", "No step failed", remainder, 2],
  ["The reasoner on the vocabulary", "Gate 9, the reasoner", "Gate 9, the reasoner", 1],
  ["The model against the review region", "No step failed", remainder, 2],
  [
    "Check, test and build (the slowest modeling packages)",
    "Check, test and build (heaviest modeling)",
    "The work the plan gives this runner",
    1
  ],
  ["Check, test and build (modeling)", "No step failed", remainder, 1]
]

const refusalsOf = (successor: Successor): number =>
  A.reduce(firstFailedSteps, 0, (sum, [, , now, count]) => (now === successor ? sum + count : sum))

/**
 * Step shares of all {@link lateRefusals}, each counted at the first step that failed in its job.
 *
 * **Details**
 *
 * A step the before week did not have has a share of 0. {@link lateRemainder} holds what no step here accounts for, so
 * the shares and the remainder add up to 1.
 *
 * @category constants
 */
export const lateSteps: ReadonlyArray<LateStep> = A.map(steps, ([check, stage]) =>
  LateStep.make({ check, stage, share: refusalsOf(check) / lateRefusals })
)

/**
 * The late refusals of the before week that no step of {@link lateSteps} accounts for: jobs in which no step
 * failed, setup failures, and steps whose work no refusing step does today.
 *
 * @category constants
 */
export const lateRemainder: LateStep = LateStep.make({
  check: remainder,
  stage: "ci",
  share: refusalsOf(remainder) / lateRefusals
})
