/**
 * The one writer of `ImportHistory`: from an import's own events, a line for each confirm once its items are stored
 * and a line for each take-back once its walk is done. Keyed by the import, so the handler is given one import's
 * events in order. Delivery is at least once, and the stream appends nothing twice for an input handed again.
 *
 * **Details**
 *
 * The one thing not to break: nothing is counted before it is stored. A press (`ImportConfirmed`, `ImportTakenBack`)
 * says who and when and writes no line; the line is written when `ItemsWritten` or `ItemsTakenBack` says what was
 * done, with those numbers. The press is kept as an entry of the stream, which is the only thing this projection
 * holds between two events, and read back from it.
 *
 * A name is read from the member record when the press's entry is written, and carried on the line from then on: with
 * no member there, it is "A former member". It is separate from `DraftRows` and `ImportBatches`, so running it over
 * the history (a deploy's backfill, or a new `version`) replays none of their D1 writes. A projection never sends a
 * command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"
import type * as Projection from "@alchemy.run/domain/Projection"
import type * as DomainStream from "@alchemy.run/domain/Stream"

import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { storageInBackground } from "@inventory/kernel/Storage"

import { formerMember } from "../Draft/ImportBatches.rules.ts"
import { $I } from "../internal/identity.ts"
import { memberNow } from "../internal/memberNow.ts"
import { Import } from "./Import.aggregate.ts"
import { ConfirmPressed, Confirmed, ImportHistory, TakeBackPressed, TakenBack } from "./ImportHistory.stream.ts"
import { organizationOf } from "./ImportReader.rules.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ImportTakenBack from "./events/ImportTakenBack.event.ts"
import * as ItemsTakenBack from "./events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"

/**
 * An import's history: a line for each confirm once its items are stored, and for each take-back once its walk is done
 *
 * **Details**
 *
 * The writer of `ImportHistory`, from the import's two presses and the two events that say what each did, one import
 * at a time.
 *
 * @category models
 */
export class ImportHistoryWriter extends Domain.Projection(
  "ImportHistoryWriter",
  {
    from: [Import],
    key: Import,
    on: [ImportConfirmed.Event, ItemsWritten.Event, ImportTakenBack.Event, ItemsTakenBack.Event],
    writes: [ImportHistory]
  },
  $I.named("ImportHistoryWriter", {
    description:
      "An import's history: a line for each confirm once its items are stored, and for each take-back once its walk is done"
  })
) {}

/**
 * One input of `ImportHistoryWriter`: an import's event, the import it is of, and its place.
 *
 * @category models
 */
export type ImportHistoryWriterInput = Projection.InputOf<typeof ImportHistoryWriter>

const WriterEvent = S.Union(ImportHistoryWriter.definition.on).pipe(S.toTaggedUnion("_tag"))

/** An entry of the history. */
type HistoryEntry = ConfirmPressed | Confirmed | TakeBackPressed | TakenBack

/** An entry the stream holds for the import, or one this run appended, with the time of the event it was written for. */
type Kept = { readonly entry: HistoryEntry; readonly at: DateTime.Utc }

/** What a run holds before its first input. */
const nothingHeld = (): ReadonlyArray<Kept> => A.empty()

/**
 * The confirm's line, from its press and what the write did.
 *
 * **Details**
 *
 * `already` and `notImported` grow by what the write created and replaced fewer than the review stated, as
 * `ItemsWritten.evolve` counts them on the import's state.
 */
const confirmLines = (input: {
  readonly before: ReadonlyArray<Kept>
  readonly written: ItemsWritten.Event
}): ReadonlyArray<HistoryEntry> => {
  const { before, written } = input
  const presses = A.flatMap(before, ({ entry, at }) => (ConfirmPressed.is(entry) ? [{ pressed: entry, at }] : []))
  return A.findLast(presses, ({ pressed }) => pressed.plan === written.plan).pipe(
    O.map(({ pressed, at }) =>
      Confirmed.make({
        organizationId: pressed.organizationId,
        by: pressed.by,
        byName: pressed.byName,
        plan: pressed.plan,
        at,
        created: written.created,
        updated: written.updated,
        already: pressed.already + (pressed.created - written.created),
        notImported: pressed.notImported + (pressed.updated - written.updated)
      })
    ),
    O.toArray
  )
}

/** The take-back's line, from its press and what the walk did: `kept` is one number, created and replaced together. */
const takeBackLines = (input: {
  readonly before: ReadonlyArray<Kept>
  readonly walked: ItemsTakenBack.Event
}): ReadonlyArray<HistoryEntry> => {
  const { before, walked } = input
  const presses = A.flatMap(before, ({ entry, at }) => (TakeBackPressed.is(entry) ? [{ pressed: entry, at }] : []))
  return A.findLast(presses, ({ pressed }) => pressed.change === walked.takeBack).pipe(
    O.map(({ pressed, at }) =>
      TakenBack.make({
        organizationId: pressed.organizationId,
        by: pressed.by,
        byName: pressed.byName,
        change: pressed.change,
        at,
        removed: walked.removed,
        restored: walked.restored,
        kept: walked.kept + walked.keptReplaced
      })
    ),
    O.toArray
  )
}

