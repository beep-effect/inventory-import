/**
 * What keeps the in-memory app's store twin and the catalog's model on the same import. The model's projection writes
 * rows of its own there, not the store twin's, so an upload writes both, and a test that reopens an import sends the
 * reopen to the model before the route opens the store twin's draft. The one thing not to break: the model is told what
 * the store twin holds at that moment, so both review the same rows against the same items.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemoryRef } from "@inventory/catalog-domain/Catalog.memory"
import { DraftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { itemsOfRow, needsAtStart } from "@inventory/catalog-domain/Review/Review.rules"
import type { Member } from "@inventory/kernel/Member"

import { Models, StageUploadOverCatalog } from "../../../src/server/Models.service.ts"
import { itemsTakenBack } from "./model.ts"

/** The test clock moved on while `effect` waits for the model's projections, whose host polls on that clock. */
const whileTheClockMoves = <Success, Failure, Needs>(
  effect: Effect.Effect<Success, Failure, Needs>
): Effect.Effect<Success, Failure, Needs> =>
  Effect.raceFirst(effect, TestClock.adjust("25 millis").pipe(Effect.andThen(Effect.yieldNow), Effect.forever))

/**
 * How an upload becomes an import in the in-memory app: the store twin's draft, then the model's record of it, sent as
 * the Worker sends it. The model reviews it against the items the store twin holds at that moment.
 */
export const StageUploadOverTwins = Layer.effect(
  StageUpload,
  Effect.gen(function* () {
    const imports = yield* ImportStore
    const memory = yield* CatalogMemoryRef
    const drafts = yield* DraftRowsMemory
    const hosted = yield* StageUpload
    const stage: StageUploadShape["stage"] = Effect.fnUntraced(function* (input): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<StageUploadShape["stage"]>>
    > {
      const { actor, table, upload } = input
      const { items } = yield* Ref.get(memory)
      const storedItems = A.map(
        A.filter(items, (one) => one.organizationId === actor.organizationId),
        (one) => fieldsOf(one.item)
      )
      const compared = { table, storedItems, createdIds: [], suggestions: [] }
      yield* Ref.update(drafts.ref, (state) =>
        Struct.assign(state, { compared: HashMap.set(state.compared, upload.id, compared) })
      )
      yield* imports.finishUpload(upload, actor, needsAtStart({ table, itemsOf: itemsOfRow }))
      yield* whileTheClockMoves(hosted.stage(input))
    })
    return StageUpload.of({ stage })
  })
).pipe(Layer.provide(StageUploadOverCatalog))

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
