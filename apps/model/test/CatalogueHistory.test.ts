/**
 * Session and organization boundaries of the private Git adapter.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import { RuntimeContext } from "alchemy/RuntimeContext"
import { vi } from "vitest"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogueHistory } from "@inventory/catalog-domain/Import/CatalogueHistory.external"
import { CatalogueEntry, CatalogueKey } from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
import { ImportNotice } from "@inventory/catalog-domain/Import/values/ImportNotice.value"
import type { OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { catalogueOn, gitCalls } from "../src/CatalogueHistory.host.ts"
import { PeopleStillIn, ana, as, hal } from "./support/binding.ts"

const commit = "0123456789012345678901234567890123456789"
const importId = ImportId.make("00000000-0000-4000-8000-000000000018")
const entry = CatalogueEntry.make({
  key: CatalogueKey.make({ organizationId: hal.organizationId, importId, change: 1 }),
  actions: [],
  result: ImportNotice.cases.ImportIn.make({ created: 0, updated: 0, already: 1, notImported: 0 })
})
const write: OrganizationRecords["Service"]["write"] = ({ organizationId, run }) =>
  organizationId === hal.organizationId ? Effect.asSome(run) : Effect.succeedNone
const closed: OrganizationRecords["Service"]["write"] = () => Effect.succeedNone

it.effect(
  "only a current admin can list and read a commit and no caller can select another owner",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const people = yield* Layer.build(PeopleStillIn)
    const sessions = yield* SessionLookup.pipe(Effect.provideContext(people))
    const file = yield* S.encodeEffect(S.fromJsonString(CatalogueEntry))(entry).pipe(Effect.orDie)
    const catalogue = vi
      .fn()
      .mockResolvedValueOnce({ commit })
      .mockResolvedValueOnce({ entries: [{ change: importId + "/1", commit }] })
      .mockResolvedValueOnce({ file })
    const git = catalogueOn(() => ({ catalogue }))
    const save = Effect.flatMap(CatalogueHistory, (history) => history.write({ entry }))
    const using = (gate: typeof write) =>
      git.layer({ write: gate }).pipe(
        Layer.merge(RuntimeContext.phantom),
        Layer.build,
        Effect.flatMap((context) => Effect.provideContext(save, context))
      )
    const receipt = yield* using(write)
    expect(receipt).toEqual(O.some({ commit }))
    const serve = ({
      actor,
      query,
      lookup,
      gate
    }: {
      readonly actor: typeof hal
      readonly query: string
      readonly lookup: SessionLookupShape
      readonly gate: typeof write
    }) =>
      git
        .serve({ records: { write: gate }, sessions: lookup })
        .pipe(
          Effect.provideService(
            HttpServerRequest.HttpServerRequest,
            HttpServerRequest.fromWeb(new Request("https://model.test/catalog/server/history" + query, as(actor)))
          )
        )
    const admin = { actor: hal, query: "?commit=" + commit, lookup: sessions, gate: write }
    const gone = { ...sessions, memberNow: () => Effect.succeedNone }
    const open: typeof write = ({ run }) => Effect.asSome(run)
    for (const attempt of [
      { ...admin, actor: ana, gate: open },
      { ...admin, lookup: gone },
      { ...admin, gate: closed },
      { ...admin, query: admin.query + "&organizationId=org_prairie" },
      { ...admin, query: admin.query + "&commit=" + commit }
    ])
      expect((yield* serve(attempt)).status).toBe(404)
    expect(catalogue).toHaveBeenCalledTimes(1)
    const list = yield* serve({ ...admin, query: "" })
    expect(list.status).toBe(200)
    const result = yield* serve(admin)
    expect(result.status).toBe(200)
    expect(result.headers["cache-control"]).toBe("private, no-store")
    expect(catalogue.mock.calls).toEqual([
      [gitCalls.Write.make({ organizationId: hal.organizationId, file })],
      [gitCalls.List.make({ organizationId: hal.organizationId })],
      [gitCalls.Read.make({ organizationId: hal.organizationId, commit })]
    ])
    // Even a faulty transport returning a file from another organization is refused.
    const other = catalogueOn(() => ({
      catalogue: vi.fn().mockResolvedValue({ file: Str.replace(hal.organizationId, ana.organizationId)(file) })
    }))
    const foreign = yield* other
      .serve({ records: { write }, sessions })
      .pipe(
        Effect.provideService(
          HttpServerRequest.HttpServerRequest,
          HttpServerRequest.fromWeb(new Request("https://model.test/catalog/server/history" + admin.query, as(hal)))
        )
      )
    expect(foreign.status).toBe(404)
    const denied = yield* using(closed)
    expect(denied).toEqual(O.none())
    expect(catalogue).toHaveBeenCalledTimes(3)
  }, Effect.scoped)
)

it.effect(
  "the adapter accepts only a confirmed purge of the saved repository",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable> {
    const target = { organizationId: hal.organizationId, repositoryId: "01ARZ3NDEKTSV4RRFFQ69G5FAV" }
    const catalogue = vi.fn().mockResolvedValueOnce({ erased: false }).mockResolvedValueOnce({ erased: true })
    const git = catalogueOn(() => ({ catalogue }))
    const pending = yield* git.erase(target).pipe(Effect.flip, Effect.orDie)
    expect(pending.during).toBe("Write")
    yield* git.erase(target)
    expect(catalogue.mock.calls).toEqual([[gitCalls.Erase.make(target)], [gitCalls.Erase.make(target)]])
  })
)
