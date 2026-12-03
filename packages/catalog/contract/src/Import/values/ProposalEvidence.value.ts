/**
 * The evidence for a proposed change and the labels of its alternative readings.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { Field } from "../../values/Field.value.ts"

/** File facts behind a proposal, or the original wording of a stored suggestion. */
export const ProposalEvidence = S.TaggedUnion({
  TrimSpaces: { cell: S.String, rows: S.Natural },
  EquivalentSpelling: { cell: S.String, rows: S.Natural, to: S.String },
  OtherRowsSay: { cell: S.String, rows: S.Natural, agreeing: S.Natural, to: S.String },
  DollarSign: { cell: S.String, rows: S.Natural, writing: S.Natural },
  CanonicalTags: { cell: S.String, rows: S.Natural, quotedTo: S.String },
  CapitalSku: { cell: S.String, to: S.String },
  CapitalSkuShared: { cell: S.String, to: S.String, rivals: S.Natural },
  NearCategory: { cell: S.String, rows: S.Natural, to: S.String, count: S.Natural, agreeing: S.Natural },
  PossibleCommaReadings: { cell: S.String, digits: S.String, decimal: S.String },
  ThousandsCost: { cell: S.String, clippedDigits: S.String },
  DecimalCommaCost: { cell: S.String, decimal: S.String, costs: S.Natural, filled: S.Natural },
  ThousandsCount: { cell: S.String, rows: S.Natural, clippedDigits: S.String, field: Field },
  UnknownBoolean: { cell: S.String, rows: S.Natural, agreeing: S.Natural, falseCount: S.Natural },
  DayFirst: { dates: S.Natural },
  MonthFirst: { dates: S.Natural },
  AmbiguousDate: { cell: S.String, monthFirst: S.String, dayFirst: S.String },
  DiscontinuedImplicit: { date: S.String },
  DiscontinuedActive: { date: S.String },
  PreferredChoice: { count: S.Natural, names: S.Array(S.String) },
  MonthFirstLabel: { date: S.String },
  DayFirstLabel: { date: S.String },
  NotActive: {},
  NoDiscontinuedDate: {},
  PreferredLabel: { name: S.String },
  NameFirstWords: { row: S.Natural, description: S.String },
  NameFromDescription: { row: S.Natural, description: S.String },
  NameOtherWords: { row: S.Natural, description: S.String },
  CategoryNoPeers: { written: S.String, row: S.Natural, count: S.Natural },
  CategoryPeers: {
    written: S.String,
    row: S.Natural,
    count: S.Natural,
    agree: S.Natural,
    peers: S.Natural,
    first: S.String,
    to: S.String
  },
  ColumnEvidence: { fieldLabel: Field, heading: S.String, filled: S.Natural, rows: S.Natural },
  ColumnExamples: {
    fieldLabel: Field,
    heading: S.String,
    filled: S.Natural,
    rows: S.Natural,
    examples: S.Array(S.String)
  },
  Legacy: { text: S.String }
}).annotate({ identifier: "ProposalEvidence", description: "Evidence and alternative readings for a proposal" })
export type ProposalEvidence = typeof ProposalEvidence.Type
export declare namespace ProposalEvidence {
  export type Encoded =
    | { readonly _tag: "TrimSpaces"; readonly cell: string; readonly rows: number }
    | { readonly _tag: "EquivalentSpelling"; readonly cell: string; readonly rows: number; readonly to: string }
    | {
        readonly _tag: "OtherRowsSay"
        readonly cell: string
        readonly rows: number
        readonly agreeing: number
        readonly to: string
      }
    | { readonly _tag: "DollarSign"; readonly cell: string; readonly rows: number; readonly writing: number }
    | { readonly _tag: "CanonicalTags"; readonly cell: string; readonly rows: number; readonly quotedTo: string }
    | { readonly _tag: "CapitalSku"; readonly cell: string; readonly to: string }
    | { readonly _tag: "CapitalSkuShared"; readonly cell: string; readonly to: string; readonly rivals: number }
    | {
        readonly _tag: "NearCategory"
        readonly cell: string
        readonly rows: number
        readonly to: string
        readonly count: number
        readonly agreeing: number
      }
    | {
        readonly _tag: "PossibleCommaReadings"
        readonly cell: string
        readonly digits: string
        readonly decimal: string
      }
    | { readonly _tag: "ThousandsCost"; readonly cell: string; readonly clippedDigits: string }
    | {
        readonly _tag: "DecimalCommaCost"
        readonly cell: string
        readonly decimal: string
        readonly costs: number
        readonly filled: number
      }
    | {
        readonly _tag: "ThousandsCount"
        readonly cell: string
        readonly rows: number
        readonly clippedDigits: string
        readonly field: Field.Encoded
      }
    | {
        readonly _tag: "UnknownBoolean"
        readonly cell: string
        readonly rows: number
        readonly agreeing: number
        readonly falseCount: number
      }
    | { readonly _tag: "DayFirst"; readonly dates: number }
    | { readonly _tag: "MonthFirst"; readonly dates: number }
    | { readonly _tag: "AmbiguousDate"; readonly cell: string; readonly monthFirst: string; readonly dayFirst: string }
    | { readonly _tag: "DiscontinuedImplicit"; readonly date: string }
    | { readonly _tag: "DiscontinuedActive"; readonly date: string }
    | { readonly _tag: "PreferredChoice"; readonly count: number; readonly names: ReadonlyArray<string> }
    | { readonly _tag: "MonthFirstLabel"; readonly date: string }
    | { readonly _tag: "DayFirstLabel"; readonly date: string }
    | { readonly _tag: "NotActive" }
    | { readonly _tag: "NoDiscontinuedDate" }
    | { readonly _tag: "PreferredLabel"; readonly name: string }
    | { readonly _tag: "NameFirstWords"; readonly row: number; readonly description: string }
    | { readonly _tag: "NameFromDescription"; readonly row: number; readonly description: string }
    | { readonly _tag: "NameOtherWords"; readonly row: number; readonly description: string }
    | { readonly _tag: "CategoryNoPeers"; readonly written: string; readonly row: number; readonly count: number }
    | {
        readonly _tag: "CategoryPeers"
        readonly written: string
        readonly row: number
        readonly count: number
        readonly agree: number
        readonly peers: number
        readonly first: string
        readonly to: string
      }
    | {
        readonly _tag: "ColumnEvidence"
        readonly fieldLabel: Field.Encoded
        readonly heading: string
        readonly filled: number
        readonly rows: number
      }
    | {
        readonly _tag: "ColumnExamples"
        readonly fieldLabel: Field.Encoded
        readonly heading: string
        readonly filled: number
        readonly rows: number
        readonly examples: ReadonlyArray<string>
      }
    | { readonly _tag: "Legacy"; readonly text: string }
}
