/**
 * What a read found, and how serious it is: two nested tagged unions, the severity over the kind. Each kind carries
 * exactly its own fields. A kind that can be read past or stop a read (a stray quote, a ragged record) is one member
 * schema used in both unions; a kind that can only stop a read is only in the fatal union, so an impossible warning
 * cannot be built.
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CsvByteOffset, CsvIndex, CsvRecordEnd, CsvTextSpan } from "./CsvPosition.schema.ts"
import { CsvCell, MAX_FIELDS } from "./CsvTable.schema.ts"
import { $I } from "./internal/identity.ts"

const at = CsvTextSpan.pipe(S.annotateKey({ description: "Where in the decoded text" }))
const record = CsvIndex.pipe(S.annotateKey({ description: "0-based record number, blank lines counted" }))
const field = CsvIndex.pipe(S.annotateKey({ description: "0-based field within the record" }))

/**
 * A quote opened a field and the input ended
 *
 * **Details**
 *
 * A quote opened a field and the input ended before it closed. Always fatal: the rest of the file would run into one
 * cell.
 *
 * @category models
 */
export class UnterminatedQuote extends S.Opaque<UnterminatedQuote, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("UnterminatedQuote"), at, record, field }).pipe(
    $I.annotate("UnterminatedQuote", { description: "A quote opened a field and the input ended" })
  )
) {}

export declare namespace UnterminatedQuote {
  /**
   * `UnterminatedQuote` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "UnterminatedQuote"
    readonly at: CsvTextSpan.Encoded
    readonly record: CsvIndex.Encoded
    readonly field: CsvIndex.Encoded
  }
}

/**
 * A quote inside a field that did not start with one
 *
 * **Details**
 *
 * A quote inside a field that did not start with one. Read past as text when quotes are lenient.
 *
 * @category models
 */
export class StrayQuote extends S.Opaque<StrayQuote, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("StrayQuote"), at, record, field }).pipe(
    $I.annotate("StrayQuote", { description: "A quote inside a field that did not start with one" })
  )
) {}

export declare namespace StrayQuote {
  /**
   * `StrayQuote` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "StrayQuote"
    readonly at: CsvTextSpan.Encoded
    readonly record: CsvIndex.Encoded
    readonly field: CsvIndex.Encoded
  }
}

/**
 * A closing quote followed by something other than a delimiter or a line break
 *
 * **Details**
 *
 * A closing quote followed by something other than a delimiter or a line break. When quotes are lenient the quote is
 * kept as text and the field stays quoted, as spreadsheet programs and papaparse read it.
 *
 * @category models
 */
export class TextAfterClosingQuote extends S.Opaque<TextAfterClosingQuote, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("TextAfterClosingQuote"), at, record, field }).pipe(
    $I.annotate("TextAfterClosingQuote", {
      description: "A closing quote followed by something other than a delimiter or a line break"
    })
  )
) {}

export declare namespace TextAfterClosingQuote {
  /**
   * `TextAfterClosingQuote` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "TextAfterClosingQuote"
    readonly at: CsvTextSpan.Encoded
    readonly record: CsvIndex.Encoded
    readonly field: CsvIndex.Encoded
  }
}

// A record the reader measures has at least one cell (an empty record is skipped) and no more than a record may hold.
const recordWidth = S.Int.check(S.isBetween({ minimum: 1, maximum: MAX_FIELDS }))

/**
 * A record wider or narrower than the first
 *
 * **Details**
 *
 * A record with more or fewer cells than the first record.
 *
 * @category models
 */
export class RaggedRecord extends S.Opaque<RaggedRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("RaggedRecord"),
    at,
    record,
    expected: recordWidth.pipe(S.annotateKey({ description: "Cells in the first record" })),
    actual: recordWidth.pipe(S.annotateKey({ description: "Cells in this record" }))
  })
    .check(
      S.makeFilter((ragged) => ragged.expected !== ragged.actual, {
        expected: "a record whose width differs from the first record's"
      })
    )
    .pipe($I.annotate("RaggedRecord", { description: "A record wider or narrower than the first" }))
) {
  static readonly decodeOption = S.decodeOption(RaggedRecord)
}

