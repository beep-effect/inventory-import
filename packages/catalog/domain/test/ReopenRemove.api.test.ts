/**
 * Reopening through the member Api and removing through the server Api, on the in-process memory host.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { NotClosed } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"

import { CatalogMemberApi } from "../src/CatalogMember.api.ts"
import { CatalogServerApi } from "../src/CatalogServer.api.ts"
import { DraftRows } from "../src/Draft/DraftRows.projection.ts"
import { columnsByHeading, skuInA } from "./columnTexts.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"
import { stagedTableOf } from "./support.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")
const neverStaged = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c64")
const ana = Actor.make({ organizationId: "org_prairie", memberId: "ana", role: "editor", agent: O.none() })
const table = stagedTableOf({
  fileName: "items.csv",
  headings: ["Name", "Cost", "SKU"],
  lines: [
    { Name: "Hex bolt M8", Cost: "0.42", SKU: "HBM-0008" },
    { Name: "Nut M8", Cost: "0.10", SKU: "NUT-0008" }
  ]
})

const uploaded = {
  by: "ana",
  action: "Uploaded a file",
  detail: "items.csv: 2 rows staged, nothing imported yet"
}

const staged = Effect.gen(function* () {
  const memory = InMemory.make()
  const drafts = yield* Layer.build(draftRowsMemory)
  const draftStore = Context.get(drafts, DraftStore)
  const { ref } = Context.get(drafts, DraftRowsMemory)
  yield* Ref.update(ref, (state) => ({
    ...state,
    compared: HashMap.set(state.compared, importId, { table, storedItems: [], createdIds: [], suggestions: [] })
  }))
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(EveryoneStillIn),
      Layer.provide(itemRowsMemory),
      Layer.provide(Layer.succeedContext(drafts))
    )
  )
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const memberClient = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
  const serverClient = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
  const member = Context.get(memberClient, CatalogMemberApi.Client)
  const server = Context.get(serverClient, CatalogServerApi.Client)
  const applied = (receipt: { readonly stream: string; readonly version: number }) =>
    DraftRows.caughtUp(receipt).pipe(Effect.provideContext(model))
  const receipt = yield* server.StageImport({
    importId,
    fileName: table.fileName,
    rows: table.rows.length,
    columns: columnsByHeading
  })
  yield* applied(receipt)
  const activity = Ref.get(ref).pipe(Effect.map((state) => HashMap.get(state.activity, importId)))
  const commitCount = () => memory.control.commits.length
  return { member, server, draftStore, applied, activity, commitCount }
})

const plan = {
  importId,
  seen: 0,
  planAt: 0,
  shown: "plan",
  plan: "plan",
  planId: "confirm-1",
  created: 1,
  updated: 0,
  already: 0,
  notImported: 1
}

describe("ReopenImport and RemoveImport through their Apis", () => {
  it.effect("a stale remove is refused ReviewMovedOn and commits nothing", () =>
    Effect.gen(function* () {
      const { member, server, applied, activity, commitCount } = yield* staged
      yield* member.MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0 }).pipe(Effect.flatMap(applied))
      const before = commitCount()
      const refused = yield* Effect.flip(server.RemoveImport({ importId, seen: 0 }))
      expect(refused).toEqual(ReviewMovedOn.make({ last: 1 }))
      expect(commitCount()).toBe(before)
      const lines = yield* activity
      expect(lines).toEqual(O.some([uploaded]))
    }).pipe(Effect.scoped)
  )

  it.effect("an open import whose confirm still stands is refused HasItemsInForce", () =>
    Effect.gen(function* () {
      const { member, server, applied, commitCount } = yield* staged
      yield* server.ConfirmImport(plan).pipe(Effect.flatMap(applied))
      yield* member.ReopenImport({ importId, seen: 1 }).pipe(Effect.flatMap(applied))
      const before = commitCount()
      const refused = yield* Effect.flip(server.RemoveImport({ importId, seen: 2 }))
      expect(refused).toEqual(HasItemsInForce.make({}))
      expect(commitCount()).toBe(before)
    }).pipe(Effect.scoped)
  )

  it.effect("reopening an open import is refused NotClosed", () =>
    Effect.gen(function* () {
      const { member, activity, commitCount } = yield* staged
      const before = commitCount()
      const refused = yield* Effect.flip(member.ReopenImport({ importId, seen: 0 }))
      expect(refused).toEqual(NotClosed.make({}))
      expect(commitCount()).toBe(before)
      const lines = yield* activity
      expect(lines).toEqual(O.some([uploaded]))
    }).pipe(Effect.scoped)
  )

  it.effect("reopening after a take-back records why it is being reviewed again", () =>
    Effect.gen(function* () {
      const { member, server, applied, activity } = yield* staged
      yield* server.ConfirmImport(plan).pipe(Effect.flatMap(applied))
      yield* server.MarkItemsWritten({ importId, plan: plan.planId })
      yield* server.TakeBackImport({ importId, seen: 1, kept: 0, keptReplaced: 0 }).pipe(Effect.flatMap(applied))
      yield* member.ReopenImport({ importId, seen: 2 }).pipe(Effect.flatMap(applied))
      const reopened = yield* activity
      expect(reopened).toEqual(
        O.some([
          uploaded,
          {
            by: "ana",
            action: "Reopened an import",
            detail: "items.csv: to review again after it was taken back"
          }
        ])
      )
      yield* server.RemoveImport({ importId, seen: 3 }).pipe(Effect.flatMap(applied))
      const removed = yield* activity
      expect(removed).toEqual(
        O.some([
          uploaded,
          {
            by: "ana",
            action: "Reopened an import",
            detail: "items.csv: to review again after it was taken back"
          },
          {
            by: "ana",
            action: "Removed an import",
            detail: "items.csv: 2 rows, every item it created had been taken back"
          }
        ])
      )
    }).pipe(Effect.scoped)
  )

  it.effect("reopening after a confirm records that the rows left out can be fixed", () =>
    Effect.gen(function* () {
      const { member, server, applied, activity } = yield* staged
      yield* server.ConfirmImport(plan).pipe(Effect.flatMap(applied))
      yield* member.ReopenImport({ importId, seen: 1 }).pipe(Effect.flatMap(applied))
      const lines = yield* activity
      expect(lines).toEqual(
        O.some([
          uploaded,
          {
            by: "ana",
            action: "Reopened an import",
            detail: "items.csv: to fix the rows that were not imported"
          }
        ])
      )
    }).pipe(Effect.scoped)
  )

  it.effect("removing a staged import clears the draft and keeps its Activity", () =>
    Effect.gen(function* () {
      const { server, applied, draftStore, activity } = yield* staged
      const empty = yield* draftStore.read(neverStaged)
      const stagedDraft = yield* draftStore.read(importId)
      const stagedFacts = yield* draftStore.facts(importId)
      expect(stagedDraft).not.toEqual(empty)
      expect(stagedFacts).not.toEqual([])
      yield* server.RemoveImport({ importId, seen: 0 }).pipe(Effect.flatMap(applied))
      const removedDraft = yield* draftStore.read(importId)
      const removedFacts = yield* draftStore.facts(importId)
      const lines = yield* activity
      expect(removedDraft).toEqual(empty)
      expect(removedFacts).toEqual([])
      expect(lines).toEqual(
        O.some([
          uploaded,
          {
            by: "ana",
            action: "Removed an import",
            detail: "items.csv: 2 rows, nothing had been imported"
          }
        ])
      )
    }).pipe(Effect.scoped)
  )
})
