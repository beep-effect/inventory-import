/**
 * The review of a file of inventory items: one pure function that turns the staged table, the column choices and the
 * person's decisions into rows that are ready, need a decision, cannot be imported as written, are left out or are
 * already there. The screen and the commit both call `review`, so the server can never write a row the screen
 * refused. The one thing a reader must not break: nothing here changes a value without saying so. A different reading
 * of a cell is in force only through a decision the person made or, with `ruleFixes` set to "apply", through a
 * form-only rule with one reading (spaces, capitals, a "$", yes for true), which is listed as a change, counted in
 * `fixed` and undone by one decision.
 *
 * **Details**
 *
 * Each rule is one kind of problem (`problemKinds`), one check (`fault`) and at most one proposal (`proposeFor`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import type { Formatters } from "@beep/locale/Formatters"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { Change } from "@inventory/catalog-contract/Import/values/Change.value"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ComparedValue } from "@inventory/catalog-contract/Import/values/ComparedValue.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { proposalTraits } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import { RowLocation, RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { decimalUnits, unitsToDecimal } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { uoms } from "@inventory/catalog-contract/Item/values/Uom.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { categoryFromWord } from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

import { plural } from "../Words.rules.ts"
import { $I } from "../internal/identity.ts"
import {
  canonicalTags,
  compared,
  emptyText,
  itemText,
  named,
  readCount,
  readDate,
  readDimensions,
  readUnitCost,
  readVendors,
  tagsOf,
  wasRead
} from "./CellReading.rules.ts"
import { canonical, cellValue, hasSpacesRound, inCapitals, isBlank, sameValues } from "./CellRules.rules.ts"
import { keepSome } from "./Mapping.rules.ts"
import { costText, countText } from "./ValueText.rules.ts"
import type { Context, FileRow } from "./internal/context.ts"
import { makeContext, ofEachField, preferredOf } from "./internal/context.ts"
import { Wrong, fault } from "./internal/faults.ts"
import { proposeFor } from "./internal/proposals.ts"
import { DateField } from "./values/DateField.value.ts"
import { ProblemKindId } from "./values/ProblemKindId.value.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { RowItem } from "./values/RowItem.value.ts"
import { RowPart } from "./values/RowPart.value.ts"
import { RuleFixMode } from "./values/RuleFixMode.value.ts"

export {
  /**
   * The stable identifier of a kind of review problem.
   *
   * @category models
   */
  ProblemKindId,
  /**
   * The kinds of review problem in their declared order.
   *
   * @category constants
   */
  problemKinds
} from "./values/ProblemKindId.value.ts"
export {
  /**
   * A change the review can offer for a row.
   *
   * @category models
   */
  Proposal
} from "./values/Proposal.value.ts"
export {
  /**
   * One item held by a row of the file.
   *
   * @category models
   */
  RowItem
} from "./values/RowItem.value.ts"
export {
  /**
   * The position and source label of an item within a multi-item row.
   *
   * @category models
   */
  RowPart
} from "./values/RowPart.value.ts"

/**
 * Whether the rules' form-only fixes (spaces round a SKU or a name, "bx" for BX, a "$" before a cost, yes for true,
 * a date written out, tags in capitals, a category in capitals) wait for the person ("propose") or arrive in force,
 * listed and undoable ("apply"). One line to switch: the review screen and the server both read it.
 *
 * @category constants
 */
export const ruleFixes: RuleFixMode = "Apply"

/**
 * Where an item is, as a sentence names it after "row": the row's number, and the file's word for the item when
 * the row holds several. A row that is one item reads as it always did.
 *
 * **Example** (Name the row with its sheet label when present)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { rowPlace } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * rowPlace({ rowNumber: 8, label: O.none() }) // => "8"
 * rowPlace({ rowNumber: 8, label: O.some("Feb") }) // => "8 · Feb"
 * ```
 *
 * @category formatting
 */
export const rowPlace = (input: { readonly rowNumber: number; readonly label: O.Option<string> }): string =>
  input.label.pipe(
    O.filter(Str.isNonEmpty),
    O.match({
      onNone: () => `${input.rowNumber}`,
      onSome: (label) => `${input.rowNumber} · ${label}`
    })
  )

/** Where an item of the file is, for a sentence: its row, and its word when its row holds several. */
const placeOf = (row: { readonly rowNumber: number; readonly part: O.Option<RowPart> }) => ({
  rowNumber: row.rowNumber,
  label: row.part.pipe(
    O.map((part) => part.label),
    O.filter(Str.isNonEmpty)
  )
})

/**
 * How one row of the file becomes items: given the row as staged and its values by field as the columns read
 * them, the items it holds. A file with a quantity column per month, or a row that lists two lots, returns one
 * item per month or lot (parts 1, 2, ...). A row that holds none returns nothing and is still one entry, part 0,
 * with the reason its values give: never dropped.
 *
 * **Gotchas**
 *
 * Today one row is one item, so an import makes no more items than it has rows. `maxPart` bounds the items of one row and
 * nothing bounds their sum over a file: a reader that makes several items of a row has to.
 *
 * @category models
 */
export type ItemsOfRow = (input: {
  readonly row: StagedRow
  readonly file: R.ReadonlyRecord<Field, string>
}) => ReadonlyArray<RowItem>

/**
 * The example's file: each row is one item.
 *
 * @category getters
 */
export const oneItemPerRow: ItemsOfRow = ({ file }) => [RowItem.make({ part: O.none(), file })]

/**
 * How this project's files turn rows into items. One line to change, like `ruleFixes`: the review screen and the server
 * both review with it (the server through `ItemsOfRow` in `ItemsOfRow`, which defaults to it).
 *
 * @category constants
 */
export const itemsOfRow: ItemsOfRow = oneItemPerRow

/**
 * What a review knows of a file nothing has happened to yet: no row an earlier confirm of it created, each row read
 * as items by `itemsOfRow`, no stored suggestion, and no SKU taken by an item `storedItems` leaves out. A caller that
 * has none of the four spreads it into `review`.
 *
 * @category constants
 */
export const noHistory: {
  readonly createdIds: ReadonlyArray<string>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly takenKeys: ReadonlyArray<string>
} = { createdIds: [], itemsOf: itemsOfRow, suggestions: [], takenKeys: [] }

const problemFields = {
  field: S.Option(Field),
  reason: RowReason,
  ask: S.Option(S.String),
  choices: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
  note: S.Option(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
  proposal: S.Option(Proposal).pipe(S.withConstructorDefault(Effect.succeedNone)),
  rivals: S.Option(S.String).pipe(S.withConstructorDefault(Effect.succeedNone))
}

const ProblemTone = LiteralKit(["Blocker", "Decision"])

/**
 * The review's Problem record.
 *
 * **Details**
 *
 * The tone distinguishes the reasons a reviewed row needs attention.
 *
 * @see {@link Problem.Encoded} for the input alternatives `EncodedBlocker` and `EncodedDecision`
 * @category models
 */
export const Problem = ProblemTone.mapMembers(() =>
  Tuple.make(
    S.Struct({ kind: ProblemKindId, tone: S.tag("Blocker"), ...problemFields }),
    S.Struct({ kind: ProblemKindId, tone: S.tag("Decision"), ...problemFields })
  )
).pipe($I.annotate("Problem", { description: "The review's Problem record." }), S.toTaggedUnion("tone"))
export type Problem = typeof Problem.Type
export declare namespace Problem {
  /**
   * The `Problem` shape as it is encoded.
   *
   * @category models
   */
  interface EncodedFields {
    readonly kind: ProblemKindId.Encoded
    readonly field: O.Option<Field.Encoded>
    /** The case the catalog words for the not-imported file. */
    readonly reason: RowReason.Encoded
    /** What the edit button says when typing is the only honest option. */
    readonly ask: O.Option<string>
    /** The values the field may take, when it is one of a list (a category, a unit, true or false); empty otherwise. */
    readonly choices: ReadonlyArray<string>
    /** A few words beside the tag ("also row 31"). */
    readonly note: O.Option<string>
    readonly proposal: O.Option<Proposal.Encoded>
    /**
     * The key, in the review's `rivalGroups`, of the rows that share this row's SKU: the row's rivals are that group's
     * ids without its own (`rivalsNamed`). Held as a key so a SKU on thousands of rows lists them once, not on every row.
     */
    readonly rivals: O.Option<string>
  }
  interface EncodedBlocker extends EncodedFields {
    readonly tone: "Blocker"
  }
  interface EncodedDecision extends EncodedFields {
    readonly tone: "Decision"
  }
  /**
   * The review problem as it crosses a boundary.
   *
   * @see {@link Problem} for the schema that distinguishes the cases `EncodedBlocker` and `EncodedDecision`
   * @category models
   */
  export type Encoded = EncodedBlocker | EncodedDecision
}

/**
 * The outcome of a row in the brief's words: the contract's {@link ReviewOutcome} (Ready, Needs a decision,
 * Cannot import, left out by the person, or already there), which the screens read without this package.
 *
 * @see {@link RowOutcome.Encoded} for the encoded outcome, which preserves the contract's five literal values
 * @see {@link ReviewOutcome} for the contract that defines the five outcome cases
 * @category models
 */
export const RowOutcome = ReviewOutcome
export type RowOutcome = ReviewOutcome
export declare namespace RowOutcome {
  /**
   * The `RowOutcome` shape as it is encoded.
   *
   * @see {@link RowOutcome} for the schema that checks the `ReviewOutcome.Encoded` input for RowOutcome
   * @category models
   */
  export type Encoded = ReviewOutcome.Encoded
}

/**
 * The review's StoredDifference record.
 *
 * **Details**
 *
 * One field where the stored item and the file's row say different things, each as the text a cell would hold.
 *
 * @see {@link StoredDifference.Encoded} for fields such as `field` and `stored`
 * @category models
 */
export class StoredDifference extends S.Opaque<StoredDifference, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field,
    stored: S.String,
    file: S.String
  }).pipe($I.annotate("StoredDifference", { description: "The review's StoredDifference record." }))
) {
  static readonly equivalence = S.toEquivalence(this)
}
export declare namespace StoredDifference {
  /**
   * The `StoredDifference` shape as it is encoded.
   *
   * @see {@link StoredDifference} for the schema that checks fields such as `field` and `stored`
   * @category models
   */
  export interface Encoded {
    readonly field: Field.Encoded
    readonly stored: string
    readonly file: string
  }
}

