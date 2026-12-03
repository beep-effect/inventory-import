/**
 * This module translates between the catalog review and the review region. A row's problem must be the first
 * one still open after applying the current decisions, since accepting a fix does not make the region
 * check the row again.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { decisionFromFlags, decisionToFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { decisionOfRow } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice, StoredChoiceKind } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import type { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { Field, fields } from "@inventory/catalog-contract/values/Field.value"
import { fieldLabels, fieldWords, requiredFields } from "@inventory/catalog-contract/values/Field.value"
import { compared } from "@inventory/catalog-domain/Review/CellReading.rules"
import { filledAt } from "@inventory/catalog-domain/Review/CellRules.rules"
import type { Problem, Proposal, Review, StoredDifference } from "@inventory/catalog-domain/Review/Review.rules"
import { ReviewedRow, problemKinds, rowPlace, shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
import { costText, countText } from "@inventory/catalog-domain/Review/ValueText.rules"
import { ProblemKindId } from "@inventory/catalog-domain/Review/values/ProblemKindId.value"
import { DecisionFlags, fromFlags, toFlags } from "@inventory/review/Draft/values/DecisionFlags.value"
import type { ReviewDecision } from "@inventory/review/Draft/values/ReviewDecision.value"
import type { SavedDecisions as RegionDecisions } from "@inventory/review/Draft/values/SavedDecisions.value"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { ColumnMatch as RegionColumnMatch } from "@inventory/review/Region/values/ColumnMatch.value"
import { Confidence as RegionConfidence } from "@inventory/review/Region/values/Confidence.value"
import { Fix } from "@inventory/review/Region/values/Fix.value"
import { FixSource } from "@inventory/review/Region/values/FixSource.value"
import { Problem as RegionProblem } from "@inventory/review/Region/values/Problem.value"
import type { ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"
import { ProblemKind, ProblemTone } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewColumn } from "@inventory/review/Region/values/ReviewColumn.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import type { RowStanding } from "@inventory/review/Region/values/RowStanding.value"

import { dimensionsCellText, tagsCellText, vendorsCellText } from "./internal/itemText.ts"

// The catalog's own words for a problem's tone, a proposal's source and its confidence, in the review region's words:
// the catalog keeps its words until its own kits are renamed.
const regionTone: Record<Problem["tone"], ProblemTone> = {
  Blocker: ProblemTone.Enum.Blocker,
  Decision: ProblemTone.Enum.Decision
}
const regionSource: Record<Proposal["by"], FixSource> = { Model: FixSource.Enum.Model, Rule: FixSource.Enum.Rule }
const regionConfidence: Record<Proposal["confidence"], RegionConfidence> = {
  High: RegionConfidence.Enum.High,
  Medium: RegionConfidence.Enum.Medium,
  Low: RegionConfidence.Enum.Low
}

/** The problem kinds in the region's shape, in the order their headings show. */
export const regionKinds: ReadonlyArray<ProblemKind> = A.map(problemKinds, (kind) =>
  ProblemKind.make({
    id: kind.id,
    label: kind.label,
    tone: regionTone[kind.tone],
    // Every kind of the import is one the person can settle on the review screen.
    fixable: true
  })
)

// Spaces round a SKU end in a different value on every row (" BLT-0042" is "BLT-0042", "XRR-0266 " is "XRR-0266"), so the
// rule's own groups would be one row each. One group per column, named by what the fix does, settles them all at once;
// each row still shows its own old and new value and is given its own.
const trimLabel = "the value without its spaces"

const toFix: {
  (reason: O.Option<string>): (proposal: Proposal) => Fix
  (proposal: Proposal, reason: O.Option<string>): Fix
} = dual(2, (proposal: Proposal, reason: O.Option<string>): Fix =>
  Fix.make({
    reason,
    column: proposal.field,
    to: proposal.to,
    by: O.some(regionSource[proposal.by]),
    confidence: O.some(regionConfidence[proposal.confidence]),
    kind: proposal.kind,
    group: O.some(ProblemKindId.is.Spaces(proposal.kind) ? `${proposal.field}:trim` : proposal.group),
    label: ProblemKindId.is.Spaces(proposal.kind) ? O.some(trimLabel) : O.none(),
    why: {
      basis: proposal.basis,
      // What each value means, when the values do not speak for themselves ("2024-04-06 (month first)"): the words on
      // the buttons that take them.
      ...(A.isReadonlyArrayEmpty(proposal.labels) ? {} : { labels: proposal.labels }),
      ...(A.isReadonlyArrayEmpty(proposal.alternatives) ? {} : { alternatives: proposal.alternatives }),
      // An answer that writes another column ("No discontinued date" on a question asked on Active): the region
      // writes it there as a typed value, which the domain's `recheckRow` and the commit read alike.
      ...(A.isReadonlyArrayEmpty(proposal.targets) ? {} : { targets: proposal.targets })
    }
  })
)

