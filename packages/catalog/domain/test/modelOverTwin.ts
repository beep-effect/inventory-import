/**
 * The catalog's model as the endpoints meet it when it holds every import and has written everything it took, for a test
 * that runs them over the catalog's twins alone. What it is asked it reads from their state, and a reopen moves the
 * twin's draft as the model's `DraftRows` does. A confirm and a take-back are landed in the twins at once by the same
 * two steps the in-memory app lands them with (`confirmLanded`, `takeBackLanded`), where the model takes the press first
 * and writes its items after. A test of what the model refuses, of its waits or of its rows hosts the model itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { Change, changeDecidedBy } from "@inventory/catalog-contract/Import/values/Change.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
import {
  CatalogMemoryRef,
  catalogMemory,
  confirmLanded,
  takeBackLanded
} from "@inventory/catalog-domain/Catalog.memory"
import type { CatalogModelPorts } from "@inventory/catalog-domain/Catalog.ports"
import type { MemConfirm, MemOutcome } from "@inventory/catalog-domain/CatalogRows.memory"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { ConfirmReplacement } from "@inventory/catalog-domain/Confirm/values/ConfirmReplacement.value"
import { removedLine, reopenedLine } from "@inventory/catalog-domain/Draft/ImportActivity.rules"
import { skipKeyOf } from "@inventory/catalog-domain/Draft/ImportBatches.rules"
import { outcomesPageOf } from "@inventory/catalog-domain/Draft/ImportResult.rules"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { storedHistoryOf } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
import { BatchCounts, TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
import type { StoredResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import {
  FixedCounts,
  NotConfirmedResult,
  WrittenResult
} from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import type { ImportCommandsShape, ReviewedImport } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { takeBackCounts } from "@inventory/catalog-domain/Import/TakeBackHistory.rules"
import { TakeBackPreviewStoreMemory } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.memory"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { NotImported } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { ConfirmTaken } from "@inventory/catalog-domain/Import/values/ConfirmTaken.value"
import type { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { DraftStatus } from "@inventory/catalog-domain/Import/values/DraftStatus.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { VersionedItem } from "@inventory/catalog-domain/Item/values/VersionedItem.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import {
  carryDecisions,
  itemsOfRow,
  needsAtStart,
  review,
  ruleFixes
} from "@inventory/catalog-domain/Review/Review.rules"
import { tableForReview } from "@inventory/catalog-domain/Review/ReviewTable.rules"
import { storedUnderFile } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"
import { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import type { UploadCommandsShape } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { UploadCommands } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { splitPartOf } from "@inventory/catalog-domain/values/SplitPart.value"
import { Activity } from "@inventory/kernel/Activity"
import { CurrentActor } from "@inventory/kernel/Actor"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

/** An import as the person who presses holds it. */
type Pressed = { readonly actor: Member; readonly draft: Draft }