/**
 * One field where Items and the file differ, in words: the value Items holds beside the file's.
 *
 * **Example** (Describe the change from stored name to file name)
 *
 * ```ts
 * import { differenceLine } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * differenceLine({ field: "name", stored: "Oak Foam Insert, edited", file: "Oak Foam Insert XL" })
 * // => "Name is “Oak Foam Insert, edited” in Items, “Oak Foam Insert XL” in this file"
 * ```
 *
 * @category formatting
 */
export const differenceLine = (difference: {
  readonly field: Field
  readonly stored: string
  readonly file: string
}): string =>
  `${fieldLabels[difference.field]} is ${compared(difference.stored)} in Items, ${compared(difference.file)} in this file`

const isCountField = (field: Field): boolean => Field.is.quantityOnHand(field) || Field.is.reorderPoint(field)
const isFlagField = (field: Field): boolean => Field.is.isActive(field) || Field.is.lotTracked(field)

/** A side of a comparison keeps its typed amount or count until the catalog writes it. */
const comparedValue = (input: {
  readonly field: Field
  readonly text: string
  readonly unit: string
}): ComparedValue => {
  const { field, text, unit } = input
  if (Str.isEmpty(text)) return ComparedValue.cases.Empty.make({})
  const plain = () => ComparedValue.cases.Text.make({ text })
  if (Field.is.unitCost(field))
    return O.match(readUnitCost(text), {
      onNone: plain,
      onSome: (amount) => ComparedValue.cases.Dollars.make({ amount })
    })
  if (isCountField(field))
    return O.match(readCount(text), {
      onNone: plain,
      onSome: (count) => ComparedValue.cases.Quantity.make({ count, unit })
    })
  if (isFlagField(field)) {
    if (text === "true") return ComparedValue.cases.Yes.make({})
    if (text === "false") return ComparedValue.cases.No.make({})
  }
  return plain()
}

/** One side of a difference as Items shows it: money as dollars and cents, a count with its separators and unit. */
const shownSide = (input: { readonly field: Field; readonly text: string; readonly uom: string }): string => {
  const { field, text, uom } = input
  if (Field.is.unitCost(field)) return costText(text)
  if (isCountField(field) && /^\s*\d+\s*$/.test(text)) return `${countText(text)} ${uom}`
  if (isFlagField(field)) return text === "true" ? "Yes" : text === "false" ? "No" : text
  return text
}

/**
 * The differences of a row as Items shows their values, for the sentences that put Items beside the file: a cost
 * "$9.50" (not the "9.5" the review compares), a quantity "300 BX" in its own side's unit, true and false as Yes and
 * No. Dates, names and the rest read as they are. The review still compares the plain text (`differences`).
 *
 * @category converting
 */
export const shownDifferences: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Apply the file’s unit to the compared counts)
   *
   * ```ts
   * import { StoredDifference, shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
   *
   * const showPieces = shownDifferences("EA")
   * const [difference] = showPieces([
   *   StoredDifference.make({ field: "quantityOnHand", stored: "1200", file: "800" })
   * ])
   *
   * difference?.stored // => "1,200 EA"
   * difference?.file // => "800 EA"
   * ```
   */
  (fileUom: string): (differences: ReadonlyArray<StoredDifference>) => ReadonlyArray<StoredDifference>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Show the two costs as currency)
   *
   * ```ts
   * import { StoredDifference, shownDifferences } from "@inventory/catalog-domain/Review/Review.rules"
   *
   * const costs = [StoredDifference.make({ field: "unitCost", stored: "9.5", file: "8.03" })]
   * const [difference] = shownDifferences(costs, "EA")
   *
   * difference?.stored
   * // => "$9.50"
   * difference?.file
   * // => "$8.03"
   * ```
   */
  (differences: ReadonlyArray<StoredDifference>, fileUom: string): ReadonlyArray<StoredDifference>
} = dual(2, (differences: ReadonlyArray<StoredDifference>, fileUom: string): ReadonlyArray<StoredDifference> => {
  // Items' unit is the file's unless the unit of measure is one of the differences.
  const storedUom = O.match(
    A.findFirst(differences, (difference) => Field.is.uom(difference.field)),
    { onNone: () => fileUom, onSome: (difference) => difference.stored }
  )
  return A.map(differences, (difference) =>
    StoredDifference.make({
      field: difference.field,
      stored: shownSide({ field: difference.field, text: difference.stored, uom: storedUom }),
      file: shownSide({ field: difference.field, text: difference.file, uom: fileUom })
    })
  )
})

/** One item of the file as the review reads it: a row of the file, or one of the items a row holds. */
const reviewedFields = {
  rowNumber: S.Finite,
  part: S.Option(RowPart),
  id: RowId,
  file: S.Record(Field, S.String),
  values: S.Record(Field, S.String),
  proposals: S.Array(Proposal),
  problems: S.Array(Problem),
  kept: S.Boolean,
  leftOutFor: S.Option(RowId),
  changes: S.Array(Change),
  stored: S.Array(StoredDifference),
  comparedSku: S.Option(S.String),
  reason: S.Option(RowReason),
  reasons: S.Array(RowReason)
}

const itemPresent = S.Option(ItemFields).pipe(S.refine(O.isSome<ItemFields>))
const itemAbsent = S.Option(ItemFields).pipe(S.refine(O.isNone<ItemFields>))

class ReviewedReady extends S.Opaque<ReviewedReady, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("Ready"),
    outcome: S.tag("Ready"),
    item: itemPresent,
    update: S.Boolean
  }).pipe($I.annotate("ReviewedReady", { description: "A review row with the ready outcome." }))
) {}

class ReviewedDecision extends S.Opaque<ReviewedDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("Needs"),
    outcome: S.tag("Decision"),
    item: itemAbsent,
    update: S.tag(false)
  }).pipe($I.annotate("ReviewedDecision", { description: "A review row with the decision outcome." }))
) {}

class ReviewedCannot extends S.Opaque<ReviewedCannot, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("Needs"),
    outcome: S.tag("Cannot"),
    item: itemAbsent,
    update: S.tag(false)
  }).pipe($I.annotate("ReviewedCannot", { description: "A review row with the cannot outcome." }))
) {}

class ReviewedOut extends S.Opaque<ReviewedOut, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("Out"),
    outcome: S.tag("Out"),
    item: itemAbsent,
    update: S.tag(false)
  }).pipe($I.annotate("ReviewedOut", { description: "A review row with the out outcome." }))
) {}

class ReviewedAlready extends S.Opaque<ReviewedAlready, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("Already"),
    outcome: S.tag("Already"),
    item: itemAbsent,
    update: S.tag(false)
  }).pipe($I.annotate("ReviewedAlready", { description: "A review row with the already outcome." }))
) {}

