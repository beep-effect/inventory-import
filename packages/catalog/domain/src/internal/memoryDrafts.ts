/**
 * The import store in memory, its drafts: an import being reviewed and its stored decisions. Its package's
 * own: `ImportStoreMemory` in `Catalog.memory.ts` is built from it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { MemDecision, MemDraft } from "../CatalogRows.memory.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { Draft } from "../Import/values/Draft.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { ImportListQuery } from "../Import/values/ImportListQuery.value.ts"
import { OpenDraft } from "../Import/values/OpenDraft.value.ts"
import { SavedDecisionRow, StoredDecisions } from "../Import/values/StoredDecisions.value.ts"
import { rowsJsonOf, tableJsonOf } from "../Staging/TableJson.rules.ts"
import type { TwinParts } from "./memoryState.ts"
import { ChoicesJson, createdRowsOf, sameDraft } from "./memoryState.ts"

/**
 * Build the in-memory operations that read review drafts.
 *
 * @category constructors
 */
export const memoryDrafts = ({
  ref
}: Pick<TwinParts, "ref">): Pick<
  ImportStoreShape,
  "find" | "listOpen" | "decisions" | "choices" | "table" | "tableJson"
> => {
  const find: ImportStoreShape["find"] = dual(2, (self: string, organizationId: OrganizationId) => {
    const perform: {
      (id: string): (organizationId: OrganizationId) => Effect.Effect<O.Option<Draft>>
      (organizationId: OrganizationId, id: string): Effect.Effect<O.Option<Draft>>
    } = dual(
      2,
      Effect.fnUntraced(function* (organizationId: OrganizationId, id: string): Effect.fn.Return<O.Option<Draft>> {
        const state = yield* Ref.get(ref)
        return O.map(A.findFirst(state.drafts, sameDraft(organizationId, id)), (entry) => entry.draft)
      })
    )
    return perform(organizationId, self)
  })
  const listOpen: ImportStoreShape["listOpen"] = Effect.fn("ImportStore.listOpen")(function* ({
    organizationId,
    limit
  }: ImportListQuery): Effect.fn.Return<{ readonly drafts: ReadonlyArray<OpenDraft>; readonly total: number }> {
    const state = yield* Ref.get(ref)
    const open = A.reverse(
      A.sort(
        A.filter(
          state.drafts,
          (entry) =>
            entry.organizationId === organizationId &&
            entry.draft.modelStaged &&
            DraftStatus.is.Open(entry.draft.status)
        ),
        Order.mapInput(DateTime.Order, (entry: MemDraft) => entry.draft.createdAt)
      )
    )
    const drafts = A.map(A.take(open, limit), ({ draft }) =>
      OpenDraft.make({
        draft,
        itemsStored: A.isReadonlyArrayNonEmpty(createdRowsOf(state, organizationId, draft.id))
      })
    )
    return { drafts, total: open.length }
  })
  const decisions: ImportStoreShape["decisions"] = dual(2, (self: string, organizationId: OrganizationId) => {
    const perform: {
      (importId: string): (organizationId: OrganizationId) => Effect.Effect<StoredDecisions>
      (organizationId: OrganizationId, importId: string): Effect.Effect<StoredDecisions>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        organizationId: OrganizationId,
        importId: string
      ): Effect.fn.Return<StoredDecisions> {
        const state = yield* Ref.get(ref)
        const found = A.findFirst(state.drafts, sameDraft(organizationId, importId))
        const stored = O.match(found, {
          onNone: A.empty<MemDecision>,
          onSome: (entry) => entry.decisions
        })
        return StoredDecisions.fromRows({
          rows: A.map(stored, (entry) =>
            SavedDecisionRow.make(Struct.pick(entry, ["rowId", "decision", "author", "authorId"]))
          )
        })
      })
    )
    return perform(organizationId, self)
  })
  const choices: ImportStoreShape["choices"] = Effect.fnUntraced(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<MappingChoice>, S.SchemaError> {
    return yield* ChoicesJson.decodeEffect(draft.choicesJson)
  }, ownValue("ImportStore.choices: the draft's choices did not decode"))
  const table: ImportStoreShape["table"] = dual(2, (self: Draft, organizationId: OrganizationId) => {
    const perform: {
      (draft: Draft): (organizationId: OrganizationId) => Effect.Effect<StagedTable, StorageUnavailable>
      (organizationId: OrganizationId, draft: Draft): Effect.Effect<StagedTable, StorageUnavailable>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        organizationId: OrganizationId,
        draft: Draft
      ): Effect.fn.Return<StagedTable, StorageUnavailable> {
        const state = yield* Ref.get(ref)
        const head = yield* Draft.stagedHead(draft).pipe(
          ownValue("ImportStore.table: the draft's staged head did not decode")
        )
        const stored = A.findFirst(state.drafts, sameDraft(organizationId, draft.id))
        // Removed after the draft was read: a read that did not go through, never an empty file.
        if (O.isNone(stored)) return yield* StorageUnavailable.make({ during: "Read" })
        return StagedTable.make(Struct.assign(head, { rows: stored.value.rows }))
      })
    )
    return perform(organizationId, self)
  })
  const writtenAsJson = Effect.fnUntraced(function* ({
    draft,
    rows
  }: {
    readonly draft: Draft
    readonly rows: StagedTable["rows"]
  }): Effect.fn.Return<ReadonlyArray<Uint8Array>, S.SchemaError> {
    const head = yield* Draft.stagedHead(draft)
    const range = yield* rowsJsonOf(rows)
    return yield* tableJsonOf({ head, ranges: [range] })
  }, ownValue("ImportStore.tableJson: the draft's file could not be written as JSON"))
  const tableJson: ImportStoreShape["tableJson"] = dual(2, (self: Draft, organizationId: OrganizationId) =>
    Effect.flatMap(table(self, organizationId), ({ rows }) => writtenAsJson({ draft: self, rows }))
  )
  return { find, listOpen, decisions, choices, table, tableJson }
}
