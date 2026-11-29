/**
 * The `Csv` facade: reading text or bytes into one table model, leniently by default and strictly on request,
 * writing it back canonically, the whole round trip as one `effect/Schema` codec, and the same through streaming
 * channels.
 *
 * **Details**
 *
 * Cycle firewall: the engine in `internal/` returns records and findings as schema values and never imports this
 * module; only this module decides that a fatal finding fails, and builds the `CsvParseError`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Channel from "effect/Channel"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaIssue from "effect/SchemaIssue"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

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

type CodecOptions = CsvCodecOptions | { readonly read: ReadOptions; readonly write: WriteOptions }
type ReadOptions = CsvCodecOptions["read"]
type WriteOptions = CsvCodecOptions["write"]
import { LiteralKit } from "@beep/schema/LiteralKit"

import { recordEndText } from "./CsvPosition.schema.ts"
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
import type { CsvRecord } from "./CsvTable.schema.ts"
import { CsvRecordSlice, CsvTable } from "./CsvTable.schema.ts"
import { WindowBuffer, bomOf, decodeBytes, encodeUtf8, firstInvalidUtf8 } from "./internal/encoding.ts"
import type { HeaderRow } from "./internal/header.ts"
import { emptyHeaderCell, toHeaderRows } from "./internal/header.ts"
import type { Step } from "./internal/machine.ts"
import { MachineConfig, MachineState, RawRecord, end, push } from "./internal/machine.ts"
import type { Decoded, Prepared, Ran } from "./internal/read.ts"
import { readSchemas, readSepLine } from "./internal/read.ts"
import { SNIFF_WINDOW, sniffDelimiter } from "./internal/sniff.ts"
import { writeTable } from "./internal/writer.ts"

// ── reading ─────────────────────────────────────────────────────────────────────────────────────────────────────────

const isFixedDelimiter = CsvDelimiterChoice.isAnyOf(["fixed"])
const isDetectDelimiter = CsvDelimiterChoice.isAnyOf(["detect"])
const isFixedEncoding = CsvEncodingChoice.isAnyOf(["fixed"])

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
      isFixedDelimiter(options.delimiter)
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
    const records: Array<RawRecord> = []
    const diagnostics: Array<CsvDiagnostic> = []
    const collect = (step: Step): MachineState => {
      A.forEach(step.records, (record) => records.push(record))
      A.forEach(step.diagnostics, (diagnostic) => diagnostics.push(diagnostic))
      return step.state
    }
    let state = MachineState.initial
    let at = 0
    while (at < text.length && !state.stopped) {
      const next = Math.min(text.length, at + pieceChars)
      state = collect(push(state, Str.slice(at, next)(text), config))
      at = next
      if (at < text.length) onPiece(records.length, at, text.length)
    }
    if (!state.stopped) collect(end(state, config))
    onPiece(records.length, text.length, text.length)
    return readSchemas.Ran.make({ records, diagnostics })
  }
)

const isFatal = CsvDiagnostic.isAnyOf(["fatal"])
const isWarning = CsvDiagnostic.isAnyOf(["warning"])

const fatalsOf = (diagnostics: ReadonlyArray<CsvDiagnostic>): ReadonlyArray<CsvFatal> => A.filter(diagnostics, isFatal)

const warningsOf = (diagnostics: ReadonlyArray<CsvDiagnostic>): ReadonlyArray<CsvWarning> =>
  A.filter(diagnostics, isWarning)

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
  if (isFixedEncoding(options.encoding)) {
    const encoding = options.encoding.encoding
    if (encoding === "utf-8") {
      const invalid = firstInvalidUtf8(bytes)
      if (O.isSome(invalid)) return Result.fail(fatal(InvalidUtf8.make({ byteOffset: invalid.value })))
    }
    found = CsvEncodingGiven.make({ encoding, bom: O.isSome(bomOf(bytes)) })
  } else {
    const mark = bomOf(bytes)
    if (O.isSome(mark) && mark.value !== "utf-8") {
      found = CsvEncodingFromBom.make({ encoding: mark.value })
    } else {
      const invalid = firstInvalidUtf8(bytes)
      found = O.match(invalid, {
        onSome: (firstInvalidByte) => CsvEncodingFallback.make({ firstInvalidByte }),
        onNone: () => (O.isSome(mark) ? CsvEncodingFromBom.make({ encoding: "utf-8" }) : CsvEncodingValidUtf8.make({}))
      })
    }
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
    Effect.mapBoth(Effect.fromResult(readText(text, options.read, WHOLE, noProgress)), {
      onSuccess: (read) => read.table,
      onFailure: (error) => issue(error, text)
    })
  )
)

/**
 * A domain codec bound to its two directions, returned by {@link Csv.bind}.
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

// ── streaming ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const PendingTag = LiteralKit(["buffering", "running"]).pipe(
  S.annotate({
    description: "The literal tag of a pending CSV parse."
  })
)

export type PendingTag = typeof PendingTag.Type

export const Pending = PendingTag.mapMembers(
  Tuple.evolve([
    () => S.Struct({ phase: S.tag(PendingTag.Enum.buffering), buffer: S.String, first: S.Boolean }),
    () => S.Struct({ phase: S.tag(PendingTag.Enum.running), state: MachineState, config: MachineConfig })
  ])
)
type Pending =
  | { readonly phase: "buffering"; readonly buffer: string; readonly first: boolean }
  | { readonly phase: "running"; readonly state: MachineState; readonly config: MachineConfig }

type Emitted = Result.Result<A.NonEmptyReadonlyArray<CsvRecordSlice>, CsvParseError>

const slicesOf = (step: Step): ReadonlyArray<Emitted> => {
  const fatals = fatalsOf(step.diagnostics)
  const slices = A.map(step.records, RawRecord.toSlice)
  const out: Array<Emitted> = []
  if (A.isReadonlyArrayNonEmpty(slices)) out.push(Result.succeed(slices))
  if (A.isReadonlyArrayNonEmpty(fatals)) out.push(Result.fail(CsvParseError.make({ diagnostics: fatals })))
  return out
}

const startRunning: {
  (options: ReadOptions): (buffer: string) => readonly [Pending, ReadonlyArray<Emitted>]
  (buffer: string, options: ReadOptions): readonly [Pending, ReadonlyArray<Emitted>]
} = dual(2, (buffer: string, options: ReadOptions): readonly [Pending, ReadonlyArray<Emitted>] => {
  const prepared = prepare(buffer, options)
  const step = push(MachineState.initial, prepared.text, prepared.config)
  return [{ phase: "running", state: step.state, config: prepared.config }, slicesOf(step)]
})

const stepText: {
  (chunk: string, options: ReadOptions): (pending: Pending) => readonly [Pending, ReadonlyArray<Emitted>]
  (pending: Pending, chunk: string, options: ReadOptions): readonly [Pending, ReadonlyArray<Emitted>]
} = dual(3, (pending: Pending, chunk: string, options: ReadOptions): readonly [Pending, ReadonlyArray<Emitted>] => {
  if (pending.phase === "running") {
    if (pending.state.stopped) return [pending, []]
    const step = push(pending.state, chunk, pending.config)
    return [{ phase: "running", state: step.state, config: pending.config }, slicesOf(step)]
  }
  const buffer = pending.buffer + chunk
  const settled = isFixedDelimiter(options.delimiter) || buffer.length >= SNIFF_WINDOW
  return settled ? startRunning(buffer, options) : [{ phase: "buffering", buffer, first: false }, []]
})

const haltText: {
  (options: ReadOptions): (pending: Pending) => ReadonlyArray<Emitted>
  (pending: Pending, options: ReadOptions): ReadonlyArray<Emitted>
} = dual(2, (pending: Pending, options: ReadOptions): ReadonlyArray<Emitted> => {
  if (pending.phase === "running") return pending.state.stopped ? [] : slicesOf(end(pending.state, pending.config))
  const [started, emitted] = startRunning(pending.buffer, options)
  return started.phase === "running" && !started.state.stopped
    ? [...emitted, ...slicesOf(end(started.state, started.config))]
    : emitted
})

const decodeStringChannel = <IE, Done>(
  options: ReadOptions
): Channel.Channel<
  A.NonEmptyReadonlyArray<CsvRecordSlice>,
  IE | CsvParseError,
  Done,
  A.NonEmptyReadonlyArray<string>,
  IE,
  Done
> =>
  Channel.identity<A.NonEmptyReadonlyArray<string>, IE, Done>().pipe(
    Channel.mapAccum(
      (): Pending => ({ phase: "buffering", buffer: "", first: true }),
      (pending, chunks: A.NonEmptyReadonlyArray<string>): readonly [Pending, ReadonlyArray<Emitted>] =>
        stepText(pending, A.join(chunks, ""), options),
      { onHalt: (pending) => [...haltText(pending, options)] }
    ),
    Channel.mapEffect(Effect.fromResult)
  )
const BytesPendingTag = LiteralKit(["window", "utf8", "fixed"])
export type BytesPendingTag = typeof BytesPendingTag.Type

export const BytesPending = BytesPendingTag.mapMembers(
  Tuple.evolve([
    () =>
      S.Struct({
        phase: S.tag(BytesPendingTag.Enum.window),
        buffer: S.instanceOf(WindowBuffer, {
          toCodecArbitrary: () =>
            S.link<WindowBuffer>()(S.Uint8Array, {
              decode: SchemaGetter.transform((bytes) => {
                const buffer = new WindowBuffer()
                buffer.append(bytes)
                return buffer
              }),
              encode: SchemaGetter.transform((buffer) => buffer.assemble())
            })
        })
      }),
    () =>
      S.Struct({
        phase: S.tag(BytesPendingTag.Enum.utf8),
        carry: S.Uint8Array,
        at: S.Finite
      }),
    () =>
      S.Struct({
        phase: S.tag(BytesPendingTag.Enum.fixed),
        decoder: S.instanceOf(TextDecoder, {
          toCodecArbitrary: () =>
            S.link<InstanceType<typeof TextDecoder>>()(CsvEncodingName, {
              decode: SchemaGetter.transform((encoding) => new TextDecoder(encoding)),
              encode: SchemaGetter.forbidden(() => "A live decoder cannot be encoded")
            })
        })
      })
  ])
).pipe(S.toTaggedUnion("phase"))
export type BytesPending = typeof BytesPending.Type

type Text = Result.Result<string, CsvParseError>

const concatBytes: {
  (right: Uint8Array): (left: Uint8Array) => Uint8Array
  (left: Uint8Array, right: Uint8Array): Uint8Array
} = dual(2, (left: Uint8Array, right: Uint8Array): Uint8Array => {
  const out = new Uint8Array(left.length + right.length)
  out.set(left, 0)
  out.set(right, left.length)
  return out
})

/** How many trailing bytes start a UTF-8 sequence that the chunk does not finish. */
const incompleteTail = (bytes: Uint8Array): number => {
  let back = 0
  for (const b of bytes.slice(Math.max(0, bytes.length - 3)).reverse()) {
    back += 1
    if ((b & 0xc0) === 0x80) continue
    const need = b >= 0xf0 ? 4 : b >= 0xe0 ? 3 : b >= 0xc0 ? 2 : 1
    return need > back ? back : 0
  }
  return 0
}

