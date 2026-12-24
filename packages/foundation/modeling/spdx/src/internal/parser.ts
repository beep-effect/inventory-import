/**
 * Parses SPDX expressions with bounded recursive descent.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { License } from "../License.schema.ts"
import { LicenseException } from "../LicenseException.schema.ts"
import { $I } from "./identity.ts"

class RawLicense extends S.Opaque<RawLicense, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("License").pipe(S.annotateKey({ description: "Cataloged license variant." })),
    id: S.String.pipe(S.annotateKey({ description: "The SPDX short identifier." })),
    plus: S.Boolean.pipe(S.annotateKey({ description: "Whether the trailing or-later marker is present." }))
  }).pipe($I.annotate("RawLicense", { description: "A plain-object cataloged license leaf emitted by the parser." }))
) {}
declare namespace RawLicense {
  export interface Encoded {
    readonly kind: "License"
    readonly id: string
    readonly plus: boolean
  }
}

class RawLicenseRef extends S.Opaque<RawLicenseRef, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("LicenseRef").pipe(S.annotateKey({ description: "License reference variant." })),
    documentRef: S.UndefinedOr(S.String).pipe(
      S.annotateKey({
        description: "The document idstring, or undefined for a local reference; the key is required."
      })
    ),
    ref: S.String.pipe(S.annotateKey({ description: "The license reference idstring without its prefix." }))
  }).pipe(
    $I.annotate("RawLicenseRef", {
      description: "A plain-object local or document-scoped license reference emitted by the parser."
    })
  )
) {}
declare namespace RawLicenseRef {
  export interface Encoded {
    readonly kind: "LicenseRef"
    readonly documentRef: string | undefined
    readonly ref: string
  }
}

const RawSimpleLicense = S.Union([RawLicense, RawLicenseRef]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RawSimpleLicense", { description: "A simple SPDX expression to which a WITH clause may bind." })
)

class RawWith extends S.Opaque<RawWith, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("With").pipe(S.annotateKey({ description: "License exception variant." })),
    license: RawSimpleLicense.pipe(S.annotateKey({ description: "The simple expression qualified by the exception." })),
    exception: S.String.pipe(S.annotateKey({ description: "The SPDX exception identifier." }))
  }).pipe($I.annotate("RawWith", { description: "A plain-object WITH clause restricted to a simple license operand." }))
) {}
declare namespace RawWith {
  export interface Encoded {
    readonly kind: "With"
    readonly license: RawLicense.Encoded | RawLicenseRef.Encoded
    readonly exception: string
  }
}

type RawExpressionNode = RawLicense | RawLicenseRef | RawWith | RawAnd | RawOr

const rawExpressionRef = S.suspend((): S.Codec<RawExpressionNode, RawExpression.Encoded> => RawExpression)
const rawBinaryOperands = {
  left: rawExpressionRef.pipe(S.annotateKey({ description: "The left expression operand." })),
  right: rawExpressionRef.pipe(S.annotateKey({ description: "The right expression operand." }))
}

class RawAnd extends S.Opaque<RawAnd, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("And").pipe(S.annotateKey({ description: "Conjunction variant." })),
    ...rawBinaryOperands
  }).pipe($I.annotate("RawAnd", { description: "A plain-object conjunction of two raw expressions." }))
) {}
declare namespace RawAnd {
  export interface Encoded {
    readonly kind: "And"
    readonly left: RawExpression.Encoded
    readonly right: RawExpression.Encoded
  }
}

class RawOr extends S.Opaque<RawOr, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Or").pipe(S.annotateKey({ description: "Disjunction variant." })),
    ...rawBinaryOperands
  }).pipe($I.annotate("RawOr", { description: "A plain-object disjunction of two raw expressions." }))
) {}
declare namespace RawOr {
  export interface Encoded {
    readonly kind: "Or"
    readonly left: RawExpression.Encoded
    readonly right: RawExpression.Encoded
  }
}

/**
 * The recursive plain-object expression tree emitted by the parser.
 *
 * **Details**
 *
 * Describes the parser-to-facade contract without constructing public AST
 * classes. A WITH operand must be simple; reference leaves require the
 * documentRef key even when its value is undefined.
 *
 * **Example** (Validate a parsed raw tree)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parse, RawExpression } from "./parser.ts"
 *
 * parse("MIT AND Apache-2.0").pipe(O.getOrThrow, RawExpression.is) // => true
 * ```
 *
 * @see {@link RawExpression.Encoded} for the input alternatives including `RawLicense.Encoded` and `RawLicenseRef.Encoded`
 * @category models
 */