const commandsOverTwin = Effect.gen(function* () {
  const imports = yield* ImportStore
  const suggestions = yield* SuggestionStore
  const memory = yield* CatalogMemoryRef
  const random = yield* SecureRandom.SecureRandom
  const known: ImportCommandsShape["known"] = () => Effect.succeed(true)
  const confirmInForce: ImportCommandsShape["confirmInForce"] = ({ importId }) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) =>
        O.map(
          A.findLast(state.confirms, (one) => one.importId === importId && O.isNone(one.takeBack)),
          (one) => one.id
        )
      )
    )
  // The import as the twins hold it, reviewed: what the endpoints answer and what its confirm is planned from.
  const reviewed: ImportCommandsShape["reviewed"] = Effect.fnUntraced(
    function* ({ importId }): Effect.fn.Return<ReviewedImport, StorageUnavailable | Cause.NoSuchElementError> {
      const state = yield* Ref.get(memory)
      const { organizationId, draft } = yield* Effect.fromOption(
        A.findFirst(state.drafts, (entry) => entry.draft.id === importId)
      )
      const whole = yield* imports.table(draft, organizationId)
      const choices = yield* imports.choices(draft)
      const saved = yield* imports.decisions(importId, organizationId)
      const created = yield* imports.createdRows(importId, organizationId)
      const stored = A.map(
        A.filter(state.items, (one) => one.organizationId === organizationId),
        (one) => one.item
      )
      // As the model's own read: a cell no review reads is a marker, so what an endpoint does with the table meets them.
      const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(matchColumns({ table: whole, choices }))).pipe(
        Effect.orDie
      )
      const table = tableForReview({ table: whole, matchings: [columns], keys: A.map(stored, skuKey) })
      const split = storedUnderFile({ table: O.some(table), storedItems: A.map(stored, fieldsOf) })
      const named = A.map(split.storedItems, skuKey)
      const compared = {
        ...split,
        versioned: A.filterMap(
          stored,
          Filter.fromPredicateOption((item) =>
            A.contains(named, skuKey(item)) ? O.some(VersionedItem.make({ stored: item, version: O.none() })) : O.none()
          )
        ),
        createdIds: A.map(created, (row) =>
          rowId({ rowNumber: row.rowNumber, part: row.part === 0 ? O.none() : O.some(row.part) })
        ),
        suggestions: yield* suggestions.list(importId, organizationId)
      }
      const decisions = carryDecisions({
        table,
        choices,
        decisions: saved.decisions,
        mode: ruleFixes,
        itemsOf: itemsOfRow
      })
      const current = review({
        ...compared,
        formatters: englishReviewFormatters,
        table,
        choices,
        decisions,
        itemsOf: itemsOfRow
      })
      return { change: draft.change, table, compared, choices, decisions, current }
    },
    Effect.catchTag("NoSuchElementError", () => StorageUnavailable.make({ during: "Read" }))
  )
  // Every command the model takes is one change of the import, whatever else of its draft it moves.
  const onDraft = ({ importId, moved }: { readonly importId: ImportId; readonly moved: (draft: Draft) => Draft }) =>
    Ref.update(memory, (state) =>
      Struct.assign(state, {
        drafts: A.map(state.drafts, (entry) =>
          entry.draft.id === importId
            ? Struct.assign(entry, { draft: Struct.assign(moved(entry.draft), { change: entry.draft.change + 1 }) })
            : entry
        )
      })
    )
  const taken = ConfirmTaken.make({ replacements: [] })
  // A line of the import in Activity, in the words the model's own lines use.
  const lineOf = Effect.fnUntraced(function* (input: {
    readonly actor: Member
    readonly said: Pick<Activity, "action" | "detail">
  }): Effect.fn.Return<Activity> {
    const { actor, said } = input
    const id = yield* random.uuidV4()
    const createdAt = yield* DateTime.now
    return Activity.make({
      ...said,
      id: ActivityId.make(id),
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorName: actor.name,
      agent: O.none(),
      createdAt
    })
  })
  // Reviews the import as it is stored and writes its confirm. The answer names the stored items it replaces, as they
  // stood when it was sent: what the model's staged plan names.
  const confirm: ImportCommandsShape["confirm"] = Effect.fnUntraced(function* ({
    actor,
    commandId,
    importId
  }): Effect.fn.Return<ConfirmTaken, NotOpen | StorageUnavailable> {
    const { confirms } = yield* Ref.get(memory)
    if (A.some(confirms, (one) => one.id === commandId)) return taken
    const { compared, current } = yield* reviewed({ importId })
    const { authors } = yield* imports.decisions(importId, actor.organizationId)
    const plan = confirmPlan({ draft: importId, review: current, authors })
    yield* confirmLanded({ memory, actor, importId, press: ConfirmId.make(commandId), plan })
    // The landing itself asks whether the import is open: another press may have confirmed it while this one read it.
    const { confirms: landed } = yield* Ref.get(memory)
    if (!A.some(landed, (one) => one.id === commandId)) return yield* NotOpen.make({})
    return ConfirmTaken.make({
      replacements: A.filterMap(
        A.filter(plan.rows, PlannedRow.guards.Update),
        Filter.fromPredicateOption((row) =>
          O.map(
            A.findFirst(compared.versioned, ({ stored }) => skuKey(stored) === skuKey(row.item)),
            ({ stored: item }) =>
              ConfirmReplacement.make({ row: skipKeyOf(row), itemId: item.id, revision: item.revision })
          )
        )
      )
    })
  })
  // The import as the person who presses holds it: none for a stranger's, or where nobody presses.
  const pressedOn = Effect.fnUntraced(function* (
    importId: ImportId
  ): Effect.fn.Return<O.Option<Pressed>, StorageUnavailable> {
    const pressing = yield* Effect.serviceOption(CurrentActor)
    return yield* O.match(pressing, {
      onNone: () => Effect.succeedNone,
      onSome: (actor) =>
        Effect.map(
          imports.find(importId, actor.organizationId),
          O.map((draft) => ({ actor, draft }))
        )
    })
  })
  const reopened = Effect.fnUntraced(function* ({ actor, draft }: Pressed): Effect.fn.Return<void> {
    const said = yield* lineOf({
      actor,
      said: reopenedLine({ fileName: draft.fileName, takenBack: DraftStatus.is.TakenBack(draft.status) })
    })
    yield* onDraft({
      importId: draft.id,
      moved: (held) => Struct.assign(held, { status: "Open" } as const)
    })
    yield* Ref.update(memory, (state) => Struct.assign(state, { activity: A.append(state.activity, said) }))
  })
  // Takes back every confirm of the import still in force, in one step.
  const takeBack: ImportCommandsShape["takeBack"] = Effect.fnUntraced(function* ({
    commandId,
    importId
  }): Effect.fn.Return<void, NotImported | StorageUnavailable> {
    const pressed = yield* pressedOn(importId)
    const { confirms } = yield* Ref.get(memory)
    // A press the model accepted is taken when it is sent again, whatever the import did since.
    if (A.some(confirms, (one) => O.exists(one.takeBack, (back) => back.id === commandId))) return
    const inForce = A.filter(confirms, (one) => one.importId === importId && O.isNone(one.takeBack))
    const holding = O.filter(pressed, () => A.isReadonlyArrayNonEmpty(inForce))
    const { actor } = yield* Effect.fromOption(holding).pipe(Effect.mapError(() => NotImported.make({})))
    yield* takeBackLanded({ memory, actor, importId, press: commandId })
  })
  const confirmWaits: ImportCommandsShape["confirmWaits"] = () => Effect.succeed(false)
  const heldConfirm: ImportCommandsShape["heldConfirm"] = () => Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
  const reopen: ImportCommandsShape["reopen"] = Effect.fnUntraced(function* ({
    importId
  }): Effect.fn.Return<void, StorageUnavailable> {
    const holding = yield* pressedOn(importId)
    yield* holding.pipe(
      O.filter(({ draft }) => !DraftStatus.is.Open(draft.status)),
      O.match({ onNone: () => Effect.void, onSome: reopened })
    )
  })
  // An import goes while it is open and has no item in force, and no replace in force either.
  const remove: ImportCommandsShape["remove"] = Effect.fnUntraced(function* ({
    importId
  }): Effect.fn.Return<void, NotOpen | HasItemsInForce | StorageUnavailable> {
    const pressed = yield* pressedOn(importId)
    const { actor, draft } = yield* Effect.fromOption(pressed).pipe(Effect.mapError(() => NotOpen.make({})))
    const { confirms, items, replaced } = yield* Ref.get(memory)
    const ofImport = (row: { readonly importId: ImportId }): boolean => row.importId === importId
    const inForce = A.map(
      A.filter(confirms, (one) => O.isNone(one.takeBack)),
      (one) => one.id
    )
    const holds =
      A.some(items, ofImport) || A.some(replaced, (copy) => ofImport(copy) && A.contains(inForce, copy.confirm))
    if (holds || !DraftStatus.is.Open(draft.status)) return yield* HasItemsInForce.make({})
    const said = yield* lineOf({
      actor,
      said: removedLine({
        fileName: draft.fileName,
        rowCount: draft.rowCount,
        takenBack: A.some(confirms, (one) => ofImport(one) && O.isSome(one.takeBack))
      })
    })
    yield* Ref.update(memory, (state) =>
      Struct.assign(state, {
        drafts: A.filter(state.drafts, (entry) => entry.draft.id !== importId),
        suggestions: A.filter(state.suggestions, (entry) => !ofImport(entry)),
        changes: A.filter(state.changes, (entry) => !ofImport(entry)),
        outcomes: A.filter(state.outcomes, (entry) => !ofImport(entry)),
        replaced: A.filter(state.replaced, (entry) => !ofImport(entry)),
        confirms: A.filter(state.confirms, (entry) => !ofImport(entry)),
        activity: A.append(state.activity, said)
      })
    )
  })
  return ImportCommands.of({
    known,
    confirmInForce,
    reviewed,
    confirm,
    takeBack,
    heldConfirm,
    confirmWaits,
    reopen,
    remove
  })
})