const utf8Step: {
  (carry: Uint8Array, at: number): (chunk: Uint8Array) => readonly [BytesPending, ReadonlyArray<Text>]
  (chunk: Uint8Array, carry: Uint8Array, at: number): readonly [BytesPending, ReadonlyArray<Text>]
} = dual(3, (chunk: Uint8Array, carry: Uint8Array, at: number): readonly [BytesPending, ReadonlyArray<Text>] => {
  const bytes = concatBytes(carry, chunk)
  const keep = incompleteTail(bytes)
  const whole = bytes.subarray(0, bytes.length - keep)
  const invalid = firstInvalidUtf8(whole)
  if (O.isSome(invalid)) {
    return [
      { phase: "utf8", carry: new Uint8Array(0), at },
      [Result.fail(fatal(InvalidUtf8.make({ byteOffset: at + invalid.value })))]
    ]
  }
  const text = decodeBytes({ bytes: whole, encoding: "utf-8" })
  return [
    { phase: "utf8", carry: bytes.slice(bytes.length - keep), at: at + whole.length },
    Str.isNonEmpty(text) ? [Result.succeed(text)] : []
  ]
})

const decideWindow = (bytes: Uint8Array): readonly [BytesPending, ReadonlyArray<Text>] => {
  const mark = bomOf(bytes)
  if (O.isSome(mark) && mark.value !== "utf-8") {
    const decoder = new TextDecoder(mark.value)
    return [{ phase: "fixed", decoder }, [Result.succeed(decoder.decode(bytes, { stream: true }))]]
  }
  const body = O.isSome(mark) ? bytes.subarray(3) : bytes
  const invalid = firstInvalidUtf8(body.subarray(0, body.length - incompleteTail(body)))
  if (O.isSome(invalid)) {
    const decoder = new TextDecoder("windows-1252")
    return [{ phase: "fixed", decoder }, [Result.succeed(decoder.decode(bytes, { stream: true }))]]
  }
  return utf8Step(body, new Uint8Array(0), O.isSome(mark) ? 3 : 0)
}

