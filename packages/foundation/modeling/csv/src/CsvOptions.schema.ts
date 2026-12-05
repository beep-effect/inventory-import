/**
 * How a CSV is read and written. A choice that carries data (the delimiter, the encoding) is a tagged union; a choice
 * between plain modes is a `LiteralKit`, and the behaviour that depends on it sits beside it. Every field has its
 * starting value on the schema, so `CsvReadOptions.make({})` is the default read.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CsvDiagnostic, RaggedRecord, StrayQuote, TextAfterClosingQuote } from "./CsvDiagnostic.schema.ts"
import { CsvRecordEnd, MAX_TEXT_UNITS } from "./CsvPosition.schema.ts"
import { MAX_FIELDS } from "./CsvTable.schema.ts"
import { CsvText } from "./internal/cellText.ts"
import { formulaSchemas } from "./internal/formula.ts"
import { $I } from "./internal/identity.ts"

/**
 * A field separator the reader knows
 *
 * **Details**
 *
 * A field separator the reader knows: comma, semicolon, tab or vertical bar.
 *
 * @category models
 */
// literal-case: the delimiter characters themselves, written into and read from the file
export const CsvDelimiter = LiteralKit([",", ";", "\t", "|"]).pipe(
  $I.annotate("CsvDelimiter", { description: "A field separator the reader knows" })
)

/**
 * Runtime type of {@link CsvDelimiter}.
 *
 * @category models
 */
export type CsvDelimiter = typeof CsvDelimiter.Type

/** `CsvDelimiter` on the wire. */
export declare namespace CsvDelimiter {
  // literal-case: the delimiter characters themselves, written into and read from the file
  export type Encoded = "," | ";" | "\t" | "|"
}

/**
 * The plural a person reads for each delimiter ("Columns are separated by semicolons").
 *
 * @category formatting
 */
export const delimiterName = CsvDelimiter.match({
  ",": () => "commas",
  ";": () => "semicolons",
  "\t": () => "tabs",
  "|": () => "vertical bars"
})

const defaultCandidates: readonly [CsvDelimiter, ...Array<CsvDelimiter>] = [",", "\t", "|", ";"]

/**
 * Find the delimiter from the first records
 *
 * **Details**
 *
 * Find the delimiter from the first records, trying the candidates in order (papaparse's order by default).
 *
 * @category models
 */
export class CsvDetectDelimiter extends S.Opaque<CsvDetectDelimiter, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Detect"),
    candidates: S.NonEmptyArray(CsvDelimiter.annotateKey({ description: "A delimiter to try" })).pipe(
      S.annotateKey({ description: "The delimiters tried, in tie-breaking order" }),
      S.withConstructorDefault(Effect.succeed(defaultCandidates)),
      S.withDecodingDefaultTypeKey(Effect.succeed(defaultCandidates))
    )
  }).pipe($I.annotate("CsvDetectDelimiter", { description: "Find the delimiter from the first records" }))
) {}

export declare namespace CsvDetectDelimiter {
  /**
   * `CsvDetectDelimiter` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Detect"
    readonly candidates?: A.NonEmptyReadonlyArray<CsvDelimiter.Encoded>
  }
}

/**
 * Use one delimiter
 *
 * **Details**
 *
 * Use one delimiter.
 *
 * @category models
 */
export class CsvFixedDelimiter extends S.Opaque<CsvFixedDelimiter, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Fixed"),
    delimiter: CsvDelimiter.pipe(S.annotateKey({ description: "The delimiter to use" }))
  }).pipe($I.annotate("CsvFixedDelimiter", { description: "Use one delimiter" }))
) {}

