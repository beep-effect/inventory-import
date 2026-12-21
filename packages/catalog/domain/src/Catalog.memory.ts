/**
 * The catalog's ports in memory: the twins a test runs the handlers on. One state holds what the tables hold, and
 * each write is one pure step from a state to the next, as each write on D1 is one atomic batch. The one thing not
 * to break: a twin answers what the D1 adapter answers. Where the adapter guards a write ("the import is still
 * open", "this confirm is in force", "the item is at revision 1"), the twin checks the same thing in the same order.
 *
 * **Details**
 *
 * Two things a twin does not imitate, and a test of them belongs on D1: the size limits of a stored value, and the
 * search's forgiveness of one wrong letter (the twin finds a word only as it is typed).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import * as Span from "@beep/observability/Span"

import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import type { ItemFacets, ItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import {
  suggestionFromStored,
  suggestionPlace,
  suggestionToStored
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Activity } from "@inventory/kernel/Activity"
import { DownloadFact } from "@inventory/kernel/ActivityCatalog"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"

import { Answerer } from "./Answer/Answerer.port.ts"
import { ModelAllowance } from "./Answer/ModelAllowance.port.ts"
import type { AssistantLogShape } from "./Assistant/AssistantLog.port.ts"
import { AssistantLog } from "./Assistant/AssistantLog.port.ts"
import { ViewReaderViaAnswerer } from "./Assistant/ViewReader.memory.ts"
import type { CatalogPorts } from "./Catalog.ports.ts"
import {
  MemChange,
  MemConfirm,
  MemDecision,
  MemDraft,
  MemItem,
  MemOutcome,
  MemReplaced,
  MemSuggestion,
  MemUpdate,
  MemUpload
} from "./CatalogRows.memory.ts"
import type { ImportStoreShape } from "./Import/ImportStore.port.ts"
import { ImportStore } from "./Import/ImportStore.port.ts"
import { Draft } from "./Import/values/Draft.value.ts"
import { DraftStatus } from "./Import/values/DraftStatus.value.ts"
import { facetsOf, pageOf } from "./Item/ItemPage.rules.ts"
import type { ItemStoreShape } from "./Item/ItemStore.port.ts"
import { ItemStore } from "./Item/ItemStore.port.ts"
import { itemKeyOf } from "./Item/ItemText.schema.ts"
import type { LegacyMemoryShape } from "./Item/LegacyMemory.port.ts"
import { LegacyMemory } from "./Item/LegacyMemory.port.ts"
import { sameAsEdit } from "./Item/StoredItemEdit.rules.ts"
import { EditOutcome } from "./Item/values/EditOutcome.value.ts"
import type { SuggestionStoreShape } from "./Suggestion/SuggestionStore.port.ts"
import { SuggestionStore } from "./Suggestion/SuggestionStore.port.ts"
import type { StoreSuggestions } from "./Suggestion/values/StoreSuggestions.value.ts"
import { $I } from "./internal/identity.ts"
import { memoryConfirms } from "./internal/memoryConfirms.ts"
import { memoryDrafts } from "./internal/memoryDrafts.ts"
import { isOpen, line } from "./internal/memoryState.ts"
import { memoryUploads } from "./internal/memoryUploads.ts"
import { FlagsText } from "./values/FlagsText.value.ts"

/**
 * The records held by the catalog's memory adapters.
 *
 * **Details**
 *
 * Everything the catalog keeps, as the twins hold it.
 *
 * @category models
 */
