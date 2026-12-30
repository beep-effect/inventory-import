/**
 * A draft that is being shared with the server in memory, and the presses a person makes on it meanwhile.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { DatabaseFailure } from "@beep/pglite/Database"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import {
  chosen,
  holdOf,
  useMine as minePassed,
  useTheirs as theirsKept,
  undone
} from "@inventory/catalog-domain/Delivery/ChoiceDelivery.rules"
import { columnsPicked } from "@inventory/catalog-domain/Delivery/ColumnPick.rules"
import { resumed, started } from "@inventory/catalog-domain/Delivery/DraftSharing.rules"
import { ChoiceDelivery } from "@inventory/catalog-domain/Delivery/values/ChoiceDelivery.value"
import { FrozenCommand } from "@inventory/catalog-domain/Delivery/values/FrozenCommand.value"
import { SharedDraft } from "@inventory/catalog-domain/Delivery/values/SharedDraft.value"
import { Sharing, SharingState } from "@inventory/catalog-domain/Delivery/values/Sharing.value"
import { FieldColumns } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { applyPatch } from "@inventory/catalog-domain/Review/ReviewFold.rules"
import { Part } from "@inventory/catalog-domain/Review/values/Part.value"
import { Patch } from "@inventory/catalog-domain/Review/values/Patch.value"
import * as RowState from "@inventory/catalog-domain/Row/Row.state"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import { Change, Draft, Intent } from "@inventory/catalog-local/Draft"

import type { DeliveryRun } from "../src/internal/deliverDraft.ts"
import { deliverDraft } from "../src/internal/deliverDraft.ts"
import type { DraftDelivery } from "../src/internal/draftDelivery.ts"
import type { Fate, ServerImport } from "../src/internal/draftDeliveryMemory.ts"
import { DeliveryServer, DraftDeliveryMemory, colleagueDoes } from "../src/internal/draftDeliveryMemory.ts"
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

/** The fates under which the import, once it has the file, records the next choice and nobody hears it did. */
export const lostReply: ReadonlyArray<Fate> = ["Answered", "LostReply"]

const isUndone = ChoiceDelivery.isAnyOf(["Cancelled", "Cancelling", "TakeBackOwed", "TakeBackSent", "TakenBack"])

/** True for a choice the person has undone, whatever is still to be done about it, and for one a confirm kept out. */
const isOver = (delivery: ChoiceDelivery): boolean =>
  isUndone(delivery) || (ChoiceDelivery.guards.Dropped(delivery) && O.isNone(delivery.recorded))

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
    takenKeys: [],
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
  const open = A.filter(
    draft.choices,
    ({ delivery }) => !isOver(delivery) && !ChoiceDelivery.isAnyOf(["Accepted", "Dropped"])(delivery)
  )
  yield* Effect.forEach(
    A.takeRight(open, 1),
    ({ id }) => onDraft((held) => undone({ draft: held, id, withdrawalId: newRequest() })),
    { concurrency: 1, discard: true }
  )
})

/** Answers the hold on the screen with one of the two picks it offers. */
const answersHold = (pick: typeof minePassed): Effect.Effect<void, never, Kept> =>
  onDraft((draft) =>
    A.reduce(draft.choices, draft, (held, { id }) =>
      O.match(holdOf({ draft: held, id }), { onNone: () => held, onSome: (hold) => pick({ draft: held, id, hold }) })
    )
  )

export const usesMine = answersHold(minePassed)
export const usesTheirs = answersHold(theirsKept)

/** Every row's decision as the import holds it. */
export const decisionsIn = ({ rows }: ServerImport): R.ReadonlyRecord<string, RowDecision> =>
  R.getSomes(
    R.map(rows, ({ state }) => (RowState.guards.Decided(state) ? FlagsText.decodeOption(state.flags) : O.none()))
  )

const by = "colleague"

/** Changes the one import, as anyone but this device would. */
export const colleague = Effect.fnUntraced(function* (
  step: (held: ServerImport) => ServerImport
): Effect.fn.Return<void, never, DeliveryServer> {
  const server = yield* DeliveryServer
  yield* server.change((state) => {
    const imports = HashMap.map(state.imports, step)
    // A read that is behind may show the import as it was between two acts of a colleague.
    return { ...state, imports, past: A.appendAll(state.past, HashMap.toEntries(imports)) }
  })
})

/** A colleague decides something about the row, over whatever it holds. */
export const colleagueDecides = Effect.fnUntraced(function* (
  patch: Patch
): Effect.fn.Return<void, S.SchemaError, DeliveryServer> {
  const server = yield* DeliveryServer
  const { imports } = yield* server.state
  yield* Effect.forEach(
    HashMap.toEntries(imports),
    Effect.fnUntraced(function* ([importId, { rows, columnsAt }]): Effect.fn.Return<
      void,
      S.SchemaError,
      DeliveryServer
    > {
      const before = R.get(rows, row).pipe(
        O.map(({ state }) => state),
        O.filter(RowState.guards.Decided),
        O.flatMap(({ flags }) => FlagsText.decodeOption(flags))
      )
      const flags = yield* before.pipe(applyPatch(patch), FlagsText.encodeEffect)
      const madeOn = A.length(columnsAt) - 1
      const decision = { importId, row, step: uuid(), flags, madeOn, label: "Value changed" }
      yield* colleague((held) => colleagueDoes.decidedBy({ held, by, decision }))
    }),
    { concurrency: 1, discard: true }
  )
})

export const colleagueTypes = ({ field, value }: { readonly field: Field; readonly value: string }) =>
  colleagueDecides(Patch.cases.Edit.make({ column: field, value }))

/** Somebody else gives a field another column. Picking the one it reads already changes nothing. */
const picksAs =
  (who: string) =>
  ({ field, column }: { readonly field: Field; readonly column: O.Option<number> }) =>
    colleague((held) =>
      O.match(A.last(held.columnsAt), {
        onNone: () => held,
        onSome: (at) => {
          const columns = columnsPicked({ at, head: StagedHead.make(held.start.head), field, column })
          return FieldColumns.equivalence(at.columns, columns)
            ? held
            : colleagueDoes.matchedBy({ held, by: who, columns })
        }
      })
    )

export const colleaguePicks = picksAs(by)

/** A second colleague, for a test that has to tell two apart. */
export const danaPicks = picksAs("Dana")

/** The row's current decision is taken back in the shared review. */
export const colleagueUndoes = colleague((held) => colleagueDoes.undoneBy({ held, by, row, step: uuid() }))

/** A colleague decides a group that holds the row, in one act. */
export const colleagueGroups = (patch: Patch) =>
  colleague((held) => colleagueDoes.groupedBy({ held, by, step: uuid(), part: Part.make({ rows: [row], patch }) }))

/** A colleague takes the last group decision back. */
export const colleagueUngroups = colleague((held) => colleagueDoes.ungroupedBy({ held, by }))

/** The import is confirmed and opened again. */
export const confirmedAndReopened = colleague(colleagueDoes.confirmedAndReopened)

/** The import lets go of the decisions under the row's current one. */
export const historyCut = colleague((held) => colleagueDoes.historyCut({ held, row }))
