/**
 * What the import store's statements bind and read, as schemas a test can generate from: the store's statements are
 * built inside its layer, so the shapes they encode live here. The one thing not to break: every moment is a
 * `D1Instant`, so `createdAt < before` in SQL is a comparison in time, and every id is the brand the row holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { D1Instant } from "@beep/d1/D1Instant"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { DecidedBy, DecidedByKind } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import {
  OutcomeReason as RecordedReason,
  RowOutcome,
  maxReason,
  outcomeOf
} from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields, onePreferredAtMost } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowNumber as ContractRowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"
import { said, saidParts } from "@inventory/catalog-domain/Review/CellReading.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { optionalPart } from "@inventory/catalog-domain/values/SplitPart.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "./identity.ts"
import { piece } from "./pieces.ts"
import { stockingColumns, stockingToColumns } from "./stockingColumns.ts"
import { storedFormat } from "./storedFormat.ts"

/**
 * Who acts, as a statement binds them: their organization, their member id and their name
 *
 * **Details**
 *
 * Who is acting and where: every write is scoped to the actor's organization and names them in the audit line.
 *
 * @see {@link Acting.Encoded} for fields such as `org` and `actor`
 * @category models
 */
export class Acting extends S.Opaque<Acting, { readonly brand: unique symbol }>()(
  S.Struct({ org: OrganizationId, actor: MemberId, name: S.String }).pipe(
    $I.annotate("Acting", {
      description: "Who acts, as a statement binds them: their organization, their member id and their name"
    })
  )
) {
  /** The member who acts, under the names the statements bind. */
  static readonly ofMember = (member: Member): Acting =>
    Acting.make({ org: member.organizationId, actor: member.id, name: member.name })
}
export declare namespace Acting {
  /**
   * The organization, member ID, and member name that a write binds to its audit entry.
   *
   * @see {@link Acting} for the schema that checks fields such as `org` and `actor`
   * @category models
   */
  export interface Encoded {
    readonly org: string
    readonly actor: string
    readonly name: string
  }
}

/**
 * A new upload as importUpload stores it
 *
 * **Details**
 *
 * A new upload as `importUpload` stores it: the id it is given, the browser's key for the file (a begin sent again
 * with the same key is the same upload), its head, how many rows and pieces will follow, and when it began.
 * The organization and actor come from {@link Acting}.
 *
 * @see {@link UploadInsert.Encoded} for fields such as `org` and `actor`
 * @category models
 */
