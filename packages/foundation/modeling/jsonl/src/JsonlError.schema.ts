/**
 * Recoverable failures for JSONL decoding, encoding and journal lifecycles.
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ByteCount, LineSlice } from "./LineSlice.schema.ts"
import { $I } from "./internal/identity.ts"

const encodeStringTotally = S.encodeResult(S.fromJsonString(S.String))
const quote = (value: string): string =>
  encodeStringTotally(value).pipe(
    Result.mapError(() => value),
    Result.merge
  )

const issueTreesEqualOnlyByIdentity: {
  (that: S.SchemaError): (self: S.SchemaError) => boolean
  (self: S.SchemaError, that: S.SchemaError): boolean
} = dual(2, (self: S.SchemaError, that: S.SchemaError): boolean => self === that)

const SchemaErrorFromSelf = S.declare(S.isSchemaError).pipe(
  S.overrideToEquivalence(() => issueTreesEqualOnlyByIdentity),
  $I.annotate("SchemaErrorFromSelf", {
    description: "`S.SchemaError` as a schema of itself.",
    documentation:
      "A schema issue tree is a live object graph, not something with a wire form,\nso it is declared by its type guard rather than given an encoding. That is\nwhat lets {@link InvalidData} be an ordinary schema-backed tagged error while\nstill carrying the failure **structurally** — `error.issue` keeps its paths\nand expected types — instead of flattening it to a string at the boundary."
  })
)

/**
 * A textual line that is not valid JSON.
 *
 * **Details**
 *
 * A terminated malformed line is a permanent hole in history and fails through
 * this typed channel when read. An incomplete suffix is withheld during live
 * replay so its original writer can finish it. Local append reports
 * {@link JournalUnterminated} for every physical unterminated suffix until its
 * original writer completes it or an explicit recovery operation repairs it.
 *
 * **Example** (Construct a MalformedLine failure)
 * ```ts
 * import { LineSlice } from "@beep/jsonl/LineSlice";
 * const line = LineSlice.make({ offset: 0, end: 1, length: 1, text: "{", terminated: false });
 * import { MalformedLine } from "@beep/jsonl/JsonlError";
 * MalformedLine.make({ line }).message // => "JSONL unterminated final line at byte offset 0"
 * ```
 *
 * @see {@link MalformedLine.Encoded} for the `_tag` and `line` fields
 * @category errors
 */