const stepBytes: {
  (chunk: Uint8Array, options: ReadOptions): (pending: BytesPending) => readonly [BytesPending, ReadonlyArray<Text>]
  (pending: BytesPending, chunk: Uint8Array, options: ReadOptions): readonly [BytesPending, ReadonlyArray<Text>]
} = dual(
  3,
  (pending: BytesPending, chunk: Uint8Array, options: ReadOptions): readonly [BytesPending, ReadonlyArray<Text>] =>
    BytesPending.match(pending, {
      fixed: (pending): readonly [BytesPending, ReadonlyArray<Text>] => [
        pending,
        [Result.succeed(pending.decoder.decode(chunk, { stream: true }))]
      ],
      utf8: (pending) => utf8Step(chunk, pending.carry, pending.at),
      window: (pending): readonly [BytesPending, ReadonlyArray<Text>] => {
        pending.buffer.append(chunk)
        if (isFixedEncoding(options.encoding)) {
          const bytes = pending.buffer.assemble()
          const encoding = options.encoding.encoding
          if (encoding === "utf-8") {
            const body = O.isSome(bomOf(bytes)) ? bytes.subarray(3) : bytes
            return utf8Step(body, new Uint8Array(0), bytes.length - body.length)
          }
          const decoder = new TextDecoder(encoding)
          return [{ phase: "fixed", decoder }, [Result.succeed(decoder.decode(bytes, { stream: true }))]]
        }
        return ByteSize.isGreaterThanOrEqualTo(ByteSize.bytes(BigInt(pending.buffer.length)), options.encoding.window)
          ? decideWindow(pending.buffer.assemble())
          : [pending, []]
      }
    })
)

