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
import { $CsvId } from "./internal/identity.ts"

const $I = $CsvId.create("CsvOptions")

/**
 * A field separator the reader knows: comma, semicolon, tab or vertical bar.
 *
 * @category schemas
 */
// literal-case: the delimiter characters themselves, written into and read from the file
export const CsvDelimiter = LiteralKit([",", ";", "\t", "|"]).pipe(
  $I.annoteSchema("CsvDelimiter", { description: "A field separator the reader knows" })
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
 * @category utilities
 */
export const delimiterName = CsvDelimiter.match({
  ",": () => "commas",
  ";": () => "semicolons",
  "\t": () => "tabs",
  "|": () => "vertical bars"
})

const defaultCandidates: readonly [CsvDelimiter, ...Array<CsvDelimiter>] = [",", "\t", "|", ";"]

/**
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
  }).pipe($I.annoteSchema("CsvDetectDelimiter", { description: "Find the delimiter from the first records" }))
) {}

/** `CsvDetectDelimiter` on the wire. */
export declare namespace CsvDetectDelimiter {
  export interface Encoded {
    readonly kind: "Detect"
    readonly candidates?: A.NonEmptyReadonlyArray<CsvDelimiter.Encoded>
  }
}

/**
 * Use one delimiter.
 *
 * @category models
 */
export class CsvFixedDelimiter extends S.Opaque<CsvFixedDelimiter, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Fixed"),
    delimiter: CsvDelimiter.pipe(S.annotateKey({ description: "The delimiter to use" }))
  }).pipe($I.annoteSchema("CsvFixedDelimiter", { description: "Use one delimiter" }))
) {}

/** `CsvFixedDelimiter` on the wire. */
export declare namespace CsvFixedDelimiter {
  export interface Encoded {
    readonly kind: "Fixed"
    readonly delimiter: CsvDelimiter.Encoded
  }
}

/**
 * How the delimiter is chosen.
 *
 * @category schemas
 */
export const CsvDelimiterChoice = LiteralKit(["Detect", "Fixed"])
  .mapMembers(() => Tuple.make(CsvDetectDelimiter, CsvFixedDelimiter))
  .pipe(S.toTaggedUnion("kind"), $I.annoteSchema("CsvDelimiterChoice", { description: "How the delimiter is chosen" }))

/**
 * Runtime type of {@link CsvDelimiterChoice}.
 *
 * @category models
 */
export type CsvDelimiterChoice = typeof CsvDelimiterChoice.Type

/** `CsvDelimiterChoice` on the wire. */
export declare namespace CsvDelimiterChoice {
  export type Encoded = CsvDetectDelimiter.Encoded | CsvFixedDelimiter.Encoded
}

/**
 * The text encodings the reader knows. `effect/Schema` has no text-encoding schema, so they are named here.
 *
 * @category schemas
 */
// literal-case: WHATWG Encoding labels, passed as written to TextDecoder
export const CsvEncodingName = LiteralKit(["utf-8", "utf-16le", "utf-16be", "windows-1252"]).pipe(
  $I.annoteSchema("CsvEncodingName", { description: "A text encoding the reader knows" })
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
 * Decide the encoding from a byte-order mark, then from whether the bytes are valid UTF-8.
 *
 * @category models
 */
export class CsvDetectEncoding extends S.Opaque<CsvDetectEncoding, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Detect")
  }).pipe($I.annoteSchema("CsvDetectEncoding", { description: "Decide the encoding from the bytes" }))
) {}

/** `CsvDetectEncoding` on the wire. */
export declare namespace CsvDetectEncoding {
  export interface Encoded {
    readonly kind: "Detect"
  }
}

/**
 * Read the bytes in one encoding.
 *
 * @category models
 */
export class CsvFixedEncoding extends S.Opaque<CsvFixedEncoding, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Fixed"),
    encoding: CsvEncodingName.pipe(S.annotateKey({ description: "The encoding to use" }))
  }).pipe($I.annoteSchema("CsvFixedEncoding", { description: "Read the bytes in one encoding" }))
) {}

/** `CsvFixedEncoding` on the wire. */
export declare namespace CsvFixedEncoding {
  export interface Encoded {
    readonly kind: "Fixed"
    readonly encoding: CsvEncodingName.Encoded
  }
}

/**
 * How the encoding of bytes is chosen.
 *
 * @category schemas
 */
export const CsvEncodingChoice = LiteralKit(["Detect", "Fixed"])
  .mapMembers(() => Tuple.make(CsvDetectEncoding, CsvFixedEncoding))
  .pipe(S.toTaggedUnion("kind"), $I.annoteSchema("CsvEncodingChoice", { description: "How the encoding is chosen" }))

