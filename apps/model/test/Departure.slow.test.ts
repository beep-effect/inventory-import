/**
 * Exercise the operator's coordinator with the host's real APIs and a migrated, isolated D1.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Headers from "effect/http/Headers"

import * as Domain from "@alchemy.run/domain"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, depart, departureOn, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import { CatalogTwins, PeopleStillIn } from "./support/binding.ts"

const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../inventory/migrations/", import.meta.url),
    seeds: [new URL("../../inventory/seeds/organizations.sql", import.meta.url)]
  })
)

const sessions = Layer.effect(
  SessionLookup,
  Effect.gen(function* () {
    const existing = yield* SessionLookup
    const verdictOf: SessionLookupShape["verdictOf"] = existing.verdictOf
    const memberNow: SessionLookupShape["memberNow"] = existing.memberNow
    const operatorOf: SessionLookupShape["operatorOf"] = (headers) =>
      Effect.succeed(
        O.map(
          O.filter(Headers.get(headers, "authorization"), (value) => value === "Bearer test"),
          () => UserId.make("operator")
        )
      )
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
).pipe(Layer.provide(PeopleStillIn))

const hosted = Layer.unwrap(
  departureOn(() => O.none()).pipe(
    Effect.map((departure) =>
      modelsOn({
        platform: Domain.InMemory,
        sessions,
        departure,
        catalogStores: CatalogTwins,
        accessStores: AccessModelStoresMemory,
        knowledgeStores: KnowledgeModelStoresMemory,
        receipts: processReceiptKey
      })
    )
  )
).pipe(Layer.provide(database))

layer(hosted, { timeout: "60 seconds" })("Operator departure", (it) => {
  it.effect(
    "refuses a bypass, a member, a wrong slug and an active writer before removing just the stored organization",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, HostedModels | Scope.Scope> {
      const models = yield* HostedModels
      const organizationId = OrganizationId.make("org_prairie")
      const request = DepartureRequest.make({ organizationId, slug: organizationId })
      const headers = Headers.fromInput({ authorization: "Bearer test" })
      const raw = yield* AccessAdminApi.clientInProcess.pipe(Effect.provideContext(models.access))
      const bypass = yield* raw
        .RemoveOrganization(RemoveOrganization.Command.make({ organizationId }), { headers })
        .pipe(Effect.flip, Effect.orDie)
      expect(bypass._tag).toBe("NotAnOperator")
      expect((yield* depart({ models, headers: Headers.empty, request })).status).toBe(404)
      expect(
        (yield* depart({ models, headers, request: DepartureRequest.make({ organizationId, slug: "ORG_PRAIRIE" }) }))
          .status
      ).toBe(409)
      const { records } = yield* Effect.fromOption(models.departure).pipe(Effect.orDie)
      const send = depart({ models, headers, request })
      const busy = yield* records.write({ organizationId, run: send.pipe(Effect.map((reply) => reply.status)) })
      assertSome(busy, 409)
      expect((yield* send).status).toBe(200)
      expect(yield* records.write({ organizationId, run: Effect.succeed(true) })).toEqual(O.none())
      assertSome(
        yield* records.write({ organizationId: OrganizationId.make("org_northline"), run: Effect.succeed(true) }),
        true
      )
      expect((yield* send).status).toBe(409)
    })
  )
})