const haltBytes = (pending: BytesPending): ReadonlyArray<Text> =>
  BytesPending.match(pending, {
    fixed: (pending): ReadonlyArray<Text> => [Result.succeed(pending.decoder.decode())],
    utf8: (pending): ReadonlyArray<Text> =>
      pending.carry.byteLength > 0 ? [Result.fail(fatal(InvalidUtf8.make({ byteOffset: pending.at })))] : [],
    window: (pending): ReadonlyArray<Text> => {
      const [next, texts] = decideWindow(pending.buffer.assemble())
      return [...texts, ...haltBytes(next)]
    }
  })

const bytesToText = <IE, Done>(
  options: ReadOptions
): Channel.Channel<
  A.NonEmptyReadonlyArray<string>,
  IE | CsvParseError,
  Done,
  A.NonEmptyReadonlyArray<Uint8Array>,
  IE,
  Done
> =>
  Channel.identity<A.NonEmptyReadonlyArray<Uint8Array>, IE, Done>().pipe(
    Channel.mapAccum(
      (): BytesPending => ({ phase: "window", buffer: new WindowBuffer() }),
      (pending, chunks: A.NonEmptyReadonlyArray<Uint8Array>): readonly [BytesPending, ReadonlyArray<Text>] => {
        const outputs = MutableList.make<Text>()
        const nextPending = A.reduce(chunks, pending, (state, chunk) => {
          const [next, texts] = stepBytes(state, chunk, options)
          MutableList.appendAll(outputs, texts)
          return next
        })
        return [nextPending, MutableList.toArray(outputs)]
      },
      { onHalt: (pending) => [...haltBytes(pending)] }
    ),
    Channel.mapEffect(Effect.fromResult),
    Channel.map(A.of)
  )

