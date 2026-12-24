/**
 * The organization and optional bound for a confirmed-import list.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * Which confirmed imports the list reads
 *
 * **Details**
 *
 * Upload reads a bounded list and Activity reads the whole history.
 *
 * @see {@link PastImportListQuery.Encoded} for the `organizationId` and `limit` fields
 * @category models
 */
export class PastImportListQuery extends S.Opaque<PastImportListQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.annotateKey({ description: "The organization whose confirmed imports are listed" }),
    limit: S.OptionFromNullOr(S.Natural).annotateKey({
      description: "The maximum number to return, or none for the full history"
    })
  }).pipe($I.annotate("PastImportListQuery", { description: "Which confirmed imports the list reads" }))
) {}
export declare namespace PastImportListQuery {
  /**
   * The organization ID and the bound sent to storage.
   *
   * @see {@link PastImportListQuery} for the schema that checks the `organizationId` and `limit` fields
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly limit: number | null
  }
}