const stageOverTwin = Effect.gen(function* () {
  const imports = yield* ImportStore
  const stage: StageUploadShape["stage"] = ({ upload, table, actor }) =>
    imports.finishUpload(upload, actor, needsAtStart({ table, itemsOf: itemsOfRow }))
  return StageUpload.of({ stage })
})

// An upload the twin holds an import of has finished, one that was cancelled stays so, and any other is on its way.
const uploadsOverTwin = Effect.gen(function* () {
  const memory = yield* CatalogMemoryRef
  const cancelled = MutableHashSet.empty<ImportId>()
  const begun: UploadCommandsShape["begun"] = ({ uploadId }) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) => {
        if (MutableHashSet.has(cancelled, uploadId)) return UploadStanding.Enum.Discarded
        return A.some(state.drafts, (entry) => entry.draft.id === uploadId)
          ? UploadStanding.Enum.Finished
          : UploadStanding.Enum.Uploading
      })
    )
  const discarded: UploadCommandsShape["discarded"] = ({ uploadId, actor }) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) => {
        if (A.some(state.uploads, (entry) => entry.id === uploadId && entry.actorId === actor.id)) {
          MutableHashSet.add(cancelled, uploadId)
        }
      })
    )
  return UploadCommands.of({ begun, discarded })
})

type Asked = { readonly importId: string; readonly organizationId: string }
type AskedOf = { readonly state: CatalogState; readonly asked: Asked }

