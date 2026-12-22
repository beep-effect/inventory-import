/**
 * The value schemas of a claim gate verdict.
 *
 * **Details**
 *
 * A verdict carries product-agnostic primitives only, no RDF terms and no engine types, so it has no dependency on
 * the semantic-web engine.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Severity of a claim gate violation.
 *
 * **Details**
 *
 * Mirrors the bounded SHACL severity vocabulary as a product-agnostic domain literal.
 *
 * **Example** (Recognising a violation severity)
 *
 * ```ts
 * import { ClaimGateSeverity } from "@beep/epistemics/ClaimGate/ClaimGateResultModel"
 *
 * ClaimGateSeverity.is.Violation("Violation") // => true
 * ```
 *
 * @see {@link ClaimGateSeverity.Encoded} for the input alternatives including `"Info"` and `"Warning"`
 * @category models
 */
export const ClaimGateSeverity = LiteralKit(["Info", "Warning", "Violation"]).pipe(
  $I.annotate("ClaimGateSeverity", {
    description: "Severity of a claim gate violation."
  })
)

export type ClaimGateSeverity = typeof ClaimGateSeverity.Type

export declare namespace ClaimGateSeverity {
  /**
   * Encoded representation of {@link ClaimGateSeverity}.
   *
   * @see {@link ClaimGateSeverity} for the schema that distinguishes the cases including `"Info"` and `"Warning"`
   * @category models
   */
  export type Encoded = "Info" | "Warning" | "Violation"
}

/**
 * A single claim gate violation projected from a SHACL validation violation.
 *
 * **Details**
 *
 * Every field is a product-agnostic primitive: no RDF terms and no engine types.
 *
 * **Example** (Building a violation)
 *
 * ```ts
 * import { ClaimGateViolation } from "@beep/epistemics/ClaimGate/ClaimGateResultModel"
 *
 * const violation = ClaimGateViolation.make({
 *   focusNode: "<urn:claim:1>",
 *   path: "https://example.org/evidence",
 *   message: "Expected at least 1 value(s) for evidence.",
 *   severity: "Violation"
 * })
 * violation.severity // => "Violation"
 * ```
 *
 * @see {@link ClaimGateViolation.Encoded} for fields such as `focusNode` and `path`
 * @category models
 */
export class ClaimGateViolation extends S.Opaque<ClaimGateViolation, { readonly brand: unique symbol }>()(
  S.Struct({
    focusNode: S.String.pipe(S.annotateKey({ description: "SHACL focus node projected as a stable string token." })),
    path: S.String.pipe(S.annotateKey({ description: "SHACL result path projected as a stable string token." })),
    message: S.String.pipe(S.annotateKey({ description: "Human-readable validation message." })),
    severity: ClaimGateSeverity.pipe(S.annotateKey({ description: "Severity assigned by the claim gate." }))
  }).pipe(
    $I.annotate("ClaimGateViolation", {
      description: "A single claim gate violation projected from a SHACL validation violation."
    })
  )
) {}

export declare namespace ClaimGateViolation {
  /**
   * Encoded representation of {@link ClaimGateViolation}.
   *
   * @see {@link ClaimGateViolation} for the schema that checks fields such as `focusNode` and `path`
   * @category models
   */
  export interface Encoded {
    readonly focusNode: string
    readonly path: string
    readonly message: string
    readonly severity: ClaimGateSeverity.Encoded
  }
}

const ClaimGateVerdict = LiteralKit(["Admitted", "Rejected"]).pipe(
  $I.annotate("ClaimGateVerdict", {
    description: "Internal literal verdict vocabulary used to build ClaimGateResult."
  })
)

/**
 * Typed admitted/rejected verdict returned by the claim gate.
 *
 * **Details**
 *
 * Discriminated on `verdict`: an `Admitted` claim carries no violations and drives a lifecycle advance, while a
 * `Rejected` claim carries the violations that blocked it and does not advance.
 *
 * **Example** (Reading a rejected result)
 *
 * ```ts
 * import { ClaimGateResult, ClaimGateViolation } from "@beep/epistemics/ClaimGate/ClaimGateResultModel"
 *
 * const result = ClaimGateResult.cases.Rejected.make({
 *   violations: [
 *     ClaimGateViolation.make({
 *       focusNode: "https://example.org/claim/patentability",
 *       message: "Expected at least 1 value(s) for evidence.",
 *       path: "https://example.org/hasEvidenceQuote",
 *       severity: "Violation"
 *     })
 *   ]
 * })
 * result.verdict // => "Rejected"
 * ```
 *
 * @see {@link ClaimGateResult.Encoded} for the input alternatives `Admitted.Encoded` and `Rejected.Encoded`
 * @see {@link ClaimGateViolation} for the reasons a claim can be rejected
 * @category models
 */
export const ClaimGateResult = ClaimGateVerdict.toTaggedUnion("verdict")({
  Admitted: {},
  Rejected: {
    violations: S.Array(ClaimGateViolation).pipe(
      S.annotateKey({ description: "Claim gate violations that blocked admission." })
    )
  }
}).pipe(
  $I.annotate("ClaimGateResult", {
    description: "Typed admitted/rejected verdict returned by the claim gate."
  })
)

export type ClaimGateResult = typeof ClaimGateResult.Type

export declare namespace ClaimGateResult {
  /**
   * An admitted verdict.
   *
   * @category models
   */
  export type Admitted = Extract<ClaimGateResult, { readonly verdict: "Admitted" }>
  /**
   * The wire representation of the `Admitted` case of `ClaimGateResult` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Admitted {
    /**
     * Encoded representation of {@link ClaimGateResult.Admitted}.
     *
     * @category models
     */
    export interface Encoded {
      readonly verdict: "Admitted"
    }
  }
  /**
   * A rejected verdict with the violations that blocked it.
   *
   * @category models
   */
  export type Rejected = Extract<ClaimGateResult, { readonly verdict: "Rejected" }>
  /**
   * The wire representation of the `Rejected` case of `ClaimGateResult` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Rejected {
    /**
     * Encoded representation of {@link ClaimGateResult.Rejected}.
     *
     * @category models
     */
    export interface Encoded {
      readonly verdict: "Rejected"
      readonly violations: ReadonlyArray<ClaimGateViolation.Encoded>
    }
  }
  /**
   * Encoded representation of {@link ClaimGateResult}.
   *
   * @see {@link ClaimGateResult} for the schema that distinguishes the cases `Admitted.Encoded` and `Rejected.Encoded`
   * @category models
   */
  export type Encoded = Admitted.Encoded | Rejected.Encoded
}
