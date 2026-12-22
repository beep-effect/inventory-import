/**
 * The `Csv` facade: reading text or bytes into one table model, leniently by default and strictly on request,
 * writing it back canonically, and the whole round trip as one `effect/Schema` codec.
 *
 * **Details**
 *
 * There are no streaming channels here: a strict read or write of a stream is Effect's own `effect/encoding/Csv`
 * (`decodeString`, `decode`, `encodeString`, `encode`), which the tests use as the oracle. A large file read leniently
 * goes through `parseBytesInPiecesResult`, which reports progress and gives the result of reading at once.
 *
 * Cycle firewall: the engine in `internal/` returns records and findings as schema values and never imports this
 * module; only this module decides that a fatal finding fails, and builds the `CsvParseError`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import type { TextDecodeTo } from "@beep/utils/Schema"
import { makeTextDecodeTo } from "@beep/utils/Schema"

import type { CsvWarning } from "./CsvDiagnostic.schema.ts"
import { CsvDiagnostic, CsvFatal, InvalidUtf8, TooManyBytes } from "./CsvDiagnostic.schema.ts"
import { CsvParseError } from "./CsvError.errors.ts"
import {
  CsvCodecOptions,
  CsvDelimiter,
  CsvDelimiterChoice,
  CsvEncodingChoice,
  CsvEncodingName,
  CsvReadOptions,
  CsvWriteOptions
} from "./CsvOptions.schema.ts"
import { $I } from "./internal/identity.ts"

type CodecOptions = CsvCodecOptions | { readonly read: ReadOptions; readonly write: WriteOptions }
type ReadOptions = CsvCodecOptions["read"]
type WriteOptions = CsvCodecOptions["write"]

import type { CsvDelimiterFound, CsvEncodingFound } from "./CsvRead.schema.ts"
import {
  CsvDelimiterDetected,
  CsvDelimiterFallback,
  CsvDelimiterFromSepLine,
  CsvDelimiterGiven,
  CsvEncodingFallback,
  CsvEncodingFromBom,
  CsvEncodingGiven,
  CsvEncodingValidUtf8,
  CsvFromBytes,
  CsvFromText,
  CsvNoted,
  CsvRead
} from "./CsvRead.schema.ts"
import { CsvHeaderRow, CsvTable } from "./CsvTable.schema.ts"
import { bomOf, decodeBytes, encodeUtf8, firstInvalidUtf8 } from "./internal/encoding.ts"
import { headerSchemas, toHeaderRows } from "./internal/header.ts"
import { MachineConfig, MachineState, RawRecord, end, push } from "./internal/machine.ts"
import type { Decoded, Prepared, Ran } from "./internal/read.ts"
import { readSchemas, readSepLine } from "./internal/read.ts"
import { SNIFF_WINDOW, sniffDelimiter } from "./internal/sniff.ts"
import { writeTable } from "./internal/writer.ts"

// ── reading ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Strips a BOM, honours a `sep=` line when asked, and settles the delimiter. */
const prepare: {
  (options: ReadOptions): (input: string) => Prepared
  (input: string, options: ReadOptions): Prepared
} = dual(2, (input: string, options: ReadOptions): Prepared => {
  const bom = Str.startsWith("﻿")(input)
  const unmarked = bom ? Str.slice(1)(input) : input
  const sep = options.excelSepHint ? readSepLine(unmarked) : O.none()
  const text = O.match(sep, { onNone: () => unmarked, onSome: (match) => Str.slice(match[0].length)(unmarked) })
  const delimiter: CsvDelimiterFound = O.match(sep, {
    onSome: (match) => CsvDelimiterFromSepLine.make({ delimiter: match[1] }),
    onNone: () =>
      CsvDelimiterChoice.guards.Fixed(options.delimiter)
        ? CsvDelimiterGiven.make({ delimiter: options.delimiter.delimiter })
        : O.match(
            sniffDelimiter({
              sample: Str.slice(0, SNIFF_WINDOW)(text),
              candidates: options.delimiter.candidates,
              limits: options.limits
            }),
            {
              onNone: () => CsvDelimiterFallback.make({}),
              onSome: (found) => CsvDelimiterDetected.make({ delimiter: found })
            }
          )
  })
  return readSchemas.Prepared.make({
    text,
    bom,
    delimiter,
    config: MachineConfig.make({ ...options, delimiter: delimiter.delimiter })
  })
})

