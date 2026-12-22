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

const delivery = {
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
    added: { args: { ...delivery, role: Role, by: MemberId }, success },
    importIn: {
      args: { ...delivery, created: S.Natural, updated: S.Natural, already: S.Natural, notImported: S.Natural },
      success
    },
    importTakenBack: {
      args: { ...delivery, removed: S.Natural, restored: S.Natural, kept: S.Natural, keptReplaced: S.Natural },
      success
    }
  },
  $I.named("Mailer", { description: "Tell the account holder about an addition, a confirmation or a take-back" })
) {}