export declare namespace CsvFixedDelimiter {
  /**
   * `CsvFixedDelimiter` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Fixed"
    readonly delimiter: CsvDelimiter.Encoded
  }
}

/**
 * How the delimiter is chosen
 *
 * **Details**
 *
 * How the delimiter is chosen.
 *
 * @category models
 */
export const CsvDelimiterChoice = LiteralKit(["Detect", "Fixed"])
  .mapMembers(() => Tuple.make(CsvDetectDelimiter, CsvFixedDelimiter))
  .pipe(S.toTaggedUnion("kind"), $I.annotate("CsvDelimiterChoice", { description: "How the delimiter is chosen" }))

/**
 * Runtime type of {@link CsvDelimiterChoice}.
 *
 * @category models
 */
export type CsvDelimiterChoice = typeof CsvDelimiterChoice.Type

export declare namespace CsvDelimiterChoice {
  /**
   * `CsvDelimiterChoice` on the wire.
   *
   * @category models
   */
  export type Encoded = CsvDetectDelimiter.Encoded | CsvFixedDelimiter.Encoded
}

/**
 * A text encoding the reader knows
 *
 * **Details**
 *
 * The text encodings the reader knows. `effect/Schema` has no text-encoding schema, so they are named here.
 *
 * @category models
 */
// literal-case: WHATWG Encoding labels, passed as written to TextDecoder
export const CsvEncodingName = LiteralKit(["utf-8", "utf-16le", "utf-16be", "windows-1252"]).pipe(
  $I.annotate("CsvEncodingName", { description: "A text encoding the reader knows" })
)

/**
 * Runtime type of {@link CsvEncodingName}.
 *
 * @category models
 */
export type CsvEncodingName = typeof CsvEncodingName.Type

/** `CsvEncodingName` on the wire. */
export declare namespace CsvEncodingName {
  // literal-case: WHATWG Encoding labels, passed as written to TextDecoder
  export type Encoded = "utf-8" | "utf-16le" | "utf-16be" | "windows-1252"
}

/**
 * Decide the encoding from the bytes
 *
 * **Details**
 *
 * Decide the encoding from a byte-order mark, then from whether the bytes are valid UTF-8.
 *
 * @category models
 */
export class CsvDetectEncoding extends S.Opaque<CsvDetectEncoding, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Detect")
  }).pipe($I.annotate("CsvDetectEncoding", { description: "Decide the encoding from the bytes" }))
) {}

export declare namespace CsvDetectEncoding {
  /**
   * `CsvDetectEncoding` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Detect"
  }
}

/**
 * Read the bytes in one encoding
 *
 * **Details**
 *
 * Read the bytes in one encoding.
 *
 * @category models
 */
export class CsvFixedEncoding extends S.Opaque<CsvFixedEncoding, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Fixed"),
    encoding: CsvEncodingName.pipe(S.annotateKey({ description: "The encoding to use" }))
  }).pipe($I.annotate("CsvFixedEncoding", { description: "Read the bytes in one encoding" }))
) {}