/**
 * The column the region records "keep the stored item" or "replace it" under. It is no field of an item: the region
 * knows a choice only as the person's own value for a column, and the server keeps this one apart from the typed
 * values (`RowDecision.stored`). `toServerDecisions` and `toRegionDecisions` carry it across.
 */
export const storedChoice = "storedItem"

/** The answers a person gives to a stored item that differs: keep it, or replace it with the file's row. */
export const StoredAnswer = StoredChoiceKind.pick(["Keep", "Replace"])
/** One of the two `StoredAnswer` names. */
export type StoredAnswer = typeof StoredAnswer.Type

/** Whether a value the region holds under `storedChoice` is a keep-or-replace answer. */
export const isStoredAnswer = S.is(StoredAnswer)

// Read by any choice's value (`Problem.choices`), so keyed by text; each answer has its words.
const storedWords: Readonly<Record<string, string>> = {
  Keep: "Keep the stored item",
  Replace: "Replace it with this row"
} satisfies Record<StoredAnswer, string>

/** The most fields a keep-or-replace button names; the row's question names every one (decision 2026-12-01). */
const fieldsOnAButton = 3

// literal-case: property names on StoredDifference
type StoredDifferenceSide = "stored" | "file"

/**
 * One side of a stored item that differs, on the button that keeps that side: each field with its value as Items
 * holds it (`stored`) or as the file has it (`file`), at most three, then how many more.
 *
 * @example sideNote([{ field: "name", stored: "Oak Foam Insert, edited", file: "Oak Foam Insert XL" }], "stored")
 * // Some("Name “Oak Foam Insert, edited”")
 */
const sideNote: {
  (side: StoredDifferenceSide): (differences: ReadonlyArray<StoredDifference>) => O.Option<string>
  (differences: ReadonlyArray<StoredDifference>, side: StoredDifferenceSide): O.Option<string>
} = dual(2, (differences: ReadonlyArray<StoredDifference>, side: StoredDifferenceSide): O.Option<string> => {
  if (A.isReadonlyArrayEmpty(differences)) return O.none()
  const named = A.map(
    A.take(differences, fieldsOnAButton),
    (difference) => `${fieldLabels[difference.field]} ${compared(difference[side])}`
  )
  const more = differences.length - fieldsOnAButton
  return O.some(`${A.join(named, "; ")}${more > 0 ? ` and ${more} more` : ""}`)
})

// The side of the stored item each answer keeps, said on its button.
const sideOf: Readonly<Record<string, StoredDifferenceSide>> = {
  Keep: "stored",
  Replace: "file"
} satisfies Record<StoredAnswer, StoredDifferenceSide>

/**
 * The values a person picks from when a cell has to be one of a short list and no rule has a reading of it: the
 * categories, the units of measure, true or false, or what to do with a stored item that differs. The list is the
 * domain's (`Problem.choices`). None is proposed in the cell and none is suggested. Keep and replace each name the
 * values they keep: the stored item's on Keep, the file's on Replace (`differences`, the row's own).
 */
const choicesFor: {
  (
    differences: ReadonlyArray<StoredDifference>
  ): (problem: Problem) => O.Option<{ readonly ask: string; readonly choices: ReadonlyArray<Choice> }>
  (
    problem: Problem,
    differences: ReadonlyArray<StoredDifference>
  ): O.Option<{ readonly ask: string; readonly choices: ReadonlyArray<Choice> }>
} = dual(
  2,
  (
    problem: Problem,
    differences: ReadonlyArray<StoredDifference>
  ): O.Option<{ readonly ask: string; readonly choices: ReadonlyArray<Choice> }> => {
    if (O.isSome(problem.proposal) || A.isReadonlyArrayEmpty(problem.choices)) return O.none()
    return O.map(problem.field, (field) => ({
      ask: ProblemKindId.is.Changed(problem.kind)
        ? "Keep or replace"
        : O.match(problem.ask, {
            onNone: () => `Choose ${field === "sku" ? "sku" : fieldWords[field]}`,
            onSome: (ask) => ask
          }),
      choices: A.map(problem.choices, (value) =>
        Choice.make({
          value,
          label: O.match(R.get(storedWords, value), { onNone: () => value, onSome: (label) => label }),
          note: ProblemKindId.is.Changed(problem.kind)
            ? O.flatMap(R.get(sideOf, value), (side) => sideNote(differences, side))
            : O.none()
        })
      )
    }))
  }
)

