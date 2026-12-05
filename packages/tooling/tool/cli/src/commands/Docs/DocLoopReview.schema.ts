/**
 * Structured model findings over documentation and the verifier's answer to each finding.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

const words = S.Trimmed.check(S.isNonEmpty())

/**
 * A current comment and the source a reader needs to judge it.
 *
 * @category models
 */
export interface DocReviewTarget {
  readonly id: string
  readonly file: string
  readonly line: number
  readonly kind: "DocBlock" | "ProseComment"
  readonly text: string
  readonly code: string
  readonly context?: string
  readonly categoryOnly?: boolean
  readonly categoryMissing?: boolean
}

/**
 * The documentation problems that require a reader's judgment.
 *
 * @category models
 */
export const DocFindingKind = LiteralKit([
  "StaleProse",
  "WeakExample",
  "WrongCategory",
  "RestatesCode",
  "ExcusesBehavior",
  "TwinDocumentation"
]).pipe($I.annotate("DocFindingKind", { description: "The documentation problems that require a reader's judgment." }))

export type DocFindingKind = typeof DocFindingKind.Type

export declare namespace DocFindingKind {
  /**
   * A finding kind as written by a model.
   *
   * @category models
   */
  export type Encoded =
    | "StaleProse"
    | "WeakExample"
    | "WrongCategory"
    | "RestatesCode"
    | "ExcusesBehavior"
    | "TwinDocumentation"
}

/**
 * A lens finding anchored to an exact excerpt in a comment supplied for review.
 *
 * @category models
 */
export class DocFinding extends S.Opaque<DocFinding, { readonly brand: unique symbol }>()(
  S.Struct({
    id: words.pipe(S.annotateKey({ description: "An identifier unique among the findings in this response" })),
    targetId: words.pipe(S.annotateKey({ description: "The supplied identifier of the comment being reviewed" })),
    kind: DocFindingKind.pipe(S.annotateKey({ description: "The problem the lens found" })),
    evidence: S.NonEmptyString.pipe(
      S.annotateKey({ description: "One contiguous verbatim excerpt from the comment, including any whitespace" })
    ),
    reason: words.pipe(S.annotateKey({ description: "The current source evidence for the proposal" }))
  }).pipe(
    $I.annotate("DocFinding", {
      description: "A lens finding anchored to an exact excerpt in a comment supplied for review."
    })
  )
) {}

export declare namespace DocFinding {
  /**
   * A finding as written by the lens.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly targetId: string
    readonly kind: DocFindingKind.Encoded
    readonly evidence: string
    readonly reason: string
  }
}

/**
 * All the findings from a single documentation lens.
 *
 * @category models
 */
export class DocLensReport extends S.Opaque<DocLensReport, { readonly brand: unique symbol }>()(
  S.Struct({
    findings: S.Array(DocFinding).pipe(S.annotateKey({ description: "The proposed changes, possibly none" }))
  }).pipe($I.annotate("DocLensReport", { description: "All the findings from a single documentation lens." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(DocLensReport)
}

export declare namespace DocLensReport {
  /**
   * The lens report as received.
   *
   * @category models
   */
  export interface Encoded {
    readonly findings: ReadonlyArray<DocFinding.Encoded>
  }
}

/**
 * Whether the verifier found enough evidence to act on a finding.
 *
 * @category models
 */
export const DocVerdictDecision = LiteralKit(["Confirmed", "Refuted"]).pipe(
  $I.annotate("DocVerdictDecision", {
    description: "Whether the verifier found enough evidence to act on a finding."
  })
)

export type DocVerdictDecision = typeof DocVerdictDecision.Type

export declare namespace DocVerdictDecision {
  /**
   * A verifier decision as written.
   *
   * @category models
   */
  export type Encoded = "Confirmed" | "Refuted"
}

/**
 * An independent judgment for a single finding.
 *
 * @category models
 */
export class DocVerdict extends S.Opaque<DocVerdict, { readonly brand: unique symbol }>()(
  S.Struct({
    findingId: words.pipe(S.annotateKey({ description: "The identifier of the finding being verified" })),
    decision: DocVerdictDecision.pipe(S.annotateKey({ description: "Whether the finding is supported by source" })),
    reason: words.pipe(S.annotateKey({ description: "The source evidence behind the verifier's judgment" }))
  }).pipe($I.annotate("DocVerdict", { description: "An independent judgment for a single finding." }))
) {}

export declare namespace DocVerdict {
  /**
   * The verdict as received from the verifier.
   *
   * @category models
   */
  export interface Encoded {
    readonly findingId: string
    readonly decision: DocVerdictDecision.Encoded
    readonly reason: string
  }
}

/**
 * All verdicts returned for one invocation of the verifier.
 *
 * @category models
 */
export class DocVerdictReport extends S.Opaque<DocVerdictReport, { readonly brand: unique symbol }>()(
  S.Struct({
    verdicts: S.Array(DocVerdict).pipe(S.annotateKey({ description: "Exactly one decision for each finding" }))
  }).pipe($I.annotate("DocVerdictReport", { description: "All verdicts returned for one invocation of the verifier." }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(DocVerdictReport)
}

export declare namespace DocVerdictReport {
  /**
   * The verifier report as received.
   *
   * @category models
   */
  export interface Encoded {
    readonly verdicts: ReadonlyArray<DocVerdict.Encoded>
  }
}
