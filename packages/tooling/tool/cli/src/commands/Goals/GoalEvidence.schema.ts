/**
 * Which tests a goal claims and which run can witness them. A manual observation travels with the
 * claim, separately from the job GitHub reports for a particular attempt.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoFile } from "../../Sync.schema.ts"
import { $I } from "../../internal/identity.ts"
import { GoalSlug } from "./GoalDone.schema.ts"

const text = S.NonEmptyString.check(S.isTrimmed())
const sha = S.String.check(S.isPattern(/^[a-f0-9]{40}$/))
const number = S.Int.check(S.isGreaterThan(0))

class GoalObservation extends S.Opaque<GoalObservation, { readonly brand: unique symbol }>()(
  S.Struct({
    observer: text.annotateKey({ description: "Who made this observation" }),
    scope: text.annotateKey({ description: "What the observer actually saw" }),
    reference: text.annotateKey({ description: "Where the original observation is recorded" })
  }).pipe($I.annotate("GoalObservation", { description: "Supplementary evidence from a named observer" }))
) {}

class GoalCriterion extends S.Opaque<GoalCriterion, { readonly brand: unique symbol }>()(
  S.Struct({
    slug: GoalSlug.annotateKey({ description: "Goal folder" }),
    id: text
      .check(S.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
      .annotateKey({ description: "Stable identifier independent of line numbers" }),
    acceptance: text.annotateKey({ description: "The acceptance item without its checkbox, with whitespace folded" }),
    folder: RepoFile.annotateKey({ description: "Enrolled domain that exercises the check" }),
    test: RepoFile.annotateKey({ description: "Test file from the repository root" }),
    title: text.annotateKey({ description: "The exact Vitest case in the domain's obligations" }),
    manual: GoalObservation.pipe(
      S.annotateKey({ description: "Optional context that cannot satisfy the check" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("GoalCriterion", { description: "A stable acceptance item and its witness" }))
) {}

/**
 * Acceptance items that require executable evidence
 *
 * **Details**
 *
 * The claim registry on main. A missing or unreadable registry cannot silently turn enrollment off.
 *
 * @see {@link GoalCriteria.Encoded} for the nonempty list of acceptance items and tests supplied by the registry
 * @category models
 */
export const GoalCriteria = S.NonEmptyArray(GoalCriterion).pipe(
  $I.annotate("GoalCriteria", { description: "Acceptance items that require executable evidence" }),
  withStatics((schema) => ({ decode: S.decodeEffect(S.fromJsonString(schema)) }))
)

export type GoalCriteria = typeof GoalCriteria.Type

interface WrittenCriterion {
  readonly slug: string
  readonly id: string
  readonly acceptance: string
  readonly folder: string
  readonly test: string
  readonly title: string
  readonly manual?: {
    readonly observer: string
    readonly scope: string
    readonly reference: string
  }
}

export declare namespace GoalCriteria {
  /**
   * The enrollment registry for goal criteria.
   *
   * @see {@link GoalCriteria} for the schema that reads each claim and treats an omitted observation as absent
   * @category models
   */
  export type Encoded = A.NonEmptyReadonlyArray<WrittenCriterion>
}

const conclusion = S.OptionFromNullOr(S.String)
class GoalRun extends S.Opaque<GoalRun, { readonly brand: unique symbol }>()(
  S.Struct({
    id: number.annotateKey({ description: "GitHub workflow run" }),
    run_attempt: number.annotateKey({ description: "Attempt whose jobs to inspect" }),
    head_sha: sha.annotateKey({ description: "Commit checked out by this push" }),
    // literal-case: GitHub reports the actual target branch name.
    head_branch: S.Literal("main").annotateKey({ description: "Authoritative branch" }),
    // literal-case: GitHub Actions spells its push event in lowercase.
    event: S.Literal("push").annotateKey({ description: "Full verification on landing" }),
    // literal-case: GitHub Actions reports the exact workflow file path.
    path: S.Literal(".github/workflows/ci.yml").annotateKey({ description: "Repository CI workflow" }),
    conclusion: conclusion.annotateKey({ description: "Result of the whole run" })
  }).pipe($I.annotate("GoalRun", { description: "One main push to the repository CI workflow" }))
) {}