export class CatalogState extends S.Opaque<CatalogState, { readonly brand: unique symbol }>()(
  S.Struct({
    uploads: S.Array(MemUpload).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemUpload>))),
    drafts: S.Array(MemDraft).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemDraft>))),
    items: S.Array(MemItem).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemItem>))),
    confirms: S.Array(MemConfirm).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemConfirm>))),
    outcomes: S.Array(MemOutcome).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemOutcome>))),
    changes: S.Array(MemChange).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemChange>))),
    replaced: S.Array(MemReplaced).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemReplaced>))),
    suggestions: S.Array(MemSuggestion).pipe(S.withConstructorDefault(Effect.sync(A.empty<MemSuggestion>))),
    downloads: S.Array(
      S.Struct({ id: S.String, organizationId: S.String, actorId: S.String, fact: DownloadFact })
    ).pipe(S.withConstructorDefault(Effect.sync(() => []))),
    activity: S.Array(Activity).pipe(S.withConstructorDefault(Effect.sync(A.empty<Activity>)))
  }).pipe($I.annotate("CatalogState", { description: "The records held by the catalog's memory adapters." }))
) {}
export declare namespace CatalogState {
  /**
   * The `CatalogState` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly uploads: ReadonlyArray<MemUpload.Encoded>
    readonly drafts: ReadonlyArray<MemDraft.Encoded>
    readonly items: ReadonlyArray<MemItem.Encoded>
    readonly confirms: ReadonlyArray<MemConfirm.Encoded>
    readonly outcomes: ReadonlyArray<MemOutcome.Encoded>
    readonly changes: ReadonlyArray<MemChange.Encoded>
    readonly replaced: ReadonlyArray<MemReplaced.Encoded>
    readonly suggestions: ReadonlyArray<MemSuggestion.Encoded>
    readonly downloads: ReadonlyArray<{
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly fact: DownloadFact.Encoded
    }>
    readonly activity: ReadonlyArray<{
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly actorName: string
      readonly action: string
      readonly actionLabel?: string
      readonly detail: string
      readonly agent: string | null
      readonly operator: string | null
      readonly reference: string | null
      readonly createdAt: string
    }>
  }
}

/**
 * The state the catalog's twins share, as one `Ref`.
 *
 * @category services
 */
export interface CatalogMemoryRefShape extends Ref.Ref<CatalogState> {}

/**
 * The state the catalog's twins share. A test reads it to see what a handler stored.
 *
 * @category services
 */
export class CatalogMemoryRef extends Context.Service<CatalogMemoryRef, CatalogMemoryRefShape>()(
  $I.id("CatalogMemoryRef")
) {
  /** An empty catalog. */
  static readonly layer: Layer.Layer<CatalogMemoryRef> = Layer.effect(CatalogMemoryRef, Ref.make(CatalogState.make({})))
}

/**
 * Stores `author`'s decision of `row` on import `id` in the twins, and moves the draft one revision on.
 *
 * **Details**
 *
 * This is the write a saved decision leaves, landed without a handler: a test reaches a draft that holds decisions in
 * an app whose uploads the catalog's model never records, so no act of the model can save them.
 *
 * @category programs
 */
export const decisionLanded = Effect.fn("decisionLanded")(function* (input: {
  readonly memory: CatalogMemoryRefShape
  readonly id: string
  readonly row: string
  readonly decision: RowDecision
  readonly author: Pick<Member, "id" | "name">
}): Effect.fn.Return<void> {
  const json = yield* FlagsText.encodeEffect(input.decision).pipe(
    ownValue("decisionLanded: the decision could not be encoded")
  )
  yield* Ref.update(input.memory, (state) =>
    Struct.assign(state, {
      drafts: A.map(state.drafts, (entry) => {
        if (entry.draft.id !== input.id) return entry
        const revision = entry.draft.revision + 1
        return Struct.assign(entry, {
          draft: Draft.make(Struct.assign(entry.draft, { revision })),
          decisions: A.append(
            A.filter(entry.decisions, (old) => old.rowId !== input.row),
            MemDecision.make({
              rowId: input.row,
              json,
              decision: input.decision,
              author: input.author.name,
              authorId: input.author.id,
              savedAt: revision,
              lastSavedBy: input.author.id,
              lastSavedOn: entry.draft.revision
            })
          )
        })
      })
    })
  )
})

// -- The twins ------------------------------------------------------------------------------------------------------

/**
 * `ImportStore` in memory.
 *
 * @category layers
 */
export const ImportStoreMemory: Layer.Layer<ImportStore, never, CatalogMemoryRef> = Layer.effect(
  ImportStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const random = yield* SecureRandom.SecureRandom
    const uploads = memoryUploads({ ref, random })
    const drafts = memoryDrafts({ ref, random })
    const confirms = memoryConfirms({ ref, random })
    const startedUpload: ImportStoreShape["startedUpload"] = uploads.startedUpload
    const beginUpload: ImportStoreShape["beginUpload"] = uploads.beginUpload
    const findUpload: ImportStoreShape["findUpload"] = uploads.findUpload
    const putChunk: ImportStoreShape["putChunk"] = uploads.putChunk
    const uploadChunks: ImportStoreShape["uploadChunks"] = uploads.uploadChunks
    const finishUpload: ImportStoreShape["finishUpload"] = uploads.finishUpload
    const discardUpload: ImportStoreShape["discardUpload"] = uploads.discardUpload
    const find: ImportStoreShape["find"] = drafts.find
    const listOpen: ImportStoreShape["listOpen"] = drafts.listOpen
    const listPast: ImportStoreShape["listPast"] = confirms.listPast
    const remove: ImportStoreShape["remove"] = drafts.remove
    const decisions: ImportStoreShape["decisions"] = drafts.decisions
    const choices: ImportStoreShape["choices"] = drafts.choices
    const createdRows: ImportStoreShape["createdRows"] = confirms.createdRows
    const reopen: ImportStoreShape["reopen"] = drafts.reopen
    const changes: ImportStoreShape["changes"] = confirms.changes
    const table: ImportStoreShape["table"] = drafts.table
    const storedAmong: ImportStoreShape["storedAmong"] = confirms.storedAmong
    const fixed: ImportStoreShape["fixed"] = confirms.fixed
    const commit: ImportStoreShape["commit"] = confirms.commit
    const takeBack: ImportStoreShape["takeBack"] = confirms.takeBack
    const failed: ImportStoreShape["failed"] = confirms.failed
    const confirmFailed: ImportStoreShape["confirmFailed"] = confirms.confirmFailed
    const history: ImportStoreShape["history"] = confirms.history
    const takeBackState: ImportStoreShape["takeBackState"] = confirms.takeBackState
    const takeBackCounts: ImportStoreShape["takeBackCounts"] = confirms.takeBackCounts
    const outcomes: ImportStoreShape["outcomes"] = confirms.outcomes
    const items: ImportStoreShape["items"] = confirms.items
    const recordDownload: ImportStoreShape["recordDownload"] = Effect.fn("Imports.recordDownload")(
      ({ audit, fact }: Parameters<ImportStoreShape["recordDownload"]>[0]) =>
        Ref.modify(ref, (state) => {
          const current = A.some(
            state.drafts,
            (entry) =>
              entry.organizationId === audit.organizationId &&
              entry.draft.id === fact.importId &&
              entry.draft.revision === fact.revision &&
              DraftStatus.is.Open(entry.draft.status) === DownloadFact.guards.ReviewDownload(fact)
          )
          if (!current) return [false, state] as const
          const previous = A.findFirst(
            state.downloads,
            (line) => line.organizationId === audit.organizationId && line.id === audit.id
          )
          if (O.isSome(previous))
            return [
              previous.value.actorId === audit.actorId && DownloadFact.equivalence(previous.value.fact, fact),
              state
            ] as const
          if (A.some(state.activity, (line) => line.organizationId === audit.organizationId && line.id === audit.id))
            return [false, state] as const
          return [
            true,
            Struct.assign(state, {
              activity: A.append(state.activity, audit),
              downloads: A.append(state.downloads, {
                id: audit.id,
                actorId: audit.actorId,
                organizationId: audit.organizationId,
                fact
              })
            })
          ] as const
        }).pipe(
          Span.before({ "import.id": fact.importId, "import.revision": fact.revision, "import.rows": fact.rows }),
          Span.outcome((recorded) => !recorded)
        )
    )
    return ImportStore.of({
      recordDownload,
      startedUpload,
      beginUpload,
      findUpload,
      putChunk,
      uploadChunks,
      finishUpload,
      discardUpload,
      find,
      listOpen,
      listPast,
      remove,
      decisions,
      choices,
      createdRows,
      reopen,
      changes,
      table,
      storedAmong,
      fixed,
      commit,
      takeBack,
      failed,
      confirmFailed,
      history,
      takeBackState,
      takeBackCounts,
      outcomes,
      items
    })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `ItemStore` in memory, over the same items the import store writes.
 *
 * @category layers
 */
export const ItemStoreMemory: Layer.Layer<ItemStore, never, CatalogMemoryRef> = Layer.effect(
  ItemStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const random = yield* SecureRandom.SecureRandom
    const of: {
      (organizationId: OrganizationId): (state: CatalogState) => ReadonlyArray<StoredItem>
      (state: CatalogState, organizationId: OrganizationId): ReadonlyArray<StoredItem>
    } = dual(2, (state: CatalogState, organizationId: OrganizationId): ReadonlyArray<StoredItem> =>
      A.map(
        A.filter(state.items, (entry) => entry.organizationId === organizationId),
        (entry) => entry.item
      )
    )
    const page: ItemStoreShape["page"] = dual(
      2,
      Effect.fnUntraced(function* (self: ItemQuery, organizationId: OrganizationId): Effect.fn.Return<ItemPage> {
        const state = yield* Ref.get(ref)
        return pageOf(of(state, organizationId), self)
      })
    )
    const facets: ItemStoreShape["facets"] = Effect.fnUntraced(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ItemFacets> {
      const state = yield* Ref.get(ref)
      return facetsOf(of(state, organizationId))
    })
    const edit: ItemStoreShape["edit"] = dual(
      3,
      Effect.fnUntraced(function* (self: string, actor: Member, change: ItemEdit): Effect.fn.Return<EditOutcome> {
        const lineId = yield* random.uuidV4()
        const at = yield* DateTime.now
        return yield* Ref.modify(ref, (state): readonly [EditOutcome, CatalogState] => {
          const org = actor.organizationId
          const found = A.findFirst(state.items, (entry) => entry.organizationId === org && entry.item.id === self)
          if (O.isNone(found)) return [EditOutcome.cases.Missing.make({}), state]
          const stored = found.value.item
          const same = sameAsEdit(stored, change)
          // Written only while the item is at the revision the edit was made on and holds something else.
          if (stored.revision !== change.revision || same) {
            return [
              same ? EditOutcome.cases.Same.make({ item: stored }) : EditOutcome.cases.Changed.make({ item: stored }),
              state
            ]
          }
          const item: StoredItem = Struct.assign(stored, {
            name: change.name,
            description: change.description,
            category: change.category,
            uom: change.uom,
            unitCost: change.unitCost,
            quantityOnHand: change.quantityOnHand,
            reorderPoint: change.reorderPoint,
            stocking: change.stocking,
            lotTracked: change.lotTracked,
            firstReceivedOn: change.firstReceivedOn,
            aisleLabel: change.aisleLabel,
            revision: stored.revision + 1
          })
          return [
            EditOutcome.cases.Edited.make({ item }),
            Struct.assign(state, {
              items: A.map(state.items, (entry) =>
                entry === found.value
                  ? Struct.assign(entry, { item, updated: O.some(MemUpdate.make({ by: actor.name, at })) })
                  : entry
              ),
              activity: A.append(
                state.activity,
                line({
                  id: lineId,
                  organizationId: org,
                  actorId: actor.id,
                  actorName: actor.name,
                  action: "EditedAnItem",
                  detail: `${stored.sku} ${change.name}`,
                  at
                })
              )
            })
          ]
        })
      })
    )
    return ItemStore.of({ page, facets, edit })
  })
).pipe(Layer.provide(SecureRandom.layerWebCrypto))

