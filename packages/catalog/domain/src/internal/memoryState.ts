/**
 * What the twins and their steps read of the catalog's state in memory: a draft by its id, a confirm in force, an
 * audit line. Its package's own: `Catalog.memory.ts` and the parts of its import store use them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Activity } from "@inventory/kernel/Activity"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import type { CatalogState } from "../Catalog.memory.ts"
import type { MemConfirm, MemDraft } from "../CatalogRows.memory.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import { $I } from "./identity.ts"

/**
 * What each part of the import store in memory is built on: the state the twins share, and where an id comes from.
 *
 * @category models
 */
export type TwinParts = {
  readonly ref: Ref.Ref<CatalogState>
  readonly random: SecureRandom.SecureRandom["Service"]
}

/**
 * Saved mapping choices, stored as JSON text.
 *
 * @see {@link ChoicesJson.Encoded} for the choices json supplied as a string
 * @category models
 */
export const ChoicesJson = MappingChoice.Collection.FromJson.pipe(
  $I.annotate("ChoicesJson", { description: "Saved mapping choices, stored as JSON text." })
)
export type ChoicesJson = typeof ChoicesJson.Type
export declare namespace ChoicesJson {
  /**
   * The `ChoicesJson` shape as it is encoded.
   *
   * @see {@link ChoicesJson} for the schema that checks the choices json supplied as a string
   * @category models
   */
  export type Encoded = string
}
/**
 * Write the confirm activity line from the file name and counts.
 *
 * @category constructors
 */
export const line = (input: {
  readonly id: string
  readonly organizationId: OrganizationId
  readonly actorId: MemberId
  readonly actorName: Member["name"]
  readonly action: string
  readonly detail: string
  readonly at: DateTime.Utc
}): Activity =>
  Activity.make({
    id: ActivityId.make(input.id),
    organizationId: input.organizationId,
    actorId: input.actorId,
    actorName: input.actorName,
    action: input.action,
    detail: input.detail,
    agent: O.none(),
    createdAt: input.at
  })

/**
 * Check whether this in-memory confirm still stands.
 *
 * @category predicates
 */
export const inForce = (confirm: MemConfirm): boolean => O.isNone(confirm.takeBack)

/**
 * Check a draft against both its organization and import id.
 *
 * **Example** (Finding an import only in its own organization)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as Ref from "effect/Ref"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { CatalogMemoryRef, CatalogState, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
 * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
 * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
 * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
 * import { OrganizationId } from "@inventory/kernel/Ids"
 *
 * const organizationId = OrganizationId.make("org-1")
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const draft = Draft.make({
 *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
 *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
 *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
 * })
 * const after = Effect.gen(function* () {
 *   const store = yield* ImportStore
 *   const memory = yield* CatalogMemoryRef
 *   const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
 *   yield* Ref.set(memory, CatalogState.make({ drafts: [entry] }))
 *   const owned = yield* store.find(importId, organizationId)
 *   const elsewhere = yield* store.find(importId, OrganizationId.make("org-2"))
 *   return [O.isSome(owned), O.isSome(elsewhere)]
 * }).pipe(Effect.provide(catalogMemory), Effect.runSync)
 *
 * after // => [true, false]
 * ```
 *
 * @category predicates
 */
export const sameDraft: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Check both the import id and its organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { sameDraft } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const after = sameDraft(importId)(OrganizationId.make("org-2"))
   *
   * after(entry) // => false
   * ```
   */
  (id: string): (organizationId: OrganizationId) => (entry: MemDraft) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Check both the import id and its organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { sameDraft } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const after = sameDraft(OrganizationId.make("org-2"), importId)
   *
   * after(entry) // => false
   * ```
   */
  (organizationId: OrganizationId, id: string): (entry: MemDraft) => boolean
} = dual(
  2,
  (organizationId: OrganizationId, id: string) => (entry: MemDraft) =>
    entry.organizationId === organizationId && entry.draft.id === id
)

/**
 * Update the draft with the matching organization and import id.
 *
 * **Example** (Advance the revision of one organization's draft)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
 * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
 * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
 * import { OrganizationId } from "@inventory/kernel/Ids"
 * import { mapDraft } from "./memoryState.ts"
 *
 * const organizationId = OrganizationId.make("org-1")
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const draft = Draft.make({
 *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
 *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
 *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
 * })
 * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
 * const state = CatalogState.make({ drafts: [entry] })
 * const after = mapDraft(state, organizationId, importId, (held) => ({
 *   ...held,
 *   draft: { ...held.draft, revision: held.draft.revision + 1 }
 * }))
 *
 * after.drafts[0]?.draft.revision // => 1
 * ```
 *
 * @category combinators
 */
