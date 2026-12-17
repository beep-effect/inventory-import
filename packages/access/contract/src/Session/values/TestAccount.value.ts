/**
 * A seeded test account the sign-in page offers in one click.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { AccountEmail } from "../../values/AccountEmail.value.ts"
import { Membership } from "./Membership.value.ts"

/**
 * A local test account: written by `bun run dev`, never in a deployed database.
 *
 * **Details**
 *
 * The sign-in page offers this account in one click. Each {@link Membership} gives its organization and role.
 *
 * @see {@link TestAccount.Encoded} for the account details offered by the local sign-in page
 * @category models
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
    $I.annotate("TestAccount", {
      description: "A local test account: written by `bun run dev`, never in a deployed database."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace TestAccount {
  /**
   * The label, email and memberships of one test account shown in the sign-in chooser.
   *
   * @see {@link TestAccount} for the schema that reads a seeded account and its memberships
   * @category models
   */
  export interface Encoded {
    readonly email: AccountEmail.Encoded
    readonly name: DisplayName.Encoded
    readonly memberships: ReadonlyArray<Membership.Encoded>
  }
}