/**
 * A domain problem as the region shows it. Its proposal rides along as the fix; a value with no proposal that has to
 * be one of a short list is a pick between equal buttons (`choices`) instead of a box to type in.
 */
export const toRegionProblem: {
  (options: {
    readonly withoutRivals: boolean
    readonly stored: ReadonlyArray<StoredDifference>
  }): (problem: Problem) => RegionProblem
  (
    problem: Problem,
    options: { readonly withoutRivals: boolean; readonly stored: ReadonlyArray<StoredDifference> }
  ): RegionProblem
} = dual(
  2,
  (
    problem: Problem,
    options: { readonly withoutRivals: boolean; readonly stored: ReadonlyArray<StoredDifference> }
  ): RegionProblem => {
    const pick = choicesFor(problem, options.stored)
    const column = ProblemKindId.is.Changed(problem.kind) ? O.some(storedChoice) : problem.field
    // A pick between equal buttons, else the proposal, else a value to type into its column.
    const answer = O.match(O.all({ pick, column }), {
      onSome: ({ pick, column }): ProblemAnswer => ({ kind: "Pick", column, choices: pick.choices }),
      onNone: () =>
        O.match(problem.proposal, {
          onSome: (proposal): ProblemAnswer => ({ kind: "Fix", column, fix: toFix(proposal, O.none()) }),
          onNone: () =>
            O.match(column, {
              onSome: (column): ProblemAnswer => ({ kind: "Type", column }),
              onNone: (): ProblemAnswer => ({ kind: "None" })
            })
        })
    })
    return RegionProblem.make({
      kind: problem.kind,
      tone: O.some(regionTone[problem.tone]),
      reason: O.some(problem.message),
      answer,
      ask: O.orElse(
        O.map(pick, (pick) => pick.ask),
        () => problem.ask
      ),
      note: problem.note,
      rivals: A.isReadonlyArrayEmpty(problem.rivals) || options.withoutRivals ? O.none() : O.some(problem.rivals)
    })
  }
)

/**
 * A row's reason on screen: its first problem's sentence and, when the row has more, how many more wait behind it
 * (`ReviewedRow.reasons` holds one sentence per problem). They come up one at a time as each is settled.
 *
 * @example reasonShown("SKU is empty.", 3) // "SKU is empty. And 2 more."
 */
export const reasonShown: {
  (count: number): (first: string) => string
  (first: string, count: number): string
} = dual(2, (first: string, count: number): string => (count > 1 ? `${first} And ${count - 1} more.` : first))

/**
 * What a row left out for a kept row offers, as the region takes it: the SKU the two share and the kept row as its
 * one rival. The button's words are the review's own for two rows with one SKU (`problemsOf`'s `ask`), which the
 * review no longer hands over once the row is left out; `reviewParity.test.ts` holds the two to the same words.
 *
 * @example leftOutOffer("row-4").rivals // some(["row-4"])
 */
export const leftOutOffer = (kept: string): RegionProblem =>
  RegionProblem.make({
    kind: "clash",
    answer: { kind: "Type", column: "sku" },
    ask: O.some("Type another SKU"),
    rivals: O.some([kept])
  })