/**
 * `SuggestionStore` in memory.
 *
 * @category layers
 */
export const SuggestionStoreMemory: Layer.Layer<SuggestionStore, never, CatalogMemoryRef> = Layer.effect(
  SuggestionStore,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const where = suggestionPlace
    const list: SuggestionStoreShape["list"] = dual(
      2,
      Effect.fnUntraced(function* (
        self: ImportId,
        organizationId: OrganizationId
      ): Effect.fn.Return<ReadonlyArray<Suggestion>> {
        const state = yield* Ref.get(ref)
        return A.map(
          A.filter(state.suggestions, (entry) => entry.organizationId === organizationId && entry.importId === self),
          (entry) => entry.suggestion
        )
      })
    )
    const store: SuggestionStoreShape["store"] = Effect.fnUntraced(function* (
      write: StoreSuggestions
    ): Effect.fn.Return<ReadonlyArray<Suggestion>> {
      return yield* Ref.modify(ref, (state): readonly [ReadonlyArray<Suggestion>, CatalogState] => {
        const org = write.audit.organizationId
        // The audit line is written whatever is stored; a suggestion only while the import is open, and only where
        // the row and field have none yet.
        const open = isOpen(state, org, write.draft)
        const made = open
          ? A.dedupeWith(
              A.filter(
                write.suggestions,
                (suggestion) =>
                  !A.some(
                    state.suggestions,
                    (old) =>
                      old.organizationId === org &&
                      old.importId === write.draft &&
                      where(old.suggestion) === where(suggestion)
                  )
              ),
              (first: Suggestion, next: Suggestion) => where(first) === where(next)
            )
          : []
        return [
          made,
          Struct.assign(state, {
            suggestions: [
              ...state.suggestions,
              ...A.filterMap(
                made,
                Filter.fromPredicateOption((suggestion) =>
                  O.map(suggestionFromStored(suggestionToStored(suggestion)), (stored) =>
                    MemSuggestion.make({ organizationId: org, importId: write.draft, suggestion: stored })
                  )
                )
              )
            ],
            activity: A.append(state.activity, write.audit)
          })
        ]
      })
    })
    return SuggestionStore.of({ list, store })
  })
)

