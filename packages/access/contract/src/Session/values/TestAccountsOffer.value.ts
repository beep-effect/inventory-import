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
 * The local sign-in page offers one choice per {@link TestAccount}. All choices share a password.
 *
 * @see {@link TestAccountsOffer.Encoded} for the local sign-in choices and shared password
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
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace TestAccountsOffer {
  /**
   * The test sign-in choices and the shared password for those accounts.
   *
   * @see {@link TestAccountsOffer} for the schema that reads the local test accounts offer
   * @category models
   */
  export interface Encoded {
    readonly password: string
    readonly accounts: ReadonlyArray<TestAccount.Encoded>
  }
}
