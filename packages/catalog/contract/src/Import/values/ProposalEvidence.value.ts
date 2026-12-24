/**
 * The evidence for a proposed change and the labels of its alternative readings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { recordedCellFields } from "../../internal/recordedCellFields.ts"
import { Field } from "../../values/Field.value.ts"
import { RowNumber } from "../../values/RowNumber.value.ts"
import { CaseText, CellExcerpt, storedText } from "./CellExcerpt.value.ts"

const positive = S.Natural.check(S.isGreaterThan(0))
const key = S.annotateKey
const row = RowNumber.pipe(key({ description: "The row's position in the source file" }))
const cell = CaseText.pipe(key({ description: "The source cell text supporting the proposal" }))
const matchingRows = positive.pipe(key({ description: "The number of rows with the source cell's value" }))
const rows = S.Natural.pipe(key({ description: "The number of data rows in the source file" }))
const agreeing = S.Natural.pipe(key({ description: "The number of other rows with the suggested value" }))
const to = S.String.pipe(key({ description: "The suggested value" }))
const date = S.String.pipe(key({ description: "The date this reading would write" }))
const description = S.String.pipe(key({ description: "The row's description" }))
const count = positive.pipe(key({ description: "The number of categories on the list" }))
const written = CaseText.pipe(key({ description: "The category as written in the file" }))
const fieldLabel = Field.pipe(key({ description: "The field without a matched column" }))
const heading = CaseText.pipe(key({ description: "The suggested file column's heading" }))
const filled = S.Natural.pipe(key({ description: "The number of filled cells under the heading" }))
const clippedDigits = CaseText.pipe(key({ description: "The digits after removing grouping commas" }))
const dates = positive.pipe(key({ description: "The number of dates that admit only the proposed order" }))
const nonEmptyCell = S.Union([S.NonEmptyString, CellExcerpt])
const countMatchesNames = S.makeFilter(
  ({ count, names }: { readonly count: number; readonly names: ReadonlyArray<CaseText> }) => count === names.length,
  { description: "The preferred vendor count agrees with the list of names" }
)
const isPeerCount = S.makeFilter(
  ({ agree, peers }: { readonly agree: number; readonly peers: number }) => agree <= peers,
  { description: "Only peers can agree with the proposed category" }
)
const filledFitsRows = ({ filled, rows }: { readonly filled: number; readonly rows: number }): boolean => filled <= rows
const costsFitFilled = S.makeFilter(
  ({ costs, filled }: { readonly costs: number; readonly filled: number }) => costs <= filled,
  { description: "A cost written with a point belongs to a filled cell" }
)

/**
 * Evidence and alternative readings for a proposal
 *
 * **Details**
 *
 * File facts behind a proposal, or the original wording of a stored suggestion.
 *
 * @see {@link ProposalEvidence.Encoded} for the input alternatives including `TrimSpaces.Encoded` and `EquivalentSpelling.Encoded`
 * @category models
 */