/**
 * One item of the file as the review reads it.
 *
 * **Details**
 *
 * One item of the file, with the fields allowed by its review outcome.
 *
 * @see {@link ReviewedRow.Encoded} for the input alternatives including `Ready` and `Decision`
 * @category models
 */
export const ReviewedRow = RowOutcome.mapMembers(() =>
  Tuple.make(ReviewedReady, ReviewedDecision, ReviewedCannot, ReviewedOut, ReviewedAlready)
).pipe(
  $I.annotate("ReviewedRow", { description: "One item of the file as the review reads it." }),
  S.toTaggedUnion("outcome"),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type ReviewedRow = typeof ReviewedRow.Type
export declare namespace ReviewedRow {
  interface Common {
    /** Excel's number of the row it came from, never offset: two items of one row share it. */
    readonly rowNumber: number
    /** Which of its row's items it is, with the file's word for it, when the row holds several; none for one item. */
    readonly part: O.Option<RowPart.Encoded>
    /** `rowId` of its row and part: what decisions, rivals and outcomes are keyed on. */
    readonly id: RowId.Encoded
    /** The file's text by field. */
    readonly file: R.ReadonlyRecord<Field.Encoded, string>
    /** The values after the rules' fixes and the person's decisions: what would be imported. */
    readonly values: R.ReadonlyRecord<Field.Encoded, string>
    /** Every proposal for this row, whether or not it is in force. */
    readonly proposals: ReadonlyArray<Proposal.Encoded>
    /** What is still open, values that need a real decision first, then the form-only fixes. */
    readonly problems: ReadonlyArray<Problem.Encoded>
    readonly kept: boolean
    /**
     * The kept row whose keep leaves this one out, by `amongRivals`: nothing is written on this row, and it reads from
     * its own decision again once that keep is gone. None for a row the person left out themselves, and for every other.
     */
    readonly leftOutFor: O.Option<RowId.Encoded>
    /** Every value that differs from the file: applied by a rule, accepted or typed by the person. */
    readonly changes: ReadonlyArray<Change.Encoded>
    /** The item this row becomes; none unless it is ready. */
    readonly item: O.Option<ItemFields.Encoded>
    /** Where the stored item with this SKU differs from the row; empty unless it is stored with other values. */
    readonly stored: ReadonlyArray<StoredDifference.Encoded>
    /** The normalized SKU of the stored item used for the row's same-SKU comparison, when there was one. */
    readonly comparedSku: O.Option<string>
    /** Why it would not be imported, as its first problem says it; none when ready. */
    readonly reason: O.Option<RowReason.Encoded>
    /**
     * Every reason it would not be imported, one case per problem, the first being `reason`; empty when ready. A
     * row with two problems (two preferred vendors, and a SKU another row has) names both: the not-imported rows
     * store these joined, and the screen shows them all or says how many more there are.
     */
    readonly reasons: ReadonlyArray<RowReason.Encoded>
  }
  interface Ready extends Common {
    readonly outcome: "Ready"
    readonly status: "Ready"
    readonly update: boolean
  }
  interface Decision extends Common {
    readonly outcome: "Decision"
    readonly status: "Needs"
    readonly update: false
  }
  interface Cannot extends Common {
    readonly outcome: "Cannot"
    readonly status: "Needs"
    readonly update: false
  }
  interface Out extends Common {
    readonly outcome: "Out"
    readonly status: "Out"
    readonly update: false
  }
  interface Already extends Common {
    readonly outcome: "Already"
    readonly status: "Already"
    readonly update: false
  }
  /**
   * The `ReviewedRow` shape as it is encoded.
   *
   * @see {@link ReviewedRow} for the schema that distinguishes the cases including `Ready` and `Decision`
   * @category models
   */
  export type Encoded = Ready | Decision | Cannot | Out | Already
}

/**
 * The review's UnitTotal record.
 *
 * **Details**
 *
 * A quantity added up in one unit of measure: totals never add different units.
 *
 * @see {@link UnitTotal.Encoded} for the `unit` and `quantity` fields
 * @category models
 */
export class UnitTotal extends S.Opaque<UnitTotal, { readonly brand: unique symbol }>()(
  S.Struct({
    unit: S.String,
    quantity: S.Finite
  }).pipe($I.annotate("UnitTotal", { description: "The review's UnitTotal record." }))
) {}
export declare namespace UnitTotal {
  /**
   * The `UnitTotal` shape as it is encoded.
   *
   * @see {@link UnitTotal} for the schema that checks the `unit` and `quantity` fields
   * @category models
   */
  export interface Encoded {
    readonly unit: string
    readonly quantity: number
  }
}

/**
 * The ids of the rows that share each SKU, in file order, held once for the whole review
 *
 * **When to use**
 *
 * Read the rivals a problem names through `rivalsNamed`, with the key the problem carries in `rivals`.
 *
 * **Details**
 *
 * Under each group's key, the ids (`rowId`) of the rows a row of the group is told apart from. A group lists every row that shares the SKU; once one of them holds a keep, only the rows kept or decided on
 * purpose, since the rows left out for the keep are no longer in question. A row's rivals are its group's ids without
 * its own. Rows already there share no group.
 *
 * **Gotchas**
 *
 * The list is held once per group, not once per row: a SKU on thousands of rows costs one list of thousands. Code that
 * needs every row's rivals indexes the groups once instead of calling `rivalsNamed` for each row.
 *
 * @see {@link RivalGroups.Encoded} for the lists of row ids a caller supplies under each group's key.
 * @category models
 */
export const RivalGroups = S.Record(S.String, S.Array(S.String)).pipe(
  $I.annotate("RivalGroups", {
    description: "The ids of the rows that share each SKU, in file order, held once for the whole review"
  })
)
export type RivalGroups = typeof RivalGroups.Type
export declare namespace RivalGroups {
  /**
   * The `RivalGroups` shape as it is encoded.
   *
   * @see {@link RivalGroups} for the schema that reads this input.
   * @category models
   */
  export type Encoded = { readonly [key: string]: ReadonlyArray<string> }
}

/**
 * The ids of the rows a problem names as the rivals of its row: its group's ids without the row's own, in file order,
 * and none when the problem names no group.
 *
 * **When to use**
 *
 * For one row at a time, such as the rows a keep of that row leaves out.
 *
 * **Details**
 *
 * The same list a problem carried before the groups were held once: every other row with the SKU, or once a row of
 * the group is kept, the other rows kept or decided on purpose.
 *
 * **Gotchas**
 *
 * Each call walks its whole group. Calling it for every row of a large group costs the square of its size.
 *
 * **Example** (Name the other rows of a group)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { rivalsNamed } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const groups = { "sku:AAA-0001": ["row-2", "row-3", "row-4"] }
 * rivalsNamed({ rivals: O.some("sku:AAA-0001"), groups, rowId: "row-3" }) // => ["row-2", "row-4"]
 * rivalsNamed({ rivals: O.none(), groups, rowId: "row-3" }) // => []
 * ```
 *
 * @category getters
 */
export const rivalsNamed = (input: {
  readonly rivals: O.Option<string>
  readonly groups: RivalGroups
  readonly rowId: string
}): ReadonlyArray<string> =>
  input.rivals.pipe(
    O.flatMap((key) => R.get(input.groups, key)),
    A.fromOption,
    A.flatten,
    A.filter((id) => id !== input.rowId)
  )

/**
 * The review's Review record.
 *
 * **Details**
 *
 * The whole review of one file.
 *
 * @see {@link Review.Encoded} for fields such as `mapping` and `unusedColumns`
 * @category models
 */
export class Review extends S.Opaque<Review, { readonly brand: unique symbol }>()(
  S.Struct({
    mapping: S.Array(ColumnMatch),
    unusedColumns: S.Array(UnusedColumn),
    rows: S.Array(ReviewedRow),
    rivalGroups: RivalGroups.pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, ReadonlyArray<string>>()))),
    totalRows: S.Array(S.Finite),
    counts: S.Struct({
      rows: S.Natural,
      fileRows: S.Natural,
      ready: S.Natural,
      needs: S.Natural,
      decision: S.Natural,
      cannot: S.Natural,
      out: S.Natural,
      already: S.Natural,
      updates: S.Natural
    }),
    fixed: S.Struct({ rows: S.Natural, cells: S.Natural }),
    sums: S.Struct({ fileStockValue: S.String, readyStockValue: S.String, readyQuantities: S.Array(UnitTotal) })
  }).pipe($I.annotate("Review", { description: "The review's Review record." }))
) {}
export declare namespace Review {
  /**
   * The `Review` shape as it is encoded.
   *
   * @see {@link Review} for the schema that checks fields such as `mapping` and `unusedColumns`
   * @category models
   */
  export interface Encoded {
    readonly mapping: ReadonlyArray<ColumnMatch.Encoded>
    /** The file's columns no field reads ("Internal Notes"), each with how many rows hold a value. Never stored. */
    readonly unusedColumns: ReadonlyArray<UnusedColumn.Encoded>
    readonly rows: ReadonlyArray<ReviewedRow.Encoded>
    /** The rows that share each SKU, once for the review: what a problem's `rivals` key names. */
    readonly rivalGroups: RivalGroups.Encoded
    /** Rows the file uses to add itself up. A check, never an item. */
    readonly totalRows: ReadonlyArray<number>
    readonly counts: {
      /** Items reviewed: one per row of the file. ready + needs + out + already add up to it. */
      readonly rows: number
      /** Rows of the file behind them, total rows not counted. */
      readonly fileRows: number
      readonly ready: number
      /** decision + cannot. */
      readonly needs: number
      /** Rows that wait for a proposal or a choice to be taken: Needs a decision. */
      readonly decision: number
      /** Rows that wait for a typed value: Cannot import. */
      readonly cannot: number
      readonly out: number
      readonly already: number
      /** Ready rows that replace a stored item, as the person chose; counted in `ready` too. */
      readonly updates: number
    }
    /**
     * What the form-only rules changed without the person ("fixed for you"): how many rows, and how many cells, among
     * the rows not left out and not already there. Each is listed in its row's `changes` with `how` "applied by a rule".
     */
    readonly fixed: { readonly rows: number; readonly cells: number }
    readonly sums: {
      /** Unit cost times quantity on hand over every row whose two values read, in US dollars as a decimal string. */
      readonly fileStockValue: string
      /** The same over the rows that would be imported. */
      readonly readyStockValue: string
      /** The quantities on hand of the rows that would be imported, one total per unit of measure. */
      readonly readyQuantities: ReadonlyArray<UnitTotal.Encoded>
    }
  }
}

