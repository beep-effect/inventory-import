/**
 * SAX-style visitor: a demand-driven `Stream` of typed events over a JSONC
 * document, enabling early termination (`Stream.take`) without building an
 * AST.
 *
 * **Details**
 *
 * The event union is a `S.TaggedUnion`: serializable tagged values with
 * structural equality, consistent with the rest of the library. Malformed
 * input surfaces as `Error` events inside the union, so the stream stays
 * infallible at the type level. There is no collecting variant:
 * `Stream.filter` plus `Stream.runCollect` cover it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"

import type { JsoncParseOptions } from "./Jsonc.ts"
import { JsoncParseErrorCode } from "./Jsonc.ts"
import type { JsoncSegment } from "./JsoncNode.ts"
import { JsoncPath } from "./JsoncNode.ts"
import { $I } from "./internal/identity.ts"
import { MAX_NESTING_DEPTH } from "./internal/limits.ts"
import { scanErrorToCode } from "./internal/parser.ts"
import { SyntaxKind, createScanner } from "./internal/scanner.ts"
import type { SkipCursor } from "./internal/skip.ts"
import { skipBalancedValue } from "./internal/skip.ts"

const Span = { offset: S.Finite, length: S.Finite }

/**
 * One event of a JSONC document walk: structure, values, separators, comments or recovered errors.
 *
 * **Details**
 *
 * Every variant carries `offset` and `length`; `ObjectBegin`, `ArrayBegin`,
 * `ObjectProperty` and `LiteralValue` also carry `path` context, the location
 * being entered.
 *
 * - `ObjectBegin` / `ObjectEnd`: an object's `{` and `}`.
 * - `ObjectProperty`: an object key ahead of its value; `property` is the key.
 * - `ArrayBegin` / `ArrayEnd`: an array's `[` and `]`.
 * - `LiteralValue`: a scalar; `value` is the decoded JavaScript value.
 * - `Separator`: a `,` or `:` token; `character` is which one.
 * - `Comment`: a line or block comment span.
 * - `Error`: a recovered parse error; `code` is its `JsoncParseErrorCode`.
 *
 * {@link JsoncPath} locates a value in the document. Error events carry a {@link JsoncParseErrorCode}.
 *
 * **Example** (Construct and guard events)
 *
 * ```ts
 * import { JsoncVisitorEvent } from "@beep/jsonc/JsoncVisitor"
 *
 * const event = JsoncVisitorEvent.cases.Comment.make({ offset: 0, length: 3 })
 *
 * JsoncVisitorEvent.guards.Comment(event) // => true
 * JsoncVisitorEvent.guards.Error(event) // => false
 * ```
 *
 * @see {@link JsoncVisitorEvent.Encoded} for the cases tagged `Error` and `ObjectBegin` among others
 * @category models
 */
export const JsoncVisitorEvent = S.TaggedUnion({
  ObjectBegin: { ...Span, path: JsoncPath },
  ObjectEnd: Span,
  ObjectProperty: { ...Span, property: S.String, path: JsoncPath },
  ArrayBegin: { ...Span, path: JsoncPath },
  ArrayEnd: Span,
  LiteralValue: { ...Span, value: S.Unknown, path: JsoncPath },
  // literal-case: the two JSON separator characters themselves
  Separator: { ...Span, character: S.Literals([",", ":"]) },
  Comment: Span,
  Error: { ...Span, code: JsoncParseErrorCode }
}).pipe(
  $I.annotate("JsoncVisitorEvent", {
    description: "One event of a JSONC document walk: structure, values, separators, comments or recovered errors."
  })
)

