/**
 * A seeded test account the sign-in page offers in one click.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DisplayName } from "@inventory/kernel/Text"

import { $AccessContractId } from "../../internal/identity.ts"
import { AccountEmail } from "../../values/AccountEmail.value.ts"
import { Membership } from "./Membership.value.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

/**
 * A seeded test account the sign-in page offers in one click: who it is, and where it belongs as what.
 *
 * @category schemas
 */
export class TestAccount extends S.Opaque<TestAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    email: AccountEmail.pipe(
      S.flip,
      S.annotateKey({ description: "The email the account signs in with" }),
      S.flip,
      S.annotateKey({ description: "The email the account signs in with" })
    ),
    name: DisplayName.pipe(S.annotateKey({ description: "The account's name, as the sign-in page shows it" })),
    memberships: S.Array(
      S.suspend(() => Membership).annotateKey({ description: "The account's role in one organization" })
    )
      .check(S.isMaxLength(20))
      .pipe(S.annotateKey({ description: "Where the account belongs, earliest first" }))
  }).pipe(
    $I.annoteSchema("TestAccount", {
      description: "A local test account: written by `bun run dev`, never in a deployed database."
    })
  )
) {}

/** The encoded value of `TestAccount`, written out. */
export declare namespace TestAccount {
  export interface Encoded {
    readonly email: AccountEmail.Encoded
    readonly name: DisplayName.Encoded
    readonly memberships: ReadonlyArray<Membership.Encoded>
  }
}
