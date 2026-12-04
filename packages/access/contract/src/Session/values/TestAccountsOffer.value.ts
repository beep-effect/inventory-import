/**
 * The test accounts a local copy offers, and the one password they share.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { TestAccount } from "./TestAccount.value.ts"

/**
 * The test accounts to offer and their password.
 *
 * **Details**
 *
 * The test accounts a local copy offers, and the one password they share.
 *
 * @category models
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
  }).pipe($I.annotate("TestAccountsOffer", { description: "The test accounts to offer and their password." }))
) {}

/** The encoded value of `TestAccountsOffer`, written out. */
export declare namespace TestAccountsOffer {
  export interface Encoded {
    readonly password: string
    readonly accounts: ReadonlyArray<TestAccount.Encoded>
  }
}
