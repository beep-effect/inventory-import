/**
 * {@link NoticeRecipientsD1} over a synthetic Better Auth adapter: whose address and which organization name a notice
 * gets, and who has none.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { BetterAuthTest } from "@beep/better-auth/BetterAuthTest"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { authRowsBy } from "@inventory/access-host/AccessTest"
import { NoticeRecipientsD1 } from "@inventory/access-host/NoticeRecipientsD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import { StorageUnavailable } from "@inventory/kernel/Storage"

const prairie = OrganizationId.make("org_prairie")
const harbor = OrganizationId.make("org_harbor")
const departed = OrganizationId.make("org_departed")
const dana = MemberId.make("mem_dana")

type Row = Readonly<Record<string, string | null>>
const joined = { organizationId: prairie, userId: "usr_dana", name: "Dana", role: "editor", removedAt: null }
const rows: Readonly<Record<string, ReadonlyArray<Row>>> = {
  member: [
    { ...joined, id: dana },
    { ...joined, id: "mem_removed", removedAt: "2026-01-01T00:00:00.000Z" },
    { ...joined, id: "mem_unlinked", userId: null },
    { ...joined, id: "mem_departed", organizationId: departed }
  ],
  organization: [
    { id: prairie, name: "Example Works (test)" },
    { id: harbor, name: "Harbor (test)" }
  ],
  user: [{ id: "usr_dana", name: "Dana", email: "dana@example.test" }]
}

const over = (findOne: BetterAuthShape["adapter"]["findOne"]) =>
  NoticeRecipientsD1.pipe(Layer.provide(authRowsBy(findOne)), Layer.provide(BetterAuthTest.signedOut))

const stored = over(({ model, where }) =>
  Effect.succeed(
    R.get(rows, model).pipe(
      O.flatMap(A.findFirst((row) => A.every(where, ({ field, value }) => O.contains(R.get(row, field), value))))
    )
  )
)

layer(stored)("the recipient of a notice", (it) => {
  it.effect(
    "is the member's own address with the display name of the organization asked about",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, NoticeRecipients> {
      const recipients = yield* NoticeRecipients
      const found = yield* recipients.recipientOf({ organizationId: prairie, memberId: dana })
      expect(found).toEqual(
        O.map(AccountEmail.decodeOption("dana@example.test"), (email) => ({
          email,
          organizationName: "Example Works (test)"
        }))
      )
    })
  )

  it.effect.each([
    ["a member asked for through another organization", harbor, "mem_dana"],
    ["a removed member", prairie, "mem_removed"],
    ["a member with no account", prairie, "mem_unlinked"],
    ["a member whose organization is gone", departed, "mem_departed"],
    ["an unknown member", prairie, "mem_nobody"]
  ] as const)(
    "is nobody for %s",
    Effect.fnUntraced(function* ([, organizationId, memberId]): Effect.fn.Return<
      void,
      StorageUnavailable,
      NoticeRecipients
    > {
      const recipients = yield* NoticeRecipients
      const found = yield* recipients.recipientOf({ organizationId, memberId: MemberId.make(memberId) })
      assertNone(found)
    })
  )
})

const refused = over(() => Effect.fail(BetterAuthError.make({ operation: "Session", cause: "unavailable" })))

layer(refused)("records that cannot be read", (it) => {
  it.effect(
    "refuse the lookup, so the delivery is tried again instead of being taken as sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, NoticeRecipients> {
      const recipients = yield* NoticeRecipients
      const failure = yield* Effect.flip(recipients.recipientOf({ organizationId: prairie, memberId: dana }))
      expect(failure).toBeInstanceOf(StorageUnavailable)
    })
  )
})
