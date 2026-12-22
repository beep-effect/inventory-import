/**
 * Private notices about one committed event. Addresses are resolved outside the history.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { Email } from "@beep/schema/Email"

import { OrganizationId } from "@inventory/kernel/Ids"

import { $I } from "../internal/identity.ts"
import { ImportNotice } from "./values/ImportNotice.value.ts"

const delivery = {
  notice: ImportNotice,
  to: Email.pipe(S.annotateKey({ description: "The intended recipient's current account address" })),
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
 * Tell the acting member about a confirmation or a take-back
 *
 * **Details**
 *
 * Each request carries one event's idempotency key. The address is resolved at delivery and never stored on the event.
 *
 * @category models
 */
export class ImportMailer extends Domain.ExternalSystem(
  "ImportMailer",
  {
    send: { args: delivery, success }
  },
  $I.named("ImportMailer", { description: "Tell the acting member about a confirmation or a take-back" })
) {}