export declare namespace RaggedRecord {
  /**
   * `RaggedRecord` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "RaggedRecord"
    readonly at: CsvTextSpan.Encoded
    readonly record: CsvIndex.Encoded
    readonly expected: CsvIndex.Encoded
    readonly actual: CsvIndex.Encoded
  }
}

// The end of the input is no line break: only two different physical breaks make the endings mixed.
const lineBreak = CsvRecordEnd.omit(["EndOfInput"])

/**
 * Records end in more than one way
 *
 * **Details**
 *
 * The file ends its records in more than one way (say CRLF, then a lone LF). Reported once, at the first change.
 *
 * @category models
 */
export class MixedTerminators extends S.Opaque<MixedTerminators, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("MixedTerminators"),
    at,
    first: lineBreak.pipe(S.annotateKey({ description: "How the first record ended" })),
    other: lineBreak.pipe(S.annotateKey({ description: "The first different ending" }))
  })
    .check(S.makeFilter((mixed) => mixed.first !== mixed.other, { expected: "two different line breaks" }))
    .pipe($I.annotate("MixedTerminators", { description: "Records end in more than one way" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(MixedTerminators)
}

export declare namespace MixedTerminators {
  /**
   * `MixedTerminators` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "MixedTerminators"
    readonly at: CsvTextSpan.Encoded
    readonly first: Exclude<CsvRecordEnd.Encoded, "EndOfInput">
    readonly other: Exclude<CsvRecordEnd.Encoded, "EndOfInput">
  }
}

/**
 * Invalid UTF-8 where UTF-8 was chosen
 *
 * **Details**
 *
 * Bytes that are not UTF-8 where UTF-8 was fixed or already chosen.
 *
 * @category models
 */
export class InvalidUtf8 extends S.Opaque<InvalidUtf8, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("InvalidUtf8"),
    byteOffset: CsvByteOffset.pipe(S.annotateKey({ description: "The first invalid byte" }))
  }).pipe($I.annotate("InvalidUtf8", { description: "Invalid UTF-8 where UTF-8 was chosen" }))
) {}

export declare namespace InvalidUtf8 {
  /**
   * `InvalidUtf8` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "InvalidUtf8"
    readonly byteOffset: CsvByteOffset.Encoded
  }
}

/**
 * A heading with no text
 *
 * **Details**
 *
 * A heading with no text, in the header view.
 *
 * @category models
 */
export class EmptyHeader extends S.Opaque<EmptyHeader, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("EmptyHeader"), field }).pipe(
    $I.annotate("EmptyHeader", { description: "A heading with no text" })
  )
) {}

export declare namespace EmptyHeader {
  /**
   * `EmptyHeader` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "EmptyHeader"
    readonly field: CsvIndex.Encoded
  }
}

/**
 * A heading used twice
 *
 * **Details**
 *
 * A heading used twice, in the header view.
 *
 * @category models
 */
export class DuplicateHeader extends S.Opaque<DuplicateHeader, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("DuplicateHeader"),
    field,
    firstField: CsvIndex.pipe(S.annotateKey({ description: "Where the heading first appeared" })),
    name: CsvCell.check(S.isNonEmpty()).pipe(S.annotateKey({ description: "The heading, never empty" }))
  })
    .check(
      S.makeFilter((duplicate) => duplicate.firstField < duplicate.field, {
        expected: "a heading whose first use is to the left of this one"
      })
    )
    .pipe($I.annotate("DuplicateHeader", { description: "A heading used twice" }))
) {
  static readonly decodeOption = S.decodeOption(DuplicateHeader)
}

export declare namespace DuplicateHeader {
  /**
   * `DuplicateHeader` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "DuplicateHeader"
    readonly field: CsvIndex.Encoded
    readonly firstField: CsvIndex.Encoded
    readonly name: CsvCell.Encoded
  }
}

/**
 * Which text cap a read ran into
 *
 * **Details**
 *
 * Which text cap a read ran into.
 *
 * @category models
 */
export const CsvTextLimit = LiteralKit(["Records", "FieldsPerRecord", "FieldLength", "RecordLength"]).pipe(
  $I.annotate("CsvTextLimit", { description: "Which text cap a read ran into" }),
  withStatics((schema) => ({
    /**
     * The name a person reads for each text cap, as the read options spell it ("the fieldLength cap of 2").
     *
     * @category utilities
     */
    textLimitName: schema.match({
      Records: () => "records",
      FieldsPerRecord: () => "fieldsPerRecord",
      FieldLength: () => "fieldLength",
      RecordLength: () => "recordLength"
    })
  }))
)

export type CsvTextLimit = typeof CsvTextLimit.Type

export declare namespace CsvTextLimit {
  /**
   * `CsvTextLimit` on the wire.
   *
   * @category models
   */
  export type Encoded = "Records" | "FieldsPerRecord" | "FieldLength" | "RecordLength"
}

/**
 * The text went past one of its caps
 *
 * **Details**
 *
 * The text went past one of its caps. Always fatal: a cap keeps a hostile file in the typed channel.
 *
 * @category models
 */
export class LimitExceeded extends S.Opaque<LimitExceeded, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("LimitExceeded"),
    limit: CsvTextLimit.pipe(S.annotateKey({ description: "Which cap" })),
    maximum: CsvIndex.pipe(S.annotateKey({ description: "The cap's value" })),
    at
  }).pipe($I.annotate("LimitExceeded", { description: "The text went past one of its caps" }))
) {}