/** Runs the machine over the text in pieces, telling `onPiece` how many records and characters are done. */
const run: {
  (
    config: MachineConfig,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): (text: string) => Ran
  (
    text: string,
    config: MachineConfig,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): Ran
} = dual(
  4,
  (
    text: string,
    config: MachineConfig,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): Ran => {
    const read = function* (): Generator<Result.Result<RawRecord, CsvDiagnostic>> {
      let state = MachineState.initial
      let count = 0
      for (let at = 0; at < text.length && !state.stopped;) {
        const next = Math.min(text.length, at + pieceChars)
        const step = push(state, Str.slice(at, next)(text), config)
        yield* Iterable.map(step.records, Result.succeed)
        yield* Iterable.map(step.diagnostics, Result.fail)
        state = step.state
        count += step.records.length
        at = next
        if (at < text.length) onPiece(count, at, text.length)
      }
      if (!state.stopped) {
        const last = end(state, config)
        yield* Iterable.map(last.records, Result.succeed)
        yield* Iterable.map(last.diagnostics, Result.fail)
        count += last.records.length
      }
      onPiece(count, text.length, text.length)
    }
    const [records, diagnostics] = A.separate(read())
    return readSchemas.Ran.make({ records, diagnostics })
  }
)

const fatalsOf = (diagnostics: ReadonlyArray<CsvDiagnostic>): ReadonlyArray<CsvFatal> =>
  A.filter(diagnostics, CsvDiagnostic.guards.Fatal)

const warningsOf = (diagnostics: ReadonlyArray<CsvDiagnostic>): ReadonlyArray<CsvWarning> =>
  A.filter(diagnostics, CsvDiagnostic.guards.Warning)

const finish: {
  (ran: Ran, source: (bom: boolean) => CsvRead["source"]): (prepared: Prepared) => Result.Result<CsvRead, CsvParseError>
  (prepared: Prepared, ran: Ran, source: (bom: boolean) => CsvRead["source"]): Result.Result<CsvRead, CsvParseError>
} = dual(
  3,
  (
    prepared: Prepared,
    ran: Ran,
    source: (bom: boolean) => CsvRead["source"]
  ): Result.Result<CsvRead, CsvParseError> => {
    const fatals = fatalsOf(ran.diagnostics)
    if (A.isReadonlyArrayNonEmpty(fatals)) return Result.fail(CsvParseError.make({ diagnostics: fatals }))
    const warnings = warningsOf(ran.diagnostics)
    return Result.succeed(
      CsvRead.make({
        table: CsvTable.make({ records: A.map(ran.records, RawRecord.textCells) }),
        delimiter: prepared.delimiter,
        source: source(prepared.bom),
        ...(A.isReadonlyArrayNonEmpty(warnings) ? { outcome: CsvNoted.make({ warnings }) } : {})
      })
    )
  }
)

const noProgress = (): void => {}

const fatal = (finding: InvalidUtf8 | TooManyBytes): CsvParseError =>
  CsvParseError.make({ diagnostics: [CsvFatal.make({ finding })] })

/** Detects UTF-16 from its mark, otherwise validates UTF-8 before falling back to Windows-1252. */
const detectEncoding = (bytes: Uint8Array): CsvEncodingFound => {
  const mark = bomOf(bytes)
  if (O.isSome(mark) && !CsvEncodingName.is["utf-8"](mark.value)) {
    return CsvEncodingFromBom.make({ encoding: mark.value })
  }
  return O.match(firstInvalidUtf8(bytes), {
    onSome: (firstInvalidByte) => CsvEncodingFallback.make({ firstInvalidByte }),
    onNone: () => (O.isSome(mark) ? CsvEncodingFromBom.make({ encoding: "utf-8" }) : CsvEncodingValidUtf8.make({}))
  })
}

