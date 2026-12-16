/**
 * The checks of `ci.yml` that did not run at the edit: each refusing step, and the Fallow audit, which
 * refuses through an Action and has no step name.
 *
 * **Details**
 *
 * The stage is `ci`, which is where each one first refuses. The share of the before week's refusals is none until that
 * week is read: the command prints a window's share, and the closing week writes the week's here. `laws late-checks`
 * refuses a refusing step of `ci.yml` that is on neither this list nor the edit stage.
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
  "The commits this pull request adds, reported",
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
  "Every candidate has a verdict",
  "Every candidate across the repository has a verdict"
] as const

/**
 * The late checks, each at `ci`, each share unknown.
 *
 * @category constants
 */
export const lateChecks: ReadonlyArray<LateCheck> = A.map(lateCheckNames, (check) =>
  LateCheck.make({ check, stage: "ci", share: O.none() })
)