export class UploadInsert extends S.Opaque<UploadInsert, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Acting.fields,
    id: ImportId,
    key: UploadKey,
    fileName: S.String,
    headJson: StagedHeadJson,
    rowCount: S.Int,
    chunkCount: S.Int,
    at: D1Instant
  }).pipe($I.annotate("UploadInsert", { description: "A new upload as importUpload stores it" }))
) {
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace UploadInsert {
  /**
   * The upload metadata and expected row and piece counts bound when an upload starts.
   *
   * @see {@link UploadInsert} for the schema that checks fields such as `org` and `actor`
   * @category models
   */
  export interface Encoded {
    readonly org: OrganizationId.Encoded
    readonly actor: MemberId.Encoded
    readonly name: string
    readonly id: string
    readonly key: UploadKey.Encoded
    readonly fileName: string
    readonly headJson: string
    readonly rowCount: number
    readonly chunkCount: number
    readonly at: D1Instant.Encoded
  }
}

/**
 * The number of a row of the file, from 1
 *
 * **Details**
 *
 * The number of a row of the file, from 1: the range `RowId` names.
 *
 * @see {@link RowNumber.Encoded} for the row number supplied as a number
 * @category models
 */
export const RowNumber = ContractRowNumber.pipe(
  $I.annotate("RowNumber", {
    description: "The number of a row of the file, from 1"
  })
)

export type RowNumber = typeof RowNumber.Type
export declare namespace RowNumber {
  /**
   * The file row number as stored in an import table.
   *
   * @see {@link RowNumber} for the schema that checks the row number supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * 0 for a row that is one item, else which of its row's items, from 1
 *
 * **Details**
 *
 * Which item of its row an item is: 0 for a row that is one item, else its part from 1, the range `RowId` names.
 *
 * @see {@link Part.Encoded} for the part supplied as a number
 * @category models
 */
export const Part = PlannedRow.cases.Ready.fields.part.pipe(
  $I.annotate("Part", {
    description: "0 for a row that is one item, else which of its row's items, from 1"
  })
)

export type Part = typeof Part.Type
export declare namespace Part {
  /**
   * Zero for a single item, or the one-based item position within a split row.
   *
   * @see {@link Part} for the schema that checks the part supplied as a number
   * @category models
   */
  export type Encoded = number
}

const { stocking, ...otherItemFields } = ItemFields.fields
const itemInsertFields = {
  ...otherItemFields,
  // A replace names its stored item by key, so its rows travel with no id of their own (""): an `ItemId` would
  // refuse them.
  id: S.String,
  rowNumber: RowNumber,
  part: Part
}

/**
 * An item a confirm writes, with the key its SKU is unique by
 *
 * **Details**
 *
 * An item a confirm writes, as the JSON one statement reads with json_each. Its `skuKey` is never given: it is
 * worked out from the SKU as the row is written, so the unique index compares the key the import compared.
 *
 * @see {@link ItemInsert.Encoded} for fields such as `sku` and `name`
 * @category models
 */
export class ItemInsert extends S.Opaque<ItemInsert, { readonly brand: unique symbol }>()(
  S.Struct({ ...itemInsertFields, ...stockingColumns, skuKey: S.String }).pipe(
    S.decodeTo(
      // At most one preferred vendor is checked as the item is written (`onePreferredAtMost`), as its tags are.
      S.toType(S.Struct({ ...itemInsertFields, stocking }).check(onePreferredAtMost)),
      SchemaTransformation.transform({
        decode: (row) => ({
          ...Struct.omit(row, ["skuKey", "isActive", "discontinuedOn"]),
          stocking: stockingOf(row)
        }),
        encode: ({ stocking, ...item }) => ({ ...item, ...stockingToColumns(stocking), skuKey: skuKey(item) })
      })
    ),
    $I.annotate("ItemInsert", { description: "An item a confirm writes, with the key its SKU is unique by" })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ItemInsert {
  /**
   * The item fields and SKU key bound when a confirmation writes an item.
   *
   * @see {@link ItemInsert} for the schema that checks fields such as `sku` and `name`
   * @category models
   */
  export interface Encoded {
    readonly sku: string
    readonly name: string
    readonly description: string | null
    readonly category: ItemFields.Encoded["category"]
    readonly uom: ItemFields.Encoded["uom"]
    readonly unitCost: string
    readonly quantityOnHand: number
    readonly reorderPoint: number | null
    readonly isActive: 0 | 1
    readonly discontinuedOn: string | null
    readonly lotTracked: boolean
    readonly tags: ReadonlyArray<string>
    readonly firstReceivedOn: string | null
    readonly dimensions: ItemFields.Encoded["dimensions"]
    readonly vendors: ItemFields.Encoded["vendors"]
    readonly id: string
    readonly rowNumber: RowNumber.Encoded
    readonly part: Part.Encoded
    readonly skuKey: string
  }
}

/**
 * Items a confirm writes, as one bound value
 *
 * **Details**
 *
 * The items one confirm statement writes: a JSON array of one or more {@link ItemInsert} records, each with its key.
 *
 * @see {@link ItemsPiece.Encoded} for the items piece supplied as a string
 * @category models
 */
export const ItemsPiece = piece(ItemInsert).pipe(
  $I.annotate("ItemsPiece", { description: "Items a confirm writes, as one bound value" })
)

export type ItemsPiece = typeof ItemsPiece.Type
export declare namespace ItemsPiece {
  /**
   * The JSON text storing a piece of the confirmed item list.
   *
   * @see {@link ItemsPiece} for the schema that checks the items piece supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Why a row was left out or found already there, as a confirm writes it: the plan's own reason, so the write asks
 * exactly what the plan holds (never empty, and within the model's bound on a reason) and no plan the review can make
 * is refused at the write. The result and the download of left-out rows read it back as {@link StoredReason} does: as
 * written when it fits, else with its long quoted values shortened.
 *
 * @see {@link OutcomeReason.Encoded} for the reason carried by a planned row before storage
 * @category models
 */
export const OutcomeReason = PlannedRow.cases.NotImported.fields.reason
export type OutcomeReason = typeof OutcomeReason.Type
export declare namespace OutcomeReason {
  /**
   * The reason carried by an already-imported planned row before storage.
   *
   * @see {@link OutcomeReason} for the schema that checks the reason carried by a planned row before storage
   * @category models
   */
  export type Encoded = Extract<PlannedRow.Encoded, { readonly status: "Already" }>["reason"]
}

/**
 * Text cut to at most `max` UTF-16 units, the last of them "…" when anything was cut; never a character cut in two,
 * so a pair of surrogates is kept whole or left out.
 *
 * @category converting
 */
export const clipped: {
  /**
   * Data-last. Supply the options before the input.
   *
   * **Example** (Keeping a surrogate pair whole at the cutoff)
   *
   * ```ts
   * import { clipped } from "./importRows.ts"
   *
   * clipped(3)("A📦B") // => "A…"
   * ```
   */
  (max: number): (text: string) => string
  /**
   * Data-first. Supply both arguments together.
   *
   * **Example** (Fitting a long label into ten characters)
   *
   * ```ts
   * import { clipped } from "./importRows.ts"
   *
   * clipped("Packaging crates", 10) // => "Packaging…"
   * ```
   */
  (text: string, max: number): string
} = dual(2, (text: string, max: number): string => {
  if (text.length <= max) return text
  const kept = Str.takeLeft(text, max - 1)
  return `${/[\uD800-\uDBFF]$/.test(kept) ? Str.takeLeft(kept, max - 2) : kept}…`
})

// The sentences that quoted a whole cell, as every version before `said` wrote them (the review's messages, the same
// in each): a field's label at the start of a reason or after a stop and a space, a quote, the cell, a quote, and
// then one of the words that label took. Frozen: they are what is stored, not what the review says today.
const pastSentences: ReadonlyArray<readonly [label: string, after: ReadonlyArray<string>]> = [
  ["SKU", [" has spaces around it.", " is not three capital letters, a hyphen and four digits, like BLT-0042."]],
  ["Name", [" has spaces around it."]],
  ["Category", [" is not one of "]],
  ["Unit of measure", [" is not one of "]],
  ["Unit cost", [" is below zero.", " has more than 4 decimals.", " is not an amount in dollars written as digits."]],
  ["Quantity on hand", [" is not a whole number", " is below zero."]],
  ["Reorder point", [" is not a whole number", " is below zero."]],
  ["Active", [" is not true or false."]],
  ["Lot tracked", [" is not true or false."]],
  ["Tags", [" are not lower case, each once."]],
  ["First received", [" is not a day on the calendar", " is not written as year-month-day."]],
  ["Discontinued on", [" is not a day on the calendar", " is not written as year-month-day."]],
  ["Dimensions has the unit", [", not cm or in."]]
]

const literally: (text: string) => string = Str.replaceAll(".", "\\.")
// A reason whose every quote opens a cell after a past label or closes it before the words that label took: read so,
// no cell holds a quote, and the cells are exactly what stands between a quote and the next. Anchored at the start,
// and a cell or the text between two cells cannot hold a quote, so it is read once, in linear time.
const everyQuotePlaced = new RegExp(
  `^(?:[^"]*(?:^|\\. )(?:${A.join(
    A.map(pastSentences, ([label, after]) => `${label} "[^"]*"(?=${A.join(A.map(after, literally), "|")})`),
    "|"
  )}))*[^"]*$`
)

// The pairing read before, and the floor: a quote opens a cell after the start, a space or "(", and closes it before a
// space, a stop, a comma, a colon, ")" or the end; the cell runs to the last such closing quote before the next quote
// that only opens. So an inch mark (`12" pipe`) or a quote inside a word stays in its cell.
const quotedValue = /(?<=^|[\s(])"((?:(?!(?<=[\s(])"(?![\s.,;:)]|$))[\s\S])*)"(?=[\s.,;:)]|$)/

