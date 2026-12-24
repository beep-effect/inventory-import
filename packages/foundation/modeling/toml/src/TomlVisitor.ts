/**
 * SAX-style event stream over the semantic walk: `TableStart`/
 * `ArrayTableStart`/`KeyValue` events ride `analyze`'s existing iterative pass
 * (no added recursion — analyze's own header/dotted-key navigation is already
 * iterative, and this module adds only a flat second pass plus a sort, never
 * a walk of its own). Comment events — standalone trivia comments and
 * expression trailing comments — are collected by that second pass over the
 * same `TomlExpression` array and merged with the semantic events by source
 * offset, so the merged sequence streams in document order.
 *
 * **Details**
 *
 * Offset semantics (pinned by the visitor's tests): a `Comment`
 * event's `offset` is the position of its `#` marker in the source text. For
 * a standalone trivia comment that is the `#` found inside the trivia's raw
 * slice; for a trailing comment it is located by searching forward from the
 * end of the value span (key-values) or the last key span (headers) — the
 * first position a `#` can legally appear, since nothing between there and
 * the comment marker can itself contain a `#` character.
 *
 * Cycle firewall: same materialization as `Toml.parse` — the engine
 * throws raw carriers (`RawTomlError`, `GuardExceeded`); this module builds
 * the typed `TomlParseError`, never letting a raw carrier escape as a defect.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import { TomlParseError } from "./Toml.ts"
import type { TomlArrayTableHeader, TomlTableHeader, TomlTrivia } from "./TomlNode.schema.ts"
import { TomlExpression, TomlKeyValue } from "./TomlNode.schema.ts"
import { $I } from "./internal/identity.ts"
import { parseExpressions } from "./internal/parser.ts"
import { scanComment, scanNewline, scanWhitespace } from "./internal/scanner.ts"
import { analyze } from "./internal/semantic.ts"

/**
 * Table, array-table, key-value and comment events emitted in TOML document order.
 *
 * **Details**
 *
 * `TableStart` fires once for the root with `path: []` before any other
 * event, then again for every `[table]` header. `ArrayTableStart` fires for
 * every `[[array]]` header with the 0-based element `index`. `KeyValue.path`
 * includes the final key. `Comment` covers both standalone (trivia) and
 * trailing comments: `offset` is the source position of the comment's `#`
 * marker, and `text` is the comment after the `#` with one leading space
 * removed. Build a case with `TomlVisitorEvent.cases.<Case>.make` and tell one
 * apart with `TomlVisitorEvent.guards.<Case>`.
 *
 * **Example** (Construct and recognize a comment event)
 *
 * ```ts
 * import { TomlVisitorEvent } from "@beep/toml/TomlVisitor"
 *
 * const event = TomlVisitorEvent.cases.Comment.make({ text: "note", offset: 0 })
 * TomlVisitorEvent.guards.Comment(event) // => true
 * ```
 *
 * @see {@link TomlVisitorEvent.Encoded} for the cases tagged `TableStart` and `ArrayTableStart` among others
 * @category models
 */
export const TomlVisitorEvent = S.TaggedUnion({
  TableStart: {
    path: S.Array(S.String).pipe(
      S.annotateKey({
        description: "Semantic table path, empty for the root table."
      })
    )
  },
  ArrayTableStart: {
    path: S.Array(S.String).pipe(S.annotateKey({ description: "Semantic path of the array of tables." })),
    index: S.Finite.pipe(
      S.annotateKey({
        description: "Zero-based index of the table element starting at this header."
      })
    )
  },
  KeyValue: {
    path: S.Array(S.String).pipe(S.annotateKey({ description: "Semantic key path including the final key." })),
    node: TomlKeyValue.pipe(
      S.annotateKey({
        description: "CST key-value expression carrying the original value and source spans."
      })
    )
  },
  Comment: {
    text: S.String.pipe(
      S.annotateKey({
        description: "Comment text after the hash marker with one leading space removed."
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Source position of the comment's hash marker in UTF-16 code units."
      })
    )
  }
}).pipe(
  $I.annotate("TomlVisitorEvent", {
    description: "Table, array-table, key-value and comment events emitted in TOML document order."
  })
)

