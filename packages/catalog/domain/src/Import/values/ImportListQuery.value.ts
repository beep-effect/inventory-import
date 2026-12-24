/**
 * Which of an organization's imports a list asks for.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../../internal/identity.ts"

/**
 * Which of an organization's imports a list asks for, and how many at most
 *
 * **Details**
 *
 * Which of an organization's imports a list asks for: whose they are and how many at most. One named argument, not
 * two in a row: a list has no value it acts on, so `limit` is never mistaken for one.
 *
 * @see {@link ImportListQuery.Encoded} for the `organizationId` and `limit` fields
 * @category models
 */
export class ImportListQuery extends S.Opaque<ImportListQuery, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The organization whose imports are listed" })),
    limit: S.Int.pipe(S.annotateKey({ description: "The most imports the list returns" }))
  }).pipe(
    $I.annotate("ImportListQuery", {
      description: "Which of an organization's imports a list asks for, and how many at most"
    })
  )
) {}
export declare namespace ImportListQuery {
  /**
   * The `ImportListQuery` shape as it is encoded.
   *
   * @see {@link ImportListQuery} for the schema that checks the `organizationId` and `limit` fields
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly limit: number
  }
}
