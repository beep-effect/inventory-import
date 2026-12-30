/**
 * Reads and writes the saved record of one shared draft inside a transaction that another module opened.
 *
 * **Details**
 *
 * A save compares the record with the one that was read and writes only the rows that differ. The file and the
 * presses are never touched here, because a draft may hold tens of thousands of them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { and, asc, eq } from "drizzle-orm"

import type { Builders } from "@beep/pglite/Database"
import { DatabaseFailure } from "@beep/pglite/Database"
import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { SharedChoice, SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"

import { Intent } from "../Draft.schema.ts"
import { DraftUnreadable } from "./draftUnreadable.ts"
import { sharedChoice } from "./sharedChoice.ts"
import { sharedDraft } from "./sharedDraft.ts"

const StateText = S.fromJsonString(SharingState).pipe(withStatics(codecStatics))
const DeliveryText = S.fromJsonString(ChoiceDelivery).pipe(withStatics(codecStatics))
const sameSharing = S.toEquivalence(Sharing)
const sameChoice = S.toEquivalence(SharedChoice)

const refused = () => DatabaseFailure.make({ during: "Transaction" })
const query = Effect.mapError(refused)
const unreadable = () => DraftUnreadable.make({})
const stored = Effect.mapError(unreadable)

/**
 * The saved record of a shared draft as one transaction found it.
 *
 * @category models
 */
export interface SharedRows {
  readonly draft: SharedDraft
  /** What each choice of the record is. */
  readonly intents: ReadonlyArray<Intent>
  /** Where the next choice is stored. */
  readonly next: number
  /** The delivery that holds the draft, or none before the first one. */
  readonly run: O.Option<string>
}

/**
 * The record of the draft, or none when it has never been shared.
 *
 * @category getters
 */
export const readShared = Effect.fn("SharedRows.read")(function* (input: {
  readonly tx: Builders
  readonly draftId: Uuid
}): Effect.fn.Return<O.Option<SharedRows>, DatabaseFailure | DraftUnreadable> {
  const { tx, draftId } = input
  const heads = yield* tx.select().from(sharedDraft).where(eq(sharedDraft.draft, draftId)).pipe(query)
  const head = A.head(heads)
  if (O.isNone(head)) return O.none()
  const { opening, paused, run } = head.value
  const state = yield* StateText.decodeEffect(head.value.state).pipe(stored)
  const rows = yield* tx
    .select()
    .from(sharedChoice)
    .where(eq(sharedChoice.draft, draftId))
    .orderBy(asc(sharedChoice.seq))
    .pipe(query)
  const choices = yield* Effect.forEach(
    rows,
    (row) =>
      Effect.map(DeliveryText.decodeEffect(row.delivery), (delivery) =>
        SharedChoice.make({ id: row.id, opening: row.opening, delivery })
      ),
    { concurrency: 1 }
  ).pipe(stored)
  const intents = yield* Effect.forEach(rows, ({ intent }) => Intent.FromJson.decodeEffect(intent), {
    concurrency: 1
  }).pipe(stored)
  if (!A.every(rows, ({ id }, at) => O.exists(A.get(intents, at), (intent) => intent.id === id)))
    return yield* unreadable()
  const draft = yield* SharedDraft.makeEffect({
    draftId,
    sharing: Sharing.make({ state, paused }),
    opening,
    choices
  }).pipe(stored)
  const next = O.match(A.last(rows), { onNone: () => 0, onSome: ({ seq }) => seq + 1 })
  return O.some({ draft, intents, next, run: O.fromNullOr(run) })
})

/**
 * Stores the first record of a draft, which has no choice yet.
 *
 * @category constructors
 */
export const insertShared = Effect.fn("SharedRows.insert")(function* (input: {
  readonly tx: Builders
  readonly draft: SharedDraft
}): Effect.fn.Return<SharedRows, DatabaseFailure | S.SchemaError> {
  const { tx, draft } = input
  const { opening, sharing } = draft
  const state = yield* StateText.encodeEffect(sharing.state)
  yield* tx.insert(sharedDraft).values({ draft: draft.draftId, state, paused: sharing.paused, opening }).pipe(query)
  return { draft, intents: [], next: 0, run: O.none() }
})

