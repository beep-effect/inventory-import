/**
 * The case-insensitive name an account can claim for password sign-in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/**
 * The lowercase ASCII sign-in name of one account
 *
 * @category models
 */
export const Username = S.String.check(S.isPattern(/^[a-z0-9_.]{3,30}$/)).pipe(
  S.brand("Username"),
  $I.annotate("Username", { description: "The lowercase ASCII sign-in name of one account" })
)

export type Username = typeof Username.Type

export declare namespace Username {
  /**
   * The lowercase key of the username claim.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * The sign-in name as typed, decoded to its canonical claim key
 *
 * @category models
 */
export const TypedUsername = S.String.check(S.isPattern(/^[A-Za-z0-9_.]{3,30}$/)).pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(Username),
  $I.annotate("TypedUsername", { description: "The sign-in name as typed, decoded to its canonical claim key" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    decodeUnknownEffect: S.decodeUnknownEffect(schema)
  }))
)

export type TypedUsername = typeof TypedUsername.Type

export declare namespace TypedUsername {
  /**
   * The spelling entered by the member before normalization.
   *
   * @category models
   */
  export type Encoded = string
}
