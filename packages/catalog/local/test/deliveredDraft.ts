/**
 * A draft that is being shared with the server in memory, and the presses a person makes on it meanwhile.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { chosen, undone } from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { resumed, started } from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { Change, Draft, Intent } from "@inventory/catalog-local/Draft"

import type { DeliveryRun } from "../src/internal/deliverDraft.ts"
import { deliverDraft } from "../src/internal/deliverDraft.ts"
import type { DraftDelivery } from "../src/internal/draftDelivery.ts"
import type { Fate } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, DraftDeliveryMemory } from "../src/internal/draftDeliveryMemory.ts"
import type { DraftRecord, KeptDraft } from "../src/internal/draftRecord.ts"
import { draftRecordMemory } from "../src/internal/draftRecordMemory.ts"
import { draftSource } from "./savedDraft.ts"

const uuid = () => Uuid.make(SecureRandom.uuidV4Unsafe())

export const newKey = () => UploadKey.make(SecureRandom.uuidV4Unsafe())
export const newRequest = () => FrozenCommand.fields.id.make(SecureRandom.uuidV4Unsafe())

/** The one row of the saved file. */
export const row = RowId.make("row-2")

/** The draft as the device keeps it, which a test reads and presses on. */
export interface KeptShape {
  readonly kept: Effect.Effect<KeptDraft>
  readonly change: (step: (kept: KeptDraft) => KeptDraft) => Effect.Effect<void>
}

export class Kept extends Context.Service<Kept, KeptShape>()("@inventory/catalog-local/test/deliveredDraft/Kept") {}

export type World = Kept | DraftRecord | DraftDelivery | DeliveryServer

/** A draft whose sharing has just started, with an empty server. Each build is a world of its own. */
export const newWorld: Effect.Effect<Context.Context<World>, S.SchemaError, Scope.Scope> = Effect.gen(function* () {
  const source = yield* draftSource
  const draft = SharedDraft.make({
    draftId: source.id,
    sharing: Sharing.make({ state: SharingState.cases.Private.make({}) }),
    choices: []
  })
  const ref = yield* Ref.make<KeptDraft>({ source, intents: [], draft: started({ draft, key: newKey() }) })
  const keptLayer = Layer.sync(Kept, () => {
    const kept: KeptShape["kept"] = Ref.get(ref)
    const change: KeptShape["change"] = (step) => Ref.update(ref, step)
    return Kept.of({ kept, change })
  })
  return yield* Layer.build(Layer.mergeAll(keptLayer, draftRecordMemory(ref), DraftDeliveryMemory))
})

/** Changes how the draft is shared, as a press on the page would. */
export const onDraft = Effect.fnUntraced(function* (
  step: (draft: SharedDraft) => SharedDraft
): Effect.fn.Return<void, never, Kept> {
  const device = yield* Kept
  yield* device.change((kept) => Struct.assign(kept, { draft: step(kept.draft) }))
})

export const resume = onDraft(resumed)

/** Runs the delivery with what becomes of each request, and then every request answered. */
export const delivered = Effect.fnUntraced(function* (
  fates: ReadonlyArray<Fate>
): Effect.fn.Return<DeliveryRun, DatabaseFailure | S.SchemaError, World> {
  const server = yield* DeliveryServer
  const device = yield* Kept
  const { draft } = yield* device.kept
  yield* server.change((state) => ({ ...state, fates }))
  return yield* deliverDraft(draft.draftId)
})

const isOver = (delivery: ChoiceDelivery) =>
  ChoiceDelivery.guards.Cancelled(delivery) || ChoiceDelivery.guards.Cancelling(delivery)

/** The choices still in force on the device, oldest first. */
const live = ({ draft, intents }: KeptDraft): ReadonlyArray<Intent> => {
  const inForce = A.filter(draft.choices, ({ delivery }) => !isOver(delivery))
  return A.filter(intents, (intent) => A.some(inForce, ({ id }) => id === intent.id))
}

/** What the device's own review is worked out from. */
export const inputsOf = (kept: KeptDraft) =>
  Draft.inputs(Draft.make({ source: kept.source, reviewing: true, revision: 0, pending: live(kept), redo: [] }))

/** What a cell reads on the device, as its review shows it. */
const cellOf = ({ kept, field }: { readonly kept: KeptDraft; readonly field: Field }): string => {
  const { table, choices, decisions } = inputsOf(kept)
  const { rows } = review({
    formatters: englishReviewFormatters,
    table,
    choices,
    decisions,
    storedItems: [],
    createdIds: [],
    suggestions: [],
    itemsOf: itemsOfRow
  })
  return O.match(A.head(rows), { onNone: () => "", onSome: ({ values }) => values[field] })
}

const press = Effect.fnUntraced(function* (changeOn: (kept: KeptDraft) => Change): Effect.fn.Return<Uuid, never, Kept> {
  const device = yield* Kept
  const id = uuid()
  yield* device.change((kept) => {
    const intent = Intent.make({ id, tab: uuid(), revision: 0, after: O.none(), change: changeOn(kept) })
    return Struct.assign(kept, {
      intents: A.append(kept.intents, intent),
      draft: chosen({ draft: kept.draft, id })
    })
  })
  return id
})

/** Types a value into a cell of the row. Answers the choice's id. */
export const types = ({ field, value }: { readonly field: Field; readonly value: string }) =>
  press((kept) =>
    Change.cases.Edit.make({
      row,
      patch: Patch.cases.Edit.make({ column: field, value }),
      observed: cellOf({ kept, field })
    })
  )

/** Picks a column for a field. Answers the choice's id. */
export const picks = ({ field, column }: { readonly field: Field; readonly column: O.Option<number> }) =>
  press(() => Change.cases.Match.make({ choice: { field, column, by: "Person", at: 0 } }))

/** Undoes the last choice the import has not accepted, as the page offers it. */
export const undoes = Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Kept> {
  const device = yield* Kept
  const { draft } = yield* device.kept
  const open = A.filter(draft.choices, ({ delivery }) => !isOver(delivery) && !ChoiceDelivery.guards.Accepted(delivery))
  yield* Effect.forEach(
    A.takeRight(open, 1),
    ({ id }) => onDraft((held) => undone({ draft: held, id, withdrawalId: newRequest() })),
    { concurrency: 1, discard: true }
  )
})
