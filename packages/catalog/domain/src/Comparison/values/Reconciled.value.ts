/**
 * What comparing the copy with the inventory found.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"

import { $I } from "../../internal/identity.ts"

/**
 * Matches: both hold the same items. Lagging: they stand at different positions. Differs: the copy is wrong. Absent:
 * one side holds nothing to compare
 *
 * @see {@link ReconciledKind.Encoded} for the input alternatives including `"Matches"` and `"Lagging"`
 * @see {@link Reconciled} for the cases these tags distinguish
 * @category models
 */
export const ReconciledKind = LiteralKit(["Matches", "Lagging", "Differs", "Absent"]).pipe(
  $I.annotate("ReconciledKind", {
    description:
      "Matches: both hold the same items. Lagging: they stand at different positions. Differs: the copy is wrong. Absent: one side holds nothing to compare"
  })
)
export type ReconciledKind = typeof ReconciledKind.Type
export declare namespace ReconciledKind {
  /**
   * The encoded value of `ReconciledKind`, written out.
   *
   * @see {@link ReconciledKind} for the schema that distinguishes cases such as `"Matches"` and `"Lagging"`
   * @category models
   */
  export type Encoded = "Matches" | "Lagging" | "Differs" | "Absent"
}

class ReconciledMatches extends S.Opaque<ReconciledMatches, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Matches"),
    marker: CoverageMarker.pipe(S.annotateKey({ description: "What was found equal, ready to be published" }))
  }).pipe($I.annotate("ReconciledMatches", { description: "The copy and the inventory hold the same items" }))
) {}

class ReconciledLagging extends S.Opaque<ReconciledLagging, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Lagging") }).pipe(
    $I.annotate("ReconciledLagging", { description: "The two stand at different positions, so nothing was compared" })
  )
) {}

class ReconciledDiffers extends S.Opaque<ReconciledDiffers, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Differs") }).pipe(
    $I.annotate("ReconciledDiffers", {
      description: "The copy follows another log, or holds other items at the same position"
    })
  )
) {}

class ReconciledAbsent extends S.Opaque<ReconciledAbsent, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Absent") }).pipe(
    $I.annotate("ReconciledAbsent", { description: "The log or the copy has nothing for the organization" })
  )
) {}

/**
 * What comparing the copy with the inventory found
 *
 * @see {@link Reconciled.Encoded} for the cases tagged `Matches`, `Lagging`, `Differs` and `Absent`
 * @category models
 */
export const Reconciled = ReconciledKind.mapMembers(() =>
  Tuple.make(ReconciledMatches, ReconciledLagging, ReconciledDiffers, ReconciledAbsent)
).pipe(
  $I.annotate("Reconciled", { description: "What comparing the copy with the inventory found" }),
  S.toTaggedUnion("kind")
)
export type Reconciled = typeof Reconciled.Type
export declare namespace Reconciled {
  /**
   * `Reconciled` on the wire.
   *
   * @see {@link Reconciled} for the schema that checks the cases tagged `Matches`, `Lagging`, `Differs` and `Absent`
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Matches"
        readonly marker: CoverageMarker.Encoded
      }
    | {
        readonly kind: "Lagging"
      }
    | {
        readonly kind: "Differs"
      }
    | {
        readonly kind: "Absent"
      }
}