/** Bytes to text: a BOM names the encoding; otherwise valid UTF-8, else Windows-1252 (the old reader's rule). */
const decodeInput: {
  (options: ReadOptions): (bytes: Uint8Array) => Result.Result<Decoded, CsvParseError>
  (bytes: Uint8Array, options: ReadOptions): Result.Result<Decoded, CsvParseError>
} = dual(2, (bytes: Uint8Array, options: ReadOptions): Result.Result<Decoded, CsvParseError> => {
  const size = ByteSize.bytes(BigInt(bytes.length))
  if (ByteSize.isGreaterThan(size, options.limits.maxInputBytes)) {
    return Result.fail(fatal(TooManyBytes.make({ maximum: options.limits.maxInputBytes, actual: size })))
  }
  let found: CsvEncodingFound
  if (CsvEncodingChoice.guards.Fixed(options.encoding)) {
    const encoding = options.encoding.encoding
    if (CsvEncodingName.is["utf-8"](encoding)) {
      const invalid = firstInvalidUtf8(bytes)
      if (O.isSome(invalid)) return Result.fail(fatal(InvalidUtf8.make({ byteOffset: invalid.value })))
    }
    found = CsvEncodingGiven.make({ encoding, bom: O.isSome(bomOf(bytes)) })
  } else {
    found = detectEncoding(bytes)
  }
  return Result.succeed(
    readSchemas.Decoded.make({ text: decodeBytes({ bytes, encoding: found.encoding }), encoding: found })
  )
})

const readText: {
  (
    options: ReadOptions,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): (text: string) => Result.Result<CsvRead, CsvParseError>
  (
    text: string,
    options: ReadOptions,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): Result.Result<CsvRead, CsvParseError>
} = dual(
  4,
  (
    text: string,
    options: ReadOptions,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): Result.Result<CsvRead, CsvParseError> => {
    const prepared = prepare(text, options)
    return finish(prepared, run(prepared.text, prepared.config, pieceChars, onPiece), (bom) =>
      CsvFromText.make({ bom })
    )
  }
)

const readBytes: {
  (
    options: ReadOptions,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): (bytes: Uint8Array) => Result.Result<CsvRead, CsvParseError>
  (
    bytes: Uint8Array,
    options: ReadOptions,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): Result.Result<CsvRead, CsvParseError>
} = dual(
  4,
  (
    bytes: Uint8Array,
    options: ReadOptions,
    pieceChars: number,
    onPiece: (records: number, charsRead: number, charsTotal: number) => void
  ): Result.Result<CsvRead, CsvParseError> =>
    Result.flatMap(decodeInput(bytes, options), (decoded) => {
      const prepared = prepare(decoded.text, options)
      return finish(prepared, run(prepared.text, prepared.config, pieceChars, onPiece), () =>
        CsvFromBytes.make({ encoding: decoded.encoding, bytes: ByteSize.bytes(BigInt(bytes.length)) })
      )
    })
)

const WHOLE = Number.MAX_SAFE_INTEGER

/** A piece size to read by: a whole number of one or more, else the whole input as one piece, so no size drops records. */
const usablePiece = (pieceChars: number): number =>
  Number.isFinite(pieceChars) && pieceChars >= 1 ? Math.floor(pieceChars) : WHOLE

// ── schema plumbing ──────────────────────────────────────────────────────────────────────────────────────────────────

const issue: {
  (actual: unknown): (error: CsvParseError) => SchemaIssue.Issue
  (error: CsvParseError, actual: unknown): SchemaIssue.Issue
} = dual(
  2,
  (error: CsvParseError, actual: unknown): SchemaIssue.Issue =>
    new SchemaIssue.InvalidValue({ message: error.message }, actual)
)

const tableFromText: {
  (options: CodecOptions): (text: string) => Effect.Effect<CsvTable, SchemaIssue.Issue>
  (text: string, options: CodecOptions): Effect.Effect<CsvTable, SchemaIssue.Issue>
} = dual(
  2,
  Effect.fn("Csv.tableFromText")((text: string, options: CodecOptions) =>
    readText(text, options.read, WHOLE, noProgress).pipe(
      Effect.fromResult,
      Effect.mapBoth({
        onSuccess: (read) => read.table,
        onFailure: (error) => issue(error, text)
      })
    )
  )
)
/**
 * A domain codec bound to its two directions, returned by {@link bind}.
 *
 * @category models
 */
export interface CsvBoundCodec<T, RD = never, RE = never> {
  /** Decode CSV text into `T`. */
  readonly decode: (text: string) => Effect.Effect<T, S.SchemaError, RD>
  /** Encode `T` as canonical CSV text. */
  readonly encode: (value: T) => Effect.Effect<string, S.SchemaError, RE>
  /** The composed codec. */
  readonly schema: S.Codec<T, string, RD, RE>
}