// How many of a cell's characters, from its start, `said` shows: all of a short one, the first ones of a long one.
const headOf = (cell: string): number => {
  const parts = saidParts(cell)
  return Str.isEmpty(parts.length) ? parts.text.length : parts.text.length - 1
}

type ReasonReading = {
  readonly text: string
  readonly parts: ReadonlyArray<string>
  readonly kept: ReadonlyArray<number>
}

// A reason read with its cells where `separator` puts them (each odd part of the split), each said again as the
// review says one, and cut to the length the result reads. With its parts as they stand in the reason, and how many
// characters of each part, from its start, the cut text shows: of a cell, those after its opening quote.
const readWith: {
  (separator: string | RegExp): (reason: string) => ReasonReading
  (reason: string, separator: string | RegExp): ReasonReading
} = dual(2, (reason: string, separator: string | RegExp): ReasonReading => {
  const parts = Str.split(reason, separator)
  const shown = A.map(parts, (part, index) => (index % 2 === 1 ? said(part) : part))
  const whole = A.join(shown, "")
  const text = clipped(whole, maxReason)
  const room = whole.length <= maxReason ? whole.length : text.length - 1
  const kept = A.map(
    A.zip(
      parts,
      A.scan(shown, 0, (start, part) => start + part.length)
    ),
    ([part, start], index) => {
      const length = index % 2 === 1 ? Math.min(headOf(part), room - start - 1) : Math.min(part.length, room - start)
      return Math.max(0, length)
    }
  )
  return { text, parts, kept }
})