/**
 * Runtime type of {@link CsvEncodingChoice}.
 *
 * @category models
 */
export type CsvEncodingChoice = typeof CsvEncodingChoice.Type

/** `CsvEncodingChoice` on the wire. */
export declare namespace CsvEncodingChoice {
  export type Encoded = CsvDetectEncoding.Encoded | CsvFixedEncoding.Encoded
}

/**
 * Whether a misplaced quote is read past (`Lenient`, the default) or stops the read (`Strict`, RFC 4180 as Effect's
 * `Csv` reads it).
 *
 * @category schemas
 */
export const CsvQuoteRule = LiteralKit(["Lenient", "Strict"]).pipe(
  $I.annoteSchema("CsvQuoteRule", { description: "Whether a misplaced quote is read past or stops the read" })
)

/**
 * Runtime type of {@link CsvQuoteRule}.
 *
 * @category models
 */
export type CsvQuoteRule = typeof CsvQuoteRule.Type

/** `CsvQuoteRule` on the wire. */
export declare namespace CsvQuoteRule {
  export type Encoded = "Lenient" | "Strict"
}

/**
 * How serious a quoting finding is under a rule: a warning when lenient, fatal when strict.
 *
 * @category utilities
 */
export const judgeQuote: {
  (finding: StrayQuote | TextAfterClosingQuote): (rule: CsvQuoteRule) => CsvDiagnostic
  (rule: CsvQuoteRule, finding: StrayQuote | TextAfterClosingQuote): CsvDiagnostic
} = dual(2, (rule: CsvQuoteRule, finding: StrayQuote | TextAfterClosingQuote): CsvDiagnostic =>
  CsvQuoteRule.match(rule, {
    Lenient: () => CsvDiagnostic.cases.Warning.make({ finding }),
    Strict: () => CsvDiagnostic.cases.Fatal.make({ finding })
  })
)

/**
 * What happens to a record with more or fewer cells than the first: kept as written, padded with empty cells, or
 * refused. Kept and padded records are reported as warnings.
 *
 * @category schemas
 */
export const CsvRaggedRule = LiteralKit(["Keep", "Pad", "Reject"]).pipe(
  $I.annoteSchema("CsvRaggedRule", { description: "What happens to a record wider or narrower than the first" })
)

/**
 * Runtime type of {@link CsvRaggedRule}.
 *
 * @category models
 */
export type CsvRaggedRule = typeof CsvRaggedRule.Type

/** `CsvRaggedRule` on the wire. */
export declare namespace CsvRaggedRule {
  export type Encoded = "Keep" | "Pad" | "Reject"
}

/**
 * How serious a ragged record is under a rule.
 *
 * @category utilities
 */
export const judgeRagged: {
  (finding: RaggedRecord): (rule: CsvRaggedRule) => CsvDiagnostic
  (rule: CsvRaggedRule, finding: RaggedRecord): CsvDiagnostic
} = dual(2, (rule: CsvRaggedRule, finding: RaggedRecord): CsvDiagnostic =>
  CsvRaggedRule.match(rule, {
    Keep: () => CsvDiagnostic.cases.Warning.make({ finding }),
    Pad: () => CsvDiagnostic.cases.Warning.make({ finding }),
    Reject: () => CsvDiagnostic.cases.Fatal.make({ finding })
  })
)

/**
 * Whether a blank line is kept as a record of one empty cell or skipped. A quoted empty cell (`""`) is never skipped.
 *
 * @category schemas
 */
export const CsvBlankLineRule = LiteralKit(["Keep", "Skip"]).pipe(
  $I.annoteSchema("CsvBlankLineRule", { description: "Whether a blank line is kept or skipped" })
)

/**
 * Runtime type of {@link CsvBlankLineRule}.
 *
 * @category models
 */
export type CsvBlankLineRule = typeof CsvBlankLineRule.Type

/** `CsvBlankLineRule` on the wire. */
export declare namespace CsvBlankLineRule {
  export type Encoded = "Keep" | "Skip"
}

/**
 * Which cells lose surrounding spaces: none, only unquoted ones, or all.
 *
 * @category schemas
 */
export const CsvTrimRule = LiteralKit(["None", "Unquoted", "All"]).pipe(
  $I.annoteSchema("CsvTrimRule", { description: "Which cells lose surrounding spaces" })
)

/**
 * Runtime type of {@link CsvTrimRule}.
 *
 * @category models
 */
export type CsvTrimRule = typeof CsvTrimRule.Type

