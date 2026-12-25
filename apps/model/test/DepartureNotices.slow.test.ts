/**
 * Deliver a stored envelope through the Worker's policy handlers and try closing the organization
 * inside both the address lookup and the transport.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type { Delivery, ModelHost, Platform, PolicyKit } from "@alchemy.run/domain/Platform"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import * as JoinCounted from "@inventory/access-domain/Organization/events/JoinCounted.event"
import { Mailer } from "@inventory/access-domain/People/Mailer.external"
import { OrganizationRecordsD1 } from "@inventory/access-host/OrganizationRecordsD1"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
import type { ImportNoticeRecipientState } from "@inventory/catalog-domain/Import/ImportNoticeRecipient.view"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { NoticeRecipientsShape } from "@inventory/kernel/NoticeRecipients"
import { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import { DepartureRequest, OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"
import { AccessHosted } from "@inventory/model-app/AccessHost"
import { CatalogHosted } from "@inventory/model-app/CatalogHost"

import { settlementStores } from "../src/DepartureSettlement.host.ts"
import { protectPlatform } from "../src/OrganizationWrites.host.ts"
import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"

const organizationId = OrganizationId.make("org_prairie")
const request = DepartureRequest.make({ organizationId, slug: organizationId })
const memberId = MemberId.make("mem_dana")
const importId = ImportId.make("00000000-0000-4000-8000-000000000293")
const deliveries = (owner: OrganizationId): ReadonlyArray<Delivery> => {
  const envelope = { seq: 3, commandId: "finish", at: 1000 }
  const totals = { plan: "confirm", created: 2, updated: 0 }
  const state: ImportNoticeRecipientState.Encoded = {
    organizationId: owner,
    confirmation: { ...totals, by: memberId, already: 0, notImported: 0 },
    standing: [{ by: memberId, at: "1970-01-01T00:00:00.000Z" }],
    correction: null
  }
  return [
    {
      target: { kind: "policy", name: "MailOnAdd" },
      origin: "Organization",
      source: `Organization/${owner}`,
      key: `Organization/${owner}`,
      seq: 3,
      tag: "JoinCounted",
      event: JoinCounted.Event.make({
        memberId,
        userId: UserId.make("user_dana"),
        role: "editor",
        by: MemberId.make("hal")
      }),
      envelope: { ...envelope, id: owner, stream: `Organization/${owner}` }
    },
    {
      target: { kind: "policy", name: "MailOnConfirm" },
      origin: "ImportNoticeRecipient",
      source: `ImportNoticeRecipient/${importId}`,
      key: `ImportNoticeRecipient/${importId}`,
      seq: 1,
      tag: "ItemsWritten",
      event: ItemsWritten.Event.make({ ...totals, skipped: [] }),
      state,
      root: { source: `Import/${importId}`, seq: 3 },
      envelope: { ...envelope, id: importId, seq: 1, stream: `ImportNoticeRecipient/${importId}` }
    }
  ]
}

// Save the registered kits at the boundary where a Durable Object would call run from its inbox.
const inboxes =
  (kits: Ref.Ref<ReadonlyArray<PolicyKit>>) =>
  (platform: Platform["Service"]): Platform["Service"] => ({
    ...platform,
    model: (model) =>
      platform.model(model).pipe(
        Effect.map((host) => {
          const policy: ModelHost["policy"] = (definition, kit) =>
            Ref.update(kits, A.append(kit)).pipe(Effect.andThen(host.policy(definition, kit)))
          return { ...host, policy }
        })
      )
  })

const directory = OrganizationRecordsD1.pipe(
  Layer.provide(
    D1Test.layer(
      D1TestOptions.make({
        migrations: new URL("../../inventory/migrations/", import.meta.url),
        seeds: [new URL("../../inventory/seeds/organizations.sql", import.meta.url)]
      })
    )
  )
)

layer(directory, { timeout: "60 seconds" })("Stored membership and import notices", (it) => {
  it.effect(
    "holds admission from lookup through send, retries with the same key and skips closed and absent owners",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, OrganizationRecords | Scope.Scope> {
      const records = yield* OrganizationRecords
      const keys = yield* Ref.make<ReadonlyArray<string>>([])
      const lookups = yield* Ref.make<ReadonlyArray<OrganizationId>>([])
      const cannotClose = records.close(request).pipe(
        Effect.orDie,
        Effect.map((result) => expect(result).toBe(false))
      )
      const email = yield* AccountEmail.decodeEffect("dana@example.test").pipe(Effect.orDie)
      const recipient = O.some({ email, organizationName: DisplayName.make("Example Works (test)") })
      const send = Effect.fnUntraced(function* ({
        key
      }: {
        readonly key: string
      }): Effect.fn.Return<{ readonly delivery: "Sent" }> {
        yield* cannotClose
        const earlier = yield* Ref.getAndUpdate(keys, A.append(key))
        if (!A.contains(earlier, key)) return yield* Effect.die(Invariant.make({ message: "Lost provider response" }))
        return { delivery: "Sent" }
      })
      const recipientOf: NoticeRecipientsShape["recipientOf"] = Effect.fn("NoticeRecipients.recipientOf")((who) =>
        cannotClose.pipe(Effect.andThen(Ref.update(lookups, A.append(who.organizationId))), Effect.as(recipient))
      )
      const mail = yield* Layer.build(
        Layer.mergeAll(
          Layer.sync(NoticeRecipients, () => NoticeRecipients.of({ recipientOf })),
          Mailer.toLayer(Effect.succeed({ added: send })),
          ImportMailer.toLayer(Effect.succeed({ send }))
        )
      )
      const memory = InMemory.make({ manual: true })
      const built = yield* Layer.build(
        Layer.mergeAll(memory.layer, PeopleStillIn, CatalogTwins, AccessModelStoresMemory)
      )
      const kits = yield* Ref.make<ReadonlyArray<PolicyKit>>([])
      const stores = yield* settlementStores
      const platform = built.pipe(Context.get(Domain.Platform), inboxes(kits))
      const context = built.pipe(
        Context.merge(mail),
        Context.add(Domain.Platform, protectPlatform({ records, stores, platform }))
      )
      yield* AccessHosted.pipe(Layer.merge(CatalogHosted), Layer.build, Effect.provideContext(context), Effect.orDie)
      const policies = yield* Ref.get(kits)
      const deliver = (delivery: Delivery) =>
        Effect.fromOption(A.findFirst(policies, (kit) => kit.name === delivery.target.name)).pipe(
          Effect.orDie,
          Effect.flatMap((kit) => kit.run(delivery))
        )
      for (const delivery of deliveries(organizationId)) {
        const first = yield* Effect.exit(deliver(delivery))
        assertSuccess(Exit.findDefect(first), Invariant.make({ message: "Lost provider response" }))
        yield* deliver(delivery)
      }
      const closed = yield* records.close(request)
      expect(closed).toBe(true)
      for (const owner of [organizationId, OrganizationId.make("org_absent")]) {
        yield* Effect.forEach(deliveries(owner), deliver, { discard: true, concurrency: 1 })
      }
      const addresses = yield* Ref.get(lookups)
      const sent = yield* Ref.get(keys)
      expect(addresses).toEqual([organizationId, organizationId, organizationId, organizationId])
      expect(sent).toEqual([
        `Organization/${organizationId}/3`,
        `Organization/${organizationId}/3`,
        `ImportNoticeRecipient/${importId}/1`,
        `ImportNoticeRecipient/${importId}/1`
      ])
    })
  )
})