const quotesIn = (text: string): number => Str.split(text, '"').length - 1

// Whether the exact reading shows every character of the reason the pairing shows, in a cell or out of one, quotes
// aside. A split takes one quote at each of its places, so a part starts after as many quotes as it has parts before
// it and those parts hold: what the pairing shows of a part, split at its own quotes, is the start of the exact parts
// from that one on, each but the last whole. The exact reading must show each of them at least as far.
const showsAllOf: {
  (exact: Pick<ReasonReading, "kept">): (paired: Pick<ReasonReading, "parts" | "kept">) => boolean
  (paired: Pick<ReasonReading, "parts" | "kept">, exact: Pick<ReasonReading, "kept">): boolean
} = dual(2, (paired: Pick<ReasonReading, "parts" | "kept">, exact: Pick<ReasonReading, "kept">): boolean =>
  A.every(
    A.zip(
      A.zip(paired.parts, paired.kept),
      A.scan(paired.parts, 0, (count, part) => count + quotesIn(part))
    ),
    ([[part, kept], held], index) =>
      A.every(Str.split(Str.slice(0, kept)(part), '"'), (piece, step) =>
        O.exists(A.get(exact.kept, index + held + step), (shown) => shown >= piece.length)
      )
  )
)

// Every version before `said` named a field's problem once in a reason (one problem a field), so an exact reading
// that quotes a label twice has read a cell's own text as a sentence.
const pastLabels = A.dedupe(A.map(pastSentences, ([label]) => label))
const labelBefore = new RegExp(`(?:^|\\. )(${A.join(pastLabels, "|")}) $`)
const eachLabelOnce = (parts: ReadonlyArray<string>): boolean => {
  const labels = A.filterMap(
    A.filter(parts, (_, index) => index % 2 === 0 && index < parts.length - 1),
    Filter.fromPredicateOption((part) => O.flatMap(Str.match(labelBefore)(part), (found) => A.get(found, 1)))
  )
  return HashSet.size(HashSet.fromIterable(labels)) === labels.length
}

