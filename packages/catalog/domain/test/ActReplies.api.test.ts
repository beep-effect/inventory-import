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

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { StepTaken } from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import { noLevel } from "@inventory/catalog-domain/values/Level.value"

import { columnsByHeading } from "./columnTexts.ts"
import { memoryOnTestClock } from "./memory.ts"
import { CatalogHandlersAnyone, sessionAs } from "./session.ts"

const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
const row = RowId.make("row-2")
const ana: Actor = Actor.make({
  organizationId: "org_prairie",
  memberId: "ana",
  name: "Ana",
  role: "editor",
  agent: O.none()
})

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
  label: "Decide",
  redoes: O.none(),
  notice: ""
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
  label: "2 fixes accepted",
  redoes: O.none(),
  notice: ""
}

/**
 * The model on a memory host of its own with a file of three rows staged by `ana`, her client of the member's Api,
 * the record of every commit, and a read of the import's status once the receipts given have landed.
 */
const staged = Effect.gen(function* () {
  const memory = yield* memoryOnTestClock
  const model = yield* Layer.build(Catalog.layer(CatalogHandlersAnyone).pipe(Layer.provide(memory.layer)))
  const over = Layer.merge(sessionAs(ana), Layer.succeedContext(model))
  const server = yield* Layer.build(CatalogServerApi.layerClientInProcess.pipe(Layer.provide(over)))
  const built = yield* Layer.build(CatalogMemberApi.layerClientInProcess.pipe(Layer.provide(over)))
  const member = Context.get(built, CatalogMemberApi.Client)
  const stage = Context.get(server, CatalogServerApi.Client).StageImport
  yield* Context.get(server, CatalogServerApi.Client)
    .BeginUpload({ uploadId: importId, rows: 3, pieces: 1 })
    .pipe(Effect.orDie)
  yield* stage({ importId, fileName: "items.csv", rows: 3, columns: columnsByHeading }, { consistency: "strong" })
  const status = (atLeast: Parameters<typeof member.ImportStatus.get>[1]) => member.ImportStatus.get(importId, atLeast)
  return { member, stage, status, commits: () => memory.control.commits.length }
})

// What a test of a press can fail with: the staging, a read of the import, and each act the test sends.
type Host = Effect.Success<typeof staged>
type Acts = "DecideRow" | "UndoRowStep" | "DecideGroup" | "UndoGroup"
type ActError<K extends Acts> = Effect.Error<ReturnType<Host["member"][K]>>
type HostError = Effect.Error<typeof staged> | Effect.Error<ReturnType<Host["status"]>>

describe("What a row's act, a row's undo, a group's act and a group's undo answer, through CatalogMemberApi", () => {
  it.effect(
    "a DecideRow that changes the row names its change; the same press again answers 0, nothing recorded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HostError | ActError<"DecideRow">, Scope.Scope> {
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
    }, Effect.scoped)
  )

  it.effect(
    "the same commandId sent twice returns the first reply, and nothing more is committed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, HostError | ActError<"DecideRow">, Scope.Scope> {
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
    }, Effect.scoped)
  )

  it.effect(
    "an UndoRowStep names its change; the same undo again answers 0, and a resend the first reply",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HostError | ActError<"DecideRow"> | ActError<"UndoRowStep">,
      Scope.Scope
    > {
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
    }, Effect.scoped)
  )

  it.effect(
    "a DecideGroup and its UndoGroup each name their change, and a resend returns the first reply",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | HostError
      | ActError<"DecideRow">
      | ActError<"UndoRowStep">
      | ActError<"DecideGroup">
      | ActError<"UndoGroup">
      | Effect.Success<ReturnType<Host["member"]["DecideGroup"]>>,
      Scope.Scope
    > {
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
    }, Effect.scoped)
  )
})

describe("Command texts through the in-process Api", () => {
  const anotherImport = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c56")
  type Staged = Effect.Success<typeof staged>
  type ReadError = Effect.Error<typeof staged> | Effect.Error<ReturnType<Staged["status"]>>
  const cases: ReadonlyArray<{
    readonly field: string
    readonly send: (host: Staged) => Effect.Effect<Exit.Exit<unknown, unknown>>
  }> = [
    {
      field: "StageImport.fileName",
      send: ({ stage }: Staged) =>
        stage(
          { importId: anotherImport, fileName: "   ", rows: 3, columns: columnsByHeading },
          { consistency: "strong" }
        ).pipe(Effect.exit)
    },
    {
      field: "StageImport.columns",
      send: ({ stage }: Staged) =>
        stage(
          { importId: anotherImport, fileName: "items.csv", rows: 3, columns: "{}" },
          { consistency: "strong" }
        ).pipe(Effect.exit)
    },
    {
      field: "MatchColumn.columns",
      send: ({ member }: Staged) =>
        member
          .MatchColumn({ importId, columns: "{}", saw: 0, opening: 0, step: O.none() }, { consistency: "strong" })
          .pipe(Effect.exit)
    },
    {
      field: "DecideRow.flags",
      send: ({ member }: Staged) =>
        member.DecideRow({ ...press, flags: "true" }, { consistency: "strong" }).pipe(Effect.exit)
    },
    {
      field: "DecideGroup.patch",
      send: ({ member }: Staged) =>
        member
          .DecideGroup({ ...group, seen: 0, patch: '[{"kind":"bogus"}]' }, { consistency: "strong" })
          .pipe(Effect.exit)
    },
    {
      field: "DecideGroup.rows",
      send: ({ member }: Staged) =>
        member.DecideGroup({ ...group, seen: 0, rows: '["row-2"]' }, { consistency: "strong" }).pipe(Effect.exit)
    }
  ]

  for (const { field, send } of cases) {
    it.effect(
      `${field} refuses unreadable text and records nothing`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadError, Scope.Scope> {
        const host = yield* staged
        const before = yield* host.status({})
        const recorded = host.commits()
        const result = yield* send(host)
        expect(host.commits()).toBe(recorded)
        const after = yield* host.status({})
        expect(before).toMatchObject({ changes: 0 })
        expect(after).toEqual(before)
        Exit.match(result, {
          onFailure: (cause) => expect(Cause.pretty(cause)).toContain(Str.split(field, ".")[1]),
          onSuccess: () => expect.fail("The command accepted unreadable text")
        })
      })
    )
  }
})