export declare namespace CsvFixedEncoding {
  /**
   * `CsvFixedEncoding` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "Fixed"
    readonly encoding: CsvEncodingName.Encoded
  }
}

/**
 * How the encoding is chosen
 *
 * **Details**
 *
 * How the encoding of bytes is chosen.
 *
 * @category models
 */
export const CsvEncodingChoice = LiteralKit(["Detect", "Fixed"])
  .mapMembers(() => Tuple.make(CsvDetectEncoding, CsvFixedEncoding))
  .pipe(S.toTaggedUnion("kind"), $I.annotate("CsvEncodingChoice", { description: "How the encoding is chosen" }))

/**
 * Runtime type of {@link CsvEncodingChoice}.
 *
 * @category models
 */
export type CsvEncodingChoice = typeof CsvEncodingChoice.Type

export declare namespace CsvEncodingChoice {
  /**
   * `CsvEncodingChoice` on the wire.
   *
   * @category models
   */
  export type Encoded = CsvDetectEncoding.Encoded | CsvFixedEncoding.Encoded
}

/**
 * Whether a misplaced quote is read past or stops the read
 *
 * **Details**
 *
 * Whether a misplaced quote is read past (`Lenient`, the default) or stops the read (`Strict`, RFC 4180 as Effect's
 * `Csv` reads it).
 *
 * @category models
 */
export const CsvQuoteRule = LiteralKit(["Lenient", "Strict"]).pipe(
  $I.annotate("CsvQuoteRule", { description: "Whether a misplaced quote is read past or stops the read" })
)

/**
 * Runtime type of {@link CsvQuoteRule}.
 *
 * @category models
 */
export type CsvQuoteRule = typeof CsvQuoteRule.Type

export declare namespace CsvQuoteRule {
  /**
   * `CsvQuoteRule` on the wire.
   *
   * @category models
   */
  export type Encoded = "Lenient" | "Strict"
}

/**
 * How serious a quoting finding is under a rule: a warning when lenient, fatal when strict.
 *
 * @category constructors
 */
export const judgeQuote: {
  /**
   * Data-last. Warning about a misplaced quote.
   *
   * **Example** (Warning about a misplaced quote)
   *
   * ```ts
   * import { judgeQuote } from "@beep/csv/CsvOptions"
   * import { StrayQuote } from "@beep/csv/CsvDiagnostic"
   * import { CsvTextSpan } from "@beep/csv/CsvPosition"
   *
   * const finding = StrayQuote.make({ record: 0, field: 0, at: CsvTextSpan.locate("a", 0, 1) })
   *
   * judgeQuote(finding)("Lenient").severity // => "Warning"
   * ```
   */
  (finding: StrayQuote | TextAfterClosingQuote): (rule: CsvQuoteRule) => CsvDiagnostic
  /**
   * Data-first. Rejecting a misplaced quote.
   *
   * **Example** (Rejecting a misplaced quote)
   *
   * ```ts
   * import { judgeQuote } from "@beep/csv/CsvOptions"
   * import { StrayQuote } from "@beep/csv/CsvDiagnostic"
   * import { CsvTextSpan } from "@beep/csv/CsvPosition"
   *
   * const finding = StrayQuote.make({ record: 0, field: 0, at: CsvTextSpan.locate("a", 0, 1) })
   *
   * judgeQuote("Strict", finding).severity // => "Fatal"
   * ```
   */
  (rule: CsvQuoteRule, finding: StrayQuote | TextAfterClosingQuote): CsvDiagnostic
} = dual(2, (rule: CsvQuoteRule, finding: StrayQuote | TextAfterClosingQuote): CsvDiagnostic =>
  CsvQuoteRule.match(rule, {
    Lenient: () => CsvDiagnostic.cases.Warning.make({ finding }),
    Strict: () => CsvDiagnostic.cases.Fatal.make({ finding })
  })
)

/**
 * What happens to a record wider or narrower than the first
 *
 * **Details**
 *
 * What happens to a record with more or fewer cells than the first: kept as written, padded with empty cells, or
 * refused. Kept and padded records are reported as warnings.
 *
 * @category models
 */
export const CsvRaggedRule = LiteralKit(["Keep", "Pad", "Reject"]).pipe(
  $I.annotate("CsvRaggedRule", { description: "What happens to a record wider or narrower than the first" })
)

/**
 * Runtime type of {@link CsvRaggedRule}.
 *
 * @category models
 */
export type CsvRaggedRule = typeof CsvRaggedRule.Type

export declare namespace CsvRaggedRule {
  /**
   * `CsvRaggedRule` on the wire.
   *
   * @category models
   */
  export type Encoded = "Keep" | "Pad" | "Reject"
}

/**
 * How serious a ragged record is under a rule.
 *
 * @category constructors
 */
export const judgeRagged: {
  /**
   * Data-last. Warning about a short record before padding.
   *
   * **Example** (Warning about a short record before padding)
   *
   * ```ts
   * import { judgeRagged } from "@beep/csv/CsvOptions"
   * import { RaggedRecord } from "@beep/csv/CsvDiagnostic"
   * import { CsvTextSpan } from "@beep/csv/CsvPosition"
   *
   * const finding = RaggedRecord.make({ record: 1, expected: 2, actual: 1, at: CsvTextSpan.locate("a", 0, 1) })
   *
   * judgeRagged(finding)("Pad").severity // => "Warning"
   * ```
   */
  (finding: RaggedRecord): (rule: CsvRaggedRule) => CsvDiagnostic
  /**
   * Data-first. Rejecting a short record.
   *
   * **Example** (Rejecting a short record)
   *
   * ```ts
   * import { judgeRagged } from "@beep/csv/CsvOptions"
   * import { RaggedRecord } from "@beep/csv/CsvDiagnostic"
   * import { CsvTextSpan } from "@beep/csv/CsvPosition"
   *
   * const finding = RaggedRecord.make({ record: 1, expected: 2, actual: 1, at: CsvTextSpan.locate("a", 0, 1) })
   *
   * judgeRagged("Reject", finding).severity // => "Fatal"
   * ```
   */
  (rule: CsvRaggedRule, finding: RaggedRecord): CsvDiagnostic
} = dual(2, (rule: CsvRaggedRule, finding: RaggedRecord): CsvDiagnostic =>
  CsvRaggedRule.match(rule, {
    Keep: () => CsvDiagnostic.cases.Warning.make({ finding }),
    Pad: () => CsvDiagnostic.cases.Warning.make({ finding }),
    Reject: () => CsvDiagnostic.cases.Fatal.make({ finding })
  })
)

/**
 * Whether a blank line is kept or skipped
 *
 * **Details**
 *
 * Whether a blank line is kept as a record of one empty cell or skipped. A quoted empty cell (`""`) is never skipped.
 *
 * @category models
 */
export const CsvBlankLineRule = LiteralKit(["Keep", "Skip"]).pipe(
  $I.annotate("CsvBlankLineRule", { description: "Whether a blank line is kept or skipped" })
)

/**
 * Runtime type of {@link CsvBlankLineRule}.
 *
 * @category models
 */
export type CsvBlankLineRule = typeof CsvBlankLineRule.Type

export declare namespace CsvBlankLineRule {
  /**
   * `CsvBlankLineRule` on the wire.
   *
   * @category models
   */
  export type Encoded = "Keep" | "Skip"
}

/**
 * Which cells lose surrounding spaces
 *
 * **Details**
 *
 * Which cells lose surrounding spaces: none, only unquoted ones, or all.
 *
 * @category models
 */
export const CsvTrimRule = LiteralKit(["None", "Unquoted", "All"]).pipe(
  $I.annotate("CsvTrimRule", { description: "Which cells lose surrounding spaces" })
)

/**
 * Runtime type of {@link CsvTrimRule}.
 *
 * @category models
 */
export type CsvTrimRule = typeof CsvTrimRule.Type

export declare namespace CsvTrimRule {
  /**
   * `CsvTrimRule` on the wire.
   *
   * @category models
   */
  export type Encoded = "None" | "Unquoted" | "All"
}

/**
 * A cell after the trim rule, given whether it was quoted.
 *
 * @category converting
 */
export const applyTrim: {
  /**
   * Data-last. Keeping spaces inside quoted cells.
   *
   * **Example** (Keeping spaces inside quoted cells)
   *
   * ```ts
   * import { applyTrim } from "@beep/csv/CsvOptions"
   *
   * applyTrim(" A ", true)("Unquoted") // => " A "
   * ```
   */
  (cell: string, quoted: boolean): (rule: CsvTrimRule) => string
  /**
   * Data-first. Trimming an unquoted cell.
   *
   * **Example** (Trimming an unquoted cell)
   *
   * ```ts
   * import { applyTrim } from "@beep/csv/CsvOptions"
   *
   * applyTrim("Unquoted", " A ", false) // => "A"
   * ```
   */
  (rule: CsvTrimRule, cell: string, quoted: boolean): string
} = dual(3, (rule: CsvTrimRule, cell: string, quoted: boolean): string =>
  CsvTrimRule.match(rule, {
    None: () => cell,
    Unquoted: () => (quoted ? cell : CsvText.apply(cell)),
    All: () => CsvText.apply(cell)
  })
)

const count: {
  (
    fallback: number,
    description: string
  ): (maximum: number) => S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.Int>, never>
  (
    maximum: number,
    fallback: number,
    description: string
  ): S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.Int>, never>
} = dual(
  3,
  (
    maximum: number,
    fallback: number,
    description: string
  ): S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.Int>, never> =>
    S.Int.check(S.isBetween({ minimum: 1, maximum })).pipe(
      S.annotateKey({ description }),
      S.withConstructorDefault(Effect.succeed(fallback)),
      S.withDecodingDefaultTypeKey(Effect.succeed(fallback))
    )
)

/**
 * Caps that keep a hostile file in the typed channel
 *
 * **Details**
 *
 * Caps that keep a hostile file in the typed channel. Text caps count UTF-16 units; the byte cap is a `ByteSize`.
 *
 * @category models
 */
export class CsvLimits extends S.Opaque<CsvLimits, { readonly brand: unique symbol }>()(
  S.Struct({
    maxRecords: count(2_147_483_647, 10_000_000, "Most records read"),
    maxFieldsPerRecord: count(MAX_FIELDS, 100_000, "Most cells in one record"),
    maxFieldLength: count(MAX_TEXT_UNITS, 16 * 1024 * 1024, "Most UTF-16 units in one cell"),
    maxRecordLength: count(MAX_TEXT_UNITS, 64 * 1024 * 1024, "Most UTF-16 units in one record"),
    maxInputBytes: S.ByteSize.pipe(
      S.annotateKey({ description: "Most input bytes read" }),
      S.withConstructorDefault(Effect.sync(() => ByteSize.mebibytes(256))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => ByteSize.mebibytes(256)))
    )
  }).pipe($I.annotate("CsvLimits", { description: "Caps that keep a hostile file in the typed channel" }))
) {}