/**
 * A past reason longer than the result reads, read again: its quoted cells each said as the review says one today
 * (`said`), a cell past `maxSaid` characters becoming its first ones and "…" with its length after the closing quote,
 * and the whole cut at its end to `maxReason`. It is read with its quotes paired by where they stand, as before. Where
 * every quote opens a cell after one of the past labels or closes it before the words that label took, it is also
 * read exactly, the cells being what stands between one quote and the next; that reading is taken only when it
 * names each label once and shows every character of the reason the pairing shows, in a cell or out of one, so no
 * reason says less of its problems than it did. Where the pairing is taken it keeps its gaps: a cell
 * holding a quote that opens a word of its own (`say "hi`) ends early, and the cell before one that starts with a
 * space or a stop can run into it. A cell whose own text is the end of one past sentence and the start of another,
 * with nothing else, reads the same either way, and is read as two. A long cell named without quotes (a vendor, a
 * SKU) is never shortened.
 *
 * **Example** (Keeping the quoted prefix and original category length)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { pastReasonShortened } from "./importRows.ts"
 *
 * const text = pastReasonShortened(`Category "${Str.repeat(4000)("x")}" is not one of the 5 categories.`)
 * text === `Category "${Str.repeat(80)("x")}…" (4,000 characters) is not one of the 5 categories.`
 * // => true
 * ```
 *
 * @category converting
 */
export const pastReasonShortened = (reason: string): string => {
  const paired = readWith(reason, quotedValue)
  if (!everyQuotePlaced.test(reason)) return paired.text
  const exact = readWith(reason, '"')
  return eachLabelOnce(exact.parts) && showsAllOf(paired, exact) ? exact.text : paired.text
}

/**
 * A stored reason, its long quoted values shortened to fit the length the result reads
 *
 * **Details**
 *
 * A reason as `importOutcome` holds it, written by any version. A confirm today never writes one past `maxReason`
 * (`fitted` holds the plan to it), so it reads as written. One a past version wrote by quoting whole cells, and that
 * is longer, reads with its quoted values said again as the review says them, and is cut at its end only if it is
 * still too long, losing the problems past the cut: a past import's Result and download still answer. Encoding writes
 * it as it is.
 *
 * @see {@link StoredReason.Encoded} for the stored reason supplied as a string
 * @category models
 */