const isOf = (asked: Asked) => (row: Asked) =>
  row.organizationId === asked.organizationId && row.importId === asked.importId

const samePlace =
  (one: { readonly rowNumber: number; readonly part: number }) =>
  (other: { readonly rowNumber: number; readonly part: number }) =>
    one.rowNumber === other.rowNumber && one.part === other.part

const confirmsOf = ({ state, asked }: AskedOf): ReadonlyArray<MemConfirm> =>
  A.sortWith(A.filter(state.confirms, isOf(asked)), (one) => one.at, DateTime.Order)

// What each row of the import became, in the file's order.
const outcomesOf = ({ state, asked }: AskedOf): ReadonlyArray<RowOutcome> =>
  A.map(
    A.sort(
      A.filter(state.outcomes, isOf(asked)),
      Order.combine(
        Order.mapInput(Order.Number, (row: MemOutcome) => row.rowNumber),
        Order.mapInput(Order.Number, (row: MemOutcome) => row.part)
      )
    ),
    (row) =>
      outcomeOf({
        ...Struct.pick(row, ["rowNumber", "sku", "name", "outcome", "reason", "decidedBy"]),
        part: splitPartOf(row.part)
      })
  )

// What a rule fixed in the rows `confirm` wrote. A confirm taken back and made again wrote its own changes, and the two
// are never added up.
const fixedBy = ({ state, asked, confirm }: AskedOf & { readonly confirm: MemConfirm }): FixedCounts => {
  const wrote = A.filter(
    state.outcomes,
    (row) => isOf(asked)(row) && (OutcomeKind.is.Created(row.outcome) || OutcomeKind.is.Updated(row.outcome))
  )
  const cells = A.filter(
    state.changes,
    (entry) =>
      isOf(asked)(entry) &&
      entry.confirm === confirm.id &&
      changeDecidedBy(entry.change) === "Rule" &&
      Change.guards.AppliedByRule(entry.change) &&
      A.some(wrote, samePlace(entry))
  )
  const rows = A.dedupeWith(cells, (one, other) => samePlace(one)(other))
  return FixedCounts.make({ rows: rows.length, cells: cells.length })
}

