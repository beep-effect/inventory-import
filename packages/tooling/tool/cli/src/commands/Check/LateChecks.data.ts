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
  "The bans' ledgers against the last passing push",
  "The slow tests and the live one",
  "The other workspaces' slow tests",
  "Verify kit and Result controls in Chromium",
  "Type on the data grid",
  "The app's slow tests, the first half",
  "Two reviewers, one draft",
  "Send a read from each development API reference document",
  "Switch and sign out two accounts on one browser",
  "Change a sign-in username and verify both sign-in methods",
  "Redeem a browser handoff and refuse its reuse",
  "Repeat sample imports and take back the final upload",
  "Check, test and build of the CLI and the catalog's domain",
  "The CLI's tests, the second set",
  "Check, test and build (drivers)",
  "Check, test and build (heaviest modeling)",
  "Check, test and build (modeling)",
  "Check, test and build (all but the two longest)",
  "Check, test and build of the documentation site",
  "Check, test and build of the app and the longest tests",
  "Read the static reference and load its graphs",
  "Record Website startup CPU",
  "Check, lint and test the catalog's screens",
  "Check affected domains",
  "Check every domain",
  "The model's proofs",
  "The model against the review region",
  "A sample of the models' mutants",
  "The search of the model",
  "Gate 9, the reasoner",
  "Stop a plan that loses the database",
  "Fallow audit",
  "Enforce complexity limits on introduced test functions",
  "Security candidates",
  "Similar functions",
  "Similar functions across the repository",
  "Every candidate has a verdict"
] as const

// Failed jobs from the December 10–17 UTC census, including every matrix partition.
// Use today's job names for the late-check law. The 299 failures belong to laws-heavy when it still ran configs.
// The configs, companion and second journey jobs did not exist that week. They have no recorded refusals.
const beforeWeek = [
  ["The root laws", 321],
  ["Fallow similar code review", 306],
  ["The root laws, the schemas", 299],
  ["The root laws, promises and the ledgers", 235],
  ["Check, test and build (all but the two longest)", 199],
  ["Fallow audit", 174],
  ["The documentation laws", 156],
  ["Check, test and build of the CLI and the catalog's domain", 128],
  ["Check, test and build of the app and the longest tests", 114],
  ["Slow tests and the data grid", 68],
  ["The CLI's tests, the second set", 35],
  ["The search of the model", 35],
  ["Check and test the catalog's screens", 32],
  ["Check, test and build (drivers)", 32],
  ["The app's slow tests, the first half", 30],
  ["The plan of this run", 28],
  ["A sample of the models' mutants", 22],
  ["The model's proofs", 22],
  ["The app's slow tests, the second half", 20],
  ["The root laws, the shared parse and the scratchpad", 20],
  ["Two reviewers on one draft", 18],
  ["Preview", 16],
  ["Check, test and build of the documentation site", 4],
  ["Domain verification", 3],
  ["The reasoner on the vocabulary", 3],
  ["The model against the review region", 2],
  ["Check, test and build (heaviest modeling)", 1],
  ["Check, test and build (modeling)", 1],
  ["The root laws, the configs", 0],
  ["The root laws, the companion links", 0],
  ["Username and import series", 0]
] as const

/**
 * Job shares of all 2,324 late refusals. The first observed refusal of every job was in CI.
 *
 * @category constants
 */
export const lateChecks: ReadonlyArray<LateCheck> = A.map(beforeWeek, ([check, count]) =>
  LateCheck.make({ check, stage: "ci", share: O.some(count / 2324) })
)
