/**
 * What a read returns: the table and how it was read. The parts that vary (how the delimiter was found, whether the
 * input was text or bytes and how its encoding was found, whether anything odd was read past) are tagged unions, so
 * no part is optional and each case carries exactly its own data.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import type * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CsvWarning } from "./CsvDiagnostic.schema.ts"
import { CsvDelimiter, CsvEncodingName } from "./CsvOptions.schema.ts"
import { CsvByteOffset } from "./CsvPosition.schema.ts"
import { CsvTable } from "./CsvTable.schema.ts"
import { $I } from "./internal/identity.ts"

const delimiter = CsvDelimiter.pipe(S.annotateKey({ description: "The delimiter the records were split by" }))

/**
 * The delimiter was fixed by the options
 *
 * @see {@link CsvDelimiterGiven.Encoded} for the `how` and `delimiter` fields
 * @category models
 */
export class CsvDelimiterGiven extends S.Opaque<CsvDelimiterGiven, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("Given"), delimiter }).pipe(
    $I.annotate("CsvDelimiterGiven", { description: "The delimiter was fixed by the options" })
  )
) {}

export declare namespace CsvDelimiterGiven {
  /**
   * `CsvDelimiterGiven` on the wire.
   *
   * @see {@link CsvDelimiterGiven} for the schema that checks the `how` and `delimiter` fields
   * @category models
   */
  export interface Encoded {
    readonly how: "Given"
    readonly delimiter: CsvDelimiter.Encoded
  }
}

/**
 * The delimiter was detected from the first records
 *
 * @see {@link CsvDelimiterDetected.Encoded} for the `how` and `delimiter` fields
 * @category models
 */
export class CsvDelimiterDetected extends S.Opaque<CsvDelimiterDetected, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("Detected"), delimiter }).pipe(
    $I.annotate("CsvDelimiterDetected", { description: "The delimiter was detected from the first records" })
  )
) {}

export declare namespace CsvDelimiterDetected {
  /**
   * `CsvDelimiterDetected` on the wire.
   *
   * @see {@link CsvDelimiterDetected} for the schema that checks the `how` and `delimiter` fields
   * @category models
   */
  export interface Encoded {
    readonly how: "Detected"
    readonly delimiter: CsvDelimiter.Encoded
  }
}

/**
 * The delimiter came from a first line such as sep=;
 *
 * @see {@link CsvDelimiterFromSepLine.Encoded} for the `how` and `delimiter` fields
 * @category models
 */
export class CsvDelimiterFromSepLine extends S.Opaque<CsvDelimiterFromSepLine, { readonly brand: unique symbol }>()(
  S.Struct({ how: S.tag("SepLine"), delimiter }).pipe(
    $I.annotate("CsvDelimiterFromSepLine", { description: "The delimiter came from a first line such as sep=;" })
  )
) {}

export declare namespace CsvDelimiterFromSepLine {
  /**
   * `CsvDelimiterFromSepLine` on the wire.
   *
   * @see {@link CsvDelimiterFromSepLine} for the schema that checks the `how` and `delimiter` fields
   * @category models
   */
  export interface Encoded {
    readonly how: "SepLine"
    readonly delimiter: CsvDelimiter.Encoded
  }
}

/**
 * No candidate split the first records consistently, so a comma was used
 *
 * @see {@link CsvDelimiterFallback.Encoded} for the `how` and `delimiter` fields
 * @category models
 */
export class CsvDelimiterFallback extends S.Opaque<CsvDelimiterFallback, { readonly brand: unique symbol }>()(
  // literal-case: the delimiter character itself (CsvDelimiter)
  S.Struct({ how: S.tag("Fallback"), delimiter: S.tag(",") }).pipe(
    $I.annotate("CsvDelimiterFallback", {
      description: "No candidate split the first records consistently, so a comma was used"
    })
  )
) {}

export declare namespace CsvDelimiterFallback {
  /**
   * `CsvDelimiterFallback` on the wire.
   *
   * @see {@link CsvDelimiterFallback} for the schema that checks the `how` and `delimiter` fields
   * @category models
   */
  export interface Encoded {
    readonly how: "Fallback"
    // literal-case: the delimiter character itself (CsvDelimiter)
    readonly delimiter: ","
  }
}

/**
 * How the delimiter was found
 *
 * **Details**
 *
 * How the delimiter was found.
 *
 * @see {@link CsvDelimiterFound.Encoded} for the input alternatives including `CsvDelimiterGiven.Encoded` and `CsvDelimiterDetected.Encoded`
 * @category models
 */
