/**
 * What each confirm and take-back of an import did, written where the Result step and Activity read it: today's
 * `importBatch`, `importOutcome`, `importChange` and the confirm's and take-back's `activity` lines. Keyed by the
 * import, so the handler is given one import's events at a time and in order, one at a time. Delivery is at least
 * once, so every write carries its event's place and the store writes each place once (decision 18).
 *
 * `ImportStaged` is kept for the file's name, which the lines name: it is the first event of every import, so the
 * name is there before any line needs it, in this projection's own store.
 *
 * The one thing not to break: nothing is counted before it is stored (Benjamin, 2026-11-29, "No counts until
 * written"). `ImportConfirmed` writes the confirm as writing, with no count: the event's own four counts are what the
 * review stated, and are never written. `ItemsWritten` writes every row's outcome, the changed values, the counts and
 * the line, each from what the saga that wrote the items reports it did: the items created, the items replaced, and
 * each row skipped with why (`ItemWriteTotals`, which the event carries). `ImportTakenBack` writes who took it back and when, with no count;
 * `ItemsTakenBack` writes the take-back's counts, each kept row named, the other rows taken back and the take-back's
 * line, stamped when the walk was recorded, each from what the walk reports it did (`TakeBackWalk`; Benjamin,
 * 2026-11-30, the take-back's numbers are what its walk did). A name is read from the member record when its batch is
 * written (Benjamin, 2026-11-29, "Read at write"), never carried on an event; with no member there, it is "A former
 * member" (Benjamin, 2026-11-30). A projection never sends a command, so
 * running it again over the history (a new `version`) acts on nothing but the store.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"

import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as ImportConfirmed from "../Import/events/ImportConfirmed.event.ts"
import * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import * as ImportTakenBack from "../Import/events/ImportTakenBack.event.ts"
import * as ItemsTakenBack from "../Import/events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "../Import/events/ItemsWritten.event.ts"
import { ItemWriteTotals } from "../Import/values/ItemWriteTotals.value.ts"
import { TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { ImportBatchStore } from "./ImportBatchStore.port.ts"
import { formerMember } from "./ImportBatches.rules.ts"
import { BatchConfirmed } from "./values/BatchConfirmed.value.ts"
import { BatchStaged } from "./values/BatchStaged.value.ts"
import { BatchTookBack } from "./values/BatchTookBack.value.ts"
import { BatchWalked } from "./values/BatchWalked.value.ts"
import { BatchWritten } from "./values/BatchWritten.value.ts"
import { InputPlace } from "./values/InputPlace.value.ts"

/**
 * **Details**
 *
 * Each confirm of an import, its rows' outcomes, its changed values, its counts and lines, and its take-back, from the
 * import's five events, one import at a time.
 *
 * @category projections
 * @since 0.0.0
 */
export class ImportBatches extends Domain.Projection(
  "ImportBatches",
  {
    from: [Import],
    key: Import,
    on: [ImportStaged.Event, ImportConfirmed.Event, ItemsWritten.Event, ImportTakenBack.Event, ItemsTakenBack.Event]
  },
  {
    description:
      "Each confirm of an import and its take-back: who and when, and once its items are stored, every row's outcome, the values changed, the counts and the line"
  }
) {}

/**
 * One input of `ImportBatches`: an import's event, the import it is of, and its place.
 *
 * @category models
 * @since 0.0.0
 */
export type ImportBatchesInput = Projection.InputOf<typeof ImportBatches>

const isStaged = S.is(ImportStaged.Event)
const isConfirmed = S.is(ImportConfirmed.Event)
const isWritten = S.is(ItemsWritten.Event)
const isWalked = S.is(ItemsTakenBack.Event)
/** The actor's text as the kernel's id, when it is one: the model's actor holds any text of up to 64 characters. */
const asMemberId = O.liftPredicate(S.is(MemberId))
const asOrganizationId = O.liftPredicate(S.is(OrganizationId))

/**
 * The name the member record holds for `member` of `organizationId` now, or "A former member" once it holds none
 * (Benjamin, 2026-11-30).
 */
