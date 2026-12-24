/**
 * The recovering JSONC parser behind `Jsonc`: a plain value or a `JsoncNode` tree, read token by token, with every
 * error it recovered from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { JsoncNodeType } from "../JsoncNode.ts"
import { JsoncNode } from "../JsoncNode.ts"
import { accumulation } from "./accumulation.ts"
import { $I } from "./identity.ts"
import { MAX_NESTING_DEPTH } from "./limits.ts"
import type { ScanError } from "./scanner.ts"
import { SyntaxKind, createScanner } from "./scanner.ts"
import type { SkipCursor } from "./skip.ts"
import { skipBalancedValue } from "./skip.ts"

/**
 * Parse-error codes the recovering JSONC parser can report.
 *
 * **Details**
 *
 * The parse-error code vocabulary shared by the parser, the visitor and the public `JsoncParseErrorCode` kit the
 * facade derives from it.
 *
 * **Example** (Guard a code with the kit)
 *
 * ```ts
 * import { ParseCode } from "./parser.ts"
 *
 * ParseCode.is.ValueExpected("ValueExpected") // => true
 * ParseCode.literals.length // => 17
 * ```
 *
 * @see {@link ParseCode.Encoded} for the input alternatives including `"NestingDepthExceeded"` and `"UnexpectedEndOfComment"`
 * @category models
 */
export const ParseCode = LiteralKit([
  "InvalidSymbol",
  "InvalidNumberFormat",
  "PropertyNameExpected",
  "ValueExpected",
  "ColonExpected",
  "CommaExpected",
  "CloseBraceExpected",
  "CloseBracketExpected",
  "EndOfFileExpected",
  "InvalidCommentToken",
  "UnexpectedEndOfComment",
  "UnexpectedEndOfString",
  "UnexpectedEndOfNumber",
  "InvalidUnicode",
  "InvalidEscapeCharacter",
  "InvalidCharacter",
  "NestingDepthExceeded"
]).pipe(
  $I.annotate("ParseCode", {
    description: "Parse-error codes the recovering JSONC parser can report."
  })
)

export type ParseCode = typeof ParseCode.Type
export declare namespace ParseCode {
  /**
   * `ParseCode` as it is encoded.
   *
   * @see {@link ParseCode} for the schema that distinguishes the cases including `"NestingDepthExceeded"` and `"UnexpectedEndOfComment"`
   * @category models
   */
  export type Encoded =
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
}

/**
 * A parse error with its token span, before line and character are derived.
 *
 * **Details**
 *
 * One recovered parse error as the parser records it: the code plus the offending token's span. The facade adds
 * `line`/`character`.
 *
 * **Example** (Construct a raw error record)
 *
 * ```ts
 * import { RawParseError } from "./parser.ts"
 *
 * const error = RawParseError.make({ code: "CommaExpected", offset: 4, length: 1 })
 *
 * error.code // => "CommaExpected"
 * ```
 *
 * @see {@link RawParseError.Encoded} for fields such as `code` and `offset`
 * @category models
 */
export class RawParseError extends S.Opaque<RawParseError, { readonly brand: unique symbol }>()(
  S.Struct({
    code: ParseCode,
    offset: S.Natural,
    length: S.Natural
  }).pipe(
    $I.annotate("RawParseError", {
      description: "A parse error with its token span, before line and character are derived."
    })
  )
) {}
export declare namespace RawParseError {
  /**
   * `RawParseError` as it is encoded.
   *
   * @see {@link RawParseError} for the schema that checks fields such as `code` and `offset`
   * @category models
   */
  export interface Encoded {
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
}

/**
 * Resolved parser behaviour flags with every field present.
 *
 * **Details**
 *
 * Resolved parse flags, every field present. The facade decodes its public `JsoncParseOptions` into this shape
 * before calling the parser.
 *
 * **Example** (Construct the JSONC defaults)
 *
 * ```ts
 * import { ParseFlags } from "./parser.ts"
 *
 * const flags = ParseFlags.make({})
 *
 * flags.allowTrailingComma // => true
 * flags.disallowComments // => false
 * ```
 *
 * @see {@link ParseFlags.Encoded} for fields such as `disallowComments` and `allowTrailingComma`
 * @category models
 */
export class ParseFlags extends S.Opaque<ParseFlags, { readonly brand: unique symbol }>()(
  S.Struct({
    disallowComments: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false))),
    allowTrailingComma: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(true))),
    allowEmptyContent: S.Boolean.pipe(S.withConstructorDefault(Effect.succeed(false)))
  }).pipe(
    $I.annotate("ParseFlags", {
      description: "Resolved parser behaviour flags with every field present."
    })
  )
) {}
export declare namespace ParseFlags {
  /**
   * `ParseFlags` as it is encoded.
   *
   * @see {@link ParseFlags} for the schema that checks fields such as `disallowComments` and `allowTrailingComma`
   * @category models
   */
  export interface Encoded {
    readonly disallowComments: boolean
    readonly allowTrailingComma: boolean
    readonly allowEmptyContent: boolean
  }
}

