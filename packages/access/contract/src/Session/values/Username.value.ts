/**
 * The case-insensitive name an account can claim for password sign-in.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { $I } from "../../internal/identity.ts"

/**
 * One canonical sign-in name, used as the key of its claim across all organizations.
 *
 * @category schemas
 */
export const Username = S.String.check(S.isPattern(/^[a-z0-9_.]{3,30}$/)).pipe(
  S.brand("Username"),
  $I.annotate("Username", { description: "The lowercase ASCII sign-in name of one account" })
)

/** The canonical sign-in name code uses to address a claim. */
export type Username = typeof Username.Type

/** The canonical wire representation of a sign-in name. */
export declare namespace Username {
  export type Encoded = string
}

/**
 * A member's spelling of a username, validated before converting ASCII letters to lowercase.
 *
 * @category schemas
 */
export const TypedUsername = S.String.check(S.isPattern(/^[A-Za-z0-9_.]{3,30}$/)).pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  S.decodeTo(Username),
  $I.annotate("TypedUsername", { description: "The sign-in name as typed, decoded to its canonical claim key" })
)

/** A member's sign-in name after decoding. */
export type TypedUsername = typeof TypedUsername.Type

/** A member's sign-in name as entered. */
export declare namespace TypedUsername {
  export type Encoded = string
}