/**
 * The most rows a sentence about a repeated SKU names. Past it, it says how many more there are.
 *
 * @category constants
 */
export const maxRowsNamed = 10

/**
 * What a row says when no rule gave it a sentence: a row that is not imported is still never without a reason.
 *
 * @category constants
 */
export const unreadReason = RowReason.cases.UnreadableValue.make({})

const emptyDecision: RowDecision = RowDecision.empty

/** What the person decided on a row: nothing, for a row they have not touched. */
const decidedFor: {
  (id: string): (decisions: SavedDecisions) => RowDecision
  (decisions: SavedDecisions, id: string): RowDecision
} = dual(2, (decisions: SavedDecisions, id: string): RowDecision =>
  O.match(R.get(decisions, id), { onNone: () => emptyDecision, onSome: identity })
)

/** Whether a proposal is in force for a row: the person accepted it, or it is a form-only rule fix nobody undid. */
const inForce: {
  (decision: RowDecision): (proposed: Proposal) => boolean
  (proposed: Proposal, decision: RowDecision): boolean
} = dual(
  2,
  (proposed: Proposal, decision: RowDecision): boolean =>
    A.contains(decision.accepted, proposed.field)
    || (proposalTraits(proposed.reading).lossless && !A.contains(decision.reverted, proposed.field))
)

const typedValue: {
  (field: Field): (decision: RowDecision) => O.Option<string>
  (decision: RowDecision, field: Field): O.Option<string>
} = dual(2, (decision: RowDecision, field: Field): O.Option<string> => R.get(decision.edits, field))

// What one row needs to say about the rows that share its SKU, in a size that does not grow with them: the group's
// key, the first rows to name, how many there are in all, and whether every one of them agrees with this row.
type RowRivals = {
  readonly group: string
  readonly places: ReadonlyArray<ReturnType<typeof placeOf>>
  readonly count: number
  readonly copies: boolean
}

// The key of a SKU's group, as `rivalGroups` and a problem's `rivals` hold it.
const rivalKey = (key: string): string => `sku:${key}`

/**
 * Where a row that shares its SKU with others stands, from its own decision alone
 *
 * **Details**
 *
 * Where one of the rows that share a SKU stands, from its own decision alone: left out by the person; kept over the
 * others; decided on purpose some other way (a typed value, or an answer on a stored item); or undecided, which is
 * also a row whose only decisions are fixes accepted, by a person or with a group, whenever they were accepted.
 *
 * @see {@link RivalStanding.Encoded} for the input alternatives including `"LeftOut"` and `"Kept"`
 * @category models
 */
export const RivalStanding = LiteralKit(["LeftOut", "Kept", "Decided", "Undecided"]).pipe(
  $I.annotate("RivalStanding", {
    description: "Where a row that shares its SKU with others stands, from its own decision alone"
  })
)
export type RivalStanding = typeof RivalStanding.Type
export declare namespace RivalStanding {
  /**
   * The `RivalStanding` shape as it is encoded.
   *
   * @see {@link RivalStanding} for the schema that distinguishes the cases including `"LeftOut"` and `"Kept"`
   * @category models
   */
  export type Encoded = "LeftOut" | "Kept" | "Decided" | "Undecided"
}

/**
 * A row's standing among the rows that share its SKU.
 *
 * **Example** (Accept a fix without deciding to keep the row)
 *
 * ```ts
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { standingOf } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * standingOf(RowDecision.fromFlags({ accepted: ["uom"] })) // => "Undecided"
 * ```
 *
 * @category getters
 */
export const standingOf = (decision: RowDecision): RivalStanding =>
  RowPlace.guards.LeftOut(decision.place)
    ? "LeftOut"
    : hasKeep(decision)
      ? "Kept"
      : !R.isEmptyReadonlyRecord(decision.edits) || !StoredChoice.guards.Undecided(decision.stored)
        ? "Decided"
        : "Undecided"

// Whether a row with this standing still contends for its SKU, as `amongRivals` reads it: a row the person left out
// never does, and while a row of the group is kept an undecided one does not either.
const contends: {
  (kept: boolean): (standing: RivalStanding) => boolean
  (standing: RivalStanding, kept: boolean): boolean
} = dual(
  2,
  (standing: RivalStanding, kept: boolean): boolean =>
    !RivalStanding.is.LeftOut(standing) && !(kept && RivalStanding.is.Undecided(standing))
)

/**
 * The rule for rows that share a SKU (decision 14 of the alchemy-domain brief): a keep is one decision, on the kept
 * row, and nothing is written on the others. While a row sharing the SKU holds a keep, an undecided rival is left out
 * by this rule (`leftOutFor`: the first kept rival in the order given). A rival the person left out stays out. A rival
 * kept or decided on purpose keeps its decision, so it and the kept row both still wait, as two kept rows do; with no
 * keep at all every row still in the file waits. `contenders` are the rivals this row still has to be told from; a
 * row with none is settled. A row the person left out is not asked about: the caller counts it out.
 *
 * **Example** (Leave a rival out only while it is undecided)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { amongRivals } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const kept = { standing: "Kept", row: 4 } as const
 * amongRivals({ own: "Undecided", rivals: [kept] }).leftOutFor // => O.some(kept)
 * amongRivals({ own: "Kept", rivals: [{ standing: "Undecided" }] }).contenders // => []
 * amongRivals({ own: "Kept", rivals: [kept] }).contenders.length // => 1
 * ```
 *
 * @category getters
 */
export const amongRivals = <Rival extends { readonly standing: RivalStanding }>(input: {
  readonly own: RivalStanding
  readonly rivals: ReadonlyArray<Rival>
}): { readonly leftOutFor: O.Option<Rival>; readonly contenders: ReadonlyArray<Rival> } => {
  const keeper = A.findFirst(input.rivals, (rival) => RivalStanding.is.Kept(rival.standing))
  const kept = RivalStanding.is.Kept(input.own) || O.isSome(keeper)
  return {
    leftOutFor: RivalStanding.is.Undecided(input.own) ? keeper : O.none(),
    contenders: A.filter(input.rivals, (rival) => contends(rival.standing, kept))
  }
}

/** Kinds that are a choice between things the screen already shows, even with no proposal attached. */
const choiceKinds: ReadonlyArray<ProblemKindId> = ["Clash", "Duplicate", "Changed", "Discontinued"]

