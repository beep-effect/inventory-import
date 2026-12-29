/**
 * How far one build of the copied inventory has come.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"

import { $I } from "../../internal/identity.ts"

/**
 * Filling: stored items are still being copied. Replaying: they all are, and changes follow. Published: it was checked
 *
 * @see {@link CopyStanding.Encoded} for the input alternatives including `"Filling"` and `"Replaying"`
 * @see {@link CopyProgress} for the build that has one of these standings
 * @category models
 */
export const CopyStanding = LiteralKit(["Filling", "Replaying", "Published"]).pipe(
  $I.annotate("CopyStanding", {
    description:
      "Filling: stored items are still being copied. Replaying: they all are, and changes follow. Published: it was checked"
  })
)
export type CopyStanding = typeof CopyStanding.Type
export declare namespace CopyStanding {
  /**
   * The encoded value of `CopyStanding`, written out.
   *
   * @see {@link CopyStanding} for the schema that distinguishes cases such as `"Filling"` and `"Replaying"`
   * @category models
   */
  export type Encoded = "Filling" | "Replaying" | "Published"
}

/**
 * How far the build that takes an organization's changes has come
 *
 * **Details**
 *
 * The position is the last change the build holds. It moves in the same step as the change it counts, so a crash
 * leaves either both or neither.
 *
 * @see {@link CopyProgress.Encoded} for fields such as `generation` and `standing`
 * @category models
 */
export class CopyProgress extends S.Opaque<CopyProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ScopeHead.fields,
    generation: ComparisonGenerationId.pipe(S.annotateKey({ description: "The build" })),
    standing: CopyStanding.pipe(S.annotateKey({ description: "What the build is doing" }))
  }).pipe(
    $I.annotate("CopyProgress", {
      description: "How far the build that takes an organization's changes has come"
    })
  )
) {}
export declare namespace CopyProgress {
  /**
   * `CopyProgress` on the wire.
   *
   * @see {@link CopyProgress} for the schema that checks fields such as `generation` and `standing`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly source: string
    readonly position: number
    readonly generation: string
    readonly standing: CopyStanding.Encoded
  }
}