// ── the facade ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Reads CSV text, synchronously. A lenient read succeeds with its warnings in `outcome`.
 *
 * @category converting
 */
export const parseResult: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Read a messy file leniently)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvFixedDelimiter, CsvReadOptions } from "@beep/csv/CsvOptions"
   * import { CsvRead } from "@beep/csv/CsvRead"
   * import * as Result from "effect/Result"
   *
   * const options = CsvReadOptions.make({ delimiter: CsvFixedDelimiter.make({ delimiter: ";" }) })
   * const read = Result.getOrThrow(Csv.parseResult('SKU;Name\nBRK-040;Brack"et\n', options))
   * read.delimiter.delimiter // => ";"
   * CsvRead.warnings(read).length > 0 // => true
   * ```
   */
  (text: string, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Preserving the leading zero in a stock code)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Result from "effect/Result"
   *
   * const read = Result.getOrThrow(Csv.parseResult(CsvReadOptions.default)('SKU,Name\n07,Parts'))
   * read.table.records[1] // => ["07", "Parts"]
   * ```
   */
  (options: CsvReadOptions): (text: string) => Result.Result<CsvRead, CsvParseError>
} = dual(2, (text: string, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError> =>
  readText(text, options, WHOLE, noProgress)
)

/**
 * {@link parseResult} as an `Effect`, with its span.
 *
 * @category programs
 */
export const parse: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Keeping a quoted comma inside its cell)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Effect from "effect/Effect"
   *
   * const read = await Effect.runPromise(Csv.parse('A,B\n1,"a,b"', CsvReadOptions.default))
   * read.table.records[1] // => ["1", "a,b"]
   * ```
   */
  (text: string, options: CsvReadOptions): Effect.Effect<CsvRead, CsvParseError>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Preserving the leading zero in a stock code)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Effect from "effect/Effect"
   *
   * const read = await Effect.runPromise(Csv.parse(CsvReadOptions.default)('SKU,Name\n07,Parts'))
   * read.table.records[1] // => ["07", "Parts"]
   * ```
   */
  (options: CsvReadOptions): (text: string) => Effect.Effect<CsvRead, CsvParseError>
} = dual(
  2,
  Effect.fn("Csv.parse")((text: string, options: CsvReadOptions) => Effect.fromResult(parseResult(text, options)))
)

/**
 * Reads CSV bytes, detecting or fixing the encoding; `source` says how.
 *
 * @category converting
 */
export const parseBytesResult: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Keeping a quoted comma inside its cell)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Result from "effect/Result"
   *
   * const read = Result.getOrThrow(Csv.parseBytesResult(new TextEncoder().encode('A,B\n1,"a,b"'), CsvReadOptions.default))
   * read.table.records[1] // => ["1", "a,b"]
   * ```
   */
  (bytes: Uint8Array, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Preserving the leading zero in a stock code)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Result from "effect/Result"
   *
   * const read = Result.getOrThrow(Csv.parseBytesResult(CsvReadOptions.default)(new TextEncoder().encode('SKU,Name\n07,Parts')))
   * read.table.records[1] // => ["07", "Parts"]
   * ```
   */
  (options: CsvReadOptions): (bytes: Uint8Array) => Result.Result<CsvRead, CsvParseError>
} = dual(2, (bytes: Uint8Array, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError> =>
  readBytes(bytes, options, WHOLE, noProgress)
)

/**
 * {@link parseBytesResult} as an `Effect`, with its span.
 *
 * @category programs
 */
export const parseBytes: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Keeping a quoted comma inside its cell)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Effect from "effect/Effect"
   *
   * const read = await Effect.runPromise(Csv.parseBytes(new TextEncoder().encode('A,B\n1,"a,b"'), CsvReadOptions.default))
   * read.table.records[1] // => ["1", "a,b"]
   * ```
   */
  (bytes: Uint8Array, options: CsvReadOptions): Effect.Effect<CsvRead, CsvParseError>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Preserving the leading zero in a stock code)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as Effect from "effect/Effect"
   *
   * const read = await Effect.runPromise(Csv.parseBytes(CsvReadOptions.default)(new TextEncoder().encode('SKU,Name\n07,Parts')))
   * read.table.records[1] // => ["07", "Parts"]
   * ```
   */
  (options: CsvReadOptions): (bytes: Uint8Array) => Effect.Effect<CsvRead, CsvParseError>
} = dual(
  2,
  Effect.fn("Csv.parseBytes")((bytes: Uint8Array, options: CsvReadOptions) =>
    Effect.fromResult(parseBytesResult(bytes, options))
  )
)