const toRegionRow: {
  (decisions: SavedDecisions): (row: ReviewedRow) => ReviewRow
  (row: ReviewedRow, decisions: SavedDecisions): ReviewRow
} = dual(2, (row: ReviewedRow, decisions: SavedDecisions): ReviewRow => {
  // One of several items on its line is named with the file's word for it ("8 · Feb") in the region's sentences.
  const where = {
    id: row.id,
    line: row.rowNumber,
    label: O.map(row.part, (part) => rowPlace({ rowNumber: row.rowNumber, label: O.some(part.label) }))
  }
  // Already stored: nothing to decide and nothing written; the region counts it apart under All with its tag.
  if (ReviewedRow.guards.Already(row))
    return ReviewRow.make({ ...where, cells: row.file, standing: { kind: "Stored" } })
  const decided = decisionOfRow(decisions, row.id)
  const accepted = decided.accepted
  // A lossless rule fix is always offered through `applied` (the region holds it back or puts it in force from
  // the decisions). A fix the person accepted joins them, so the region shows it in force and moves on.
  // Each carries the domain's sentence for the value it changes, so a fix held back for the person says why too.
  const applied = A.map(
    A.filter(row.proposals, (proposal) => proposal.lossless || A.contains(accepted, proposal.field)),
    (proposal) => {
      const message = A.findFirst(row.problems, (problem) => O.contains(problem.field, proposal.field))
      return toFix(
        proposal,
        O.map(message, (problem) => reasonShown(problem.message, row.reasons.length))
      )
    }
  )
  const open = A.findFirst(row.problems, (problem) => !O.exists(problem.proposal, (proposal) => proposal.lossless))
  // The region settles a row with rivals by itself once a rival's SKU was typed, and reads a kept row from its
  // rivals' decisions. The server knows more (a typed SKU can collide again, and it sees every row that shares the
  // SKU), so on a kept row and beside a typed SKU the problem is handed over without its rivals and stays open until
  // the domain says it is settled.
  const stricter = O.exists(
    open,
    (open) => hasKeep(decided) || A.some(open.rivals, (id) => R.has(decisionOfRow(decisions, id).edits, "sku"))
  )
  const problem = O.orElse(
    O.map(open, (open) =>
      RegionProblem.make({
        ...toRegionProblem(open, { withoutRivals: stricter, stored: shownDifferences(row.stored, row.values.uom) }),
        reason: O.some(reasonShown(open.message, row.reasons.length))
      })
    ),
    // What such a row still offers (Benjamin, 2026-11-29: "Type another SKU, see row N"): the kept row side by
    // side, and another SKU, which makes it its own row again. The region does not ask it or count it.
    () => O.map(row.leftOutFor, leftOutOffer)
  )
  const standing = O.match(
    // Left out because another row with its SKU was kept: the review's own sentence, which names the kept row.
    O.flatMap(row.leftOutFor, () => row.reason),
    {
      onSome: (reason): RowStanding => ({ kind: "LeftOut", reason, problem }),
      onNone: () =>
        O.match(problem, {
          onNone: (): RowStanding => ({ kind: "Open" }),
          // Where the domain counts the row: Cannot import when any problem needs a typed value, however the first
          // reads.
          onSome: (problem): RowStanding => ({
            kind: "Problem",
            problem,
            blocked: ReviewedRow.isAnyOf(["Decision", "Cannot"])(row)
              ? O.some(ReviewedRow.guards.Cannot(row))
              : O.none()
          })
        })
    }
  )
  return ReviewRow.make({
    ...where,
    cells: row.file,
    ...(A.isReadonlyArrayEmpty(applied) ? {} : { applied }),
    standing
  })
})

/**
 * The rows the person reviews: every item row of the file, the ones whose SKU is already stored as `stored` rows
 * (counted apart, nothing to decide), so the tabs add up to the file and a second load of the same file says so.
 */
export const toRegionRows: {
  (decisions: SavedDecisions): (current: Review) => ReadonlyArray<ReviewRow>
  (current: Review, decisions: SavedDecisions): ReadonlyArray<ReviewRow>
} = dual(2, (current: Review, decisions: SavedDecisions): ReadonlyArray<ReviewRow> =>
  A.map(current.rows, (row) => toRegionRow(row, decisions))
)

/**
 * The region's decisions as the server takes them: the region's `ReviewDecision` as the flags the server stores, and a
 * keep-or-replace answer moved from the typed values (`edits[storedChoice]`) to `stored`, where the review reads it.
 */
export const toServerDecision = (decision: ReviewDecision): RowDecision => {
  // Decode the review library's encoded flags once, so edited fields are required from here on.
  const row = decisionFromFlags(toFlags(decision))
  return O.match(O.filter(R.get(decision.edits, storedChoice), isStoredAnswer), {
    onNone: () => row,
    onSome: (answer) => ({
      ...row,
      edits: R.remove(row.edits, storedChoice),
      stored: StoredAnswer.match(answer, {
        Keep: (): StoredChoice => StoredChoice.cases.Keep.make({}),
        Replace: (): StoredChoice => StoredChoice.cases.Replace.make({})
      })
    })
  })
}

/** Convert each decision shown in the region to the catalog's saved decision. */
export const toServerDecisions = (decisions: RegionDecisions): SavedDecisions => R.map(decisions, toServerDecision)

/** The server's decisions as the region holds them: the inverse of `toServerDecisions`. */
export const toRegionDecisions = (decisions: SavedDecisions): RegionDecisions =>
  R.map(decisions, (decision) => {
    const { stored, ...flags } = decisionToFlags(decision)
    return fromFlags(
      DecisionFlags.make(
        stored === "Undecided" ? flags : { ...flags, edits: { ...flags.edits, [storedChoice]: stored } }
      )
    )
  })

