/**
 * Who receives a notice, read when it is delivered. A model's history holds member ids, so the address and the
 * organization's name are looked up here and never recorded.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import type { Email } from "@beep/schema/Email"

import type { MemberId, OrganizationId } from "./Ids.id.ts"
import type { StorageUnavailable } from "./Storage.errors.ts"
import type { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Finds a member's address and the name of the organization they are in.
 *
 * @category services
 */
export interface NoticeRecipientsShape {
  /**
   * The member's current address and their organization's display name. None when the member was removed, belongs to
   * another organization, or the organization is gone. `StorageUnavailable` when the records could not be read.
   */
  readonly recipientOf: (member: {
    readonly organizationId: OrganizationId
    readonly memberId: MemberId
  }) => Effect.Effect<O.Option<{ readonly email: Email; readonly organizationName: DisplayName }>, StorageUnavailable>
}

/**
 * The lookup shared by the membership notice and the import notices. The access context's host implements it.
 *
 * @category services
 */
export class NoticeRecipients extends Context.Service<NoticeRecipients, NoticeRecipientsShape>()(
  $I.id("NoticeRecipients")
) {}

/**
 * No notice has a recipient, and nothing is read.
 *
 * **When to use**
 *
 * In a host without a configured sender, so that an event costs no lookup and no delivery.
 *
 * @see {@link NoticeRecipients} for the lookup it supplies
 * @category layers
 */
export const NoticeRecipientsEmpty = Layer.sync(NoticeRecipients, () => {
  const recipientOf: NoticeRecipientsShape["recipientOf"] = () => Effect.succeedNone
  return NoticeRecipients.of({ recipientOf })
})