export declare namespace CsvLimits {
  /**
   * `CsvLimits` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly maxRecords?: number
    readonly maxFieldsPerRecord?: number
    readonly maxFieldLength?: number
    readonly maxRecordLength?: number
    readonly maxInputBytes?: ByteSize.ByteSize
  }
}

/**
 * How a CSV is read
 *
 * **Details**
 *
 * How a CSV is read. `CsvReadOptions.default` (every default) reads leniently and detects the delimiter and the
 * encoding.
 *
 * **Example** (Read semicolons strictly)
 *
 * ```ts
 * import { CsvFixedDelimiter, CsvReadOptions } from "@beep/csv/CsvOptions"
 *
 * const options = CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter: ";" }), quotes: "Strict" })
 * options.ragged // => "Keep"
 * ```
 *
 * @category models
 */
export class CsvReadOptions extends S.Opaque<CsvReadOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    delimiter: CsvDelimiterChoice.pipe(
      S.annotateKey({ description: "How the delimiter is chosen" }),
      S.withConstructorDefault(Effect.sync(() => CsvDetectDelimiter.make({}))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => CsvDetectDelimiter.make({})))
    ),
    encoding: CsvEncodingChoice.pipe(
      S.annotateKey({ description: "How the encoding of bytes is chosen" }),
      S.withConstructorDefault(Effect.sync(() => CsvDetectEncoding.make({}))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => CsvDetectEncoding.make({})))
    ),
    quotes: CsvQuoteRule.pipe(
      S.annotateKey({ description: "Whether a misplaced quote is read past or stops the read" }),
      S.withConstructorDefault(Effect.succeed("Lenient" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Lenient" as const))
    ),
    ragged: CsvRaggedRule.pipe(
      S.annotateKey({ description: "What happens to a record wider or narrower than the first" }),
      S.withConstructorDefault(Effect.succeed("Keep" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Keep" as const))
    ),
    blankLines: CsvBlankLineRule.pipe(
      S.annotateKey({ description: "Whether a blank line is kept or skipped" }),
      S.withConstructorDefault(Effect.succeed("Keep" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Keep" as const))
    ),
    trim: CsvTrimRule.pipe(
      S.annotateKey({ description: "Which cells lose surrounding spaces" }),
      S.withConstructorDefault(Effect.succeed("None" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("None" as const))
    ),
    excelSepHint: S.Boolean.pipe(
      S.annotateKey({ description: "Whether a first line `sep=;` sets the delimiter" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    limits: CsvLimits.pipe(
      S.annotateKey({ description: "The caps" }),
      S.withConstructorDefault(Effect.sync(() => CsvLimits.make({}))),
      S.withDecodingDefaultTypeKey(Effect.sync(() => CsvLimits.make({})))
    )
  }).pipe($I.annotate("CsvReadOptions", { description: "How a CSV is read" }))
) {
  /** Every default: lenient quotes, detected delimiter and encoding, ragged records kept, blank lines kept. */
  static readonly default: CsvReadOptions = CsvReadOptions.make({})
}

export declare namespace CsvReadOptions {
  /**
   * `CsvReadOptions` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly delimiter?: CsvDelimiterChoice.Encoded
    readonly encoding?: CsvEncodingChoice.Encoded
    readonly quotes?: CsvQuoteRule.Encoded
    readonly ragged?: CsvRaggedRule.Encoded
    readonly blankLines?: CsvBlankLineRule.Encoded
    readonly trim?: CsvTrimRule.Encoded
    readonly excelSepHint?: boolean
    readonly limits?: CsvLimits.Encoded
  }
}

/**
 * The line break written after each record
 *
 * **Details**
 *
 * The line break written after each record.
 *
 * @category models
 */
export const CsvTerminator = CsvRecordEnd.pick(["Crlf", "Lf"]).pipe(
  $I.annotate("CsvTerminator", { description: "The line break written after each record" })
)

/**
 * Runtime type of {@link CsvTerminator}.
 *
 * @category models
 */
export type CsvTerminator = typeof CsvTerminator.Type

export declare namespace CsvTerminator {
  /**
   * `CsvTerminator` on the wire.
   *
   * @category models
   */
  export type Encoded = "Crlf" | "Lf"
}

/**
 * Which cells are quoted when written
 *
 * **Details**
 *
 * Which cells are quoted when written: only those that need it, or all.
 *
 * @category models
 */
export const CsvQuoteStyle = LiteralKit(["Minimal", "Always"]).pipe(
  $I.annotate("CsvQuoteStyle", { description: "Which cells are quoted when written" })
)

/**
 * Runtime type of {@link CsvQuoteStyle}.
 *
 * @category models
 */
export type CsvQuoteStyle = typeof CsvQuoteStyle.Type

export declare namespace CsvQuoteStyle {
  /**
   * `CsvQuoteStyle` on the wire.
   *
   * @category models
   */
  export type Encoded = "Minimal" | "Always"
}

/**
 * Whether a cell a spreadsheet would run as a formula is defused
 *
 * **Details**
 *
 * Whether a written cell that a spreadsheet would run as a formula is defused with a leading apostrophe.
 *
 * @category models
 */
export const CsvFormulaGuard = LiteralKit(["None", "Apostrophe"]).pipe(
  $I.annotate("CsvFormulaGuard", { description: "Whether a cell a spreadsheet would run as a formula is defused" })
)

/**
 * Runtime type of {@link CsvFormulaGuard}.
 *
 * @category models
 */
export type CsvFormulaGuard = typeof CsvFormulaGuard.Type

export declare namespace CsvFormulaGuard {
  /**
   * `CsvFormulaGuard` on the wire.
   *
   * @category models
   */
  export type Encoded = "None" | "Apostrophe"
}

const isFormulaCell = S.is(formulaSchemas.CsvFormulaCell)

/**
 * A cell after the formula guard: `Apostrophe` prefixes `'` to a cell starting with `=`, `+`, `-`, `@`, tab or
 * carriage return.
 *
 * @category formatting
 */
export const applyFormulaGuard: {
  /**
   * Data-last. Leaving plain text alone.
   *
   * **Example** (Leaving plain text alone)
   *
   * ```ts
   * import { applyFormulaGuard } from "@beep/csv/CsvOptions"
   *
   * applyFormulaGuard("SKU")("Apostrophe") // => "SKU"
   * ```
   */
  (cell: string): (guard: CsvFormulaGuard) => string
  /**
   * Data-first. Escaping a spreadsheet formula.
   *
   * **Example** (Escaping a spreadsheet formula)
   *
   * ```ts
   * import { applyFormulaGuard } from "@beep/csv/CsvOptions"
   *
   * applyFormulaGuard("Apostrophe", "=1+1") // => "'=1+1"
   * ```
   */
  (guard: CsvFormulaGuard, cell: string): string
} = dual(2, (guard: CsvFormulaGuard, cell: string): string =>
  CsvFormulaGuard.match(guard, {
    None: () => cell,
    Apostrophe: () => (isFormulaCell(cell) ? `'${cell}` : cell)
  })
)

/**
 * How a CSV is written
 *
 * **Details**
 *
 * How a CSV is written. `CsvWriteOptions.default` writes commas, CRLF after every record, minimal quoting, no BOM
 * and no formula guard.
 *
 * @category models
 */
export class CsvWriteOptions extends S.Opaque<CsvWriteOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    delimiter: CsvDelimiter.pipe(
      S.annotateKey({ description: "The delimiter written" }),
      S.withConstructorDefault(Effect.succeed("," as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("," as const))
    ),
    terminator: CsvTerminator.pipe(
      S.annotateKey({ description: "The line break after each record" }),
      S.withConstructorDefault(Effect.succeed("Crlf" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Crlf" as const))
    ),
    finalTerminator: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the last record ends with a line break" }),
      S.withConstructorDefault(Effect.succeed(true)),
      S.withDecodingDefaultTypeKey(Effect.succeed(true))
    ),
    quoteStyle: CsvQuoteStyle.pipe(
      S.annotateKey({ description: "Which cells are quoted" }),
      S.withConstructorDefault(Effect.succeed("Minimal" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("Minimal" as const))
    ),
    bom: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the text starts with a byte-order mark" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    formulaGuard: CsvFormulaGuard.pipe(
      S.annotateKey({ description: "Whether formula-like cells are defused" }),
      S.withConstructorDefault(Effect.succeed("None" as const)),
      S.withDecodingDefaultTypeKey(Effect.succeed("None" as const))
    )
  }).pipe($I.annotate("CsvWriteOptions", { description: "How a CSV is written" }))
) {
  /** Every default. */
  static readonly default: CsvWriteOptions = CsvWriteOptions.make({})
}

export declare namespace CsvWriteOptions {
  /**
   * `CsvWriteOptions` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly delimiter?: CsvDelimiter.Encoded
    readonly terminator?: CsvTerminator.Encoded
    readonly finalTerminator?: boolean
    readonly quoteStyle?: CsvQuoteStyle.Encoded
    readonly bom?: boolean
    readonly formulaGuard?: CsvFormulaGuard.Encoded
  }
}

/**
 * How a CSV codec reads and writes
 *
 * **Details**
 *
 * The options of a CSV codec: how it reads and how it writes.
 *
 * @category models
 */
export class CsvCodecOptions extends S.Opaque<CsvCodecOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    read: CsvReadOptions.pipe(
      S.annotateKey({ description: "How the codec decodes" }),
      S.withConstructorDefault(Effect.sync(() => CsvReadOptions.default)),
      S.withDecodingDefaultTypeKey(Effect.sync(() => CsvReadOptions.default))
    ),
    write: CsvWriteOptions.pipe(
      S.annotateKey({ description: "How the codec encodes" }),
      S.withConstructorDefault(Effect.sync(() => CsvWriteOptions.default)),
      S.withDecodingDefaultTypeKey(Effect.sync(() => CsvWriteOptions.default))
    )
  }).pipe($I.annotate("CsvCodecOptions", { description: "How a CSV codec reads and writes" }))
) {
  /** Every default. */
  static readonly default: CsvCodecOptions = CsvCodecOptions.make({})
}

export declare namespace CsvCodecOptions {
  /**
   * `CsvCodecOptions` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly read?: CsvReadOptions.Encoded
    readonly write?: CsvWriteOptions.Encoded
  }
}