/**
 * A recovered plain value together with every parse error encountered.
 *
 * **Details**
 *
 * Value-mode recovery result: the recovered value plus every error met.
 *
 * **Example** (Inspect a value-mode result)
 *
 * ```ts
 * import { ParseFlags, parseValue } from "./parser.ts"
 *
 * const result = parseValue('{ "a": 1 }', ParseFlags.make({}))
 *
 * result.value // => { a: 1 }
 * result.errors.length // => 0
 * ```
 *
 * @see {@link ParseValueResult.Encoded} for the `value` and `errors` fields
 * @category models
 */
export class ParseValueResult extends S.Opaque<ParseValueResult, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Unknown,
    errors: S.Array(RawParseError)
  }).pipe(
    $I.annotate("ParseValueResult", {
      description: "A recovered plain value together with every parse error encountered."
    })
  )
) {}
export declare namespace ParseValueResult {
  /**
   * `ParseValueResult` as it is encoded.
   *
   * @see {@link ParseValueResult} for the schema that checks the `value` and `errors` fields
   * @category models
   */
  export interface Encoded {
    readonly value: unknown
    readonly errors: ReadonlyArray<{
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
    }>
  }
}

/**
 * A recovered AST root, absent for empty input, together with every parse error encountered.
 *
 * **Details**
 *
 * Tree-mode recovery result: the root node, absent for empty input, plus every error met.
 *
 * **Example** (Inspect a tree-mode result)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ParseFlags, parseTree } from "./parser.ts"
 *
 * const result = parseTree("[1]", ParseFlags.make({}))
 *
 * O.map(result.root, (root) => root.type) // => O.some("array")
 * ```
 *
 * @see {@link ParseTreeResult.Encoded} for the `root` and `errors` fields
 * @category models
 */
export class ParseTreeResult extends S.Opaque<ParseTreeResult, { readonly brand: unique symbol }>()(
  S.Struct({
    root: S.Option(JsoncNode),
    errors: S.Array(RawParseError)
  }).pipe(
    $I.annotate("ParseTreeResult", {
      description: "A recovered AST root, absent for empty input, together with every parse error encountered."
    })
  )
) {}
export declare namespace ParseTreeResult {
  /**
   * `ParseTreeResult` as it is encoded.
   *
   * @see {@link ParseTreeResult} for the schema that checks the `root` and `errors` fields
   * @category models
   */
  export interface Encoded {
    readonly root: O.Option<{
      readonly length: number
      readonly offset: number
      readonly type: "string" | "number" | "boolean" | "object" | "array" | "property" | "null"
      readonly value?: unknown
      readonly colonOffset?: number
      readonly children?: ReadonlyArray<JsoncNode.Encoded>
    }>
    readonly errors: ReadonlyArray<{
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
    }>
  }
}