/** `CsvTrimRule` on the wire. */
export declare namespace CsvTrimRule {
  export type Encoded = "None" | "Unquoted" | "All"
}

/**
 * A cell after the trim rule, given whether it was quoted.
 *
 * @category utilities
 */
export const applyTrim: {
  (cell: string, quoted: boolean): (rule: CsvTrimRule) => string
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
  }).pipe($I.annoteSchema("CsvLimits", { description: "Caps that keep a hostile file in the typed channel" }))
) {}

/** `CsvLimits` on the wire. */
export declare namespace CsvLimits {
  export interface Encoded {
    readonly maxRecords?: number
    readonly maxFieldsPerRecord?: number
    readonly maxFieldLength?: number
    readonly maxRecordLength?: number
    readonly maxInputBytes?: ByteSize.ByteSize
  }
}

/**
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
  }).pipe($I.annoteSchema("CsvReadOptions", { description: "How a CSV is read" }))
) {
  /** Every default: lenient quotes, detected delimiter and encoding, ragged records kept, blank lines kept. */
  static readonly default: CsvReadOptions = CsvReadOptions.make({})
}

/** `CsvReadOptions` on the wire. */
export declare namespace CsvReadOptions {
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
 * The line break written after each record.
 *
 * @category schemas
 */
export const CsvTerminator = CsvRecordEnd.pick(["Crlf", "Lf"]).pipe(
  $I.annoteSchema("CsvTerminator", { description: "The line break written after each record" })
)

/**
 * Runtime type of {@link CsvTerminator}.
 *
 * @category models
 */
export type CsvTerminator = typeof CsvTerminator.Type

/** `CsvTerminator` on the wire. */
export declare namespace CsvTerminator {
  export type Encoded = "Crlf" | "Lf"
}

/**
 * Which cells are quoted when written: only those that need it, or all.
 *
 * @category schemas
 */
export const CsvQuoteStyle = LiteralKit(["Minimal", "Always"]).pipe(
  $I.annoteSchema("CsvQuoteStyle", { description: "Which cells are quoted when written" })
)

/**
 * Runtime type of {@link CsvQuoteStyle}.
 *
 * @category models
 */
export type CsvQuoteStyle = typeof CsvQuoteStyle.Type

/** `CsvQuoteStyle` on the wire. */
export declare namespace CsvQuoteStyle {
  export type Encoded = "Minimal" | "Always"
}

/**
 * Whether a written cell that a spreadsheet would run as a formula is defused with a leading apostrophe.
 *
 * @category schemas
 */
export const CsvFormulaGuard = LiteralKit(["None", "Apostrophe"]).pipe(
  $I.annoteSchema("CsvFormulaGuard", { description: "Whether a cell a spreadsheet would run as a formula is defused" })
)

/**
 * Runtime type of {@link CsvFormulaGuard}.
 *
 * @category models
 */
export type CsvFormulaGuard = typeof CsvFormulaGuard.Type

/** `CsvFormulaGuard` on the wire. */
export declare namespace CsvFormulaGuard {
  export type Encoded = "None" | "Apostrophe"
}

const isFormulaCell = S.is(formulaSchemas.CsvFormulaCell)

/**
 * A cell after the formula guard: `Apostrophe` prefixes `'` to a cell starting with `=`, `+`, `-`, `@`, tab or
 * carriage return.
 *
 * @category utilities
 */
export const applyFormulaGuard: {
  (cell: string): (guard: CsvFormulaGuard) => string
  (guard: CsvFormulaGuard, cell: string): string
} = dual(2, (guard: CsvFormulaGuard, cell: string): string =>
  CsvFormulaGuard.match(guard, {
    None: () => cell,
    Apostrophe: () => (isFormulaCell(cell) ? `'${cell}` : cell)
  })
)

/**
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
  }).pipe($I.annoteSchema("CsvWriteOptions", { description: "How a CSV is written" }))
) {
  /** Every default. */
  static readonly default: CsvWriteOptions = CsvWriteOptions.make({})
}

/** `CsvWriteOptions` on the wire. */
export declare namespace CsvWriteOptions {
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
  }).pipe($I.annoteSchema("CsvCodecOptions", { description: "How a CSV codec reads and writes" }))
) {
  /** Every default. */
  static readonly default: CsvCodecOptions = CsvCodecOptions.make({})
}

/** `CsvCodecOptions` on the wire. */
export declare namespace CsvCodecOptions {
  export interface Encoded {
    readonly read?: CsvReadOptions.Encoded
    readonly write?: CsvWriteOptions.Encoded
  }
}
