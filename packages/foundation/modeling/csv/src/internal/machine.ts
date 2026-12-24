/**
 * The only CSV parser in the package: a push machine. `push(state, chunk)` reads one chunk and returns the next state
 * with the records and findings the chunk completed; `end(state)` flushes the last record. Splitting the input
 * anywhere gives the same records and findings (the chunk-invariance law in Csv.property.test.ts). Inside one chunk
 * the state lives in local variables, for speed; a `MachineState` value is built only at the chunk's end. Engine code
 * never imports the `Csv` facade: it returns findings as schema values and the facade decides what fails.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableList from "effect/MutableList"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  CsvDiagnostic,
  CsvTextLimit,
  LimitExceeded,
  MixedTerminators,
  RaggedRecord,
  StrayQuote,
  TextAfterClosingQuote,
  UnterminatedQuote
} from "../CsvDiagnostic.schema.ts"
import type { CsvLimits } from "../CsvOptions.schema.ts"
import {
  CsvBlankLineRule,
  CsvDelimiter,
  CsvQuoteRule,
  CsvRaggedRule,
  CsvReadOptions,
  CsvTrimRule,
  applyTrim,
  judgeQuote,
  judgeRagged
} from "../CsvOptions.schema.ts"
import { CsvIndex, CsvRecordEnd, CsvTextSpan } from "../CsvPosition.schema.ts"
import type { CsvRecord } from "../CsvTable.schema.ts"
import { CsvCell, MAX_FIELDS } from "../CsvTable.schema.ts"
import { $I } from "./identity.ts"

// ── the state between chunks, as schemas ─────────────────────────────────────────────────────────────────────────────

/**
 * Before a field
 *
 * @see {@link FieldStart.Encoded} for the `mode` field
 * @category models
 */
export class FieldStart extends S.Opaque<FieldStart, { readonly brand: unique symbol }>()(
  S.Struct({ mode: S.tag("FieldStart") }).pipe($I.annotate("FieldStart", { description: "Before a field" }))
) {}

export declare namespace FieldStart {
  /**
   * `FieldStart` on the wire.
   *
   * @see {@link FieldStart} for the schema that checks the `mode` field
   * @category models
   */
  export interface Encoded {
    readonly mode: "FieldStart"
  }
}
/**
 * Inside an unquoted field
 *
 * **Details**
 *
 * Inside a field that did not start with a quote.
 *
 * @see {@link Unquoted.Encoded} for the `mode` field
 * @category models
 */
export class Unquoted extends S.Opaque<Unquoted, { readonly brand: unique symbol }>()(
  S.Struct({ mode: S.tag("Unquoted") }).pipe($I.annotate("Unquoted", { description: "Inside an unquoted field" }))
) {}

export declare namespace Unquoted {
  /**
   * `Unquoted` on the wire.
   *
   * @see {@link Unquoted} for the schema that checks the `mode` field
   * @category models
   */
  export interface Encoded {
    readonly mode: "Unquoted"
  }
}
/**
 * Inside a quoted field
 *
 * @see {@link Quoted.Encoded} for the `mode` field
 * @category models
 */
export class Quoted extends S.Opaque<Quoted, { readonly brand: unique symbol }>()(
  S.Struct({ mode: S.tag("Quoted") }).pipe($I.annotate("Quoted", { description: "Inside a quoted field" }))
) {}

export declare namespace Quoted {
  /**
   * `Quoted` on the wire.
   *
   * @see {@link Quoted} for the schema that checks the `mode` field
   * @category models
   */
  export interface Encoded {
    readonly mode: "Quoted"
  }
}
/**
 * Just after a quote inside a quoted field
 *
 * **Details**
 *
 * Just after a quote inside a quoted field: it closes the field or starts a doubled quote.
 *
 * @see {@link QuoteInQuoted.Encoded} for the `mode` field
 * @category models
 */
export class QuoteInQuoted extends S.Opaque<QuoteInQuoted, { readonly brand: unique symbol }>()(
  S.Struct({ mode: S.tag("QuoteInQuoted") }).pipe(
    $I.annotate("QuoteInQuoted", { description: "Just after a quote inside a quoted field" })
  )
) {}

export declare namespace QuoteInQuoted {
  /**
   * `QuoteInQuoted` on the wire.
   *
   * @see {@link QuoteInQuoted} for the schema that checks the `mode` field
   * @category models
   */
  export interface Encoded {
    readonly mode: "QuoteInQuoted"
  }
}
/**
 * Spaces after a closing quote
 *
 * **Details**
 *
 * Spaces after a closing quote; a delimiter or line break next drops them (papaparse's rule).
 *
 * @see {@link AfterQuoteSpaces.Encoded} for the `mode` and `spaces` fields
 * @category models
 */