/**
 * The single scan-error to parse-code translation, shared by the parser and
 * the visitor.
 *
 * **Details**
 *
 * `"None"` maps to `O.none()`; every other scanner code maps to its public
 * parse code, with `UnexpectedEndOfNumber` reported as `InvalidNumberFormat`.
 *
 * **Example** (Translate scanner codes)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { scanErrorToCode } from "./parser.ts"
 *
 * scanErrorToCode("UnexpectedEndOfNumber") // => O.some("InvalidNumberFormat")
 * scanErrorToCode("None") // => O.none()
 * ```
 *
 * @category converting
 */
export const scanErrorToCode: (error: ScanError) => O.Option<ParseCode> = Match.type<ScanError>().pipe(
  Match.when("None", () => O.none()),
  Match.when("UnexpectedEndOfNumber", () => O.some<ParseCode>("InvalidNumberFormat")),
  Match.orElse(O.some<ParseCode>)
)

const isStructuralTrivia = S.is(SyntaxKind.pick(["LineComment", "BlockComment", "Trivia", "LineBreak"]))
const isComment = S.is(SyntaxKind.pick(["LineComment", "BlockComment"]))

type LeafNodeType = Exclude<JsoncNodeType, "object" | "array" | "property">

interface Internal {
  readonly errors: ReadonlyArray<RawParseError>
  readonly root: O.Option<JsoncNode>
  readonly value: O.Option<unknown>
}

