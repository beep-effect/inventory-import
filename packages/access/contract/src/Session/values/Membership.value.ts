/**
 * An organization a test account belongs to, and its role there, as the sign-in page shows it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Role } from "@inventory/kernel/Role"
import { noTerm } from "@inventory/kernel/TermsPointer"
import { DisplayName } from "@inventory/kernel/Text"

import { $AccessContractId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

/**
 * An organization a test account belongs to, and its role there.
 *
 * It stands for no term (decision 21): it holds no member id, so it names no membership, only what the sign-in page
 * shows of one. Its own annotations say so, and none of its fields carries a mark (gate 5's P15).
 *
 * @category schemas
 */
export class Membership extends S.Opaque<Membership, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationName: DisplayName.pipe(S.annotateKey({ description: "The organization's name" })),
    role: Role.pipe(S.annotateKey({ description: "The account's role in this organization" }))
  }).pipe(
    $I.annoteSchema("Membership", {
      description: "An organization the account belongs to, earliest first, and its role there.",
      ...noTerm("Screen")
    })
  )
) {}

/** The encoded value of `Membership`, written out. */
export declare namespace Membership {
  export interface Encoded {
    readonly organizationName: DisplayName.Encoded
    readonly role: Role.Encoded
  }
}