export const CsvDelimiterFound = LiteralKit(["Given", "Detected", "SepLine", "Fallback"])
  .mapMembers(() => Tuple.make(CsvDelimiterGiven, CsvDelimiterDetected, CsvDelimiterFromSepLine, CsvDelimiterFallback))
  .pipe(S.toTaggedUnion("how"), $I.annotate("CsvDelimiterFound", { description: "How the delimiter was found" }))

export type CsvDelimiterFound = typeof CsvDelimiterFound.Type

export declare namespace CsvDelimiterFound {
  /**
   * `CsvDelimiterFound` on the wire.
   *
   * @see {@link CsvDelimiterFound} for the schema that distinguishes the cases including `CsvDelimiterGiven.Encoded` and `CsvDelimiterDetected.Encoded`
   * @category models
   */
  export type Encoded =
    | CsvDelimiterGiven.Encoded
    | CsvDelimiterDetected.Encoded
    | CsvDelimiterFromSepLine.Encoded
    | CsvDelimiterFallback.Encoded
}

/**
 * A byte-order mark named the encoding
 *
 * @see {@link CsvEncodingFromBom.Encoded} for the `how` and `encoding` fields
 * @category models
 */
export class CsvEncodingFromBom extends S.Opaque<CsvEncodingFromBom, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("Bom"),
    // literal-case: WHATWG Encoding labels (CsvEncodingName), passed as written to TextDecoder
    encoding: CsvEncodingName.omit(["windows-1252"]).pipe(
      S.annotateKey({ description: "The encoding the byte-order mark names" })
    )
  }).pipe($I.annotate("CsvEncodingFromBom", { description: "A byte-order mark named the encoding" }))
) {
  static readonly is = S.is(CsvEncodingFromBom)
}

export declare namespace CsvEncodingFromBom {
  /**
   * `CsvEncodingFromBom` on the wire.
   *
   * @see {@link CsvEncodingFromBom} for the schema that checks the `how` and `encoding` fields
   * @category models
   */
  export interface Encoded {
    readonly how: "Bom"
    // literal-case: WHATWG Encoding labels (CsvEncodingName), passed as written to TextDecoder
    readonly encoding: "utf-8" | "utf-16le" | "utf-16be"
  }
}

/**
 * The bytes were valid UTF-8
 *
 * @see {@link CsvEncodingValidUtf8.Encoded} for the `how` and `encoding` fields
 * @category models
 */
export class CsvEncodingValidUtf8 extends S.Opaque<CsvEncodingValidUtf8, { readonly brand: unique symbol }>()(
  // literal-case: WHATWG Encoding labels (CsvEncodingName), passed as written to TextDecoder
  S.Struct({ how: S.tag("Valid"), encoding: S.tag("utf-8") }).pipe(
    $I.annotate("CsvEncodingValidUtf8", { description: "The bytes were valid UTF-8" })
  )
) {}

export declare namespace CsvEncodingValidUtf8 {
  /**
   * `CsvEncodingValidUtf8` on the wire.
   *
   * @see {@link CsvEncodingValidUtf8} for the schema that checks the `how` and `encoding` fields
   * @category models
   */
  export interface Encoded {
    readonly how: "Valid"
    // literal-case: WHATWG Encoding labels (CsvEncodingName), passed as written to TextDecoder
    readonly encoding: "utf-8"
  }
}

/**
 * The bytes were not UTF-8, so they were read as Windows-1252, the encoding Excel writes
 *
 * @see {@link CsvEncodingFallback.Encoded} for fields such as `how` and `encoding`
 * @category models
 */
export class CsvEncodingFallback extends S.Opaque<CsvEncodingFallback, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("Fallback"),
    // literal-case: WHATWG Encoding labels (CsvEncodingName), passed as written to TextDecoder
    encoding: S.tag("windows-1252"),
    firstInvalidByte: CsvByteOffset.pipe(S.annotateKey({ description: "The first byte that is not UTF-8" }))
  }).pipe(
    $I.annotate("CsvEncodingFallback", {
      description: "The bytes were not UTF-8, so they were read as Windows-1252, the encoding Excel writes"
    })
  )
) {}

export declare namespace CsvEncodingFallback {
  /**
   * `CsvEncodingFallback` on the wire.
   *
   * @see {@link CsvEncodingFallback} for the schema that checks fields such as `how` and `encoding`
   * @category models
   */
  export interface Encoded {
    readonly how: "Fallback"
    // literal-case: WHATWG Encoding labels (CsvEncodingName), passed as written to TextDecoder
    readonly encoding: "windows-1252"
    readonly firstInvalidByte: CsvByteOffset.Encoded
  }
}

/**
 * The options fixed the encoding
 *
 * @see {@link CsvEncodingGiven.Encoded} for fields such as `how` and `encoding`
 * @category models
 */
