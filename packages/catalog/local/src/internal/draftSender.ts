/**
 * Sends the shared draft for as long as the worker lives, one run at a time and apart from the requests of the tabs.
 *
 * **Details**
 *
 * Each run takes the draft for itself first, which is a save. While the database takes none, nothing is sent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"

import { asc } from "drizzle-orm"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import type { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"

import type { Source } from "../Draft.schema.ts"
import { DeliveryRun, deliverDraft } from "./deliverDraft.ts"
import type { DraftDeliveryShape } from "./draftDelivery.ts"
import { DeliveryStopped, DraftDelivery } from "./draftDelivery.ts"
import { DraftRecord } from "./draftRecord.ts"
import type { RunInput } from "./draftRecordDatabase.ts"
import { openRecord } from "./draftRecordDatabase.ts"
import { pause } from "./pause.ts"
import { sharedDraft } from "./sharedDraft.ts"

/**
 * What the sender needs to know of its worker.
 *
 * @category models
 */
export interface SenderInput {
  /** Asks the page whether this browser may still read the draft, or send it. */
  readonly check: (write: boolean) => Effect.Effect<void, DatabaseFailure>
  /** Told what each step of the delivery saved. */
  readonly saved: (draft: SharedDraft) => Effect.Effect<void>
  /** Holds something once the person has changed the draft. */
  readonly wake: Queue.Dequeue<void>
}

/** The server, asked only while the page still lets this member send. */
const whileAllowed = (input: {
  readonly server: DraftDeliveryShape
  readonly check: SenderInput["check"]
}): DraftDeliveryShape => {
  const { server } = input
  const allowed = input.check(true).pipe(Effect.mapError(() => DeliveryStopped.make({ why: "NoAnswer" })))
  const first = <A, E>(request: Effect.Effect<A, E>): Effect.Effect<A, E | DeliveryStopped> =>
    Effect.andThen(allowed, request)
  const begin: DraftDeliveryShape["begin"] = flow(server.begin, first)
  const put: DraftDeliveryShape["put"] = flow(server.put, first)
  const finish: DraftDeliveryShape["finish"] = flow(server.finish, first)
  const read: DraftDeliveryShape["read"] = flow(server.read, first)
  const under: DraftDeliveryShape["under"] = flow(server.under, first)
  const send: DraftDeliveryShape["send"] = flow(server.send, first)
  const cancel: DraftDeliveryShape["cancel"] = flow(server.cancel, first)
  return { begin, put, finish, read, under, send, cancel }
}

const sharedNow = Effect.fnUntraced(function* (
  input: Pick<SenderInput, "check">
): Effect.fn.Return<O.Option<Uuid>, DatabaseFailure, Database> {
  const db = yield* Database
  const rows = yield* db.transaction((tx) =>
    tx
      .select({ draft: sharedDraft.draft })
      .from(sharedDraft)
      .orderBy(asc(sharedDraft.draft))
      .limit(1)
      .pipe(
        Effect.mapError(() => DatabaseFailure.make({ during: "Transaction" })),
        Effect.tap(input.check(false))
      )
  )
  return O.map(A.head(rows), ({ draft }) => draft)
})

/** One run, with the file an earlier run of the same worker may have read. */
const sendWith = Effect.fnUntraced(function* (
  input: Omit<SenderInput, "wake"> & Pick<RunInput, "file">
): Effect.fn.Return<DeliveryRun, DatabaseFailure | S.SchemaError, Database | DraftDelivery> {
  const { check, saved, file } = input
  const found = yield* sharedNow({ check })
  if (O.isNone(found)) return DeliveryRun.cases.Gone.make({})
  const draftId = found.value
  const server = yield* DraftDelivery
  const record = yield* openRecord({ draftId, guard: check(false), saved, file })
  return yield* deliverDraft(draftId).pipe(
    Effect.provideService(DraftRecord, record),
    Effect.provideService(DraftDelivery, whileAllowed({ server, check }))
  )
})

/**
 * Sends what the shared draft has to send, once. Without a shared draft it asks the server nothing.
 *
 * @category programs
 */
export const sendOnce = Effect.fn("DraftSender.once")(function* (
  input: Omit<SenderInput, "wake">
): Effect.fn.Return<DeliveryRun, DatabaseFailure | S.SchemaError, Database | DraftDelivery> {
  const file = yield* Ref.make(O.none<Source>())
  return yield* sendWith({ ...input, file })
})

// A colleague can settle what a choice waits for, and nothing tells this worker.
const heldFor = "1 minute"

/**
 * Sends the shared draft whenever there is something to send, and never fails.
 *
 * **Details**
 *
 * With nothing to send it waits for the person. After a request without an answer, or a save that failed, it tries
 * again after a pause that doubles up to a minute, or as soon as the person changes the draft. It keeps the draft's
 * file in memory from run to run, and lets it go once the draft is gone.
 *
 * @category programs
 */
export const keepSending = Effect.fn("DraftSender.keepSending")(function* (
  input: SenderInput
): Effect.fn.Return<never, never, Database | DraftDelivery> {
  const { wake } = input
  const failures = yield* Ref.make(0)
  const file = yield* Ref.make(O.none<Source>())
  const changed = Queue.take(wake)
  const again = Effect.gen(function* (): Effect.fn.Return<void> {
    const before = yield* Ref.getAndUpdate(failures, Num.increment)
    yield* Effect.logInfo("The shared draft was not brought further and will be tried again after a pause")
    yield* changed.pipe(Effect.timeoutOption(pause(before)))
  })
  const settled = <A>(wait: Effect.Effect<A>) => Effect.andThen(Ref.set(failures, 0), Effect.asVoid(wait))
  for (;;) {
    const run = yield* sendWith({ ...input, file }).pipe(
      Effect.asSome,
      Effect.catchCause(() => Effect.succeedNone)
    )
    yield* O.match(run, {
      onNone: () => again,
      onSome: DeliveryRun.match({
        Rested: () => settled(changed),
        Gone: () => Effect.andThen(Ref.set(file, O.none()), settled(changed)),
        Held: () => changed.pipe(Effect.timeoutOption(heldFor), settled),
        Stopped: () => again,
        Unsettled: () => again
      })
    })
  }
})