const encodeStringChannel = <IE, Done>(
  options: WriteOptions
): Channel.Channel<A.NonEmptyReadonlyArray<string>, IE, Done, A.NonEmptyReadonlyArray<CsvRecord>, IE, Done> =>
  Channel.identity<A.NonEmptyReadonlyArray<CsvRecord>, IE, Done>().pipe(
    Channel.mapAccum(
      () => true,
      (first: boolean, records: A.NonEmptyReadonlyArray<CsvRecord>) => {
        const body = writeTable({
          table: CsvTable.make({ records }),
          options: { ...options, bom: first && options.bom, finalTerminator: false }
        })
        const separator = first ? "" : recordEndText(options.terminator)
        return [false, [`${separator}${body}`]] as const
      },
      {
        onHalt: (first) => (!first && options.finalTerminator ? [recordEndText(options.terminator)] : [])
      }
    ),
    Channel.map((text) => A.of(text))
  )

// ── the facade ───────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Static entry points for reading and writing CSV. Not instantiable.
 *
 * **Example** (Read a messy file leniently)
 *
 * ```ts
 * import { Csv } from "@beep/csv/Csv"
 * import { CsvReadOptions } from "@beep/csv/CsvOptions"
 * import { CsvRead } from "@beep/csv/CsvRead"
 * import * as Effect from "effect/Effect"
 *
 * const program = Effect.gen(function* () {
 *   const read = yield* Csv.parse('SKU;Name\nBRK-040;"Bracket" 40 mm\n', CsvReadOptions.default)
 *   return { records: read.table.records, delimiter: read.delimiter.delimiter, warnings: CsvRead.warnings(read).length }
 * })
 * ```
 *
 * @category utilities
 */
export class Csv {
  private constructor() {}