/** How a read in pieces reports: its options, the size of a piece in characters, and what to tell after each. */
interface Progress {
  readonly options: CsvReadOptions
  readonly pieceChars: number
  readonly onPiece: {
    (charsRead: number, charsTotal: number): (records: number) => void
    (records: number, charsRead: number, charsTotal: number): void
  }
}

/**
 * {@link parseBytesResult} read in pieces of `pieceChars` characters, telling `onPiece` after each how many records
 * and characters are done, so a screen can show progress. The result is that of reading at once.
 *
 * @category converting
 */
export const parseBytesInPiecesResult: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Reading a quoted field across piece boundaries)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import { dual } from "effect/Function"
   * import * as Result from "effect/Result"
   *
   * let seen = 0
   * const progress = {
   *   options: CsvReadOptions.default,
   *   pieceChars: 2,
   *   onPiece: dual(3, (_records: number, chars: number, _total: number) => { seen = chars })
   * }
   * const read = Result.getOrThrow(Csv.parseBytesInPiecesResult(new TextEncoder().encode('A,B\n1,"a,b"'), progress))
   * read.table.records[1] // => ["1", "a,b"]
   * seen // => 11
   * ```
   */
  (bytes: Uint8Array, progress: Progress): Result.Result<CsvRead, CsvParseError>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Reporting progress on a multi-piece upload)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import { dual } from "effect/Function"
   * import * as Result from "effect/Result"
   *
   * let seen = 0
   * const progress = {
   *   options: CsvReadOptions.default,
   *   pieceChars: 2,
   *   onPiece: dual(3, (_records: number, chars: number, _total: number) => { seen = chars })
   * }
   * const read = Result.getOrThrow(Csv.parseBytesInPiecesResult(progress)(new TextEncoder().encode('SKU,Name\n07,Parts')))
   * read.table.records[1] // => ["07", "Parts"]
   * seen // => 17
   * ```
   */
  (progress: Progress): (bytes: Uint8Array) => Result.Result<CsvRead, CsvParseError>
} = dual(2, (bytes: Uint8Array, progress: Progress): Result.Result<CsvRead, CsvParseError> =>
  readBytes(bytes, progress.options, usablePiece(progress.pieceChars), (records, read, total) =>
    progress.onPiece(records, read, total)
  )
)

/**
 * Writes a table as canonical CSV text. Total: every table has a spelling.
 *
 * @category formatting
 */
export const stringify: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Doubling quotes inside a quoted field)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvWriteOptions } from "@beep/csv/CsvOptions"
   * import { CsvTable } from "@beep/csv/CsvTable"
   *
   * const table = CsvTable.make({ records: [['one "part"']] })
   * const options = CsvWriteOptions.make({ delimiter: ";", finalTerminator: false })
   * Csv.stringify(table, options) // => '"one ""part"""'
   * ```
   */
  (table: Pick<CsvTable, "records">, options: CsvWriteOptions): string
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Writing a non-ASCII cell with a semicolon delimiter)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvWriteOptions } from "@beep/csv/CsvOptions"
   * import { CsvTable } from "@beep/csv/CsvTable"
   *
   * const table = CsvTable.make({ records: [["pièce", "2"]] })
   * const options = CsvWriteOptions.make({ delimiter: ";", finalTerminator: false })
   * Csv.stringify(options)(table) // => "pièce;2"
   * ```
   */
  (options: CsvWriteOptions): (table: Pick<CsvTable, "records">) => string
} = dual(2, (table: Pick<CsvTable, "records">, options: CsvWriteOptions): string => writeTable({ table, options }))

/**
 * Writes a table as UTF-8 bytes.
 *
 * @category converting
 */