export type JsoncVisitorEvent = typeof JsoncVisitorEvent.Type
export declare namespace JsoncVisitorEvent {
  /**
   * `JsoncVisitorEvent` as it is encoded.
   *
   * @see {@link JsoncVisitorEvent} for the schema that checks the cases tagged `Error` and `ObjectBegin` among others
   * @category models
   */
  export type Encoded =
    | {
        readonly _tag: "Error"
        readonly code:
          | "NestingDepthExceeded"
          | "UnexpectedEndOfComment"
          | "UnexpectedEndOfString"
          | "UnexpectedEndOfNumber"
          | "InvalidUnicode"
          | "InvalidEscapeCharacter"
          | "InvalidCharacter"
          | "InvalidSymbol"
          | "InvalidNumberFormat"
          | "PropertyNameExpected"
          | "ValueExpected"
          | "ColonExpected"
          | "CommaExpected"
          | "CloseBraceExpected"
          | "CloseBracketExpected"
          | "EndOfFileExpected"
          | "InvalidCommentToken"
        readonly offset: number
        readonly length: number
      }
    | {
        readonly _tag: "ObjectBegin"
        readonly path: readonly (string | number)[]
        readonly offset: number
        readonly length: number
      }
    | {
        readonly _tag: "ObjectProperty"
        readonly property: string
        readonly path: readonly (string | number)[]
        readonly offset: number
        readonly length: number
      }
    | {
        readonly _tag: "ArrayBegin"
        readonly path: readonly (string | number)[]
        readonly offset: number
        readonly length: number
      }
    | {
        readonly _tag: "LiteralValue"
        readonly value: unknown
        readonly path: readonly (string | number)[]
        readonly offset: number
        readonly length: number
      }
    | { readonly _tag: "Separator"; readonly character: "," | ":"; readonly offset: number; readonly length: number }
    | { readonly _tag: "ObjectEnd"; readonly offset: number; readonly length: number }
    | { readonly _tag: "ArrayEnd"; readonly offset: number; readonly length: number }
    | { readonly _tag: "Comment"; readonly offset: number; readonly length: number }
}

/**
 * Walks JSONC text as a lazy `Stream` of typed events without building an
 * AST. Not instantiable.
 *
 * **Example** (Collect the top-level keys)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Stream from "effect/Stream"
 * import { JsoncVisitor, JsoncVisitorEvent } from "@beep/jsonc/JsoncVisitor"
 *
 * const keys = JsoncVisitor.visit('{ "a": 1, "b": 2 }').pipe(
 *   Stream.filter(JsoncVisitorEvent.guards.ObjectProperty),
 *   Stream.map((event) => event.property),
 *   Stream.runCollect
 * )
 *
 * Effect.runSync(keys) // => ["a", "b"]
 * ```
 *
 * @category services
 */
export abstract class JsoncVisitor {
  /**
   * Create a lazy `Stream` of {@link JsoncVisitorEvent} from JSONC text.
   *
   * **Details**
   *
   * Events are produced on demand, so combining with `Stream.take` allows
   * partial scans of large documents. The stream is infallible at the type
   * level: malformed input surfaces as in-band `Error` events. Only the
   * `disallowComments` option is consulted. Every run walks the text afresh,
   * so one returned stream can be run more than once with the same events.
   *
   * **Example** (Stop after the first literal)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Stream from "effect/Stream"
   * import { JsoncVisitor, JsoncVisitorEvent } from "@beep/jsonc/JsoncVisitor"
   * import * as A from "effect/Array"
   *
   * const first = JsoncVisitor.visit('{ "a": 1, "b": 2 }').pipe(
   *   Stream.filter(JsoncVisitorEvent.guards.LiteralValue),
   *   Stream.take(1),
   *   Stream.runCollect
   * )
   *
   * first.pipe(Effect.runSync, A.map((event) => event.value)) // => [1]
   * ```
   */
  static readonly visit: {
    /**
     * Data-first: the text, then the options.
     *
     * **Example** (Count the events)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as Effect from "effect/Effect"
     * import * as Stream from "effect/Stream"
     * import { JsoncParseOptions } from "@beep/jsonc/Jsonc"
     * import { JsoncVisitor } from "@beep/jsonc/JsoncVisitor"
     *
     * JsoncVisitor.visit("[1]", JsoncParseOptions.make({})).pipe(Stream.runCollect, Effect.runSync, A.length) > 0 // => true
     * ```
     */
    (text: string, options?: JsoncParseOptions): Stream.Stream<JsoncVisitorEvent>
    /**
     * Data-last: the options first, for a pipe.
     *
     * **Example** (Count the events in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import * as Stream from "effect/Stream"
     * import { JsoncParseOptions } from "@beep/jsonc/Jsonc"
     * import { JsoncVisitor } from "@beep/jsonc/JsoncVisitor"
     *
     * pipe("[1]", JsoncVisitor.visit(JsoncParseOptions.make({})), Stream.runCollect, Effect.runSync, A.length) > 0 // => true
     * ```
     */
    (options?: JsoncParseOptions): (text: string) => Stream.Stream<JsoncVisitorEvent>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, options?: JsoncParseOptions): Stream.Stream<JsoncVisitorEvent> => {
      const disallowComments = O.exists(O.fromUndefinedOr(options), (given) => given.disallowComments)
      return Stream.suspend(() => Stream.fromIterable(visitGen(text, disallowComments)))
    }
  )
}

