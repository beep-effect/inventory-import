/**
 * `DraftRecord` on the browser's own database, for one run of the delivery.
 *
 * **Details**
 *
 * A run takes the draft when it opens its record. From then on an earlier run finds no draft: an answer that reaches
 * it late, from a worker that has lost the lock, is dropped.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { Builders, DatabaseFailure } from "@beep/pglite/Database"
import { Database } from "@beep/pglite/Database"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"

import type { Source } from "../Draft.schema.ts"
import type { DraftRecordShape, KeptDraft } from "./draftRecord.ts"
import { DraftRecord } from "./draftRecord.ts"
import type { DraftUnreadable } from "./draftUnreadable.ts"
import { readSource } from "./privateRows.ts"
import type { SharedRows } from "./sharedRows.ts"
import { claimShared, readShared, saveShared } from "./sharedRows.ts"

/**
 * What one run of the delivery is given.
 *
 * @category models
 */
export interface RunInput {
  readonly draftId: Uuid
  /** Whether the page still owns the draft. It is asked inside each transaction. */
  readonly guard: Effect.Effect<void, DatabaseFailure>
  /** Told what a step of the delivery saved. */
  readonly saved: (draft: SharedDraft) => Effect.Effect<void>
  /** The draft's file once a step has read it. It never changes, so the runs of one worker share it. */
  readonly file: Ref.Ref<O.Option<Source>>
}

/**
 * Takes the draft for a new run and answers the record that run works on.
 *
 * @category constructors
 */
export const openRecord = Effect.fn("DraftRecord.open")(function* (
  input: RunInput
): Effect.fn.Return<DraftRecordShape, DatabaseFailure, Database> {
  const { guard, saved, file } = input
  const db = yield* Database
  const run = SecureRandom.uuidV4Unsafe()
  yield* db.transaction((tx) => Effect.andThen(guard, claimShared({ tx, draftId: input.draftId, run })))

  const held = Effect.fnUntraced(function* (of: {
    readonly tx: Builders
    readonly draftId: Uuid
  }): Effect.fn.Return<O.Option<SharedRows>, DatabaseFailure | DraftUnreadable> {
    yield* guard
    const found = yield* readShared(of)
    return O.filter(found, (rows) => O.contains(rows.run, run))
  })

  const sourceOf = Effect.fnUntraced(function* (of: {
    readonly tx: Builders
    readonly draftId: Uuid
  }): Effect.fn.Return<O.Option<Source>, DatabaseFailure | DraftUnreadable> {
    const known = yield* Ref.get(file)
    if (O.exists(known, ({ id }) => id === of.draftId)) return known
    const read = yield* readSource({ tx: of.tx, id: of.draftId })
    yield* Ref.set(file, read)
    return read
  })

  const read: DraftRecordShape["read"] = Effect.fn("DraftRecord.read")(function* (draftId): Effect.fn.Return<
    O.Option<KeptDraft>,
    DatabaseFailure
  > {
    return yield* db.transaction(
      Effect.fnUntraced(function* (tx): Effect.fn.Return<O.Option<KeptDraft>, DatabaseFailure | DraftUnreadable> {
        const rows = yield* held({ tx, draftId })
        if (O.isNone(rows)) return O.none()
        const source = yield* sourceOf({ tx, draftId })
        const { draft, intents } = rows.value
        return O.map(source, (whole) => ({ source: whole, intents, draft }))
      })
    )
  })

  const change: DraftRecordShape["change"] = Effect.fn("DraftRecord.change")(function* ({
    draftId,
    step
  }): Effect.fn.Return<void, DatabaseFailure> {
    const next = yield* db.transaction(
      Effect.fnUntraced(function* (tx): Effect.fn.Return<
        O.Option<SharedDraft>,
        DatabaseFailure | DraftUnreadable | S.SchemaError
      > {
        const rows = yield* held({ tx, draftId })
        if (O.isNone(rows)) return O.none()
        const draft = step(rows.value.draft)
        const differs = yield* saveShared({ tx, held: rows.value, draft, intents: rows.value.intents })
        return differs ? O.some(draft) : O.none()
      })
    )
    if (O.isSome(next)) yield* saved(next.value)
  })

  return DraftRecord.of({ read, change })
})