const run: {
  (text: string, flags: ParseFlags, buildTree: boolean): Internal
  (flags: ParseFlags, buildTree: boolean): (text: string) => Internal
} = dual(3, (text: string, flags: ParseFlags, buildTree: boolean): Internal => {
  const scanner = createScanner(text, false)
  const errors: Array<RawParseError> = []
  let currentToken: SyntaxKind = "Unknown"
  let depth = 0

  const currentTokenUnnarrowed = (): SyntaxKind => currentToken

  const tightTokenEndBeforeTrailingTrivia = (): number => scanner.getTokenOffset() + scanner.getTokenLength()

  const record = (code: ParseCode): void => {
    accumulation.append(
      errors,
      RawParseError.make({
        code,
        offset: scanner.getTokenOffset(),
        length: scanner.getTokenLength()
      })
    )
  }

  const scanNext = (): SyntaxKind => {
    for (;;) {
      currentToken = scanner.scan()
      const code = scanErrorToCode(scanner.getTokenError())
      if (O.isSome(code)) {
        record(code.value)
      }
      if (!isStructuralTrivia(currentToken)) {
        return currentToken
      }
      if (flags.disallowComments && isComment(currentToken)) {
        record("InvalidCommentToken")
      }
    }
  }

  const recordDepthErrorOnceAtCappingToken = (): void => {
    if (!A.some(errors, (e) => e.code === "NestingDepthExceeded")) {
      record("NestingDepthExceeded")
    }
  }

  const skipCursorCollectingSkippedSubtreeDiagnostics: SkipCursor = {
    getToken: currentTokenUnnarrowed,
    advance: () => {
      scanNext()
    },
    tokenStart: () => scanner.getTokenOffset(),
    tokenLength: () => scanner.getTokenLength()
  }

  const skipContainer = (): void => {
    skipBalancedValue(skipCursorCollectingSkippedSubtreeDiagnostics)
  }

  const recordThenResyncUntil: {
    (code: ParseCode, skipUntil: A.NonEmptyReadonlyArray<SyntaxKind>): void
    (skipUntil: A.NonEmptyReadonlyArray<SyntaxKind>): (code: ParseCode) => void
  } = dual(2, (code: ParseCode, skipUntil: A.NonEmptyReadonlyArray<SyntaxKind>): void => {
    record(code)
    while (currentTokenUnnarrowed() !== "EOF" && !A.contains(skipUntil, currentTokenUnnarrowed())) {
      scanNext()
    }
  })

  const guardDepth: {
    <T>(placeholder: () => T, body: () => T): T
    <T>(body: () => T): (placeholder: () => T) => T
  } = dual(2, <T>(placeholder: () => T, body: () => T): T => {
    if (depth >= MAX_NESTING_DEPTH) {
      recordDepthErrorOnceAtCappingToken()
      skipContainer()
      return placeholder()
    }
    depth++
    const result = body()
    depth--
    return result
  })

  const separatorFalseWhenTrailingCommaCloses: {
    (closer: SyntaxKind, missingValue: ParseCode, needsComma: boolean): boolean
    (missingValue: ParseCode, needsComma: boolean): (closer: SyntaxKind) => boolean
  } = dual(3, (closer: SyntaxKind, missingValue: ParseCode, needsComma: boolean): boolean => {
    if (currentTokenUnnarrowed() === "Comma") {
      if (!needsComma) {
        record(missingValue)
      }
      scanNext()
      if (currentTokenUnnarrowed() === closer && flags.allowTrailingComma) {
        return false
      }
    } else if (needsComma) {
      record("CommaExpected")
    }
    return true
  })

  const atMemberName = (needsComma: boolean): boolean => {
    if (!separatorFalseWhenTrailingCommaCloses("CloseBrace", "PropertyNameExpected", needsComma)) {
      return false
    }
    if (currentTokenUnnarrowed() === "String") {
      return true
    }
    recordThenResyncUntil("PropertyNameExpected", ["CloseBrace", "Comma"])
    return false
  }

  const parseLiteral = <T>(value: T): T => {
    scanNext()
    return value
  }

  const parseValue = (): O.Option<unknown> =>
    Match.value(currentTokenUnnarrowed()).pipe(
      Match.when("OpenBracket", () => O.some<unknown>(parseArray())),
      Match.when("OpenBrace", () => O.some<unknown>(parseObject())),
      Match.when("String", () => O.some<unknown>(parseLiteral(scanner.getTokenValue()))),
      Match.when("Number", () => O.some<unknown>(parseLiteral(Number.parseFloat(scanner.getTokenValue())))),
      Match.when("True", () => O.some<unknown>(parseLiteral(true))),
      Match.when("False", () => O.some<unknown>(parseLiteral(false))),
      Match.when("Null", () => O.some<unknown>(parseLiteral(null))),
      Match.orElse(O.none<unknown>)
    )

  const parseElements: {
    <T>(items: Array<T>): (parse: () => O.Option<T>) => void
    <T>(parse: () => O.Option<T>, items: Array<T>): void
  } = dual(2, <T>(parse: () => O.Option<T>, items: Array<T>): void => {
    let needsComma = false
    while (
      currentTokenUnnarrowed() !== "CloseBracket" &&
      currentTokenUnnarrowed() !== "EOF" &&
      separatorFalseWhenTrailingCommaCloses("CloseBracket", "ValueExpected", needsComma)
    ) {
      const item = parse()
      if (O.isSome(item)) {
        accumulation.append(items, item.value)
      } else {
        recordThenResyncUntil("ValueExpected", ["CloseBracket", "Comma"])
      }
      needsComma = true
    }
  })

  const parseMembers = (memberRequiresComma: () => boolean): void => {
    let needsComma = false
    while (currentTokenUnnarrowed() !== "CloseBrace" && currentTokenUnnarrowed() !== "EOF") {
      if (atMemberName(needsComma) && memberRequiresComma()) {
        needsComma = true
      }
    }
  }

  const closeContainer: {
    (closer: SyntaxKind, missing: ParseCode): number
    (missing: ParseCode): (closer: SyntaxKind) => number
  } = dual(2, (closer: SyntaxKind, missing: ParseCode): number => {
    if (currentTokenUnnarrowed() === closer) {
      const end = tightTokenEndBeforeTrailingTrivia()
      scanNext()
      return end
    }
    record(missing)
    return scanner.getTokenOffset()
  })

  const parseArray = (): ReadonlyArray<unknown> =>
    guardDepth(A.empty<unknown>, () => {
      scanNext()
      const items: Array<unknown> = []
      parseElements(parseValue, items)
      closeContainer("CloseBracket", "CloseBracketExpected")
      return items
    })

  const parseMember = (entries: Array<readonly [string, unknown]>): boolean => {
    const key = scanner.getTokenValue()
    scanNext()
    if (currentTokenUnnarrowed() !== "Colon") {
      recordThenResyncUntil("ColonExpected", ["CloseBrace", "Comma"])
      return false
    }
    scanNext()
    const value = parseValue()
    if (O.isSome(value)) {
      entries.push([key, value.value])
    } else {
      recordThenResyncUntil("ValueExpected", ["CloseBrace", "Comma"])
    }
    return true
  }

  const parseObject = (): Record<string, unknown> =>
    guardDepth(
      () => R.empty<string, unknown>(),
      () => {
        scanNext()
        const entries: Array<readonly [string, unknown]> = []
        parseMembers(() => parseMember(entries))
        closeContainer("CloseBrace", "CloseBraceExpected")
        return R.fromEntries(entries)
      }
    )

  const leafTree: {
    (type: LeafNodeType, value: unknown): JsoncNode
    (value: unknown): (type: LeafNodeType) => JsoncNode
  } = dual(2, (type: LeafNodeType, value: unknown): JsoncNode => {
    const offset = scanner.getTokenOffset()
    const end = tightTokenEndBeforeTrailingTrivia()
    scanNext()
    return JsoncNode.make({ type, offset, length: end - offset, value })
  })

  const parseValueTree = (): O.Option<JsoncNode> =>
    Match.value(currentTokenUnnarrowed()).pipe(
      Match.when("OpenBracket", () => O.some(parseArrayTree())),
      Match.when("OpenBrace", () => O.some(parseObjectTree())),
      Match.when("String", () => O.some(leafTree("string", scanner.getTokenValue()))),
      Match.when("Number", () => O.some(leafTree("number", Number.parseFloat(scanner.getTokenValue())))),
      Match.when("True", () => O.some(leafTree("boolean", true))),
      Match.when("False", () => O.some(leafTree("boolean", false))),
      Match.when("Null", () => O.some(leafTree("null", null))),
      Match.orElse(O.none<JsoncNode>)
    )

  const parseArrayTree = (): JsoncNode => {
    const offset = scanner.getTokenOffset()
    return guardDepth(
      () => JsoncNode.make({ type: "array", offset, length: scanner.getTokenOffset() - offset, children: [] }),
      () => {
        scanNext()
        const children: Array<JsoncNode> = []
        parseElements(parseValueTree, children)
        const end = closeContainer("CloseBracket", "CloseBracketExpected")
        return JsoncNode.make({ type: "array", offset, length: end - offset, children })
      }
    )
  }

  const parseMemberTree = (children: Array<JsoncNode>): boolean => {
    const propOffset = scanner.getTokenOffset()
    const keyNode = leafTree("string", scanner.getTokenValue())
    if (currentTokenUnnarrowed() !== "Colon") {
      recordThenResyncUntil("ColonExpected", ["CloseBrace", "Comma"])
      accumulation.append(
        children,
        JsoncNode.make({
          type: "property",
          offset: propOffset,
          length: scanner.getTokenOffset() - propOffset,
          children: [keyNode]
        })
      )
      return false
    }
    const colonOffset = scanner.getTokenOffset()
    scanNext()
    const valueNode = parseValueTree()
    if (O.isSome(valueNode)) {
      accumulation.append(
        children,
        JsoncNode.make({
          type: "property",
          offset: propOffset,
          length: valueNode.value.offset + valueNode.value.length - propOffset,
          colonOffset,
          children: [keyNode, valueNode.value]
        })
      )
    } else {
      recordThenResyncUntil("ValueExpected", ["CloseBrace", "Comma"])
      accumulation.append(
        children,
        JsoncNode.make({
          type: "property",
          offset: propOffset,
          length: scanner.getTokenOffset() - propOffset,
          colonOffset,
          children: [keyNode]
        })
      )
    }
    return true
  }

  const parseObjectTree = (): JsoncNode => {
    const offset = scanner.getTokenOffset()
    return guardDepth(
      () => JsoncNode.make({ type: "object", offset, length: scanner.getTokenOffset() - offset, children: [] }),
      () => {
        scanNext()
        const children: Array<JsoncNode> = []
        parseMembers(() => parseMemberTree(children))
        const end = closeContainer("CloseBrace", "CloseBraceExpected")
        return JsoncNode.make({ type: "object", offset, length: end - offset, children })
      }
    )
  }

  scanNext()

  const finish = (present: boolean): void => {
    if (currentTokenUnnarrowed() !== "EOF") {
      record("EndOfFileExpected")
    }
    if (!present && !flags.allowEmptyContent) {
      record("ValueExpected")
    }
  }

  if (buildTree) {
    const root = parseValueTree()
    finish(root.pipe(O.isSome))
    return { value: O.none(), root, errors }
  }

  const value = parseValue()
  finish(value.pipe(O.isSome))
  return { value, root: O.none(), errors }
})

