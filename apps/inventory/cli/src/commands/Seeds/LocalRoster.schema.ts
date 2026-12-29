/**
 * What the local command reads of a stack's own database: which organizations it stores, how much of each the model
 * has recorded and who is in it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"

import { $I } from "../../../../src/internal/identity.ts"

/** A person in a stored organization who can sign in */
class LocalMember extends S.Opaque<LocalMember, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "Their membership" })),
    name: S.String.pipe(S.annotateKey({ description: "Their name in the organization" })),
    role: S.String.pipe(S.annotateKey({ description: "The role the database holds for them" }))
  }).pipe($I.annotate("LocalMember", { description: "A person in a stored organization who can sign in" }))
) {}

/**
 * One stored organization of a local stack
 *
 * @see {@link LocalOrganization.Encoded} for the row as the query returns it.
 *
 * @category models
 */
export class LocalOrganization extends S.Opaque<LocalOrganization, { readonly brand: unique symbol }>()(
  S.Struct({
    id: OrganizationId.pipe(S.annotateKey({ description: "The stored organization" })),
    name: S.String.pipe(S.annotateKey({ description: "Its stored name" })),
    recorded: S.Int.pipe(
      S.annotateKey({ description: "How many changes of its people the model has recorded; none before it is founded" })
    ),
    members: LocalMember.pipe(
      S.Array,
      S.fromJsonString,
      S.annotateKey({ description: "Its active members with an account, the longest standing first" })
    )
  }).pipe($I.annotate("LocalOrganization", { description: "One stored organization of a local stack" }))
) {
  static readonly decodeRows = S.decodeUnknownEffect(S.Array(this))
}
export declare namespace LocalOrganization {
  /**
   * The row the query returns, its members as JSON text.
   *
   * @see {@link LocalOrganization} for the organization it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: OrganizationId.Encoded
    readonly name: string
    readonly recorded: number
    readonly members: string
  }
}

/**
 * An account an address finds in a local database
 *
 * @see {@link LocalAccount.Encoded} for the row as the query returns it.
 *
 * @category models
 */
export class LocalAccount extends S.Opaque<LocalAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    id: UserId.pipe(S.annotateKey({ description: "The account's id" }))
  }).pipe($I.annotate("LocalAccount", { description: "An account an address finds in a local database" }))
) {
  static readonly decodeRows = S.decodeUnknownEffect(S.Array(this))
}
export declare namespace LocalAccount {
  /**
   * The row the query returns.
   *
   * @see {@link LocalAccount} for the account it decodes to.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: UserId.Encoded
  }
}
