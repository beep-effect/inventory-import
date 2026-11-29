/**
 * A sign-in account an email found, as the people's store reads and adds it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { UserId } from "@inventory/kernel/Ids"
import { DisplayName } from "@inventory/kernel/Text"

import { $AccessDomainId } from "../../internal/identity.ts"

// The identifier keeps the subject it had in PeopleStore.port.ts: the annotation reads "People/PeopleStore".
const $I = $AccessDomainId.create("People/PeopleStore")

/**
 * A sign-in account an email found: who to add, and the name they signed up with.
 *
 * @category schemas
 */
export class Account extends S.Opaque<Account, { readonly brand: unique symbol }>()(
  S.Struct({ userId: UserId, name: DisplayName }).pipe(
    $I.annoteSchema("Account", { description: "A sign-in account: who it is and the name they signed up with" })
  )
) {}
/** The encoded value of `Account`, written out. */
export declare namespace Account {
  export interface Encoded {
    readonly userId: UserId.Encoded
    readonly name: DisplayName.Encoded
  }
}