class GoalJob extends S.Opaque<GoalJob, { readonly brand: unique symbol }>()(
  S.Struct({
    id: number.annotateKey({ description: "Individual job ID across pages" }),
    name: S.String.annotateKey({ description: "Job name as reported by GitHub" }),
    run_id: number.annotateKey({ description: "Run containing this job" }),
    run_attempt: number.annotateKey({ description: "Attempt that executed this job" }),
    head_sha: sha.annotateKey({ description: "Revision the job tested" }),
    html_url: S.URLFromString.annotateKey({ description: "Permanent link to this job" }),
    conclusion: conclusion.annotateKey({ description: "Job result" }),
    steps: S.Array(
      S.Struct({
        name: S.String.annotateKey({ description: "Workflow step name as reported by GitHub" }),
        conclusion: conclusion.annotateKey({ description: "Step result" })
      })
    ).pipe(S.annotateKey({ description: "Steps actually executed by the runner" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("GoalJob", { description: "A job from the exact workflow attempt" }))
) {}

/**
 * Read the workflow and its attempt independently. A green workflow by itself cannot prove a job ran.
 *
 * @category converting
 */
export const evidenceSource = {
  attempt: S.decodeEffect(
    S.fromJsonString(
      S.Struct({
        id: number.annotateKey({ description: "Workflow run that called the reusable workflow" }),
        run_attempt: number.annotateKey({ description: "Attempt that resolved the reusable workflow" }),
        head_sha: sha.annotateKey({ description: "Commit tested by the caller" }),
        referenced_workflows: S.Array(
          S.Struct({
            path: text.annotateKey({ description: "Repository, workflow file and requested ref" }),
            sha: sha.annotateKey({ description: "Revision GitHub resolved for the called workflow" })
          })
        ).annotateKey({ description: "Reusable workflows resolved for this attempt" })
      })
    )
  ),
  runs: S.decodeEffect(
    S.fromJsonString(
      S.Struct({
        workflow_runs: S.Array(GoalRun).annotateKey({ description: "Latest completed CI pushes, newest first" })
      })
    )
  ),
  jobs: S.decodeEffect(
    S.fromJsonString(
      S.Struct({
        total_count: S.Int.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
          description: "Job count across all pages of this attempt"
        }),
        jobs: S.Array(GoalJob).annotateKey({ description: "Jobs on this page" })
      })
    )
  )
}

class GoalInput extends S.Opaque<GoalInput, { readonly brand: unique symbol }>()(
  S.Struct({
    path: RepoFile.annotateKey({ description: "An explicit input to the check" }),
    blob: sha.annotateKey({ description: "Git object digest" })
  }).pipe($I.annotate("GoalInput", { description: "A file checked by the job" }))
) {}

class GoalReceipt extends S.Opaque<GoalReceipt, { readonly brand: unique symbol }>()(
  S.Struct({
    criterion: GoalCriterion.annotateKey({ description: "The item being checked" }),
    current: sha.annotateKey({ description: "Fetched main revision" }),
    source: sha.annotateKey({ description: "Checked revision" }),
    tree: sha.annotateKey({ description: "Checked Git tree" }),
    inputs: S.Array(GoalInput).annotateKey({ description: "Test, declaration and source object digests" }),
    closure: text.annotateKey({ description: "SHA-256 of all non-documentation root entries" }),
    command: text.annotateKey({ description: "Unscoped verification command" }),
    runner: text.annotateKey({ description: "Workflow, run and attempt" }),
    reference: S.URLFromString.annotateKey({ description: "Hosted job" }),
    result: text.annotateKey({ description: "Job conclusion at the checked revision" }),
    problems: S.Array(text).annotateKey({ description: "What prevents using this result on main" })
  }).pipe($I.annotate("GoalReceipt", { description: "Current validity of a particular recorded result" }))
) {}

/**
 * One receipt per enrolled acceptance item
 *
 * **Details**
 *
 * JSON receipts for a goal, distinct from the historical status in its SPEC.
 *
 * @see {@link GoalReceipts.Encoded} for the list of revisions, input digests and job results supplied as JSON
 * @category models
 */
export const GoalReceipts = S.Array(GoalReceipt).pipe(
  $I.annotate("GoalReceipts", { description: "One receipt per enrolled acceptance item" }),
  withStatics((schema) => ({
    input: GoalInput.make,
    receipt: GoalReceipt.make,
    encode: S.encodeEffect(S.fromJsonString(schema, { space: 2 }))
  }))
)

export type GoalReceipts = typeof GoalReceipts.Type

export declare namespace GoalReceipts {
  /**
   * The JSON array printed by goals evidence.
   *
   * @see {@link GoalReceipts} for the schema that checks each revision and reads the job reference as a URL
   * @category models
   */
  export type Encoded = ReadonlyArray<{
    readonly criterion: WrittenCriterion
    readonly current: string
    readonly source: string
    readonly tree: string
    readonly inputs: ReadonlyArray<{ readonly path: string; readonly blob: string }>
    readonly closure: string
    readonly command: string
    readonly runner: string
    readonly reference: string
    readonly result: string
    readonly problems: ReadonlyArray<string>
  }>
}
