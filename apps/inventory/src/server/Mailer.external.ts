/**
 * Private notices about one committed event. Addresses are resolved outside the history.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OrganizationId, MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

/**
 * The membership change or import counts described in one private notice
 *
 * @see {@link Mailer} for the recipient and event key
 * @category models
 */
export const Notice = S.TaggedUnion({
  Added: { role: Role, by: MemberId },
  ImportIn: { created: S.Natural, updated: S.Natural, already: S.Natural, notImported: S.Natural },
  ImportTakenBack: { removed: S.Natural, restored: S.Natural, kept: S.Natural, keptReplaced: S.Natural }
}).pipe(
  $I.annotate("Notice", { description: "The membership change or import counts described in one private notice" })
)
export type Notice = typeof Notice.Type
export declare namespace Notice {
  /** The notice as encoded for delivery.
   *
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Added"; readonly role: Role.Encoded; readonly by: MemberId.Encoded }
    | {
        readonly _tag: "ImportIn"
        readonly created: number
        readonly updated: number
        readonly already: number
        readonly notImported: number
      }
    | {
        readonly _tag: "ImportTakenBack"
        readonly removed: number
        readonly restored: number
        readonly kept: number
        readonly keptReplaced: number
      }
}

const delivery = {
  notice: Notice,
  to: AccountEmail.pipe(S.annotateKey({ description: "The intended recipient's current account address" })),
  organizationId: OrganizationId,
  key: S.NonEmptyString.check(S.isMaxLength(256)).pipe(
    S.annotateKey({ description: "The event stream and sequence used for delivery retries" })
  )
}
const success = {
  delivery: S.Literals(["Sent", "NotSent"]).pipe(
    S.annotateKey({ description: "Whether the sender accepted the notice or delivery was off" })
  )
}

/**
 * Tell the account holder about an addition, a confirmation or a take-back
 *
 * **Details**
 *
 * Each request carries one event's idempotency key. The counts describe the act at the press. A later
 * item write may change the final totals. No event contains an email address.
 *
 * @category models
 */
export class Mailer extends Domain.ExternalSystem(
  "Mailer",
  {
    send: { args: delivery, success }
  },
  $I.named("Mailer", { description: "Tell the account holder about an addition, a confirmation or a take-back" })
) {}
