/**
 * The test accounts a local copy offers, and the one password they share.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $AccessContractId } from "../../internal/identity.ts"
import { TestAccount } from "./TestAccount.value.ts"

// The identifier keeps the subject it had in SessionState.read.ts: the annotation reads "Session/SessionState".
const $I = $AccessContractId.create("Session/SessionState")

/**
 * The test accounts a local copy offers, and the one password they share.
 *
 * @category schemas
 */
export class TestAccountsOffer extends S.Opaque<TestAccountsOffer, { readonly brand: unique symbol }>()(
  S.Struct({
    password: S.String.check(S.isMinLength(1), S.isMaxLength(128)).pipe(
      S.annotateKey({ description: "The one password every test account shares; it is in the README" })
    ),
    accounts: S.Array(
      S.suspend(() => TestAccount).annotateKey({ description: "One seeded test account offered on the sign-in page" })
    )
      .check(S.isMaxLength(50))
      .pipe(S.annotateKey({ description: "The test accounts this copy's database holds" }))
  }).pipe($I.annoteSchema("TestAccountsOffer", { description: "The test accounts to offer and their password." }))
) {}

/** The encoded value of `TestAccountsOffer`, written out. */
export declare namespace TestAccountsOffer {
  export interface Encoded {
    readonly password: string
    readonly accounts: ReadonlyArray<TestAccount.Encoded>
  }
}