export declare namespace LimitExceeded {
  /**
   * `LimitExceeded` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "LimitExceeded"
    readonly limit: CsvTextLimit.Encoded
    readonly maximum: CsvIndex.Encoded
    readonly at: CsvTextSpan.Encoded
  }
}

/**
 * The input had more bytes than its cap
 *
 * **Details**
 *
 * The input had more bytes than its cap allows.
 *
 * @category models
 */
export class TooManyBytes extends S.Opaque<TooManyBytes, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TooManyBytes"),
    maximum: S.ByteSize.pipe(S.annotateKey({ description: "The cap" })),
    actual: S.ByteSize.pipe(S.annotateKey({ description: "The input's size" }))
  })
    .check(
      S.makeFilter((tooMany) => ByteSize.isGreaterThan(tooMany.actual, tooMany.maximum), {
        expected: "an input larger than its cap"
      })
    )
    .pipe($I.annotate("TooManyBytes", { description: "The input had more bytes than its cap" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(TooManyBytes)
}

export declare namespace TooManyBytes {
  /**
   * `TooManyBytes` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: "TooManyBytes"
    readonly maximum: ByteSize.ByteSize
    readonly actual: ByteSize.ByteSize
  }
}

/**
 * What a read can go past
 *
 * **Details**
 *
 * What a read can go past and still return its table.
 *
 * @category models
 */
export const CsvWarningFinding = LiteralKit(["StrayQuote", "TextAfterClosingQuote", "RaggedRecord", "MixedTerminators"])
  .mapMembers(() => Tuple.make(StrayQuote, TextAfterClosingQuote, RaggedRecord, MixedTerminators))
  .pipe(S.toTaggedUnion("kind"), $I.annotate("CsvWarningFinding", { description: "What a read can go past" }))

export type CsvWarningFinding = typeof CsvWarningFinding.Type

export declare namespace CsvWarningFinding {
  /**
   * `CsvWarningFinding` on the wire.
   *
   * @category models
   */
  export type Encoded =
    | StrayQuote.Encoded
    | TextAfterClosingQuote.Encoded
    | RaggedRecord.Encoded
    | MixedTerminators.Encoded
}

/**
 * What stops a read
 *
 * **Details**
 *
 * What stops a read.
 *
 * @category models
 */
export const CsvFatalFinding = LiteralKit([
  "UnterminatedQuote",
  "StrayQuote",
  "TextAfterClosingQuote",
  "RaggedRecord",
  "InvalidUtf8",
  "EmptyHeader",
  "DuplicateHeader",
  "LimitExceeded",
  "TooManyBytes"
])
  .mapMembers(() =>
    Tuple.make(
      UnterminatedQuote,
      StrayQuote,
      TextAfterClosingQuote,
      RaggedRecord,
      InvalidUtf8,
      EmptyHeader,
      DuplicateHeader,
      LimitExceeded,
      TooManyBytes
    )
  )
  .pipe(S.toTaggedUnion("kind"), $I.annotate("CsvFatalFinding", { description: "What stops a read" }))

export type CsvFatalFinding = typeof CsvFatalFinding.Type

export declare namespace CsvFatalFinding {
  /**
   * `CsvFatalFinding` on the wire.
   *
   * @category models
   */
  export type Encoded =
    | UnterminatedQuote.Encoded
    | StrayQuote.Encoded
    | TextAfterClosingQuote.Encoded
    | RaggedRecord.Encoded
    | InvalidUtf8.Encoded
    | EmptyHeader.Encoded
    | DuplicateHeader.Encoded
    | LimitExceeded.Encoded
    | TooManyBytes.Encoded
}

/**
 * An oddity the read went past
 *
 * **Details**
 *
 * An oddity the read went past; the person is told.
 *
 * @category models
 */
export class CsvWarning extends S.Opaque<CsvWarning, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.tag("Warning"),
    finding: CsvWarningFinding.pipe(S.annotateKey({ description: "What was read past" }))
  }).pipe($I.annotate("CsvWarning", { description: "An oddity the read went past" }))
) {}

export declare namespace CsvWarning {
  /**
   * `CsvWarning` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly severity: "Warning"
    readonly finding: CsvWarningFinding.Encoded
  }
}

/**
 * A problem that stopped the read
 *
 * **Details**
 *
 * A problem that stopped the read.
 *
 * @category models
 */
export class CsvFatal extends S.Opaque<CsvFatal, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.tag("Fatal"),
    finding: CsvFatalFinding.pipe(S.annotateKey({ description: "What stopped the read" }))
  }).pipe($I.annotate("CsvFatal", { description: "A problem that stopped the read" }))
) {}

