/**
 * Synchronous JSON line parsing with UTF-8 byte offsets.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, flow, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"
import * as Utf8 from "@beep/text/Utf8"
import { thunk0 } from "@beep/utils/thunk"

import { MalformedLine } from "./JsonlError.schema.ts"
import { LineSlice } from "./LineSlice.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A line that parsed as JSON, paired with the slice it came from.
 *
 * **Details**
 *
 * `value` is deliberately `unknown`: this layer knows JSON, not envelopes.
 * Validating `event`, `at`, `scope` and the registered payload schema is the
 * envelope layer's job, and keeping the split means a malformed *envelope* and
 * a malformed *line* stay distinguishable failures.
 *
 * **Example** (Inspect a parsed value and its source)
 * ```ts
 * import { pipe } from "effect/Function";
 * import { Line } from "@beep/jsonl/Line";
 * import * as A from "effect/Array";
 * import * as O from "effect/Option";
 * import * as Result from "effect/Result";
 * const result = pipe(Line.split('42'), A.head, O.map(Line.parseResult));
 * O.isSome(result) && Result.isSuccess(result.value) && result.value.success.value // => 42
 * ```
 *
 * @see {@link ParsedLine.Encoded} for the `line` and `value` fields
 * @see {@link LineSlice} for the source line before JSON parsing
 * @category models
 */
export class ParsedLine extends S.Opaque<ParsedLine, { readonly brand: unique symbol }>()(
  S.Struct({
    /** Where this line lives in the source. */
    line: LineSlice.pipe(
      S.annotateKey({
        description: "Where this line lives in the source."
      })
    ),
    /** The parsed JSON value — any JSON value, not necessarily an object. */
    value: S.Unknown.pipe(
      S.annotateKey({
        description: "The parsed JSON value — any JSON value, not necessarily an object."
      })
    )
  }).pipe(
    $I.annotate("ParsedLine", {
      description: "A line that parsed as JSON, paired with the slice it came from.",
      documentation:
        "`value` is deliberately `unknown`: this layer knows JSON, not envelopes.\nValidating `event`, `at`, `scope` and the registered payload schema is the\nenvelope layer's job, and keeping the split means a malformed *envelope* and\na malformed *line* stay distinguishable failures."
    })
  )
) {}
export declare namespace ParsedLine {
  /**
   * `ParsedLine` as it is encoded.
   *
   * @see {@link ParsedLine} for the schema that checks the `line` and `value` fields
   * @category models
   */
  export interface Encoded {
    readonly line: {
      readonly offset: number
      readonly end: number
      readonly length: number
      readonly text: string
      readonly terminated: boolean
    }
    readonly value: unknown
  }
}

const isBlank = (line: LineSlice): boolean => /^\s*$/u.test(line.text)

/**
 * Splitting, parsing and corrupt-tail walk-back over JSONL text.
 *
 * **Details**
 *
 * Every operation is total and synchronous: it returns a value for every
 * input, including empty text, torn tails, and text that is not JSONL at all.
 * Nothing here throws — a `JSON.parse` failure becomes a {@link MalformedLine}
 * in the returned `Result`, because a journal is untrusted input and untrusted
 * input fails typed.
 *
 * **Example** (Recover the last valid JSON value)
 * ```ts
 * import { Line } from "@beep/jsonl/Line";
 * import * as O from "effect/Option";
 * Line.byteLength("😀") // => 4
 * Line.lastValid('42\n{').pipe(O.map((line) => line.value)) // => O.some(42)
 * ```
 *
 * @category converting
 */
