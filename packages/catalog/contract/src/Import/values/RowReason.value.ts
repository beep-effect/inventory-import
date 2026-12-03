/**
 * The reason a reviewed row waits, was left out or already exists. A file cell keeps its original spelling.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Field } from "../../values/Field.value.ts"
import { ComparedValue } from "./ComparedValue.value.ts"

/** The facts behind one reason in a row review. */
export const RowReason = S.TaggedUnion({
  NoColumn: { field: Field },
  Missing: { field: Field },
  DiscontinuedImplicit: { date: S.String },
  DiscontinuedActive: { date: S.String },
  Spaces: { field: Field, cell: S.String },
  InvalidSku: { cell: S.String },
  LongName: { length: S.Natural, maximum: S.Natural },
  InvalidCategory: { cell: S.String, count: S.Natural },
  InvalidUnit: { cell: S.String, units: S.Array(S.String) },
  NegativeCost: { cell: S.String },
  CostPrecision: { cell: S.String },
  InvalidCost: { cell: S.String },
  FractionalCount: { field: Field, cell: S.String },
  NegativeCount: { field: Field, cell: S.String },
  InvalidCount: { field: Field, cell: S.String },
  InvalidBoolean: { field: Field, cell: S.String },
  InvalidTags: { cell: S.String },
  ImpossibleDay: { field: Field, cell: S.String },
  ShortYear: { field: Field, raw: S.String },
  InvalidDay: { field: Field, cell: S.String },
  UnreadableDimensions: {},
  MissingMeasurements: { missing: S.Array(S.String) },
  NonpositiveMeasurement: {},
  InvalidDimensionUnit: { cell: S.String },
  UnreadableVendors: {},
  TooManyVendors: { count: S.Natural },
  VendorNameMissing: { position: S.Natural },
  VendorCostMissing: { position: S.Natural, name: S.String },
  VendorCostInvalid: { position: S.Natural, name: S.String, written: S.String },
  VendorLeadInvalid: { position: S.Natural, name: S.String, days: S.Finite },
  VendorLeadTooLong: { position: S.Natural, name: S.String, days: S.Finite, maximum: S.Natural },
  PreferredVendors: { count: S.Natural, names: S.Array(S.String) },
  SkuInUse: { sku: S.String },
  CopyOfRows: { rivals: S.Struct({ places: S.Array(S.String), remaining: S.Natural }) },
  ClashingRows: { sku: S.String, rivals: S.Struct({ places: S.Array(S.String), remaining: S.Natural }) },
  StoredDiffers: {
    sku: S.String,
    differences: S.Array(S.Struct({ field: Field, stored: ComparedValue, file: ComparedValue }))
  },
  LeftOut: {},
  KeptCopy: { kept: S.String },
  KeptClash: { sku: S.String, kept: S.String },
  PreviouslyImported: {},
  KeptStored: { sku: S.String },
  AlreadyThere: { sku: S.String },
  UnreadableValue: {}
}).annotate({ identifier: "RowReason", description: "The facts behind one reason in a row review" })
export type RowReason = typeof RowReason.Type
export declare namespace RowReason {
  export type Encoded =
    | { readonly _tag: "NoColumn"; readonly field: Field.Encoded }
    | { readonly _tag: "Missing"; readonly field: Field.Encoded }
    | { readonly _tag: "DiscontinuedImplicit"; readonly date: string }
    | { readonly _tag: "DiscontinuedActive"; readonly date: string }
    | { readonly _tag: "Spaces"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "InvalidSku"; readonly cell: string }
    | { readonly _tag: "LongName"; readonly length: number; readonly maximum: number }
    | { readonly _tag: "InvalidCategory"; readonly cell: string; readonly count: number }
    | { readonly _tag: "InvalidUnit"; readonly cell: string; readonly units: ReadonlyArray<string> }
    | { readonly _tag: "NegativeCost"; readonly cell: string }
    | { readonly _tag: "CostPrecision"; readonly cell: string }
    | { readonly _tag: "InvalidCost"; readonly cell: string }
    | { readonly _tag: "FractionalCount"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "NegativeCount"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "InvalidCount"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "InvalidBoolean"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "InvalidTags"; readonly cell: string }
    | { readonly _tag: "ImpossibleDay"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "ShortYear"; readonly field: Field.Encoded; readonly raw: string }
    | { readonly _tag: "InvalidDay"; readonly field: Field.Encoded; readonly cell: string }
    | { readonly _tag: "UnreadableDimensions" }
    | { readonly _tag: "MissingMeasurements"; readonly missing: ReadonlyArray<string> }
    | { readonly _tag: "NonpositiveMeasurement" }
    | { readonly _tag: "InvalidDimensionUnit"; readonly cell: string }
    | { readonly _tag: "UnreadableVendors" }
    | { readonly _tag: "TooManyVendors"; readonly count: number }
    | { readonly _tag: "VendorNameMissing"; readonly position: number }
    | { readonly _tag: "VendorCostMissing"; readonly position: number; readonly name: string }
    | { readonly _tag: "VendorCostInvalid"; readonly position: number; readonly name: string; readonly written: string }
    | { readonly _tag: "VendorLeadInvalid"; readonly position: number; readonly name: string; readonly days: number }
    | {
        readonly _tag: "VendorLeadTooLong"
        readonly position: number
        readonly name: string
        readonly days: number
        readonly maximum: number
      }
    | { readonly _tag: "PreferredVendors"; readonly count: number; readonly names: ReadonlyArray<string> }
    | { readonly _tag: "SkuInUse"; readonly sku: string }
    | {
        readonly _tag: "CopyOfRows"
        readonly rivals: { readonly places: ReadonlyArray<string>; readonly remaining: number }
      }
    | {
        readonly _tag: "ClashingRows"
        readonly sku: string
        readonly rivals: { readonly places: ReadonlyArray<string>; readonly remaining: number }
      }
    | {
        readonly _tag: "StoredDiffers"
        readonly sku: string
        readonly differences: ReadonlyArray<{
          readonly field: Field.Encoded
          readonly stored: ComparedValue.Encoded
          readonly file: ComparedValue.Encoded
        }>
      }
    | { readonly _tag: "LeftOut" }
    | { readonly _tag: "KeptCopy"; readonly kept: string }
    | { readonly _tag: "KeptClash"; readonly sku: string; readonly kept: string }
    | { readonly _tag: "PreviouslyImported" }
    | { readonly _tag: "KeptStored"; readonly sku: string }
    | { readonly _tag: "AlreadyThere"; readonly sku: string }
    | { readonly _tag: "UnreadableValue" }
}
