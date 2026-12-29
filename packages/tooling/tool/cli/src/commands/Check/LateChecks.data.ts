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
 * The refusing steps of `ci.yml`, in the order the workflow names them.
 *
 * @category constants
 */
export const lateCheckNames = [
  "Reject tracked files changed by installation",
  "Reject changed or missing supported read contracts",
  "Require both read generators and their live trials",
  "Compare deployed read callers and rollback replies",
  "Exercise the registered reads with isolated tenants",
  "The plan",
  "The plan holds this job's work",
  "The commits this pull request adds",
  "The root laws",
  "The documentation laws",
  "The laws the plan gives this runner",
  "The bans' ledgers against the last passing push",
  "The work the plan gives this runner",
  "Verify kit and Result controls in Chromium",
  "Type on the data grid",
  "Read the static reference and load its graphs",
  "Record Website startup CPU",
  "Two reviewers, one draft",
  "Switch and sign out two accounts on one browser",
  "Change a sign-in username and verify both sign-in methods",
  "Redeem a browser handoff and refuse its reuse",
  "Send a read from each development API reference document",
  "Read the API reference, repeat sample imports and take back the final upload",
  "Check affected domains",
  "Check every domain",
  "Gate 9, the reasoner",
  "Stop a plan that loses the database",
  "Fallow audit",
  "Enforce complexity limits on introduced test functions",
  "Security candidates",
  "Similar functions across the repository",
  "List the pairs that have no verdict"
] as const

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
 * Job shares of all 2,324 late refusals. The first observed refusal of every job was in CI.
 *
 * @category constants
 */
export const lateChecks: ReadonlyArray<LateCheck> = A.map(beforeWeek, ([check, count]) =>
  LateCheck.make({ check, stage: "ci", share: O.some(count / 2324) })
)