type ById = HashMap.HashMap<string, SharedChoice>
const byId = (choices: ReadonlyArray<SharedChoice>): ById =>
  HashMap.fromIterable(A.map(choices, (choice): readonly [string, SharedChoice] => [choice.id, choice]))

/** Stores a choice the record did not have. One whose content nobody gave could never be sent, so it is refused. */
const insertChoice = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly draftId: Uuid
  readonly choice: SharedChoice
  readonly intents: ReadonlyArray<Intent>
  readonly seq: number
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draftId, choice, intents, seq } = input
  const { id, opening } = choice
  const made = A.findFirst(intents, (intent) => intent.id === id)
  if (O.isNone(made)) return yield* refused()
  const intent = yield* Intent.FromJson.encodeEffect(made.value)
  const delivery = yield* DeliveryText.encodeEffect(choice.delivery)
  yield* tx.insert(sharedChoice).values({ id, draft: draftId, seq, opening, intent, delivery }).pipe(query)
})

const updateChoice = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly draftId: Uuid
  readonly choice: SharedChoice
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draftId, choice } = input
  const delivery = yield* DeliveryText.encodeEffect(choice.delivery)
  yield* tx
    .update(sharedChoice)
    .set({ delivery })
    .where(and(eq(sharedChoice.draft, draftId), eq(sharedChoice.id, choice.id)))
    .pipe(query)
})

const updateHead = Effect.fnUntraced(function* (input: {
  readonly tx: Builders
  readonly draft: SharedDraft
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draft } = input
  const { opening, sharing } = draft
  const state = yield* StateText.encodeEffect(sharing.state)
  yield* tx
    .update(sharedDraft)
    .set({ state, paused: sharing.paused, opening })
    .where(eq(sharedDraft.draft, draft.draftId))
    .pipe(query)
})

/**
 * Saves the record as `draft` has it. `intents` holds the content of the choices that `held` does not have. Answers
 * whether anything differed.
 *
 * @category programs
 */
export const saveShared = Effect.fn("SharedRows.save")(function* (input: {
  readonly tx: Builders
  readonly held: SharedRows
  readonly draft: SharedDraft
  readonly intents: ReadonlyArray<Intent>
}): Effect.fn.Return<boolean, DatabaseFailure | S.SchemaError> {
  const { tx, held, draft, intents } = input
  const { draftId } = held.draft
  const before = byId(held.draft.choices)
  const after = byId(draft.choices)
  const removed = A.filter(held.draft.choices, ({ id }) => !HashMap.has(after, id))
  const added = A.filter(draft.choices, ({ id }) => !HashMap.has(before, id))
  const changed = A.filter(draft.choices, (choice) =>
    before.pipe(
      HashMap.get(choice.id),
      O.exists((was) => !sameChoice(was, choice))
    )
  )
  const headChanged = held.draft.opening !== draft.opening || !sameSharing(held.draft.sharing, draft.sharing)
  if (headChanged) yield* updateHead({ tx, draft })
  yield* Effect.forEach(
    removed,
    ({ id }) =>
      tx
        .delete(sharedChoice)
        .where(and(eq(sharedChoice.draft, draftId), eq(sharedChoice.id, id)))
        .pipe(query),
    { concurrency: 1, discard: true }
  )
  yield* Effect.forEach(changed, (choice) => updateChoice({ tx, draftId, choice }), { concurrency: 1, discard: true })
  yield* Effect.forEach(added, (choice, at) => insertChoice({ tx, draftId, choice, intents, seq: held.next + at }), {
    concurrency: 1,
    discard: true
  })
  return headChanged || A.isArrayNonEmpty(A.appendAll(removed, A.appendAll(changed, added)))
})

/**
 * Gives the draft to one delivery. An earlier one may write nothing from here on.
 *
 * @category programs
 */
export const claimShared = Effect.fn("SharedRows.claim")(function* (input: {
  readonly tx: Builders
  readonly draftId: Uuid
  readonly run: Uuid
}): Effect.fn.Return<void, DatabaseFailure | S.SchemaError> {
  const { tx, draftId, run } = input
  yield* tx.update(sharedDraft).set({ run }).where(eq(sharedDraft.draft, draftId)).pipe(query)
})