// The name and the description are sentences: they share the room and end in an ellipsis, whole on hover. Every other
// column is as wide as its longest value, measured by the region, and never cut; short of room the lowest priority
// moves into the row's detail and the SKU under the name. What is drawn for a cost, the tags, the dimensions and the
// vendors is what the Items page draws; the file's text is what the checks and the edits see.
const layout: Record<Field, Omit<Parameters<typeof ReviewColumn.make>[0], "id" | "label" | "match">> = {
  name: { display: identity, size: "Fill", width: O.some(200), core: true },
  sku: { display: identity, search: true, under: true, context: true, code: true, priority: O.some(9) },
  category: { display: identity, core: true, facet: true, priority: O.some(8) },
  uom: { display: identity, core: true, facet: true, context: true, priority: O.some(8) },
  unitCost: { align: O.some("right"), core: true, priority: O.some(7), display: costText },
  // A quantity is counted in the row's own unit of measure; an empty one is imported as the default the brief gives.
  quantityOnHand: {
    align: O.some("right"),
    priority: O.some(6),
    unitFrom: O.some("uom"),
    byDefault: O.some("0"),
    display: countText
  },
  reorderPoint: { align: O.some("right"), priority: O.some(3), unitFrom: O.some("uom"), display: countText },
  isActive: { display: identity, priority: O.some(4), byDefault: O.some("true") },
  lotTracked: { display: identity, priority: O.some(2), byDefault: O.some("false") },
  tags: { priority: O.some(2), display: tagsCellText },
  firstReceivedOn: { display: identity, priority: O.some(3) },
  discontinuedOn: { display: identity, priority: O.some(4) },
  dimensions: { priority: O.some(1), display: dimensionsCellText },
  vendors: { priority: O.some(5), display: vendorsCellText },
  description: { display: identity, size: "Fill", width: O.some(200), hidden: true }
}

// The fields in the screens' order, the name moved first and the description last: a new field gets a column.
const order: ReadonlyArray<Field> = [
  Field.Enum.name,
  ...A.filter(fields, (field) => !Field.is.name(field) && !Field.is.description(field)),
  Field.Enum.description
]

/** Three values of a file column, for the person choosing which column feeds a field. */
const samplesOf: {
  (index: number): (table: StagedTable) => ReadonlyArray<string>
  (table: StagedTable, index: number): ReadonlyArray<string>
} = dual(2, (table: StagedTable, index: number): ReadonlyArray<string> => {
  const seen: Array<string> = []
  for (const row of table.rows) {
    const text = filledAt(row, index)
    if (O.isSome(text) && !A.contains(seen, text.value)) seen.push(text.value)
    if (seen.length === 3) break
  }
  return seen
})

/**
 * Our fields as the region's columns, the name first, each saying which file column fed it. A required field with
 * no column is marked unmatched with the unused file columns as candidates: the region then asks for it before
 * anything can be imported.
 */
export const regionColumns: {
  (
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): (mapping: ReadonlyArray<ColumnMatch>) => ReadonlyArray<ReviewColumn>
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn>
} = dual(
  3,
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn> => [
    ...itemColumns(mapping, unused, table),
    // Holds the answer for a row whose SKU is stored with other values; never a column of the file.
    ReviewColumn.make({ display: identity, id: storedChoice, label: "Stored item", hidden: true })
  ]
)

const itemColumns: {
  (
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): (mapping: ReadonlyArray<ColumnMatch>) => ReadonlyArray<ReviewColumn>
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn>
} = dual(
  3,
  (
    mapping: ReadonlyArray<ColumnMatch>,
    unused: ReadonlyArray<UnusedColumn>,
    table: StagedTable
  ): ReadonlyArray<ReviewColumn> =>
    A.map(order, (field) => {
      const match = A.findFirst(mapping, (candidate) => candidate.field === field)
      const column = O.flatMap(match, matchedColumn)
      const missing =
        O.isSome(match) && O.isNone(column) && A.contains(requiredFields, field) && A.isReadonlyArrayNonEmpty(unused)
      return ReviewColumn.make({
        id: field,
        label: fieldLabels[field],
        ...layout[field],
        match: O.orElse(
          O.map(column, (column) =>
            RegionColumnMatch.cases.Matched.make({
              source: column.header,
              by: "Name",
              samples: column.examples
            })
          ),
          () =>
            missing
              ? RegionColumnMatch.cases.Unmatched.makeOption({
                  candidates: A.map(unused, (column) => ({
                    source: column.label,
                    samples: samplesOf(table, column.index)
                  }))
                })
              : O.none()
        )
      })
    })
)
