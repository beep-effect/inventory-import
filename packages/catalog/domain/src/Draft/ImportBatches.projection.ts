/**
 * What each confirm and take-back of an import did, written on D1 to tables of its own (`importBatchRow`,
 * `importOutcomeRow`, `importChangeRow` and the confirm's and take-back's lines in `importLineRow`), beside today's, which today's confirm and take-back still write and the Result step
 * still reads. Activity reads its confirm lines from `importLineRow`, each once today's tables hold the press
 * its `pressId` names, and today's confirm writes no line of its own for a press the model took. A take-back keeps
 * its original line if D1 already wrote one. Keyed by the import, so the handler is given one import's events at a time and in order, one
 * at a time. Delivery is at least once, so every write carries its event's place and the store writes each place once.
 *
 * **Details**
 *
 * `ImportStaged` is kept for the file's name, which the lines name: it is the first event of every import, so the
 * name is there before any line needs it, in this projection's own store.
 *
 * The one thing not to break: nothing is counted before it is stored. `ImportConfirmed` writes the confirm as writing,
 * with no count: the event's own four counts are what the review stated, and are never written. `ItemsWritten` writes
 * every row's outcome, the changed values, the counts and the line, each from what the saga that wrote the items
 * reports it did: the items created, the items replaced, and each row skipped with why (`ItemWriteTotals`, which the
 * event carries). `ImportTakenBack` writes who took it back and when, with no count; `ItemsTakenBack` writes the
 * take-back's counts, each kept row named, the other rows taken back and the take-back's line, stamped when the walk
 * was recorded, each from what the walk reports it did (`TakeBackWalk`). A name is read from the member record when its batch is written, never carried on an event;
 * with no member there, it is "A former member". A projection never sends a command, so running it again over the
 * history (a new `version`) acts on nothing but the store.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"

import { Invariant } from "@inventory/kernel/Invariant"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { Import } from "../Import/Import.aggregate.ts"
import * as ImportState from "../Import/Import.state.ts"
import * as ImportConfirmed from "../Import/events/ImportConfirmed.event.ts"
import * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import * as ImportTakenBack from "../Import/events/ImportTakenBack.event.ts"
import * as ItemsTakenBack from "../Import/events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "../Import/events/ItemsWritten.event.ts"
import { ItemWriteTotals } from "../Import/values/ItemWriteTotals.value.ts"
import { TakeBackWalk } from "../Import/values/TakeBackWalk.value.ts"
import { $I } from "../internal/identity.ts"
import { memberNow } from "../internal/memberNow.ts"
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
 * Each confirm of an import and its take-back: who and when, and once its items are stored, every row's outcome, the values changed, the counts and the line
 *
 * **Details**
 *
 * Each confirm of an import, its rows' outcomes, its changed values, its counts and lines, and its take-back, from the
 * import's five events, one import at a time.
 *
 * @category models
 */
export class ImportBatches extends Domain.Projection(
  "ImportBatches",
  {
    from: [Import],
    key: Import,
    on: [ImportStaged.Event, ImportConfirmed.Event, ItemsWritten.Event, ImportTakenBack.Event, ItemsTakenBack.Event]
  },
  $I.named("ImportBatches", {
    description:
      "Each confirm of an import and its take-back: who and when, and once its items are stored, every row's outcome, the values changed, the counts and the line"
  })
) {}

/**
 * One input of `ImportBatches`: an import's event, the import it is of, and its place.
 *
 * @category models
 */
export type ImportBatchesInput = Projection.InputOf<typeof ImportBatches>

const BatchesEvent = S.Union(ImportBatches.definition.on).pipe(S.toTaggedUnion("_tag"))

/**
 * The name the member record holds for `member` of `organizationId` now, or "A former member" once it holds none.
 */