export class MalformedLine extends S.TaggedError<MalformedLine, { readonly brand: unique symbol }>(
  $I.id("MalformedLine")
)(
  "MalformedLine",
  {
    /** The offending line, with its byte offsets into the source. */
    line: LineSlice.pipe(
      S.annotateKey({
        description: "The offending line, with its byte offsets into the source."
      })
    )
  },
  {
    description: "A textual line that is not valid JSON.",
    documentation:
      "Terminated malformed records fail through this typed channel. Incomplete suffixes are withheld during live replay. Local append reports JournalUnterminated for every physical unterminated suffix until its original writer completes it or an explicit recovery operation repairs it."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the malformed-line message)
   * ```ts
   * import { LineSlice } from "@beep/jsonl/LineSlice";
   * const line = LineSlice.make({ offset: 0, end: 1, length: 1, text: "{", terminated: false });
   * import { MalformedLine } from "@beep/jsonl/JsonlError";
   * MalformedLine.make({ line }).message // => "JSONL unterminated final line at byte offset 0"
   * ```
   *
   * @category formatting
   */
  override readonly message = `JSONL ${this.line.terminated ? "malformed line" : "unterminated final line"} at byte offset ${this.line.offset}`
}
export declare namespace MalformedLine {
  /**
   * `MalformedLine` as it is encoded.
   *
   * @see {@link MalformedLine} for the schema that checks the `_tag` and `line` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "MalformedLine"
    readonly line: {
      readonly offset: number
      readonly end: number
      readonly length: number
      readonly text: string
      readonly terminated: boolean
    }
  }
}

/**
 * A line whose `event` tag is not in the registry.
 *
 * **Details**
 *
 * Typed rather than a defect on purpose: a journal written by an older or newer
 * version of the same application is hostile input in the technical sense, and
 * a reader that crashed on an unrecognized tag would be unable to skip forward
 * past one. The known tags travel with the error so a caller can report the
 * mismatch without reaching back for the registry.
 *
 * **Example** (Report an unknown event tag)
 * ```ts
 * import { LineSlice } from "@beep/jsonl/LineSlice";
 * const line = LineSlice.make({ offset: 0, end: 1, length: 1, text: "{", terminated: false });
 * import { UnknownEvent } from "@beep/jsonl/JsonlError";
 * const error = UnknownEvent.make({ line, event: "foreign", known: ["started"] });
 * error.known // => ["started"]
 * ```
 *
 * @see {@link UnknownEvent.Encoded} for fields such as `_tag` and `line`
 * @category errors
 */
export class UnknownEvent extends S.TaggedError<UnknownEvent, { readonly brand: unique symbol }>($I.id("UnknownEvent"))(
  "UnknownEvent",
  {
    /** The offending line, with its byte offsets into the source. */
    line: LineSlice.pipe(
      S.annotateKey({
        description: "The offending line, with its byte offsets into the source."
      })
    ),
    /** The unrecognized tag as it appeared on the envelope. */
    event: S.String.pipe(
      S.annotateKey({
        description: "The unrecognized tag as it appeared on the envelope."
      })
    ),
    /** The tags this journal's registry does define. */
    known: S.String.pipe(
      S.Array,
      S.annotateKey({
        description: "The tags this journal's registry does define."
      })
    )
  },
  {
    description: "A line whose `event` tag is not in the registry.",
    documentation:
      "Typed rather than a defect on purpose: a journal written by an older or newer\nversion of the same application is hostile input in the technical sense, and\na reader that crashed on an unrecognized tag would be unable to skip forward\npast one. The known tags travel with the error so a caller can report the\nmismatch without reaching back for the registry."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the unknown-event message)
   * ```ts
   * import { LineSlice } from "@beep/jsonl/LineSlice";
   * const line = LineSlice.make({ offset: 0, end: 1, length: 1, text: "{", terminated: false });
   * import { UnknownEvent } from "@beep/jsonl/JsonlError";
   * const error = UnknownEvent.make({ line, event: "foreign", known: ["started"] });
   * error.message // => 'unknown JSONL event "foreign" at byte offset 0'
   * ```
   *
   * @category formatting
   */
  override readonly message = `unknown JSONL event ${quote(this.event)} at byte offset ${this.line.offset}`

  static readonly decodeUnknownResult = S.decodeUnknownResult(this)
  static readonly encodeResult = S.encodeResult(this)
}
export declare namespace UnknownEvent {
  /**
   * `UnknownEvent` as it is encoded.
   *
   * @see {@link UnknownEvent} for the schema that checks fields such as `_tag` and `line`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnknownEvent"
    readonly line: {
      readonly offset: number
      readonly end: number
      readonly length: number
      readonly text: string
      readonly terminated: boolean
    }
    readonly event: string
    readonly known: ReadonlyArray<string>
  }
}

/**
 * A line whose envelope or payload failed schema validation.
 *
 * **Details**
 *
 * Covers both stages of the two-stage decode, distinguished by `event`: the
 * frame itself (`O.none()` — the line is JSON but not an envelope) and a
 * registered payload (`O.some(tag)` — the envelope is well-formed but its
 * `data` does not match the schema registered for that tag).
 *
 * The `SchemaError` is carried **whole**, so `error.issue` is the full issue
 * tree with its paths and expected types intact. The message is initialized
 * eagerly after those schema fields and formats the retained issue tree.
 *
 * **Example** (Inspect invalid payload details)
 * ```ts
 * import { pipe } from "effect/Function"
 * import { Envelope } from "@beep/jsonl/Envelope";
 * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
 * import { Line } from "@beep/jsonl/Line";
 * import * as A from "effect/Array";
 * import * as O from "effect/Option";
 * import * as Result from "effect/Result";
 * import * as S from "effect/Schema";
 * const events = [JsonlEvent.make("started", { data: S.String })];
 * const failure = pipe(Line.split('42'), A.head, O.map(Envelope.decodeResult(events)));
 * O.isSome(failure) && Result.isFailure(failure.value) && failure.value.failure._tag // => "InvalidData"
 * ```
 *
 * @see {@link InvalidData.Encoded} for fields such as `_tag` and `line`
 * @category errors
 */
export class InvalidData extends S.TaggedError<InvalidData, { readonly brand: unique symbol }>($I.id("InvalidData"))(
  "InvalidData",
  {
    /** The offending line, with its byte offsets into the source. */
    line: LineSlice.pipe(
      S.annotateKey({
        description: "The offending line, with its byte offsets into the source."
      })
    ),
    /**
     * The event tag whose payload schema rejected the data, or `none` when it
     * was the envelope frame itself that failed.
     */
    event: S.String.pipe(
      S.Option,
      S.annotateKey({
        description:
          "The event tag whose payload schema rejected the data, or `none` when it was the envelope frame itself that failed."
      })
    ),
    /** The schema failure, carried structurally — `issue` is the full tree. */
    error: SchemaErrorFromSelf.pipe(
      S.annotateKey({
        description: "The schema failure, carried structurally — `issue` is the full tree."
      })
    )
  },
  {
    description: "A line whose envelope or payload failed schema validation.",
    documentation:
      "Covers both stages of the two-stage decode, distinguished by `event`: the\nframe itself (`O.none()` — the line is JSON but not an envelope) and a\nregistered payload (`O.some(tag)` — the envelope is well-formed but its\n`data` does not match the schema registered for that tag).\nThe `SchemaError` is carried **whole**, so `error.issue` is the full issue\ntree with its paths and expected types intact. The message initializes eagerly\nafter those fields and formats the retained issue tree."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the invalid-payload message)
   * ```ts
   * import { pipe } from "effect/Function";
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * import * as Result from "effect/Result";
   * import * as S from "effect/Schema";
   * import * as Str from "effect/String";
   * const events = [JsonlEvent.make("started", { data: S.String })];
   * const failure = pipe(Line.split('42'), A.head, O.map(Envelope.decodeResult(events)));
   * O.isSome(failure) && Result.isFailure(failure.value) && pipe(failure.value.failure.message, Str.startsWith("invalid JSONL envelope at byte offset 0:")) // => true
   * ```
   *
   * @category formatting
   */
  override readonly message = `invalid JSONL ${O.match(this.event, { onNone: () => "envelope", onSome: (event) => `payload for event ${quote(event)}` })} at byte offset ${this.line.offset}: ${this.error.message}`

  static readonly decodeUnknownResult = S.decodeUnknownResult(this)
  static readonly encodeResult = S.encodeResult(this)
  static readonly is = S.is(this)
}
export declare namespace InvalidData {
  /**
   * `InvalidData` as it is encoded.
   *
   * @see {@link InvalidData} for the schema that checks fields such as `_tag` and `line`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidData"
    readonly line: {
      readonly offset: number
      readonly end: number
      readonly length: number
      readonly text: string
      readonly terminated: boolean
    }
    readonly event: O.Option<string>
    readonly error: S.SchemaError
  }
}

/**
 * An append operation was refused because the journal is terminal at the given event.
 *
 * **Details**
 *
 * A journal whose tail is terminal is quiescent: it is finished, and appending
 * to it would silently resurrect a closed loop. Reopening is legal but must be
 * declared, which is what `reopen` marks.
 *
 * **Example** (Construct a TerminalViolation failure)
 * ```ts
 * import { TerminalViolation } from "@beep/jsonl/JsonlError";
 * const error = TerminalViolation.make({ event: "updated", terminal: "closed" });
 * error.terminal // => "closed"
 * ```
 *
 * @see {@link TerminalViolation.Encoded} for fields such as `_tag` and `event`
 * @category errors
 */
export class TerminalViolation extends S.TaggedError<TerminalViolation, { readonly brand: unique symbol }>(
  $I.id("TerminalViolation")
)(
  "TerminalViolation",
  {
    /** The tag of the event whose append was refused. */
    event: S.String.pipe(
      S.annotateKey({
        description: "The tag of the event whose append was refused."
      })
    ),
    /** The terminal event currently at the tail of the journal. */
    terminal: S.String.pipe(
      S.annotateKey({
        description: "The terminal event currently at the tail of the journal."
      })
    )
  },
  {
    description: "An append operation was refused because the journal is terminal at the given event."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the terminal-journal message)
   * ```ts
   * import { TerminalViolation } from "@beep/jsonl/JsonlError";
   * const error = TerminalViolation.make({ event: "updated", terminal: "closed" });
   * error.message // => 'cannot append "updated": the journal is terminal at "closed"'
   * ```
   *
   * @category formatting
   */
  override readonly message = `cannot append ${quote(this.event)}: the journal is terminal at ${quote(this.terminal)}`
}
export declare namespace TerminalViolation {
  /**
   * `TerminalViolation` as it is encoded.
   *
   * @see {@link TerminalViolation} for the schema that checks fields such as `_tag` and `event`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TerminalViolation"
    readonly event: string
    readonly terminal: string
  }
}

/**
 * A journal path was queried but does not exist yet.
 *
 * **Details**
 *
 * A missing journal is a **legal state** — building the layer over a path that
 * does not exist yet succeeds, and the watcher activates once the file appears.
 * What is not legal is materializing it implicitly: `append`, `query` and
 * `latest` fail with this rather than creating the file, so a typo in a path
 * cannot quietly produce a second, empty journal that looks like a working
 * system with no history. Creation is always explicit, via `create`.
 *
 * **Example** (Construct a JournalNotFound failure)
 * ```ts
 * import { JournalNotFound } from "@beep/jsonl/JsonlError";
 * JournalNotFound.make({ path: "events.jsonl" }).path // => "events.jsonl"
 * ```
 *
 * @see {@link JournalNotFound.Encoded} for the `_tag` and `path` fields
 * @category errors
 */
export class JournalNotFound extends S.TaggedError<JournalNotFound, { readonly brand: unique symbol }>(
  $I.id("JournalNotFound")
)(
  "JournalNotFound",
  {
    /** The path that does not exist. */
    path: S.String.pipe(
      S.annotateKey({
        description: "The path that does not exist."
      })
    )
  },
  {
    description: "A journal path was queried but does not exist yet."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the missing-journal message)
   * ```ts
   * import { JournalNotFound } from "@beep/jsonl/JsonlError";
   * JournalNotFound.make({ path: "events.jsonl" }).message // => "journal not found: events.jsonl"
   * ```
   *
   * @category formatting
   */
  override readonly message = `journal not found: ${this.path}`
}
export declare namespace JournalNotFound {
  /**
   * `JournalNotFound` as it is encoded.
   *
   * @see {@link JournalNotFound} for the schema that checks the `_tag` and `path` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JournalNotFound"
    readonly path: string
  }
}

/**
 * A payload that validated against its schema but cannot be serialized to JSON.
 *
 * **Details**
 *
 * A payload codec can accept values that JSON cannot represent, such as a
 * bigint or a reference cycle. Encoding through the JSON schema catches that
 * separate failure and carries its SchemaError under cause.
 *
 * Fix InvalidData by satisfying the registered codec; fix UnserializableData
 * by choosing a representation that the JSON format can carry.
 *
 * **Example** (Report a nonserializable payload)
 * ```ts
 * import { Envelope } from "@beep/jsonl/Envelope";
 * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
 * import * as DateTime from "effect/DateTime";
 * import * as Result from "effect/Result";
 * import * as S from "effect/Schema";
 * const events = [JsonlEvent.make("snapshot", { data: S.Unknown })];
 * const result = Envelope.encodeResult({ at: DateTime.makeUnsafe(0), event: "snapshot", data: 1n }, events);
 * Result.isFailure(result) && result.failure._tag // => "UnserializableData"
 * ```
 *
 * @see {@link UnserializableData.Encoded} for fields such as `_tag` and `event`
 * @see {@link InvalidData} for the separate error for data that fails validation
 * @category errors
 */
export class UnserializableData extends S.TaggedError<UnserializableData, { readonly brand: unique symbol }>(
  $I.id("UnserializableData")
)(
  "UnserializableData",
  {
    /** The event tag whose payload could not be serialized. */
    event: S.String.pipe(
      S.annotateKey({
        description: "The event tag whose payload could not be serialized."
      })
    ),
    /** The JSON codec failure, carried structurally. */
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({
        description: "The JSON codec failure, carried structurally."
      })
    )
  },
  {
    description: "A payload that validated against its schema but cannot be serialized to JSON.",
    documentation:
      "The registered payload codec succeeded, but the JSON codec rejected its encoded representation. The structured codec failure is retained in cause."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the serialization message)
   * ```ts
   * import { Envelope } from "@beep/jsonl/Envelope";
   * import { JsonlEvent } from "@beep/jsonl/JsonlEvent";
   * import * as DateTime from "effect/DateTime";
   * import * as Result from "effect/Result";
   * import * as S from "effect/Schema";
   * import * as Str from "effect/String";
   * import { pipe } from "effect/Function";
   * const events = [JsonlEvent.make("snapshot", { data: S.Unknown })];
   * const result = Envelope.encodeResult({ at: DateTime.makeUnsafe(0), event: "snapshot", data: 1n }, events);
   * Result.isFailure(result) && pipe(result.failure.message, Str.startsWith('cannot serialize payload for event "snapshot":')) // => true
   * ```
   *
   * @category formatting
   */
  override readonly message = `cannot serialize payload for event ${quote(this.event)}: ${P.isError(this.cause) ? this.cause.message : "value is not JSON-serializable"}`
}
export declare namespace UnserializableData {
  /**
   * `UnserializableData` as it is encoded.
   *
   * @see {@link UnserializableData} for the schema that checks fields such as `_tag` and `event`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "UnserializableData"
    readonly event: string
    readonly cause: S.Json
  }
}

/**
 * An append refused because the journal's scope has closed.
 *
 * **Details**
 *
 * Its own tag rather than a flavour of {@link TerminalViolation}, because the
 * recoveries have nothing in common: a terminal journal is a *state* the
 * consumer can reason about and reopen from with a `reopen` event, while a
 * closed one is a *lifecycle* fact — this service is gone, and the only moves
 * are to build a new layer or stop.
 *
 * Refusal is deliberately a typed failure rather than a wait. A `Latch` would
 * suspend the late append with no failure channel, turning "the journal is
 * closing" into a hang; failing fast is what lets a caller react.
 *
 * **Example** (Construct a JournalClosed failure)
 * ```ts
 * import { JournalClosed } from "@beep/jsonl/JsonlError";
 * JournalClosed.make({ event: "updated" }).event // => "updated"
 * ```
 *
 * @see {@link JournalClosed.Encoded} for the `_tag` and `event` fields
 * @category errors
 */
export class JournalClosed extends S.TaggedError<JournalClosed, { readonly brand: unique symbol }>(
  $I.id("JournalClosed")
)(
  "JournalClosed",
  {
    /** The tag of the event whose append was refused. */
    event: S.String.pipe(
      S.annotateKey({
        description: "The tag of the event whose append was refused."
      })
    )
  },
  {
    description: "An append refused because the journal's scope has closed.",
    documentation:
      'Its own tag rather than a flavour of {@link TerminalViolation}, because the\nrecoveries have nothing in common: a terminal journal is a *state* the\nconsumer can reason about and reopen from with a `reopen` event, while a\nclosed one is a *lifecycle* fact — this service is gone, and the only moves\nare to build a new layer or stop.\nRefusal is deliberately a typed failure rather than a wait. A `Latch` would\nsuspend the late append with no failure channel, turning "the journal is\nclosing" into a hang; failing fast is what lets a caller react.'
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the closed-journal message)
   * ```ts
   * import { JournalClosed } from "@beep/jsonl/JsonlError";
   * JournalClosed.make({ event: "updated" }).message // => 'cannot append "updated": the journal is closed'
   * ```
   *
   * @category formatting
   */
  override readonly message = `cannot append ${quote(this.event)}: the journal is closed`
}
export declare namespace JournalClosed {
  /**
   * `JournalClosed` as it is encoded.
   *
   * @see {@link JournalClosed} for the schema that checks the `_tag` and `event` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JournalClosed"
    readonly event: string
  }
}

/**
 * The append-only contract breach requiring reader reconciliation.
 *
 * **Example** (Select a resync reason)
 * ```ts
 * import { JournalResyncReason } from "@beep/jsonl/JsonlError";
 * JournalResyncReason.Enum.Truncated // => "Truncated"
 * JournalResyncReason.is.Replaced("Replaced") // => true
 * ```
 * @see {@link JournalResyncReason.Encoded} for the input alternatives `"Truncated"` and `"Replaced"`
 * @category models
 */
export const JournalResyncReason = LiteralKit(["Truncated", "Replaced"]).pipe(
  $I.annotate("JournalResyncReason", {
    description: "The append-only contract breach requiring reader reconciliation."
  })
)

export type JournalResyncReason = typeof JournalResyncReason.Type
export declare namespace JournalResyncReason {
  /**
   * `JournalResyncReason` as it is encoded.
   *
   * @see {@link JournalResyncReason} for the schema that distinguishes the cases `"Truncated"` and `"Replaced"`
   * @category models
   */
  export type Encoded = "Truncated" | "Replaced"
}

/**
 * The journal file was truncated or replaced beneath a reader.
 *
 * **Details**
 *
 * The cooperative-writer contract is append-only: a journal only ever grows,
 * and every cursor this package hands out depends on that. When the file shrinks
 * below a tracked offset, or the path comes to name a different file entirely,
 * the contract has been broken by something outside the package and every
 * offset-derived belief is now meaningless.
 *
 * Surfaced rather than repaired, deliberately. Silently re-reading from zero
 * would paper over a real operational fault — a rotating log shipper, a
 * `>` where `>>` was meant — and leave projections quietly inconsistent with
 * the file. The recovery is the consumer's: discard cursor-derived state,
 * re-read, and tell somebody.
 *
 * One tag rather than two, though `reason` distinguishes the causes: truncation
 * and replacement have the **same** recovery, and a tag per cause would split
 * one recovery across two tags.
 *
 * Detection is as complete as the platform allows and no more. Truncation is
 * caught by size; replacement is caught by inode identity, which
 * `FileSystem.File.Info` exposes as an **`Option`** — on a platform that does
 * not report it, a replacement at equal or greater size is undetectable and
 * only truncation is caught.
 *
 * **Example** (Construct a JournalResync failure)
 * ```ts
 * import { JournalResync, JournalResyncReason } from "@beep/jsonl/JsonlError";
 * const error = JournalResync.make({ path: "events.jsonl", reason: JournalResyncReason.Enum.Truncated, expected: 100, actual: 0 });
 * error.reason // => "Truncated"
 * ```
 *
 * @see {@link JournalResync.Encoded} for fields such as `_tag` and `path`
 * @see {@link JournalResyncReason} for why the journal reader must resynchronize
 * @category errors
 */
export class JournalResync extends S.TaggedError<JournalResync, { readonly brand: unique symbol }>(
  $I.id("JournalResync")
)(
  "JournalResync",
  {
    /** The journal path whose file changed identity or shrank. */
    path: S.String.pipe(
      S.annotateKey({
        description: "The journal path whose file changed identity or shrank."
      })
    ),
    /** Which contract breach was detected. Diagnostic; the recovery is the same. */
    reason: JournalResyncReason.pipe(
      S.annotateKey({
        description: "Which contract breach was detected. Diagnostic; the recovery is the same."
      })
    ),
    /** The logical offset the reader had consumed to. */
    expected: ByteCount.pipe(
      S.annotateKey({
        description: "The logical offset the reader had consumed to."
      })
    ),
    /** The file's logical size when the breach was noticed. */
    actual: ByteCount.pipe(
      S.annotateKey({
        description: "The file's logical size when the breach was noticed."
      })
    )
  },
  {
    description: "The journal file was truncated or replaced beneath a reader.",
    documentation:
      "The cooperative-writer contract is append-only: a journal only ever grows,\nand every cursor this package hands out depends on that. When the file shrinks\nbelow a tracked offset, or the path comes to name a different file entirely,\nthe contract has been broken by something outside the package and every\noffset-derived belief is now meaningless.\nSurfaced rather than repaired, deliberately. Silently re-reading from zero\nwould paper over a real operational fault — a rotating log shipper, a\n`>` where `>>` was meant — and leave projections quietly inconsistent with\nthe file. The recovery is the consumer's: discard cursor-derived state,\nre-read, and tell somebody.\nOne tag rather than two, though `reason` distinguishes the causes: truncation\nand replacement have the **same** recovery, and a tag per cause would split\none recovery across two tags.\nDetection is as complete as the platform allows and no more. Truncation is\ncaught by size; replacement is caught by inode identity, which\n`FileSystem.File.Info` exposes as an **`Option`** — on a platform that does\nnot report it, a replacement at equal or greater size is undetectable and\nonly truncation is caught."
  }
) {
  /**
   * Human-readable context for this failure; structured fields retain its details.
   *
   * **Example** (Read the resync message)
   * ```ts
   * import { JournalResync, JournalResyncReason } from "@beep/jsonl/JsonlError";
   * const error = JournalResync.make({ path: "events.jsonl", reason: JournalResyncReason.Enum.Truncated, expected: 100, actual: 0 });
   * error.message // => "journal truncated beneath the reader at events.jsonl: consumed 100, file is now 0"
   * ```
   *
   * @category formatting
   */
  override readonly message = `journal ${this.reason === JournalResyncReason.Enum.Truncated ? "truncated" : "replaced"} beneath the reader at ${this.path}: consumed ${this.expected}, file is now ${this.actual}`
}
export declare namespace JournalResync {
  /**
   * `JournalResync` as it is encoded.
   *
   * @see {@link JournalResync} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JournalResync"
    readonly path: string
    readonly reason: "Truncated" | "Replaced"
    readonly expected: number
    readonly actual: number
  }
}

/**
 * Public journal configuration failed schema validation.
 *
 * **Example** (Inspect invalid configuration)
 * ```ts
 * import { InvalidJournalConfig } from "@beep/jsonl/JsonlError";
 * import * as O from "effect/Option";
 * import * as Result from "effect/Result";
 * import * as S from "effect/Schema";
 * const issue = S.decodeResult(S.Int)(1.5).pipe(Result.getFailure, O.getOrThrow);
 * InvalidJournalConfig.make({ error: issue })._tag // => "InvalidJournalConfig"
 * ```
 * @see {@link InvalidJournalConfig.Encoded} for the `_tag` and `error` fields
 * @category errors
 */
export class InvalidJournalConfig extends S.TaggedError<InvalidJournalConfig, { readonly brand: unique symbol }>(
  $I.id("InvalidJournalConfig")
)(
  "InvalidJournalConfig",
  {
    /** The schema issue tree explaining which public input fields failed validation. */
    error: SchemaErrorFromSelf.pipe(
      S.annotateKey({
        description: "The schema issue tree explaining which public input fields failed validation."
      })
    )
  },
  {
    description: "Public journal configuration failed schema validation."
  }
) {
  /**
   * Stable context; the schema issue tree remains available in `error`.
   *
   * **Example** (Read configuration failure context)
   * ```ts
   * import { InvalidJournalConfig } from "@beep/jsonl/JsonlError";
   * import * as O from "effect/Option";
   * import * as Result from "effect/Result";
   * import * as S from "effect/Schema";
   * const issue = S.decodeResult(S.Int)(1.5).pipe(Result.getFailure, O.getOrThrow);
   * InvalidJournalConfig.make({ error: issue }).message // => "invalid journal configuration"
   * ```
   * @category formatting
   */
  override readonly message = "invalid journal configuration"
}
export declare namespace InvalidJournalConfig {
  /**
   * `InvalidJournalConfig` as it is encoded.
   *
   * @see {@link InvalidJournalConfig} for the schema that checks the `_tag` and `error` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidJournalConfig"
    readonly error: S.SchemaError
  }
}

/**
 * Public journal selection options failed schema validation.
 *
 * **Example** (Inspect an invalid selection)
 * ```ts
 * import { InvalidSlice } from "@beep/jsonl/JsonlError";
 * import * as O from "effect/Option";
 * import * as Result from "effect/Result";
 * import * as S from "effect/Schema";
 * const issue = S.decodeResult(S.Int)(1.5).pipe(Result.getFailure, O.getOrThrow);
 * InvalidSlice.make({ error: issue })._tag // => "InvalidSlice"
 * ```
 * @see {@link InvalidSlice.Encoded} for the `_tag` and `error` fields
 * @category errors
 */
export class InvalidSlice extends S.TaggedError<InvalidSlice, { readonly brand: unique symbol }>($I.id("InvalidSlice"))(
  "InvalidSlice",
  {
    /** The schema issue tree explaining which public input fields failed validation. */
    error: SchemaErrorFromSelf.pipe(
      S.annotateKey({
        description: "The schema issue tree explaining which public input fields failed validation."
      })
    )
  },
  {
    description: "Public journal selection options failed schema validation."
  }
) {
  /**
   * Stable context; the schema issue tree remains available in `error`.
   *
   * **Example** (Read selection failure context)
   * ```ts
   * import { InvalidSlice } from "@beep/jsonl/JsonlError";
   * import * as O from "effect/Option";
   * import * as Result from "effect/Result";
   * import * as S from "effect/Schema";
   * const issue = S.decodeResult(S.Int)(1.5).pipe(Result.getFailure, O.getOrThrow);
   * InvalidSlice.make({ error: issue }).message // => "invalid journal selection"
   * ```
   * @category formatting
   */
  override readonly message = "invalid journal selection"

  static readonly is = S.is(this)
}
export declare namespace InvalidSlice {
  /**
   * `InvalidSlice` as it is encoded.
   *
   * @see {@link InvalidSlice} for the schema that checks the `_tag` and `error` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidSlice"
    readonly error: S.SchemaError
  }
}

/**
 * An append's placement cannot be established after unexpected file growth.
 *
 * **Details**
 *
 * Bytes may already be persisted. Reconcile the journal before choosing whether to
 * retry; an automatic retry can duplicate the record. No inferred successful cursor
 * is published for the conflicting write. Sizes are physical UTF-8 byte counts.
 *
 * **Example** (Describe ambiguous write placement)
 * ```ts
 * import { JournalWriteConflict } from "@beep/jsonl/JsonlError";
 * const error = JournalWriteConflict.make({ path: "events.jsonl", expected: 100, actual: 150 });
 * error._tag // => "JournalWriteConflict"
 * error.expected // => 100
 * ```
 * @see {@link JournalWriteConflict.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class JournalWriteConflict extends S.TaggedError<JournalWriteConflict, { readonly brand: unique symbol }>(
  $I.id("JournalWriteConflict")
)(
  "JournalWriteConflict",
  {
    /** The journal path whose append placement could not be established. */
    path: S.String.pipe(
      S.annotateKey({
        description: "The journal path whose append placement could not be established."
      })
    ),
    /** Expected physical UTF-8 file size after the append, including any BOM. */
    expected: ByteCount.pipe(
      S.annotateKey({
        description: "Expected physical UTF-8 file size after the append, including any BOM."
      })
    ),
    /** Observed physical UTF-8 file size after the append, including any BOM. */
    actual: ByteCount.pipe(
      S.annotateKey({
        description: "Observed physical UTF-8 file size after the append, including any BOM."
      })
    )
  },
  {
    description: "An append's placement cannot be established after unexpected file growth.",
    documentation:
      "Bytes may already be persisted. Reconcile the journal before deciding whether to retry; an automatic retry can duplicate the record. Sizes are physical UTF-8 byte counts."
  }
) {
  /**
   * Describe the ambiguous write without suggesting an automatic retry.
   *
   * **Example** (Read write conflict context)
   * ```ts
   * import { JournalWriteConflict } from "@beep/jsonl/JsonlError";
   * const error = JournalWriteConflict.make({ path: "events.jsonl", expected: 100, actual: 150 });
   * error.message // => "journal write placement conflict at events.jsonl: expected 100 bytes, found 150; reconcile before retrying"
   * ```
   * @category formatting
   */
  override readonly message = `journal write placement conflict at ${this.path}: expected ${this.expected} bytes, found ${this.actual}; reconcile before retrying`
}
export declare namespace JournalWriteConflict {
  /**
   * `JournalWriteConflict` as it is encoded.
   *
   * @see {@link JournalWriteConflict} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JournalWriteConflict"
    readonly path: string
    readonly expected: number
    readonly actual: number
  }
}

/**
 * A decoded journal byte range is not valid UTF-8.
 *
 * **Details**
 *
 * The offset is the physical start of the range supplied to the decoder,
 * including any file BOM. It is not the exact position of an offending byte.
 * Cursor accounting never substitutes replacement characters for malformed bytes.
 *
 * **Example** (Describe invalid byte encoding)
 * ```ts
 * import { InvalidUtf8 } from "@beep/jsonl/JsonlError";
 * const error = InvalidUtf8.make({ path: "events.jsonl", offset: 3, cause: new TypeError("invalid UTF-8") });
 * error.offset // => 3
 * error._tag // => "InvalidUtf8"
 * ```
 * @see {@link InvalidUtf8.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class InvalidUtf8 extends S.TaggedError<InvalidUtf8, { readonly brand: unique symbol }>($I.id("InvalidUtf8"))(
  "InvalidUtf8",
  {
    /** The journal path whose bytes could not be decoded. */
    path: S.String.pipe(S.annotateKey({ description: "The journal path whose bytes could not be decoded." })),
    /** Physical byte offset of the supplied decoded range, including any BOM. */
    offset: ByteCount.pipe(
      S.annotateKey({
        description:
          "Physical byte offset of the supplied decoded range, including any BOM; not the exact offending byte."
      })
    ),
    /** The decoder failure, retained without rendering raw journal bytes. */
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({
        description: "The decoder failure, retained without rendering raw journal bytes."
      })
    )
  },
  {
    description: "A decoded journal byte range is not valid UTF-8.",
    documentation:
      "The offset identifies the physical start of the supplied decoded range, not the exact offending byte."
  }
) {
  /**
   * Identify the range without exposing or normalizing its bytes.
   *
   * **Example** (Read invalid encoding context)
   * ```ts
   * import { InvalidUtf8 } from "@beep/jsonl/JsonlError";
   * InvalidUtf8.make({ path: "events.jsonl", offset: 3, cause: new TypeError("invalid UTF-8") }).message // => "invalid UTF-8 in journal events.jsonl at decoded range starting at physical byte 3"
   * ```
   * @category formatting
   */
  override readonly message = `invalid UTF-8 in journal ${this.path} at decoded range starting at physical byte ${this.offset}`

  static readonly is = S.is(this)
}
export declare namespace InvalidUtf8 {
  /**
   * `InvalidUtf8` as it is encoded.
   *
   * @see {@link InvalidUtf8} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidUtf8"
    readonly path: string
    readonly offset: number
    readonly cause: S.Json
  }
}

/**
 * An unterminated physical journal suffix blocks local append.
 *
 * **Details**
 *
 * The span uses logical post-BOM byte offsets and never decodes the suffix.
 * Its original writer must finish it, or an explicit recovery operation must
 * repair it, before another local append can form an independent record.
 *
 * **Example** (Describe an unfinished suffix)
 * ```ts
 * import { JournalUnterminated } from "@beep/jsonl/JsonlError";
 * const error = JournalUnterminated.make({ path: "events.jsonl", offset: 80, end: 83 });
 * error.offset // => 80
 * error.end // => 83
 * ```
 * @see {@link JournalUnterminated.Encoded} for fields such as `_tag` and `path`
 * @category errors
 */
export class JournalUnterminated extends S.TaggedError<JournalUnterminated, { readonly brand: unique symbol }>(
  $I.id("JournalUnterminated")
)(
  "JournalUnterminated",
  {
    /** The journal path containing an unfinished physical suffix. */
    path: S.String.pipe(
      S.annotateKey({
        description: "The journal path containing an unfinished physical suffix."
      })
    ),
    /** Logical post-BOM byte offset where the unfinished suffix begins. */
    offset: ByteCount.pipe(
      S.annotateKey({
        description: "Logical post-BOM byte offset where the unfinished suffix begins."
      })
    ),
    /** Logical post-BOM byte offset just past the unfinished suffix. */
    end: ByteCount.pipe(
      S.annotateKey({
        description: "Logical post-BOM byte offset just past the unfinished suffix."
      })
    )
  },
  {
    description: "An unterminated physical journal suffix blocks local append.",
    documentation:
      "The span uses logical post-BOM byte offsets without decoding the suffix. Its original writer must finish it or an explicit recovery operation must repair it before local append."
  }
) {
  /**
   * Identify the unfinished span and the required recovery.
   *
   * **Example** (Read unfinished-tail context)
   * ```ts
   * import { JournalUnterminated } from "@beep/jsonl/JsonlError";
   * JournalUnterminated.make({ path: "events.jsonl", offset: 80, end: 83 }).message // => "unterminated journal suffix at events.jsonl: logical bytes 80 to 83; complete or repair before appending"
   * ```
   * @category formatting
   */
  override readonly message = `unterminated journal suffix at ${this.path}: logical bytes ${this.offset} to ${this.end}; complete or repair before appending`
}
export declare namespace JournalUnterminated {
  /**
   * `JournalUnterminated` as it is encoded.
   *
   * @see {@link JournalUnterminated} for the schema that checks fields such as `_tag` and `path`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "JournalUnterminated"
    readonly path: string
    readonly offset: number
    readonly end: number
  }
}

/**
 * Recoverable JSONL format, payload and journal lifecycle failures.
 *
 * **Details**
 *
 * Core's `PlatformError` is deliberately **not** a member: IO failures pass
 * through untranslated rather than being wrapped in a taxonomy that would add
 * no recovery information.
 *
 * Platform errors pass through separately.
 *
 * **Example** (Recognize a journal domain failure)
 * ```ts
 * import { JsonlError, JournalClosed } from "@beep/jsonl/JsonlError";
 * const error = JournalClosed.make({ event: "updated" });
 * JsonlError.guards.JournalClosed(error) // => true
 * ```
 *
 * @see {@link JsonlError.Encoded} for the cases tagged `MalformedLine` and `UnknownEvent` among others
 * @category models
 */
export const JsonlError = S.Union([
  MalformedLine,
  UnknownEvent,
  InvalidData,
  UnserializableData,
  TerminalViolation,
  JournalClosed,
  JournalNotFound,
  JournalResync,
  InvalidJournalConfig,
  InvalidSlice,
  JournalWriteConflict,
  InvalidUtf8,
  JournalUnterminated
]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("JsonlError", { description: "Recoverable JSONL format, payload and journal lifecycle failures." })
)

export type JsonlError = typeof JsonlError.Type
export declare namespace JsonlError {
  /**
   * `JsonlError` as it is encoded.
   *
   * @see {@link JsonlError} for the schema that checks the cases tagged `MalformedLine` and `UnknownEvent` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "MalformedLine"
        readonly line: {
          readonly offset: number
          readonly end: number
          readonly length: number
          readonly text: string
          readonly terminated: boolean
        }
      }
    | {
        readonly _tag: "UnknownEvent"
        readonly line: {
          readonly offset: number
          readonly end: number
          readonly length: number
          readonly text: string
          readonly terminated: boolean
        }
        readonly event: string
        readonly known: ReadonlyArray<string>
      }
    | {
        readonly _tag: "InvalidData"
        readonly line: {
          readonly offset: number
          readonly end: number
          readonly length: number
          readonly text: string
          readonly terminated: boolean
        }
        readonly event: O.Option<string>
        readonly error: S.SchemaError
      }
    | { readonly _tag: "TerminalViolation"; readonly event: string; readonly terminal: string }
    | { readonly _tag: "JournalNotFound"; readonly path: string }
    | { readonly _tag: "UnserializableData"; readonly event: string; readonly cause: S.Json }
    | { readonly _tag: "JournalClosed"; readonly event: string }
    | {
        readonly _tag: "JournalResync"
        readonly path: string
        readonly reason: "Truncated" | "Replaced"
        readonly expected: number
        readonly actual: number
      }
    | { readonly _tag: "InvalidJournalConfig"; readonly error: S.SchemaError }
    | { readonly _tag: "InvalidSlice"; readonly error: S.SchemaError }
    | {
        readonly _tag: "JournalWriteConflict"
        readonly path: string
        readonly expected: number
        readonly actual: number
      }
    | { readonly _tag: "InvalidUtf8"; readonly path: string; readonly offset: number; readonly cause: S.Json }
    | { readonly _tag: "JournalUnterminated"; readonly path: string; readonly offset: number; readonly end: number }
}