export const stringifyBytes: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Doubling quotes inside a quoted field)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvWriteOptions } from "@beep/csv/CsvOptions"
   * import { CsvTable } from "@beep/csv/CsvTable"
   *
   * const table = CsvTable.make({ records: [['one "part"']] })
   * const options = CsvWriteOptions.make({ delimiter: ";", finalTerminator: false })
   * new TextDecoder().decode(Csv.stringifyBytes(table, options)) // => '"one ""part"""'
   * ```
   */
  (table: Pick<CsvTable, "records">, options: CsvWriteOptions): Uint8Array
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Writing a non-ASCII cell with a semicolon delimiter)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvWriteOptions } from "@beep/csv/CsvOptions"
   * import { CsvTable } from "@beep/csv/CsvTable"
   *
   * const table = CsvTable.make({ records: [["pièce", "2"]] })
   * const options = CsvWriteOptions.make({ delimiter: ";", finalTerminator: false })
   * new TextDecoder().decode(Csv.stringifyBytes(options)(table)) // => "pièce;2"
   * ```
   */
  (options: CsvWriteOptions): (table: Pick<CsvTable, "records">) => Uint8Array
} = dual(2, (table: Pick<CsvTable, "records">, options: CsvWriteOptions): Uint8Array =>
  encodeUtf8(stringify(table, options))
)

/**
 * A `Codec<CsvTable, string>`: decode reads (warnings are dropped; call `parse` to see them), encode writes.
 *
 * @category constructors
 */
export const fromString = (options: CsvCodecOptions): S.Codec<CsvTable, string> =>
  S.String.pipe(
    S.decodeTo(
      CsvTable,
      SchemaTransformation.transformEffect({
        decode: tableFromText(options),
        encode: (table: CsvTable.Encoded) => Effect.succeed(writeTable({ table, options: options.write }))
      })
    )
  )

/**
 * A CSV table encoded as text with the default CSV options.
 *
 * **Details**
 *
 * Uses the default options of {@link fromString}.
 *
 * @see {@link CsvFromString.Encoded} for the csv from string supplied as a string
 * @category models
 */
