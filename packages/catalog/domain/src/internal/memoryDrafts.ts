/**
 * The import store in memory, its drafts: an import being reviewed, its decisions, and its reopening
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
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import type { CatalogState } from "../Catalog.memory.ts"
import type { MemDecision, MemDraft } from "../CatalogRows.memory.ts"
import { removedLine, reopenedLine } from "../Draft/ImportActivity.rules.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { ComparedAt } from "../Import/ImportStore.port.ts"
import { stillAsRead } from "../Import/Rematch.rules.ts"
import { Decided } from "../Import/values/Decided.value.ts"
import { Draft } from "../Import/values/Draft.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { ImportListQuery } from "../Import/values/ImportListQuery.value.ts"
import type { ItemsAsRead } from "../Import/values/ItemsAsRead.value.ts"
import { SavedDecisionRow, StoredDecisions } from "../Import/values/StoredDecisions.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import type { TwinParts } from "./memoryState.ts"
import { ChoicesJson, inForce, isOpen, line, mapDraft, readNow, sameDraft } from "./memoryState.ts"
import { withSaved } from "./memorySteps.ts"
import { ownValue } from "./ownValue.ts"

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
  "find" | "listOpen" | "remove" | "decisions" | "decide" | "choices" | "reopen" | "table"
> => {
  const decideBy: {
    (
      draft: Draft,
      delta: DecisionDelta,
      read: ItemsAsRead,
      expected: O.Option<ComparedAt>
    ): (actor: Member) => Effect.Effect<Decided>
    (
      actor: Member,
      draft: Draft,
      delta: DecisionDelta,
      read: ItemsAsRead,
      expected: O.Option<ComparedAt>
    ): Effect.Effect<Decided>
  } = dual(
    5,
    Effect.fnUntraced(function* (
      actor: Member,
      draft: Draft,
      delta: DecisionDelta,
      read: ItemsAsRead,
      expected: O.Option<ComparedAt>
    ): Effect.fn.Return<Decided, S.SchemaError> {
      const sets = yield* Effect.forEach(
        R.toEntries(delta.set),
        ([rowId, decision]) => Effect.map(S.encodeEffect(FlagsText)(decision), (json) => ({ rowId, json, decision })),
        { concurrency: 1 }
      )
      return yield* Ref.modify(ref, (state): readonly [Decided, CatalogState] => {
        const org = actor.organizationId
        const found = A.findFirst(state.drafts, sameDraft(org, draft.id))
        if (O.isNone(found) || !DraftStatus.is.Open(found.value.draft.status))
          return [Decided.cases.Closed.make({}), state]
        // Checked against other choices than the draft has now: a match came between, and nothing is saved.
        if (found.value.draft.choicesJson !== draft.choicesJson) return [Decided.cases.Rematched.make({}), state]
        // Its rows that waited were compared at another revision than the draft is at, or another save has named a row
        // since (one that changed nothing moves no revision): nothing is saved.
        const now = ComparedAt.make({ revision: found.value.draft.revision, saves: found.value.saves })
        if (O.exists(expected, (at) => at.revision !== now.revision || at.saves !== now.saves)) {
          return [Decided.cases.Moved.make({}), state]
        }
        // Judged against stored items, created rows or suggestions that changed since (a Replace or Keep-stored across a
        // re-match): nothing is saved.
        if (!stillAsRead(read)(readNow(state, org, draft.id))) return [Decided.cases.ItemsChanged.make({}), state]
        const stored = found.value
        const differs = A.some(
          sets,
          (set) => !A.some(stored.decisions, (old) => old.rowId === set.rowId && old.json === set.json)
        )
        const clears = A.some(stored.decisions, (old) => A.contains(delta.clear, old.rowId))
        const revision = stored.draft.revision + (differs || clears ? 1 : 0)
        const decisions = withSaved(stored.decisions, {
          sets,
          clear: delta.clear,
          author: actor.name,
          authorId: actor.id,
          savedAt: revision,
          savedOn: stored.draft.revision
        })
        const named = sets.length + delta.clear.length > 0
        return [
          Decided.cases.Saved.make({ revision, changed: differs || clears }),
          mapDraft(state, org, draft.id, (entry) => ({
            ...entry,
            decisions,
            saves: entry.saves + (named ? 1 : 0),
            draft: { ...entry.draft, revision }
          }))
        ]
      })
    }, ownValue("ImportStore.decide: a decision's flags did not encode"))
  )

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
        const next = mapDraft(state, org, draft.id, (entry) => ({
          ...entry,
          draft: { ...entry.draft, status: "Open", revision: entry.draft.revision + 1 }
        }))
        if (!audit) return next
        return {
          ...next,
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
        }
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
          {
            ...state,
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
          }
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
  const decide: ImportStoreShape["decide"] = dual(
    5,
    (self: Draft, actor: Member, delta: DecisionDelta, read: ItemsAsRead, expected: O.Option<ComparedAt>) =>
      decideBy(actor, self, delta, read, expected)
  )
  const choices: ImportStoreShape["choices"] = Effect.fnUntraced(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<MappingChoice>, S.SchemaError> {
    return yield* S.decodeEffect(ChoicesJson)(draft.choicesJson)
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
        const table: StagedTable = StagedTable.make({
          ...head,
          rows: O.match(A.findFirst(state.drafts, sameDraft(organizationId, draft.id)), {
            onNone: A.empty,
            onSome: (entry) => entry.rows
          })
        })
        return table
      }, ownValue("ImportStore.table: the draft's staged head did not decode"))
    )
    return perform(organizationId, self)
  })
  return { find, listOpen, remove, decisions, decide, choices, reopen, table }
}