export const StoredReason = S.String.pipe(
  S.decodeTo(
    S.toType(S.String.check(S.isMaxLength(maxReason))),
    SchemaTransformation.transform({
      decode: (reason) => (reason.length <= maxReason ? reason : pastReasonShortened(reason)),
      encode: (reason) => reason
    })
  ),
  $I.annotate("StoredReason", {
    description: "A stored reason, its long quoted values shortened to fit the length the result reads"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type StoredReason = typeof StoredReason.Type
export declare namespace StoredReason {
  /**
   * The reason text persisted with an import outcome.
   *
   * @see {@link StoredReason} for the schema that checks the stored reason supplied as a string
   * @category models
   */
  export type Encoded = string
}

// Where the item is in the file and what it is called, as `importOutcome` keeps it.
const outcomePlace = {
  rowNumber: RowNumber,
  part: Part,
  sku: S.String.pipe($I.annotate("Sku", { description: "The SKU recorded for an import outcome." })),
  name: S.String.pipe($I.annotate("Name", { description: "The item name recorded for an import outcome." }))
}
// A row whose item was written: no reason, and nobody who decided it.
const noReason = { reason: S.Literal(""), decidedBy: S.Null, decidedByName: S.Null }
// A row that was already there: its reason, and nobody who decided it.
const alreadyReason = { reason: OutcomeReason, decidedBy: S.Null, decidedByName: S.Null }
const outcomeStatuses = LiteralKit(["Ready", "Update", "Already", "NotImported"])
const noDecider = { decidedBy: null, decidedByName: null } as const

class ReadyOutcome extends S.Opaque<ReadyOutcome, { readonly brand: unique symbol }>()(
  S.Struct({ ...outcomePlace, status: S.tag("Ready") }).pipe(
    $I.annotate("ReadyOutcome", { description: "A new item to write" })
  )
) {}
class UpdateOutcome extends S.Opaque<UpdateOutcome, { readonly brand: unique symbol }>()(
  S.Struct({ ...outcomePlace, status: S.tag("Update") }).pipe(
    $I.annotate("UpdateOutcome", { description: "A stored item to replace" })
  )
) {}
class AlreadyOutcome extends S.Opaque<AlreadyOutcome, { readonly brand: unique symbol }>()(
  S.Struct({ ...outcomePlace, status: S.tag("Already"), reason: OutcomeReason }).pipe(
    $I.annotate("AlreadyOutcome", {
      description: "An item already in storage and the reason it was left alone"
    })
  )
) {}
class NotImportedOutcome extends S.Opaque<NotImportedOutcome, { readonly brand: unique symbol }>()(
  S.Struct({ ...outcomePlace, status: S.tag("NotImported"), reason: OutcomeReason, decidedBy: DecidedBy }).pipe(
    $I.annotate("NotImportedOutcome", {
      description: "An item left out, why, and who decided"
    })
  )
) {}

const notImportedPlace = { ...outcomePlace, status: S.tag(outcomeStatuses.Enum.NotImported), reason: OutcomeReason }
const notImportedColumns = S.Union([
  S.Struct({
    ...notImportedPlace,
    decidedBy: S.tag(DecidedByKind.Enum.Person),
    decidedByName: S.OptionFromNullOr(DisplayName)
  }),
  S.Struct({ ...notImportedPlace, decidedBy: S.tag(DecidedByKind.Enum.Nobody), decidedByName: S.Null })
]).pipe(S.toTaggedUnion("decidedBy"))

/**
 * The review's verdict on one row, before the confirm knows whether its item landed
 *
 * **Details**
 *
 * The review's verdict before the confirm knows whether the item landed. Its write codec supplies the flat columns
 * for each status, including the empty reason and null attribution on items the confirm will write.
 *
 * @see {@link OutcomeInsert.Encoded} for input fields such as `rowNumber` and `part`
 * @category models
 */
export const OutcomeInsert = outcomeStatuses
  .mapMembers(([ready, update, already]) => [
    S.Struct({ ...outcomePlace, status: ready, ...noReason }).pipe(
      S.decodeTo(
        S.toType(ReadyOutcome),
        SchemaTransformation.transform({
          decode: (row) => ReadyOutcome.make(row),
          encode: (row) => Struct.assign(row, { reason: "", ...noDecider } as const)
        })
      )
    ),
    S.Struct({ ...outcomePlace, status: update, ...noReason }).pipe(
      S.decodeTo(
        S.toType(UpdateOutcome),
        SchemaTransformation.transform({
          decode: (row) => UpdateOutcome.make(row),
          encode: (row) => Struct.assign(row, { reason: "", ...noDecider } as const)
        })
      )
    ),
    S.Struct({ ...outcomePlace, status: already, ...alreadyReason }).pipe(
      S.decodeTo(
        S.toType(AlreadyOutcome),
        SchemaTransformation.transform({
          decode: (row) => AlreadyOutcome.make(row),
          encode: (row) => Struct.assign(row, noDecider)
        })
      )
    ),
    notImportedColumns.pipe(
      S.decodeTo(
        S.toType(NotImportedOutcome),
        SchemaTransformation.transform({
          decode: (row) =>
            NotImportedOutcome.make({
              ...row,
              decidedBy: notImportedColumns.match(row, {
                Person: ({ decidedByName }): DecidedBy => DecidedBy.cases.Person.make({ name: decidedByName }),
                Nobody: (): DecidedBy => DecidedBy.cases.Nobody.make({})
              })
            }),
          encode: ({ decidedBy, ...row }) =>
            DecidedBy.match(decidedBy, {
              Person: ({ name }) => ({ ...row, decidedBy: DecidedByKind.Enum.Person, decidedByName: name }),
              Nobody: () => ({ ...row, decidedBy: DecidedByKind.Enum.Nobody, decidedByName: null })
            })
        })
      )
    )
  ])
  .pipe(
    $I.annotate("OutcomeInsert", {
      description: "The review's verdict on one row, before the confirm knows whether its item landed"
    }),
    S.toTaggedUnion("status"),
    withStatics((schema) => ({
      decodeUnknownEffect: S.decodeUnknownEffect(schema),
      encodeEffect: S.encodeEffect(schema)
    }))
  )

export type OutcomeInsert = typeof OutcomeInsert.Type
export declare namespace OutcomeInsert {
  /**
   * The outcome fields bound when recording what happened to an import row.
   *
   * @see {@link OutcomeInsert} for the schema that checks input fields such as `rowNumber` and `part`
   * @category models
   */
  export type Encoded =
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly status: "Ready"
        readonly reason: ""
        readonly decidedBy: null
        readonly decidedByName: null
      }
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly status: "Update"
        readonly reason: ""
        readonly decidedBy: null
        readonly decidedByName: null
      }
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly status: "Already"
        readonly reason: OutcomeReason.Encoded
        readonly decidedBy: null
        readonly decidedByName: null
      }
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly status: "NotImported"
        readonly reason: OutcomeReason.Encoded
        readonly decidedBy: "Person"
        readonly decidedByName: DisplayName.Encoded | null
      }
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly status: "NotImported"
        readonly reason: OutcomeReason.Encoded
        readonly decidedBy: "Nobody"
        readonly decidedByName: null
      }
}

