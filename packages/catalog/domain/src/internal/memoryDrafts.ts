/**
 * The import store in memory, its drafts: an import being reviewed, its stored decisions, and its reopening
 * and removal. Its package's own: `ImportStoreMemory` in `Catalog.memory.ts` is built from it.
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
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"

import type { CatalogState } from "../Catalog.memory.ts"
import type { MemDecision, MemDraft } from "../CatalogRows.memory.ts"
import { removedLine, reopenedLine } from "../Draft/ImportActivity.rules.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { Draft } from "../Import/values/Draft.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { ImportListQuery } from "../Import/values/ImportListQuery.value.ts"
import { SavedDecisionRow, StoredDecisions } from "../Import/values/StoredDecisions.value.ts"
import type { TwinParts } from "./memoryState.ts"
import { ChoicesJson, inForce, isOpen, line, mapDraft, sameDraft } from "./memoryState.ts"

/**
 * Build the in-memory operations that read and write review drafts.
 *
 * @category constructors
 */
export const memoryDrafts = ({
  ref,
  random
}: TwinParts): Pick<
  ImportStoreShape,
  "find" | "listOpen" | "remove" | "decisions" | "choices" | "reopen" | "table"
> => {
  const reopenBy: {
    (draft: Draft, audit: boolean): (actor: Member) => Effect.Effect<void>
    (actor: Member, draft: Draft, audit: boolean): Effect.Effect<void>
  } = dual(
    3,
    Effect.fnUntraced(function* (actor: Member, draft: Draft, audit: boolean): Effect.fn.Return<void> {
      const id = yield* random.uuidV4()
      const at = yield* DateTime.now
      yield* Ref.update(ref, (state) => {
        const org = actor.organizationId
        const found = A.findFirst(state.drafts, sameDraft(org, draft.id))
        if (O.isNone(found) || DraftStatus.is.Open(found.value.draft.status)) return state
        const next = mapDraft(state, org, draft.id, (entry) =>
          Struct.assign(entry, {
            draft: Struct.assign(entry.draft, { status: "Open", revision: entry.draft.revision + 1 } as const)
          })
        )
        if (!audit) return next
        return Struct.assign(next, {
          activity: A.append(
            next.activity,
            line({
              id,
              organizationId: org,
              actorId: actor.id,
              actorName: actor.name,
              ...reopenedLine({ fileName: draft.fileName, takenBack: DraftStatus.is.TakenBack(draft.status) }),
              at
            })
          )
        })
      })
    })
  )

  const removeBy: {
    (draft: Draft): (actor: Member) => Effect.Effect<boolean>
    (actor: Member, draft: Draft): Effect.Effect<boolean>
  } = dual(
    2,
    Effect.fnUntraced(function* (actor: Member, draft: Draft): Effect.fn.Return<boolean> {
      const id = yield* random.uuidV4()
      const at = yield* DateTime.now
      return yield* Ref.modify(ref, (state): readonly [boolean, CatalogState] => {
        const org = actor.organizationId
        const of = (entry: { readonly organizationId: OrganizationId; readonly importId: ImportId }): boolean =>
          entry.organizationId === org && entry.importId === draft.id
        // An import may be removed while it is open and has no item in force, and no replace in force either.
        const removable =
          isOpen(state, org, draft.id) &&
          !A.some(state.items, of) &&
          !A.some(
            state.replaced,
            (copy) => of(copy) && A.some(state.confirms, (confirm) => confirm.id === copy.confirm && inForce(confirm))
          )
        if (!removable) return [false, state]
        return [
          true,
          Struct.assign(state, {
            drafts: A.filter(state.drafts, (entry) => !sameDraft(org, draft.id)(entry)),
            suggestions: A.filter(state.suggestions, (entry) => !of(entry)),
            changes: A.filter(state.changes, (entry) => !of(entry)),
            outcomes: A.filter(state.outcomes, (entry) => !of(entry)),
            replaced: A.filter(state.replaced, (entry) => !of(entry)),
            confirms: A.filter(state.confirms, (entry) => !of(entry)),
            activity: A.append(
              state.activity,
              line({
                id,
                organizationId: org,
                actorId: actor.id,
                actorName: actor.name,
                ...removedLine({
                  fileName: draft.fileName,
                  rowCount: draft.rowCount,
                  imported: O.isSome(draft.confirmed)
                }),
                at
              })
            )
          })
        ]
      })
    })
  )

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
  }: ImportListQuery): Effect.fn.Return<{ readonly drafts: ReadonlyArray<Draft>; readonly total: number }> {
    const state = yield* Ref.get(ref)
    const open = A.reverse(
      A.sort(
        A.filter(
          state.drafts,
          (entry) => entry.organizationId === organizationId && DraftStatus.is.Open(entry.draft.status)
        ),
        Order.mapInput(DateTime.Order, (entry: MemDraft) => entry.draft.createdAt)
      )
    )
    return { drafts: A.map(A.take(open, limit), (entry) => entry.draft), total: open.length }
  })
  const remove: ImportStoreShape["remove"] = dual(2, (self: Draft, actor: Member) => removeBy(actor, self))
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
            SavedDecisionRow.make({
              ...Struct.pick(entry, ["rowId", "decision", "author", "authorId", "savedAt", "lastSavedOn"]),
              lastSavedBy: O.some(entry.lastSavedBy)
            })
          ),
          saves: O.map(found, (entry) => entry.saves)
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
  const reopen: ImportStoreShape["reopen"] = dual(
    3,
    (self: Draft, actor: Member, options: { readonly audit: boolean }) => reopenBy(actor, self, options.audit)
  )
  const table: ImportStoreShape["table"] = dual(2, (self: Draft, organizationId: OrganizationId) => {
    const perform: {
      (draft: Draft): (organizationId: OrganizationId) => Effect.Effect<StagedTable>
      (organizationId: OrganizationId, draft: Draft): Effect.Effect<StagedTable>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        organizationId: OrganizationId,
        draft: Draft
      ): Effect.fn.Return<StagedTable, S.SchemaError> {
        const state = yield* Ref.get(ref)
        const head = yield* Draft.stagedHead(draft)
        const table: StagedTable = StagedTable.make(
          Struct.assign(head, {
            rows: O.match(A.findFirst(state.drafts, sameDraft(organizationId, draft.id)), {
              onNone: A.empty,
              onSome: (entry) => entry.rows
            })
          })
        )
        return table
      }, ownValue("ImportStore.table: the draft's staged head did not decode"))
    )
    return perform(organizationId, self)
  })
  return { find, listOpen, remove, decisions, choices, reopen, table }
}