export class AfterQuoteSpaces extends S.Opaque<AfterQuoteSpaces, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: S.tag("AfterQuoteSpaces"),
    spaces: CsvIndex.pipe(S.annotateKey({ description: "Spaces seen after the closing quote" }))
  }).pipe($I.annotate("AfterQuoteSpaces", { description: "Spaces after a closing quote" }))
) {}

export declare namespace AfterQuoteSpaces {
  /**
   * `AfterQuoteSpaces` on the wire.
   *
   * @see {@link AfterQuoteSpaces} for the schema that checks the `mode` and `spaces` fields
   * @category models
   */
  export interface Encoded {
    readonly mode: "AfterQuoteSpaces"
    readonly spaces: CsvIndex.Encoded
  }
}

/** Where the machine is inside a record. */
const Mode = LiteralKit(["FieldStart", "Unquoted", "Quoted", "QuoteInQuoted", "AfterQuoteSpaces"])
/**
 * Where the machine is in a record
 *
 * @see {@link MachineMode.Encoded} for the input alternatives including `FieldStart.Encoded` and `Unquoted.Encoded`
 * @category models
 */
export const MachineMode = Mode.mapMembers(() =>
  Tuple.make(FieldStart, Unquoted, Quoted, QuoteInQuoted, AfterQuoteSpaces)
).pipe(S.toTaggedUnion("mode"), $I.annotate("MachineMode", { description: "Where the machine is in a record" }))
export type MachineMode = typeof MachineMode.Type

export declare namespace MachineMode {
  /**
   * The encoded form accepted by the `MachineMode` schema.
   *
   * @see {@link MachineMode} for the schema that distinguishes the cases including `FieldStart.Encoded` and `Unquoted.Encoded`
   * @category models
   */
  export type Encoded =
    | FieldStart.Encoded
    | Unquoted.Encoded
    | Quoted.Encoded
    | QuoteInQuoted.Encoded
    | AfterQuoteSpaces.Encoded
}

/** A finished cell and whether it started with a quote. */
class FinishedCell extends S.Opaque<FinishedCell, { readonly brand: unique symbol }>()(
  S.Struct({ text: CsvCell, quoted: S.Boolean }).pipe(
    $I.annotate("FinishedCell", { description: "A finished cell's text and quotation flag" })
  )
) {}

const point = CsvIndex
/**
 * The parser's state between chunks
 *
 * @see {@link MachineState.Encoded} for fields such as `mode` and `cells`
 * @category models
 */