export const CsvFromString = fromString(CsvCodecOptions.default).pipe(
  $I.annotate("CsvFromString", { description: "A CSV table encoded as text with the default CSV options." }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type CsvFromString = typeof CsvFromString.Type

export declare namespace CsvFromString {
  /**
   * The serialized CSV text.
   *
   * @see {@link CsvFromString} for the schema that checks the csv from string supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A `Codec<CsvTable, Uint8Array>`: bytes decode through the encoding rules, encode as UTF-8.
 *
 * @category constructors
 */
export const fromBytes = (options: CsvCodecOptions): S.Codec<CsvTable, Uint8Array> =>
  S.Uint8Array.pipe(
    S.decodeTo(
      CsvTable,
      SchemaTransformation.transformEffect({
        decode: (bytes: Uint8Array) =>
          readBytes(bytes, options.read, WHOLE, noProgress).pipe(
            Effect.fromResult,
            Effect.mapBoth({
              onSuccess: (read) => read.table,
              onFailure: (error) => issue(error, bytes)
            })
          ),
        encode: (table: CsvTable.Encoded) => Effect.succeed(encodeUtf8(writeTable({ table, options: options.write })))
      })
    )
  )

/**
 * A codec of rows keyed by the first record's headings. An empty or repeated heading fails the decode; a heading
 * named `__proto__` is an ordinary key.
 *
 * @category constructors
 */
export const recordsFromString = (options: CsvCodecOptions): S.Codec<ReadonlyArray<CsvHeaderRow>, string> =>
  S.String.pipe(
    S.decodeTo(
      S.Array(CsvHeaderRow),
      SchemaTransformation.transformEffect({
        decode: (text: string) =>
          Effect.flatMap(tableFromText(text, options), (table) =>
            toHeaderRows(table).pipe(
              Effect.fromResult,
              Effect.mapError((fatals) => issue(CsvParseError.make({ diagnostics: fatals }), text))
            )
          ),
        encode: (rows: ReadonlyArray<CsvHeaderRow>) =>
          A.match(rows, {
            onEmpty: () =>
              Effect.succeed(writeTable({ table: CsvTable.make({ records: [] }), options: options.write })),
            // The first row's keys are the headings, and the decode refuses a file with none or with an empty one, so
            // the encode refuses them too rather than write text its own decode would refuse.
            onNonEmpty: (all) =>
              Effect.flatMap(
                headerSchemas.Heading.NonEmpty.decodeUnknownEffect(R.keys(A.headNonEmpty(all))),
                (header) =>
                  Effect.map(
                    CsvTable.makeEffect({
                      records: [
                        header,
                        // An own property only: a heading named `__proto__` or `constructor` is a key, never an
                        // inherited value.
                        ...A.map(all, (row) =>
                          A.map(header, (name) =>
                            O.match(R.get(row, name), {
                              onNone: () => headerSchemas.CsvWrittenCell.empty,
                              onSome: (text) => text
                            })
                          )
                        )
                      ]
                    }),
                    (table) => writeTable({ table, options: options.write })
                  )
              )
          })
      })
    )
  )

/**
 * Composes the header view with a target schema: `Csv.schema(S.Array(Row))`.
 *
 * @category combinators
 */
export const schema: TextDecodeTo<CsvCodecOptions> = makeTextDecodeTo((options?: CsvCodecOptions) =>
  O.match(O.fromUndefinedOr(options), {
    onNone: () => recordsFromString(CsvCodecOptions.default),
    onSome: recordsFromString
  })
)

/**
 * Binds a target schema to the header view once, with its two directions.
 *
 * @category combinators
 */
export const bind: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Reading a named column from the header)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvCodecOptions } from "@beep/csv/CsvOptions"
   * import * as S from "effect/Schema"
   * import * as Effect from "effect/Effect"
   *
   * const Rows = S.Array(S.Struct({ SKU: S.String }))
   * const rows = Csv.bind(Rows, CsvCodecOptions.default)
   * await Effect.runPromise(rows.decode("SKU\nA-1\n")) // => [{ SKU: "A-1" }]
   * ```
   */
  <T, E, RD = never, RE = never>(target: S.Codec<T, E, RD, RE>, options: CsvCodecOptions): CsvBoundCodec<T, RD, RE>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Writing a header and canonical line endings)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvCodecOptions } from "@beep/csv/CsvOptions"
   * import * as S from "effect/Schema"
   * import * as Effect from "effect/Effect"
   *
   * const rowSchema = S.Struct({ SKU: S.String }).pipe(S.Array)
   * const rows = Csv.bind(CsvCodecOptions.default)(rowSchema)
   * await Effect.runPromise(rows.encode([{ SKU: "A-1" }])) // => "SKU\r\nA-1\r\n"
   * ```
   */
  (options: CsvCodecOptions): <T, E, RD = never, RE = never>(target: S.Codec<T, E, RD, RE>) => CsvBoundCodec<T, RD, RE>
} = dual(
  2,
  <T, E, RD = never, RE = never>(target: S.Codec<T, E, RD, RE>, options: CsvCodecOptions): CsvBoundCodec<T, RD, RE> => {
    const bound = recordsFromString(options).pipe(S.decodeTo(target))
    return { schema: bound, decode: S.decodeEffect(bound), encode: S.encodeEffect(bound) }
  }
)

/**
 * The delimiter detected from a sample, or none.
 *
 * @category getters
 */
export const sniff: {
  /**
   * Data-first. Pass the input and options together.
   *
   * **Example** (Detecting a semicolon between columns)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as O from "effect/Option"
   *
   * O.getOrThrow(Csv.sniff("A;B\n1;2\n3;4", CsvReadOptions.default)) // => ";"
   * ```
   */
  (sample: string, options: CsvReadOptions): O.Option<CsvDelimiter>
  /**
   * Data-last. Choose the options before the input.
   *
   * **Example** (Detecting tabs in a pasted table)
   *
   * ```ts
   * import * as Csv from "@beep/csv/Csv"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   * import * as O from "effect/Option"
   *
   * O.getOrThrow(Csv.sniff(CsvReadOptions.default)("A\tB\n1\t2\n3\t4")) // => "\t"
   * ```
   */
  (options: CsvReadOptions): (sample: string) => O.Option<CsvDelimiter>
} = dual(2, (sample: string, options: CsvReadOptions): O.Option<CsvDelimiter> =>
  sniffDelimiter({
    sample: Str.slice(0, SNIFF_WINDOW)(sample),
    candidates: CsvDelimiterChoice.guards.Detect(options.delimiter)
      ? options.delimiter.candidates
      : [options.delimiter.delimiter],
    limits: options.limits
  })
)