  /** Reads CSV text, synchronously. A lenient read succeeds with its warnings in `outcome`. */
  static parseResult(text: string, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError> {
    return readText(text, options, WHOLE, noProgress)
  }

  /** {@link Csv.parseResult} as an `Effect`, with its span. */
  static readonly parse = Effect.fn("Csv.parse")((text: string, options: CsvReadOptions) =>
    Effect.fromResult(Csv.parseResult(text, options))
  )

  /** Reads CSV bytes, detecting or fixing the encoding; `source` says how. */
  static parseBytesResult(bytes: Uint8Array, options: CsvReadOptions): Result.Result<CsvRead, CsvParseError> {
    return readBytes(bytes, options, WHOLE, noProgress)
  }

  /** {@link Csv.parseBytesResult} as an `Effect`, with its span. */
  static readonly parseBytes = Effect.fn("Csv.parseBytes")((bytes: Uint8Array, options: CsvReadOptions) =>
    Effect.fromResult(Csv.parseBytesResult(bytes, options))
  )

  /**
   * {@link Csv.parseBytesResult} read in pieces of `pieceChars` characters, telling `onPiece` after each how many
   * records and characters are done, so a screen can show progress. The result is that of reading at once.
   */
  static parseBytesInPiecesResult(
    bytes: Uint8Array,
    progress: {
      readonly options: CsvReadOptions
      readonly pieceChars: number
      readonly onPiece: (records: number, charsRead: number, charsTotal: number) => void
    }
  ): Result.Result<CsvRead, CsvParseError> {
    return readBytes(bytes, progress.options, Math.max(1, progress.pieceChars), (records, read, total) =>
      progress.onPiece(records, read, total)
    )
  }

  /** Writes a table as canonical CSV text. Total: every table has a spelling. */
  static stringify(table: Pick<CsvTable, "records">, options: CsvWriteOptions): string {
    return writeTable({ table, options })
  }

  /** Writes a table as UTF-8 bytes. */
  static stringifyBytes(table: Pick<CsvTable, "records">, options: CsvWriteOptions): Uint8Array {
    return encodeUtf8(Csv.stringify(table, options))
  }

  /** A `Codec<CsvTable, string>`: decode reads (warnings are dropped; call `parse` to see them), encode writes. */
  static fromString(options: CsvCodecOptions): S.Codec<CsvTable, string> {
    return S.String.pipe(
      S.decodeTo(
        CsvTable,
        SchemaTransformation.transformEffect({
          decode: tableFromText(options),
          encode: (table: CsvTable.Encoded) => Effect.succeed(writeTable({ table, options: options.write }))
        })
      )
    )
  }

  /** {@link Csv.fromString} with every default, pre-bound. */
  static readonly CsvFromString: S.Codec<CsvTable, string> = Csv.fromString(CsvCodecOptions.default)

  /** A `Codec<CsvTable, Uint8Array>`: bytes decode through the encoding rules, encode as UTF-8. */
  static fromBytes(options: CsvCodecOptions): S.Codec<CsvTable, Uint8Array> {
    return S.Uint8Array.pipe(
      S.decodeTo(
        CsvTable,
        SchemaTransformation.transformEffect({
          decode: (bytes: Uint8Array) =>
            Effect.mapBoth(Effect.fromResult(readBytes(bytes, options.read, WHOLE, noProgress)), {
              onSuccess: (read) => read.table,
              onFailure: (error) => issue(error, bytes)
            }),
          encode: (table: CsvTable.Encoded) => Effect.succeed(encodeUtf8(writeTable({ table, options: options.write })))
        })
      )
    )
  }

  /**
   * A codec of rows keyed by the first record's headings. An empty or repeated heading fails the decode; a heading
   * named `__proto__` is an ordinary key.
   */
  static recordsFromString(options: CsvCodecOptions): S.Codec<ReadonlyArray<HeaderRow>, string> {
    return S.String.pipe(
      S.decodeTo(
        S.Array(S.Record(S.String, S.String)),
        SchemaTransformation.transformEffect({
          decode: (text: string) =>
            Effect.flatMap(tableFromText(text, options), (table) =>
              Effect.mapError(Effect.fromResult(toHeaderRows(table)), (fatals) =>
                issue(CsvParseError.make({ diagnostics: fatals }), text)
              )
            ),
          encode: (rows: ReadonlyArray<HeaderRow>) => {
            const header = O.match(A.head(rows), { onNone: A.empty<string>, onSome: R.keys })
            const records = A.map(
              [
                header,
                ...A.map(rows, (row) =>
                  A.map(header, (name) =>
                    O.match(O.fromUndefinedOr(row[name]), {
                      onNone: () => emptyHeaderCell,
                      onSome: (text) => text
                    })
                  )
                )
              ],
              (r) => (A.isReadonlyArrayNonEmpty(r) ? r : ([""] as const))
            )
            return Effect.succeed(
              writeTable({
                table: CsvTable.make({ records: A.isReadonlyArrayEmpty(rows) ? [] : records }),
                options: options.write
              })
            )
          }
        })
      )
    )
  }

  /** Composes the header view with a target schema: `Csv.schema(S.Array(Row))`. */
  static readonly schema: TextDecodeTo<CsvCodecOptions> = makeTextDecodeTo((options?: CsvCodecOptions) =>
    O.match(O.fromUndefinedOr(options), {
      onNone: () => Csv.recordsFromString(CsvCodecOptions.default),
      onSome: Csv.recordsFromString
    })
  )

  /** Binds a target schema to the header view once, with its two directions. */
  static bind<T, E, RD = never, RE = never>(
    target: S.Codec<T, E, RD, RE>,
    options: CsvCodecOptions
  ): CsvBoundCodec<T, RD, RE> {
    const schema = Csv.recordsFromString(options).pipe(S.decodeTo(target))
    return { schema, decode: S.decodeEffect(schema), encode: S.encodeEffect(schema) }
  }

  /** A channel from text chunks to records with where they were; a fatal finding fails it. */
  static decodeString<IE = never, Done = unknown>(
    options: CsvReadOptions
  ): Channel.Channel<
    A.NonEmptyReadonlyArray<CsvRecordSlice>,
    IE | CsvParseError,
    Done,
    A.NonEmptyReadonlyArray<string>,
    IE,
    Done
  > {
    return decodeStringChannel<IE, Done>(options)
  }

  /** A channel from bytes to records: the encoding is decided within the detect window, then held. */
  static decode<IE = never, Done = unknown>(
    options: CsvReadOptions
  ): Channel.Channel<
    A.NonEmptyReadonlyArray<CsvRecordSlice>,
    IE | CsvParseError,
    Done,
    A.NonEmptyReadonlyArray<Uint8Array>,
    IE,
    Done
  > {
    return Channel.pipeTo(bytesToText<IE, Done>(options), decodeStringChannel<IE | CsvParseError, Done>(options))
  }

  /**
   * A channel from bytes to rows decoded with `row`, through the header view: the first record names the fields, an
   * empty or repeated heading fails with `CsvParseError`, a row that does not decode fails with `S.SchemaError`.
   */
  static decodeSchema<Row extends S.Top>(row: Row) {
    return <IE = never, Done = unknown>(
      options: CsvReadOptions
    ): Channel.Channel<
      A.NonEmptyReadonlyArray<Row["Type"]>,
      IE | CsvParseError | S.SchemaError,
      Done,
      A.NonEmptyReadonlyArray<Uint8Array>,
      IE,
      Done,
      Row["DecodingServices"]
    > => {
      const decodeRows = S.decodeUnknownEffect(S.NonEmptyArray(row))
      return Csv.decode<IE, Done>(options).pipe(
        Channel.mapAccum(
          (): O.Option<CsvRecord> => O.none(),
          (header, slices: A.NonEmptyReadonlyArray<CsvRecordSlice>) => {
            const [head, body] = O.match(header, {
              onNone: () => [A.headNonEmpty(slices).cells, A.drop(slices, 1)] as const,
              onSome: (head) => [head, slices] as const
            })
            return [O.some(head), A.isReadonlyArrayNonEmpty(body) ? [{ header: head, body }] : []] as const
          }
        ),
        Channel.mapEffect(({ header, body }) =>
          Effect.flatMap(
            Effect.fromResult(
              Result.mapError(toHeaderRows({ records: [header, ...A.map(body, (s) => s.cells)] }), (fatals) =>
                CsvParseError.make({ diagnostics: fatals })
              )
            ),
            (rows) => decodeRows(rows)
          )
        )
      )
    }
  }

  /** A channel from records to canonical text chunks. */
  static encodeString<IE = never, Done = unknown>(
    options: CsvWriteOptions
  ): Channel.Channel<A.NonEmptyReadonlyArray<string>, IE, Done, A.NonEmptyReadonlyArray<CsvRecord>, IE, Done> {
    return encodeStringChannel<IE, Done>(options)
  }

  /** A channel from records to UTF-8 bytes. */
  static encode<IE = never, Done = unknown>(
    options: CsvWriteOptions
  ): Channel.Channel<A.NonEmptyReadonlyArray<Uint8Array>, IE, Done, A.NonEmptyReadonlyArray<CsvRecord>, IE, Done> {
    return encodeStringChannel<IE, Done>(options).pipe(Channel.map((texts) => A.map(texts, encodeUtf8)))
  }

  /** The delimiter detected from a sample, or none. */
  static sniff(sample: string, options: CsvReadOptions): O.Option<CsvDelimiter> {
    return sniffDelimiter({
      sample: Str.slice(0, SNIFF_WINDOW)(sample),
      candidates: isDetectDelimiter(options.delimiter) ? options.delimiter.candidates : [options.delimiter.delimiter],
      limits: options.limits
    })
  }
}