// A stored suggestion beside a blocker does not change the row's outcome: a name nobody typed is still missing, and
// the row is counted under Cannot import with the suggestion offered beside it, until the person accepts it.
const toneOf: {
  (proposed: O.Option<Proposal>): (kind: ProblemKindId) => "Blocker" | "Decision"
  (kind: ProblemKindId, proposed: O.Option<Proposal>): "Blocker" | "Decision"
} = dual(2, (kind: ProblemKindId, proposed: O.Option<Proposal>): "Blocker" | "Decision" =>
  O.exists(proposed, (p) => O.isNone(proposalTraits(p.reading).suggestionId)) || A.contains(choiceKinds, kind)
    ? "Decision"
    : "Blocker"
)

const rivalProblems = ({
  rivals,
  sku,
  formatters
}: {
  readonly rivals: RowRivals
  readonly sku: string
  readonly formatters: Formatters
}): ReadonlyArray<Problem> => {
  // The first rows by name, then how many more: a SKU on thousands of rows would otherwise name them all.
  const { places, count, copies } = rivals
  const remaining = count - places.length
  const first = A.join(
    A.map(places, (place) => named(rowPlace(place))),
    ", "
  )
  const where = count > maxRowsNamed ? `${first} and ${formatters.count(count - maxRowsNamed)} more` : first
  // Rows that agree in every field are copies; rows that share only the SKU are two items clashing over it.
  return A.isReadonlyArrayNonEmpty(places)
    ? [
        Problem.make({
          kind: copies ? "Duplicate" : "Clash",
          tone: "Decision",
          field: O.some("sku"),
          reason: copies
            ? RowReason.cases.CopyOfRows.make({
                rivals: { places: A.map(places, (place) => RowLocation.make(place)), remaining }
              })
            : RowReason.cases.ClashingRows.make({
                sku: inCapitals(cellValue(sku)),
                rivals: { places: A.map(places, (place) => RowLocation.make(place)), remaining }
              }),
          ask: O.some("Type another SKU"),
          note: O.some(`${copies ? "copy of" : "also"} row ${where}`),
          rivals: O.some(rivals.group)
        })
      ]
    : []
}

/**
 * The problems of one row given the values it would be imported with. A value that still reads as the file has it
 * carries its proposal; a value the person typed does not. Values only the person can give come first, then the
 * choices (a stored item that differs, a repeated SKU), the form-only fixes last, so the screen asks for the thing
 * only the person knows before the one-click ones.
 */
const problemsOf: {
  (
    ctx: Context,
    values: R.ReadonlyRecord<Field, string>,
    rivals: O.Option<RowRivals>,
    changed: O.Option<Problem>
  ): (row: FileRow) => ReadonlyArray<Problem>
  (
    row: FileRow,
    ctx: Context,
    values: R.ReadonlyRecord<Field, string>,
    rivals: O.Option<RowRivals>,
    changed: O.Option<Problem>
  ): ReadonlyArray<Problem>
} = dual(
  5,
  (
    row: FileRow,
    ctx: Context,
    values: R.ReadonlyRecord<Field, string>,
    rivals: O.Option<RowRivals>,
    changed: O.Option<Problem>
  ): ReadonlyArray<Problem> => {
    const found = keepSome(fields, (field): O.Option<Problem> =>
      O.map(fault(ctx, field, values), (wrong): Problem => {
        // A value the person typed carries no proposal: only the file's own text is proposed for.
        const proposed =
          values[field] === row.file[field]
            ? O.filter(proposeFor(ctx, row, field), (p) => p.kind === wrong.kind)
            : O.none<Proposal>()
        const action = Wrong.$match(wrong, {
          Replace: ({ ask }) => ({ ask: O.some(ask) }),
          Pick: ({ ask, choices }) => ({ ask: O.some(ask), choices }),
          Formatting: () => ({ ask: O.none() })
        })
        return Problem.cases[toneOf(wrong.kind, proposed)].make({
          ...action,
          kind: wrong.kind,
          field: O.some(field),
          reason: wrong.reason,
          proposal: proposed
        })
      })
    )
    const key = skuKey({ sku: values.sku })
    const taken: ReadonlyArray<Problem> =
      Str.isNonEmpty(key) && ctx.isStored(key) && skuKey({ sku: row.file.sku }) !== key
        ? [
            Problem.make({
              kind: "Stored",
              tone: "Blocker",
              field: O.some("sku"),
              reason: RowReason.cases.SkuInUse.make({ sku: cellValue(values.sku) }),
              ask: O.some("Type another SKU")
            })
          ]
        : []
    const twice = A.flatMap(A.fromOption(rivals), (rivals) =>
      rivalProblems({ rivals, sku: values.sku, formatters: ctx.formatters })
    )
    const safe = (problem: Problem): boolean => O.exists(problem.proposal, (p) => proposalTraits(p.reading).lossless)
    return [...A.filter(found, (p) => !safe(p)), ...taken, ...A.fromOption(changed), ...twice, ...A.filter(found, safe)]
  }
)

/**
 * Whether a row's values make an item: only such a row is compared with a stored item with its SKU. A re-match that
 * makes the row stop reading (or start) changes how it compares, whatever its differences said.
 *
 * **Example** (Reject a row whose cost is written as a note)
 *
 * ```ts
 * import { readsAsItem } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const values = {
 *   sku: "BLT-0008", name: "Steel bolt", category: "components", uom: "EA", unitCost: "1.25", quantityOnHand: "8",
 *   description: "", reorderPoint: "", isActive: "", lotTracked: "", tags: "", firstReceivedOn: "",
 *   discontinuedOn: "", dimensions: "", vendors: ""
 * }
 * readsAsItem(values) // => true
 * readsAsItem({ ...values, unitCost: "call for price" }) // => false
 * ```
 *
 * @category predicates
 */
export const readsAsItem = (values: R.ReadonlyRecord<Field, string>): boolean => O.isSome(toItem(values))

const readItemFields = (values: R.ReadonlyRecord<Field, string>) => {
  const blank = (field: Field): boolean => isBlank(values[field])
  const category = categoryFromWord(values.category)
  const uom = A.findFirst(uoms, (candidate) => candidate === values.uom)
  const cost = readUnitCost(values.unitCost)
  const quantity = blank("quantityOnHand") ? O.some(0) : readCount(values.quantityOnHand)
  // An empty optional cell reads, as no value: the outer Option says whether the cell reads, the inner whether it holds one.
  const reorder = blank("reorderPoint") ? O.some(O.none<number>()) : O.map(readCount(values.reorderPoint), O.some)
  const flag: {
    (byDefault: boolean): (field: "isActive" | "lotTracked") => O.Option<boolean>
    (field: "isActive" | "lotTracked", byDefault: boolean): O.Option<boolean>
  } = dual(2, (field: "isActive" | "lotTracked", byDefault: boolean): O.Option<boolean> =>
    blank(field)
      ? O.some(byDefault)
      : values[field] === "true"
        ? O.some(true)
        : values[field] === "false"
          ? O.some(false)
          : O.none()
  )
  const active = flag("isActive", true)
  const lot = flag("lotTracked", false)
  const date = (field: DateField) => (blank(field) ? O.some(O.none()) : O.map(readDate(values[field]), O.some))
  const received = date("firstReceivedOn")
  const discontinued = date("discontinuedOn")
  return O.all({
    category,
    uom,
    unitCost: cost,
    quantityOnHand: quantity,
    reorderPoint: reorder,
    active,
    lotTracked: lot,
    firstReceivedOn: received,
    discontinued
  })
}

const readItemDetails = (values: R.ReadonlyRecord<Field, string>) => {
  const dimensions = readDimensions(values.dimensions)
  const vendors = readVendors(values.vendors)
  if (!wasRead(dimensions) || !wasRead(vendors) || preferredOf(vendors.value).length > 1) return O.none()
  return O.some({ dimensions: dimensions.value, vendors: vendors.value })
}

const hasItemText = (values: R.ReadonlyRecord<Field, string>): boolean => {
  const tags = canonicalTags(values.tags)
  return (
    ItemFields.isSku(values.sku)
    && ItemFields.isName(values.name)
    && !hasSpacesRound(values.name)
    && (tags === values.tags || Str.isEmpty(tags))
  )
}

/**
 * The item a row's values make, or none when one of them does not read. Empty optional cells take the brief's
 * defaults: quantity on hand 0, active true, lot tracked false.
 */