export const RawExpression = S.Union([RawLicense, RawLicenseRef, RawWith, RawAnd, RawOr]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RawExpression", { description: "The recursive plain-object expression tree emitted by the parser." }),
  withStatics((schema) => ({
    is: S.is(schema),
    decodeEffect: S.decodeEffect(schema)
  }))
)

/**
 * The maximum expression nesting depth the recursive-descent parser will
 * accept before it refuses the input.
 *
 * **Details**
 *
 * This is the input-hardening cap: without it, adversarial input such as
 * thousands of nested parentheses (`"(".repeat(5000) + …`) or a pathological
 * `AND`/`OR` chain would exhaust the JavaScript call stack and surface a
 * `RangeError` as an unhandled defect. The counter is incremented at every
 * recursive entry point and checked here, so it bounds both the parser's own
 * recursion and — because the emitted tree can be no deeper than the recursion
 * that built it — the depth of every subsequent walk of the AST
 * (materialization and `toString`). Set to the kit-wide `MAX_NESTING_DEPTH`.
 *
 * **Example** (Inspect the parser depth cap)
 *
 * ```ts
 * import { MAX_NESTING_DEPTH } from "./parser.ts"
 *
 * MAX_NESTING_DEPTH // => 256
 * ```
 *
 * @category constants
 */
export const MAX_NESTING_DEPTH = 256

/**
 * A raw, engine-level simple-expression leaf: a cataloged SPDX identifier with
 * the trailing `+` ("or later") marker, or a `LicenseRef`/`DocumentRef`
 * reference.
 *
 * **Details**
 *
 * This is the SPDX ABNF's `simple-expression`, and therefore the
 * shape a `WITH` clause may bind to. Emitted by the parser and materialized
 * into the public AST by the facade; carries no validation behavior of its own.
 *
 * @category models
 */
export type RawSimpleLicense = RawLicense | RawLicenseRef

export type RawExpression = typeof RawExpression.Type

export declare namespace RawExpression {
  /**
   * `RawExpression` as it is encoded.
   *
   * @see {@link RawExpression} for the schema that distinguishes the cases including `RawLicense.Encoded` and `RawLicenseRef.Encoded`
   * @category models
   */
  export type Encoded = RawLicense.Encoded | RawLicenseRef.Encoded | RawWith.Encoded | RawAnd.Encoded | RawOr.Encoded
}

const TOKEN_OPEN_PAREN = 0
const TOKEN_CLOSE_PAREN = 1
const TOKEN_PLUS = 2
const TOKEN_COLON = 3
const TOKEN_AND = 4
const TOKEN_OR = 5
const TOKEN_WITH = 6
const TOKEN_ID = 7

type TokenType =
  | typeof TOKEN_OPEN_PAREN
  | typeof TOKEN_CLOSE_PAREN
  | typeof TOKEN_PLUS
  | typeof TOKEN_COLON
  | typeof TOKEN_AND
  | typeof TOKEN_OR
  | typeof TOKEN_WITH
  | typeof TOKEN_ID

interface Token {
  readonly type: TokenType
  readonly value: string
}

const DOCUMENT_REF_PREFIX = "DocumentRef-"
const LICENSE_REF_PREFIX = "LicenseRef-"

const SPDX_IDSTRING_CHAR = /^[0-9A-Za-z.-]$/
function isIdChar(char: string): boolean {
  return SPDX_IDSTRING_CHAR.test(char)
}

const ONLY_TOKEN_SEPARATOR_ASCII_SPACE = " "

const KEYWORD_AND = /^and$/i
const KEYWORD_OR = /^or$/i
const KEYWORD_WITH = /^with$/i

function keywordType(word: string): TokenType {
  if (KEYWORD_AND.test(word)) return TOKEN_AND
  if (KEYWORD_OR.test(word)) return TOKEN_OR
  if (KEYWORD_WITH.test(word)) return TOKEN_WITH
  return TOKEN_ID
}