/**
 * Parse JSONC into a plain JavaScript value, recovering from and collecting
 * every error.
 *
 * **Details**
 *
 * Dual: `parseValue(text, flags)` or `parseValue(flags)(text)`. Malformed
 * input still yields the best-effort value alongside its errors; callers that
 * want all-or-nothing semantics check `errors` first, as the facade does.
 *
 * **Example** (Recover a value and its errors)
 *
 * ```ts
 * import { ParseFlags, parseValue } from "./parser.ts"
 * import * as A from "effect/Array"
 *
 * const { value, errors } = parseValue('{ "a": 1 "b": 2 }', ParseFlags.make({}))
 *
 * value // => { a: 1, b: 2 }
 * A.map(errors, (e) => e.code) // => ["CommaExpected"]
 * ```
 *
 * @category converting
 */
export const parseValue: {
  /**
   * Data-first: the text, then the flags.
   *
   * **Example** (Parse a value)
   *
   * ```ts
   * import { ParseFlags, parseValue } from "./parser.ts"
   *
   * parseValue("[1, 2]", ParseFlags.make({})).value // => [1, 2]
   * ```
   */
  (text: string, flags: ParseFlags): ParseValueResult
  /**
   * Data-last: the flags first, for a pipe.
   *
   * **Example** (Parse a value in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { ParseFlags, parseValue } from "./parser.ts"
   *
   * pipe("[1, 2]", parseValue(ParseFlags.make({}))).value // => [1, 2]
   * ```
   */
  (flags: ParseFlags): (text: string) => ParseValueResult
} = dual(2, (text: string, flags: ParseFlags): ParseValueResult => {
  const { value, errors } = run(text, flags, false)
  return O.match(value, {
    onNone: () => ParseValueResult.make({ value: undefined, errors }),
    onSome: (found) => ParseValueResult.make({ value: found, errors })
  })
})

