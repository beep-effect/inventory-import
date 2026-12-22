/**
 * Notify the account named by an accepted member addition.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as Domain from "@alchemy.run/domain"
import type { TriggerOf } from "@alchemy.run/domain/Policy"
import type { RuntimeContext } from "alchemy/RuntimeContext"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { Organization } from "@inventory/access-domain/Organization/Organization.aggregate"
import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
import type { OrganizationId, UserId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"

import { $I } from "../internal/identity.ts"
import { Mailer, Notice } from "./Mailer.external.ts"

/**
 * Notify an account that an administrator added it to an organization
 *
 * **Details**
 *
 * The organization records a join only for a new addition. Founding also records a MemberJoined event
 * on the member, so using that event instead would notify the founder too.
 *
 * @category models
 */
export class MailOnAdd extends Domain.Policy(
  "MailOnAdd",
  { from: Organization, on: [JoinCounted.Event] },
  $I.named("MailOnAdd", { description: "Notify an account that an administrator added it to an organization" })
) {}

/**
 * Resolve the joined account in its own organization and skip an unavailable address.
 *
 * @see {@link MailOnAdd} for the event that causes this call
 * @category layers
 */
export const mailOnAdd = (
  addressOf: (scope: {
    readonly organizationId: OrganizationId
    readonly userId: UserId
  }) => Effect.Effect<O.Option<AccountEmail>, StorageUnavailable>
) =>
  MailOnAdd.toLayer(
    Effect.gen(function* () {
      const mailer = yield* Mailer
      return Effect.fn("MailOnAdd.added")(function* ({
        source,
        event,
        envelope
      }: TriggerOf<typeof MailOnAdd>): Effect.fn.Return<void, never, RuntimeContext> {
        const organizationId = source.id
        const address = yield* addressOf({ organizationId, userId: event.userId }).pipe(storageInBackground)
        if (O.isNone(address)) return
        yield* mailer.send({
          to: address.value,
          organizationId,
          notice: Notice.cases.Added.make({ role: event.role, by: event.by }),
          key: `${envelope.stream}/${envelope.seq}`
        })
      })
    })
  )