// Each confirm of the import, and the take-back that reversed it with the sums over every confirm that one reversed.
const historyOf = ({ state, asked }: AskedOf): ReadonlyArray<StoredEvent> => {
  const confirms = confirmsOf({ state, asked })
  const sumsOf = (id: string): TakeBackCounts =>
    TakeBackCounts.make(
      takeBackCounts(A.filter(A.getSomes(A.map(confirms, (one) => one.takeBack)), (taken) => taken.id === id))
    )
  return storedHistoryOf(
    A.map(confirms, (one) => ({
      confirmed: StoredEvent.cases.Confirmed.make({
        confirm: one.id,
        by: one.byName,
        at: one.at,
        counts: O.some(BatchCounts.make(Struct.pick(one, ["created", "updated", "already", "notImported"]))),
        writtenAt: O.none()
      }),
      takenBack: O.map(one.takeBack, (taken) =>
        StoredEvent.cases.TakenBack.make({
          takeBack: taken.id,
          confirm: one.id,
          by: taken.byName,
          at: taken.at,
          counts: O.some(sumsOf(taken.id)),
          finishedAt: O.none()
        })
      )
    }))
  )
}

const resultsOverTwin = Effect.gen(function* () {
  const memory = yield* CatalogMemoryRef
  const latest: ImportResultStoreShape["latest"] = (asked) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) =>
        O.match(A.last(confirmsOf({ state, asked })), {
          onNone: (): StoredResult => NotConfirmedResult.make({}),
          onSome: (last): StoredResult =>
            WrittenResult.make({
              confirm: last.id,
              importedBy: last.byName,
              importedAt: last.at,
              outcomes: outcomesOf({ state, asked }),
              fixed: fixedBy({ state, asked, confirm: last })
            })
        })
      )
    )
  const outcomes: ImportResultStoreShape["outcomes"] = ({ importId, organizationId, after, take }) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) =>
        outcomesPageOf({ rows: outcomesOf({ state, asked: { importId, organizationId } }), after, take })
      )
    )
  const history: ImportResultStoreShape["history"] = (asked) =>
    memory.pipe(
      Ref.get,
      Effect.map((state) => historyOf({ state, asked }))
    )
  return ImportResultStore.of({ latest, outcomes, history })
})

/** The model's ports over the twins a test already shares: its import store, its suggestions and their state. */
export const modelOverTwin: Layer.Layer<CatalogModelPorts, never, CatalogMemoryRef | ImportStore | SuggestionStore> =
  Layer.mergeAll(
    Layer.effect(ImportCommands, commandsOverTwin),
    Layer.effect(StageUpload, stageOverTwin),
    Layer.effect(UploadCommands, uploadsOverTwin),
    Layer.effect(ImportResultStore, resultsOverTwin),
    TakeBackPreviewStoreMemory
  ).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/** Every port of the catalog in memory, with the model's over them: what a test of the endpoints runs on. */
export const catalogOverTwin: Layer.Layer<CatalogModelPorts | Layer.Success<typeof catalogMemory> | Digest.Digest> =
  modelOverTwin.pipe(Layer.provideMerge(catalogMemory), Layer.merge(Digest.layerWebCrypto))
