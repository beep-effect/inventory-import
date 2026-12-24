/**
 * The import, the people, the rows, the decisions and the group presses the review queue's property plays with, and
 * how many runs it makes. Every press names one of these three rows, so the model's final reading can be worked out
 * from the acts it accepted alone.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import { Patch } from "@inventory/review/Draft/values/Patch.value"
import { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"

export const importId = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c70")
export const organizationId = OrganizationId.make("org_prairie")

export const ana = Member.make({
  id: MemberId.make("mem_ana"),
  name: "Ana",
  role: "editor",
  organizationId,
  organizationName: "Prairie"
})

export const dana = Member.make({
  id: MemberId.make("mem_dana"),
  name: "Dana",
  role: "editor",
  organizationId,
  organizationName: "Prairie"
})

export const table = StagedTable.make({
  fileName: "items.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: [{ index: 0, letter: "A", label: "SKU" }],
  rows: [
    { rowNumber: 2, cells: [StagedCell.make({ text: "HB-8", shown: O.none() })] },
    { rowNumber: 3, cells: [StagedCell.make({ text: "HB-9", shown: O.none() })] },
    { rowNumber: 4, cells: [StagedCell.make({ text: "HB-10", shown: O.none() })] }
  ],
  notes: []
})

/** The rows of the table, by the id the review gives each. */
export const rows: A.NonEmptyReadonlyArray<string> = ["row-2", "row-3", "row-4"]

/** A row's whole decision after a press: none of them is the empty decision, so each one recorded is a row's own. */
export const decisions: A.NonEmptyReadonlyArray<ReviewDecision> = [
  ReviewDecision.make({ place: { kind: "LeftOut", wasKept: false } }),
  ReviewDecision.make({ edits: { name: "Hex bolt" } }),
  ReviewDecision.make({ edits: { name: "Hex nut" } })
]

/** A press on several rows: which rows, and the one patch each of them gets. */
export interface GroupPress {
  readonly rows: A.NonEmptyReadonlyArray<string>
  readonly patch: Patch
}

export const groupPresses: A.NonEmptyReadonlyArray<GroupPress> = [
  { rows: ["row-2"], patch: Patch.cases.LeaveOut.make({ kind: "LeaveOut" }) },
  { rows: ["row-3", "row-4"], patch: Patch.cases.LeaveOut.make({ kind: "LeaveOut" }) },
  { rows: ["row-2", "row-3"], patch: Patch.cases.PutBack.make({ kind: "PutBack" }) },
  { rows: ["row-2", "row-3", "row-4"], patch: Patch.cases.PutBack.make({ kind: "PutBack" }) }
]

/**
 * The numbers that choose each play of one run. The array's own generator gives as many entries as its smallest
 * length allows, so its length is fixed.
 *
 * @see {@link Plays.Encoded} for the 30 numbers that select the plays
 * @category models
 */
export const Plays = S.Array(S.Int.check(S.isBetween({ minimum: 0, maximum: 999_999 }))).check(
  S.isMinLength(30),
  S.isMaxLength(30)
)
export type Plays = typeof Plays.Type
export declare namespace Plays {
  /**
   * The numbers as they are written.
   *
   * @see {@link Plays} for the schema that checks the 30 numbers that select the plays
   * @category models
   */
  export type Encoded = ReadonlyArray<number>
}

/** Runs of each shape: one tab, two tabs of one person, two people. */
export const RUNS = 8

export const SEED = 73_901
