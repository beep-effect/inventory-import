/**
 * How far a copy of the inventory can be trusted: never checked, checked but behind, or checked and current.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { ComparisonGenerationId } from "./ComparisonGenerationId.id.ts"
import { SourceCut } from "./SourceCut.value.ts"

/**
 * What a complete copy must hold: one build of it and the inventory it was built to match
 *
 * **Details**
 *
 * It is published beside the copied items, so a reader receives both in one order.
 *
 * @see {@link CoverageMarker.Encoded} for the `generation` and `cut` fields
 * @category models
 */
export class CoverageMarker extends S.Opaque<CoverageMarker, { readonly brand: unique symbol }>()(
  S.Struct({
    generation: ComparisonGenerationId.pipe(S.annotateKey({ description: "The build of the copy" })),
    cut: SourceCut.pipe(S.annotateKey({ description: "What the inventory held when the build was checked" }))
  }).pipe(
    $I.annotate("CoverageMarker", {
      description: "What a complete copy must hold: one build of it and the inventory it was built to match"
    })
  )
) {}
export declare namespace CoverageMarker {
  /**
   * `CoverageMarker` on the wire.
   *
   * @see {@link CoverageMarker} for the schema that checks the `generation` and `cut` fields
   * @category models
   */
  export interface Encoded {
    readonly generation: string
    readonly cut: SourceCut.Encoded
  }
}

/**
 * Never: no copy was ever checked. Behind: the last check no longer covers the inventory. Verified: it does
 *
 * @see {@link CoverageKind.Encoded} for the input alternatives including `"Never"` and `"Behind"`
 * @see {@link Coverage} for the cases these tags distinguish
 * @category models
 */
export const CoverageKind = LiteralKit(["Never", "Behind", "Verified"]).pipe(
  $I.annotate("CoverageKind", {
    description:
      "Never: no copy was ever checked. Behind: the last check no longer covers the inventory. Verified: it does"
  })
)
export type CoverageKind = typeof CoverageKind.Type
export declare namespace CoverageKind {
  /**
   * The encoded value of `CoverageKind`, written out.
   *
   * @see {@link CoverageKind} for the schema that distinguishes the cases including `"Never"` and `"Behind"`
   * @category models
   */
  export type Encoded = "Never" | "Behind" | "Verified"
}

const lastCheck = {
  marker: CoverageMarker.pipe(S.annotateKey({ description: "What the copy matched when it was last checked" })),
  verifiedAt: Instant.pipe(S.annotateKey({ description: "When the copy was last found complete" }))
}

class CoverageNever extends S.Opaque<CoverageNever, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Never") }).pipe(
    $I.annotate("CoverageNever", { description: "No copy was ever found complete" })
  )
) {}

class CoverageBehind extends S.Opaque<CoverageBehind, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Behind"), ...lastCheck }).pipe(
    $I.annotate("CoverageBehind", { description: "The copy was complete once and the inventory may have moved on" })
  )
) {}

class CoverageVerified extends S.Opaque<CoverageVerified, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Verified"), ...lastCheck }).pipe(
    $I.annotate("CoverageVerified", { description: "The copy is complete up to the marker's position" })
  )
) {}

/**
 * How far a copy of the inventory can be trusted
 *
 * **Details**
 *
 * The time of the last check stays with a copy that has fallen behind, so a person can see how old it is.
 *
 * @see {@link Coverage.Encoded} for the cases tagged `Never` and `Behind` among others
 * @category models
 */
export const Coverage = CoverageKind.mapMembers(() => Tuple.make(CoverageNever, CoverageBehind, CoverageVerified)).pipe(
  $I.annotate("Coverage", { description: "How far a copy of the inventory can be trusted" }),
  S.toTaggedUnion("kind")
)
export type Coverage = typeof Coverage.Type
export declare namespace Coverage {
  /**
   * `Coverage` on the wire.
   *
   * @see {@link Coverage} for the schema that checks the cases tagged `Never` and `Behind` among others
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Never" }
    | { readonly kind: "Behind"; readonly marker: CoverageMarker.Encoded; readonly verifiedAt: string }
    | { readonly kind: "Verified"; readonly marker: CoverageMarker.Encoded; readonly verifiedAt: string }
}
