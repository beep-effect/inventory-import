/**
 * A sign-in account an email found, as the people's store reads and adds it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { UserId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * A sign-in account: who it is and the name they signed up with
 *
 * **Details**
 *
 * A sign-in account an email found: who to add, and the name they signed up with.
 *
 * @see {@link Account.Encoded} for the account fields needed to construct a membership
 * @category models
 */
export class Account extends S.Opaque<Account, { readonly brand: unique symbol }>()(
  S.Struct({ userId: UserId, name: DisplayName }).pipe(
    $I.annotate("Account", { description: "A sign-in account: who it is and the name they signed up with" })
  )
) {}
export declare namespace Account {
  /**
   * The sign-in account details used to construct a membership.
   *
   * @see {@link Account} for the schema that checks the account behind a membership
   * @category models
   */
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly name: DisplayName.Encoded
  }
}
