/**
 * The review of a file of inventory items: one pure function that turns the staged table, the column choices and the
 * person's decisions into rows that are ready, need a decision, cannot be imported as written, are left out or are
 * already there. The screen and the commit both call `review`, so the server can never write a row the screen
 * refused. The one thing a reader must not break: nothing here changes a value without saying so. A different reading
 * of a cell is in force only through a decision the person made or, with `ruleFixes` set to "apply", through a
 * form-only rule with one reading (spaces, capitals, a "$", yes for true), which is listed as a change, counted in
 * `fixed` and undone by one decision.
 *
 * Each rule is one kind of problem (`problemKinds`), one check (`fault`) and at most one proposal (`proposeFor`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  Change,
  acceptedProposal,
  appliedByRule,
  typedChange
} from "@inventory/catalog-contract/Import/values/Change.value"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { Confidence } from "@inventory/catalog-contract/Import/values/Confidence.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision, decisionOf, nothingDecided } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { hasKeep, isLeftOut } from "@inventory/catalog-contract/Import/values/RowPlace.value"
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
import { SuggestionByKind } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { categories } from "@inventory/catalog-contract/values/Category.value"
import { Field, fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

import { plural } from "../Words.rules.ts"
import { RowStatus } from "../values/RowStatus.value.ts"
import {
  canonicalTags,
  emptyText,
  itemText,
  named,
  readCount,
  readDate,
  readDimensions,
  readUnitCost,
  readVendors,
  tagsOf,
  wasRead,
  wholeNumber
} from "./CellReading.rules.ts"
import { canonical, cellValue, hasSpacesRound, inCapitals, isBlank, isSku, sameValues } from "./CellRules.rules.ts"
import { keepSome } from "./Mapping.rules.ts"
import type { Context, FileRow } from "./internal/context.ts"
import { makeContext, ofEachField, preferredOf } from "./internal/context.ts"
import { fault } from "./internal/faults.ts"
import { proposeFor } from "./internal/proposals.ts"
import { DateField } from "./values/DateField.value.ts"
import { RowItem } from "./values/RowItem.value.ts"
import { RowPart } from "./values/RowPart.value.ts"

export { RowItem } from "./values/RowItem.value.ts"
export { RowPart } from "./values/RowPart.value.ts"

/**
 * Whether the rules' form-only fixes (spaces round a SKU or a name, "bx" for BX, a "$" before a cost, yes for true,
 * a date written out, tags in capitals, a category in capitals) wait for the person ("propose") or arrive in force,
 * listed and undoable ("apply"). One line to switch: the review screen and the server both read it.
 */
export const ruleFixes: "propose" | "apply" = "apply"

/**
 * Where an item is, as a sentence names it after "row": the row's number, and the file's word for the item when
 * the row holds several. A row that is one item reads as it always did.
 *
 * @example
 * rowPlace({ rowNumber: 8 }) // "8"
 * rowPlace({ rowNumber: 8, label: "Feb" }) // "8 · Feb"
 */
export const rowPlace = (input: { readonly rowNumber: number; readonly label: O.Option<string> }): string =>
  O.match(O.filter(input.label, Str.isNonEmpty), {
    onNone: () => `${input.rowNumber}`,
    onSome: (label) => `${input.rowNumber} · ${label}`
  })

/** Where an item of the file is, for a sentence: its row, and its word when its row holds several. */
const placeOf = (row: { readonly rowNumber: number; readonly part: O.Option<RowPart> }): string =>
  rowPlace({ rowNumber: row.rowNumber, label: O.map(row.part, (part) => part.label) })

/**
 * How one row of the file becomes items: given the row as staged and its values by field as the columns read
 * them, the items it holds. A file with a quantity column per month, or a row that lists two lots, returns one
 * item per month or lot (parts 1, 2, ...). A row that holds none returns nothing and is still one entry, part 0,
 * with the reason its values give: never dropped.
 */
export type ItemsOfRow = (input: {
  readonly row: StagedRow
  readonly file: Readonly<Record<Field, string>>
}) => ReadonlyArray<RowItem>

/** The example's file: each row is one item. */
export const oneItemPerRow: ItemsOfRow = ({ file }) => [RowItem.make({ part: O.none(), file }, { disableChecks: true })]

/**
 * How this project's files turn rows into items. One line to change, like `ruleFixes`: the review screen and the
 * server both review with it (the server through `ItemsOfRow` in `packages/catalog/domain/src/Review/ItemsOfRow.reference.ts`, which defaults to it).
 */
export const itemsOfRow: ItemsOfRow = oneItemPerRow

/**
 * What a review knows of a file nothing has happened to yet: no row an earlier confirm of it created, each row read
 * as items by `itemsOfRow`, and no stored suggestion. A caller that has none of the three spreads it into `review`.
 */
export const noHistory: {
  readonly createdIds: ReadonlyArray<string>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
} = { createdIds: [], itemsOf: itemsOfRow, suggestions: [] }

/**
 * The kinds of problem a row can have. The label is the tag on screen: one or two words, because every kind with
 * rows is a filter above the table and the screen has a budget of words. The full sentence is `Problem.message`.
 * `tone` is the kind's usual one; each problem carries its own (`Problem.tone`), since a SKU in lower case is a
 * decision and a SKU "ab-12" is a blocker.
 */
