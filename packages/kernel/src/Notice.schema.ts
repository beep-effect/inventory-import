/**
 * Delivery fields shared by membership and import notices. Each domain supplies its own address schema.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { OrganizationId } from "./Ids.id.ts"
import { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Scope, organization name and stable retry key for a notice about one committed event.
 *
 * @category models
 */
export const noticeFields = {
  organizationId: OrganizationId,
  organizationName: DisplayName.pipe(
    $I.annotate("OrganizationName", {
      description: "The organization's display name when the notice is delivered"
    }),
    S.annotateKey({ description: "The organization's display name when the notice is delivered" })
  ),
  key: S.NonEmptyString.check(S.isMaxLength(256)).pipe(
    $I.annotate("Key", { description: "The event stream and sequence used for delivery retries" }),
    S.annotateKey({ description: "The event stream and sequence used for delivery retries" })
  )
}

/**
 * The sender can decline delivery when disabled or when the recipient is outside its allowed list.
 *
 * @category models
 */
export const noticeReceipt = {
  delivery: LiteralKit(["Sent", "NotSent"]).pipe(
    $I.annotate("Delivery", { description: "Whether the sender accepted the notice" }),
    S.annotateKey({ description: "Whether the sender accepted the notice" })
  )
}