export const Line = {
  /**
   * Tests whether a source line contains only whitespace, shared by JSON and envelope readers.
   *
   * **Example** (Recognize a blank candidate)
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * Line.isBlank(O.getOrThrow(A.head(Line.split(" \t\n")))) // => true
   * ```
   * @category predicates
   */
  isBlank,
  /**
   * The UTF-8 byte length of a string.
   *
   * **Details**
   *
   * Exposed because callers doing their own offset arithmetic must measure
   * the same way this module does. `String.length` is a different number for
   * any non-ASCII line.
   *
   * An unpaired surrogate counts as the 3 bytes of U+FFFD, matching what a
   * UTF-8 write actually emits. The offsets therefore stay true to the file
   * even though the character itself cannot survive the round trip — text
   * read back from a UTF-8 journal never contains one.
   *
   * **Example** (Measure encoded bytes)
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   *
   * Line.byteLength("\u{1F600}") // => 4
   * ```
   *
   * @category getters
   */
  byteLength: Utf8.byteLength,

  /**
   * Split text into candidate lines with byte-exact offsets.
   *
   * **Details**
   *
   * Lines are separated by `\n`; a `\r` immediately preceding it is treated as
   * part of the terminator, so CRLF journals split identically to LF ones. A
   * bare `\r` is ordinary content, because only `\n` terminates.
   *
   * A trailing terminator does **not** produce a phantom empty final line, so
   * a well-formed journal yields exactly as many slices as it has entries.
   * Interior blank lines *are* returned — they are real bytes at real offsets,
   * and hiding them would make the offsets lie.
   *
   * Only the final slice can have `terminated: false`.
   *
   * **Example** (Track CRLF byte boundaries)
   *
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   * const slices = Line.split("42\r\ntrue\n");
   * slices[1]?.offset // => 4
   * ```
   *
   * @category converting
   */
  split(text: string): ReadonlyArray<LineSlice> {
    if (Str.isEmpty(text)) return A.empty()
    const parts = Str.split(text, "\n")
    const terminatedCount = A.length(parts) - 1
    const candidates = Str.endsWith("\n")(text) ? A.dropRight(parts, 1) : parts
    return A.mapAccum(candidates, 0, (offset, raw, index) => {
      const terminated = index < terminatedCount
      const hadCarriageReturn = terminated && Str.endsWith("\r")(raw)
      const content = hadCarriageReturn ? Str.slice(0, -1)(raw) : raw
      const length = Utf8.byteLength(content)
      const end = offset + length + (terminated ? (hadCarriageReturn ? 2 : 1) : 0)
      return [
        end,
        LineSlice.make({
          offset,
          end,
          length,
          text: content,
          terminated
        })
      ]
    })[1]
  },

  /**
   * The byte offset up to which this text has been fully consumed.
   *
   * **Details**
   *
   * This is the offset past the last **terminated** line. An unterminated
   * final line is left unconsumed on purpose: it may be a writer caught
   * mid-append, and re-reading from this offset once the file grows sees the
   * completed line rather than gluing a stale fragment to fresh bytes.
   *
   * **Example** (Resume before an incomplete tail)
   *
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   * Line.consumedOffset("42\n{") // => 3
   * ```
   *
   * @category getters
   */
  consumedOffset(text: string): number {
    return pipe(
      Line.split(text),
      A.last,
      O.match({ onNone: thunk0, onSome: (last) => (last.terminated ? last.end : last.offset) })
    )
  },

  /**
   * The text of every non-empty record, split on `\n` with every other byte kept.
   *
   * **Details**
   *
   * Unlike {@link Line.split}, a `\r` before the terminator stays in the
   * record and no offsets are computed. A journal that rewrites the records it
   * read, or compares them as strings, therefore round-trips the file byte for
   * byte. Whitespace-only lines are kept so a reader that counts undecodable
   * records still counts them; only empty lines are dropped.
   *
   * **Example** (Read the records of a journal)
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   *
   * Line.records('{"n":1}\n\n {"n":2}\r\n{') // => ['{"n":1}', ' {"n":2}\r', "{"]
   * ```
   *
   * @category converting
   */
  records: (text: string): ReadonlyArray<string> => A.filter(Str.split(text, "\n"), Str.isNonEmpty),

  /**
   * Frame records as journal text: each record followed by `\n`.
   *
   * **Details**
   *
   * No records frame to the empty string, so appending the result never adds a
   * blank line.
   *
   * **Example** (Frame two records)
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   *
   * Line.frame(['{"n":1}', '{"n":2}']) // => '{"n":1}\n{"n":2}\n'
   * ```
   *
   * @category converting
   */
  frame: (records: ReadonlyArray<string>): string => A.join(A.map(records, Str.concat("\n")), ""),

  /**
   * Frame records behind a leading `\n` that ends any torn tail.
   *
   * **Details**
   *
   * A writer that may append after a crashed writer's unterminated record
   * starts with a line break, so its first record never joins the fragment.
   * The cost is one empty line per append when the tail was whole, which
   * {@link Line.records} drops on read. Use {@link Line.frameAppend} when the
   * current text is at hand and the empty line should be avoided.
   *
   * **Example** (Append behind a break)
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   *
   * Line.frameAfterBreak(['{"n":1}']) // => '\n{"n":1}\n'
   * ```
   *
   * @category converting
   */
  frameAfterBreak: (records: ReadonlyArray<string>): string =>
    A.isReadonlyArrayEmpty(records) ? Str.empty : `\n${Line.frame(records)}`,

  /**
   * Frame records to append after `existing`, ending an unterminated tail first.
   *
   * **Details**
   *
   * A leading `\n` is added only when `existing` is non-empty and does not end
   * in one, so the appended records always start on their own line and a whole
   * file gains no blank line.
   *
   * **Example** (Close an unterminated tail before appending)
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   *
   * Line.frameAppend('{"n":1}', ['{"n":2}']) // => '\n{"n":2}\n'
   * ```
   *
   * @category converting
   */
  frameAppend: dual<
    (records: ReadonlyArray<string>) => (existing: string) => string,
    (existing: string, records: ReadonlyArray<string>) => string
  >(2, (existing: string, records: ReadonlyArray<string>): string =>
    A.isReadonlyArrayEmpty(records)
      ? Str.empty
      : Str.isEmpty(existing) || Str.endsWith("\n")(existing)
        ? Line.frame(records)
        : `\n${Line.frame(records)}`
  ),

  /**
   * Parse one candidate line's JSON.
   *
   * **Details**
   *
   * Any JSON value succeeds — objects, arrays and scalars alike. This layer
   * does not know what an envelope is.
   *
   * **Example** (Parse one candidate line)
   *
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as O from "effect/Option";
   * import * as Result from "effect/Result";
   * const line = O.getOrThrow(A.head(Line.split("42")));
   * Result.map(Line.parseResult(line), (parsed) => parsed.value) // => Result.succeed(42)
   * ```
   *
   * @category converting
   */
  parseResult(line: LineSlice): Result.Result<ParsedLine, MalformedLine> {
    return UnknownValue.FromJson.decodeUnknownResult(line.text).pipe(
      Result.map((value) => ParsedLine.make({ line, value })),
      Result.mapError(() => MalformedLine.make({ line }))
    )
  },

  /**
   * Parse every non-blank line, reporting failures rather than dropping them.
   *
   * **Details**
   *
   * There is deliberately no "valid lines only" variant. A hole in the middle
   * of a journal is information — it means a line was written that no reader
   * can interpret — and whether that is tolerable is the caller's decision,
   * not this module's. Filter the `Result`s yourself and the choice stays
   * visible at the call site.
   *
   * Whitespace-only lines are skipped rather than reported: they carry no
   * information to lose, and reporting them would make a hand-edited journal
   * look corrupt.
   *
   * **Example** (Retain malformed interior lines)
   *
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   * import * as A from "effect/Array";
   * import * as Result from "effect/Result";
   * A.map(Line.parseAll("42\nbad\ntrue\n"), Result.isSuccess) // => [true, false, true]
   * ```
   *
   * @category converting
   */
  parseAll(text: string): ReadonlyArray<Result.Result<ParsedLine, MalformedLine>> {
    return pipe(Line.split(text), A.filter(P.not(isBlank)), A.map(Line.parseResult))
  },

  /**
   * Walk back from the end to the last line that parses.
   *
   * **Details**
   *
   * This is the whole read path for a snapshot-style journal, where the
   * current state *is* the last valid line: a session killed mid-append leaves
   * a partial final line, and the walk-back steps over it — and over any
   * number of malformed or blank trailing lines — to the last line that means
   * something.
   *
   * Parsing stops at the first success, so the cost is proportional to the
   * damage at the tail rather than to the age of the file.
   *
   * **A torn tail is only detectable when its fragment fails to parse.**
   * Every strict prefix of a JSON *object* is invalid JSON, so a truncated
   * `{"event":"unlinked"}` is always caught. A truncated *scalar* is not:
   * `42` cut mid-write leaves `4`, which parses cleanly as a different value.
   * The JSON layer cannot close that hole — the envelope layer can, because
   * `4` is not an envelope, which is one more reason the envelope is the
   * package's contract rather than an option. Check `LineSlice.terminated` on
   * the result when it matters.
   *
   * **Example** (Recover from a torn object tail)
   *
   * ```ts
   * import { Line } from "@beep/jsonl/Line";
   * import * as O from "effect/Option";
   * Line.lastValid("42\n{").pipe(O.map((parsed) => parsed.value)) // => O.some(42)
   * ```
   *
   * @category converting
   */
  lastValid: (text: string): O.Option<ParsedLine> =>
    pipe(
      Line.split(text),
      A.findLast(flow(O.liftPredicate(P.not(isBlank)), O.flatMap(flow(Line.parseResult, Result.getSuccess))))
    )
}

export type Line = typeof Line
