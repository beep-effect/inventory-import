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
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Activity } from "@inventory/kernel/Activity"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ActivityId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"

import type { CatalogState } from "../Catalog.memory.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { MemConfirm, MemDraft } from "./memoryRows.ts"

/** What each part of the import store in memory is built on: the state the twins share, and where an id comes from. */
export type TwinParts = {
  readonly ref: Ref.Ref<CatalogState>
  readonly random: SecureRandom.SecureRandom["Service"]
}

export const DecisionJson = S.fromJsonString(RowDecision)
export const ChoicesJson = MappingChoice.pipe(S.Array, S.fromJsonString).annotate({
  identifier: "ChoicesJson",
  description: "Saved mapping choices, stored as JSON text."
})
export type ChoicesJson = typeof ChoicesJson.Type
export declare namespace ChoicesJson {
  export type Encoded = string
}
export const MovesJson = ColumnMove.pipe(S.Array, S.fromJsonString).annotate({
  identifier: "MovesJson",
  description: "Moves recorded by a match, stored as JSON text."
})
export type MovesJson = typeof MovesJson.Type
export declare namespace MovesJson {
  export type Encoded = string
}
export const TakenBackJson = MatchTakeBack.pipe(S.Array, S.fromJsonString).annotate({
  identifier: "TakenBackJson",
  description: "Decisions taken back by a match, stored as JSON text."
})
export type TakenBackJson = typeof TakenBackJson.Type
export declare namespace TakenBackJson {
  export type Encoded = string
}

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

export const inForce = (confirm: MemConfirm): boolean => O.isNone(confirm.takeBack)

export const sameDraft: {
  (id: string): (organizationId: OrganizationId) => (entry: MemDraft) => boolean
  (organizationId: OrganizationId, id: string): (entry: MemDraft) => boolean
} = dual(
  2,
  (organizationId: OrganizationId, id: string) => (entry: MemDraft) =>
    entry.organizationId === organizationId && entry.draft.id === id
)

export const mapDraft: {
  (
    organizationId: OrganizationId,
    id: string,
    change: (entry: MemDraft) => MemDraft
  ): (state: CatalogState) => CatalogState
  (state: CatalogState, organizationId: OrganizationId, id: string, change: (entry: MemDraft) => MemDraft): CatalogState
} = dual(
  4,
  (
    state: CatalogState,
    organizationId: OrganizationId,
    id: string,
    change: (entry: MemDraft) => MemDraft
  ): CatalogState => ({
    ...state,
    drafts: A.map(state.drafts, (entry) => (sameDraft(organizationId, id)(entry) ? change(entry) : entry))
  })
)

export const isOpen: {
  (organizationId: OrganizationId, id: string): (state: CatalogState) => boolean
  (state: CatalogState, organizationId: OrganizationId, id: string): boolean
} = dual(3, (state: CatalogState, organizationId: OrganizationId, id: string): boolean =>
  A.some(state.drafts, (entry) => sameDraft(organizationId, id)(entry) && DraftStatus.is.open(entry.draft.status))
)

/** What `readNow` answers: the three lists a judgement's read is checked against. */
type ReadNow = {
  readonly items: ReadonlyArray<StoredItem>
  readonly created: ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>
  readonly suggestions: ReadonlyArray<Suggestion["id"]>
}

// What a judgement's read is checked against now: the organization's items, and the import's created rows and its
// suggestions, as `createdRows` and the suggestion store's `list` read them.
export const readNow: {
  (organizationId: OrganizationId, importId: string): (state: CatalogState) => ReadNow
  (state: CatalogState, organizationId: OrganizationId, importId: string): ReadNow
} = dual(3, (state: CatalogState, organizationId: OrganizationId, importId: string) => ({
  items: A.map(
    A.filter(state.items, (entry) => entry.organizationId === organizationId),
    (entry) => entry.item
  ),
  created: A.map(
    A.filter(
      state.outcomes,
      (row) => row.organizationId === organizationId && row.importId === importId && OutcomeKind.is.created(row.outcome)
    ),
    (row) => ({ rowNumber: row.rowNumber, part: row.part })
  ),
  suggestions: A.map(
    A.filter(state.suggestions, (entry) => entry.organizationId === organizationId && entry.importId === importId),
    (entry) => entry.suggestion.id
  )
}))