/**
 * What the outcome rows store for a planned row: the reason of a row that is not written, and who left it out.
 *
 * **Example** (Keeping the reason an existing SKU was skipped)
 *
 * ```ts
 * import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
 * import { outcomeInsertOf } from "./importRows.ts"
 *
 * const row = PlannedRow.cases.Already.make({
 *   rowNumber: 2, part: 0, sku: "RJS-3545", name: "Bracket", reason: "SKU RJS-3545 is already there."
 * })
 * const stored = outcomeInsertOf(row)
 * stored.status === "Already" && stored.reason
 * // => "SKU RJS-3545 is already there."
 * ```
 *
 * @category converting
 */
export const outcomeInsertOf = (row: PlannedRow): OutcomeInsert => {
  const at = { rowNumber: row.rowNumber, part: row.part, sku: row.sku, name: row.name }
  return PlannedRow.match(row, {
    Ready: () => ReadyOutcome.make(at),
    Update: () => UpdateOutcome.make(at),
    Already: ({ reason }) => AlreadyOutcome.make({ ...at, reason }),
    NotImported: ({ reason, decidedBy }) => NotImportedOutcome.make({ ...at, reason, decidedBy })
  })
}

const OutcomePart = optionalPart(Part)

/**
 * What the confirms did with one item of the file, as `importOutcome` holds it, read as any version of the app wrote
 * it: the stored row is a boundary. A created, replaced or taken-back row holds no reason (`''`) and nobody; a reason
 * written before a rule on its form existed reads as it was written, a blank one too; and who decided is read as an
 * Option, so a row a person left out whose name is missing, or is not one a person can read (from before names had a
 * rule), says a person did and names no one; a reason longer than the result reads is cut to it. The strict rules are on what is written (`OutcomeInsert`).
 */