export declare namespace CsvFatal {
  /**
   * `CsvFatal` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly severity: "Fatal"
    readonly finding: CsvFatalFinding.Encoded
  }
}

/**
 * One finding and how serious
 *
 * **Details**
 *
 * One finding and how serious it is.
 *
 * **Example** (Build and describe a warning)
 *
 * ```ts
 * import { CsvDiagnostic, StrayQuote, describeFinding } from "@beep/csv/CsvDiagnostic"
 * import { CsvTextSpan } from "@beep/csv/CsvPosition"
 *
 * const finding = StrayQuote.make({ at: CsvTextSpan.locate('a,b"c', 3, 1), record: 0, field: 1 })
 * const warning = CsvDiagnostic.cases.Warning.make({ finding })
 * describeFinding(warning.finding) // => 'a quote (") inside a field that did not start with one, at 1:4'
 * ```
 *
 * @category models
 */
export const CsvDiagnostic = LiteralKit(["Warning", "Fatal"])
  .mapMembers(() => Tuple.make(CsvWarning, CsvFatal))
  .pipe(S.toTaggedUnion("severity"), $I.annotate("CsvDiagnostic", { description: "One finding and how serious" }))

export type CsvDiagnostic = typeof CsvDiagnostic.Type

export declare namespace CsvDiagnostic {
  /**
   * `CsvDiagnostic` on the wire.
   *
   * @category models
   */
  export type Encoded = CsvWarning.Encoded | CsvFatal.Encoded
}

/**
 * Any finding a read can make
 *
 * **Details**
 *
 * Any finding a read can make, warning or fatal: the ten kinds in one closed union.
 *
 * @category models
 */
export const CsvFinding = LiteralKit([
  "UnterminatedQuote",
  "StrayQuote",
  "TextAfterClosingQuote",
  "RaggedRecord",
  "MixedTerminators",
  "InvalidUtf8",
  "EmptyHeader",
  "DuplicateHeader",
  "LimitExceeded",
  "TooManyBytes"
])
  .mapMembers(() =>
    Tuple.make(
      UnterminatedQuote,
      StrayQuote,
      TextAfterClosingQuote,
      RaggedRecord,
      MixedTerminators,
      InvalidUtf8,
      EmptyHeader,
      DuplicateHeader,
      LimitExceeded,
      TooManyBytes
    )
  )
  .pipe(S.toTaggedUnion("kind"), $I.annotate("CsvFinding", { description: "Any finding a read can make" }))

export type CsvFinding = typeof CsvFinding.Type

export declare namespace CsvFinding {
  /**
   * `CsvFinding` on the wire.
   *
   * @category models
   */
  export type Encoded =
    | UnterminatedQuote.Encoded
    | StrayQuote.Encoded
    | TextAfterClosingQuote.Encoded
    | RaggedRecord.Encoded
    | MixedTerminators.Encoded
    | InvalidUtf8.Encoded
    | EmptyHeader.Encoded
    | DuplicateHeader.Encoded
    | LimitExceeded.Encoded
    | TooManyBytes.Encoded
}

/**
 * The sentence a finding is described by, with record and heading numbers counted from 1 and byte offsets left 0-based.
 *
 * @category formatting
 */
export const describeFinding = (finding: CsvFinding): string =>
  CsvFinding.match(finding, {
    UnterminatedQuote: (f) =>
      `a quote (") opened at ${CsvTextSpan.render(f.at)} is never closed, so the rest of the file would run into one cell`,
    StrayQuote: (f) => `a quote (") inside a field that did not start with one, at ${CsvTextSpan.render(f.at)}`,
    TextAfterClosingQuote: (f) => `text after a closing quote (") at ${CsvTextSpan.render(f.at)}`,
    RaggedRecord: (f) =>
      `record ${f.record + 1} has ${f.actual} cells where the first has ${f.expected}, at ${CsvTextSpan.render(f.at)}`,
    MixedTerminators: (f) =>
      `records end with ${CsvRecordEnd.recordEndName(f.first)} and also with ${CsvRecordEnd.recordEndName(f.other)}, from ${CsvTextSpan.render(f.at)}`,
    InvalidUtf8: (f) => `the bytes are not UTF-8 from byte ${f.byteOffset}`,
    EmptyHeader: (f) => `heading ${f.field + 1} is empty`,
    DuplicateHeader: (f) => `heading ${f.field + 1} repeats "${f.name}" from heading ${f.firstField + 1}`,
    LimitExceeded: (f) =>
      `the ${CsvTextLimit.textLimitName(f.limit)} cap of ${f.maximum} was passed at ${CsvTextSpan.render(f.at)}`,
    TooManyBytes: (f) => `the input has ${f.actual} bytes, over the cap of ${f.maximum}`
  })
