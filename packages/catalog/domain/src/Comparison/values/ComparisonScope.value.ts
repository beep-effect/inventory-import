/**
 * The part of the copied inventory one member may read.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * The one organization and the one build of its copy that a member may read
 *
 * @see {@link ComparisonScope.Encoded} for the `organizationId` and `generation` fields
 * @category models
 */
export class ComparisonScope extends S.Opaque<ComparisonScope, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The member's own organization" })),
    generation: ComparisonGenerationId.pipe(S.annotateKey({ description: "The published build of its copy" }))
  }).pipe(
    $I.annotate("ComparisonScope", {
      description: "The one organization and the one build of its copy that a member may read"
    })
  )
) {}
export declare namespace ComparisonScope {
  /**
   * `ComparisonScope` on the wire.
   *
   * @see {@link ComparisonScope} for the schema that checks the `organizationId` and `generation` fields
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly generation: string
  }
}