export const problemKinds = [
  { id: "missing", label: "Missing", tone: "blocker" },
  { id: "column", label: "No column", tone: "blocker" },
  { id: "stored", label: "SKU in use", tone: "blocker" },
  { id: "sku", label: "SKU", tone: "blocker" },
  { id: "name", label: "Name", tone: "blocker" },
  { id: "category", label: "Category", tone: "blocker" },
  { id: "uom", label: "Unit", tone: "blocker" },
  { id: "cost", label: "Cost", tone: "blocker" },
  { id: "number", label: "Number", tone: "blocker" },
  { id: "dimensions", label: "Dimensions", tone: "blocker" },
  { id: "vendors", label: "Vendors", tone: "blocker" },
  { id: "boolean", label: "True or false", tone: "decision" },
  { id: "date", label: "Date", tone: "decision" },
  { id: "discontinued", label: "Discontinued", tone: "decision" },
  { id: "tags", label: "Tags", tone: "decision" },
  { id: "spaces", label: "Spaces", tone: "decision" },
  { id: "changed", label: "Stored differs", tone: "decision" },
  { id: "clash", label: "SKU clash", tone: "decision" },
  { id: "duplicate", label: "Copy", tone: "decision" }
] as const
/** The id of one kind of problem (`problemKinds`): what a row's problem is filed under on the screen and in the API. */
export const ProblemKindId = LiteralKit(A.map(problemKinds, (kind) => kind.id)).annotate({
  identifier: "ProblemKindId",
  description: "The kind under which a row problem or proposal is filed."
})
/** The decoded kind of a row problem or proposal. */
export type ProblemKindId = typeof ProblemKindId.Type
/** A problem kind on the wire. */
export declare namespace ProblemKindId {
  export type Encoded =
    | "missing"
    | "column"
    | "stored"
    | "sku"
    | "name"
    | "category"
    | "uom"
    | "cost"
    | "number"
    | "dimensions"
    | "vendors"
    | "boolean"
    | "date"
    | "discontinued"
    | "tags"
    | "spaces"
    | "changed"
    | "clash"
    | "duplicate"
}
const isItemName = S.is(ItemFields.fields.name)

/** A change to one cell that a rule proposes, with who proposes it, how sure it is and the evidence. */
export class Proposal extends S.Opaque<Proposal, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field,
    kind: ProblemKindId,
    to: S.String,
    by: SuggestionByKind,
    suggestionId: S.Option(S.String),
    lossless: S.Boolean,
    confidence: Confidence,
    basis: S.String,
    alternatives: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    labels: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    targets: S.Array(Field).pipe(S.withConstructorDefault(Effect.succeed([]))),
    group: S.String
  }).annotate({ identifier: "Proposal", description: "The review's Proposal record." })
) {}
/** The Proposal record on the wire. */
export declare namespace Proposal {
  export interface Encoded {
    readonly field: Field.Encoded
    /** The kind of problem this change settles. */
    readonly kind: ProblemKindId.Encoded
    readonly to: string
    /** Who proposes it: a fixed rule, or a language model whose suggestion the guard checked and stored. */
    readonly by: SuggestionByKind.Encoded
    /**
     * The id of the stored suggestion behind it (`Suggestion.id`), when it came from one. Such a proposal is a guess
     * at a value the file does not hold: it never changes the row's outcome until the person accepts it.
     */
    readonly suggestionId: O.Option<string>
    /**
     * True when the change is one of form only and has one reading: another way of writing the same value. Only these
     * are in force without the person (with `ruleFixes` "apply"), and only these are "safe" to take all at once.
     */
    readonly lossless: boolean
    /** high: form only, one reading. medium: a likely reading to accept or reject. low: a question, nothing preselected. */
    readonly confidence: Confidence.Encoded
    /** One sentence of evidence, with counts from the file's rows. */
    readonly basis: string
    /** The other values the person may pick when the proposal is a question (`confidence` low). */
    readonly alternatives: ReadonlyArray<string>
    /**
     * Words for `to` and then each of `alternatives`, in that order, when the values do not speak for themselves
     * ("2024-04-06 (month first)", "Acme Industrial preferred"); empty when they do.
     */
    readonly labels: ReadonlyArray<string>
    /**
     * The field each pick writes, for `to` and then each of `alternatives`, in that order, when a question's readings
     * are not all values of `field`: a row discontinued yet active is settled by Active false or by an empty
     * Discontinued on. Empty when every pick is a value of `field`.
     */
    readonly targets: ReadonlyArray<Field.Encoded>
    /** Changes of one kind share a group, so one accept can settle them all. */
    readonly group: string
  }
}

/** Why a row is not ready, in words for the person. */
export class Problem extends S.Opaque<Problem, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: ProblemKindId,
    tone: S.Literals(["blocker", "decision"]),
    field: S.Option(Field),
    message: S.String,
    ask: S.Option(S.String),
    choices: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([]))),
    note: S.Option(S.String).pipe(S.withConstructorDefault(Effect.succeedNone)),
    proposal: S.Option(Proposal).pipe(S.withConstructorDefault(Effect.succeedNone)),
    rivals: S.Array(S.String).pipe(S.withConstructorDefault(Effect.succeed([])))
  }).annotate({ identifier: "Problem", description: "The review's Problem record." })
) {}
/** The Problem record on the wire. */
export declare namespace Problem {
  export interface Encoded {
    readonly kind: ProblemKindId.Encoded
    /** blocker: only a typed or chosen value settles it (Cannot import). decision: there is a proposal or a choice to take. */
    readonly tone: "blocker" | "decision"
    readonly field: O.Option<Field.Encoded>
    /** A full sentence naming the column and the value: the reason in the not-imported file. */
    readonly message: string
    /** What the edit button says when typing is the only honest option. */
    readonly ask: O.Option<string>
    /** The values the field may take, when it is one of a list (a category, a unit, true or false); empty otherwise. */
    readonly choices: ReadonlyArray<string>
    /** A few words beside the tag ("also row 31"). */
    readonly note: O.Option<string>
    readonly proposal: O.Option<Proposal.Encoded>
    /** The ids (`rowId`) of the other rows that share this row's SKU. */
    readonly rivals: ReadonlyArray<string>
  }
}