const OPEN_PAREN_TOKEN: Token = { type: TOKEN_OPEN_PAREN, value: "(" }
const CLOSE_PAREN_TOKEN: Token = { type: TOKEN_CLOSE_PAREN, value: ")" }
const PLUS_TOKEN: Token = { type: TOKEN_PLUS, value: "+" }
const COLON_TOKEN: Token = { type: TOKEN_COLON, value: ":" }

function punctuationToken(char: string): Token | undefined {
  if (char === "(") return OPEN_PAREN_TOKEN
  if (char === ")") return CLOSE_PAREN_TOKEN
  if (char === "+") return PLUS_TOKEN
  if (char === ":") return COLON_TOKEN
  return undefined
}

type TokenScanner = {
  (i: number): (source: string) => readonly [number, Token] | undefined
  (source: string, i: number): readonly [number, Token] | undefined
}

const scanMaximalIdStringAfterIdChar: TokenScanner = dual(2, (source: string, i: number): readonly [number, Token] => {
  const n = source.length
  let j = i + 1
  while (j < n && isIdChar(Str.slice(j, j + 1)(source))) j++
  const wholeToken = Str.slice(i, j)(source)
  return [j, { type: keywordType(wholeToken), value: wholeToken }]
})

const scanToken: TokenScanner = dual(2, (source: string, i: number): readonly [number, Token] | undefined => {
  const char = Str.slice(i, i + 1)(source)
  const plusDetachedFromItsId = char === "+" && i > 0 && source[i - 1] === ONLY_TOKEN_SEPARATOR_ASCII_SPACE
  if (plusDetachedFromItsId) return undefined
  const punctuation = punctuationToken(char)
  if (P.isNotUndefined(punctuation)) {
    return [i + 1, punctuation]
  }
  if (!isIdChar(char)) return undefined
  return scanMaximalIdStringAfterIdChar(source, i)
})

function scan(source: string): ReadonlyArray<Token> | undefined {
  const tokens: Array<Token> = []
  let i = 0
  const n = source.length
  while (i < n) {
    if (source[i] === ONLY_TOKEN_SEPARATOR_ASCII_SPACE) {
      i++
      continue
    }
    const scanned = scanToken(source, i)
    if (P.isUndefined(scanned)) return undefined
    tokens.push(scanned[1])
    i = scanned[0]
  }
  return tokens
}