export class CsvEncodingGiven extends S.Opaque<CsvEncodingGiven, { readonly brand: unique symbol }>()(
  S.Struct({
    how: S.tag("Given"),
    encoding: CsvEncodingName.pipe(S.annotateKey({ description: "The encoding the options fixed" })),
    bom: S.Boolean.pipe(S.annotateKey({ description: "Whether a byte-order mark was stripped" }))
  }).pipe($I.annotate("CsvEncodingGiven", { description: "The options fixed the encoding" }))
) {
  static readonly is = S.is(CsvEncodingGiven)
}

export declare namespace CsvEncodingGiven {
  /**
   * `CsvEncodingGiven` on the wire.
   *
   * @see {@link CsvEncodingGiven} for the schema that checks fields such as `how` and `encoding`
   * @category models
   */
  export interface Encoded {
    readonly how: "Given"
    readonly encoding: CsvEncodingName.Encoded
    readonly bom: boolean
  }
}

/**
 * How the encoding was found
 *
 * **Details**
 *
 * How the encoding of bytes was found.
 *
 * @see {@link CsvEncodingFound.Encoded} for the input alternatives including `CsvEncodingFromBom.Encoded` and `CsvEncodingValidUtf8.Encoded`
 * @category models
 */
export const CsvEncodingFound = LiteralKit(["Bom", "Valid", "Fallback", "Given"])
  .mapMembers(() => Tuple.make(CsvEncodingFromBom, CsvEncodingValidUtf8, CsvEncodingFallback, CsvEncodingGiven))
  .pipe(S.toTaggedUnion("how"), $I.annotate("CsvEncodingFound", { description: "How the encoding was found" }))

export type CsvEncodingFound = typeof CsvEncodingFound.Type

export declare namespace CsvEncodingFound {
  /**
   * `CsvEncodingFound` on the wire.
   *
   * @see {@link CsvEncodingFound} for the schema that distinguishes the cases including `CsvEncodingFromBom.Encoded` and `CsvEncodingValidUtf8.Encoded`
   * @category models
   */
  export type Encoded =
    | CsvEncodingFromBom.Encoded
    | CsvEncodingValidUtf8.Encoded
    | CsvEncodingFallback.Encoded
    | CsvEncodingGiven.Encoded
}

/**
 * The input was text
 *
 * @see {@link CsvFromText.Encoded} for the `input` and `bom` fields
 * @category models
 */
export class CsvFromText extends S.Opaque<CsvFromText, { readonly brand: unique symbol }>()(
  S.Struct({
    input: S.tag("Text"),
    bom: S.Boolean.pipe(S.annotateKey({ description: "Whether a byte-order mark was stripped" }))
  }).pipe($I.annotate("CsvFromText", { description: "The input was text" }))
) {}

export declare namespace CsvFromText {
  /**
   * `CsvFromText` on the wire.
   *
   * @see {@link CsvFromText} for the schema that checks the `input` and `bom` fields
   * @category models
   */
  export interface Encoded {
    readonly input: "Text"
    readonly bom: boolean
  }
}

/**
 * The input was bytes
 *
 * @see {@link CsvFromBytes.Encoded} for fields such as `input` and `encoding`
 * @category models
 */
export class CsvFromBytes extends S.Opaque<CsvFromBytes, { readonly brand: unique symbol }>()(
  S.Struct({
    input: S.tag("Bytes"),
    encoding: CsvEncodingFound.pipe(S.annotateKey({ description: "How the encoding was found" })),
    bytes: S.ByteSize.pipe(S.annotateKey({ description: "How many bytes were read" }))
  }).pipe($I.annotate("CsvFromBytes", { description: "The input was bytes" }))
) {}

export declare namespace CsvFromBytes {
  /**
   * `CsvFromBytes` on the wire.
   *
   * @see {@link CsvFromBytes} for the schema that checks fields such as `input` and `encoding`
   * @category models
   */
  export interface Encoded {
    readonly input: "Bytes"
    readonly encoding: CsvEncodingFound.Encoded
    readonly bytes: ByteSize.ByteSize
  }
}

/**
 * What the input was
 *
 * **Details**
 *
 * Whether the input was text or bytes, and what was learned from the bytes.
 *
 * @see {@link CsvSource.Encoded} for the input alternatives `CsvFromText.Encoded` and `CsvFromBytes.Encoded`
 * @category models
 */
export const CsvSource = LiteralKit(["Text", "Bytes"])
  .mapMembers(() => Tuple.make(CsvFromText, CsvFromBytes))
  .pipe(S.toTaggedUnion("input"), $I.annotate("CsvSource", { description: "What the input was" }))

export type CsvSource = typeof CsvSource.Type