/**
 * The outcome of a row in the brief's words: Ready, Needs a decision (a proposal or a choice is open), Cannot import
 * (a value must be typed first), left out by the person, or already there. A row with both kinds of problem cannot
 * be imported: offering a fix beside a blocker does not change that.
 */
export const RowOutcome = LiteralKit(["ready", "decision", "cannot", "out", "already"]).annotate({
  identifier: "RowOutcome",
  description: "The five outcomes a reviewed row can have."
})
/** The decoded outcome of a reviewed row. */
export type RowOutcome = typeof RowOutcome.Type
/** A row outcome on the wire. */
export declare namespace RowOutcome {
  export type Encoded = "ready" | "decision" | "cannot" | "out" | "already"
}

/** One field where the stored item and the file's row say different things, each as the text a cell would hold. */
export class StoredDifference extends S.Opaque<StoredDifference, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field,
    stored: S.String,
    file: S.String
  }).annotate({ identifier: "StoredDifference", description: "The review's StoredDifference record." })
) {}
/** The StoredDifference record on the wire. */
export declare namespace StoredDifference {
  export interface Encoded {
    readonly field: Field.Encoded
    readonly stored: string
    readonly file: string
  }
}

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
  reason: S.Option(S.String),
  reasons: S.Array(S.String)
}

const itemPresent = S.Option(ItemFields).pipe(S.refine(O.isSome<ItemFields>))
const itemAbsent = S.Option(ItemFields).pipe(S.refine(O.isNone<ItemFields>))

class ReviewedReady extends S.Opaque<ReviewedReady, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("ready"),
    outcome: S.tag("ready"),
    item: itemPresent,
    update: S.Boolean
  }).annotate({ identifier: "ReviewedReady", description: "A review row with the ready outcome." })
) {}

class ReviewedDecision extends S.Opaque<ReviewedDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("needs"),
    outcome: S.tag("decision"),
    item: itemAbsent,
    update: S.tag(false)
  }).annotate({ identifier: "ReviewedDecision", description: "A review row with the decision outcome." })
) {}

class ReviewedCannot extends S.Opaque<ReviewedCannot, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("needs"),
    outcome: S.tag("cannot"),
    item: itemAbsent,
    update: S.tag(false)
  }).annotate({ identifier: "ReviewedCannot", description: "A review row with the cannot outcome." })
) {}

class ReviewedOut extends S.Opaque<ReviewedOut, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("out"),
    outcome: S.tag("out"),
    item: itemAbsent,
    update: S.tag(false)
  }).annotate({ identifier: "ReviewedOut", description: "A review row with the out outcome." })
) {}

class ReviewedAlready extends S.Opaque<ReviewedAlready, { readonly brand: unique symbol }>()(
  S.Struct({
    ...reviewedFields,
    status: S.tag("already"),
    outcome: S.tag("already"),
    item: itemAbsent,
    update: S.tag(false)
  }).annotate({ identifier: "ReviewedAlready", description: "A review row with the already outcome." })
) {}

/** One item of the file, with the fields allowed by its review outcome. */
export const ReviewedRow = RowOutcome.mapMembers(() =>
  Tuple.make(ReviewedReady, ReviewedDecision, ReviewedCannot, ReviewedOut, ReviewedAlready)
).pipe(
  S.annotate({ identifier: "ReviewedRow", description: "One item of the file as the review reads it." }),
  S.toTaggedUnion("outcome")
)
/** The decoded row, by outcome. */
export type ReviewedRow = typeof ReviewedRow.Type
/** The row on the wire. */
export declare namespace ReviewedRow {
  interface Common {
    /** Excel's number of the row it came from, never offset: two items of one row share it. */
    readonly rowNumber: number
    /** Which of its row's items it is, with the file's word for it, when the row holds several; none for one item. */
    readonly part: O.Option<RowPart.Encoded>
    /** `rowId` of its row and part: what decisions, rivals and outcomes are keyed on. */
    readonly id: RowId.Encoded
    /** The file's text by field. */
    readonly file: Readonly<Record<Field.Encoded, string>>
    /** The values after the rules' fixes and the person's decisions: what would be imported. */
    readonly values: Readonly<Record<Field.Encoded, string>>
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
    readonly reason: O.Option<string>
    /**
     * Every reason it would not be imported, one sentence per problem, the first being `reason`; empty when ready. A
     * row with two problems (two preferred vendors, and a SKU another row has) names both: the not-imported rows
     * store these joined, and the screen shows them all or says how many more there are.
     */
    readonly reasons: ReadonlyArray<string>
  }
  interface Ready extends Common {
    readonly outcome: "ready"
    readonly status: "ready"
    readonly update: boolean
  }
  interface Decision extends Common {
    readonly outcome: "decision"
    readonly status: "needs"
    readonly update: false
  }
  interface Cannot extends Common {
    readonly outcome: "cannot"
    readonly status: "needs"
    readonly update: false
  }
  interface Out extends Common {
    readonly outcome: "out"
    readonly status: "out"
    readonly update: false
  }
  interface Already extends Common {
    readonly outcome: "already"
    readonly status: "already"
    readonly update: false
  }
  export type Encoded = Ready | Decision | Cannot | Out | Already
}