function parseOrUndefined(input: string): RawExpression | undefined {
  const tokens = scan(input)
  if (P.isUndefined(tokens)) return undefined

  let pos = 0

  const peek = (): Token | undefined => (pos < tokens.length ? tokens[pos] : undefined)

  const parseBinary = (step: {
    readonly depth: number
    readonly operator: TokenType
    readonly operand: (depth: number) => RawExpression | undefined
    readonly build: (pair: { readonly left: RawExpression; readonly right: RawExpression }) => RawExpression
  }): RawExpression | undefined => {
    if (step.depth >= MAX_NESTING_DEPTH) return undefined
    const left = step.operand(step.depth + 1)
    if (P.isUndefined(left)) return undefined
    if (peek()?.type !== step.operator) return left
    pos++
    const right = parseBinary({ ...step, depth: step.depth + 1 })
    if (P.isUndefined(right)) return undefined
    return step.build({ left, right })
  }

  function parseOr(depth: number): RawExpression | undefined {
    return parseBinary({ depth, operator: TOKEN_OR, operand: parseAnd, build: RawOr.make })
  }

  function parseAnd(depth: number): RawExpression | undefined {
    return parseBinary({ depth, operator: TOKEN_AND, operand: parseAtom, build: RawAnd.make })
  }

  function parseAtom(depth: number): RawExpression | undefined {
    if (depth >= MAX_NESTING_DEPTH) return undefined
    if (peek()?.type === TOKEN_OPEN_PAREN) {
      pos++
      const inner = parseOr(depth + 1)
      if (P.isUndefined(inner)) return undefined
      if (peek()?.type !== TOKEN_CLOSE_PAREN) return undefined
      pos++
      return inner
    }
    return parseNonRecursiveSimpleOrWithExpression()
  }

  function parseNonRecursiveSimpleOrWithExpression(): RawExpression | undefined {
    const head = peek()
    if (P.isUndefined(head) || head.type !== TOKEN_ID) return undefined
    const license = parseSimpleLicense(head.value)
    if (P.isUndefined(license)) return undefined
    if (peek()?.type !== TOKEN_WITH) return license
    return parseWithException(license)
  }

  function parseSimpleLicense(value: string): RawSimpleLicense | undefined {
    if (Str.startsWith(DOCUMENT_REF_PREFIX)(value)) return parseDocumentLicenseRef(value)
    if (Str.startsWith(LICENSE_REF_PREFIX)(value)) return parseBareLicenseRef(value)
    return parseCatalogedLicense(value)
  }

  function parseDocumentLicenseRef(value: string): RawSimpleLicense | undefined {
    pos++
    if (peek()?.type !== TOKEN_COLON) return undefined
    pos++
    const refToken = peek()
    if (P.isUndefined(refToken) || refToken.type !== TOKEN_ID || !Str.startsWith(LICENSE_REF_PREFIX)(refToken.value)) {
      return undefined
    }
    const full = `${value}:${refToken.value}`
    if (!License.isLicenseRef(full)) return undefined
    pos++
    return RawLicenseRef.make({
      documentRef: Str.slice(DOCUMENT_REF_PREFIX.length)(value),
      ref: Str.slice(LICENSE_REF_PREFIX.length)(refToken.value)
    })
  }

  function parseBareLicenseRef(value: string): RawSimpleLicense | undefined {
    if (!License.isLicenseRef(value)) return undefined
    pos++
    return RawLicenseRef.make({ documentRef: undefined, ref: Str.slice(LICENSE_REF_PREFIX.length)(value) })
  }

  function parseCatalogedLicense(value: string): RawSimpleLicense | undefined {
    if (!License.isKnownId(value)) return undefined
    pos++
    const plus = peek()?.type === TOKEN_PLUS
    if (plus) pos++
    return RawLicense.make({ id: value, plus })
  }

  function parseWithException(license: RawSimpleLicense): RawExpression | undefined {
    pos++
    const exceptionToken = peek()
    if (
      P.isUndefined(exceptionToken) ||
      exceptionToken.type !== TOKEN_ID ||
      !LicenseException.isKnownId(exceptionToken.value)
    ) {
      return undefined
    }
    pos++
    return RawWith.make({ license, exception: exceptionToken.value })
  }

  const node = parseOr(0)
  const trailingTokensLeft = pos !== tokens.length
  if (P.isUndefined(node) || trailingTokensLeft) return undefined
  return node
}

/**
 * Parse an SPDX license expression into a {@link RawExpression} tree, or
 * `Option.none()` when the input is not a valid expression.
 *
 * **Details**
 *
 * A hardened, recursive-descent parser over the `scan` token stream,
 * following `spdx-expression-parse`'s operator precedence (`WITH` binds
 * tightest, then `AND`, then `OR`). It **never throws**: every malformation —
 * an unknown identifier, an unbalanced parenthesis, a dangling `AND`/`OR`, a
 * `WITH` without a known exception, or nesting past {@link MAX_NESTING_DEPTH} —
 * yields `Option.none()`, which the facade materializes into the package's typed
 * error. A single shared depth counter, incremented at each recursive entry and
 * passed by value to each child, caps the recursion so hostile nesting is rejected
 * cleanly rather than overflowing the stack.
 *
 * **Example** (Inspect operator precedence)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { parse, RawExpression } from "./parser.ts"
 *
 * const expression = O.getOrThrow(parse("MIT OR Apache-2.0 AND BSD-3-Clause"))
 * RawExpression.guards.Or(expression) // => true
 * RawExpression.guards.Or(expression) && RawExpression.guards.And(expression.right) // => true
 * ```
 *
 * **Example** (Reject malformed and deeply nested input)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Str from "effect/String"
 * import { MAX_NESTING_DEPTH, parse } from "./parser.ts"
 *
 * const nested = Str.repeat("(", MAX_NESTING_DEPTH) + "MIT" + Str.repeat(")", MAX_NESTING_DEPTH)
 * O.isNone(parse("MIT AND")) // => true
 * O.isNone(parse(nested)) // => true
 * ```
 *
 * @category converting
 */
export function parse(input: string): O.Option<RawExpression> {
  return O.fromUndefinedOr(parseOrUndefined(input))
}
