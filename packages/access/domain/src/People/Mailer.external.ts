/**
 * Private notices about one committed event. Addresses are resolved outside the history.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { MemberId } from "@inventory/kernel/Ids"
import { noticeFields, noticeReceipt } from "@inventory/kernel/Notice"
import { Role } from "@inventory/kernel/Role"

import { $I } from "../internal/identity.ts"

const delivery = {
  ...noticeFields,
  role: Role,
  by: MemberId,
  to: AccountEmail.pipe(S.annotateKey({ description: "The intended recipient's current account address" }))
}

/**
 * Tell the account holder about their new membership
 *
 * **Details**
 *
 * Each request carries one event's idempotency key. The address is resolved at delivery and never stored on the event.
 *
 * @category models
 */
export class Mailer extends Domain.ExternalSystem(
  "Mailer",
  {
    added: { args: delivery, success: noticeReceipt }
  },
  $I.named("Mailer", { description: "Tell the account holder about their new membership" })
) {}
