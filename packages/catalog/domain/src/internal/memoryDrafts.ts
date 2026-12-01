/**
 * The import store in memory, its drafts: an import being reviewed, its decisions, its matches, and its reopening
 * and removal. Its package's own: `ImportStoreMemory` in `Catalog.memory.ts` is built from it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"

import type { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import type { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CatalogState } from "../Catalog.memory.ts"
import { removedLine, reopenedLine } from "../Draft/ImportActivity.rules.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { ComparedAt, draftTries } from "../Import/ImportStore.port.ts"
import type { CompareAtMatch } from "../Import/Rematch.rules.ts"
import {
  planMatch,
  sameColumn,
  stillAsRead,
  takenBackOfMatch,
  takenBackWords,
  withTakeBacks
} from "../Import/Rematch.rules.ts"
import type { ChoicesSaved } from "../Import/values/ChoicesSaved.value.ts"
import type { Decided } from "../Import/values/Decided.value.ts"
import {
  decisionsClosed,
  decisionsItemsChanged,
  decisionsMoved,
  decisionsRematched,
  decisionsSaved
} from "../Import/values/Decided.value.ts"
import type { Draft } from "../Import/values/Draft.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { ImportListQuery } from "../Import/values/ImportListQuery.value.ts"
import type { ItemsAsRead } from "../Import/values/ItemsAsRead.value.ts"
import { StoredDecisions } from "../Import/values/StoredDecisions.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import type { MemDecision, MemDraft } from "./memoryRows.ts"
import type { TwinParts } from "./memoryState.ts"
import {
  ChoicesJson,
  MovesJson,
  TakenBackJson,
  inForce,
  isOpen,
  line,
  mapDraft,
  readNow,
  sameDraft
} from "./memoryState.ts"
import { withSaved } from "./memorySteps.ts"
import { ownValue } from "./ownValue.ts"

export const memoryDrafts = ({
  ref,
  random
}: TwinParts): Pick<
  ImportStoreShape,
  | "find"
  | "listOpen"
  | "remove"
  | "decisions"
  | "decide"
  | "choices"
  | "moves"
  | "takenBack"
  | "matchColumn"
  | "reopen"
  | "table"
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
        if (O.isNone(found) || !DraftStatus.is.open(found.value.draft.status)) return [decisionsClosed, state]
        // Checked against other choices than the draft has now: a match came between, and nothing is saved.
        if (found.value.draft.choicesJson !== draft.choicesJson) return [decisionsRematched, state]
        // Its rows that waited were compared at another revision than the draft is at, or another save has named a row
        // since (one that changed nothing moves no revision): nothing is saved.
        const now = ComparedAt.make(
          { revision: found.value.draft.revision, saves: found.value.saves },
          { disableChecks: true }
        )
        if (O.exists(expected, (at) => at.revision !== now.revision || at.saves !== now.saves)) {
          return [decisionsMoved, state]
        }
        // Judged against stored items, created rows or suggestions that changed since (a Replace or Keep-stored across a
        // re-match): nothing is saved.
        if (!stillAsRead(read)(readNow(state, org, draft.id))) return [decisionsItemsChanged, state]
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
          decisionsSaved({ revision, changed: differs || clears }),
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

  // One match, as the store's one batch: worked out from the state as it is read (`planMatch`, the same plan the D1
  // store writes), and written only if that state is still the one in place (otherwise worked out again), so
  // nothing falls between its parts.
  const matchColumnBy: {
    (
      draft: Draft,
      choice: { readonly field: Field; readonly column: O.Option<number> },
      detail: string,
      compare: CompareAtMatch
    ): (actor: Member) => Effect.Effect<ChoicesSaved>
    (
      actor: Member,
      draft: Draft,
      choice: { readonly field: Field; readonly column: O.Option<number> },
      detail: string,
      compare: CompareAtMatch
    ): Effect.Effect<ChoicesSaved, StorageUnavailable>
  } = dual(
    5,
    Effect.fnUntraced(
      function* (
        actor: Member,
        draft: Draft,
        choice: { readonly field: Field; readonly column: O.Option<number> },
        detail: string,
        compare: CompareAtMatch
      ): Effect.fn.Return<ChoicesSaved, S.SchemaError | StorageUnavailable> {
        const id = yield* random.uuidV4()
        const at = yield* DateTime.now
        const org = actor.organizationId
        const attempt = Effect.gen(function* () {
          const state = yield* Ref.get(ref)
          const found = A.findFirst(state.drafts, sameDraft(org, draft.id))
          if (O.isNone(found) || !DraftStatus.is.open(found.value.draft.status)) return O.some<ChoicesSaved>("closed")
          const entry = found.value
          const before = yield* S.decodeEffect(ChoicesJson)(entry.draft.choicesJson)
          // Choices that are already so are not a change: no audit line and no new revision.
          if (A.some(before, (old) => old.field === choice.field && sameColumn(old.column, choice.column))) {
            return O.some<ChoicesSaved>("same")
          }
          const head = yield* S.decodeEffect(StagedHeadJson)(entry.draft.headJson)
          const moves = yield* S.decodeEffect(MovesJson)(entry.draft.movesJson)
          const plan = yield* planMatch({
            head,
            choices: before,
            moves,
            decisions: R.fromEntries(A.map(entry.decisions, (old) => [old.rowId, old.decision] as const)),
            savedAt: R.fromEntries(A.map(entry.decisions, (old) => [old.rowId, old.savedAt] as const)),
            choice,
            revision: entry.draft.revision,
            compare
          })
          const choicesJson = yield* S.encodeEffect(ChoicesJson)(plan.choices)
          const movesJson = yield* S.encodeEffect(MovesJson)(plan.moves)
          const takenBack = takenBackOfMatch({
            revision: plan.at,
            by: actor.name,
            matched: choice.field,
            reads: plan.reads,
            savedAt: R.fromEntries(A.map(entry.decisions, (old) => [old.rowId, old.savedAt] as const)),
            notApplied: plan.notApplied
          })
          const kept = yield* S.decodeEffect(TakenBackJson)(entry.draft.takenBackJson)
          const takenBackJson = yield* S.encodeEffect(TakenBackJson)(withTakeBacks({ kept, added: takenBack }))
          // Every stored decision the match takes back, whoever made it; who made it stays.
          const decisions = yield* Effect.forEach(
            entry.decisions,
            (old) =>
              O.match(R.get(plan.rewrites, old.rowId), {
                onNone: () => Effect.succeed(old),
                onSome: (decision) =>
                  Effect.map(S.encodeEffect(FlagsText)(decision), (encoded) => ({ ...old, json: encoded, decision }))
              }),
            { concurrency: 1 }
          )
          return yield* Ref.modify(ref, (now): readonly [O.Option<ChoicesSaved>, CatalogState] => {
            if (now !== state) return [O.none(), now]
            const next = mapDraft(now, org, draft.id, (held) => ({
              ...held,
              decisions,
              draft: { ...held.draft, choicesJson, movesJson, takenBackJson, revision: plan.at }
            }))
            return [
              O.some("saved"),
              {
                ...next,
                activity: A.append(
                  next.activity,
                  line({
                    id,
                    organizationId: org,
                    actorId: actor.id,
                    actorName: actor.name,
                    action: "Matched a column",
                    detail: `${detail}${takenBackWords(takenBack)}`,
                    at
                  })
                )
              }
            ]
          })
        })
        // As the D1 store: a try overtaken by any change (a save, a match, an item) is worked out again, at most
        // `draftTries` times, then answered as busy with nothing written.
        const done = yield* Effect.repeat(attempt, { until: O.isSome, times: draftTries - 1 })
        return O.match(done, { onNone: (): ChoicesSaved => "busy", onSome: identity })
      },
      Effect.catchTag("SchemaError", () =>
        Effect.die(
          Invariant.make({
            message: "ImportStore.matchColumn: the draft's own choices, moves or take-backs did not decode or encode"
          })
        )
      )
    )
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
        if (O.isNone(found) || DraftStatus.is.open(found.value.draft.status)) return state
        const next = mapDraft(state, org, draft.id, (entry) => ({
          ...entry,
          draft: { ...entry.draft, status: "open", revision: entry.draft.revision + 1 }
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
              ...reopenedLine({ fileName: draft.fileName, takenBack: DraftStatus.is.takenBack(draft.status) }),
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
                  imported: O.isSome(draft.importedAt)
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
          (entry) => entry.organizationId === organizationId && DraftStatus.is.open(entry.draft.status)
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
        return StoredDecisions.make({
          decisions: R.fromEntries(A.map(stored, (entry) => [entry.rowId, entry.decision] as const)),
          authors: R.fromEntries(A.map(stored, (entry) => [entry.rowId, entry.author] as const)),
          deciders: R.fromEntries(A.map(stored, (entry) => [entry.rowId, entry.authorId] as const)),
          savedAt: R.fromEntries(A.map(stored, (entry) => [entry.rowId, entry.savedAt] as const)),
          lastSavedBy: R.fromEntries(A.map(stored, (entry) => [entry.rowId, entry.lastSavedBy] as const)),
          lastSavedOn: R.fromEntries(A.map(stored, (entry) => [entry.rowId, entry.lastSavedOn] as const)),
          ...R.getSomes({ saves: O.map(found, (entry) => entry.saves) })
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
  const moves: ImportStoreShape["moves"] = Effect.fnUntraced(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<ColumnMove>, S.SchemaError> {
    return yield* S.decodeEffect(MovesJson)(draft.movesJson)
  }, ownValue("ImportStore.moves: the draft's moves did not decode"))
  const takenBack: ImportStoreShape["takenBack"] = Effect.fnUntraced(function* (
    draft: Draft
  ): Effect.fn.Return<ReadonlyArray<MatchTakeBack>, S.SchemaError> {
    return yield* S.decodeEffect(TakenBackJson)(draft.takenBackJson)
  }, ownValue("ImportStore.takenBack: the draft's taken-back matches did not decode"))
  const matchColumn: ImportStoreShape["matchColumn"] = dual(
    5,
    (
      self: Draft,
      actor: Member,
      choice: { readonly field: Field; readonly column: O.Option<number> },
      detail: string,
      compare: CompareAtMatch
    ) => matchColumnBy(actor, self, choice, detail, compare)
  )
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
        const head = yield* S.decodeEffect(StagedHeadJson)(draft.headJson)
        const table: StagedTable = StagedTable.make(
          {
            ...head,
            rows: O.match(A.findFirst(state.drafts, sameDraft(organizationId, draft.id)), {
              onNone: A.empty,
              onSome: (entry) => entry.rows
            })
          },
          { disableChecks: true }
        )
        return table
      }, ownValue("ImportStore.table: the draft's staged head did not decode"))
    )
    return perform(organizationId, self)
  })
  return { find, listOpen, remove, decisions, decide, choices, moves, takenBack, matchColumn, reopen, table }
}