export declare namespace CsvSource {
  /**
   * `CsvSource` on the wire.
   *
   * @see {@link CsvSource} for the schema that distinguishes the cases `CsvFromText.Encoded` and `CsvFromBytes.Encoded`
   * @category models
   */
  export type Encoded = CsvFromText.Encoded | CsvFromBytes.Encoded
}

/**
 * Nothing odd was found
 *
 * @see {@link CsvClean.Encoded} for the `outcome` field
 * @category models
 */
export class CsvClean extends S.Opaque<CsvClean, { readonly brand: unique symbol }>()(
  S.Struct({ outcome: S.tag("Clean") }).pipe($I.annotate("CsvClean", { description: "Nothing odd was found" }))
) {}

export declare namespace CsvClean {
  /**
   * `CsvClean` on the wire.
   *
   * @see {@link CsvClean} for the schema that checks the `outcome` field
   * @category models
   */
  export interface Encoded {
    readonly outcome: "Clean"
  }
}

/**
 * Read, with oddities to show the person
 *
 * @see {@link CsvNoted.Encoded} for the `outcome` and `warnings` fields
 * @category models
 */
export class CsvNoted extends S.Opaque<CsvNoted, { readonly brand: unique symbol }>()(
  S.Struct({
    outcome: S.tag("Noted"),
    warnings: S.NonEmptyArray(CsvWarning.annotateKey({ description: "One warning" })).pipe(
      S.annotateKey({ description: "Every oddity read past, in file order" })
    )
  }).pipe($I.annotate("CsvNoted", { description: "Read, with oddities to show the person" }))
) {}

export declare namespace CsvNoted {
  /**
   * `CsvNoted` on the wire.
   *
   * @see {@link CsvNoted} for the schema that checks the `outcome` and `warnings` fields
   * @category models
   */
  export interface Encoded {
    readonly outcome: "Noted"
    readonly warnings: A.NonEmptyReadonlyArray<CsvWarning.Encoded>
  }
}

/**
 * Whether the read found oddities
 *
 * **Details**
 *
 * Whether the read found oddities.
 *
 * @see {@link CsvOutcome.Encoded} for the input alternatives `CsvClean.Encoded` and `CsvNoted.Encoded`
 * @category models
 */
export const CsvOutcome = LiteralKit(["Clean", "Noted"])
  .mapMembers(() => Tuple.make(CsvClean, CsvNoted))
  .pipe(S.toTaggedUnion("outcome"), $I.annotate("CsvOutcome", { description: "Whether the read found oddities" }))

export type CsvOutcome = typeof CsvOutcome.Type

export declare namespace CsvOutcome {
  /**
   * `CsvOutcome` on the wire.
   *
   * @see {@link CsvOutcome} for the schema that distinguishes the cases `CsvClean.Encoded` and `CsvNoted.Encoded`
   * @category models
   */
  export type Encoded = CsvClean.Encoded | CsvNoted.Encoded
}

/**
 * What a CSV read returns
 *
 * **Details**
 *
 * What a read returns: the table, how its delimiter was found, what the input was, and what was read past.
 *
 * @see {@link CsvRead.Encoded} for fields such as `table` and `delimiter`
 * @category models
 */
export class CsvRead extends S.Opaque<CsvRead, { readonly brand: unique symbol }>()(
  S.Struct({
    table: CsvTable.pipe(S.annotateKey({ description: "The records read" })),
    delimiter: CsvDelimiterFound.pipe(S.annotateKey({ description: "How the delimiter was found" })),
    source: CsvSource.pipe(S.annotateKey({ description: "What the input was" })),
    outcome: CsvOutcome.pipe(
      S.annotateKey({ description: "What was read past" }),
      S.withConstructorDefault(Effect.sync(() => CsvClean.make({})))
    )
  }).pipe($I.annotate("CsvRead", { description: "What a CSV read returns" }))
) {
  /** The warnings of a read, empty when it was clean. */
  static readonly warnings = (read: CsvRead): ReadonlyArray<CsvNoted["warnings"][number]> =>
    CsvOutcome.match(read.outcome, { Clean: () => [], Noted: (noted) => noted.warnings })

  static readonly encodeEffect = S.encodeEffect(CsvRead)
}

export declare namespace CsvRead {
  /**
   * `CsvRead` on the wire.
   *
   * @see {@link CsvRead} for the schema that checks fields such as `table` and `delimiter`
   * @category models
   */
  export interface Encoded {
    readonly table: CsvTable.Encoded
    readonly delimiter: CsvDelimiterFound.Encoded
    readonly source: CsvSource.Encoded
    readonly outcome: CsvOutcome.Encoded
  }
}