const outcomeFields = {
  ...outcomePlace,
  part: OutcomePart,
  outcome: OutcomeKind,
  decidedBy: S.OptionFromNullOr(DecidedByKind).pipe(
    $I.annotate("DecidedBy", { description: "Who decided the outcome, when a decision was recorded." })
  ),
  decidedByName: S.OptionFromNullOr(S.String).pipe(
    $I.annotate("DecidedByName", {
      description: "The name recorded for the person who decided the outcome, when available."
    })
  )
}
/**
 * Outcome columns for a row whose reason was stored as prose.
 *
 * @category constants
 */
export const earlierOutcomeFields = {
  ...outcomeFields,
  reasonFormat: storedFormat.earlier,
  reason: StoredReason
}
/**
 * Outcome columns for a row whose reason was stored as a case.
 *
 * @category constants
 */
export const currentOutcomeFields = {
  ...outcomeFields,
  reasonFormat: storedFormat.current,
  reason: S.fromJsonString(RecordedReason).pipe(
    $I.annotate("Reason", { description: "The recorded reason for an outcome, read from its stored JSON." })
  )
}
/**
 * A D1 outcome distinguished by the storage format of its reason.
 *
 * @see {@link OutcomeRow.Encoded} for input fields such as `rowNumber` and `part`
 * @category models
 */
export const OutcomeRow = S.Union([S.Struct(currentOutcomeFields), S.Struct(earlierOutcomeFields)]).pipe(
  $I.annotate("OutcomeRow", { description: "A D1 outcome distinguished by the storage format of its reason." }),
  S.toTaggedUnion("reasonFormat"),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
export type OutcomeRow = typeof OutcomeRow.Type
export declare namespace OutcomeRow {
  /**
   * The stored representation of an outcome for one row or split part.
   *
   * @see {@link OutcomeRow} for the schema that checks input fields such as `rowNumber` and `part`
   * @category models
   */
  export type Encoded =
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly outcome: OutcomeKind.Encoded
        readonly reason: StoredReason.Encoded
        readonly decidedBy: DecidedByKind.Encoded | null
        readonly decidedByName: string | null
        readonly reasonFormat: "Case"
      }
    | {
        readonly rowNumber: RowNumber.Encoded
        readonly part: Part.Encoded
        readonly sku: string
        readonly name: string
        readonly outcome: OutcomeKind.Encoded
        readonly reason: StoredReason.Encoded
        readonly decidedBy: DecidedByKind.Encoded | null
        readonly decidedByName: string | null
        readonly reasonFormat?: null
      }
}

const outcomeWithPart = (row: OutcomeRow): RowOutcome =>
  outcomeOf({
    rowNumber: row.rowNumber,
    part: row.part,
    sku: row.sku,
    name: row.name,
    outcome: row.outcome,
    reason: row.reason,
    decidedBy: O.contains(row.decidedBy, DecidedByKind.Enum.Person)
      ? DecidedBy.cases.Person.make({ name: O.flatMap(row.decidedByName, DisplayName.decodeOption) })
      : DecidedBy.cases.Nobody.make({})
  })

/**
 * An outcome as the result and download read it
 *
 * **Details**
 *
 * The outcome projection used by SQL, from the same permissive columns as {@link OutcomeRow}.
 *
 * @see {@link OutcomeRead.Encoded} for the `OutcomeRow.Encoded` input for OutcomeRead
 * @category models
 */
export const OutcomeRead = OutcomeRow.pipe(
  S.decodeTo(S.toType(RowOutcome), {
    decode: SchemaGetter.transform(outcomeWithPart),
    encode: SchemaGetter.forbiddenEncoding
  }),
  $I.annotate("OutcomeRead", { description: "An outcome as the result and download read it" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type OutcomeRead = typeof OutcomeRead.Type

export declare namespace OutcomeRead {
  /**
   * The outcome columns used by the result screen and download.
   *
   * @see {@link OutcomeRead} for the schema that checks the `OutcomeRow.Encoded` input for OutcomeRead
   * @see {@link OutcomeRow.Encoded} for the stored outcome columns this alias reuses
   * @category models
   */
  export type Encoded = OutcomeRow.Encoded
}