const isTrivia = S.is(SyntaxKind.pick(["Trivia", "LineBreak"]))
const isComment = S.is(SyntaxKind.pick(["LineComment", "BlockComment"]))
const isScalar = S.is(SyntaxKind.pick(["String", "Number", "True", "False", "Null"]))
const isNotConsumable = S.is(SyntaxKind.pick(["CloseBrace", "CloseBracket", "EOF"]))

const literalValue: {
  (kind: SyntaxKind, tokenValue: string): unknown
  (tokenValue: string): (kind: SyntaxKind) => unknown
} = dual(2, (kind: SyntaxKind, tokenValue: string): unknown =>
  Match.value(kind).pipe(
    Match.when(SyntaxKind.Enum.String, (): unknown => tokenValue),
    Match.when(SyntaxKind.Enum.Number, (): unknown => Number.parseFloat(tokenValue)),
    Match.when(SyntaxKind.Enum.True, (): unknown => true),
    Match.when(SyntaxKind.Enum.False, (): unknown => false),
    Match.orElse((): unknown => null)
  )
)

type Events = Generator<JsoncVisitorEvent, void>

type SeparatorCharacter = Extract<JsoncVisitorEvent, { readonly _tag: "Separator" }>["character"]

const visitGen: {
  (disallowComments: boolean): (text: string) => Events
  (text: string, disallowComments: boolean): Events
} = dual(2, function* (text: string, disallowComments: boolean): Events {
  const scanner = createScanner(text, false)
  let path = A.empty<JsoncSegment>()
  let depth = 0

  const span = () => ({
    offset: scanner.getTokenOffset(),
    length: scanner.getTokenLength()
  })
  const error = (code: JsoncParseErrorCode): JsoncVisitorEvent =>
    JsoncVisitorEvent.cases.Error.make({
      ...span(),
      code
    })
  const separator = (character: SeparatorCharacter): JsoncVisitorEvent =>
    JsoncVisitorEvent.cases.Separator.make({ ...span(), character })

  const silentSkipCursorEmittingNothing: SkipCursor = {
    getToken: () => scanner.getToken(),
    advance: () => {
      scanner.scan()
    },
    tokenStart: () => scanner.getTokenOffset(),
    tokenLength: () => scanner.getTokenLength()
  }

  function* diagnosticEventsForScannedToken(kind: SyntaxKind): Events {
    const code = scanErrorToCode(scanner.getTokenError())
    if (O.isSome(code)) {
      yield error(code.value)
    }
    if (isComment(kind)) {
      yield disallowComments ? error("InvalidCommentToken") : JsoncVisitorEvent.cases.Comment.make(span())
    }
  }

  function* scanNext(): Events {
    for (;;) {
      const kind = scanner.scan()
      yield* diagnosticEventsForScannedToken(kind)
      if (!isComment(kind) && !isTrivia(kind)) {
        return
      }
    }
  }

  function* visitContainer(body: () => Events): Events {
    if (depth >= MAX_NESTING_DEPTH) {
      yield error("NestingDepthExceeded")
      skipBalancedValue(silentSkipCursorEmittingNothing)
      return
    }
    depth++
    yield* body()
    depth--
  }

  function* visitValue(): Events {
    const kind = scanner.getToken()
    if (SyntaxKind.is.OpenBrace(kind)) {
      yield* visitContainer(visitObject)
    } else if (SyntaxKind.is.OpenBracket(kind)) {
      yield* visitContainer(visitArray)
    } else if (isScalar(kind)) {
      yield JsoncVisitorEvent.cases.LiteralValue.make({
        ...span(),
        value: literalValue(kind, scanner.getTokenValue()),
        path
      })
      yield* scanNext()
    } else {
      yield error("ValueExpected")
      if (!isNotConsumable(kind)) {
        yield* scanNext()
      }
    }
  }

  function* entrySeparatorFalseWhenTrailingCommaCloses(entry: {
    readonly closer: SyntaxKind
    readonly needsComma: boolean
  }): Generator<JsoncVisitorEvent, boolean> {
    const { closer, needsComma } = entry
    if (SyntaxKind.is.Comma(scanner.getToken())) {
      yield separator(",")
      yield* scanNext()
      return scanner.getToken() !== closer
    }
    if (needsComma) {
      yield error("CommaExpected")
    }
    return true
  }

  function* closeContainer(container: {
    readonly closer: SyntaxKind
    readonly end: () => JsoncVisitorEvent
    readonly missing: JsoncParseErrorCode
  }): Events {
    const { closer, end, missing } = container
    if (scanner.getToken() === closer) {
      yield end()
      yield* scanNext()
    } else {
      yield error(missing)
    }
  }

  function* visitPropertyAnsweringWhetherCommaNowRequired(): Generator<JsoncVisitorEvent, boolean> {
    if (!SyntaxKind.is.String(scanner.getToken())) {
      yield error("PropertyNameExpected")
      yield* scanNext()
      return false
    }
    const key = scanner.getTokenValue()
    yield JsoncVisitorEvent.cases.ObjectProperty.make({
      ...span(),
      property: key,
      path
    })
    path = A.append(path, key)
    yield* scanNext()
    yield* visitColon()
    yield* visitValue()
    path = A.dropRight(path, 1)
    return true
  }

  function* visitColon(): Events {
    if (SyntaxKind.is.Colon(scanner.getToken())) {
      yield separator(":")
      yield* scanNext()
    } else {
      yield error("ColonExpected")
    }
  }

  function* visitObject(): Events {
    yield JsoncVisitorEvent.cases.ObjectBegin.make({ ...span(), path })
    yield* scanNext()
    let needsComma = false
    while (
      !SyntaxKind.is.CloseBrace(scanner.getToken()) &&
      !SyntaxKind.is.EOF(scanner.getToken()) &&
      (yield* entrySeparatorFalseWhenTrailingCommaCloses({ closer: "CloseBrace", needsComma }))
    ) {
      if (yield* visitPropertyAnsweringWhetherCommaNowRequired()) {
        needsComma = true
      }
    }
    yield* closeContainer({
      closer: "CloseBrace",
      end: () => JsoncVisitorEvent.cases.ObjectEnd.make(span()),
      missing: "CloseBraceExpected"
    })
  }

  function* visitArray(): Events {
    yield JsoncVisitorEvent.cases.ArrayBegin.make({ ...span(), path })
    yield* scanNext()
    let index = 0
    let needsComma = false
    while (!SyntaxKind.is.CloseBracket(scanner.getToken()) && !SyntaxKind.is.EOF(scanner.getToken())) {
      if (!(yield* entrySeparatorFalseWhenTrailingCommaCloses({ closer: "CloseBracket", needsComma }))) {
        break
      }
      path = A.append(path, index)
      yield* visitValue()
      path = A.dropRight(path, 1)
      index++
      needsComma = true
    }
    yield* closeContainer({
      closer: "CloseBracket",
      end: () => JsoncVisitorEvent.cases.ArrayEnd.make(span()),
      missing: "CloseBracketExpected"
    })
  }

  yield* scanNext()
  if (!SyntaxKind.is.EOF(scanner.getToken())) {
    yield* visitValue()
    if (!SyntaxKind.is.EOF(scanner.getToken())) {
      yield error("EndOfFileExpected")
    }
  }
})