export const mapDraft: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Change only the draft in the named organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { mapDraft } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const state = CatalogState.make({ drafts: [entry] })
   * const after = mapDraft(organizationId, importId, (held) => ({ ...held, saves: 1 }))(state)
   *
   * after.drafts[0]?.saves // => 1
   * ```
   */
  (
    organizationId: OrganizationId,
    id: string,
    change: (entry: MemDraft) => MemDraft
  ): (state: CatalogState) => CatalogState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Change only the draft in the named organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { mapDraft } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const state = CatalogState.make({ drafts: [entry] })
   * const after = mapDraft(state, organizationId, importId, (held) => ({ ...held, saves: 1 }))
   *
   * after.drafts[0]?.saves // => 1
   * ```
   */
  (state: CatalogState, organizationId: OrganizationId, id: string, change: (entry: MemDraft) => MemDraft): CatalogState
} = dual(
  4,
  (
    state: CatalogState,
    organizationId: OrganizationId,
    id: string,
    change: (entry: MemDraft) => MemDraft
  ): CatalogState =>
    Struct.assign(state, {
      drafts: A.map(state.drafts, (entry) => (sameDraft(organizationId, id)(entry) ? change(entry) : entry))
    })
)

/**
 * Check whether the organization's import is open for review.
 *
 * **Example** (Removing an open draft with no items in force)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 * import * as Ref from "effect/Ref"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { CatalogMemoryRef, CatalogState, catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
 * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
 * import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
 * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
 * import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
 * import { Member } from "@inventory/kernel/Member"
 *
 * const organizationId = OrganizationId.make("org-1")
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const draft = Draft.make({
 *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
 *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
 *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
 * })
 * const after = Effect.gen(function* () {
 *   const store = yield* ImportStore
 *   const memory = yield* CatalogMemoryRef
 *   const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
 *   yield* Ref.set(memory, CatalogState.make({ drafts: [entry] }))
 *   const actor = Member.make({
 *     id: MemberId.make("ana"), organizationId, organizationName: "Workshop", name: "Ana", role: "editor"
 *   })
 *   return yield* store.remove(draft, actor)
 * }).pipe(Effect.provide(catalogMemory), Effect.runSync)
 *
 * after // => true
 * ```
 *
 * @category predicates
 */
export const isOpen: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Find the staged review under its organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { isOpen } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const state = CatalogState.make({ drafts: [entry] })
   * const after = isOpen(organizationId, importId)(state)
   *
   * after // => true
   * ```
   */
  (organizationId: OrganizationId, id: string): (state: CatalogState) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Find the staged review under its organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { isOpen } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const state = CatalogState.make({ drafts: [entry] })
   * const after = isOpen(state, organizationId, importId)
   *
   * after // => true
   * ```
   */
  (state: CatalogState, organizationId: OrganizationId, id: string): boolean
} = dual(3, (state: CatalogState, organizationId: OrganizationId, id: string): boolean =>
  A.some(state.drafts, (entry) => sameDraft(organizationId, id)(entry) && DraftStatus.is.Open(entry.draft.status))
)

/** What `readNow` answers: the three lists a judgement's read is checked against. */
type ReadNow = {
  readonly items: ReadonlyArray<StoredItem>
  readonly created: ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>
  readonly suggestions: ReadonlyArray<Suggestion["id"]>
}

// What a judgement's read is checked against now: the organization's items, and the import's created rows and its
// suggestions, as `createdRows` and the suggestion store's `list` read them.
/**
 * The rows of the file an import's confirm created an item for, by their place in the file.
 *
 * @category getters
 */
