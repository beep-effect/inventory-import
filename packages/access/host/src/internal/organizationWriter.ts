/**
 * The stored ticket one admitted request owns.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "./identity.ts"

/**
 * A unique admission to write on behalf of one organization.
 *
 * @see {@link Writer.Encoded} for the stored fields
 * @category models
 */
export class Writer extends S.Opaque<Writer, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "Owner of the write" })),
    ticket: S.NonEmptyString.pipe(S.annotateKey({ description: "One admission, unique even for overlapping retries" }))
  }).pipe($I.annotate("Writer", { description: "An admitted operation that must finish before deletion" }))
) {}
export declare namespace Writer {
  /**
   * The owner and per-request ticket.
   *
   * @see {@link Writer} for the decoded row
   * @category models
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly ticket: string
  }
}