const toItem = (values: R.ReadonlyRecord<Field, string>): O.Option<ItemFields> => {
  if (!hasItemText(values)) return O.none()
  const fields = readItemFields(values)
  if (O.isNone(fields)) return O.none()
  const { active, discontinued, ...item } = fields.value
  if (active && O.isSome(discontinued)) return O.none()
  return O.map(readItemDetails(values), (details) =>
    ItemFields.make({
      ...item,
      ...details,
      sku: values.sku,
      name: values.name,
      description: isBlank(values.description) ? O.none() : O.some(values.description),
      stocking: stockingOf({ isActive: active, discontinuedOn: discontinued }),
      tags: tagsOf(values.tags)
    })
  )
}

/** Where a stored item and the file's row differ, field by field, as cell text. */
const differences: {
  (item: ItemFields): (stored: ItemFields) => ReadonlyArray<StoredDifference>
  (stored: ItemFields, item: ItemFields): ReadonlyArray<StoredDifference>
} = dual(2, (stored: ItemFields, item: ItemFields): ReadonlyArray<StoredDifference> => {
  const was = itemText(stored)
  const now = itemText(item)
  return keepSome(fields, (field) =>
    was[field] === now[field] ? O.none() : StoredDifference.makeOption({ field, stored: was[field], file: now[field] })
  )
})

/** Unit cost times quantity on hand over the rows where both read, in ten-thousandths of a dollar. */
const stockValue = (rows: ReadonlyArray<ReviewedRow>): string =>
  unitsToDecimal(
    A.reduce(rows, 0n, (total, row) => {
      const cost = readUnitCost(row.values.unitCost)
      const quantity = isBlank(row.values.quantityOnHand) ? O.some(0) : readCount(row.values.quantityOnHand)
      return O.isSome(cost) && O.isSome(quantity) ? total + decimalUnits(cost.value) * BigInt(quantity.value) : total
    })
  )

// Where a reviewed row stands before its record is made: left out, already there, waiting on the person, or ready with
// the item it reads as. Made and read in memory only.
type Standing = Data.TaggedEnum<{
  readonly Out: {}
  readonly Already: {}
  readonly Waiting: {}
  readonly Ready: { readonly item: ItemFields }
}>
const Standing = Data.taggedEnum<Standing>()

/**
 * Why a row is left out when another row with its SKU was kept: the sentence names the kept row, and the SKU where the
 * two rows say different things.
 *
 * **Example** (Name the kept row that this row copies)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { RowLocation } from "@inventory/catalog-contract/Import/values/RowReason.value"
 * import { leftOutForKept } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const kept = RowLocation.make({ rowNumber: 4, label: O.none() })
 * const reason = leftOutForKept({ sku: "ABC-0001", kept, copy: true })
 * reason._tag === "KeptCopy" && reason.kept.rowNumber // => 4
 * ```
 *
 * @category constructors
 */
export const leftOutForKept = (input: {
  readonly sku: string
  readonly kept: RowLocation
  readonly copy: boolean
}): RowReason =>
  input.copy
    ? RowReason.cases.KeptCopy.make({ kept: input.kept })
    : RowReason.cases.KeptClash.make({ sku: inCapitals(input.sku), kept: input.kept })

const standingFor = ({
  out,
  already,
  problems,
  item
}: {
  readonly out: boolean
  readonly already: boolean
  readonly problems: ReadonlyArray<Problem>
  readonly item: O.Option<ItemFields>
}): Standing => {
  if (out) return Standing.Out()
  if (already) return Standing.Already()
  if (A.isReadonlyArrayNonEmpty(problems)) return Standing.Waiting()
  return O.match(item, { onNone: () => Standing.Waiting(), onSome: (item) => Standing.Ready({ item }) })
}

const actedOn = (decision: RowDecision): boolean =>
  !R.isEmptyReadonlyRecord(decision.edits)
  || A.isReadonlyArrayNonEmpty(decision.accepted)
  || StoredChoice.guards.Replace(decision.stored)

const alreadyStored = (input: {
  readonly storedItem: O.Option<ItemFields>
  readonly sku: string
  readonly item: O.Option<ItemFields>
  readonly differs: boolean
  readonly decision: RowDecision
}): boolean => {
  if (O.isNone(input.storedItem) || !ItemFields.isSku(input.sku)) return false
  if (O.isNone(input.item)) return !actedOn(input.decision)
  return !input.differs || StoredChoice.guards.Keep(input.decision.stored)
}

/**
 * Reviews the file. Every row lands in exactly one of four places and the counts add up to the rows. A row is ready
 * only when every value reads exactly as an item stores it, through the file's own text, a form-only rule fix nobody
 * undid, or a decision the person made. Two rows with one SKU are both held until the person keeps one: the keep is
 * that row's decision alone, and the others are left out by `amongRivals`, each naming the kept row. A row whose
 * SKU reads and is stored is already there when it says what is stored, and also when another of its cells does not
 * read yet: the item is stored and the row adds nothing. The exception is a row the person acted on (a typed value,
 * an accepted proposal, or Replace): it waits and shows the cell that does not read (DECISIONS.md, "A stored SKU that
 * reads, with another cell that does not, on a row the person acted on"). When a row reads as an item that says
 * something else it waits for the person to keep the stored item or replace it, and nothing stored changes without
 * that.
 *
 * @category getters
 */