export class MachineState extends S.Opaque<MachineState, { readonly brand: unique symbol }>()(
  S.Struct({
    mode: MachineMode.pipe(
      S.annotateKey({ description: "Where the machine is inside a record" }),
      S.withConstructorDefault(Effect.sync(() => FieldStart.make({})))
    ),
    cells: S.Array(FinishedCell).pipe(
      S.annotateKey({ description: "The current record's finished cells" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    field: CsvCell.pipe(
      S.annotateKey({ description: "The current cell's text so far" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    fieldQuoted: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the current cell started with a quote" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    content: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the current record has consumed any character" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    held: S.Boolean.pipe(
      S.annotateKey({ description: "A record ended at a carriage return and waits to see if a line feed follows" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    crInQuotes: S.Boolean.pipe(
      S.annotateKey({ description: "The last character was a carriage return inside quotes" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    offset: point.pipe(S.annotateKey({ description: "Units consumed" }), S.withConstructorDefault(Effect.succeed(0))),
    line: point.pipe(S.annotateKey({ description: "Current line" }), S.withConstructorDefault(Effect.succeed(0))),
    character: point.pipe(
      S.annotateKey({ description: "Current character in the line" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    recordOffset: point.pipe(
      S.annotateKey({ description: "Where the current record started" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    recordLine: point.pipe(
      S.annotateKey({ description: "Line of the current record's start" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    recordCharacter: point.pipe(
      S.annotateKey({ description: "Character of the current record's start" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    quoteOffset: point.pipe(
      S.annotateKey({ description: "Where the open quote is" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    quoteLine: point.pipe(
      S.annotateKey({ description: "Line of the open quote" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    quoteCharacter: point.pipe(
      S.annotateKey({ description: "Character of the open quote" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    record: point.pipe(
      S.annotateKey({ description: "0-based number of the current record" }),
      S.withConstructorDefault(Effect.succeed(0))
    ),
    emitted: point.pipe(S.annotateKey({ description: "Records emitted" }), S.withConstructorDefault(Effect.succeed(0))),
    width: S.Option(CsvIndex).pipe(
      S.annotateKey({ description: "Cells in the first record" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    firstEnd: S.Option(CsvRecordEnd).pipe(
      S.annotateKey({ description: "How the first record with a line break ended" }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    mixedReported: S.Boolean.pipe(
      S.annotateKey({ description: "Whether mixed terminators were reported" }),
      S.withConstructorDefault(Effect.succeed(false))
    ),
    stopped: S.Boolean.pipe(
      S.annotateKey({ description: "A fatal finding stopped the read" }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).pipe($I.annotate("MachineState", { description: "The parser's state between chunks" }))
) {
  /** A fresh read. */
  static readonly initial: MachineState = MachineState.make({})
}

export declare namespace MachineState {
  /**
   * `MachineState` on the wire.
   *
   * @see {@link MachineState} for the schema that checks fields such as `mode` and `cells`
   * @category models
   */
  export interface Encoded {
    readonly mode: MachineMode.Encoded
    readonly cells: ReadonlyArray<RawRecord.Encoded["cells"][number]>
    readonly field: CsvCell.Encoded
    readonly fieldQuoted: boolean
    readonly content: boolean
    readonly held: boolean
    readonly crInQuotes: boolean
    readonly offset: CsvIndex.Encoded
    readonly line: CsvIndex.Encoded
    readonly character: CsvIndex.Encoded
    readonly recordOffset: CsvIndex.Encoded
    readonly recordLine: CsvIndex.Encoded
    readonly recordCharacter: CsvIndex.Encoded
    readonly quoteOffset: CsvIndex.Encoded
    readonly quoteLine: CsvIndex.Encoded
    readonly quoteCharacter: CsvIndex.Encoded
    readonly record: CsvIndex.Encoded
    readonly emitted: CsvIndex.Encoded
    readonly width: O.Option<CsvIndex.Encoded>
    readonly firstEnd: O.Option<CsvRecordEnd.Encoded>
    readonly mixedReported: boolean
    readonly stopped: boolean
  }
}

/**
 * A record as the machine emits it
 *
 * **Details**
 *
 * A record as the machine emits it: cells, per-cell quoting and how it ended, so a lossless document can follow.
 *
 * @see {@link RawRecord.Encoded} for fields such as `cells` and `record`
 * @category models
 */
export class RawRecord extends S.Opaque<RawRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    cells: S.NonEmptyArray(FinishedCell)
      .check(S.isMaxLength(MAX_FIELDS))
      .pipe(S.annotateKey({ description: "The cells with their quotation flags" })),
    record: CsvIndex.pipe(S.annotateKey({ description: "0-based record number" })),
    span: CsvTextSpan.pipe(S.annotateKey({ description: "Where the record is" })),
    end: CsvRecordEnd.pipe(S.annotateKey({ description: "How the record ended" }))
  }).pipe(
    S.annotateKey({ description: "A record emitted by the parser with its quotation flags and position" }),
    $I.annotate("RawRecord", { description: "A record as the machine emits it" })
  )
) {
  /** The text of each cell in the record. */
  static readonly textCells = (record: RawRecord): CsvRecord => A.map(record.cells, (cell) => cell.text)
}

export declare namespace RawRecord {
  /**
   * `RawRecord` on the wire.
   *
   * @see {@link RawRecord} for the schema that checks fields such as `cells` and `record`
   * @category models
   */
  export interface Encoded {
    readonly cells: A.NonEmptyReadonlyArray<{ readonly text: CsvCell.Encoded; readonly quoted: boolean }>
    readonly record: CsvIndex.Encoded
    readonly span: CsvTextSpan.Encoded
    readonly end: CsvRecordEnd.Encoded
  }
}

/**
 * The parser rules with the chosen delimiter
 *
 * @see {@link MachineConfig.Encoded} for fields such as `delimiter` and `quotes`
 * @category models
 */
export class MachineConfig extends S.Opaque<
  MachineConfig,
  {
    readonly brand: unique symbol
  }
>()(
  S.Struct({
    delimiter: CsvDelimiter.pipe(S.annotateKey({ description: "The one separator the machine splits fields on" })),
    quotes: CsvQuoteRule.pipe(S.annotateKey({ description: "How a stray or unclosed quote is read" })),
    ragged: CsvRaggedRule.pipe(S.annotateKey({ description: "What a record of another width becomes" })),
    blankLines: CsvBlankLineRule.pipe(S.annotateKey({ description: "Whether a blank line is kept as a record" })),
    trim: CsvTrimRule.pipe(S.annotateKey({ description: "Which spaces around a field are dropped" })),
    limits: CsvReadOptions.fields.limits.pipe(
      S.annotateKey({ description: "The caps on fields, records and characters, defaulted when absent" })
    )
  }).pipe($I.annotate("MachineConfig", { description: "The parser rules with the chosen delimiter" }))
) {
  static readonly decodeUnknownResult = S.decodeUnknownResult(MachineConfig)
}

export declare namespace MachineConfig {
  /**
   * `MachineConfig` on the wire.
   *
   * @see {@link MachineConfig} for the schema that checks fields such as `delimiter` and `quotes`
   * @category models
   */
  export interface Encoded {
    readonly delimiter: CsvDelimiter.Encoded
    readonly quotes: CsvQuoteRule.Encoded
    readonly ragged: CsvRaggedRule.Encoded
    readonly blankLines: CsvBlankLineRule.Encoded
    readonly trim: CsvTrimRule.Encoded
    readonly limits?: CsvLimits.Encoded
  }
}

/**
 * What one step produced.
 *
 * @category models
 */
export interface Step {
  readonly state: MachineState
  readonly records: ReadonlyArray<RawRecord>
  readonly diagnostics: ReadonlyArray<CsvDiagnostic>
}

// ── the machine ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Mode = typeof Mode.Type

type Emission = Result.Result<RawRecord, CsvDiagnostic>

/** The parser state for one chunk and the events emitted by the current transition. */
class Run {
  readonly mode: MutableRef.MutableRef<Mode>
  readonly spaces: MutableRef.MutableRef<number>
  readonly field: MutableRef.MutableRef<string>
  readonly fieldQuoted: MutableRef.MutableRef<boolean>
  readonly content: MutableRef.MutableRef<boolean>
  readonly held: MutableRef.MutableRef<boolean>
  readonly crInQuotes: MutableRef.MutableRef<boolean>
  readonly offset: MutableRef.MutableRef<number>
  readonly line: MutableRef.MutableRef<number>
  readonly character: MutableRef.MutableRef<number>
  readonly recordOffset: MutableRef.MutableRef<number>
  readonly recordLine: MutableRef.MutableRef<number>
  readonly recordCharacter: MutableRef.MutableRef<number>
  readonly quoteOffset: MutableRef.MutableRef<number>
  readonly quoteLine: MutableRef.MutableRef<number>
  readonly quoteCharacter: MutableRef.MutableRef<number>
  readonly record: MutableRef.MutableRef<number>
  readonly emitted: MutableRef.MutableRef<number>
  readonly width: MutableRef.MutableRef<O.Option<number>>
  readonly firstEnd: MutableRef.MutableRef<O.Option<CsvRecordEnd>>
  readonly mixedReported: MutableRef.MutableRef<boolean>
  readonly stopped: MutableRef.MutableRef<boolean>
  readonly cells = MutableList.make<FinishedCell>()
  readonly emissions = MutableList.make<Emission>()

  readonly config: MachineConfig

  constructor(state: MachineState, config: MachineConfig) {
    this.config = config
    this.mode = MutableRef.make<Mode>(state.mode.mode)
    this.spaces = MutableRef.make<number>(MachineMode.guards.AfterQuoteSpaces(state.mode) ? state.mode.spaces : 0)
    MutableList.appendAll(this.cells, state.cells)
    this.field = MutableRef.make<string>(state.field)
    this.fieldQuoted = MutableRef.make<boolean>(state.fieldQuoted)
    this.content = MutableRef.make<boolean>(state.content)
    this.held = MutableRef.make<boolean>(state.held)
    this.crInQuotes = MutableRef.make<boolean>(state.crInQuotes)
    this.offset = MutableRef.make<number>(state.offset)
    this.line = MutableRef.make<number>(state.line)
    this.character = MutableRef.make<number>(state.character)
    this.recordOffset = MutableRef.make<number>(state.recordOffset)
    this.recordLine = MutableRef.make<number>(state.recordLine)
    this.recordCharacter = MutableRef.make<number>(state.recordCharacter)
    this.quoteOffset = MutableRef.make<number>(state.quoteOffset)
    this.quoteLine = MutableRef.make<number>(state.quoteLine)
    this.quoteCharacter = MutableRef.make<number>(state.quoteCharacter)
    this.record = MutableRef.make<number>(state.record)
    this.emitted = MutableRef.make<number>(state.emitted)
    this.width = MutableRef.make<O.Option<number>>(state.width)
    this.firstEnd = MutableRef.make<O.Option<CsvRecordEnd>>(state.firstEnd)
    this.mixedReported = MutableRef.make<boolean>(state.mixedReported)
    this.stopped = MutableRef.make<boolean>(state.stopped)
  }

  snapshot(emissions: Iterable<Emission>): Step {
    const [records, diagnostics] = A.separate(emissions)
    const mode: MachineMode = Mode.is.AfterQuoteSpaces(this.mode.current)
      ? AfterQuoteSpaces.make({ spaces: this.spaces.current })
      : MachineMode.cases[this.mode.current].make({})
    return {
      state: MachineState.make({
        mode,
        cells: MutableList.toArray(this.cells),
        field: this.field.current,
        fieldQuoted: this.fieldQuoted.current,
        content: this.content.current,
        held: this.held.current,
        crInQuotes: this.crInQuotes.current,
        offset: this.offset.current,
        line: this.line.current,
        character: this.character.current,
        recordOffset: this.recordOffset.current,
        recordLine: this.recordLine.current,
        recordCharacter: this.recordCharacter.current,
        quoteOffset: this.quoteOffset.current,
        quoteLine: this.quoteLine.current,
        quoteCharacter: this.quoteCharacter.current,
        record: this.record.current,
        emitted: this.emitted.current,
        width: this.width.current,
        firstEnd: this.firstEnd.current,
        mixedReported: this.mixedReported.current,
        stopped: this.stopped.current
      }),
      records,
      diagnostics
    }
  }

  readonly span: {
    (length: number, line: number, character: number): (offset: number) => CsvTextSpan
    (offset: number, length: number, line: number, character: number): CsvTextSpan
  } = dual(4, (offset: number, length: number, line: number, character: number): CsvTextSpan =>
    CsvTextSpan.make({ offset, length, line, character })
  )

  here(length: number): CsvTextSpan {
    return this.span(this.offset.current, length, this.line.current, this.character.current)
  }

  report(diagnostic: CsvDiagnostic): void {
    MutableList.append(this.emissions, Result.fail(diagnostic))
    if (CsvDiagnostic.guards.Fatal(diagnostic)) this.stopped.current = true
  }

  readonly limit: {
    (maximum: number, at: CsvTextSpan): (limit: CsvTextLimit) => void
    (limit: CsvTextLimit, maximum: number, at: CsvTextSpan): void
  } = dual(3, (limit: CsvTextLimit, maximum: number, at: CsvTextSpan): void => {
    this.report(CsvDiagnostic.cases.Fatal.make({ finding: LimitExceeded.make({ limit, maximum, at }) }))
  })

  /** Moves past one consumed unit that is not a line break. */
  advance(units: number): void {
    this.offset.current += units
    this.character.current += units
  }

  /** Moves past a line break of `units` units. */
  breakLine(units: number): void {
    this.offset.current += units
    this.line.current += 1
    this.character.current = 0
  }

  checkField(): void {
    const { maxFieldLength, maxRecordLength } = this.config.limits
    if (this.field.current.length > maxFieldLength) this.limit("FieldLength", maxFieldLength, this.here(0))
    else if (this.offset.current - this.recordOffset.current > maxRecordLength)
      this.limit("RecordLength", maxRecordLength, this.here(0))
  }

  endField(): void {
    const cell = applyTrim(this.config.trim, this.field.current, this.fieldQuoted.current)
    MutableList.append(this.cells, FinishedCell.make({ text: cell, quoted: this.fieldQuoted.current }))
    this.field.current = ""
    this.fieldQuoted.current = false
    this.mode.current = "FieldStart"
    this.spaces.current = 0
    const { maxFieldsPerRecord } = this.config.limits
    if (this.cells.length > maxFieldsPerRecord) this.limit("FieldsPerRecord", maxFieldsPerRecord, this.here(0))
    else this.checkField()
  }

  /** Remembers the first line ending and reports a later mixed terminator once. */
  private readonly rememberEnd = (input: { readonly end: CsvRecordEnd; readonly span: CsvTextSpan }): void => {
    const { end, span } = input
    if (!CsvRecordEnd.is.EndOfInput(end)) {
      O.match(this.firstEnd.current, {
        onNone: () => {
          this.firstEnd.current = O.some(end)
        },
        onSome: (first) => {
          // The first ending kept is never the end of the input (it is kept only above), so both are line breaks.
          if (first !== end && !CsvRecordEnd.is.EndOfInput(first) && !this.mixedReported.current) {
            this.mixedReported.current = true
            this.report(
              CsvDiagnostic.cases.Warning.make({
                finding: MixedTerminators.make({ at: span, first, other: end })
              })
            )
          }
        }
      })
    }
  }

  /** Whether the configured blank-line rule skips a finished record. */
  private readonly skipsBlank = (cells: readonly [FinishedCell, ...ReadonlyArray<FinishedCell>]): boolean =>
    CsvBlankLineRule.is.Skip(this.config.blankLines) &&
    cells.length === 1 &&
    !cells[0].quoted &&
    Str.isEmpty(cells[0].text)

  /** Reports a ragged record and pads it when the configured rule permits it. */
  private readonly padRecord = (input: {
    readonly cells: readonly [FinishedCell, ...ReadonlyArray<FinishedCell>]
    readonly span: CsvTextSpan
    readonly recordIndex: number
  }) => {
    const { cells, span, recordIndex } = input
    return O.match(this.width.current, {
      onNone: () => {
        this.width.current = O.some(cells.length)
        return cells
      },
      onSome: (width) => {
        if (cells.length !== width) {
          this.report(
            judgeRagged(
              this.config.ragged,
              RaggedRecord.make({ at: span, record: recordIndex, expected: width, actual: cells.length })
            )
          )
          if (CsvRaggedRule.is.Pad(this.config.ragged) && cells.length < width) {
            return A.appendAll(
              cells,
              A.makeBy(width - cells.length, () => FinishedCell.make({ text: "", quoted: false }))
            )
          }
        }
        return cells
      }
    })
  }

  /** Finishes the last field unless a preceding delimiter already finished an empty record. */
  private readonly finishLastField = (): void => {
    if (!Mode.is.FieldStart(this.mode.current) || this.cells.length === 0 || this.content.current) this.endField()
  }

  /** Finishes the current record's last field and emits the record with how it ended. */
  endRecord(end: CsvRecordEnd): void {
    this.finishLastField()
    if (this.stopped.current) return
    const cells = MutableList.takeAll(this.cells)
    const recordIndex = this.record.current
    const span = this.span(
      this.recordOffset.current,
      this.offset.current - this.recordOffset.current,
      this.recordLine.current,
      this.recordCharacter.current
    )
    this.content.current = false
    this.record.current += 1
    this.rememberEnd({ end, span })
    if (!A.isArrayNonEmpty(cells)) return
    if (this.skipsBlank(cells)) return
    const padded = this.padRecord({ cells, span, recordIndex })
    if (this.stopped.current) return
    this.emitted.current += 1
    const { maxRecords } = this.config.limits
    if (this.emitted.current > maxRecords) {
      this.limit("Records", maxRecords, span)
      return
    }
    MutableList.append(
      this.emissions,
      Result.succeed(RawRecord.make({ cells: padded, record: recordIndex, span, end }))
    )
  }

  startRecordIfNeeded(): void {
    if (!this.content.current) {
      this.content.current = true
      this.recordOffset.current = this.offset.current
      this.recordLine.current = this.line.current
      this.recordCharacter.current = this.character.current
    }
  }

  quoteFinding(schema: typeof StrayQuote | typeof TextAfterClosingQuote): void {
    const finding = schema.make({ at: this.here(1), record: this.record.current, field: this.cells.length })
    this.report(judgeQuote(this.config.quotes, finding))
  }

  /** Releases a record held at a carriage return, now that the next unit is known not to be a line feed. */
  releaseHeld(lineFeedFollows: boolean): void {
    if (!this.held.current) return
    this.held.current = false
    if (lineFeedFollows) {
      // The CR was already counted as a line break; the LF joins it.
      this.offset.current += 1
      this.endRecord("Crlf")
    } else {
      this.endRecord("Cr")
    }
  }

  *push(text: string): Generator<Emission> {
    const length = text.length
    let i = 0
    while (i < length && !this.stopped.current) {
      if (this.held.current) {
        const lineFeedFollows = text[i] === "\n"
        this.releaseHeld(lineFeedFollows)
        if (lineFeedFollows) i += 1
      } else {
        i = this.step(this.mode.current)(text, i)
      }
      if (this.emissions.head !== undefined) yield* MutableList.takeAll(this.emissions)
    }
  }

  /**
   * The step each mode takes at `text[i]`: it reads what it can and answers where the next step starts. A step that
   * answers `i` itself has changed the mode, or stopped the run, and the same unit is read again.
   */
  private readonly step = Mode.match({
    FieldStart: () => this.plainStep,
    Unquoted: () => this.plainStep,
    Quoted: () => this.quotedStep,
    QuoteInQuoted: () => this.closingQuoteStep,
    AfterQuoteSpaces: () => this.afterSpacesStep
  })

  /** At the start of a field, or inside one written without quotes. */
  private readonly plainStep: {
    (i: number): (text: string) => number
    (text: string, i: number): number
  } = dual(2, (text: string, i: number): number => {
    const delimiter = this.config.delimiter
    const c = text[i]
    if (c === "\r" || c === "\n") {
      this.plainLineBreak(c)
      return i + 1
    }
    this.startRecordIfNeeded()
    if (c === delimiter) {
      this.endField()
      this.advance(1)
      return i + 1
    }
    if (c === '"') return this.plainQuote(i)
    return this.plainRun(text, i)
  })

  /** Counts a line break outside quotes, holding CR for possible CRLF. */
  private readonly plainLineBreak = (c: string): void => {
    if (Mode.is.FieldStart(this.mode.current) && !this.content.current) {
      this.startRecordIfNeeded()
    }
    this.breakLine(1)
    if (c === "\r") this.held.current = true
    else this.endRecord("Lf")
  }

  /** Opens a quoted field or reports a stray quote in unquoted text. */
  private readonly plainQuote = (i: number): number => {
    if (Mode.is.FieldStart(this.mode.current)) {
      this.mode.current = "Quoted"
      this.fieldQuoted.current = true
      this.quoteOffset.current = this.offset.current
      this.quoteLine.current = this.line.current
      this.quoteCharacter.current = this.character.current
      this.advance(1)
      return i + 1
    }
    this.quoteFinding(StrayQuote)
    if (this.stopped.current) return i
    this.field.current += '"'
    this.advance(1)
    this.checkField()
    return i + 1
  }

  /** Consumes ordinary unquoted text up to the next delimiter, quote, break or limit. */
  private readonly plainRun: {
    (i: number): (text: string) => number
    (text: string, i: number): number
  } = dual(2, (text: string, i: number): number => {
    // A run of ordinary characters, read no further than the first unit that crosses a cap, so the cap's finding
    // names that unit however the text was cut into pieces.
    this.mode.current = "Unquoted"
    const { maxFieldLength, maxRecordLength } = this.config.limits
    const remaining = Math.min(
      maxFieldLength - this.field.current.length,
      maxRecordLength - (this.offset.current - this.recordOffset.current)
    )
    const budget = Math.max(0, remaining)
    const stop = Math.min(text.length, i + budget + 1)
    let j = i + 1
    while (j < stop) {
      const d = text[j]
      if (d === this.config.delimiter || d === '"' || d === "\r" || d === "\n") break
      j += 1
    }
    this.field.current += Str.slice(i, j)(text)
    this.advance(j - i)
    this.checkField()
    return j
  })

  /** Inside quotes: everything up to the next quote is the field's text, line breaks included. */
  private readonly quotedStep: {
    (i: number): (text: string) => number
    (text: string, i: number): number
  } = dual(2, (text: string, i: number): number => {
    const length = text.length
    if (text[i] === '"') {
      this.mode.current = "QuoteInQuoted"
      this.advance(1)
      return i + 1
    }
    let j = i
    while (j < length) {
      const d = text[j]
      if (d === '"') break
      this.advanceQuoted(d)
      j += 1
    }
    this.field.current += Str.slice(i, j)(text)
    this.checkField()
    return j
  })

  /** Advances the position inside a quoted field, counting CRLF as one line. */
  private readonly advanceQuoted = (d: string | undefined): void => {
    if (d === "\r") {
      this.line.current += 1
      this.character.current = 0
      this.offset.current += 1
      this.crInQuotes.current = true
    } else if (d === "\n") {
      if (!this.crInQuotes.current) {
        this.line.current += 1
      }
      this.character.current = 0
      this.offset.current += 1
      this.crInQuotes.current = false
    } else {
      this.crInQuotes.current = false
      this.advance(1)
    }
  }

  /** Just after a quote inside quotes: a second quote is a quote in the text, anything else closes the field. */
  private readonly closingQuoteStep: {
    (i: number): (text: string) => number
    (text: string, i: number): number
  } = dual(2, (text: string, i: number): number => {
    const c = text[i]
    this.crInQuotes.current = false
    if (c === '"') {
      this.field.current += '"'
      this.mode.current = "Quoted"
      this.advance(1)
      this.checkField()
      return i + 1
    }
    if (c === this.config.delimiter) {
      this.endField()
      this.advance(1)
      return i + 1
    }
    if (c === "\r" || c === "\n") {
      this.mode.current = "Unquoted"
      return i
    }
    if (c === " ") {
      this.mode.current = "AfterQuoteSpaces"
      this.spaces.current = 1
      this.advance(1)
      return i + 1
    }
    this.quoteFinding(TextAfterClosingQuote)
    if (this.stopped.current) return i
    this.field.current += '"'
    this.mode.current = "Quoted"
    this.checkField()
    return i
  })

  /** Spaces after a closing quote: a delimiter or a line break next drops them. */
  private readonly afterSpacesStep: {
    (i: number): (text: string) => number
    (text: string, i: number): number
  } = dual(2, (text: string, i: number): number => {
    const c = text[i]
    if (c === " ") {
      this.spaces.current += 1
      this.advance(1)
      return i + 1
    }
    if (this.isFieldEnd(c)) {
      return this.closeAfterSpaces({ c, i })
    }
    this.quoteFinding(TextAfterClosingQuote)
    if (this.stopped.current) return i
    this.field.current += `"${Str.repeat(this.spaces.current)(" ")}`
    this.spaces.current = 0
    this.checkField()
    if (this.stopped.current) return i
    if (c !== '"') {
      this.mode.current = "Quoted"
      return i
    }
    this.mode.current = "QuoteInQuoted"
    this.advance(1)
    return i + 1
  })

  /** A delimiter or line break ends an unquoted field. */
  private readonly isFieldEnd = (c: string | undefined): boolean =>
    c === this.config.delimiter || c === "\r" || c === "\n"

  /** Closes a field after trailing spaces, unless strict quoting refuses them. */
  private readonly closeAfterSpaces = (input: { readonly c: string | undefined; readonly i: number }): number => {
    const { c, i } = input
    if (CsvQuoteRule.is.Strict(this.config.quotes)) {
      this.quoteFinding(TextAfterClosingQuote)
      return i
    }
    if (c === this.config.delimiter) {
      this.endField()
      this.advance(1)
      return i + 1
    }
    this.mode.current = "Unquoted"
    return i
  }

  end(): void {
    if (this.stopped.current) return
    if (this.held.current) {
      this.releaseHeld(false)
      return
    }
    if (Mode.is.Quoted(this.mode.current)) {
      const at = this.span(this.quoteOffset.current, 1, this.quoteLine.current, this.quoteCharacter.current)
      this.report(
        CsvDiagnostic.cases.Fatal.make({
          finding: UnterminatedQuote.make({ at, record: this.record.current, field: this.cells.length })
        })
      )
      return
    }
    if (Mode.is.AfterQuoteSpaces(this.mode.current) && CsvQuoteRule.is.Strict(this.config.quotes)) {
      this.quoteFinding(TextAfterClosingQuote)
      return
    }
    if (this.content.current) this.endRecord("EndOfInput")
  }
}

/** Reads one chunk.
 *
 * @category programs
 */
export const push: {
  /**
   * Data-last. Buffering an unfinished record.
   *
   * **Example** (Buffering an unfinished record)
   *
   * ```ts
   * import * as Machine from "./machine.ts"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   *
   * const config = Machine.MachineConfig.make({ ...CsvReadOptions.default, delimiter: "," })
   *
   * Machine.push("a,b", config)(Machine.MachineState.initial).records.length // => 0
   * ```
   */
  (chunk: string, config: MachineConfig): (state: MachineState) => Step
  /**
   * Data-first. Emitting a record at a newline.
   *
   * **Example** (Emitting a record at a newline)
   *
   * ```ts
   * import * as Machine from "./machine.ts"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   *
   * const config = Machine.MachineConfig.make({ ...CsvReadOptions.default, delimiter: "," })
   *
   * Machine.push(Machine.MachineState.initial, "a,b\n", config).records.length // => 1
   * ```
   */
  (state: MachineState, chunk: string, config: MachineConfig): Step
} = dual(3, (state: MachineState, chunk: string, config: MachineConfig): Step => {
  const run = new Run(state, config)
  return run.snapshot(run.push(chunk))
})

/** Flushes the last record at the end of the input.
 *
 * @category programs
 */
export const end: {
  /**
   * Data-last. Flushing a final record without a newline.
   *
   * **Example** (Flushing a final record without a newline)
   *
   * ```ts
   * import * as Machine from "./machine.ts"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   *
   * const config = Machine.MachineConfig.make({ ...CsvReadOptions.default, delimiter: "," })
   * const pending = Machine.push(Machine.MachineState.initial, "bolt,4", config).state
   *
   * Machine.end(config)(pending).records.length // => 1
   * ```
   */
  (config: MachineConfig): (state: MachineState) => Step
  /**
   * Data-first. Preserving both cells at end of input.
   *
   * **Example** (Preserving both cells at end of input)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as Machine from "./machine.ts"
   * import { CsvReadOptions } from "@beep/csv/CsvOptions"
   *
   * const config = Machine.MachineConfig.make({ ...CsvReadOptions.default, delimiter: "," })
   * const pending = Machine.push(Machine.MachineState.initial, "bolt,4", config).state
   *
   * const step = Machine.end(pending, config)
   * A.map(step.records, Machine.RawRecord.textCells) // => [["bolt", "4"]]
   * ```
   */
  (state: MachineState, config: MachineConfig): Step
} = dual(2, (state: MachineState, config: MachineConfig): Step => {
  const run = new Run(state, config)
  run.end()
  return run.snapshot(MutableList.takeAll(run.emissions))
})
