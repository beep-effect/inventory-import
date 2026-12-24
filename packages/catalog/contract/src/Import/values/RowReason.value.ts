/**
 * The reason a reviewed row waits, was left out or already exists. A file cell keeps its original spelling.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { recordedCellFields } from "../../internal/recordedCellFields.ts"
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
 * @see {@link RowLocation.Encoded} for the `rowNumber` and `label` fields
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
  /**
   * The encoded form accepted by the `RowLocation` schema, with `rowNumber`, `label`.
   *
   * @see {@link RowLocation} for the schema that checks the `rowNumber` and `label` fields
   * @category models
   */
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
 * @see {@link MeasurementKey.Encoded} for the input alternatives including `"length"` and `"width"`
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
  /**
   * `MeasurementKey` encodes as `"length"`, `"width"`, or `"height"`.
   *
   * @see {@link MeasurementKey} for the schema that distinguishes the cases including `"length"` and `"width"`
   * @category models
   */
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
 * @see {@link RowReason.Encoded} for the input alternatives including `NoColumn.Encoded` and `Missing.Encoded`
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
}).pipe(
  $I.annotate("RowReason", { description: "The facts behind one reason in a row review" }),
  withStatics((schema) => ({
    equivalence: S.toEquivalence(schema)
  }))
)
export type RowReason = typeof RowReason.Type
export declare namespace RowReason {
  /**
   * Narrows `RowReason` to records whose `_tag` is `"NoColumn"`. Read the decoded payload from `field`.
   *
   * @category models
   */
  export type NoColumn = Extract<RowReason, { readonly _tag: "NoColumn" }>
  /**
   * The wire representation of the `NoColumn` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoColumn {
    /**
     * The `NoColumn` case of `RowReason` in its serialized form, with `field`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "NoColumn"; readonly field: Field.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"Missing"`. Read the decoded payload from `field`.
   *
   * @category models
   */
  export type Missing = Extract<RowReason, { readonly _tag: "Missing" }>
  /**
   * The wire representation of the `Missing` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * The `Missing` case of `RowReason` in its serialized form, with `field`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Missing"; readonly field: Field.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"DiscontinuedImplicit"`. Read the decoded payload from `date`.
   *
   * @category models
   */
  export type DiscontinuedImplicit = Extract<RowReason, { readonly _tag: "DiscontinuedImplicit" }>
  /**
   * The wire representation of the `DiscontinuedImplicit` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DiscontinuedImplicit {
    /**
     * The `DiscontinuedImplicit` case of `RowReason` in its serialized form, with `date`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "DiscontinuedImplicit"; readonly date: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"DiscontinuedActive"`. Read the decoded payload from `date`.
   *
   * @category models
   */
  export type DiscontinuedActive = Extract<RowReason, { readonly _tag: "DiscontinuedActive" }>
  /**
   * The wire representation of the `DiscontinuedActive` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DiscontinuedActive {
    /**
     * The `DiscontinuedActive` case of `RowReason` in its serialized form, with `date`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "DiscontinuedActive"; readonly date: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"Spaces"`.
   *
   * @category models
   */
  export type Spaces = Extract<RowReason, { readonly _tag: "Spaces" }>
  /**
   * The wire representation of the `Spaces` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Spaces {
    /**
     * The `Spaces` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "Spaces"; readonly field: Field.Encoded; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidSku"`. Read the decoded payload from `cell`.
   *
   * @category models
   */
  export type InvalidSku = Extract<RowReason, { readonly _tag: "InvalidSku" }>
  /**
   * The wire representation of the `InvalidSku` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidSku {
    /**
     * The `InvalidSku` case of `RowReason` in its serialized form, with `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidSku"; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"LongName"`.
   *
   * @category models
   */
  export type LongName = Extract<RowReason, { readonly _tag: "LongName" }>
  /**
   * The wire representation of the `LongName` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LongName {
    /**
     * The `LongName` case of `RowReason` in its serialized form, with `length`, `maximum`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "LongName"; readonly length: number; readonly maximum: number }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidCategory"`.
   *
   * @category models
   */
  export type InvalidCategory = Extract<RowReason, { readonly _tag: "InvalidCategory" }>
  /**
   * The wire representation of the `InvalidCategory` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidCategory {
    /**
     * The `InvalidCategory` case of `RowReason` in its serialized form, with `cell`, `count`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidCategory"; readonly cell: CaseText.Encoded; readonly count: number }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidUnit"`.
   *
   * @category models
   */
  export type InvalidUnit = Extract<RowReason, { readonly _tag: "InvalidUnit" }>
  /**
   * The wire representation of the `InvalidUnit` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidUnit {
    /**
     * The `InvalidUnit` case of `RowReason` in its serialized form, with `cell`, `units`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "InvalidUnit"
      readonly cell: CaseText.Encoded
      readonly units: readonly [string, ...ReadonlyArray<string>]
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"NegativeCost"`. Read the decoded payload from `cell`.
   *
   * @category models
   */
  export type NegativeCost = Extract<RowReason, { readonly _tag: "NegativeCost" }>
  /**
   * The wire representation of the `NegativeCost` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NegativeCost {
    /**
     * The `NegativeCost` case of `RowReason` in its serialized form, with `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "NegativeCost"; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"CostPrecision"`. Read the decoded payload from `cell`.
   *
   * @category models
   */
  export type CostPrecision = Extract<RowReason, { readonly _tag: "CostPrecision" }>
  /**
   * The wire representation of the `CostPrecision` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CostPrecision {
    /**
     * The `CostPrecision` case of `RowReason` in its serialized form, with `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "CostPrecision"; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidCost"`. Read the decoded payload from `cell`.
   *
   * @category models
   */
  export type InvalidCost = Extract<RowReason, { readonly _tag: "InvalidCost" }>
  /**
   * The wire representation of the `InvalidCost` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidCost {
    /**
     * The `InvalidCost` case of `RowReason` in its serialized form, with `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidCost"; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"FractionalCount"`.
   *
   * @category models
   */
  export type FractionalCount = Extract<RowReason, { readonly _tag: "FractionalCount" }>
  /**
   * The wire representation of the `FractionalCount` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace FractionalCount {
    /**
     * The `FractionalCount` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "FractionalCount"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"NegativeCount"`.
   *
   * @category models
   */
  export type NegativeCount = Extract<RowReason, { readonly _tag: "NegativeCount" }>
  /**
   * The wire representation of the `NegativeCount` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NegativeCount {
    /**
     * The `NegativeCount` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "NegativeCount"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidCount"`.
   *
   * @category models
   */
  export type InvalidCount = Extract<RowReason, { readonly _tag: "InvalidCount" }>
  /**
   * The wire representation of the `InvalidCount` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidCount {
    /**
     * The `InvalidCount` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "InvalidCount"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidBoolean"`.
   *
   * @category models
   */
  export type InvalidBoolean = Extract<RowReason, { readonly _tag: "InvalidBoolean" }>
  /**
   * The wire representation of the `InvalidBoolean` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidBoolean {
    /**
     * The `InvalidBoolean` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "InvalidBoolean"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidTags"`. Read the decoded payload from `cell`.
   *
   * @category models
   */
  export type InvalidTags = Extract<RowReason, { readonly _tag: "InvalidTags" }>
  /**
   * The wire representation of the `InvalidTags` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidTags {
    /**
     * The `InvalidTags` case of `RowReason` in its serialized form, with `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidTags"; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"ImpossibleDay"`.
   *
   * @category models
   */
  export type ImpossibleDay = Extract<RowReason, { readonly _tag: "ImpossibleDay" }>
  /**
   * The wire representation of the `ImpossibleDay` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ImpossibleDay {
    /**
     * The `ImpossibleDay` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "ImpossibleDay"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"ShortYear"`.
   *
   * @category models
   */
  export type ShortYear = Extract<RowReason, { readonly _tag: "ShortYear" }>
  /**
   * The wire representation of the `ShortYear` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ShortYear {
    /**
     * The `ShortYear` case of `RowReason` in its serialized form, with `field`, `raw`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "ShortYear"; readonly field: Field.Encoded; readonly raw: string }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidDay"`.
   *
   * @category models
   */
  export type InvalidDay = Extract<RowReason, { readonly _tag: "InvalidDay" }>
  /**
   * The wire representation of the `InvalidDay` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidDay {
    /**
     * The `InvalidDay` case of `RowReason` in its serialized form, with `field`, `cell`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "InvalidDay"
      readonly field: Field.Encoded
      readonly cell: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"UnreadableDimensions"`.
   *
   * @category models
   */
  export type UnreadableDimensions = Extract<RowReason, { readonly _tag: "UnreadableDimensions" }>
  /**
   * The wire representation of the `UnreadableDimensions` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnreadableDimensions {
    /**
     * The `UnreadableDimensions` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "UnreadableDimensions" }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"MissingMeasurements"`. Read the decoded payload from `missing`.
   *
   * @category models
   */
  export type MissingMeasurements = Extract<RowReason, { readonly _tag: "MissingMeasurements" }>
  /**
   * The wire representation of the `MissingMeasurements` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MissingMeasurements {
    /**
     * The `MissingMeasurements` case of `RowReason` in its serialized form, with `missing`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "MissingMeasurements"
      readonly missing: readonly [MeasurementKey.Encoded, ...ReadonlyArray<MeasurementKey.Encoded>]
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"NonpositiveMeasurement"`.
   *
   * @category models
   */
  export type NonpositiveMeasurement = Extract<RowReason, { readonly _tag: "NonpositiveMeasurement" }>
  /**
   * The wire representation of the `NonpositiveMeasurement` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NonpositiveMeasurement {
    /**
     * The `NonpositiveMeasurement` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "NonpositiveMeasurement" }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"InvalidDimensionUnit"`. Read the decoded payload from `cell`.
   *
   * @category models
   */
  export type InvalidDimensionUnit = Extract<RowReason, { readonly _tag: "InvalidDimensionUnit" }>
  /**
   * The wire representation of the `InvalidDimensionUnit` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace InvalidDimensionUnit {
    /**
     * The `InvalidDimensionUnit` case of `RowReason` in its serialized form, with `cell`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "InvalidDimensionUnit"; readonly cell: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"UnreadableVendors"`.
   *
   * @category models
   */
  export type UnreadableVendors = Extract<RowReason, { readonly _tag: "UnreadableVendors" }>
  /**
   * The wire representation of the `UnreadableVendors` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnreadableVendors {
    /**
     * The `UnreadableVendors` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "UnreadableVendors" }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"TooManyVendors"`. Read the decoded payload from `count`.
   *
   * @category models
   */
  export type TooManyVendors = Extract<RowReason, { readonly _tag: "TooManyVendors" }>
  /**
   * The wire representation of the `TooManyVendors` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TooManyVendors {
    /**
     * The `TooManyVendors` case of `RowReason` in its serialized form, with `count`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "TooManyVendors"; readonly count: number }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"VendorNameMissing"`. Read the decoded payload from `position`.
   *
   * @category models
   */
  export type VendorNameMissing = Extract<RowReason, { readonly _tag: "VendorNameMissing" }>
  /**
   * The wire representation of the `VendorNameMissing` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace VendorNameMissing {
    /**
     * The `VendorNameMissing` case of `RowReason` in its serialized form, with `position`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "VendorNameMissing"; readonly position: number }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"VendorCostMissing"`.
   *
   * @category models
   */
  export type VendorCostMissing = Extract<RowReason, { readonly _tag: "VendorCostMissing" }>
  /**
   * The wire representation of the `VendorCostMissing` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace VendorCostMissing {
    /**
     * The `VendorCostMissing` case of `RowReason` in its serialized form, with `position`, `name`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "VendorCostMissing"
      readonly position: number
      readonly name: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"VendorCostInvalid"`.
   *
   * @category models
   */
  export type VendorCostInvalid = Extract<RowReason, { readonly _tag: "VendorCostInvalid" }>
  /**
   * The wire representation of the `VendorCostInvalid` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace VendorCostInvalid {
    /**
     * The `VendorCostInvalid` case of `RowReason` in its serialized form, with `position`, `name`, `written`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "VendorCostInvalid"
      readonly position: number
      readonly name: CaseText.Encoded
      readonly written: CaseText.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"VendorLeadInvalid"`.
   *
   * @category models
   */
  export type VendorLeadInvalid = Extract<RowReason, { readonly _tag: "VendorLeadInvalid" }>
  /**
   * The wire representation of the `VendorLeadInvalid` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace VendorLeadInvalid {
    /**
     * The `VendorLeadInvalid` case of `RowReason` in its serialized form, with `position`, `name`, `days`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "VendorLeadInvalid"
      readonly position: number
      readonly name: CaseText.Encoded
      readonly days: number
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"VendorLeadTooLong"`.
   *
   * @category models
   */
  export type VendorLeadTooLong = Extract<RowReason, { readonly _tag: "VendorLeadTooLong" }>
  /**
   * The wire representation of the `VendorLeadTooLong` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace VendorLeadTooLong {
    /**
     * The `VendorLeadTooLong` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "VendorLeadTooLong"
      readonly position: number
      readonly name: CaseText.Encoded
      readonly days: number
      readonly maximum: number
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"PreferredVendors"`. Read the decoded payload from `names`.
   *
   * @category models
   */
  export type PreferredVendors = Extract<RowReason, { readonly _tag: "PreferredVendors" }>
  /**
   * The wire representation of the `PreferredVendors` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PreferredVendors {
    /**
     * The `PreferredVendors` case of `RowReason` in its serialized form, with `names`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "PreferredVendors"
      readonly names: readonly [CaseText.Encoded, ...ReadonlyArray<CaseText.Encoded>]
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"SkuInUse"`. Read the decoded payload from `sku`.
   *
   * @category models
   */
  export type SkuInUse = Extract<RowReason, { readonly _tag: "SkuInUse" }>
  /**
   * The wire representation of the `SkuInUse` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SkuInUse {
    /**
     * The `SkuInUse` case of `RowReason` in its serialized form, with `sku`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "SkuInUse"; readonly sku: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"CopyOfRows"`.
   *
   * @category models
   */
  export type CopyOfRows = Extract<RowReason, { readonly _tag: "CopyOfRows" }>
  /**
   * The wire representation of the `CopyOfRows` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CopyOfRows {
    /**
     * The `CopyOfRows` case of `RowReason` in its serialized form, with `rivals`, `places`, `remaining`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "CopyOfRows"
      readonly rivals: {
        readonly places: readonly [RowLocation.Encoded, ...ReadonlyArray<RowLocation.Encoded>]
        readonly remaining: number
      }
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"ClashingRows"`.
   *
   * @category models
   */
  export type ClashingRows = Extract<RowReason, { readonly _tag: "ClashingRows" }>
  /**
   * The wire representation of the `ClashingRows` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ClashingRows {
    /**
     * The `ClashingRows` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "ClashingRows"
      readonly sku: CaseText.Encoded
      readonly rivals: {
        readonly places: readonly [RowLocation.Encoded, ...ReadonlyArray<RowLocation.Encoded>]
        readonly remaining: number
      }
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"StoredDiffers"`.
   *
   * @category models
   */
  export type StoredDiffers = Extract<RowReason, { readonly _tag: "StoredDiffers" }>
  /**
   * The SKU and field-by-field differences between stored and imported values. See `Encoded` for the serialized fields.
   *
   * @category models
   */
  export namespace StoredDiffers {
    interface Difference {
      readonly field: Field.Encoded
      readonly stored: ComparedValue.Encoded
      readonly file: ComparedValue.Encoded
    }
    /**
     * The `StoredDiffers` case of `RowReason` in its serialized form, with `sku`, `differences`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "StoredDiffers"
      readonly sku: CaseText.Encoded
      readonly differences: readonly [Difference, ...ReadonlyArray<Difference>]
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"LeftOut"`.
   *
   * @category models
   */
  export type LeftOut = Extract<RowReason, { readonly _tag: "LeftOut" }>
  /**
   * The wire representation of the `LeftOut` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LeftOut {
    /**
     * The `LeftOut` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "LeftOut" }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"KeptCopy"`. Read the decoded payload from `kept`.
   *
   * @category models
   */
  export type KeptCopy = Extract<RowReason, { readonly _tag: "KeptCopy" }>
  /**
   * The wire representation of the `KeptCopy` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptCopy {
    /**
     * The `KeptCopy` case of `RowReason` in its serialized form, with `kept`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "KeptCopy"; readonly kept: RowLocation.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"KeptClash"`.
   *
   * @category models
   */
  export type KeptClash = Extract<RowReason, { readonly _tag: "KeptClash" }>
  /**
   * The wire representation of the `KeptClash` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptClash {
    /**
     * The `KeptClash` case of `RowReason` in its serialized form, with `sku`, `kept`.
     *
     * @category models
     */
    export type Encoded = {
      readonly _tag: "KeptClash"
      readonly sku: CaseText.Encoded
      readonly kept: RowLocation.Encoded
    }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"PreviouslyImported"`.
   *
   * @category models
   */
  export type PreviouslyImported = Extract<RowReason, { readonly _tag: "PreviouslyImported" }>
  /**
   * The wire representation of the `PreviouslyImported` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PreviouslyImported {
    /**
     * The `PreviouslyImported` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "PreviouslyImported" }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"KeptStored"`. Read the decoded payload from `sku`.
   *
   * @category models
   */
  export type KeptStored = Extract<RowReason, { readonly _tag: "KeptStored" }>
  /**
   * The wire representation of the `KeptStored` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace KeptStored {
    /**
     * The `KeptStored` case of `RowReason` in its serialized form, with `sku`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "KeptStored"; readonly sku: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"AlreadyThere"`. Read the decoded payload from `sku`.
   *
   * @category models
   */
  export type AlreadyThere = Extract<RowReason, { readonly _tag: "AlreadyThere" }>
  /**
   * The wire representation of the `AlreadyThere` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AlreadyThere {
    /**
     * The `AlreadyThere` case of `RowReason` in its serialized form, with `sku`.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "AlreadyThere"; readonly sku: CaseText.Encoded }
  }
  /**
   * Narrows `RowReason` to records whose `_tag` is `"UnreadableValue"`.
   *
   * @category models
   */
  export type UnreadableValue = Extract<RowReason, { readonly _tag: "UnreadableValue" }>
  /**
   * The wire representation of the `UnreadableValue` case of `RowReason` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnreadableValue {
    /**
     * The `UnreadableValue` case of `RowReason` in its serialized form.
     *
     * @category models
     */
    export type Encoded = { readonly _tag: "UnreadableValue" }
  }
  /**
   * The encoded form accepted by the `RowReason` schema.
   *
   * @see {@link RowReason} for the schema that distinguishes the cases including `NoColumn.Encoded` and `Missing.Encoded`
   * @category models
   */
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

/**
 * Bound the file text before a plan or an outcome is serialized. Live review cases retain the full cell.
 *
 * @category converting
 */
export const recordedRowReason = (reason: RowReason): RowReason => ({
  ...reason,
  ...recordedCellFields(reason),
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
  ...("sku" in reason ? { sku: storedText(reason.sku) } : {}),
  ...("date" in reason ? { date: storedText(reason.date) } : {}),
  ...("names" in reason ? { names: A.map(reason.names, storedText) } : {})
})