/** A quantity added up in one unit of measure: totals never add different units. */
export class UnitTotal extends S.Opaque<UnitTotal, { readonly brand: unique symbol }>()(
  S.Struct({
    unit: S.String,
    quantity: S.Finite
  }).annotate({ identifier: "UnitTotal", description: "The review's UnitTotal record." })
) {}
/** The UnitTotal record on the wire. */
export declare namespace UnitTotal {
  export interface Encoded {
    readonly unit: string
    readonly quantity: number
  }
}

/** The whole review of one file. */
export class Review extends S.Opaque<Review, { readonly brand: unique symbol }>()(
  S.Struct({
    mapping: S.Array(ColumnMatch),
    unusedColumns: S.Array(UnusedColumn),
    rows: S.Array(ReviewedRow),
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
  }).annotate({ identifier: "Review", description: "The review's Review record." })
) {}
/** The Review record on the wire. */
export declare namespace Review {
  export interface Encoded {
    readonly mapping: ReadonlyArray<ColumnMatch.Encoded>
    /** The file's columns no field reads ("Internal Notes"), each with how many rows hold a value. Never stored. */
    readonly unusedColumns: ReadonlyArray<UnusedColumn.Encoded>
    readonly rows: ReadonlyArray<ReviewedRow.Encoded>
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

/** The most rows a sentence about a repeated SKU names. Past it, it says how many more there are. */
export const maxRowsNamed = 10

/** What a row says when no rule gave it a sentence: a row that is not imported is still never without a reason. */
export const unreadReason = "A value could not be read."

const emptyDecision: RowDecision = nothingDecided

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
    || (proposed.lossless && !A.contains(decision.reverted, proposed.field))
)

const typedValue: {
  (field: Field): (decision: RowDecision) => O.Option<string>
  (decision: RowDecision, field: Field): O.Option<string>
} = dual(2, (decision: RowDecision, field: Field): O.Option<string> => R.get(decision.edits, field))

type Rival = { readonly id: string; readonly place: string; readonly same: boolean }

/**
 * Where one of the rows that share a SKU stands, from its own decision alone: left out by the person; kept over the
 * others; decided on purpose some other way (a typed value, or an answer on a stored item); or undecided, which is
 * also a row whose only decisions are fixes accepted, by a person or with a group, whenever they were accepted.
 */
export const RivalStanding = LiteralKit(["leftOut", "kept", "decided", "undecided"]).annotate({
  identifier: "RivalStanding",
  description: "Where a row that shares its SKU with others stands, from its own decision alone"
})
/** The decoded value of `RivalStanding`. */
export type RivalStanding = typeof RivalStanding.Type
/** The encoded side of `RivalStanding`: the same four words. */
export declare namespace RivalStanding {
  export type Encoded = "leftOut" | "kept" | "decided" | "undecided"
}

/**
 * A row's standing among the rows that share its SKU.
 *
 * @example standingOf(decisionFromFlags({ accepted: ["uom"] })) // "undecided": an accepted fix is no decision on the row
 */
export const standingOf = (decision: RowDecision): RivalStanding =>
  isLeftOut(decision)
    ? "leftOut"
    : hasKeep(decision)
      ? "kept"
      : !R.isEmptyRecord(decision.edits) || !StoredChoice.guards.undecided(decision.stored)
        ? "decided"
        : "undecided"

/**
 * The rule for rows that share a SKU (decision 14 of the alchemy-domain brief): a keep is one decision, on the kept
 * row, and nothing is written on the others. While a row sharing the SKU holds a keep, an undecided rival is left out
 * by this rule (`leftOutFor`: the first kept rival in the order given). A rival the person left out stays out. A rival
 * kept or decided on purpose keeps its decision, so it and the kept row both still wait, as two kept rows do; with no
 * keep at all every row still in the file waits. `contenders` are the rivals this row still has to be told from; a
 * row with none is settled. A row the person left out is not asked about: the caller counts it out.
 *
 * @example amongRivals({ own: "undecided", rivals: [{ standing: "kept", row: 4 }] }).leftOutFor // some({ standing: "kept", row: 4 })
 * @example amongRivals({ own: "kept", rivals: [{ standing: "undecided" }] }).contenders // []
 * @example amongRivals({ own: "kept", rivals: [{ standing: "kept" }] }).contenders.length // 1: two keeps clash
 */
export const amongRivals = <Rival extends { readonly standing: RivalStanding }>(input: {
  readonly own: RivalStanding
  readonly rivals: ReadonlyArray<Rival>
}): { readonly leftOutFor: O.Option<Rival>; readonly contenders: ReadonlyArray<Rival> } => {
  const keeper = A.findFirst(input.rivals, (rival) => RivalStanding.is.kept(rival.standing))
  const kept = RivalStanding.is.kept(input.own) || O.isSome(keeper)
  return {
    leftOutFor: RivalStanding.is.undecided(input.own) ? keeper : O.none(),
    contenders: A.filter(
      input.rivals,
      (rival) => !RivalStanding.is.leftOut(rival.standing) && !(kept && RivalStanding.is.undecided(rival.standing))
    )
  }
}

/** Kinds that are a choice between things the screen already shows, even with no proposal attached. */
const choiceKinds: ReadonlyArray<ProblemKindId> = ["clash", "duplicate", "changed", "discontinued"]

// A stored suggestion beside a blocker does not change the row's outcome: a name nobody typed is still missing, and
// the row is counted under Cannot import with the suggestion offered beside it, until the person accepts it.
const toneOf: {
  (proposed: O.Option<Proposal>): (kind: ProblemKindId) => "blocker" | "decision"
  (kind: ProblemKindId, proposed: O.Option<Proposal>): "blocker" | "decision"
} = dual(2, (kind: ProblemKindId, proposed: O.Option<Proposal>): "blocker" | "decision" =>
  O.exists(proposed, (p) => O.isNone(p.suggestionId)) || A.contains(choiceKinds, kind) ? "decision" : "blocker"
)

/**
 * The problems of one row given the values it would be imported with. A value that still reads as the file has it
 * carries its proposal; a value the person typed does not. Values only the person can give come first, then the
 * choices (a stored item that differs, a repeated SKU), the form-only fixes last, so the screen asks for the thing
 * only the person knows before the one-click ones.
 */
const problemsOf: {
  (
    ctx: Context,
    values: Readonly<Record<Field, string>>,
    rivals: ReadonlyArray<Rival>,
    changed: O.Option<Problem>
  ): (row: FileRow) => ReadonlyArray<Problem>
  (
    row: FileRow,
    ctx: Context,
    values: Readonly<Record<Field, string>>,
    rivals: ReadonlyArray<Rival>,
    changed: O.Option<Problem>
  ): ReadonlyArray<Problem>
} = dual(
  5,
  (
    row: FileRow,
    ctx: Context,
    values: Readonly<Record<Field, string>>,
    rivals: ReadonlyArray<Rival>,
    changed: O.Option<Problem>
  ): ReadonlyArray<Problem> => {
    const found = keepSome(fields, (field): O.Option<Problem> =>
      O.map(fault(ctx, field, values), (wrong): Problem => {
        // A value the person typed carries no proposal: only the file's own text is proposed for.
        const proposed =
          values[field] === row.file[field]
            ? O.filter(proposeFor(ctx, row, field), (p) => p.kind === wrong.kind)
            : O.none<Proposal>()
        return Problem.make({
          kind: wrong.kind,
          tone: toneOf(wrong.kind, proposed),
          field: O.some(field),
          message: wrong.message,
          ask: wrong.ask,
          choices: wrong.choices,
          proposal: proposed
        })
      })
    )
    const key = skuKey({ sku: values.sku })
    const taken: ReadonlyArray<Problem> =
      Str.isNonEmpty(key) && O.isSome(ctx.storedOf(key)) && skuKey({ sku: row.file.sku }) !== key
        ? [
            Problem.make({
              kind: "stored",
              tone: "blocker",
              field: O.some("sku"),
              message: `SKU ${named(cellValue(values.sku))} is already there: an item your organization has uses it.`,
              ask: O.some("Type another SKU")
            })
          ]
        : []
    const ids = A.map(rivals, (rival) => rival.id)
    // The first rows by name, then how many more: a SKU on thousands of rows would otherwise name them all.
    const first = A.join(
      A.map(A.take(rivals, maxRowsNamed), (rival) => named(rival.place)),
      ", "
    )
    const where =
      rivals.length > maxRowsNamed ? `${first} and ${wholeNumber.format(rivals.length - maxRowsNamed)} more` : first
    // Rows that agree in every field are copies; rows that share only the SKU are two items clashing over it.
    const copies = A.every(rivals, (rival) => rival.same)
    const twice: ReadonlyArray<Problem> = A.isReadonlyArrayEmpty(rivals)
      ? []
      : [
          Problem.make({
            kind: copies ? "duplicate" : "clash",
            tone: "decision",
            field: O.some("sku"),
            message: copies
              ? `This row is a copy of row ${where}.`
              : `SKU ${named(inCapitals(cellValue(values.sku)))} is also on row ${where} with different values. Keep one row, or leave one out.`,
            ask: O.some("Type another SKU"),
            note: O.some(`${copies ? "copy of" : "also"} row ${where}`),
            rivals: ids
          })
        ]
    const safe = (problem: Problem): boolean => O.exists(problem.proposal, (p) => p.lossless)
    return [...A.filter(found, (p) => !safe(p)), ...taken, ...A.fromOption(changed), ...twice, ...A.filter(found, safe)]
  }
)

/**
 * Whether a row's values make an item: only such a row is compared with a stored item with its SKU. A re-match that
 * makes the row stop reading (or start) changes how it compares, whatever its differences said.
 *
 * @example readsAsItem(reviewedRow.values) // false when Unit cost reads "call for price"
 */
export const readsAsItem = (values: Readonly<Record<Field, string>>): boolean => O.isSome(toItem(values))

/**
 * The item a row's values make, or none when one of them does not read. Empty optional cells take the brief's
 * defaults: quantity on hand 0, active true, lot tracked false.
 */
const toItem = (values: Readonly<Record<Field, string>>): O.Option<ItemFields> => {
  const blank = (field: Field): boolean => isBlank(values[field])
  const category = A.findFirst(categories, (candidate) => candidate === values.category)
  const uom = A.findFirst(uoms, (candidate) => candidate === values.uom)
  const cost = readUnitCost(values.unitCost)
  const quantity = blank("quantityOnHand") ? O.some(0) : readCount(values.quantityOnHand)
  // An empty optional cell reads, as no value: the outer Option says whether the cell reads, the inner whether it holds one.
  const reorder = blank("reorderPoint") ? O.some(O.none<number>()) : O.map(readCount(values.reorderPoint), O.some)
  const flag = (field: "isActive" | "lotTracked", byDefault: boolean): O.Option<boolean> =>
    blank(field)
      ? O.some(byDefault)
      : values[field] === "true"
        ? O.some(true)
        : values[field] === "false"
          ? O.some(false)
          : O.none()
  const active = flag("isActive", true)
  const lot = flag("lotTracked", false)
  const date = (field: DateField): O.Option<O.Option<string>> =>
    blank(field) ? O.some(O.none()) : O.map(readDate(values[field]), O.some)
  const received = date("firstReceivedOn")
  const discontinued = date("discontinuedOn")
  const dimensions = readDimensions(values.dimensions)
  const vendors = readVendors(values.vendors)
  if (
    !isSku(values.sku)
    || !isItemName(values.name)
    || hasSpacesRound(values.name)
    || O.isNone(category)
    || O.isNone(uom)
    || O.isNone(cost)
    || O.isNone(quantity)
    || O.isNone(reorder)
    || O.isNone(active)
    || O.isNone(lot)
    || O.isNone(received)
    || O.isNone(discontinued)
    || !wasRead(dimensions)
    || !wasRead(vendors)
    || preferredOf(vendors.value).length > 1
    || (canonicalTags(values.tags) !== values.tags && Str.isNonEmpty(canonicalTags(values.tags)))
    || (O.isSome(discontinued.value) && active.value)
  ) {
    return O.none()
  }
  // Read from the file and checked above; the schema's checks are not run again for each row.
  return O.some(
    ItemFields.make(
      {
        sku: values.sku,
        name: values.name,
        description: blank("description") ? O.none() : O.some(values.description),
        category: category.value,
        uom: uom.value,
        unitCost: cost.value,
        quantityOnHand: quantity.value,
        reorderPoint: reorder.value,
        stocking: stockingOf({ isActive: active.value, discontinuedOn: discontinued.value }),
        lotTracked: lot.value,
        tags: tagsOf(values.tags),
        firstReceivedOn: received.value,
        dimensions: dimensions.value,
        vendors: vendors.value
      },
      { disableChecks: true }
    )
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

/**
 * Why a row is left out when another row with its SKU was kept: the sentence names the kept row, and the SKU where
 * the two rows say different things (Benjamin, 2026-11-29: "Reason names the kept row").
 *
 * @example leftOutForKept({ sku: "ABC-0001", kept: "4", copy: true })
 * // "This row is a copy of row 4, which was kept. It is left out."
 * @example leftOutForKept({ sku: "ABC-0001", kept: "4", copy: false })
 * // "SKU ABC-0001 is also on row 4 with different values. Row 4 was kept, so this row is left out."
 */
export const leftOutForKept = (input: {
  readonly sku: string
  readonly kept: string
  readonly copy: boolean
}): string =>
  input.copy
    ? `This row is a copy of row ${named(input.kept)}, which was kept. It is left out.`
    : `SKU ${named(inCapitals(input.sku))} is also on row ${named(input.kept)} with different values. Row ${named(input.kept)} was kept, so this row is left out.`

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
 */
export const review = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  /** The organization's items that share a SKU with a row of the file (or with a SKU the person typed). */
  readonly storedItems: ReadonlyArray<ItemFields>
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
  const decisionOf = (row: FileRow): RowDecision => decidedFor(input.decisions, row.id)

  const first = A.map(ctx.rows, (row) => {
    const decision = decisionOf(row)
    const proposals = keepSome(fields, (field) => proposeFor(ctx, row, field))
    const resolved = ofEachField((field): { readonly value: string; readonly change: O.Option<Change> } => {
      const typed = typedValue(decision, field)
      const proposed = A.findFirst(proposals, (p) => p.field === field)
      const text = row.file[field]
      if (O.isSome(typed)) {
        const to = canonical(field, typed.value)
        return { value: to, change: to === text ? O.none() : O.some(typedChange({ field, from: text, to })) }
      }
      if (O.isSome(proposed) && inForce(proposed.value, decision)) {
        const p = proposed.value
        const accepted = A.contains(decision.accepted, field)
        const proposal = { field, from: text, to: p.to, basis: p.basis, confidence: O.some(p.confidence) }
        // In force without an accept only when it is a form-only rule's fix: `inForce` says so.
        const change = accepted ? acceptedProposal({ ...proposal, source: p.by }) : appliedByRule(proposal)
        return { value: p.to, change: O.some(change) }
      }
      return { value: text, change: O.none() }
    })
    const values = ofEachField((field) => resolved[field].value)
    const changes = A.getSomes(A.map(fields, (field) => resolved[field].change))
    const key = skuKey({ sku: values.sku })
    const mine = HashSet.has(created, row.id)
    // The file's own SKU is stored. Compared by key, so a SKU whose spaces were trimmed is still the file's SKU.
    const storedItem =
      !mine && Str.isNonEmpty(key) && skuKey({ sku: row.file.sku }) === key ? ctx.storedOf(key) : O.none<ItemFields>()
    const item = toItem(values)
    // It differs only when the row reads as an item and that item says something else than what is stored: then it
    // asks. A row whose SKU reads and is stored, with another cell that does not read yet, is already there all the
    // same: the item is stored, nothing in the row is compared, and nothing stored changes. Two things keep such a
    // row waiting: a SKU that does not read yet as written (lower case, with its proposal open), until it reads, and
    // the person's own act on the row (`theirs`, below).
    const stored = O.isSome(storedItem) && O.isSome(item) ? differences(storedItem.value, item.value) : []
    const differs = A.isReadonlyArrayNonEmpty(stored)
    const replace = differs && StoredChoice.guards.replace(decision.stored)
    // What the person did to this row stands: a row they typed a value on, accepted a proposal on, or chose to
    // replace the stored item with, is not put away as already there because a cell of it does not read. It waits
    // and shows that cell. An accepted proposal counts as a typed value does: the same SKU reached either way gives
    // the same outcome. Decided in DECISIONS.md: "A stored SKU that reads, with another cell that does not, on a row
    // the person acted on".
    const theirs =
      !R.isEmptyRecord(decision.edits)
      || A.isReadonlyArrayNonEmpty(decision.accepted)
      || StoredChoice.guards.replace(decision.stored)
    const already =
      mine
      || (O.isSome(storedItem)
        && isSku(values.sku)
        && (O.isNone(item) ? !theirs : !differs || StoredChoice.guards.keep(decision.stored)))
    return {
      row,
      decision,
      proposals,
      values,
      changes,
      key,
      item,
      stored,
      comparedSku: O.map(storedItem, skuKey),
      differs,
      replace,
      already,
      mine,
      keptStored: differs && StoredChoice.guards.keep(decision.stored),
      out: isLeftOut(decision)
    }
  })

  // One item per SKU: rows that share a key are rivals, whatever the person has done to them so far.
  const groups = A.groupBy(
    A.filter(first, (entry) => Str.isNonEmpty(entry.key) && !entry.already),
    (entry) => `sku:${entry.key}`
  )
  const rows = A.map(first, (entry): ReviewedRow => {
    const group = O.match(R.get(groups, `sku:${entry.key}`), { onNone: A.empty, onSome: identity })
    const twins = A.filter(group, (other) => other.row.id !== entry.row.id)
    const kept = A.some(group, (other) => RivalStanding.is.kept(standingOf(other.decision)))
    const among = amongRivals({
      own: standingOf(entry.decision),
      rivals: A.map(twins, (other) => ({ standing: standingOf(other.decision), entry: other }))
    })
    // Left out by the keep of another row with its SKU. A row already there is skipped whatever its rivals hold.
    const keeper = entry.out || entry.already ? O.none() : O.map(among.leftOutFor, (rival) => rival.entry)
    const sku = cellValue(entry.values.sku)
    const changed: O.Option<Problem> =
      entry.differs && StoredChoice.guards.undecided(entry.decision.stored)
        ? Problem.makeOption({
            kind: "changed",
            tone: "decision",
            field: O.some("sku"),
            message: `SKU ${named(sku)} is already there with other values (${A.join(
              A.map(entry.stored, (difference) => fieldLabels[difference.field]),
              ", "
            )}). Keep the stored item, or replace it with this row.`,
            ask: O.none(),
            choices: ["keep", "replace"],
            note: O.some(`${plural(entry.stored.length, "value differs", "values differ")}`)
          })
        : O.none()
    const all = problemsOf(
      entry.row,
      ctx,
      entry.values,
      entry.already
        ? []
        : // Once a row is kept, the rows left out for it are no longer in question: only the ones still contending are named.
          A.map(kept ? A.map(among.contenders, (rival) => rival.entry) : twins, (other) => ({
            id: other.row.id,
            place: placeOf(other.row),
            same: sameValues(entry.values, other.values)
          })),
      changed
    )
    const twice = (problem: Problem): boolean => problem.kind === "duplicate" || problem.kind === "clash"
    const problems = A.filter(all, (problem) => !twice(problem) || A.isReadonlyArrayNonEmpty(among.contenders))
    const open: RowStatus =
      entry.out || O.isSome(keeper)
        ? "out"
        : entry.already
          ? "already"
          : A.isReadonlyArrayNonEmpty(problems)
            ? "needs"
            : "ready"
    const item = RowStatus.is.ready(open) ? entry.item : O.none<ItemFields>()
    const status: RowStatus = RowStatus.is.ready(open) && O.isNone(item) ? "needs" : open
    // A row that waits with no problem left still has a reason: one that does not read as an item.
    const waiting = (): O.Option<string> =>
      O.orElse(
        O.map(A.head(problems), (problem) => problem.message),
        () => (O.isNone(item) ? O.some(unreadReason) : O.none())
      )
    const reason = RowStatus.is.out(status)
      ? O.some(
          O.match(keeper, {
            onNone: () => "You left this row out.",
            onSome: (kept) =>
              leftOutForKept({ sku, kept: placeOf(kept.row), copy: sameValues(entry.values, kept.values) })
          })
        )
      : RowStatus.is.already(status)
        ? O.some(
            entry.mine
              ? "This row was imported from this file earlier."
              : entry.keptStored
                ? `SKU ${named(sku)} is already there with other values. You kept the stored item.`
                : `SKU ${named(sku)} is already there. It is skipped, not changed.`
          )
        : waiting()
    const shown = RowStatus.is.needs(status) ? problems : []
    const fields = {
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
        RowStatus.is.needs(status) && A.isReadonlyArrayNonEmpty(problems)
          ? A.dedupe(A.map(problems, (problem) => problem.message))
          : A.fromOption(reason)
    }
    if (O.isSome(item)) {
      return ReviewedReady.make({ ...fields, item, update: entry.replace }, { disableChecks: true })
    }
    const blocked = { ...fields, item }
    if (RowStatus.is.out(status)) return ReviewedOut.make(blocked, { disableChecks: true })
    if (RowStatus.is.already(status)) return ReviewedAlready.make(blocked, { disableChecks: true })
    return A.isReadonlyArrayEmpty(shown) || A.some(shown, (problem) => problem.tone === "blocker")
      ? ReviewedCannot.make(blocked, { disableChecks: true })
      : ReviewedDecision.make(blocked, { disableChecks: true })
  })

  const count = (status: RowStatus): number => A.filter(rows, (row) => row.status === status).length
  const outcome = (wanted: RowOutcome): number => A.filter(rows, (row) => row.outcome === wanted).length
  const ready = A.filter(rows, (row) => RowStatus.is.ready(row.status))
  const readyItems = keepSome(ready, (row) => row.item)
  const readyQuantities = keepSome(uoms, (unit): O.Option<UnitTotal> => {
    const inUnit = A.filter(readyItems, (item) => item.uom === unit)
    return A.isReadonlyArrayEmpty(inUnit)
      ? O.none()
      : O.some(
          UnitTotal.make(
            { unit, quantity: A.reduce(inUnit, 0, (total, item) => total + item.quantityOnHand) },
            { disableChecks: true }
          )
        )
  })
  const byRule = A.map(
    A.filter(rows, (row) => RowStatus.is.ready(row.status) || RowStatus.is.needs(row.status)),
    (row) => A.filter(row.changes, Change.guards.appliedByRule).length
  )

  return Review.make(
    {
      mapping: ctx.mapping,
      unusedColumns: ctx.unusedColumns,
      rows,
      totalRows: A.map(ctx.totals, (row) => row.rowNumber),
      counts: {
        rows: rows.length,
        fileRows: ctx.fileRows,
        ready: count("ready"),
        needs: count("needs"),
        decision: outcome("decision"),
        cannot: outcome("cannot"),
        out: count("out"),
        already: count("already"),
        updates: A.filter(rows, (row) => row.update).length
      },
      fixed: {
        rows: A.filter(byRule, (cells) => cells > 0).length,
        cells: A.reduce(byRule, 0, (total, cells) => total + cells)
      },
      sums: {
        fileStockValue: stockValue(rows),
        readyStockValue: stockValue(ready),
        readyQuantities
      }
    },
    { disableChecks: true }
  )
}

/**
 * The first open problem of a row for the values on screen, with its proposal when the value is still the file's.
 * The review screen calls this after the person types a value, so the next thing wrong with the row shows at once.
 * It sees one row: a SKU typed to match another row's is caught by `review` on the next pass and by the commit.
 */
export const recheckRow = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
}): ((row: { readonly id: string; readonly values: Readonly<Record<string, string>> }) => O.Option<Problem>) => {
  const ctx = makeContext(input)
  // Keyed by plain text: the screen asks by the key its region holds for the row.
  const byId: Readonly<Record<string, (typeof ctx.rows)[number]>> = R.fromEntries(
    A.map(ctx.rows, (row) => [row.id, row] as const)
  )
  const byKey = A.groupBy(
    A.filter(ctx.rows, (row) => Str.isNonEmpty(skuKey({ sku: row.file.sku }))),
    (row) => `sku:${skuKey({ sku: row.file.sku })}`
  )
  return (row) => {
    const known = R.get(byId, row.id)
    if (O.isNone(known)) return O.none()
    // A field the screen's row has no value for reads as an empty cell.
    const values = ofEachField((field) => {
      const text = O.match(R.get(row.values, field), { onNone: () => emptyText, onSome: identity })
      return text === known.value.file[field] ? text : canonical(field, text)
    })
    const rivals = A.map(
      A.filter(
        O.match(R.get(byKey, `sku:${skuKey({ sku: values.sku })}`), { onNone: A.empty, onSome: identity }),
        (other) => other.id !== row.id
      ),
      (other) => ({ id: other.id, place: placeOf(other), same: sameValues(values, other.file) })
    )
    return A.head(problemsOf(known.value, ctx, values, rivals, O.none()))
  }
}

