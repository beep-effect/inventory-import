/**
 * What the four acts of the review answer, in process through the `Session` middleware and the member's Api, on the
 * memory host: the change that recorded the press, or 0 when nothing was recorded. A client's receipt holds no events
 * and names every instance the decision read whether or not it recorded on it (`@alchemy.run/domain/src/Api.ts`, the
 * command's handler; `Decision.ts`, `Receipt.commits`), so the reply is the one place a browser reads "no change".
 * Said plainly: a test of each served answer, not a proof; the prover does not read a `reply`.
 *
 * The one thing not to break: a press that records nothing answers 0 and leaves the import's `changes` as it was, and
 * the same `commandId` sent again answers what the first sending answered, with nothing more committed.
 *
 * @packageDocumentation
 */
import * as InMemory from "@alchemy.run/domain/InMemory"
import { describe, expect, it } from "@effect/vitest"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "../src/CatalogMember.api.ts"
import { CatalogServerApi } from "../src/CatalogServer.api.ts"
import { StepTaken } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"
import { columnsByHeading } from "./columnTexts.ts"
import { CatalogHandlersAnyone, sessionAs } from "./session.ts"
import * as O from "effect/Option"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const row = RowId.make("row-2")
const ana: Actor = { organizationId: "org_prairie", memberId: "ana", role: "editor", agent: O.none() }

/** Ana's press on row 2, drawn on a screen that shows no decision there. */
const press = {
  importId,
  row,
  step: "s1",
  sawGroup: 0,
  covered: false,
  asItReads: false,
  opening: 0,
  saw: 0,
  sawUndone: 0,
  flags: '{"out":true}',
  madeOn: 0,
  label: "Decide"
}

/** Her undo of the decision change 1 recorded, with nothing under it. */
const undo = {
  importId,
  row,
  undo: 1,
  step: "s2",
  sawGroup: 0,
  covered: false,
  madeOn: 0,
  sawUndone: 0,
  opening: 0,
  next: noLevel,
  below: ""
}

/** Her act on a group of two rows, from a screen that has the import's two changes. */
const group = {
  importId,
  step: "g1",
  opening: 0,
  seen: 2,
  madeOn: 0,
  patch: '[{"kind":"accept","column":"unitCost","lift":false}]',
  rows: '[["row-2","row-3"]]',
  count: 2,
  label: "2 fixes accepted"
}

/**
 * The model on a memory host of its own with a file of three rows staged by `ana`, her client of the member's Api,
 * the record of every commit, and a read of the import's status once the receipts given have landed.
 */
const staged = Effect.gen(function* () {
  const memory = InMemory.make()
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
  const built = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
  const member = Context.get(built, CatalogMemberApi.Client)
  yield* Context.get(server, CatalogServerApi.Client).StageImport(
    { importId, rows: 3, columns: columnsByHeading },
    { consistency: "strong" }
  )
  const status = (atLeast: Parameters<typeof member.ImportStatus.get>[1]) => member.ImportStatus.get(importId, atLeast)
  return { member, status, commits: () => memory.control.commits.length }
})

describe("What a row's act, a row's undo, a group's act and a group's undo answer, through CatalogMemberApi", () => {
  it.effect("a DecideRow that changes the row names its change; the same press again answers 0, nothing recorded", () =>
    Effect.gen(function* () {
      const { member, status, commits } = yield* staged
      const first = yield* member.DecideRow(press, { commandId: "press-1" })
      expect(first.reply).toEqual({ change: 1 })
      const read1 = yield* status({ atLeast: [first] })
      expect(read1).toMatchObject({ changes: 1 })
      const recorded = commits()
      // The same press under a new id: the row holds this very decision, so nothing is recorded.
      const again = yield* member.DecideRow(press, { commandId: "press-2" })
      expect(again.reply).toEqual({ change: 0 })
      const read2 = yield* status({ atLeast: [again] })
      expect(read2).toMatchObject({ changes: 1 })
      expect(commits()).toBe(recorded)
    }).pipe(Effect.scoped)
  )

  it.effect("the same commandId sent twice returns the first reply, and nothing more is committed", () =>
    Effect.gen(function* () {
      const { member, status, commits } = yield* staged
      const first = yield* member.DecideRow(press, { commandId: "press-1" })
      const recorded = commits()
      const resent = yield* member.DecideRow(press, { commandId: "press-1" })
      // Decided again, this copy would be answered 0: the row holds the press already.
      expect(resent.reply).toEqual({ change: 1 })
      expect(resent.reply).toEqual(first.reply)
      const read3 = yield* status({ atLeast: [resent] })
      expect(read3).toMatchObject({ changes: 1 })
      expect(commits()).toBe(recorded)
    }).pipe(Effect.scoped)
  )

  it.effect("an UndoRowStep names its change; the same undo again answers 0, and a resend the first reply", () =>
    Effect.gen(function* () {
      const { member, status, commits } = yield* staged
      yield* member.DecideRow(press, { commandId: "press-1" })
      const first = yield* member.UndoRowStep(undo, { commandId: "undo-1" })
      expect(first.reply).toEqual({ change: 2 })
      const read4 = yield* status({ atLeast: [first] })
      expect(read4).toMatchObject({ changes: 2 })
      const recorded = commits()
      const again = yield* member.UndoRowStep(undo, { commandId: "undo-2" })
      expect(again.reply).toEqual({ change: 0 })
      const resent = yield* member.UndoRowStep(undo, { commandId: "undo-1" })
      expect(resent.reply).toEqual({ change: 2 })
      const read5 = yield* status({ atLeast: [again, resent] })
      expect(read5).toMatchObject({ changes: 2 })
      expect(commits()).toBe(recorded)
    }).pipe(Effect.scoped)
  )

  it.effect("a DecideGroup and its UndoGroup each name their change, and a resend returns the first reply", () =>
    Effect.gen(function* () {
      const { member, status, commits } = yield* staged
      yield* member.DecideRow(press, { commandId: "press-1" })
      yield* member.UndoRowStep(undo, { commandId: "undo-1" })
      // A group's receipt names the group's stream first, and a read of the import asked `atLeast` it did not wait for
      // the import's event here (seen: `changes` read 0), so these are sent `strong`: answered once the view has them.
      const decided = yield* member.DecideGroup(group, { commandId: "group-1", consistency: "strong" })
      expect(decided.reply).toEqual({ change: 3 })
      const afterGroup = commits()
      const resent = yield* member.DecideGroup(group, { commandId: "group-1", consistency: "strong" })
      expect(resent.reply).toEqual({ change: 3 })
      expect(commits()).toBe(afterGroup)
      // A group's act is never "no change": the same step under a new id is refused, as before, not answered 0.
      const refused = yield* Effect.flip(member.DecideGroup(group, { commandId: "group-2" }))
      expect(refused).toBeInstanceOf(StepTaken)
      const read6 = yield* status({})
      expect(read6).toMatchObject({ changes: 3 })
      const taken = { importId, step: "g1", undo: 3, opening: 0, seen: 3 }
      const undone = yield* member.UndoGroup(taken, { commandId: "group-undo-1", consistency: "strong" })
      expect(undone.reply).toEqual({ change: 4 })
      const afterUndo = commits()
      const undoneAgain = yield* member.UndoGroup(taken, { commandId: "group-undo-1", consistency: "strong" })
      expect(undoneAgain.reply).toEqual({ change: 4 })
      const read7 = yield* status({})
      expect(read7).toMatchObject({ changes: 4 })
      expect(commits()).toBe(afterUndo)
    }).pipe(Effect.scoped)
  )
})
