/**
 * A member's review history through Session on the memory host.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type { SchemaError } from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { ConsistencyTimeout } from "@alchemy.run/domain"
import type { ClientOf } from "@alchemy.run/domain/Api"

import { UnknownValue } from "@beep/schema/Wire"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { DecisionStep } from "@inventory/catalog-domain/Draft/values/DecisionStep.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { HistoryEnds, NotWhatWasUnder } from "@inventory/catalog-domain/Review/commands/UndoRowStep.command"
import { suggestionPassTwins } from "@inventory/catalog-domain/Suggestion/SuggestionPass.memory"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { DraftRows } from "../src/Draft/DraftRows.projection.ts"
import { columnsByHeading } from "./columnTexts.ts"
import { memoryOnTestClock } from "./memory.ts"
import { EveryoneStillIn, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c61")
const organizationId = "org_prairie"
const ana = Actor.make({ organizationId, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const dana = Actor.make({ organizationId, memberId: "dana", name: "Dana", role: "editor", agent: O.none() })
const row1 = RowId.make("row-1")
const row2 = RowId.make("row-2")
const row3 = RowId.make("row-3")
const leaveOut = '{"out":true}'
const edit = '{"edits":{"name":"Hex bolt M8"}}'
const keep = '{"kept":true}'

type MemberClient = ClientOf<typeof CatalogMemberApi>
type RowInput = Parameters<MemberClient["DecideRow"]>[0]
type UndoInput = Parameters<MemberClient["UndoRowStep"]>[0]

const row = (fields: Partial<RowInput> & { readonly step: string }): RowInput => ({
  importId,
  row: row1,
  opening: 0,
  madeOn: 0,
  sawGroup: 0,
  saw: 0,
  sawUndone: 0,
  covered: false,
  asItReads: false,
  redoes: O.none(),
  flags: leaveOut,
  label: fields.step,
  notice: "",
  ...fields
})

const undo = (fields: Partial<UndoInput> & { readonly undo: number }): UndoInput => ({
  importId,
  row: row1,
  step: `undo-${fields.undo}`,
  opening: 0,
  madeOn: 0,
  sawGroup: 0,
  sawUndone: 0,
  covered: false,
  next: noLevel,
  below: "",
  ...fields
})

const readyToRedo = (entries: ReadonlyArray<DecisionStep>): ReadonlyArray<number> =>
  A.map(
    A.filter(entries, (entry) => entry.redo),
    (entry) => entry.change
  )

const hosted = Effect.gen(function* () {
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(suggestionPassTwins),
      Layer.provide(EveryoneStillIn),
      Layer.provide(draftRowsMemory),
      Layer.provide(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory))
    )
  )
  const as = Effect.fn("MySteps.test.as")(function* (who: Actor): Effect.fn.Return<MemberClient, never, Scope.Scope> {
    const over = Layer.merge(sessionAs(who), Layer.succeedContext(model))
    const client = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
    return Context.get(client, CatalogMemberApi.Client)
  })
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
  const commands = Context.get(server, CatalogServerApi.Client)
  type Committed = { readonly commits: ReadonlyArray<{ readonly stream: string; readonly version: number }> }
  const wait = Effect.fn("MySteps.test.synced")(function* (
    receipt: Committed
  ): Effect.fn.Return<void, ConsistencyTimeout> {
    yield* Effect.forEach(receipt.commits, (commit) => DraftRows.caughtUp(commit), {
      concurrency: 1,
      discard: true
    }).pipe(Effect.provideContext(model))
  })
  const synced = <E>(send: Effect.Effect<Committed, E>): Effect.Effect<void, E | ConsistencyTimeout> =>
    Effect.flatMap(send, wait)
  yield* commands.BeginUpload({ uploadId: importId, rows: 3, pieces: 1 }).pipe(Effect.orDie)
  yield* synced(
    commands
      .StageImport({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading })
      .pipe(Effect.catchTag("NotUploading", Effect.die))
  )
  return { as, commands, synced }
})

const twoUndone = Effect.gen(function* () {
  const world = yield* hosted
  const a = yield* world.as(ana)
  yield* world.synced(a.DecideRow(row({ step: "A" })))
  yield* world.synced(a.DecideRow(row({ step: "B", row: row2, flags: edit })))
  yield* world.synced(a.UndoRowStep(undo({ undo: 2, row: row2 })))
  yield* world.synced(a.UndoRowStep(undo({ undo: 1 })))
  const page = yield* a.MySteps({ importId })
  expect(readyToRedo(page.entries)).toEqual([1, 2])
  return { ...world, a }
})

describe("MySteps on the memory host", () => {
  it.effect(
    "pages decisions and reads the sealed level for each undo down to none",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof hosted>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["MyStepUnder"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | Effect.Success<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, synced } = yield* hosted
      const a = yield* as(ana)
      yield* synced(a.DecideRow(row({ step: "A" })))
      yield* synced(a.DecideRow(row({ step: "B", saw: 1, flags: edit })))
      yield* synced(a.DecideRow(row({ step: "C", saw: 2, flags: keep })))
      const latest = yield* a.MySteps({ importId }, { take: 2 })
      expect(A.map(latest.entries, (step) => step.change)).toEqual([3, 2])
      expect(latest.cursor).toBe("2")
      assertTrue(P.isString(latest.cursor))
      const oldest = yield* a.MySteps({ importId }, { after: latest.cursor })
      expect(A.map(oldest.entries, (step) => step.change)).toEqual([1])
      expect(oldest.cursor).toBeNull()
      // A cursor never handed out reads as past the end, never as the first page again.
      for (const after of ["page two", "-1", "1.5"]) {
        const lost = yield* a.MySteps({ importId }, { after })
        expect(lost.entries).toEqual([])
        expect(lost.cursor).toBeNull()
      }

      const forged = yield* Effect.flip(a.UndoRowStep(undo({ undo: 3 })))
      expect(NotWhatWasUnder.is(forged)).toBe(true)
      const sawUndone = yield* Effect.reduce(
        [3, 2, 1],
        () => 0,
        Effect.fnUntraced(function* (sawUndone, change): Effect.fn.Return<
          number,
          | Effect.Error<ReturnType<MemberClient["MyStepUnder"]>>
          | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
          | ConsistencyTimeout
        > {
          const under = yield* a.MyStepUnder({ importId, change })
          assertTrue(O.isSome(under))
          yield* synced(a.UndoRowStep(undo(Struct.assign(Struct.assign({ undo: change }, under.value), { sawUndone }))))
          return change
        })
      )
      const undone = yield* a.MySteps({ importId })
      expect(readyToRedo(undone.entries)).toEqual([1, 2, 3])
      const first = A.findFirst(undone.entries, (step) => step.change === 1)
      assertTrue(O.isSome(first))
      if (!DecisionStep.guards.Row(first.value))
        return yield* Effect.die(Invariant.make({ message: "No recorded row decision" }))
      yield* synced(
        a.DecideRow(
          row({
            step: "redo-A",
            row: first.value.row,
            sawUndone,
            redoes: O.some(first.value.change),
            flags: first.value.flags
          })
        )
      )
      const redone = yield* a.MySteps({ importId })
      expect(A.head(redone.entries)).toMatchObject(O.some({ row: row1, flags: leaveOut, inForce: true }))
      expect(readyToRedo(redone.entries)).toEqual([2, 3])
    }, Effect.scoped)
  )

  it.effect(
    "a named Redo of A leaves B available and a fresh identical decision clears Redo",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof twoUndone>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const named = yield* twoUndone
      yield* named.synced(named.a.DecideRow(row({ step: "redo-A", sawUndone: 1, redoes: O.some(1) })))
      expect(readyToRedo((yield* named.a.MySteps({ importId })).entries)).toEqual([2])
      const fresh = yield* twoUndone
      yield* fresh.synced(fresh.a.DecideRow(row({ step: "fresh-A", sawUndone: 1 })))
      expect(readyToRedo((yield* fresh.a.MySteps({ importId })).entries)).toEqual([])
      const wrong = yield* twoUndone
      yield* wrong.synced(wrong.a.DecideRow(row({ step: "other-row-marker", sawUndone: 1, redoes: O.some(2) })))
      expect(readyToRedo((yield* wrong.a.MySteps({ importId })).entries)).toEqual([])
      const foreign = yield* twoUndone
      const d = yield* foreign.as(dana)
      yield* foreign.synced(d.DecideRow(row({ step: "D", row: row3 })))
      yield* foreign.synced(d.UndoRowStep(undo({ undo: 5, row: row3 })))
      yield* foreign.synced(
        foreign.a.DecideRow(row({ step: "claims Dana's change", row: row3, sawUndone: 5, redoes: O.some(5) }))
      )
      expect(readyToRedo((yield* foreign.a.MySteps({ importId })).entries)).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "a colleague's decision invalidates Redo even after they put the row back",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof twoUndone>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["MyStepUnder"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, a, synced } = yield* twoUndone
      const d = yield* as(dana)
      yield* synced(d.DecideRow(row({ step: "Dana leaves row 1 out", sawUndone: 1 })))
      const page = yield* a.MySteps({ importId })
      expect(A.map(page.entries, (step) => step.change)).toEqual([1, 2])
      expect(readyToRedo(page.entries)).toEqual([2])
      expect(A.head(page.entries)).toMatchObject(O.some({ inForce: false, undone: true, redo: false }))
      const hidden = yield* a.MyStepUnder({ importId, change: 5 })
      assertNone(hidden)
      yield* synced(d.DecideRow(row({ step: "Dana puts row 1 back", saw: 5, sawUndone: 1, flags: "{}" })))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([2])
      yield* synced(a.DecideRow(row({ step: "Ana leaves row 1 out again", saw: 6, sawUndone: 1 })))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "marks a decision out of force under a colleague's and restores it with the undo",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof hosted>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, synced } = yield* hosted
      const a = yield* as(ana)
      const d = yield* as(dana)
      yield* synced(a.DecideRow(row({ step: "A" })))
      yield* synced(d.DecideRow(row({ step: "Dana edits row 1", saw: 1, flags: edit })))
      const covered = yield* a.MySteps({ importId })
      expect(covered.entries).toMatchObject([{ change: 1, inForce: false, undone: false }])
      yield* synced(d.UndoRowStep(undo({ undo: 2 })))
      const restored = yield* a.MySteps({ importId })
      expect(restored.entries).toMatchObject([{ change: 1, inForce: true, undone: false }])
    }, Effect.scoped)
  )

  it.effect(
    "invalidates Redo when a colleague undoes the decision the actor restored",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof hosted>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, synced } = yield* hosted
      const a = yield* as(ana)
      const d = yield* as(dana)
      yield* synced(d.DecideRow(row({ step: "D" })))
      yield* synced(a.DecideRow(row({ step: "A", saw: 1, flags: edit })))
      yield* synced(a.UndoRowStep(undo({ undo: 2 })))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([2])
      yield* synced(d.UndoRowStep(undo({ undo: 1, sawUndone: 2 })))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([])
    }, Effect.scoped)
  )

  it.effect(
    "defaults to 50 entries and continues from the last change on the page",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof hosted>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, synced } = yield* hosted
      const a = yield* as(ana)
      yield* synced(a.DecideRow(row({ step: "step-1" })))
      for (const change of A.range(2, 51)) {
        yield* synced(
          a.DecideRow(
            row({
              step: `step-${change}`,
              row: row2,
              saw: change === 2 ? 0 : change - 1,
              flags: change % 2 === 1 ? leaveOut : edit
            })
          )
        )
      }
      const page = yield* a.MySteps({ importId })
      expect(A.map(page.entries, (entry) => entry.change)).toEqual(A.reverse(A.range(2, 51)))
      expect(page.cursor).toBe("2")
      assertTrue(P.isString(page.cursor))
      const next = yield* a.MySteps({ importId }, { after: page.cursor })
      expect(A.map(next.entries, (entry) => entry.change)).toEqual([1])
      expect(next.cursor).toBeNull()
      yield* synced(a.UndoRowStep(undo({ undo: 1 })))
      const newest = yield* a.MySteps({ importId }, { take: 1 })
      expect(readyToRedo(newest.entries)).toEqual([1])
      expect(newest.cursor).toBe("52")
      assertTrue(P.isString(newest.cursor))
      const afterUndo = yield* a.MySteps({ importId }, { after: newest.cursor, take: 1 })
      expect(A.map(afterUndo.entries, (entry) => entry.change)).toEqual([51])
    }, Effect.scoped)
  )

  it.effect(
    "a confirm clears Redo and a reopened review starts its own offers",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof twoUndone>
      | Effect.Error<ReturnType<ClientOf<typeof CatalogServerApi>["ConfirmImport"]>>
      | Effect.Error<ReturnType<ClientOf<typeof CatalogServerApi>["MarkItemsWritten"]>>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["ReopenImport"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, commands, synced } = yield* twoUndone
      yield* synced(
        commands.ConfirmImport({
          importId,
          seen: 4,
          planAt: 4,
          shown: "plan",
          plan: "plan",
          planId: "confirm-1",
          created: 0,
          updated: 0,
          already: 0,
          notImported: 3
        })
      )
      const reopened = yield* as(ana)
      expect(readyToRedo((yield* reopened.MySteps({ importId })).entries)).toEqual([])
      yield* synced(commands.MarkItemsWritten({ importId, plan: "confirm-1", created: 0, updated: 0, skipped: [] }))
      yield* synced(reopened.ReopenImport({ importId, seen: 5 }))
      expect(readyToRedo((yield* reopened.MySteps({ importId })).entries)).toEqual([])
      yield* synced(reopened.DecideRow(row({ step: "C", opening: 1, sawUndone: 1 })))
      yield* synced(reopened.UndoRowStep(undo({ undo: 7, opening: 1, sawUndone: 1 })))
      expect(readyToRedo((yield* reopened.MySteps({ importId })).entries)).toEqual([7])
    }, Effect.scoped)
  )

  it.effect(
    "names a group without its rows, supports UndoGroup and invalidates Redo on a named row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof hosted>
      | Effect.Error<ReturnType<MemberClient["DecideGroup"]>>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MySteps"]>>
      | Effect.Error<ReturnType<MemberClient["MyStepUnder"]>>
      | Effect.Error<ReturnType<MemberClient["UndoGroup"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout,
      Scope.Scope
    > {
      const { as, synced } = yield* hosted
      const a = yield* as(ana)
      const d = yield* as(dana)
      const group = {
        importId,
        step: "G",
        opening: 0,
        seen: 0,
        madeOn: 0,
        patch: '[{"kind":"leaveOut"}]',
        rows: '[["row-1","row-2"]]',
        count: 2,
        label: "Group",
        notice: "",
        redoes: O.none()
      }
      yield* synced(a.DecideGroup(group))
      const page = yield* a.MySteps({ importId })
      expect(page.entries).toEqual([
        DecisionStep.cases.Group.make({
          step: "G",
          label: "Group",
          change: 1,
          group: 1,
          inForce: true,
          undone: false,
          undoneAt: 0,
          redo: false
        })
      ])
      const groupUnder = yield* a.MyStepUnder({ importId, change: 1 })
      assertNone(groupUnder)
      yield* synced(a.DecideRow(row({ step: "B", row: row3, sawGroup: 1 })))
      yield* synced(a.UndoRowStep(undo({ undo: 2, row: row3, sawGroup: 1 })))
      yield* synced(a.UndoGroup({ importId, step: "G", undo: 1, opening: 0, seen: 3 }))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([1, 2])
      yield* synced(a.DecideGroup({ ...group, step: "redone-G", seen: 4, redoes: O.some(1) }))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([2])
      yield* synced(a.UndoGroup({ importId, step: "redone-G", undo: 5, opening: 0, seen: 5 }))
      yield* synced(d.DecideRow(row({ step: "Dana edits row 2", row: row2, sawGroup: 6, flags: edit })))
      expect(readyToRedo((yield* a.MySteps({ importId })).entries)).toEqual([2])
    }, Effect.scoped)
  )

  it.effect(
    "stops with HistoryEnds at a level let go past the row's history bound",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | Effect.Error<typeof hosted>
      | Effect.Error<ReturnType<MemberClient["DecideRow"]>>
      | Effect.Error<ReturnType<MemberClient["MyStepUnder"]>>
      | Effect.Error<ReturnType<MemberClient["UndoRowStep"]>>
      | Effect.Success<ReturnType<MemberClient["UndoRowStep"]>>
      | ConsistencyTimeout
      | SchemaError,
      Scope.Scope
    > {
      const { as, synced } = yield* hosted
      const a = yield* as(ana)
      for (const index of A.range(1, 7)) {
        const text = `${index}${Str.repeat(32760)("x")}`
        const flags = yield* UnknownValue.FromJson.encodeEffect({
          edits: {
            sku: text,
            name: text,
            description: text,
            dimensions: text,
            category: text,
            uom: text,
            quantityOnHand: text,
            unitCost: text
          }
        })
        yield* synced(a.DecideRow(row({ step: `large-${index}`, saw: index - 1, flags })))
      }
      const under = yield* a.MyStepUnder({ importId, change: 7 })
      assertTrue(O.isSome(under))
      expect(under.value.next.change).toBe(-1)
      yield* synced(a.UndoRowStep(undo(Struct.assign({ undo: 7 }, under.value))))
      const cut = yield* a.MyStepUnder({ importId, change: 6 })
      assertTrue(O.isSome(cut))
      const refused = yield* Effect.flip(
        a.UndoRowStep(undo(Struct.assign(Struct.assign({ undo: 6 }, cut.value), { sawUndone: 7 })))
      )
      expect(HistoryEnds.is(refused)).toBe(true)
    }, Effect.scoped)
  )
})