const nameOf: {
  (member: {
    readonly id: string
    readonly organizationId: string
  }): (sessions: SessionLookupShape) => Effect.Effect<string>
  (
    sessions: SessionLookupShape,
    member: { readonly id: string; readonly organizationId: string }
  ): Effect.Effect<string>
} = dual(
  2,
  (
    sessions: SessionLookupShape,
    member: { readonly id: string; readonly organizationId: string }
  ): Effect.Effect<string> =>
    O.match(O.all({ id: asMemberId(member.id), organizationId: asOrganizationId(member.organizationId) }), {
      // Ids no session could send (the model's own search makes them) have no member record either.
      onNone: () => Effect.succeed(formerMember),
      onSome: (ids) =>
        Effect.map(sessions.memberNow(ids), O.match({ onNone: () => formerMember, onSome: (found) => found.name }))
    })
)

/**
 * `ImportBatches` on the store `ImportBatchStore` gives, one input a batch. The import's organization is read from its
 * own state; a member's name from the member record (`SessionLookup`).
 * Version 1, the first; raise it when what a row holds changes, after the store is emptied or migrated.
 *
 * **Gotchas**
 *
 * An import not staged cannot have been confirmed: the handler dies, and the host hands the input again (decision 19).
 *
 * @category layers
 * @since 0.0.0
 */
export const ImportBatchesLive = ImportBatches.toLayer(
  Effect.gen(function* () {
    const store = yield* ImportBatchStore
    const sessions = yield* SessionLookup
    const imports = yield* Import
    // The import's organization, from its own state as of its latest commit: an import past its staging always has one.
    const organizationOf = Effect.fn("ImportBatches.organizationOf")(function* (
      importId: ImportKey
    ): Effect.fn.Return<string> {
      const life = yield* imports.get(Import.ref(importId))
      if (ImportState.guards.Unstaged(life)) {
        return yield* Effect.die(Invariant.make({ message: "an import's event came before its staging" }))
      }
      return life.organizationId
    })
    const writeOne = Effect.fn("ImportBatches.writeOne")(function* (input: ImportBatchesInput): Effect.fn.Return<void> {
      const event = input.event
      const place = InputPlace.make({ stream: input.envelope.stream, seq: input.envelope.seq })
      const importId = input.key.id
      const at = input.envelope.at
      if (isStaged(event)) {
        return yield* store.staged(
          BatchStaged.make({ place, importId, organizationId: event.organizationId, fileName: event.fileName })
        )
      }
      if (isWritten(event)) {
        const done = ItemWriteTotals.make({ created: event.created, updated: event.updated, skipped: event.skipped })
        return yield* store.written(BatchWritten.make({ place, importId, plan: event.plan, at, done }))
      }
      const organizationId = yield* organizationOf(importId)
      const byName = yield* nameOf(sessions, { id: event.by, organizationId })
      if (isConfirmed(event)) {
        return yield* store.confirmed(
          BatchConfirmed.make({ place, importId, organizationId, plan: event.plan, by: event.by, byName, at })
        )
      }
      if (isWalked(event)) {
        // Stamped when the walk was recorded, not when the take-back was pressed.
        const walk = TakeBackWalk.make({
          removed: event.removed,
          restored: event.restored,
          kept: event.kept,
          keptReplaced: event.keptReplaced,
          keptRows: event.keptRows
        })
        return yield* store.walked(
          BatchWalked.make({ place, importId, change: event.takeBack, by: event.by, byName, at, walk })
        )
      }
      // The one event left is the take-back, recorded under its command's id and its change.
      return yield* store.tookBack(
        BatchTookBack.make({
          place,
          importId,
          takeBack: input.envelope.commandId,
          change: event.change,
          by: event.by,
          byName,
          at
        })
      )
    })
    return Effect.fn("ImportBatches.write")(function* (
      batch: ReadonlyArray<ImportBatchesInput>
    ): Effect.fn.Return<void> {
      yield* Effect.forEach(batch, writeOne, { concurrency: 1, discard: true })
    })
  }),
  { batch: { size: 1 }, version: 1 }
)
