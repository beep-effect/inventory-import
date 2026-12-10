/**
 * The column pick's command input and its prediction on a real Catalog hosted in memory.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { MatchedSince } from "@inventory/catalog-domain/Import/Import.rejection"
import { Open } from "@inventory/catalog-domain/Import/Import.state"
import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { CatalogClient, configureCatalog } from "@inventory/catalog-web/Catalog.runtime"
import {
  followMatchReviewOf,
  importMatching,
  importReviewOf,
  sendColumnMatchOf
} from "@inventory/catalog-web/Import/Imports.atoms"
import { modelColumnMapping, modelColumnPick } from "@inventory/catalog-web/Match/ColumnMatch.rules"
import { followLiveReviewOf } from "@inventory/catalog-web/Review/LiveReview.atoms"
import { dismissModelMatchNoticeOf, modelMatchNoticesOf } from "@inventory/catalog-web/Review/MatchNotices.atoms"
import { makeApi } from "@inventory/client/Call.runtime"
import { settle } from "@inventory/client/TestWorld"

import { catalogClientWith } from "../support/catalog.ts"
import { textFile } from "../support/files.ts"
import { modelWorld } from "../support/modelWorld.ts"
import { memberOf, memberStart } from "../support/session.ts"
import { stage } from "../support/stage.ts"

const importId = ImportId.make("00000000-0000-4000-8000-000000000024")

describe("a model column match", () => {
  it.effect(
    "draws the model's columns with examples read from the file's rows, and nothing from columns it cannot read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = yield* stage(textFile("SKU,Name,Description\nA-1,Chair,Wooden"))
      const head = StagedHead.make(table)
      const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(matchColumns({ table, choices: [] })))
      const state = Open.make({ organizationId: "org_prairie", rows: 1, columns, matching: 3, confirms: 2 })
      const examples = O.map(modelColumnMapping({ state, head, table }), (matches) =>
        A.map(matches, (match) => ({
          field: match.field,
          examples: O.match(matchedColumn(match), { onNone: () => [], onSome: (column) => column.examples })
        }))
      )
      expect(
        O.map(
          examples,
          A.filter(({ field }) => field === "sku" || field === "name")
        )
      ).toEqual(
        O.some([
          { field: "sku", examples: ["A-1"] },
          { field: "name", examples: ["Chair"] }
        ])
      )
      assertNone(modelColumnMapping({ state: Open.make(Struct.assign(state, { columns: "{" })), head, table }))
    })
  )

  it.effect(
    "keeps the same heading as a no-op and recomputes the headings displaced by a real pick",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const table = yield* stage(textFile("SKU,Name,Description\nA-1,Chair,Wooden"))
      const head = StagedHead.make(table)
      const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(matchColumns({ table, choices: [] })))
      const state = Open.make({ organizationId: "org_prairie", rows: 1, columns, matching: 3, confirms: 2 })
      const pick = { importId, state, head, field: "name" } as const
      const same = yield* modelColumnPick({ ...pick, column: O.some(1) })
      expect(same.columns).toBe(columns)
      expect({ saw: same.saw, opening: same.opening }).toEqual({ saw: 3, opening: 2 })

      const moved = yield* modelColumnPick({ ...pick, column: O.some(2) })
      const after = yield* ColumnsText.decodeEffect(moved.columns)
      expect(after.name).toEqual({ kind: "Column", index: 2 })
      expect(after.description).toEqual({ kind: "NotMatched" })
      expect(after.sku).toEqual({ kind: "Column", index: 0 })

      const missing = yield* modelColumnPick({ ...pick, column: O.some(99) })
      const cleared = yield* ColumnsText.decodeEffect(missing.columns)
      expect(cleared.name).toEqual({ kind: "NoneOnPurpose" })
    })
  )

  it.effect(
    "keeps the predicted match through the receipt and rolls back a stale press when the model refuses it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const storage = MutableHashMap.empty<string, string>()
      yield* Effect.acquireRelease(
        Effect.sync(() =>
          vi.stubGlobal(
            "window",
            Object.assign(new EventTarget(), {
              localStorage: {
                getItem: (key: string) =>
                  storage.pipe(
                    MutableHashMap.get(key),
                    O.match({
                      onNone: () => null,
                      onSome: (value) => value
                    })
                  ),
                setItem: (key: string, value: string) => MutableHashMap.set(storage, key, value),
                removeItem: (key: string) => MutableHashMap.remove(storage, key)
              }
            })
          )
        ),
        () => Effect.sync(() => vi.unstubAllGlobals())
      )
      const owner = yield* Effect.fromOption(memberOf({ ...memberStart, id: "mem_dana", account: "Dana" }))
      const other = yield* Effect.fromOption(memberOf({ ...memberStart, id: "mem_ana", account: "Ana" }))
      const table = yield* stage(textFile("First,Second,Third\nA-1,Chair,Wooden"))
      const world = yield* modelWorld({ importId, table, owner, members: [owner, other] })
      const keptAlive: Array<boolean> = []
      const runtime = yield* Effect.acquireRelease(
        Effect.sync(() =>
          Context.make(CatalogClient, catalogClientWith({})).pipe(Layer.succeedContext, ManagedRuntime.make)
        ),
        (runtime) => runtime.disposeEffect
      )
      configureCatalog({
        ...makeApi(runtime, CatalogClient),
        runtime,
        apiPrefix: "/api/v1",
        model: O.some({
          liveClient: (member) =>
            member.pipe(
              O.match({
                onNone: () => world.memberAs(owner),
                onSome: world.memberAs
              }),
              Layer.effect(CatalogMemberApi.Client)
            )
        })
      })

      const client = yield* world.memberAs(owner)
      // The page's client records whether each match went as the browser keeps it when the page is left (`keepalive`).
      const registry = yield* world.registryOver({
        who: owner,
        client: {
          ...client,
          MatchColumn: (...sent: Parameters<typeof client.MatchColumn>) =>
            FetchHttpClient.RequestInit.pipe(
              Effect.serviceOption,
              Effect.flatMap((init) => {
                keptAlive.push(O.exists(init, (given) => given.keepalive === true))
                return client.MatchColumn(...sent)
              })
            )
        }
      })
      const colleague = yield* world.memberAs(other)
      const shown = importMatching.shown(importId)
      const pending = importMatching.pending(importId)
      const send = sendColumnMatchOf(importId)
      const notices = modelMatchNoticesOf(importId)
      registry.mount(shown)
      registry.mount(pending)
      registry.mount(send)
      registry.mount(notices)
      registry.mount(followMatchReviewOf(importId))
      registry.mount(followLiveReviewOf(importId))
      yield* settle
      const open = (state: unknown): state is Open => Open.is(state)
      const shownState = () =>
        registry.get(shown).pipe(
          AsyncResult.value,
          O.flatMap(({ state }) => O.liftPredicate(state, open))
        )
      const initial = yield* Effect.fromOption(shownState())
      const head = StagedHead.make(table)
      const first = yield* modelColumnPick({ importId, state: initial, head, field: "sku", column: O.some(0) })

      registry.set(send, first)
      const receipt = yield* AtomRegistry.getResult(registry, send, { suspendOnWaiting: true })
      const ids = registry.get(pending)
      expect(ids).toHaveLength(1)
      // A match pressed just before the page is left still reaches the server.
      expect(keptAlive).toEqual([true])
      expect(O.map(shownState(), (state) => state.columns)).toEqual(O.some(first.columns))
      yield* world.drain
      yield* settle
      expect(registry.get(pending)).toEqual([])
      const entries = yield* client.ImportStatus.list(importId, { atLeast: receipt.commits })
      const matches = A.filter(entries.entries, ({ event }) => ColumnMatched.Event.is(event))
      expect(A.map(matches, ({ envelope }) => envelope.commandId)).toEqual(ids)

      yield* client.DecideRow({
        importId,
        row: RowId.make("row-2"),
        step: "accept-sku",
        sawGroup: 0,
        covered: false,
        asItReads: false,
        opening: 0,
        saw: 0,
        sawUndone: 0,
        flags: '{"accepted":["sku"]}',
        madeOn: 1,
        label: "Accept SKU",
        redoes: O.none(),
        notice: ""
      })
      yield* world.drain
      yield* settle
      const held = yield* Effect.fromOption(shownState())
      expect(registry.get(notices)).toEqual([])
      const remote = yield* modelColumnPick({ importId, state: held, head, field: "sku", column: O.some(1) })
      const stale = yield* modelColumnPick({ importId, state: held, head, field: "sku", column: O.some(2) })
      yield* colleague.MatchColumn(remote)
      registry.set(send, stale)
      const refused = yield* Effect.flip(AtomRegistry.getResult(registry, send, { suspendOnWaiting: true }))
      expect(refused).toEqual(MatchedSince.make({ matching: 2 }))
      expect(registry.get(pending)).toEqual([])
      expect(O.map(shownState(), (state) => state.columns)).toEqual(O.some(first.columns))
      yield* world.drain
      yield* settle
      expect(O.map(shownState(), (state) => state.columns)).toEqual(O.some(remote.columns))

      const otherRegistry = yield* world.registryAs(other)
      otherRegistry.mount(notices)
      yield* settle
      const expected = [
        {
          key: "matching:2:sku:accept",
          text: "Ana matched SKU again: 1 accepted proposal was taken back, on row 2. Each row shows what it reads now, to decide again."
        }
      ]
      const named = (page: AtomRegistry.AtomRegistry) =>
        AtomRegistry.toStream(page, notices).pipe(Stream.filter(A.isReadonlyArrayNonEmpty), Stream.runHead)
      const seen = yield* named(registry)
      const seenLater = yield* named(otherRegistry)
      expect(seen).toEqual(O.some(expected))
      expect(seenLater).toEqual(O.some(expected))
      registry.set(dismissModelMatchNoticeOf(importId), "matching:2:sku:accept")
      expect(registry.get(notices)).toEqual([])
      expect(otherRegistry.get(notices)).toEqual(expected)
      yield* settle
      const reopened = yield* world.registryAs(owner)
      reopened.mount(notices)
      yield* AtomRegistry.getResult(reopened, importReviewOf(importId), { suspendOnWaiting: true })
      yield* settle
      expect(reopened.get(notices)).toEqual([])
    })
  )
})