export const review = (input: {
  readonly formatters: Formatters
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  /** The organization's items that share a SKU with a row of the file, whole; any other of them may be here too. */
  readonly storedItems: ReadonlyArray<ItemFields>
  /**
   * The SKU keys of the organization's items that `storedItems` leaves out: a SKU typed over a row's own is refused
   * when an item has it. None when `storedItems` holds every item a row can name.
   */
  readonly takenKeys: ReadonlyArray<string>
  /**
   * The ids (`rowId`) of rows an earlier confirm of this same import created. They are already there, whatever
   * their SKU.
   */
  readonly createdIds: ReadonlyArray<string>
  /** How a row becomes items: `itemsOfRow`, unless a test tries a file whose rows hold several. */
  readonly itemsOf: ItemsOfRow
  /**
   * The import's stored suggestions (`ImportView.suggestions`). Each becomes a proposal on its row that waits for
   * the person; the screen and the server pass the same list, so both see the same proposals.
   */
  readonly suggestions: ReadonlyArray<Suggestion>
}): Review => {
  const ctx = makeContext(input)
  const created = HashSet.fromIterable(input.createdIds)
  const decisionForRow = (row: FileRow): RowDecision => decidedFor(input.decisions, row.id)

  const storedFor = ({
    mine,
    key,
    sourceSku
  }: {
    readonly mine: boolean
    readonly key: string
    readonly sourceSku: string
  }): O.Option<ItemFields> =>
    !mine && Str.isNonEmpty(key) && skuKey({ sku: sourceSku }) === key ? ctx.storedOf(key) : O.none<ItemFields>()

  const storedStatus = ({
    row,
    key,
    values,
    decision
  }: {
    readonly row: FileRow
    readonly key: string
    readonly values: R.ReadonlyRecord<Field, string>
    readonly decision: RowDecision
  }) => {
    const mine = HashSet.has(created, row.id)
    // The file's own SKU is stored. Compared by key, so a SKU whose spaces were trimmed is still the file's SKU.
    const storedItem = storedFor({ mine, key, sourceSku: row.file.sku })
    const item = toItem(values)
    // It differs only when the row reads as an item and that item says something else than what is stored: then it
    // asks. A row whose SKU reads and is stored, with another cell that does not read yet, is already there all the
    // same: the item is stored, nothing in the row is compared, and nothing stored changes. Two things keep such a
    // row waiting: a SKU that does not read yet as written (lower case, with its proposal open), until it reads, and
    // the person's own act on the row.
    const stored = O.isSome(storedItem) && O.isSome(item) ? differences(storedItem.value, item.value) : []
    const differs = A.isReadonlyArrayNonEmpty(stored)
    const replace = differs && StoredChoice.guards.Replace(decision.stored)
    // What the person did to this row stands: a row they typed a value on, accepted a proposal on, or chose to
    // replace the stored item with, is not put away as already there because a cell of it does not read. It waits
    // and shows that cell. An accepted proposal counts as a typed value does: the same SKU reached either way gives
    // the same outcome. Decided in DECISIONS.md: "A stored SKU that reads, with another cell that does not, on a row
    // the person acted on".
    const already = mine || alreadyStored({ storedItem, sku: values.sku, item, differs, decision })
    return {
      item,
      stored,
      comparedSku: O.map(storedItem, skuKey),
      replace,
      already,
      mine,
      keptStored: differs && StoredChoice.guards.Keep(decision.stored)
    }
  }

  const first = A.map(ctx.rows, (row) => {
    const decision = decisionForRow(row)
    const proposals = keepSome(fields, (field) => proposeFor(ctx, row, field))
    const resolved = ofEachField((field): { readonly value: string; readonly change: O.Option<Change> } => {
      const typed = typedValue(decision, field)
      const proposed = A.findFirst(proposals, (p) => p.field === field)
      const text = row.file[field]
      if (O.isSome(typed)) {
        const to = canonical(field, typed.value)
        return {
          value: to,
          change: to === text ? O.none() : O.some(Change.cases.Typed.make({ field, from: text, to }))
        }
      }
      if (O.isSome(proposed) && inForce(proposed.value, decision)) {
        const p = proposed.value
        const accepted = A.contains(decision.accepted, field)
        const proposal = {
          field,
          from: text,
          to: p.to,
          basis: p.basis,
          confidence: O.some(proposalTraits(p.reading).confidence)
        }
        // In force without an accept only when it is a form-only rule's fix: `inForce` says so.
        const change = accepted
          ? Change.cases.AcceptedProposal.make({ ...proposal, source: p.by })
          : Change.cases.AppliedByRule.make(proposal)
        return { value: p.to, change: O.some(change) }
      }
      return { value: text, change: O.none() }
    })
    const values = ofEachField((field) => resolved[field].value)
    const changes = A.filterMap(
      fields,
      Filter.fromPredicateOption((field) => resolved[field].change)
    )
    const key = skuKey({ sku: values.sku })
    return {
      ...storedStatus({ row, key, values, decision }),
      row,
      decision,
      proposals,
      values,
      changes,
      key,
      rivalStanding: standingOf(decision),
      out: RowPlace.guards.LeftOut(decision.place)
    }
  })

  // One item per SKU: rows that share a key are rivals, whatever the person has done to them so far.
  const groups = A.groupBy(
    A.filter(first, (entry) => Str.isNonEmpty(entry.key) && !entry.already),
    (entry) => rivalKey(entry.key)
  )
  type Entry = (typeof first)[number]
  // `amongRivals` for a whole group at once, in one pass over it, so a SKU on thousands of rows costs thousands of
  // steps and not their square. While a row of the group is kept, the kept row's undecided rivals are left out for the
  // first kept row, and only the rows kept or decided on purpose still contend and are named; with no keep every row
  // still in the file contends and every row is named.
  const sides = R.map(groups, (group) => {
    const keeper = A.findFirst(group, (other) => RivalStanding.is.Kept(other.rivalStanding))
    const kept = O.isSome(keeper)
    // Once a row is kept, the rows left out for it are no longer in question: only the ones still contending are named.
    const named = kept ? A.filter(group, (other) => contends(other.rivalStanding, kept)) : group
    // Whether the named rows all agree in every field: then a row agrees with all of them as soon as it agrees with the
    // first, and when they do not, no row agrees with all the others (`sameValues` is an equivalence).
    const lead = A.head(named)
    return {
      keeper,
      named,
      lead,
      // Whether a row with this standing is among the named rows, and whether it still contends.
      isNamed: (standing: RivalStanding): boolean => !kept || contends(standing, kept),
      isContender: (standing: RivalStanding): boolean => contends(standing, kept),
      alike: !O.exists(lead, (head) => A.some(named, (other) => !sameValues(head.values, other.values))),
      contenders: A.countBy(group, (other) => contends(other.rivalStanding, kept))
    }
  })
  const rivalsOf = (entry: Entry) => {
    // A row already there is skipped whatever its rivals hold.
    const side = O.filter(R.get(sides, rivalKey(entry.key)), () => !entry.already)
    return O.match(side, {
      onNone: () => ({ keeper: O.none<Entry>(), rivals: O.none<RowRivals>(), contending: false }),
      onSome: (side) => {
        const own = entry.rivalStanding
        const listed = side.isNamed(own)
        // Left out by the keep of another row with its SKU: the first kept row, while this row is undecided (a row
        // the person left out is not undecided).
        const keeper = O.filter(side.keeper, () => RivalStanding.is.Undecided(own))
        const shown = A.filter(A.take(side.named, maxRowsNamed + 1), (other) => other.row.id !== entry.row.id)
        const rivals: RowRivals = {
          group: rivalKey(entry.key),
          places: A.map(A.take(shown, maxRowsNamed), (other) => placeOf(other.row)),
          count: side.named.length - (listed ? 1 : 0),
          copies: side.alike && (listed || O.exists(side.lead, (head) => sameValues(entry.values, head.values)))
        }
        return {
          keeper,
          rivals: O.some(rivals),
          contending: side.contenders - (side.isContender(own) ? 1 : 0) > 0
        }
      }
    })
  }

  const storedProblem = (entry: Entry): O.Option<Problem> => {
    const sku = cellValue(entry.values.sku)
    const storedUnit = O.match(
      A.findFirst(entry.stored, (diff) => Field.is.uom(diff.field)),
      {
        onNone: () => entry.values.uom,
        onSome: (diff) => diff.stored
      }
    )
    return A.isReadonlyArrayNonEmpty(entry.stored) && StoredChoice.guards.Undecided(entry.decision.stored)
      ? Problem.makeOption({
          kind: "Changed",
          tone: "Decision",
          field: O.some("sku"),
          // Every field that differs, as Items holds it beside the file's value, so the person sees what a replace
          // writes over before choosing.
          reason: RowReason.cases.StoredDiffers.make({
            sku,
            differences: A.map(entry.stored, (diff) => ({
              field: diff.field,
              stored: comparedValue({ field: diff.field, text: diff.stored, unit: storedUnit }),
              file: comparedValue({ field: diff.field, text: diff.file, unit: entry.values.uom })
            }))
          }),
          ask: O.none(),
          choices: ["Keep", "Replace"],
          note: O.some(`${plural(entry.stored.length, "value differs", "values differ")}`)
        })
      : O.none()
  }

  type RowProjection = {
    readonly entry: Entry
    readonly standing: Standing
    readonly keeper: O.Option<Entry>
    readonly reason: O.Option<RowReason>
    readonly problems: ReadonlyArray<Problem>
  }
  const rowFields = ({ entry, standing, keeper, reason, problems }: RowProjection) => {
    const waits = Standing.$is("Waiting")(standing)
    const shown = waits ? problems : []
    return {
      rowNumber: entry.row.rowNumber,
      part: entry.row.part,
      id: entry.row.id,
      file: entry.row.file,
      values: entry.values,
      proposals: entry.proposals,
      problems: shown,
      kept: hasKeep(entry.decision),
      leftOutFor: O.map(keeper, (kept) => kept.row.id),
      changes: entry.changes,
      stored: entry.stored,
      comparedSku: entry.comparedSku,
      reason,
      // Every problem of a row that waits, in the order the screen asks them: a row with two names both.
      reasons:
        waits && A.isReadonlyArrayNonEmpty(problems)
          ? A.dedupeWith(
              A.map(problems, (problem) => problem.reason),
              RowReason.equivalence
            )
          : A.fromOption(reason)
    }
  }

  const rowFor = (projection: RowProjection): ReviewedRow => {
    const { entry, standing } = projection
    const fields = rowFields(projection)
    const item = Standing.$is("Ready")(standing) ? O.some(standing.item) : O.none<ItemFields>()
    if (O.isSome(item)) {
      return ReviewedReady.make({ ...fields, item, update: entry.replace })
    }
    const blocked = { ...fields, item }
    if (Standing.$is("Out")(standing)) return ReviewedOut.make(blocked)
    if (Standing.$is("Already")(standing)) return ReviewedAlready.make(blocked)
    return A.isReadonlyArrayEmpty(fields.problems) || A.some(fields.problems, (problem) => problem.tone === "Blocker")
      ? ReviewedCannot.make(blocked)
      : ReviewedDecision.make(blocked)
  }

  const rows = A.map(first, (entry): ReviewedRow => {
    const { keeper, rivals, contending } = rivalsOf(entry)
    const sku = cellValue(entry.values.sku)
    const changed = storedProblem(entry)
    const all = problemsOf(entry.row, ctx, entry.values, rivals, changed)
    const twice = (problem: Problem): boolean => problem.kind === "Duplicate" || problem.kind === "Clash"
    const problems = A.filter(all, (problem) => !twice(problem) || contending)
    const standing = standingFor({
      out: entry.out || O.isSome(keeper),
      already: entry.already,
      problems,
      item: entry.item
    })
    const reason = Standing.$match(standing, {
      Out: () =>
        keeper.pipe(
          O.match({
            onNone: () => RowReason.cases.LeftOut.make({}),
            onSome: (kept) =>
              leftOutForKept({
                sku,
                kept: RowLocation.make(placeOf(kept.row)),
                copy: sameValues(entry.values, kept.values)
              })
          }),
          O.some
        ),
      Already: () =>
        O.some(
          entry.mine
            ? RowReason.cases.PreviouslyImported.make({})
            : entry.keptStored
              ? RowReason.cases.KeptStored.make({ sku })
              : RowReason.cases.AlreadyThere.make({ sku })
        ),
      // A row that waits with no problem left still has a reason: one that does not read as an item.
      Waiting: () =>
        A.head(problems).pipe(
          O.map((problem) => problem.reason),
          O.orElse(() => O.some(unreadReason))
        ),
      Ready: () => O.none()
    })
    return rowFor({ entry, standing, keeper, reason, problems })
  })

  const ready = A.filter(rows, ReviewedRow.guards.Ready)
  const readyItems = A.map(ready, (row) => row.item.value)
  const readyQuantities = keepSome(uoms, (unit): O.Option<UnitTotal> => {
    const inUnit = A.filter(readyItems, (item) => item.uom === unit)
    return A.isReadonlyArrayEmpty(inUnit)
      ? O.none()
      : O.some(UnitTotal.make({ unit, quantity: A.reduce(inUnit, 0, (total, item) => total + item.quantityOnHand) }))
  })
  const byRule = A.map(A.filter(rows, ReviewedRow.isAnyOf(["Ready", "Decision", "Cannot"])), (row) =>
    A.countBy(row.changes, Change.guards.AppliedByRule)
  )

  return Review.make({
    mapping: ctx.mapping,
    unusedColumns: ctx.unusedColumns,
    rows,
    rivalGroups: R.map(sides, (side) => A.map(side.named, (other) => other.row.id)),
    totalRows: A.map(ctx.totals, (row) => row.rowNumber),
    counts: {
      rows: rows.length,
      fileRows: ctx.fileRows,
      ready: A.countBy(rows, ReviewedRow.guards.Ready),
      needs: A.countBy(rows, ReviewedRow.isAnyOf(["Decision", "Cannot"])),
      decision: A.countBy(rows, ReviewedRow.guards.Decision),
      cannot: A.countBy(rows, ReviewedRow.guards.Cannot),
      out: A.countBy(rows, ReviewedRow.guards.Out),
      already: A.countBy(rows, ReviewedRow.guards.Already),
      updates: A.countBy(rows, (row) => row.update)
    },
    fixed: {
      rows: A.countBy(byRule, (cells) => cells > 0),
      cells: Num.sumAll(byRule)
    },
    sums: {
      fileStockValue: stockValue(rows),
      readyStockValue: stockValue(ready),
      readyQuantities
    }
  })
}