export const createdRowsOf: {
  /**
   * Data-last: the organization and the import first, for a pipe.
   *
   * **Example** (Finding no created rows for another organization)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemOutcome } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { createdRowsOf } from "./memoryState.ts"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const row = { organizationId, importId, part: 0, name: "Bolt", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) }
   * const state = CatalogState.make({
   *   outcomes: [
   *     MemOutcome.make({ ...row, rowNumber: 2, sku: "BOLT-01", outcome: "Created" }),
   *     MemOutcome.make({ ...row, rowNumber: 3, sku: "BOLT-02", outcome: "Already" })
   *   ]
   * })
   *
   * pipe(state, createdRowsOf(OrganizationId.make("org-2"), importId))
   * // => []
   * ```
   */
  (
    organizationId: OrganizationId,
    importId: string
  ): (state: CatalogState) => ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>
  /**
   * Data-first: the state, then the organization and the import.
   *
   * **Example** (Listing the rows a confirm created an item for)
   *
   * ```ts
   * import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemOutcome } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { createdRowsOf } from "./memoryState.ts"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const row = { organizationId, importId, part: 0, name: "Bolt", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) }
   * const state = CatalogState.make({
   *   outcomes: [
   *     MemOutcome.make({ ...row, rowNumber: 2, sku: "BOLT-01", outcome: "Created" }),
   *     MemOutcome.make({ ...row, rowNumber: 3, sku: "BOLT-02", outcome: "Already" })
   *   ]
   * })
   *
   * createdRowsOf(state, organizationId, importId)
   * // => [{ rowNumber: 2, part: 0 }]
   * ```
   */
  (
    state: CatalogState,
    organizationId: OrganizationId,
    importId: string
  ): ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>
} = dual(3, (state: CatalogState, organizationId: OrganizationId, importId: string) =>
  A.map(
    A.filter(
      state.outcomes,
      (row) => row.organizationId === organizationId && row.importId === importId && OutcomeKind.is.Created(row.outcome)
    ),
    (row) => ({ rowNumber: row.rowNumber, part: row.part })
  )
)

/**
 * Read the organization's stored items and the import's created rows and suggestions.
 *
 * **Example** (An empty read still agrees with a draft that has no linked items)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 *
 * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
 * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
 * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
 * import { stillAsRead } from "@inventory/catalog-domain/Import/Rematch.rules"
 * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
 * import { ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
 * import { OrganizationId } from "@inventory/kernel/Ids"
 * import { readNow } from "./memoryState.ts"
 *
 * const organizationId = OrganizationId.make("org-1")
 * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
 * const draft = Draft.make({
 *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
 *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
 *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
 * })
 * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
 * const state = CatalogState.make({ drafts: [entry] })
 * const read = ItemsAsRead.cases.Performed.make({ keys: [], items: [], created: [], suggestions: [] })
 * const after = stillAsRead(read)(readNow(state, organizationId, importId))
 *
 * after // => true
 * ```
 *
 * @category getters
 */
export const readNow: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read the comparison inputs before a draft has linked items)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { readNow } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const state = CatalogState.make({ drafts: [entry] })
   * const after = readNow(organizationId, importId)(state)
   *
   * after.items // => []
   * after.created // => []
   * after.suggestions // => []
   * ```
   */
  (organizationId: OrganizationId, importId: string): (state: CatalogState) => ReadNow
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the comparison inputs before a draft has linked items)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as DateTime from "effect/DateTime"
   * import { OrganizationId } from "@inventory/kernel/Ids"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { CatalogState } from "@inventory/catalog-domain/Catalog.memory"
   * import { MemDraft } from "@inventory/catalog-domain/CatalogRows.memory"
   * import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
   * import { readNow } from "./memoryState.ts"
   *
   * const organizationId = OrganizationId.make("org-1")
   * const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55")
   * const draft = Draft.make({
   *   id: importId, fileName: "bolts.csv", head: O.none(), rowCount: 0, status: "Open", actorName: "Ana",
   *   createdAt: DateTime.makeUnsafe(0), confirmed: O.none(), revision: 0, needsAtStart: 0,
   *   choicesJson: "[]", moves: [], takenBack: [], takenBackFrom: 0
   * })
   * const entry = MemDraft.make({ organizationId, draft, rows: [], decisions: [], saves: 0 })
   * const state = CatalogState.make({ drafts: [entry] })
   * const after = readNow(state, organizationId, importId)
   *
   * after.items // => []
   * after.created // => []
   * after.suggestions // => []
   * ```
   */
  (state: CatalogState, organizationId: OrganizationId, importId: string): ReadNow
} = dual(3, (state: CatalogState, organizationId: OrganizationId, importId: string) => ({
  items: A.map(
    A.filter(state.items, (entry) => entry.organizationId === organizationId),
    (entry) => entry.item
  ),
  created: createdRowsOf(state, organizationId, importId),
  suggestions: A.map(
    A.filter(state.suggestions, (entry) => entry.organizationId === organizationId && entry.importId === importId),
    (entry) => entry.suggestion.id
  )
}))