const nameOf: {
  (member: {
    readonly id: string
    readonly organizationId: string
  }): (sessions: SessionLookupShape) => Effect.Effect<string, StorageUnavailable>
  (
    sessions: SessionLookupShape,
    member: { readonly id: string; readonly organizationId: string }
  ): Effect.Effect<string, StorageUnavailable>
} = dual(
  2,
  (
    sessions: SessionLookupShape,
    member: { readonly id: string; readonly organizationId: string }
  ): Effect.Effect<string, StorageUnavailable> =>
    Effect.map(memberNow(sessions, member), O.match({ onNone: () => formerMember, onSome: (found) => found.name }))
)

/**
 * `ImportBatches` on the store `ImportBatchStore` gives, one input a batch. The import's organization is read from its
 * own state; a member's name from the member record (`SessionLookup`).
 * Version 1, the first; raise it when what a row holds changes, after the migration has emptied the store's rows and
 * this projection's markers together: a replay over kept markers writes nothing.
 *
 * **Gotchas**
 *
 * An import not staged cannot have been confirmed: the handler dies, and the host hands the input again (decision 19).
 *
 * @category layers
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
    const writeOne = Effect.fn("ImportBatches.writeOne")(function* (
      input: ImportBatchesInput
    ): Effect.fn.Return<void, StorageUnavailable> {
      const event = input.event
      const place = InputPlace.make({ stream: input.envelope.stream, seq: input.envelope.seq })
      const importId = input.key.id
      const at = input.envelope.at
      // Who pressed it, by the name the member record holds in the import's organization now.
      const pressedBy = Effect.fnUntraced(function* (
        by: string
      ): Effect.fn.Return<{ readonly organizationId: string; readonly byName: string }, StorageUnavailable> {
        const organizationId = yield* organizationOf(importId)
        const byName = yield* nameOf(sessions, { id: by, organizationId })
        return { organizationId, byName }
      })
      return yield* BatchesEvent.match(event, {
        ImportStaged: (staged) =>
          store.staged(
            BatchStaged.make({ place, importId, organizationId: staged.organizationId, fileName: staged.fileName })
          ),
        ItemsWritten: (written) =>
          store.written(
            BatchWritten.make({
              place,
              importId,
              plan: BatchWritten.planOf(written.plan),
              at,
              done: ItemWriteTotals.make({
                created: written.created,
                updated: written.updated,
                skipped: written.skipped
              })
            })
          ),
        ImportConfirmed: (confirmed) =>
          Effect.flatMap(pressedBy(confirmed.by), ({ byName, organizationId }) =>
            store.confirmed(
              BatchConfirmed.make({
                place,
                importId,
                organizationId,
                plan: confirmed.plan,
                by: confirmed.by,
                byName,
                at,
                operator: DisplayName.decodeOption(confirmed.operator)
              })
            )
          ),
        // Stamped when the walk was recorded, not when the take-back was pressed.
        ItemsTakenBack: (walked) =>
          Effect.flatMap(pressedBy(walked.by), ({ byName }) =>
            store.walked(
              BatchWalked.make({
                place,
                importId,
                change: walked.takeBack,
                by: walked.by,
                byName,
                at,
                walk: TakeBackWalk.make({
                  removed: walked.removed,
                  restored: walked.restored,
                  kept: walked.kept,
                  keptReplaced: walked.keptReplaced,
                  keptRows: walked.keptRows
                })
              })
            )
          ),
        // The take-back, recorded under its command's id and its change.
        ImportTakenBack: (taken) =>
          Effect.flatMap(pressedBy(taken.by), ({ byName }) =>
            store.tookBack(
              BatchTookBack.make({
                place,
                importId,
                takeBack: input.envelope.commandId,
                change: taken.change,
                by: taken.by,
                byName,
                at,
                operator: DisplayName.decodeOption(taken.operator)
              })
            )
          )
      })
    }, storageInBackground)
    const write = Effect.fn("ImportBatches.write")(function* (
      batch: ReadonlyArray<ImportBatchesInput>
    ): Effect.fn.Return<void> {
      yield* Effect.forEach(batch, writeOne, { concurrency: 1, discard: true })
    })
    // Organization departure sweeps the rows and markers together after every model has settled.
    return { write, rewrite: () => Effect.void }
  }),
  { batch: { size: 1 }, version: 1 }
)
