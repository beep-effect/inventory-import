/**
 * The evidence for a proposed change and the labels of its alternative readings.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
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

/** File facts behind a proposal, or the original wording of a stored suggestion. */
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
  export type TrimSpaces = Extract<ProposalEvidence, { readonly _tag: "TrimSpaces" }>
  export namespace TrimSpaces {
    export interface Encoded {
      readonly _tag: "TrimSpaces"
      readonly cell: CaseText.Encoded
      readonly rows: number
    }
  }
  export type EquivalentSpelling = Extract<ProposalEvidence, { readonly _tag: "EquivalentSpelling" }>
  export namespace EquivalentSpelling {
    export interface Encoded {
      readonly _tag: "EquivalentSpelling"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly to: string
    }
  }
  export type OtherRowsSay = Extract<ProposalEvidence, { readonly _tag: "OtherRowsSay" }>
  export namespace OtherRowsSay {
    export interface Encoded {
      readonly _tag: "OtherRowsSay"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly agreeing: number
      readonly to: string
    }
  }
  export type DollarSign = Extract<ProposalEvidence, { readonly _tag: "DollarSign" }>
  export namespace DollarSign {
    export interface Encoded {
      readonly _tag: "DollarSign"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly writing: number
    }
  }
  export type CanonicalTags = Extract<ProposalEvidence, { readonly _tag: "CanonicalTags" }>
  export namespace CanonicalTags {
    export interface Encoded {
      readonly _tag: "CanonicalTags"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly quotedTo: CaseText.Encoded
    }
  }
  export type CapitalSku = Extract<ProposalEvidence, { readonly _tag: "CapitalSku" }>
  export namespace CapitalSku {
    export interface Encoded {
      readonly _tag: "CapitalSku"
      readonly cell: CaseText.Encoded
      readonly to: string
    }
  }
  export type CapitalSkuShared = Extract<ProposalEvidence, { readonly _tag: "CapitalSkuShared" }>
  export namespace CapitalSkuShared {
    export interface Encoded {
      readonly _tag: "CapitalSkuShared"
      readonly cell: CaseText.Encoded
      readonly to: string
      readonly rivals: number
    }
  }
  export type NearCategory = Extract<ProposalEvidence, { readonly _tag: "NearCategory" }>
  export namespace NearCategory {
    export interface Encoded {
      readonly _tag: "NearCategory"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly to: string
      readonly count: number
      readonly agreeing: number
    }
  }
  export type PossibleCommaReadings = Extract<ProposalEvidence, { readonly _tag: "PossibleCommaReadings" }>
  export namespace PossibleCommaReadings {
    export interface Encoded {
      readonly _tag: "PossibleCommaReadings"
      readonly cell: CaseText.Encoded
      readonly digits: string
      readonly decimal: string
    }
  }
  export type ThousandsCost = Extract<ProposalEvidence, { readonly _tag: "ThousandsCost" }>
  export namespace ThousandsCost {
    export interface Encoded {
      readonly _tag: "ThousandsCost"
      readonly cell: CaseText.Encoded
      readonly clippedDigits: CaseText.Encoded
    }
  }
  export type DecimalCommaCost = Extract<ProposalEvidence, { readonly _tag: "DecimalCommaCost" }>
  export namespace DecimalCommaCost {
    export interface Encoded {
      readonly _tag: "DecimalCommaCost"
      readonly cell: CaseText.Encoded
      readonly decimal: string
      readonly costs: number
      readonly filled: number
    }
  }
  export type ThousandsCount = Extract<ProposalEvidence, { readonly _tag: "ThousandsCount" }>
  export namespace ThousandsCount {
    export interface Encoded {
      readonly _tag: "ThousandsCount"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly clippedDigits: CaseText.Encoded
      readonly field: "quantityOnHand" | "reorderPoint"
    }
  }
  export type UnknownBoolean = Extract<ProposalEvidence, { readonly _tag: "UnknownBoolean" }>
  export namespace UnknownBoolean {
    export interface Encoded {
      readonly _tag: "UnknownBoolean"
      readonly cell: CaseText.Encoded
      readonly rows: number
      readonly agreeing: number
      readonly falseCount: number
    }
  }
  export type DayFirst = Extract<ProposalEvidence, { readonly _tag: "DayFirst" }>
  export namespace DayFirst {
    export interface Encoded {
      readonly _tag: "DayFirst"
      readonly dates: number
    }
  }
  export type MonthFirst = Extract<ProposalEvidence, { readonly _tag: "MonthFirst" }>
  export namespace MonthFirst {
    export interface Encoded {
      readonly _tag: "MonthFirst"
      readonly dates: number
    }
  }
  export type AmbiguousDate = Extract<ProposalEvidence, { readonly _tag: "AmbiguousDate" }>
  export namespace AmbiguousDate {
    export interface Encoded {
      readonly _tag: "AmbiguousDate"
      readonly cell: CaseText.Encoded
      readonly monthFirst: string
      readonly dayFirst: string
    }
  }
  export type DiscontinuedImplicit = Extract<ProposalEvidence, { readonly _tag: "DiscontinuedImplicit" }>
  export namespace DiscontinuedImplicit {
    export interface Encoded {
      readonly _tag: "DiscontinuedImplicit"
      readonly date: string
    }
  }
  export type DiscontinuedActive = Extract<ProposalEvidence, { readonly _tag: "DiscontinuedActive" }>
  export namespace DiscontinuedActive {
    export interface Encoded {
      readonly _tag: "DiscontinuedActive"
      readonly date: string
    }
  }
  export type PreferredChoice = Extract<ProposalEvidence, { readonly _tag: "PreferredChoice" }>
  export namespace PreferredChoice {
    export interface Encoded {
      readonly _tag: "PreferredChoice"
      readonly count: number
      readonly names: ReadonlyArray<CaseText.Encoded>
    }
  }
  export type MonthFirstLabel = Extract<ProposalEvidence, { readonly _tag: "MonthFirstLabel" }>
  export namespace MonthFirstLabel {
    export interface Encoded {
      readonly _tag: "MonthFirstLabel"
      readonly date: string
    }
  }
  export type DayFirstLabel = Extract<ProposalEvidence, { readonly _tag: "DayFirstLabel" }>
  export namespace DayFirstLabel {
    export interface Encoded {
      readonly _tag: "DayFirstLabel"
      readonly date: string
    }
  }
  export type NotActive = Extract<ProposalEvidence, { readonly _tag: "NotActive" }>
  export namespace NotActive {
    export interface Encoded {
      readonly _tag: "NotActive"
    }
  }
  export type NoDiscontinuedDate = Extract<ProposalEvidence, { readonly _tag: "NoDiscontinuedDate" }>
  export namespace NoDiscontinuedDate {
    export interface Encoded {
      readonly _tag: "NoDiscontinuedDate"
    }
  }
  export type PreferredLabel = Extract<ProposalEvidence, { readonly _tag: "PreferredLabel" }>
  export namespace PreferredLabel {
    export interface Encoded {
      readonly _tag: "PreferredLabel"
      readonly name: CaseText.Encoded
    }
  }
  export type NameFirstWords = Extract<ProposalEvidence, { readonly _tag: "NameFirstWords" }>
  export namespace NameFirstWords {
    export interface Encoded {
      readonly _tag: "NameFirstWords"
      readonly row: number
      readonly description: string
    }
  }
  export type NameFromDescription = Extract<ProposalEvidence, { readonly _tag: "NameFromDescription" }>
  export namespace NameFromDescription {
    export interface Encoded {
      readonly _tag: "NameFromDescription"
      readonly row: number
      readonly description: string
    }
  }
  export type NameOtherWords = Extract<ProposalEvidence, { readonly _tag: "NameOtherWords" }>
  export namespace NameOtherWords {
    export interface Encoded {
      readonly _tag: "NameOtherWords"
      readonly row: number
      readonly description: string
    }
  }
  export type CategoryNoPeers = Extract<ProposalEvidence, { readonly _tag: "CategoryNoPeers" }>
  export namespace CategoryNoPeers {
    export interface Encoded {
      readonly _tag: "CategoryNoPeers"
      readonly written: CaseText.Encoded
      readonly row: number
      readonly count: number
    }
  }
  export type CategoryPeers = Extract<ProposalEvidence, { readonly _tag: "CategoryPeers" }>
  export namespace CategoryPeers {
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
  export type ColumnEvidence = Extract<ProposalEvidence, { readonly _tag: "ColumnEvidence" }>
  export namespace ColumnEvidence {
    export interface Encoded {
      readonly _tag: "ColumnEvidence"
      readonly fieldLabel: Field.Encoded
      readonly heading: CaseText.Encoded
      readonly filled: number
      readonly rows: number
    }
  }
  export type ColumnExamples = Extract<ProposalEvidence, { readonly _tag: "ColumnExamples" }>
  export namespace ColumnExamples {
    export interface Encoded {
      readonly _tag: "ColumnExamples"
      readonly fieldLabel: Field.Encoded
      readonly heading: CaseText.Encoded
      readonly filled: number
      readonly rows: number
      readonly examples: readonly [string, ...ReadonlyArray<string>]
    }
  }
  export type Legacy = Extract<ProposalEvidence, { readonly _tag: "Legacy" }>
  export namespace Legacy {
    export interface Encoded {
      readonly _tag: "Legacy"
      readonly text: string
    }
  }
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

/** A recorded proposal keeps a bounded excerpt and original length for the cell values the reader sees clipped. */
export const recordedEvidence = (basis: ProposalEvidence): ProposalEvidence => ({
  ...basis,
  ...("written" in basis ? { written: storedText(basis.written) } : {}),
  ...("first" in basis ? { first: storedText(basis.first) } : {}),
  ...("heading" in basis ? { heading: storedText(basis.heading) } : {}),
  ...("name" in basis ? { name: storedText(basis.name) } : {}),
  ...("names" in basis ? { names: A.map(basis.names, storedText) } : {}),
  ...("cell" in basis ? { cell: storedText(basis.cell) } : {}),
  ...("clippedDigits" in basis ? { clippedDigits: storedText(basis.clippedDigits) } : {}),
  ...("quotedTo" in basis ? { quotedTo: storedText(basis.quotedTo) } : {})
})