/**
 * `AssistantLog` in memory: the line joins the others.
 *
 * @category layers
 */
export const AssistantLogMemory: Layer.Layer<AssistantLog, never, CatalogMemoryRef> = Layer.effect(
  AssistantLog,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const record: AssistantLogShape["record"] = Effect.fnUntraced(function* ({
      line
    }: Parameters<AssistantLogShape["record"]>[0]): Effect.fn.Return<void> {
      yield* Ref.update(ref, (state) => Struct.assign(state, { activity: A.append(state.activity, line) }))
    })
    return AssistantLog.of({ record })
  })
)

/**
 * What the catalog in memory is set up with: the model that answers, and how many calls the day allows.
 *
 * @category models
 */
export interface CatalogMemoryOptions {
  readonly answerer: Layer.Layer<Answerer>
  readonly calls: number
}

/**
 * The catalog in memory as most tests want it: no model, and the day's 40 calls, the access context's
 * `dailyModelCalls` (the domain package does not depend on the access context, so the number is written here).
 *
 * @category constants
 */
export const offline: CatalogMemoryOptions = { answerer: Answerer.off, calls: 40 }

const legacyMemory = Layer.effect(
  LegacyMemory,
  Effect.gen(function* () {
    const ref = yield* CatalogMemoryRef
    const mirror: LegacyMemoryShape["mirror"] = (edits) =>
      Ref.update(ref, (state) =>
        Struct.assign(state, {
          items: A.map(state.items, (entry) =>
            A.reduce(edits, entry, (current, edit) => {
              if (itemKeyOf({ organizationId: entry.organizationId, sku: entry.item.sku }) !== edit.item) return current
              const record = ItemFields.FromJson.decodeOption(edit.fields)
              if (O.isNone(record)) return current
              return Struct.assign(current, {
                item: StoredItem.make(
                  Struct.assign(Struct.assign(current.item, record.value), {
                    aisleLabel: O.liftPredicate(edit.aisle, Str.isNonEmpty),
                    revision: current.item.revision + 1
                  })
                ),
                updated: O.some(MemUpdate.make({ by: edit.by, at: edit.at }))
              })
            })
          )
        })
      )
    const originalLines: LegacyMemoryShape["originalLines"] = (organizationId) =>
      Ref.get(ref).pipe(
        Effect.map((state) =>
          HashSet.fromIterable(
            A.flatMap(state.confirms, (confirm) =>
              confirm.organizationId === organizationId
                ? confirm.takeBack.pipe(
                    O.toArray,
                    A.filter((taken) => taken.withLine),
                    A.map((taken) => taken.id)
                  )
                : []
            )
          )
        )
      )
    return LegacyMemory.of({ mirror, originalLines })
  })
)

/**
 * Every port of the catalog in memory, and the state they share, set up as `options` says: a test that wants a model
 * passes `Answerer.scripted(...)`, and one that wants the allowance used passes `calls: 0`. The table assistant's
 * `ViewReader` asks that same model.
 *
 * @category layers
 */
export const catalogMemoryWith = (
  options: CatalogMemoryOptions
): Layer.Layer<CatalogPorts | CatalogMemoryRef | LegacyMemory> =>
  Layer.mergeAll(
    ImportStoreMemory,
    legacyMemory,
    ItemStoreMemory,
    SuggestionStoreMemory,
    AssistantLogMemory,
    ViewReaderViaAnswerer.pipe(Layer.provideMerge(options.answerer)),
    ModelAllowance.memory(options.calls)
  ).pipe(Layer.provideMerge(CatalogMemoryRef.layer))

/**
 * Every port of the catalog in memory, `offline`: no model and the day's 40 calls.
 *
 * @category layers
 */
export const catalogMemory: Layer.Layer<CatalogPorts | CatalogMemoryRef | LegacyMemory> = catalogMemoryWith(offline)
