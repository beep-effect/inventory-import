/**
 * What the catalog's tables hold in memory, a row of each: the shapes `Catalog.memory.ts` keeps its state in.
 * Its package's own: the twins and their steps read them, and no other file does.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import type { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import type { Draft } from "../Import/values/Draft.value.ts"

export type MemUpload = {
  readonly organizationId: OrganizationId
  readonly actorId: MemberId
  readonly actorName: string
  readonly key: string
  readonly id: ImportId
  readonly head: StagedHead
  readonly headJson: string
  readonly rowCount: number
  readonly chunkCount: number
  readonly createdAt: DateTime.Utc
  readonly chunks: ReadonlyArray<{ readonly seq: number; readonly rows: ReadonlyArray<StagedRow> }>
}

export type MemDecision = {
  readonly rowId: string
  readonly json: string
  readonly decision: RowDecision
  readonly author: string
  /** The member who made it: who it is, where a name is not unique. */
  readonly authorId: string
  readonly savedAt: number
  /** The member who last saved it, changed or not, and the draft's revision that save was made on. */
  readonly lastSavedBy: string
  readonly lastSavedOn: number
}

/** What a save leaves for the store to fill in of each decision it names. */
export type MemSet = Omit<MemDecision, "author" | "authorId" | "savedAt" | "lastSavedBy" | "lastSavedOn">

export type MemDraft = {
  readonly organizationId: OrganizationId
  readonly draft: Draft
  readonly rows: ReadonlyArray<StagedRow>
  readonly decisions: ReadonlyArray<MemDecision>
  /** How many saves have named a row of it, changed or not. */
  readonly saves: number
}

export type MemItem = {
  readonly organizationId: OrganizationId
  readonly item: StoredItem
  readonly importId: ImportId
  readonly confirm: ConfirmId
  readonly rowNumber: number
  readonly part: number
  readonly updatedBy: O.Option<string>
  readonly updatedAt: O.Option<DateTime.Utc>
}

export type MemConfirm = {
  readonly organizationId: OrganizationId
  readonly importId: ImportId
  readonly id: ConfirmId
  readonly byName: string
  readonly at: DateTime.Utc
  readonly created: number
  readonly updated: number
  readonly already: number
  readonly notImported: number
  readonly takeBack: O.Option<{ readonly id: string; readonly byName: string; readonly at: DateTime.Utc }>
  readonly removed: number
  readonly restored: number
  readonly kept: number
}

export type MemOutcome = {
  readonly organizationId: OrganizationId
  readonly importId: ImportId
  readonly rowNumber: number
  readonly part: number
  readonly sku: string
  readonly name: string
  readonly outcome: OutcomeKind
  readonly reason: string
  readonly decidedBy: DecidedBy
}

export type MemChange = {
  readonly organizationId: OrganizationId
  readonly importId: ImportId
  readonly confirm: ConfirmId
  readonly rowNumber: number
  readonly part: number
  readonly sku: string
  readonly change: Change
  readonly decidedByName: O.Option<string>
  readonly createdAt: DateTime.Utc
}

// The copy of an item a confirm replaced, kept so a take-back can put it back.
export type MemReplaced = {
  readonly organizationId: OrganizationId
  readonly importId: ImportId
  readonly confirm: ConfirmId
  readonly itemId: ItemId
  readonly rowNumber: number
  readonly part: number
  readonly before: MemItem
  readonly revisionAfter: number
  readonly restored: boolean
}

export type MemSuggestion = {
  readonly organizationId: OrganizationId
  readonly importId: ImportId
  readonly suggestion: Suggestion
}
