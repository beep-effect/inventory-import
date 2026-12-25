/**
 * What the in-memory app's own upload and reopen leave out: the catalog's model told of them. There an upload writes
 * only the store twin's draft, and the model's projection writes rows of its own, so a test that confirms records the
 * upload here first, as the hosted upload does, and sends a reopen to the model before the route opens the store
 * twin's draft. The one thing not to break: the model is told what the store twin holds at that moment, so both
 * review the same rows against the same items.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { DraftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import type { Member } from "@inventory/kernel/Member"

import { Models } from "../../../src/server/Models.service.ts"
import { itemsTakenBack } from "./model.ts"
import { storedItems } from "./stored.ts"

/** The test clock moved on while `effect` waits for the model's projections, whose host polls on that clock. */
const whileTheClockMoves = <Success, Failure, Needs>(
  effect: Effect.Effect<Success, Failure, Needs>
): Effect.Effect<Success, Failure, Needs> =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(Effect.yieldNow), Effect.forever))

/**
 * Records in the model the import an upload of `table` became, as the hosted upload does (`BeginUpload`, then
 * `StageImport` under the import's id), and waits until its review reads it. The items it is reviewed against are
 * those the store twin holds now.
 */
export const stagedInTheModel = Effect.fn("test.stagedInTheModel")(function* (input: {
  readonly importId: ImportId
  readonly table: StagedTable
  readonly member: Member
}): Effect.fn.Return<void, never, Models | DraftRowsMemory | ImportStore | Scope.Scope> {
  const { importId, table, member } = input
  const stored = yield* storedItems(member.organizationId).pipe(Effect.orDie)
  const compared = { table, storedItems: A.map(stored, fieldsOf), createdIds: [], suggestions: [] }
  const drafts = yield* DraftRowsMemory
  yield* Ref.update(drafts.ref, (state) =>
    Struct.assign(state, { compared: HashMap.set(state.compared, importId, compared) })
  )
  const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(matchColumns({ table, choices: [] }))).pipe(
    Effect.orDie
  )
  const models = yield* Models
  const server = yield* models.catalogServer
  const reader = yield* models.catalogMember
  const headers = R.singleton(actingAsHeader, member.id)
  yield* server
    .BeginUpload(
      { uploadId: importId, rows: table.rows.length, pieces: 1 },
      { commandId: `begin-${importId}`, headers }
    )
    .pipe(Effect.orDie)
  const staged = yield* server
    .StageImport(
      { importId, fileName: table.fileName, rows: table.rows.length, columns },
      { commandId: importId, headers }
    )
    .pipe(Effect.orDie)
  yield* whileTheClockMoves(reader.ImportReview({ importId }, { atLeast: staged.commits, headers }).pipe(Effect.orDie))
}, Effect.scoped)

/**
 * Opens a taken back import again in the model, once its take-back is finished, and waits until its review reads it.
 * The route's own reopen then finds it open there and opens the store twin's draft, as it does for a reopen cut off
 * between the two.
 */
export const reopenedInTheModel = Effect.fn("test.reopenedInTheModel")(function* (input: {
  readonly importId: ImportId
  readonly member: Member
}): Effect.fn.Return<void, never, Models | Scope.Scope> {
  const { importId, member } = input
  const state = yield* whileTheClockMoves(itemsTakenBack({ importId, memberId: member.id }))
  const back = yield* state.pipe(O.filter(ImportState.guards.TakenBack), Effect.fromOption, Effect.orDie)
  const client = yield* (yield* Models).catalogMember
  const headers = R.singleton(actingAsHeader, member.id)
  const opened = yield* client
    .ReopenImport({ importId, seen: back.changes }, { commandId: `reopen-${importId}`, headers })
    .pipe(Effect.orDie)
  yield* whileTheClockMoves(client.ImportReview({ importId }, { atLeast: opened.commits, headers }).pipe(Effect.orDie))
}, Effect.scoped)