export const ProposalEvidence = S.Union([
  S.TaggedStruct("TrimSpaces", { cell, rows: matchingRows }),
  S.TaggedStruct("EquivalentSpelling", { cell, rows: matchingRows, to }),
  S.TaggedStruct("OtherRowsSay", { cell, rows: matchingRows, agreeing, to }),
  S.TaggedStruct("DollarSign", {
    cell,
    rows: matchingRows,
    writing: S.Natural.pipe(key({ description: "The number of costs written without the currency symbol" }))
  }),
  S.TaggedStruct("CanonicalTags", {
    cell,
    rows: matchingRows,
    quotedTo: CaseText.pipe(key({ description: "The normalized tags, displayed in quotes" }))
  }),
  S.TaggedStruct("CapitalSku", { cell, to }),
  S.TaggedStruct("CapitalSkuShared", {
    cell,
    to,
    rivals: positive.pipe(key({ description: "The number of other rows already using the proposed SKU" }))
  }),
  S.TaggedStruct("NearCategory", { cell, rows: matchingRows, to, count, agreeing }),
  S.TaggedStruct("PossibleCommaReadings", {
    cell,
    digits: S.String.pipe(key({ description: "The digits when the comma groups thousands" })),
    decimal: S.String.pipe(key({ description: "The digits when the comma marks the decimal point" }))
  }),
  S.TaggedStruct("ThousandsCost", { cell, clippedDigits }),
  S.TaggedStruct("DecimalCommaCost", {
    cell,
    decimal: S.String.pipe(key({ description: "The digits when the comma marks the decimal point" })),
    costs: S.Natural.pipe(key({ description: "The number of costs written with a decimal point" })),
    filled
  }).check(costsFitFilled),
  S.TaggedStruct("ThousandsCount", {
    cell,
    rows: matchingRows,
    clippedDigits,
    field: Field.pick(["quantityOnHand", "reorderPoint"]).pipe(key({ description: "The whole-number field" }))
  }),
  S.TaggedStruct("UnknownBoolean", {
    cell,
    rows: matchingRows,
    agreeing,
    falseCount: S.Natural.pipe(key({ description: "The number of rows that say false" }))
  }),
  S.TaggedStruct("DayFirst", { dates }),
  S.TaggedStruct("MonthFirst", { dates }),
  S.TaggedStruct("AmbiguousDate", {
    cell,
    monthFirst: S.String.pipe(key({ description: "The date when the month comes first" })),
    dayFirst: S.String.pipe(key({ description: "The date when the day comes first" }))
  }),
  S.TaggedStruct("DiscontinuedImplicit", { date }),
  S.TaggedStruct("DiscontinuedActive", { date }),
  S.TaggedStruct("PreferredChoice", {
    count: S.Natural.check(S.isBetween({ minimum: 2, maximum: 3 })).pipe(
      key({ description: "The number of vendors marked preferred" })
    ),
    names: S.Array(nonEmptyCell.pipe(key({ description: "A vendor marked preferred" })))
      .check(S.isMinLength(2), S.isMaxLength(3))
      .pipe(key({ description: "The names of all vendors marked preferred" }))
  }).check(countMatchesNames),
  S.TaggedStruct("MonthFirstLabel", { date }),
  S.TaggedStruct("DayFirstLabel", { date }),
  S.TaggedStruct("NotActive", {}),
  S.TaggedStruct("NoDiscontinuedDate", {}),
  S.TaggedStruct("PreferredLabel", { name: CaseText.pipe(key({ description: "The vendor that would be preferred" })) }),
  S.TaggedStruct("NameFirstWords", { row, description }),
  S.TaggedStruct("NameFromDescription", { row, description }),
  S.TaggedStruct("NameOtherWords", { row, description }),
  S.TaggedStruct("CategoryNoPeers", { written, row, count }),
  S.TaggedStruct("CategoryPeers", {
    written,
    row,
    count,
    agree: S.Natural.pipe(key({ description: "The number of peer rows that use the suggested category" })),
    peers: positive.pipe(
      key({ description: "The number of other rows sharing the first name word and having a valid category" })
    ),
    first: nonEmptyCell.pipe(key({ description: "The first word shared by the item names" })),
    to
  }).check(isPeerCount),
  S.TaggedStruct("ColumnEvidence", { fieldLabel, heading, filled, rows }).check(
    S.makeFilter(filledFitsRows, {
      description: "The number of filled cells cannot exceed the number of source rows"
    })
  ),
  S.TaggedStruct("ColumnExamples", {
    fieldLabel,
    heading,
    filled,
    rows,
    examples: S.NonEmptyArray(
      S.NonEmptyString.check(S.isPattern(/\S/)).pipe(key({ description: "A filled cell under the heading" }))
    ).pipe(key({ description: "Sample values under the suggested heading" }))
  }).check(
    S.makeFilter(({ examples, filled, rows }) => examples.length <= filled && filledFitsRows({ filled, rows }), {
      description: "Examples come from filled cells, and the filled cells come from source rows"
    })
  ),
  S.TaggedStruct("Legacy", {
    text: S.String.pipe(key({ description: "The original stored wording, including blank bases" }))
  })
]).pipe(
  $I.annotate("ProposalEvidence", { description: "Evidence and alternative readings for a proposal" }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type ProposalEvidence = typeof ProposalEvidence.Type
export declare namespace ProposalEvidence {
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"TrimSpaces"`.
   *
   * @category models
   */
  export type TrimSpaces = Extract<ProposalEvidence, { readonly _tag: "TrimSpaces" }>
  /**
   * The wire representation of the `TrimSpaces` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TrimSpaces {
    /**
     * The `TrimSpaces` case of `ProposalEvidence` in its serialized form, with `cell`, `rows`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TrimSpaces"
      readonly cell: CaseText.Encoded
      readonly rows: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"EquivalentSpelling"`.
   *
   * @category models
   */
  export type EquivalentSpelling = Extract<ProposalEvidence, { readonly _tag: "EquivalentSpelling" }>
  /**
   * The wire representation of the `EquivalentSpelling` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace EquivalentSpelling {
    /**
     * The `EquivalentSpelling` case of `ProposalEvidence` in its serialized form, with `cell`, `rows`, `to`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "EquivalentSpelling"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly to: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"OtherRowsSay"`.
   *
   * @category models
   */
  export type OtherRowsSay = Extract<ProposalEvidence, { readonly _tag: "OtherRowsSay" }>
  /**
   * The wire representation of the `OtherRowsSay` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OtherRowsSay {
    /**
     * The `OtherRowsSay` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OtherRowsSay"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly agreeing: number
      readonly to: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"DollarSign"`.
   *
   * @category models
   */
  export type DollarSign = Extract<ProposalEvidence, { readonly _tag: "DollarSign" }>
  /**
   * The wire representation of the `DollarSign` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DollarSign {
    /**
     * The `DollarSign` case of `ProposalEvidence` in its serialized form, with `cell`, `rows`, `writing`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DollarSign"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly writing: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"CanonicalTags"`.
   *
   * @category models
   */
  export type CanonicalTags = Extract<ProposalEvidence, { readonly _tag: "CanonicalTags" }>
  /**
   * The wire representation of the `CanonicalTags` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CanonicalTags {
    /**
     * The `CanonicalTags` case of `ProposalEvidence` in its serialized form, with `cell`, `rows`, `quotedTo`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CanonicalTags"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly quotedTo: CaseText.Encoded
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"CapitalSku"`.
   *
   * @category models
   */
  export type CapitalSku = Extract<ProposalEvidence, { readonly _tag: "CapitalSku" }>
  /**
   * The wire representation of the `CapitalSku` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CapitalSku {
    /**
     * The `CapitalSku` case of `ProposalEvidence` in its serialized form, with `cell`, `to`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CapitalSku"
      readonly cell: CaseText.Encoded
      readonly to: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"CapitalSkuShared"`.
   *
   * @category models
   */
  export type CapitalSkuShared = Extract<ProposalEvidence, { readonly _tag: "CapitalSkuShared" }>
  /**
   * The wire representation of the `CapitalSkuShared` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CapitalSkuShared {
    /**
     * The `CapitalSkuShared` case of `ProposalEvidence` in its serialized form, with `cell`, `to`, `rivals`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CapitalSkuShared"
      readonly cell: CaseText.Encoded
      readonly to: string
      readonly rivals: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"NearCategory"`.
   *
   * @category models
   */
  export type NearCategory = Extract<ProposalEvidence, { readonly _tag: "NearCategory" }>
  /**
   * The wire representation of the `NearCategory` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NearCategory {
    /**
     * The `NearCategory` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NearCategory"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly to: string
      readonly count: number
      readonly agreeing: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"PossibleCommaReadings"`.
   *
   * @category models
   */
  export type PossibleCommaReadings = Extract<ProposalEvidence, { readonly _tag: "PossibleCommaReadings" }>
  /**
   * The wire representation of the `PossibleCommaReadings` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PossibleCommaReadings {
    /**
     * The `PossibleCommaReadings` case of `ProposalEvidence` in its serialized form, with `cell`, `digits`, `decimal`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PossibleCommaReadings"
      readonly cell: CaseText.Encoded
      readonly digits: string
      readonly decimal: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"ThousandsCost"`.
   *
   * @category models
   */
  export type ThousandsCost = Extract<ProposalEvidence, { readonly _tag: "ThousandsCost" }>
  /**
   * The wire representation of the `ThousandsCost` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ThousandsCost {
    /**
     * The `ThousandsCost` case of `ProposalEvidence` in its serialized form, with `cell`, `clippedDigits`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ThousandsCost"
      readonly cell: CaseText.Encoded
      readonly clippedDigits: CaseText.Encoded
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"DecimalCommaCost"`.
   *
   * @category models
   */
  export type DecimalCommaCost = Extract<ProposalEvidence, { readonly _tag: "DecimalCommaCost" }>
  /**
   * The wire representation of the `DecimalCommaCost` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DecimalCommaCost {
    /**
     * The `DecimalCommaCost` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DecimalCommaCost"
      readonly cell: CaseText.Encoded
      readonly decimal: string
      readonly costs: number
      readonly filled: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"ThousandsCount"`.
   *
   * @category models
   */
  export type ThousandsCount = Extract<ProposalEvidence, { readonly _tag: "ThousandsCount" }>
  /**
   * The wire representation of the `ThousandsCount` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ThousandsCount {
    /**
     * The `ThousandsCount` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ThousandsCount"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly clippedDigits: CaseText.Encoded
      readonly field: "quantityOnHand" | "reorderPoint"
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"UnknownBoolean"`.
   *
   * @category models
   */
  export type UnknownBoolean = Extract<ProposalEvidence, { readonly _tag: "UnknownBoolean" }>
  /**
   * The wire representation of the `UnknownBoolean` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownBoolean {
    /**
     * The `UnknownBoolean` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownBoolean"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly agreeing: number
      readonly falseCount: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"DayFirst"`. Read the decoded payload from `dates`.
   *
   * @category models
   */
  export type DayFirst = Extract<ProposalEvidence, { readonly _tag: "DayFirst" }>
  /**
   * The wire representation of the `DayFirst` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DayFirst {
    /**
     * The `DayFirst` case of `ProposalEvidence` in its serialized form, with `dates`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DayFirst"
      readonly dates: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"MonthFirst"`. Read the decoded payload from `dates`.
   *
   * @category models
   */
  export type MonthFirst = Extract<ProposalEvidence, { readonly _tag: "MonthFirst" }>
  /**
   * The wire representation of the `MonthFirst` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MonthFirst {
    /**
     * The `MonthFirst` case of `ProposalEvidence` in its serialized form, with `dates`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MonthFirst"
      readonly dates: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"AmbiguousDate"`.
   *
   * @category models
   */
  export type AmbiguousDate = Extract<ProposalEvidence, { readonly _tag: "AmbiguousDate" }>
  /**
   * The wire representation of the `AmbiguousDate` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AmbiguousDate {
    /**
     * The `AmbiguousDate` case of `ProposalEvidence` in its serialized form, with `cell`, `monthFirst`, `dayFirst`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AmbiguousDate"
      readonly cell: CaseText.Encoded
      readonly monthFirst: string
      readonly dayFirst: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"DiscontinuedImplicit"`. Read the decoded payload from `date`.
   *
   * @category models
   */
  export type DiscontinuedImplicit = Extract<ProposalEvidence, { readonly _tag: "DiscontinuedImplicit" }>
  /**
   * The wire representation of the `DiscontinuedImplicit` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DiscontinuedImplicit {
    /**
     * The `DiscontinuedImplicit` case of `ProposalEvidence` in its serialized form, with `date`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DiscontinuedImplicit"
      readonly date: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"DiscontinuedActive"`. Read the decoded payload from `date`.
   *
   * @category models
   */
  export type DiscontinuedActive = Extract<ProposalEvidence, { readonly _tag: "DiscontinuedActive" }>
  /**
   * The wire representation of the `DiscontinuedActive` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DiscontinuedActive {
    /**
     * The `DiscontinuedActive` case of `ProposalEvidence` in its serialized form, with `date`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DiscontinuedActive"
      readonly date: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"PreferredChoice"`.
   *
   * @category models
   */
  export type PreferredChoice = Extract<ProposalEvidence, { readonly _tag: "PreferredChoice" }>
  /**
   * The wire representation of the `PreferredChoice` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PreferredChoice {
    /**
     * The `PreferredChoice` case of `ProposalEvidence` in its serialized form, with `count`, `names`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PreferredChoice"
      readonly count: number
      readonly names: ReadonlyArray<CaseText.Encoded>
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"MonthFirstLabel"`. Read the decoded payload from `date`.
   *
   * @category models
   */
  export type MonthFirstLabel = Extract<ProposalEvidence, { readonly _tag: "MonthFirstLabel" }>
  /**
   * The wire representation of the `MonthFirstLabel` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MonthFirstLabel {
    /**
     * The `MonthFirstLabel` case of `ProposalEvidence` in its serialized form, with `date`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MonthFirstLabel"
      readonly date: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"DayFirstLabel"`. Read the decoded payload from `date`.
   *
   * @category models
   */
  export type DayFirstLabel = Extract<ProposalEvidence, { readonly _tag: "DayFirstLabel" }>
  /**
   * The wire representation of the `DayFirstLabel` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DayFirstLabel {
    /**
     * The `DayFirstLabel` case of `ProposalEvidence` in its serialized form, with `date`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DayFirstLabel"
      readonly date: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"NotActive"`.
   *
   * @category models
   */
  export type NotActive = Extract<ProposalEvidence, { readonly _tag: "NotActive" }>
  /**
   * The wire representation of the `NotActive` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotActive {
    /**
     * The `NotActive` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotActive"
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"NoDiscontinuedDate"`.
   *
   * @category models
   */
  export type NoDiscontinuedDate = Extract<ProposalEvidence, { readonly _tag: "NoDiscontinuedDate" }>
  /**
   * The wire representation of the `NoDiscontinuedDate` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoDiscontinuedDate {
    /**
     * The `NoDiscontinuedDate` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoDiscontinuedDate"
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"PreferredLabel"`. Read the decoded payload from `name`.
   *
   * @category models
   */
  export type PreferredLabel = Extract<ProposalEvidence, { readonly _tag: "PreferredLabel" }>
  /**
   * The wire representation of the `PreferredLabel` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace PreferredLabel {
    /**
     * The `PreferredLabel` case of `ProposalEvidence` in its serialized form, with `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "PreferredLabel"
      readonly name: CaseText.Encoded
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"NameFirstWords"`.
   *
   * @category models
   */
  export type NameFirstWords = Extract<ProposalEvidence, { readonly _tag: "NameFirstWords" }>
  /**
   * The wire representation of the `NameFirstWords` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NameFirstWords {
    /**
     * The `NameFirstWords` case of `ProposalEvidence` in its serialized form, with `row`, `description`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NameFirstWords"
      readonly row: number
      readonly description: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"NameFromDescription"`.
   *
   * @category models
   */
  export type NameFromDescription = Extract<ProposalEvidence, { readonly _tag: "NameFromDescription" }>
  /**
   * The wire representation of the `NameFromDescription` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NameFromDescription {
    /**
     * The `NameFromDescription` case of `ProposalEvidence` in its serialized form, with `row`, `description`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NameFromDescription"
      readonly row: number
      readonly description: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"NameOtherWords"`.
   *
   * @category models
   */
  export type NameOtherWords = Extract<ProposalEvidence, { readonly _tag: "NameOtherWords" }>
  /**
   * The wire representation of the `NameOtherWords` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NameOtherWords {
    /**
     * The `NameOtherWords` case of `ProposalEvidence` in its serialized form, with `row`, `description`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NameOtherWords"
      readonly row: number
      readonly description: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"CategoryNoPeers"`.
   *
   * @category models
   */
  export type CategoryNoPeers = Extract<ProposalEvidence, { readonly _tag: "CategoryNoPeers" }>
  /**
   * The wire representation of the `CategoryNoPeers` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CategoryNoPeers {
    /**
     * The `CategoryNoPeers` case of `ProposalEvidence` in its serialized form, with `written`, `row`, `count`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CategoryNoPeers"
      readonly written: CaseText.Encoded
      readonly row: number
      readonly count: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"CategoryPeers"`.
   *
   * @category models
   */
  export type CategoryPeers = Extract<ProposalEvidence, { readonly _tag: "CategoryPeers" }>
  /**
   * The wire representation of the `CategoryPeers` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace CategoryPeers {
    /**
     * The `CategoryPeers` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "CategoryPeers"
      readonly written: CaseText.Encoded
      readonly row: number
      readonly count: number
      readonly agree: number
      readonly peers: number
      readonly first: CaseText.Encoded
      readonly to: string
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"ColumnEvidence"`.
   *
   * @category models
   */
  export type ColumnEvidence = Extract<ProposalEvidence, { readonly _tag: "ColumnEvidence" }>
  /**
   * The wire representation of the `ColumnEvidence` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ColumnEvidence {
    /**
     * The `ColumnEvidence` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ColumnEvidence"
      readonly fieldLabel: Field.Encoded
      readonly heading: CaseText.Encoded
      readonly filled: number
      readonly rows: number
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"ColumnExamples"`.
   *
   * @category models
   */
  export type ColumnExamples = Extract<ProposalEvidence, { readonly _tag: "ColumnExamples" }>
  /**
   * The wire representation of the `ColumnExamples` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ColumnExamples {
    /**
     * The `ColumnExamples` case of `ProposalEvidence` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ColumnExamples"
      readonly fieldLabel: Field.Encoded
      readonly heading: CaseText.Encoded
      readonly filled: number
      readonly rows: number
      readonly examples: readonly [string, ...ReadonlyArray<string>]
    }
  }
  /**
   * Narrows `ProposalEvidence` to records whose `_tag` is `"Legacy"`. Read the decoded payload from `text`.
   *
   * @category models
   */
  export type Legacy = Extract<ProposalEvidence, { readonly _tag: "Legacy" }>
  /**
   * The wire representation of the `Legacy` case of `ProposalEvidence` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Legacy {
    /**
     * The `Legacy` case of `ProposalEvidence` in its serialized form, with `text`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Legacy"
      readonly text: string
    }
  }
  /**
   * The encoded form accepted by the `ProposalEvidence` schema.
   *
   * @see {@link ProposalEvidence} for the schema that distinguishes the cases including `TrimSpaces.Encoded` and `EquivalentSpelling.Encoded`
   * @category models
   */
  export type Encoded =
    | TrimSpaces.Encoded
    | EquivalentSpelling.Encoded
    | OtherRowsSay.Encoded
    | DollarSign.Encoded
    | CanonicalTags.Encoded
    | CapitalSku.Encoded
    | CapitalSkuShared.Encoded
    | NearCategory.Encoded
    | PossibleCommaReadings.Encoded
    | ThousandsCost.Encoded
    | DecimalCommaCost.Encoded
    | ThousandsCount.Encoded
    | UnknownBoolean.Encoded
    | DayFirst.Encoded
    | MonthFirst.Encoded
    | AmbiguousDate.Encoded
    | DiscontinuedImplicit.Encoded
    | DiscontinuedActive.Encoded
    | PreferredChoice.Encoded
    | MonthFirstLabel.Encoded
    | DayFirstLabel.Encoded
    | NotActive.Encoded
    | NoDiscontinuedDate.Encoded
    | PreferredLabel.Encoded
    | NameFirstWords.Encoded
    | NameFromDescription.Encoded
    | NameOtherWords.Encoded
    | CategoryNoPeers.Encoded
    | CategoryPeers.Encoded
    | ColumnEvidence.Encoded
    | ColumnExamples.Encoded
    | Legacy.Encoded
}

/**
 * A recorded proposal keeps a bounded excerpt and original length for the cell values the reader sees clipped.
 *
 * @category converting
 */
export const recordedEvidence = (basis: ProposalEvidence): ProposalEvidence => ({
  ...basis,
  ...recordedCellFields(basis),
  ...("first" in basis ? { first: storedText(basis.first) } : {}),
  ...("heading" in basis ? { heading: storedText(basis.heading) } : {}),
  ...("names" in basis ? { names: A.map(basis.names, storedText) } : {}),
  ...("clippedDigits" in basis ? { clippedDigits: storedText(basis.clippedDigits) } : {}),
  ...("quotedTo" in basis ? { quotedTo: storedText(basis.quotedTo) } : {})
})