/**
 * `ImportHistoryWriter` on the stream it writes, one input at a time. The import's organization is read from its own
 * state; a member's name from the member record (`SessionLookup`) when a press is written.
 * Version 1, the first: a projection new to a model that holds events is handed their history, so the deploy that
 * first carries it fills the history of every import confirmed before it.
 *
 * **Gotchas**
 *
 * An event with nothing to write a line from appends nothing and is logged as a warning: a write or a walk whose
 * press this projection was never given, or a press of an import not staged.
 *
 * @category layers
 */
export const ImportHistoryWriterLive = ImportHistoryWriter.toLayer(
  Effect.gen(function* () {
    const history = yield* ImportHistory
    const sessions = yield* SessionLookup
    const imports = yield* Import
    // Who pressed, in the import's organization, by the name the member record holds now; none for an import not staged.
    const pressedBy = Effect.fnUntraced(function* (press: {
      readonly input: ImportHistoryWriterInput
      readonly by: string
    }): Effect.fn.Return<
      ReadonlyArray<{ readonly organizationId: string; readonly by: string; readonly byName: string }>,
      StorageUnavailable
    > {
      const { by } = press
      const life = yield* imports.get(Import.ref(press.input.key.id))
      return yield* organizationOf(life).pipe(
        O.toArray,
        Effect.forEach(
          Effect.fnUntraced(function* (
            organizationId: string
          ): Effect.fn.Return<
            { readonly organizationId: string; readonly by: string; readonly byName: string },
            StorageUnavailable
          > {
            const member = yield* memberNow(sessions, { id: by, organizationId })
            const byName = yield* Effect.fromOption(member).pipe(
              Effect.map((found) => found.name),
              Effect.orElseSucceed(() => formerMember)
            )
            return { organizationId, by, byName }
          }),
          { concurrency: 1 }
        )
      )
    })
    // What one input appends, given every entry written for the import before it.
    const entriesOf = (given: {
      readonly before: ReadonlyArray<Kept>
      readonly input: ImportHistoryWriterInput
    }): Effect.Effect<ReadonlyArray<HistoryEntry>, StorageUnavailable> =>
      WriterEvent.match(given.input.event, {
        ImportConfirmed: (confirmed) =>
          Effect.map(pressedBy({ input: given.input, by: confirmed.by }), (found) =>
            A.map(found, (who): HistoryEntry =>
              ConfirmPressed.make({
                ...who,
                plan: confirmed.plan,
                created: confirmed.created,
                updated: confirmed.updated,
                already: confirmed.already,
                notImported: confirmed.notImported
              })
            )
          ),
        ItemsWritten: (written) => Effect.succeed(confirmLines({ before: given.before, written })),
        ImportTakenBack: (taken) =>
          Effect.map(pressedBy({ input: given.input, by: taken.by }), (found) =>
            A.map(found, (who): HistoryEntry => TakeBackPressed.make({ ...who, change: taken.change }))
          ),
        ItemsTakenBack: (walked) => Effect.succeed(takeBackLines({ before: given.before, walked }))
      })
    // Appends held by this run are not in the stream until the handler returns, so they are carried beside it.
    const writeOne = Effect.fn("ImportHistoryWriter.writeOne")(function* (given: {
      readonly held: ReadonlyArray<Kept>
      readonly input: ImportHistoryWriterInput
    }): Effect.fn.Return<ReadonlyArray<Kept>, StorageUnavailable> {
      const { held, input } = given
      const stored = yield* history.list(input.key)
      const before = A.appendAll(
        A.map(stored.entries, (one): Kept => ({ entry: one.event, at: one.envelope.at })),
        held
      )
      const entries = yield* entriesOf({ before, input })
      if (!A.isReadonlyArrayNonEmpty(entries)) {
        yield* Effect.logWarning("ImportHistoryWriter was given an event it has no press for, and wrote no line").pipe(
          Effect.annotateLogs({
            "app.step": "ImportHistoryWriter.noPress",
            "import.id": input.key,
            "domain.correlation_id": `${input.envelope.stream}/${input.envelope.seq}`
          })
        )
        return held
      }
      yield* history.append(input, ...entries)
      return A.appendAll(
        held,
        A.map(entries, (entry): Kept => ({ entry, at: input.envelope.at }))
      )
    }, storageInBackground)
    const write = Effect.fn("ImportHistoryWriter.write")(function* (
      batch: ReadonlyArray<ImportHistoryWriterInput>
    ): Effect.fn.Return<void> {
      yield* Effect.reduce(batch, nothingHeld, (held, input) => writeOne({ held, input }))
    })
    // Deletion is the only rewrite. Replace every append from this input with no entries.
    const rewrite = (batch: ReadonlyArray<DomainStream.Origin<typeof Import>>) =>
      Effect.forEach(batch, (input) => history.rewrite(input), { concurrency: 1, discard: true })
    return { write, rewrite }
  }),
  { version: 1 }
)
