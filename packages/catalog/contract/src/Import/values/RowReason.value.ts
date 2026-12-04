/**
 * The reason a reviewed row waits, was left out or already exists. A file cell keeps its original spelling.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { CaseText, CellExcerpt, storedText } from "./CellExcerpt.value.ts"
import { ComparedValue, recordedComparison } from "./ComparedValue.value.ts"

/**
 * A spreadsheet row and its optional item label
 *
 * **Details**
 *
 * A spreadsheet row and, when it holds several items, the file's label for this item.
 *
 * @category models
 */
export class RowLocation extends S.Opaque<RowLocation, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: RowNumber.annotateKey({ description: "The spreadsheet row's number" }),
    label: S.Union([S.NonEmptyString, CellExcerpt]).pipe(
      S.annotateKey({ description: "The file's label for the item within the row, when there is one" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("RowLocation", { description: "A spreadsheet row and its optional item label" }))
) {}
export declare namespace RowLocation {
  export interface Encoded {
    readonly rowNumber: RowNumber.Encoded
    readonly label?: CaseText.Encoded
  }
}

/**
 * A dimension that must accompany the other two
 *
 * **Details**
 *
 * The dimensions a cell must give together.
 *
 * @category models
 */
// literal-case: length, width and height are JSON dimension field names.
export const MeasurementKey = S.Literals(["length", "width", "height"]).pipe(
  $I.annotate("MeasurementKey", {
    description: "A dimension that must accompany the other two"
  })
)
export type MeasurementKey = typeof MeasurementKey.Type
export declare namespace MeasurementKey {
  export type Encoded = "length" | "width" | "height"
}

const rivalFields = {
  places: S.NonEmptyArray(
    RowLocation.pipe(
      S.decodeTo(S.toType(RowLocation)),
      S.annotateKey({ description: "Where one of the named rivals occurs" })
    )
  ).annotateKey({
    description: "The first rival rows named in the reason"
  }),
  remaining: S.Natural.annotateKey({ description: "How many more rival rows follow the ones named" })
}

const kept = RowLocation.pipe(
  S.decodeTo(S.toType(RowLocation)),
  S.annotateKey({ description: "Where the kept row occurs in the file" })
)

const field = Field.annotateKey({ description: "Which item field the reason concerns" })
const cell = CaseText.annotateKey({ description: "The complete cell text as the file gives it" })
const raw = S.String.annotateKey({ description: "The original date spelling before trying a calendar reading" })
const written = CaseText.annotateKey({
  description: "The unit-cost token inside the vendor JSON, with its digits as written"
})
const date = CaseText.annotateKey({ description: "The date on which the item was discontinued" })
const length = S.Natural.annotateKey({ description: "Number of characters in the item name" })
const maximum = S.Natural.annotateKey({ description: "The limit for the value named by this reason" })
const position = S.Int.check(S.isGreaterThan(0)).annotateKey({
  description: "The vendor’s one-based position in the cell"
})
const name = CaseText.annotateKey({ description: "The vendor name read from the cell" })
const days = S.Finite.annotateKey({ description: "The lead time in days given by the vendor entry" })
const sku = CaseText.annotateKey({ description: "The SKU that links this row with another record" })

/**
 * The facts behind one reason in a row review
 *
 * @category models
 */
export const RowReason = S.TaggedUnion({
  NoColumn: { field },
  Missing: { field },
  DiscontinuedImplicit: { date },
  DiscontinuedActive: { date },
  Spaces: { field, cell },
  InvalidSku: { cell },
  LongName: { length, maximum },
  InvalidCategory: {
    cell,
    count: S.Natural.annotateKey({ description: "How many allowed categories the reader could choose" })
  },
  InvalidUnit: {
    cell,
    units: S.NonEmptyArray(S.NonEmptyString.annotateKey({ description: "One allowed unit of measure" })).annotateKey({
      description: "The units of measure the reader could choose"
    })
  },
  NegativeCost: { cell },
  CostPrecision: { cell },
  InvalidCost: { cell },
  FractionalCount: { field, cell },
  NegativeCount: { field, cell },
  InvalidCount: { field, cell },
  InvalidBoolean: { field, cell },
  InvalidTags: { cell },
  ImpossibleDay: { field, cell },
  ShortYear: { field, raw },
  InvalidDay: { field, cell },
  UnreadableDimensions: {},
  MissingMeasurements: {
    missing: S.NonEmptyArray(MeasurementKey.annotateKey({ description: "A measurement absent from the cell" }))
      .check(S.isMaxLength(3), S.isUnique())
      .annotateKey({ description: "The dimensions the file left out" })
  },
  NonpositiveMeasurement: {},
  InvalidDimensionUnit: { cell },
  UnreadableVendors: {},
  TooManyVendors: {
    count: S.Int.check(S.isGreaterThan(3)).annotateKey({ description: "How many vendors the cell lists" })
  },
  VendorNameMissing: { position },
  VendorCostMissing: { position, name },
  VendorCostInvalid: { position, name, written },
  VendorLeadInvalid: { position, name, days },
  VendorLeadTooLong: { position, name, days, maximum },
  PreferredVendors: {
    names: S.NonEmptyArray(name).check(S.isMinLength(2), S.isMaxLength(3)).annotateKey({
      description: "The vendors the file marks as preferred"
    })
  },
  SkuInUse: { sku },
  CopyOfRows: {
    rivals: S.Struct(rivalFields).annotateKey({ description: "Where the copies of this row occur" })
  },
  ClashingRows: {
    sku,
    rivals: S.Struct(rivalFields).annotateKey({ description: "Where the other rows with this SKU occur" })
  },
  StoredDiffers: {
    sku,
    differences: S.NonEmptyArray(
      S.Struct({
        field,
        stored: ComparedValue.annotateKey({ description: "The value in the stored item" }),
        file: ComparedValue.annotateKey({ description: "The value read from the file" })
      }).annotateKey({ description: "The two values of one field that differs" })
    ).annotateKey({ description: "Every field whose stored value and file value differ" })
  },
  LeftOut: {},
  KeptCopy: { kept },
  KeptClash: { sku, kept },
  PreviouslyImported: {},
  KeptStored: { sku },
  AlreadyThere: { sku },
  UnreadableValue: {}
}).pipe($I.annotate("RowReason", { description: "The facts behind one reason in a row review" }))
export type RowReason = typeof RowReason.Type
export declare namespace RowReason {
  export type NoColumn = Extract<RowReason, { readonly _tag: "NoColumn" }>
  export namespace NoColumn {
    export type Encoded = { readonly _tag: "NoColumn"; readonly field: Field.Encoded }
  }
  export type Missing = Extract<RowReason, { readonly _tag: "Missing" }>
  export namespace Missing {
    export type Encoded = { readonly _tag: "Missing"; readonly field: Field.Encoded }
  }
  export type DiscontinuedImplicit = Extract<RowReason, { readonly _tag: "DiscontinuedImplicit" }>
  export namespace DiscontinuedImplicit {
    export type Encoded = { readonly _tag: "DiscontinuedImplicit"; readonly date: CaseText.Encoded }
  }
  export type DiscontinuedActive = Extract<RowReason, { readonly _tag: "DiscontinuedActive" }>
  export namespace DiscontinuedActive {
    export type Encoded = { readonly _tag: "DiscontinuedActive"; readonly date: CaseText.Encoded }
  }
  export type Spaces = Extract<RowReason, { readonly _tag: "Spaces" }>
  export namespace Spaces {
    export type Encoded = { readonly _tag: "Spaces"; readonly field: Field.Encoded; readonly cell: CaseText.Encoded }
  }
  export type InvalidSku = Extract<RowReason, { readonly _tag: "InvalidSku" }>
  export namespace InvalidSku {
    export type Encoded = { readonly _tag: "InvalidSku"; readonly cell: CaseText.Encoded }
  }
  export type LongName = Extract<RowReason, { readonly _tag: "LongName" }>
  export namespace LongName {
    export type Encoded = { readonly _tag: "LongName"; readonly length: number; readonly maximum: number }
  }
  export type InvalidCategory = Extract<RowReason, { readonly _tag: "InvalidCategory" }>
  export namespace InvalidCategory {
    export type Encoded = { readonly _tag: "InvalidCategory"; readonly cell: CaseText.Encoded; readonly count: number }
  }
  export type InvalidUnit = Extract<RowReason, { readonly _tag: "InvalidUnit" }>
  export namespace InvalidUnit {
    export type Encoded = {
      readonly _tag: "InvalidUnit"
      readonly cell: CaseText.Encoded
      readonly units: readonly [string, ...ReadonlyArray<string>]
    }
  }
  export type NegativeCost = Extract<RowReason, { readonly _tag: "NegativeCost" }>
  export namespace NegativeCost {
    export type Encoded = { readonly _tag: "NegativeCost"; readonly cell: CaseText.Encoded }
  }
  export type CostPrecision = Extract<RowReason, { readonly _tag: "CostPrecision" }>
  export namespace CostPrecision {
    export type Encoded = { readonly _tag: "CostPrecision"; readonly cell: CaseText.Encoded }
  }
  export type InvalidCost = Extract<RowReason, { readonly _tag: "InvalidCost" }>
  export namespace InvalidCost {
    export type Encoded = { readonly _tag: "InvalidCost"; readonly cell: CaseText.Encoded }
  }
  export type FractionalCount = Extract<RowReason, { readonly _tag: "FractionalCount" }>
  export namespace FractionalCount {
    export type Encoded = {
      readonly _tag: "FractionalCount"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  export type NegativeCount = Extract<RowReason, { readonly _tag: "NegativeCount" }>
  export namespace NegativeCount {
    export type Encoded = {
      readonly _tag: "NegativeCount"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  export type InvalidCount = Extract<RowReason, { readonly _tag: "InvalidCount" }>
  export namespace InvalidCount {
    export type Encoded = {
      readonly _tag: "InvalidCount"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  export type InvalidBoolean = Extract<RowReason, { readonly _tag: "InvalidBoolean" }>
  export namespace InvalidBoolean {
    export type Encoded = {
      readonly _tag: "InvalidBoolean"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  export type InvalidTags = Extract<RowReason, { readonly _tag: "InvalidTags" }>
  export namespace InvalidTags {
    export type Encoded = { readonly _tag: "InvalidTags"; readonly cell: CaseText.Encoded }
  }
  export type ImpossibleDay = Extract<RowReason, { readonly _tag: "ImpossibleDay" }>
  export namespace ImpossibleDay {
    export type Encoded = {
      readonly _tag: "ImpossibleDay"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  export type ShortYear = Extract<RowReason, { readonly _tag: "ShortYear" }>
  export namespace ShortYear {
    export type Encoded = { readonly _tag: "ShortYear"; readonly field: Field.Encoded; readonly raw: string }
  }
  export type InvalidDay = Extract<RowReason, { readonly _tag: "InvalidDay" }>
  export namespace InvalidDay {
    export type Encoded = {
      readonly _tag: "InvalidDay"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  export type UnreadableDimensions = Extract<RowReason, { readonly _tag: "UnreadableDimensions" }>
  export namespace UnreadableDimensions {
    export type Encoded = { readonly _tag: "UnreadableDimensions" }
  }
  export type MissingMeasurements = Extract<RowReason, { readonly _tag: "MissingMeasurements" }>
  export namespace MissingMeasurements {
    export type Encoded = {
      readonly _tag: "MissingMeasurements"
      readonly missing: readonly [MeasurementKey.Encoded, ...ReadonlyArray<MeasurementKey.Encoded>]
    }
  }
  export type NonpositiveMeasurement = Extract<RowReason, { readonly _tag: "NonpositiveMeasurement" }>
  export namespace NonpositiveMeasurement {
    export type Encoded = { readonly _tag: "NonpositiveMeasurement" }
  }
  export type InvalidDimensionUnit = Extract<RowReason, { readonly _tag: "InvalidDimensionUnit" }>
  export namespace InvalidDimensionUnit {
    export type Encoded = { readonly _tag: "InvalidDimensionUnit"; readonly cell: CaseText.Encoded }
  }
  export type UnreadableVendors = Extract<RowReason, { readonly _tag: "UnreadableVendors" }>
  export namespace UnreadableVendors {
    export type Encoded = { readonly _tag: "UnreadableVendors" }
  }
  export type TooManyVendors = Extract<RowReason, { readonly _tag: "TooManyVendors" }>
  export namespace TooManyVendors {
    export type Encoded = { readonly _tag: "TooManyVendors"; readonly count: number }
  }
  export type VendorNameMissing = Extract<RowReason, { readonly _tag: "VendorNameMissing" }>
  export namespace VendorNameMissing {
    export type Encoded = { readonly _tag: "VendorNameMissing"; readonly position: number }
  }
  export type VendorCostMissing = Extract<RowReason, { readonly _tag: "VendorCostMissing" }>
  export namespace VendorCostMissing {
    export type Encoded = {
      readonly _tag: "VendorCostMissing"
      readonly position: number
      readonly name: CaseText.Encoded
    }
  }
  export type VendorCostInvalid = Extract<RowReason, { readonly _tag: "VendorCostInvalid" }>
  export namespace VendorCostInvalid {
    export type Encoded = {
      readonly _tag: "VendorCostInvalid"
      readonly position: number
      readonly name: CaseText.Encoded
      readonly written: CaseText.Encoded
    }
  }
  export type VendorLeadInvalid = Extract<RowReason, { readonly _tag: "VendorLeadInvalid" }>
  export namespace VendorLeadInvalid {
    export type Encoded = {
      readonly _tag: "VendorLeadInvalid"
      readonly position: number
      readonly name: CaseText.Encoded
      readonly days: number
    }
  }
  export type VendorLeadTooLong = Extract<RowReason, { readonly _tag: "VendorLeadTooLong" }>
  export namespace VendorLeadTooLong {
    export type Encoded = {
      readonly _tag: "VendorLeadTooLong"
      readonly position: number
      readonly name: CaseText.Encoded
      readonly days: number
      readonly maximum: number
    }
  }
  export type PreferredVendors = Extract<RowReason, { readonly _tag: "PreferredVendors" }>
  export namespace PreferredVendors {
    export type Encoded = {
      readonly _tag: "PreferredVendors"
      readonly names: readonly [CaseText.Encoded, ...ReadonlyArray<CaseText.Encoded>]
    }
  }
  export type SkuInUse = Extract<RowReason, { readonly _tag: "SkuInUse" }>
  export namespace SkuInUse {
    export type Encoded = { readonly _tag: "SkuInUse"; readonly sku: CaseText.Encoded }
  }
  export type CopyOfRows = Extract<RowReason, { readonly _tag: "CopyOfRows" }>
  export namespace CopyOfRows {
    export type Encoded = {
      readonly _tag: "CopyOfRows"
      readonly rivals: {
        readonly places: readonly [RowLocation.Encoded, ...ReadonlyArray<RowLocation.Encoded>]
        readonly remaining: number
      }
    }
  }
  export type ClashingRows = Extract<RowReason, { readonly _tag: "ClashingRows" }>
  export namespace ClashingRows {
    export type Encoded = {
      readonly _tag: "ClashingRows"
      readonly sku: CaseText.Encoded
      readonly rivals: {
        readonly places: readonly [RowLocation.Encoded, ...ReadonlyArray<RowLocation.Encoded>]
        readonly remaining: number
      }
    }
  }
  export type StoredDiffers = Extract<RowReason, { readonly _tag: "StoredDiffers" }>
  export namespace StoredDiffers {
    interface Difference {
      readonly field: Field.Encoded
      readonly stored: ComparedValue.Encoded
      readonly file: ComparedValue.Encoded
    }
    export type Encoded = {
      readonly _tag: "StoredDiffers"
      readonly sku: CaseText.Encoded
      readonly differences: readonly [Difference, ...ReadonlyArray<Difference>]
    }
  }
  export type LeftOut = Extract<RowReason, { readonly _tag: "LeftOut" }>
  export namespace LeftOut {
    export type Encoded = { readonly _tag: "LeftOut" }
  }
  export type KeptCopy = Extract<RowReason, { readonly _tag: "KeptCopy" }>
  export namespace KeptCopy {
    export type Encoded = { readonly _tag: "KeptCopy"; readonly kept: RowLocation.Encoded }
  }
  export type KeptClash = Extract<RowReason, { readonly _tag: "KeptClash" }>
  export namespace KeptClash {
    export type Encoded = {
      readonly _tag: "KeptClash"
      readonly sku: CaseText.Encoded
      readonly kept: RowLocation.Encoded
    }
  }
  export type PreviouslyImported = Extract<RowReason, { readonly _tag: "PreviouslyImported" }>
  export namespace PreviouslyImported {
    export type Encoded = { readonly _tag: "PreviouslyImported" }
  }
  export type KeptStored = Extract<RowReason, { readonly _tag: "KeptStored" }>
  export namespace KeptStored {
    export type Encoded = { readonly _tag: "KeptStored"; readonly sku: CaseText.Encoded }
  }
  export type AlreadyThere = Extract<RowReason, { readonly _tag: "AlreadyThere" }>
  export namespace AlreadyThere {
    export type Encoded = { readonly _tag: "AlreadyThere"; readonly sku: CaseText.Encoded }
  }
  export type UnreadableValue = Extract<RowReason, { readonly _tag: "UnreadableValue" }>
  export namespace UnreadableValue {
    export type Encoded = { readonly _tag: "UnreadableValue" }
  }
  export type Encoded =
    | NoColumn.Encoded
    | Missing.Encoded
    | DiscontinuedImplicit.Encoded
    | DiscontinuedActive.Encoded
    | Spaces.Encoded
    | InvalidSku.Encoded
    | LongName.Encoded
    | InvalidCategory.Encoded
    | InvalidUnit.Encoded
    | NegativeCost.Encoded
    | CostPrecision.Encoded
    | InvalidCost.Encoded
    | FractionalCount.Encoded
    | NegativeCount.Encoded
    | InvalidCount.Encoded
    | InvalidBoolean.Encoded
    | InvalidTags.Encoded
    | ImpossibleDay.Encoded
    | ShortYear.Encoded
    | InvalidDay.Encoded
    | UnreadableDimensions.Encoded
    | MissingMeasurements.Encoded
    | NonpositiveMeasurement.Encoded
    | InvalidDimensionUnit.Encoded
    | UnreadableVendors.Encoded
    | TooManyVendors.Encoded
    | VendorNameMissing.Encoded
    | VendorCostMissing.Encoded
    | VendorCostInvalid.Encoded
    | VendorLeadInvalid.Encoded
    | VendorLeadTooLong.Encoded
    | PreferredVendors.Encoded
    | SkuInUse.Encoded
    | CopyOfRows.Encoded
    | ClashingRows.Encoded
    | StoredDiffers.Encoded
    | LeftOut.Encoded
    | KeptCopy.Encoded
    | KeptClash.Encoded
    | PreviouslyImported.Encoded
    | KeptStored.Encoded
    | AlreadyThere.Encoded
    | UnreadableValue.Encoded
}

const recordedLocation = (place: RowLocation): RowLocation =>
  RowLocation.make({ rowNumber: place.rowNumber, label: O.map(place.label, storedText) })

/** Bound the file text before a plan or an outcome is serialized. Live review cases retain the full cell. */
export const recordedRowReason = (reason: RowReason): RowReason => ({
  ...reason,
  ...("kept" in reason ? { kept: recordedLocation(reason.kept) } : {}),
  ...("rivals" in reason
    ? { rivals: { ...reason.rivals, places: A.map(reason.rivals.places, recordedLocation) } }
    : {}),
  ...(RowReason.guards.StoredDiffers(reason)
    ? {
        differences: A.map(reason.differences, ({ field, stored, file }) => ({
          field,
          stored: recordedComparison(stored),
          file: recordedComparison(file)
        }))
      }
    : {}),
  ...("cell" in reason ? { cell: storedText(reason.cell) } : {}),
  ...("written" in reason ? { written: storedText(reason.written) } : {}),
  ...("sku" in reason ? { sku: storedText(reason.sku) } : {}),
  ...("date" in reason ? { date: storedText(reason.date) } : {}),
  ...("name" in reason ? { name: storedText(reason.name) } : {}),
  ...("names" in reason ? { names: A.map(reason.names, storedText) } : {})
})