export type TomlVisitorEvent = typeof TomlVisitorEvent.Type
export declare namespace TomlVisitorEvent {
  /**
   * `TomlVisitorEvent` as it is encoded.
   *
   * @see {@link TomlVisitorEvent} for the schema that checks the cases tagged `TableStart` and `ArrayTableStart` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "TableStart"; readonly path: ReadonlyArray<string> }
    | { readonly _tag: "ArrayTableStart"; readonly path: ReadonlyArray<string>; readonly index: number }
    | { readonly _tag: "KeyValue"; readonly path: ReadonlyArray<string>; readonly node: TomlKeyValue.Encoded }
    | { readonly _tag: "Comment"; readonly text: string; readonly offset: number }
}

const ROOT_TABLE_SORT_OFFSET_BEFORE_ANY_COMMENT = -1

interface PositionedEvent {
  readonly event: TomlVisitorEvent
  readonly offset: number
}

const stripOneLeadingCommentSpace = (raw: string): string => (Str.startsWith(" ")(raw) ? Str.slice(1)(raw) : raw)

const trailingCommentOffset: {
  (source: string, expression: TomlKeyValue | TomlTableHeader | TomlArrayTableHeader): number
  (expression: TomlKeyValue | TomlTableHeader | TomlArrayTableHeader): (source: string) => number
} = dual(2, (source: string, expression: TomlKeyValue | TomlTableHeader | TomlArrayTableHeader): number => {
  const start = TomlExpression.guards.TomlKeyValue(expression)
    ? expression.value.offset + expression.value.length
    : A.reduce(expression.keyPath, expression.offset, (_, key) => key.offset + key.length)
  return pipe(
    source,
    Str.slice(start),
    Str.indexOf("#"),
    O.match({ onNone: () => -1, onSome: (index) => start + index })
  )
})

const pastNewlineOrEof: {
  (text: string, i: number): number
  (i: number): (text: string) => number
} = dual(2, (text: string, i: number): number => (i < text.length ? scanNewline(text, i) : i))

const collectTriviaComments = (trivia: TomlTrivia): Array<PositionedEvent> => {
  const events: Array<PositionedEvent> = []
  const text = trivia.text
  let pos = 0
  while (pos < text.length) {
    const i = scanWhitespace(text, pos)
    if (!Str.startsWith("#", i)(text)) {
      pos = pastNewlineOrEof(text, i)
      continue
    }
    const scanned = scanComment(text, i)
    const offset = trivia.offset + i
    events.push({
      offset,
      event: TomlVisitorEvent.cases.Comment.make({ text: stripOneLeadingCommentSpace(scanned.value), offset })
    })
    pos = pastNewlineOrEof(text, scanned.end)
  }
  return events
}

const collectEvents = (text: string): Array<TomlVisitorEvent> => {
  const expressions = parseExpressions(text)
  const positioned: Array<PositionedEvent> = []

  analyze(expressions, {
    onTableStart: ({ path, header }) => {
      positioned.push({
        offset: O.match(header, {
          onNone: () => ROOT_TABLE_SORT_OFFSET_BEFORE_ANY_COMMENT,
          onSome: (table) => table.offset
        }),
        event: TomlVisitorEvent.cases.TableStart.make({ path })
      })
    },
    onArrayTableStart: ({ path, index, header }) => {
      positioned.push({ offset: header.offset, event: TomlVisitorEvent.cases.ArrayTableStart.make({ path, index }) })
    },
    onKeyValue: ({ path, node }) => {
      positioned.push({ offset: node.offset, event: TomlVisitorEvent.cases.KeyValue.make({ path, node }) })
    }
  })

  for (const expression of expressions) {
    if (TomlExpression.guards.TomlTrivia(expression)) {
      positioned.push(...collectTriviaComments(expression))
      continue
    }
    O.map(O.fromUndefinedOr(expression.comment), (comment) => {
      const offset = trailingCommentOffset(text, expression)
      positioned.push({ offset, event: TomlVisitorEvent.cases.Comment.make({ text: comment, offset }) })
    })
  }

  const sorted = A.sort(
    positioned,
    Order.mapInput(Order.Number, (event: PositionedEvent) => event.offset)
  )
  return A.map(sorted, (positionedEvent) => positionedEvent.event)
}

const collectEventsOrFail = (text: string): Effect.Effect<Array<TomlVisitorEvent>, TomlParseError> =>
  Effect.try({
    try: () => collectEvents(text),
    catch: (defect) => TomlParseError.fromDefect(text, defect)
  })

/**
 * Walks TOML text as a `Stream` of table, array-table, key-value and comment
 * events in document order, without building a value. Not instantiable.
 *
 * **Example** (Collect dotted key paths from TOML visitor events)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as Stream from "effect/Stream"
 * import { TomlVisitor, TomlVisitorEvent } from "@beep/toml/TomlVisitor"
 *
 * const keys = TomlVisitor.visit("[server]\nport = 1\n").pipe(
 *   Stream.filter(TomlVisitorEvent.guards.KeyValue),
 *   Stream.map((event) => A.join(event.path, ".")),
 *   Stream.runCollect
 * )
 * Effect.runSync(keys) // => ["server.port"]
 * ```
 *
 * @category services
 */
export abstract class TomlVisitor {
  /**
   * Creates a stream of TOML visitor events in document order.
   *
   * **Details**
   *
   * Fails the stream with {@link TomlParseError} on the first
   * lex/parse or semantic violation — never as an unhandled defect.
   *
   * **Gotchas**
   *
   * Construction is eager, not on-demand: the full text is parsed, walked by
   * `analyze` and sorted into document order up front, inside the `Effect`
   * `Stream.unwrap` runs to build the stream. Only enumeration of the
   * already-built event array is streamed — `Stream.take` still short-circuits
   * consumption, but it does not avoid the initial parse/analyze/sort pass.
   *
   * **Example** (Count root and key-value events)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Stream from "effect/Stream"
   * import { TomlVisitor } from "@beep/toml/TomlVisitor"
   *
   * const events = Stream.runCollect(TomlVisitor.visit("port = 1\n"))
   * Effect.runSync(events).length // => 2
   * ```
   *
   * @category converting
   */
  static visit(text: string): Stream.Stream<TomlVisitorEvent, TomlParseError> {
    return Stream.unwrap(collectEventsOrFail(text).pipe(Effect.map(Stream.fromIterable)))
  }
}
