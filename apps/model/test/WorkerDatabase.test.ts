/** Shared D1 construction and lazy acquisition in the model Worker's composition. */

import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import type * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"

import { WorkerEnvironment } from "@alchemy.run/cloudflare"
import * as SQL from "@alchemy.run/cloudflare/D1/SQL"
import * as Domain from "@alchemy.run/domain"
import { vi } from "vitest"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogueHistory } from "@inventory/catalog-domain/Import/CatalogueHistory.external"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { HostedModel } from "@inventory/model-app/HostedModel"
import { modelsWorker } from "@inventory/model-app/Models"

import { modelServices } from "../src/ModelServices.layer.ts"
import { at } from "./support/binding.ts"
import { siteSecret, withWorkerSettings } from "./support/signIn.ts"
import { saidPerCall, throughBinding } from "./support/throughBinding.ts"

const authMock = vi.hoisted(() => {
  const findOne = vi
    .fn()
    .mockResolvedValueOnce({
      id: "mem_ana",
      organizationId: "org_prairie",
      userId: "user_ana",
      name: "Ana",
      role: "editor"
    })
    .mockResolvedValueOnce({ id: "org_prairie", name: "Prairie Hardware" })
    .mockResolvedValueOnce({ id: "user_ana", name: "Ana", email: "ana@example.test" })
  const findMany = vi.fn().mockResolvedValue([])
  const count = vi.fn().mockResolvedValue(0)
  const resolvedContext = vi.fn().mockResolvedValue({ adapter: { findOne, findMany, count } })
  return { findOne, resolvedContext }
})

vi.mock("@alchemy.run/cloudflare/D1/SQL", { spy: true })
vi.mock("@alchemy.run/better-auth/BetterAuth", () => ({
  BetterAuth: () =>
    Effect.succeed({
      getSession: () =>
        Effect.succeed({
          session: {
            userId: "user_ana",
            activeOrganizationId: "org_prairie",
            expiresAt: DateTime.toDateUtc(DateTime.makeUnsafe("2100-01-01T00:00:00Z"))
          },
          user: { email: "ana@example.test" }
        }),
      auth: Effect.sync(() => ({ $context: authMock.resolvedContext() }))
    })
}))

it.effect(
  "builds one deferred D1 layer and answers a Catalog read through the directory and draft store",
  Effect.fnUntraced(
    function* (): Effect.fn.Return<void, Config.ConfigError, Scope.Scope> {
      // The draft store reads through Drizzle, which asks for its rows as arrays (`raw`).
      const prepare = vi.fn(() => ({
        bind: () => ({
          all: vi.fn().mockResolvedValue({ results: [] }),
          raw: vi.fn().mockResolvedValue([])
        })
      }))
      const DB = { prepare, batch: vi.fn() }
      const services = yield* modelServices(Domain.InMemory).pipe(
        Layer.build,
        Effect.provideService(WorkerEnvironment, { DB, CATALOGUE: { catalogue: vi.fn() } })
      )
      yield* services.pipe(Context.getOption(CatalogueHistory), Effect.fromOption, Effect.orDie)
      const { fetch } = yield* modelsWorker.pipe(Effect.provideContext(services))
      expect(SQL.D1Layer).toHaveBeenCalledTimes(1)
      expect(prepare).not.toHaveBeenCalled()
      expect(authMock.findOne).not.toHaveBeenCalled()
      const scope = yield* Effect.scope
      const member = yield* CatalogMemberApi.clientHttp(at(HostedModel.memberPath("catalog"))).pipe(
        Effect.provideService(HttpClient.HttpClient, throughBinding({ fetch, scope }))
      )
      const read = yield* member
        .MySteps({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63") }, { atLeast: [] })
        .pipe(Effect.result)
      assertFailure(read, ImportNotFound.make({ reason: NoImportThere }))
      expect(authMock.findOne).toHaveBeenCalledWith(expect.objectContaining({ model: "member" }))
      expect(prepare).toHaveBeenCalledWith(expect.stringContaining('from "importDraft"'))
    },
    saidPerCall,
    Effect.scoped,
    withWorkerSettings(O.some(siteSecret))
  )
)