/**
 * Parse JSONC into a `JsoncNode` AST, recovering from and collecting every
 * error.
 *
 * **Details**
 *
 * Dual: `parseTree(text, flags)` or `parseTree(flags)(text)`. The root is
 * `O.none()` for empty or whitespace-only input; with `allowEmptyContent`
 * unset that case also records a `ValueExpected` error.
 *
 * **Example** (Build an AST and read its root span)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ParseFlags, parseTree } from "./parser.ts"
 *
 * const { root } = parseTree('{ "a": 1 }  ', ParseFlags.make({}))
 *
 * O.map(root, (node) => node.length) // => O.some(10)
 * ```
 *
 * @category converting
 */
export const parseTree: {
  /**
   * Data-first: the text, then the flags.
   *
   * **Example** (Parse a tree)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { ParseFlags, parseTree } from "./parser.ts"
   *
   * A.length(parseTree("[1,]", ParseFlags.make({})).errors) // => 0
   * ```
   */
  (text: string, flags: ParseFlags): ParseTreeResult
  /**
   * Data-last: the flags first, for a pipe.
   *
   * **Example** (Parse a tree in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { ParseFlags, parseTree } from "./parser.ts"
   *
   * A.length(pipe("[1,]", parseTree(ParseFlags.make({ allowTrailingComma: false }))).errors) // => 1
   * ```
   */
  (flags: ParseFlags): (text: string) => ParseTreeResult
} = dual(2, (text: string, flags: ParseFlags): ParseTreeResult => {
  const { root, errors } = run(text, flags, true)
  return ParseTreeResult.make({ root, errors })
})