/**
 * The first open problem of a row for the values on screen, with its proposal when the value is still the file's.
 * The review screen calls this after the person types a value, so the next thing wrong with the row shows at once.
 * It sees one row: a SKU typed to match another row's is caught by `review` on the next pass and by the commit.
 *
 * **Details**
 *
 * The problem comes with the one group its `rivals` key names, if any: the other rows whose file SKU is the one the
 * row now reads, so `rivalsNamed` reads a rechecked problem as it reads the review's.
 *
 * @category getters
 */
export const recheckRow = (input: {
  readonly formatters: Formatters
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly takenKeys: ReadonlyArray<string>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
}): ((row: {
  readonly id: string
  readonly values: R.ReadonlyRecord<string, string>
}) => O.Option<{ readonly problem: Problem; readonly rivalGroups: RivalGroups }>) => {
  const ctx = makeContext(input)
  // Keyed by plain text: the screen asks by the key its region holds for the row.
  const byId: R.ReadonlyRecord<string, (typeof ctx.rows)[number]> = R.fromIterableBy(ctx.rows, (row) => row.id)
  const byKey = A.groupBy(
    A.filter(ctx.rows, (row) => Str.isNonEmpty(skuKey({ sku: row.file.sku }))),
    (row) => rivalKey(skuKey({ sku: row.file.sku }))
  )
  return (row) => {
    const known = R.get(byId, row.id)
    if (O.isNone(known)) return O.none()
    // A field the screen's row has no value for reads as an empty cell.
    const values = ofEachField((field) => {
      const text = O.getOrElse(R.get(row.values, field), () => emptyText)
      return text === known.value.file[field] ? text : canonical(field, text)
    })
    // One row's rivals, walked once for this one check.
    const group = rivalKey(skuKey({ sku: values.sku }))
    const others = R.get(byKey, group).pipe(
      O.toArray,
      A.flatten,
      A.filter((other) => other.id !== row.id)
    )
    const rivals: RowRivals = {
      group,
      places: A.map(A.take(others, maxRowsNamed), placeOf),
      count: others.length,
      copies: A.every(others, (other) => sameValues(values, other.file))
    }
    return O.map(A.head(problemsOf(known.value, ctx, values, O.some(rivals), O.none())), (problem) => ({
      problem,
      rivalGroups: O.match(problem.rivals, {
        onNone: () => R.empty<string, ReadonlyArray<string>>(),
        onSome: (key) =>
          R.singleton(
            key,
            A.map(others, (other) => other.id)
          )
      })
    }))
  }
}

/**
 * The draft a new import starts with. With `mode` "Propose" every lossless rule fix is held back, so nothing
 * from the file is changed until the person takes it; with "apply" the draft is empty and the fixes are in force.
 *
 * **Details**
 *
 * A file whose row 18 has a form-only rule fix for its unit ("bx"): the fix is held back for the person.
 *
 * **Example** (Hold a form-only unit fix when fixes must be proposed)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { itemsOfRow } from "@inventory/catalog-domain/Review/Review.rules"
 * import { firstDecisions } from "@inventory/catalog-domain/Review/Review.rules"
 *
 * const table = StagedTable.make({
 *   fileName: "items.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
 *   rows: [StagedRow.make({ rowNumber: 18, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
 * })
 * const input = { table, choices: [], itemsOf: itemsOfRow }
 * const proposed = firstDecisions({ ...input, mode: "Propose" })
 *
 * proposed["row-18"]?.reverted // => ["uom"]
 * firstDecisions({ ...input, mode: "Apply" }) // => {}
 * ```
 *
 * @category getters
 */
export const firstDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly mode: RuleFixMode
  readonly itemsOf: ItemsOfRow
}): SavedDecisions => {
  if (RuleFixMode.is.Apply(input.mode)) return R.empty()
  const current = review({
    formatters: englishReviewFormatters,
    ...input,
    decisions: {},
    storedItems: [],
    takenKeys: [],
    createdIds: [],
    suggestions: []
  })
  return R.fromEntries(
    keepSome(current.rows, (row) => {
      const safe = A.map(
        A.filter(row.proposals, (proposal) => proposalTraits(proposal.reading).lossless),
        (proposal) => proposal.field
      )
      return A.isReadonlyArrayEmpty(safe)
        ? O.none()
        : O.some([row.id, RowDecision.fromParts({ reverted: safe })] as const)
    })
  )
}

/**
 * Counts what needed a decision at staging, before any member's choices or comparisons to stored items.
 *
 * @category getters
 */
export const needsAtStart = ({
  table,
  itemsOf
}: {
  readonly table: StagedTable
  readonly itemsOf: ItemsOfRow
}): number =>
  review({
    formatters: englishReviewFormatters,
    table,
    choices: [],
    decisions: firstDecisions({ table, choices: [], mode: ruleFixes, itemsOf }),
    storedItems: [],
    takenKeys: [],
    createdIds: [],
    suggestions: [],
    itemsOf
  }).counts.needs

/**
 * Carries a draft over a change of columns: a lossless fix that did not exist before is held
 * back the same way the first draft holds them, and what the person already decided is kept as it is.
 *
 * @category combinators
 */
export const carryDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  readonly mode: RuleFixMode
  readonly itemsOf: ItemsOfRow
}): SavedDecisions => {
  const fresh = firstDecisions(input)
  const kept = input.decisions
  return R.fromIterableWith(A.dedupe([...R.keys(fresh), ...R.keys(kept)]), (id) => {
    const before = decidedFor(kept, id)
    const held = decidedFor(fresh, id).reverted
    const reverted = A.dedupe([...before.reverted, ...A.filter(held, (field) => !A.contains(before.accepted, field))])
    return [id, Struct.assign(before, { reverted })] as const
  })
}
