/**
 * The Actions refs and GitHub labels read by the hold check.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

const pullRequestNumber = S.NumberFromString.check(S.isInt(), S.isGreaterThan(0)).pipe(
  S.annotateKey({ description: "The pull request's positive number" })
)

const queueHead = S.String.check(S.isPattern(/^[0-9a-f]{40}$/)).pipe(
  S.annotateKey({ description: "The commit hash in the merge queue ref" })
)

/**
 * An Actions ref carrying a pull request number
 *
 * **Details**
 *
 * GitHub places the number in the second segment of both the PR merge ref and the queue ref for main.
 *
 * @see {@link HoldCheckRef.Encoded} for the pull request and merge queue reference patterns
 * @category models
 */
export const HoldCheckRef = S.Union([
  S.TemplateLiteralParser(["refs/pull/", pullRequestNumber, "/merge"]).pipe(
    S.annotateKey({ description: "The pull request merge ref" })
  ),
  S.TemplateLiteralParser(["refs/heads/gh-readonly-queue/main/pr-", pullRequestNumber, "-", queueHead]).pipe(
    S.annotateKey({ description: "The merge queue ref for main" })
  )
]).pipe($I.annotate("HoldCheckRef", { description: "An Actions ref carrying a pull request number" }))

export type HoldCheckRef = typeof HoldCheckRef.Type

export declare namespace HoldCheckRef {
  /**
   * An Actions ref as GitHub supplies it.
   *
   * @see {@link HoldCheckRef} for the schema that checks the pull request and merge queue reference patterns
   * @category models
   */
  export type Encoded = `refs/pull/${string}/merge` | `refs/heads/gh-readonly-queue/main/pr-${string}-${string}`
}

/**
 * The labels on a pull request returned by GitHub
 *
 * @see {@link PullRequestLabels.Encoded} for the `labels` field
 * @category models
 */
export class PullRequestLabels extends S.Opaque<PullRequestLabels, { readonly brand: unique symbol }>()(
  S.Struct({
    labels: S.Array(
      S.Struct({
        name: S.NonEmptyString.pipe(S.annotateKey({ description: "The label's name in GitHub" }))
      }).pipe(S.annotateKey({ description: "One label attached to the pull request" }))
    ).pipe(S.annotateKey({ description: "The pull request's current labels" }))
  }).pipe($I.annotate("PullRequestLabels", { description: "The labels on a pull request returned by GitHub" }))
) {
  static readonly FromJson = S.fromJsonString(PullRequestLabels).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

export declare namespace PullRequestLabels {
  /**
   * The labels as GitHub's pull request API returns them.
   *
   * @see {@link PullRequestLabels} for the schema that checks the `labels` field
   * @category models
   */
  export interface Encoded {
    readonly labels: ReadonlyArray<{ readonly name: string }>
  }
}
