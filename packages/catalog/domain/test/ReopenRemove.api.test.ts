/**
 * Reopening through the member Api and removing through the server Api, on the in-process memory host.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import type { CommandIdReused } from "@alchemy.run/domain/Command"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { DraftRowsMemory, draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { matchedLineId } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { DraftMatchActivity } from "@inventory/catalog-domain/Draft/values/DraftMatchActivity.value"
import type { ConfirmedSince, WithdrawnSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { MatchedSince } from "@inventory/catalog-domain/Import/Import.rejection"
import type { StillBeingTakenBack } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import type { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportNotFound } from "@inventory/catalog-domain/Import/Import.rejection"
import { NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import { ReviewMovedOn } from "@inventory/catalog-domain/Import/Import.rejection"
import type { CountsDoNotAddUp } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { ConfirmPlanExpired } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { NotWhatWasShown } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import type { PlanBehind } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { NotClosed } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import type { AlreadyStaged } from "@inventory/catalog-domain/Import/commands/StageImport.command"
import type { ItemsStillBeingWritten } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import type { MoreKeptThanInForce } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import type { NotImported } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { ActivityFact, MatchPart } from "@inventory/kernel/ActivityCatalog"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { DraftRows } from "../src/Draft/DraftRows.projection.ts"
import { columnsByHeading, skuInA } from "./columnTexts.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"
import { stagedTableOf } from "./support.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c63")
const neverStaged = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c64")
const ana = Actor.make({ organizationId: "org_prairie", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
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
  operator: O.none(),
  kind: "Upload",
  action: "UploadedAFile",
  fact: O.some(ActivityFact.cases.Uploaded.make({ fileName: "items.csv", rows: 2 })),
  detail: "items.csv: 2 rows staged, nothing imported yet"
}

const staged = Effect.gen(function* () {
  const memory = InMemory.make()
  const drafts = yield* Layer.build(draftRowsMemory)
  const draftStore = Context.get(drafts, DraftStore)
  const { ref } = Context.get(drafts, DraftRowsMemory)
  yield* Ref.update(ref, (state) =>
    Struct.assign(state, {
      compared: HashMap.set(state.compared, importId, { table, storedItems: [], createdIds: [], suggestions: [] })
    })
  )
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(EveryoneStillIn),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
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
  yield* server.BeginUpload({ uploadId: importId, rows: table.rows.length, pieces: 1 }).pipe(Effect.orDie)
  const receipt = yield* server
    .StageImport({
      importId,
      fileName: table.fileName,
      rows: table.rows.length,
      columns: columnsByHeading
    })
    .pipe(Effect.catchTag("NotUploading", Effect.die))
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
  it.effect(
    "a stale remove is refused ReviewMovedOn and commits nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | {
          readonly reply: void
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | NotOpen
      | ConfirmedSince
      | WithdrawnSince
      | MatchedSince
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { member, server, applied, activity, commitCount } = yield* staged
      yield* member
        .MatchColumn({ importId, columns: skuInA, saw: 0, opening: 0, step: O.none() })
        .pipe(Effect.flatMap(applied))
      const before = commitCount()
      const refused = yield* Effect.flip(server.RemoveImport({ importId, seen: 0 }))
      expect(refused).toEqual(ReviewMovedOn.make({ last: 1 }))
      expect(commitCount()).toBe(before)
      const lines = yield* activity
      // The match's own line stands, with the name the press recorded; the refused remove adds none.
      expect(lines).toEqual(
        O.some([
          uploaded,
          DraftMatchActivity.make({
            id: O.getOrThrow(matchedLineId({ importId, matching: 1 })),
            by: "ana",
            byName: "Ana",
            action: "MatchedAColumn",
            fact: O.some(
              ActivityFact.cases.Matched.make({
                parts: [
                  MatchPart.cases.Assigned.make({
                    key: "sku",
                    field: "SKU",
                    letter: "A",
                    heading: "Name",
                    fileName: "items.csv"
                  })
                ],
                takeBacks: []
              })
            ),
            detail: 'SKU reads column A "Name" in items.csv'
          })
        ])
      )
    }, Effect.scoped)
  )

  it.effect(
    "an open import whose confirm created an item is refused HasItemsInForce",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | {
          readonly reply: void
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | NotOpen
      | ReviewMovedOn
      | StillBeingTakenBack
      | PlanBehind
      | NotWhatWasShown
      | ConfirmPlanExpired
      | CountsDoNotAddUp
      | NotClosed
      | ItemsStillBeingWritten
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { member, server, applied, commitCount } = yield* staged
      yield* server.ConfirmImport(plan).pipe(Effect.flatMap(applied))
      yield* server.MarkItemsWritten({
        importId,
        plan: plan.planId,
        created: plan.created,
        updated: plan.updated,
        skipped: []
      })
      yield* member.ReopenImport({ importId, seen: 1 }).pipe(Effect.flatMap(applied))
      const before = commitCount()
      const refused = yield* Effect.flip(server.RemoveImport({ importId, seen: 2 }))
      expect(refused).toEqual(HasItemsInForce.make({}))
      expect(commitCount()).toBe(before)
    }, Effect.scoped)
  )

  it.effect(
    "an open import whose confirm wrote nothing is removed, and its Activity says nothing had been imported",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | {
          readonly reply: void
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | NotOpen
      | HasItemsInForce
      | ReviewMovedOn
      | StillBeingTakenBack
      | PlanBehind
      | NotWhatWasShown
      | ConfirmPlanExpired
      | CountsDoNotAddUp
      | NotClosed
      | ItemsStillBeingWritten
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { member, server, applied, activity } = yield* staged
      yield* server.ConfirmImport({ ...plan, created: 0, already: 1 }).pipe(Effect.flatMap(applied))
      yield* server.MarkItemsWritten({ importId, plan: plan.planId, created: 0, updated: 0, skipped: [] })
      yield* member.ReopenImport({ importId, seen: 1 }).pipe(Effect.flatMap(applied))
      yield* server.RemoveImport({ importId, seen: 2 }).pipe(Effect.flatMap(applied))
      const lines = yield* activity
      expect(O.flatMap(lines, A.last)).toEqual(
        O.some({
          by: "ana",
          operator: O.none(),
          kind: "Import",
          action: "RemovedAnImport",
          fact: O.some(ActivityFact.cases.RemovedOpen.make({ fileName: "items.csv", rows: 2 })),
          detail: "items.csv: 2 rows, nothing had been imported"
        })
      )
    }, Effect.scoped)
  )

  it.effect(
    "reopening an open import is refused NotClosed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | {
          readonly reply: void
          readonly stream: string
          readonly version: number
          readonly commits: readonly { readonly stream: string; readonly version: number }[]
        }
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { member, activity, commitCount } = yield* staged
      const before = commitCount()
      const refused = yield* Effect.flip(member.ReopenImport({ importId, seen: 0 }))
      expect(refused).toEqual(NotClosed.make({}))
      expect(commitCount()).toBe(before)
      const lines = yield* activity
      expect(lines).toEqual(O.some([uploaded]))
    }, Effect.scoped)
  )

  it.effect(
    "reopening after a take-back records why it is being reviewed again",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ReviewMovedOn
      | StillBeingTakenBack
      | PlanBehind
      | NotWhatWasShown
      | ConfirmPlanExpired
      | CountsDoNotAddUp
      | NotImported
      | ItemsStillBeingWritten
      | MoreKeptThanInForce
      | NotClosed
      | HasItemsInForce
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { member, server, applied, activity } = yield* staged
      yield* server.ConfirmImport(plan).pipe(Effect.flatMap(applied))
      yield* server.MarkItemsWritten({
        importId,
        plan: plan.planId,
        created: plan.created,
        updated: plan.updated,
        skipped: []
      })
      yield* server.TakeBackImport({ importId, seen: 1, kept: 0, keptReplaced: 0 }).pipe(Effect.flatMap(applied))
      // A reopen waits for the take-back's walk to be recorded.
      yield* server.MarkItemsTakenBack({
        importId,
        takeBack: 2,
        removed: plan.created,
        restored: 0,
        kept: 0,
        keptReplaced: 0,
        keptRows: [],
        undoneRows: []
      })
      yield* member.ReopenImport({ importId, seen: 2 }).pipe(Effect.flatMap(applied))
      const reopened = yield* activity
      expect(reopened).toEqual(
        O.some([
          uploaded,
          {
            by: "ana",
            operator: O.none(),
            kind: "Import",
            action: "ReopenedAnImport",
            fact: O.some(ActivityFact.cases.ReopenedAfterTakeBack.make({ fileName: "items.csv" })),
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
            operator: O.none(),
            kind: "Import",
            action: "ReopenedAnImport",
            fact: O.some(ActivityFact.cases.ReopenedAfterTakeBack.make({ fileName: "items.csv" })),
            detail: "items.csv: to review again after it was taken back"
          },
          {
            by: "ana",
            operator: O.none(),
            kind: "Import",
            action: "RemovedAnImport",
            fact: O.some(ActivityFact.cases.RemovedAfterTakeBack.make({ fileName: "items.csv", rows: 2 })),
            detail: "items.csv: 2 rows, every item it created had been taken back"
          }
        ])
      )
    }, Effect.scoped)
  )

  it.effect(
    "reopening after a confirm records that the rows left out can be fixed",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ReviewMovedOn
      | StillBeingTakenBack
      | PlanBehind
      | NotWhatWasShown
      | ConfirmPlanExpired
      | CountsDoNotAddUp
      | NotClosed
      | ItemsStillBeingWritten
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { member, server, applied, activity } = yield* staged
      yield* server.ConfirmImport(plan).pipe(Effect.flatMap(applied))
      yield* server.MarkItemsWritten({
        importId,
        plan: plan.planId,
        created: plan.created,
        updated: plan.updated,
        skipped: []
      })
      yield* member.ReopenImport({ importId, seen: 1 }).pipe(Effect.flatMap(applied))
      const lines = yield* activity
      expect(lines).toEqual(
        O.some([
          uploaded,
          {
            by: "ana",
            operator: O.none(),
            kind: "Import",
            action: "ReopenedAnImport",
            fact: O.some(ActivityFact.cases.ReopenedForRows.make({ fileName: "items.csv" })),
            detail: "items.csv: to fix the rows that were not imported"
          }
        ])
      )
    }, Effect.scoped)
  )

  it.effect(
    "removing a staged import clears the draft once and keeps its Activity on retry",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | NotSignedIn
      | NotPermitted
      | ImportNotFound
      | AlreadyStaged
      | ConsistencyTimeout
      | NotOpen
      | ReviewMovedOn
      | StillBeingTakenBack
      | HasItemsInForce
      | ItemsStillBeingWritten
      | RpcClientError.RpcClientError
      | StorageUnavailable
      | CommandIdReused,
      Scope.Scope
    > {
      const { server, applied, draftStore, activity, commitCount } = yield* staged
      const empty = yield* draftStore.read(neverStaged)
      const stagedDraft = yield* draftStore.read(importId)
      const stagedFacts = yield* draftStore.facts(importId)
      expect(stagedDraft).not.toEqual(empty)
      expect(stagedFacts).not.toEqual([])
      const removing = { importId, seen: 0 }
      const first = yield* server.RemoveImport(removing, { commandId: "remove-1" })
      yield* applied(first)
      const after = commitCount()
      const retried = yield* server.RemoveImport(removing, { commandId: "remove-1" })
      expect(retried).toEqual(first)
      const repeated = yield* server.RemoveImport(removing, { commandId: "remove-2" }).pipe(Effect.result)
      expect(repeated).toEqual(Result.fail(ImportNotFound.make({ reason: NoImportThere })))
      expect(commitCount()).toBe(after)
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
            operator: O.none(),
            kind: "Import",
            action: "RemovedAnImport",
            fact: O.some(ActivityFact.cases.RemovedOpen.make({ fileName: "items.csv", rows: 2 })),
            detail: "items.csv: 2 rows, nothing had been imported"
          }
        ])
      )
    }, Effect.scoped)
  )
})
