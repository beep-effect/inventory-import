/**
 * The recipient of a notice read through Better Auth's adapter. Every read starts from a member row of the named
 * organization that is not removed, so nobody is found through another organization or after they left.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"

import type { NoticeRecipientsShape } from "@inventory/kernel/NoticeRecipients"
import { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { AuthModels, findAuthRow } from "./internal/authRead.ts"
import { readRefused } from "./internal/storage.ts"

type Member = Parameters<NoticeRecipientsShape["recipientOf"]>[0]
type Recipient = Effect.Success<ReturnType<NoticeRecipientsShape["recipientOf"]>>

/**
 * {@link NoticeRecipients} over Better Auth's `member`, `organization` and `user` models.
 *
 * **Details**
 *
 * The three rows are read at delivery, so a changed address or organization name is the one used. A member without
 * an account, a missing account and a missing organization each give no recipient.
 *
 * @category layers
 */
export const NoticeRecipientsD1: Layer.Layer<NoticeRecipients, never, BetterAuth> = Layer.effect(
  NoticeRecipients,
  Effect.gen(function* () {
    const { adapter } = yield* BetterAuth

    const read = Effect.fnUntraced(function* ({
      organizationId,
      memberId
    }: Member): Effect.fn.Return<Recipient, BetterAuthError | S.SchemaError> {
      const member = yield* findAuthRow({
        adapter,
        spec: AuthModels.member,
        where: [
          { field: "id", value: memberId },
          { field: "organizationId", value: organizationId },
          { field: "removedAt", value: null }
        ]
      })
      const userId = O.flatMap(member, (row) => row.userId)
      if (O.isNone(userId)) return O.none()
      const organization = yield* findAuthRow({
        adapter,
        spec: AuthModels.organization,
        where: [{ field: "id", value: organizationId }]
      })
      const user = yield* findAuthRow({
        adapter,
        spec: AuthModels.user,
        where: [{ field: "id", value: userId.value }]
      })
      return O.zipWith(organization, user, ({ name }, { email }) => ({ email, organizationName: name }))
    })

    const recipientOf: NoticeRecipientsShape["recipientOf"] = Effect.fn("NoticeRecipients.recipientOf")(function* (
      member: Member
    ): Effect.fn.Return<Recipient, StorageUnavailable> {
      return yield* read(member).pipe(readRefused("NoticeRecipients.recipientOf"))
    })
    return NoticeRecipients.of({ recipientOf })
  })
)
