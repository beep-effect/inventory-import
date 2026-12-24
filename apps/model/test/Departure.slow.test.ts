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
import * as P from "effect/Predicate"
import type * as Scope from "effect/Scope"
import * as Headers from "effect/http/Headers"

import * as Domain from "@alchemy.run/domain"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import { MemberId, OrganizationId, UserId } from "@inventory/kernel/Ids"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { HostedModels, depart, departureOn, modelsOn, processReceiptKey } from "@inventory/model-app/Models"

import { catalogueOn } from "../src/CatalogueHistory.host.ts"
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

const repositoryId = "01ARZ3NDEKTSV4RRFFQ69G5FAV"
const calls: Array<unknown> = []
const history = catalogueOn(() => ({
  catalogue: (call: unknown) => {
    calls.push(call)
    if (P.hasProperty(call, "_tag") && call._tag === "Locate")
      return Promise.resolve({ repositoryId: calls.length === 1 ? repositoryId : null })
    return Promise.resolve({ erased: calls.length === 3 })
  }
}))

const hosted = Layer.unwrap(
  departureOn({ trial: () => O.none(), history: O.some(history) }).pipe(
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
      const anonymous = yield* depart({ models, headers: Headers.empty, request })
      expect(anonymous.status).toBe(404)
      const wrong = yield* depart({
        models,
        headers,
        request: DepartureRequest.make({ organizationId, slug: "ORG_PRAIRIE" })
      })
      expect(wrong.status).toBe(409)
      const { records } = yield* Effect.fromOption(models.departure).pipe(Effect.orDie)
      const send = depart({ models, headers, request })
      const busy = yield* records.write({ organizationId, run: send.pipe(Effect.map((reply) => reply.status)) })
      assertSome(busy, 409)
      const first = yield* send
      expect(first.status).toBe(503)
      const closed = yield* records.closed(request)
      const page = yield* records.page({ request, aggregate: "Organization" })
      const blocked = yield* records.write({ organizationId, run: Effect.succeed(true) })
      expect(closed).toBe(true)
      expect(page).toMatchObject([{ instance: organizationId }])
      expect(blocked).toEqual(O.none())
      const retry = yield* send
      expect(retry.status).toBe(200)
      expect(calls).toEqual([
        { _tag: "Locate", organizationId },
        { _tag: "Erase", organizationId, repositoryId },
        { _tag: "Erase", organizationId, repositoryId },
        { _tag: "Locate", organizationId }
      ])
      const after = yield* records.write({ organizationId, run: Effect.succeed(true) })
      expect(after).toEqual(O.none())
      const other = yield* records.write({
        organizationId: OrganizationId.make("org_northline"),
        run: Effect.succeed(true)
      })
      assertSome(other, true)
      const repeated = yield* send
      expect(repeated.status).toBe(409)
      // Retrying an old operator founding must not bring a deleted id back to life.
      const reused = yield* raw
        .FoundOrganization(
          FoundOrganization.Command.make({
            organizationId,
            name: "Prairie",
            memberId: MemberId.make("new-member"),
            userId: UserId.make("new-account")
          }),
          { headers }
        )
        .pipe(Effect.exit)
      expect(reused._tag).toBe("Failure")
    })
  )
})
