/**
 * The operator command and the site share both request bodies and the founding answers.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { OrganizationName } from "@inventory/access-domain/Organization/values/OrganizationName.value"
import { MemberId, OrganizationId, RequestId, UserId } from "@inventory/kernel/Ids"
import { Sentence } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"
import { modelRoutePrefix } from "./Model.contract.ts"

/** The operator's founding endpoint. @category constants */
export const adminRoute = `${modelRoutePrefix}/access/admin`

/** Only an exact, typed confirmation at this address can start erasure. @category constants */
export const departureRoute = `${adminRoute}/departure`

/**
 * An operator's request to found an organization with an idempotency key
 *
 * @category models
 * @see {@link FoundingAsked.Encoded} for the JSON request
 */
export class FoundingAsked extends S.Opaque<FoundingAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    name: OrganizationName.pipe(S.annotateKey({ description: "The new organization's name" })),
    founder: UserId.pipe(S.annotateKey({ description: "The account that becomes the organization's first admin" })),
    idempotencyKey: RequestId.pipe(S.annotateKey({ description: "The UUID to reuse when resending this founding" }))
  }).pipe(
    $I.annotate("FoundingAsked", {
      description: "An operator's request to found an organization with an idempotency key"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeJsonOption = S.decodeOption(S.fromJsonString(this))
}

export declare namespace FoundingAsked {
  /**
   * The JSON body an operator sends.
   *
   * @category models
   * @see {@link FoundingAsked} for the request it decodes to
   */
  export interface Encoded {
    readonly name: OrganizationName.Encoded
    readonly founder: UserId.Encoded
    readonly idempotencyKey: RequestId.Encoded
  }
}

/**
 * An operator's request to found an organization under its stored id
 *
 * @category models
 * @see {@link StoredFoundingAsked.Encoded} for the JSON request
 */
export class StoredFoundingAsked extends S.Opaque<StoredFoundingAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The stored organization's id" })),
    idempotencyKey: RequestId.pipe(S.annotateKey({ description: "The UUID to reuse when resending this founding" }))
  }).pipe(
    $I.annotate("StoredFoundingAsked", {
      description: "An operator's request to found an organization under its stored id"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeJsonOption = S.decodeOption(S.fromJsonString(this))
}

export declare namespace StoredFoundingAsked {
  /**
   * The JSON body naming a stored organization.
   *
   * @category models
   * @see {@link StoredFoundingAsked} for the decoded request
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly idempotencyKey: RequestId.Encoded
  }
}

/**
 * The ids of the founded organization and its first admin's membership
 *
 * @category models
 * @see {@link Founded.Encoded} for the JSON response
 */
export class Founded extends S.Opaque<Founded, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId.pipe(S.annotateKey({ description: "The id of the founded organization" })),
    memberId: MemberId.pipe(S.annotateKey({ description: "The id of its first admin's membership" }))
  }).pipe(
    $I.annotate("Founded", {
      description: "The ids of the founded organization and its first admin's membership"
    })
  )
) {
  static readonly decodeJsonEffect = S.decodeEffect(S.fromJsonString(this))
}

export declare namespace Founded {
  /**
   * The JSON body of a recorded founding.
   *
   * @category models
   * @see {@link Founded} for the response it decodes to
   */
  export interface Encoded {
    readonly organizationId: OrganizationId.Encoded
    readonly memberId: MemberId.Encoded
  }
}

/**
 * What the operator can do when a founding needs attention
 *
 * @category models
 * @see {@link FoundingMessage.Encoded} for the JSON response
 */
export class FoundingMessage extends S.Opaque<FoundingMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    reason: Sentence.pipe(S.annotateKey({ description: "What to send instead, in words" }))
  }).pipe(
    $I.annotate("FoundingMessage", {
      description: "What the operator can do when a founding needs attention"
    })
  )
) {
  static readonly decodeJsonOption = S.decodeOption(S.fromJsonString(this))
}

export declare namespace FoundingMessage {
  /**
   * The JSON body explaining a founding response.
   *
   * @category models
   * @see {@link FoundingMessage} for the response it decodes to
   */
  export interface Encoded {
    readonly reason: Sentence.Encoded
  }
}