/**
 * The draft a new import starts with. With `ruleFixes` "propose" every lossless rule fix is held back, so nothing
 * from the file is changed until the person takes it; with "apply" the draft is empty and the fixes are in force.
 *
 * @example
 * // A file whose row 18 has a form-only rule fix for its unit ("bx"): the fix is held back for the person.
 * firstDecisions({ table, choices: [], mode: "propose", itemsOf: itemsOfRow }) // { "row-18": decisionOf({ reverted: ["uom"] }) }
 * firstDecisions({ table, choices: [], mode: "apply", itemsOf: itemsOfRow }) // {}
 */
export const firstDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly mode: "propose" | "apply"
  readonly itemsOf: ItemsOfRow
}): SavedDecisions => {
  if (input.mode === "apply") return {}
  const current = review({ ...input, decisions: {}, storedItems: [], createdIds: [], suggestions: [] })
  return R.fromEntries(
    keepSome(current.rows, (row) => {
      const safe = A.map(
        A.filter(row.proposals, (proposal) => proposal.lossless),
        (proposal) => proposal.field
      )
      return A.isReadonlyArrayEmpty(safe) ? O.none() : O.some([row.id, decisionOf({ reverted: safe })] as const)
    })
  )
}

/**
 * Counts what needed a decision at staging, before any member's choices or comparisons to stored items.
 *
 * @category behavior
 * @since 0.0.0
 */
export const needsAtStart = ({
  table,
  itemsOf
}: {
  readonly table: StagedTable
  readonly itemsOf: ItemsOfRow
}): number =>
  review({
    table,
    choices: [],
    decisions: firstDecisions({ table, choices: [], mode: ruleFixes, itemsOf }),
    storedItems: [],
    createdIds: [],
    suggestions: [],
    itemsOf
  }).counts.needs

/**
 * Carries a draft over a change of columns: a lossless fix that did not exist before is held
 * back the same way the first draft holds them, and what the person already decided is kept as it is.
 */
export const carryDecisions = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly decisions: SavedDecisions
  readonly mode: "propose" | "apply"
  readonly itemsOf: ItemsOfRow
}): SavedDecisions => {
  const fresh = firstDecisions(input)
  const kept = input.decisions
  const merged = A.map(A.dedupe([...R.keys(fresh), ...R.keys(kept)]), (id) => {
    const before = decidedFor(kept, id)
    const held = decidedFor(fresh, id).reverted
    const reverted = A.dedupe([...before.reverted, ...A.filter(held, (field) => !A.contains(before.accepted, field))])
    return [id, { ...before, reverted }] as const
  })
  return R.fromEntries(merged)
}
