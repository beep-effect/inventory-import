/**
 * Emits YAML text from values and AST nodes: the canonical stringifier behind `Yaml.stringify` and the formatter. What it emits parses back to the same value.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, identity, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"
import * as O from "@beep/utils/Option"
import { replaceWith } from "@beep/utils/Str"

import { YamlDiagnostic } from "../YamlDiagnostic.schema.ts"
import type { YamlNode } from "../YamlNode.ts"
import {
  CollectionStyle,
  QuoteCompat,
  QuoteStyle,
  ScalarChomp,
  ScalarStyle,
  YamlAlias,
  YamlMap,
  YamlPair,
  YamlScalar,
  YamlSeq
} from "../YamlNode.ts"
import { IndentWidth } from "../YamlNode.ts"
import type { RawDirective } from "../YamlRawDocument.schema.ts"
import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
import { MAX_NESTING_DEPTH } from "./composer/state.ts"
import { isPrimaryHandleTag, splitNamedHandle, tagPrefixFor } from "./composer/tags.ts"
import { hasWidth } from "./cst.ts"
import {
  blockFoldedHeader,
  blockLiteralHeader,
  foldRenderedScalar,
  formatBlockFolded,
  formatBlockLiteral,
  formatSingleQuotedMultiline,
  hasInteriorTrailingWhitespace,
  hasNewlineSpacesTab,
  isControlChar,
  singleQuotedMultilineSource
} from "./fold.ts"
import { $I } from "./identity.ts"
import type { StringifyOptionsInput } from "./options.ts"
import { capitals, scalarText, trimmed } from "./text.ts"

const isYamlScalar = S.is(YamlScalar)
const isYamlMap = S.is(YamlMap)
const isYamlSeq = S.is(YamlSeq)
const isYamlAlias = S.is(YamlAlias)

/**
 * A value that cannot be rendered as YAML.
 *
 * **Details**
 *
 * Thrown by the stringifier on its failure paths (circular references). The
 * facade catches this and materializes the public stringify error.
 *
 * **Example** (Inspect a circular-reference failure)
 *
 * ```ts
 * import { StringifyFailure } from "./stringifier.ts"
 *
 * const failure = StringifyFailure.new("Circular reference detected")
 * failure.reason // => "Circular reference detected"
 * ```
 *
 * @see {@link StringifyFailure.Encoded} for fields such as `_tag` and `message`
 * @category errors
 */
export class StringifyFailure extends S.TaggedError<StringifyFailure, { readonly brand: unique symbol }>(
  $I.id("StringifyFailure")
)(
  "StringifyFailure",
  {
    message: S.String.pipe(S.annotateKey({ description: "The stringification failure message." })),
    reason: S.String.pipe(S.annotateKey({ description: "The reason the value cannot be rendered." }))
  },
  { description: "A value that cannot be rendered as YAML." }
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeResult = S.decodeResult(this)
  static readonly encodeResult = S.encodeResult(this)
  static readonly equivalence = S.toEquivalence(this)
  /**
   * Identifies this failure by its stable error name.
   *
   * **Example** (Read the StringifyFailure error name)
   *
   * ```ts
   * import { StringifyFailure } from "./stringifier.ts"
   *
   * StringifyFailure.new("Circular reference detected").name // => "StringifyFailure"
   * ```
   *
   * @category getters
   */
  override readonly name = "StringifyFailure"
  /**
   * Creates a stringification failure whose message and reason both contain the supplied explanation.
   *
   * **Example** (Construct a failure with matching diagnostic fields)
   *
   * ```ts
   * import { StringifyFailure } from "./stringifier.ts"
   *
   * const failure = StringifyFailure.new("Circular reference detected")
   * failure.message === failure.reason // => true
   * ```
   *
   * @category constructors
   */
  static new(reason: string): StringifyFailure {
    return StringifyFailure.make({ message: reason, reason })
  }
}

export declare namespace StringifyFailure {
  /**
   * `StringifyFailure` as it is encoded.
   *
   * @see {@link StringifyFailure} for the schema that checks fields such as `_tag` and `message`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StringifyFailure"
    readonly message: string
    readonly reason: string
  }
}

/**
 * YAML rendering exceeded its nesting-depth limit.
 *
 * **Details**
 *
 * Guards YAML rendering against values or ASTs that exceed the nesting limit.
 *
 * Thrown by the value-stringifier trio when its mutual recursion exceeds
 * {@link MAX_NESTING_DEPTH}. A deeply-nested acyclic value (e.g. a 50 000-deep
 * array) would otherwise overflow the call stack as an unhandled `RangeError`
 * defect; the facade catches this and materializes a fatal
 * `YamlStringifyError` (a `NestingDepthExceeded` diagnostic), keeping the
 * failure on the typed error channel — the stringify mirror of the composer's
 * nesting-depth guard.
 *
 * **Example** (Inspect the nesting-depth diagnostic)
 *
 * ```ts
 * import { StringifyDepthExceeded } from "./stringifier.ts"
 *
 * StringifyDepthExceeded.new().message // => "Nesting depth exceeded maximum of 256"
 * ```
 *
 * @see {@link StringifyDepthExceeded.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class StringifyDepthExceeded extends S.TaggedError<StringifyDepthExceeded, { readonly brand: unique symbol }>(
  $I.id("StringifyDepthExceeded")
)(
  "StringifyDepthExceeded",
  {
    message: S.String.pipe(S.annotateKey({ description: "The nesting limit exceeded by the value or AST." }))
  },
  {
    description: "YAML rendering exceeded its nesting-depth limit."
  }
) {
  static readonly is = S.is(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeResult = S.decodeResult(this)
  static readonly equivalence = S.toEquivalence(this)
  /**
   * Identifies this failure by its stable error name.
   *
   * **Example** (Read the StringifyDepthExceeded error name)
   *
   * ```ts
   * import { StringifyDepthExceeded } from "./stringifier.ts"
   *
   * StringifyDepthExceeded.new().name // => "StringifyDepthExceeded"
   * ```
   *
   * @category getters
   */
  override readonly name = "StringifyDepthExceeded"
  /**
   * Creates a nesting-depth failure with the shared YAML nesting limit in its message.
   *
   * **Example** (Construct a nesting-depth failure)
   *
   * ```ts
   * import { StringifyDepthExceeded } from "./stringifier.ts"
   *
   * StringifyDepthExceeded.new().name // => "StringifyDepthExceeded"
   * ```
   *
   * @category constructors
   */
  static new(): StringifyDepthExceeded {
    return StringifyDepthExceeded.make({ message: `Nesting depth exceeded maximum of ${MAX_NESTING_DEPTH}` })
  }
}

export declare namespace StringifyDepthExceeded {
  /**
   * `StringifyDepthExceeded` as it is encoded.
   *
   * @see {@link StringifyDepthExceeded} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StringifyDepthExceeded"
    readonly message: string
  }
}

/**
 * A failure the stringifier returns: a circular reference or a nesting depth past the limit.
 *
 * **Details**
 *
 * Either failure the stringifier returns: a circular reference or a nesting depth past the limit.
 *
 * {@link StringifyFailure} describes a failure while writing a value. {@link StringifyDepthExceeded} reports the depth limit.
 *
 * **Example** (Tell a stringify failure by its tag)
 *
 * ```ts
 * import { StringifyDepthExceeded, StringifyError } from "./stringifier.ts"
 *
 * StringifyError.guards.StringifyDepthExceeded(StringifyDepthExceeded.new()) // => true
 * ```
 *
 * @see {@link StringifyError.Encoded} for the input alternatives `StringifyFailure.Encoded` and `StringifyDepthExceeded.Encoded`
 * @category models
 */
export const StringifyError = S.Union([StringifyFailure, StringifyDepthExceeded]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("StringifyError", {
    description: "A failure the stringifier returns: a circular reference or a nesting depth past the limit."
  })
)

export type StringifyError = typeof StringifyError.Type

export declare namespace StringifyError {
  /**
   * `StringifyError` as it is encoded.
   *
   * @see {@link StringifyError} for the schema that distinguishes the cases `StringifyFailure.Encoded` and `StringifyDepthExceeded.Encoded`
   * @category models
   */
  export type Encoded = StringifyFailure.Encoded | StringifyDepthExceeded.Encoded
}

/**
 * The public diagnostic for a stringify failure: `CircularReference` with the failure's reason, or
 * `NestingDepthExceeded` with its message, both without a source span.
 *
 * **Example** (Read the diagnostic of a depth failure)
 *
 * ```ts
 * import { StringifyDepthExceeded, stringifyErrorDiagnostic } from "./stringifier.ts"
 *
 * stringifyErrorDiagnostic(StringifyDepthExceeded.new()).code // => "NestingDepthExceeded"
 * ```
 *
 * @category converting
 */
export const stringifyErrorDiagnostic = (error: StringifyError): YamlDiagnostic =>
  StringifyError.match(error, {
    StringifyFailure: (failure) =>
      YamlDiagnostic.make({
        code: "CircularReference",
        message: failure.reason,
        offset: 0,
        length: 0,
        line: 0,
        character: 0
      }),
    StringifyDepthExceeded: (exceeded) =>
      YamlDiagnostic.make({
        code: "NestingDepthExceeded",
        message: exceeded.message,
        offset: 0,
        length: 0,
        line: 0,
        character: 0
      })
  })

type Rendered = Result.Result<ReadonlyArray<string>, StringifyError>

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-spill.md
const IMPLICIT_KEY_MAX_LENGTH = 1024
const EXPLICIT_COMPACT_PAD = "  "

const NULL_RE = /^(?:null|Null|NULL|~)$/
const TRUE_RE = /^(?:true|True|TRUE)$/
const FALSE_RE = /^(?:false|False|FALSE)$/
const INT_RE = /^[-+]?[0-9]+$/
const OCT_RE = /^0o[0-7]+$/
const HEX_RE = /^0x[\dA-Fa-f]+$/
const FLOAT_RE = /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?$/
const INF_RE = /^[-+]?\.(?:inf|Inf|INF)$/
const NAN_RE = /^\.(?:nan|NaN|NAN)$/

const INDICATOR_CHARS = ":#{}[],&*?|-<>=!%@`\"'"

function wouldCoreSchemaResolveAsNonString(s: string): boolean {
  return matchesAny(CORE_SCHEMA_RESOLVERS, s)
}

const CORE_SCHEMA_RESOLVERS: ReadonlyArray<RegExp> = [
  NULL_RE,
  TRUE_RE,
  FALSE_RE,
  OCT_RE,
  HEX_RE,
  INT_RE,
  INF_RE,
  NAN_RE,
  FLOAT_RE
]

const matchesAny: {
  (patterns: ReadonlyArray<RegExp>, s: string): boolean
  (s: string): (patterns: ReadonlyArray<RegExp>) => boolean
} = dual(2, (patterns: ReadonlyArray<RegExp>, s: string): boolean => {
  for (const re of patterns) {
    if (re.test(s)) return true
  }
  return false
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-yaml-1-1-compat-quotes-the-union.md
const BOOL_11_RE = /^(?:y|Y|yes|Yes|YES|n|N|no|No|NO|true|True|TRUE|false|False|FALSE|on|On|ON|off|Off|OFF)$/
const INT_11_RE = /^[-+]?(?:0b[0-1_]+|0o?[0-7_]+|[0-9][0-9_]*|0x[0-9a-fA-F_]+|[1-9][0-9_]*(?::[0-5]?[0-9])+)$/
const FLOAT_11_RE =
  /^[-+]?(?:[0-9][0-9_]*(?:\.[0-9_]*(?:[eE][-+]?[0-9]+)?|[eE][-+]?[0-9]+)|\.[0-9_]+(?:[eE][-+]?[0-9]+)?|[0-9][0-9_]*(?::[0-5]?[0-9])+\.[0-9_]*)$/
const TIMESTAMP_11_RE =
  /^[0-9][0-9][0-9][0-9]-[0-9][0-9]?-[0-9][0-9]?(?:(?:[Tt]|[ \t]+)[0-9][0-9]?:[0-9][0-9]:[0-9][0-9](?:\.[0-9]*)?(?:[ \t]*(?:Z|[-+][0-9][0-9]?(?::?[0-9][0-9])?))?)?$/

/**
 * Returns true if a string value would be resolved as a non-string type by a
 * YAML 1.1 parser.
 *
 * **Details**
 *
 * The delta over the YAML 1.2 Core Schema patterns: null spellings are
 * identical in both editions (and already covered there), so only the
 * boolean, integer, float and timestamp families are tested here.
 *
 * **Example** (Spot YAML 1.1 coercions)
 *
 * ```ts
 * import { wouldBeResolved11 } from "./stringifier.ts"
 *
 * wouldBeResolved11("on") // => true
 * wouldBeResolved11("1:30") // => true
 * wouldBeResolved11("redis") // => false
 * ```
 *
 * @category predicates
 */
export function wouldBeResolved11(s: string): boolean {
  return matchesAny(YAML_11_RES, s)
}

const FLOAT_11_REFERENCE_RE = /^[-+]?(?:[0-9][0-9_]*)?(?:\.[0-9_]*)?[eE][-+]?[0-9]+$|^[-+]?(?:[0-9][0-9_]*)?\.[0-9_]*$/
const SEXAGESIMAL_11_REFERENCE_RE = /^[-+]?[0-9][0-9_]*(?::[0-5]?[0-9])+(?:\.[0-9_]*)?$/

const YAML_11_RES: ReadonlyArray<RegExp> = [
  BOOL_11_RE,
  INT_11_RE,
  FLOAT_11_RE,
  FLOAT_11_REFERENCE_RE,
  SEXAGESIMAL_11_REFERENCE_RE,
  TIMESTAMP_11_RE
]

const C_FLOW_INDICATOR_SECTION_7_3_3 = /[,[\]{}]/

const requiresQuoting: {
  (ignoreType?: boolean, quoteCompat?: QuoteCompat, inFlow?: boolean, plainTab?: boolean): (s: string) => boolean
  (s: string, ignoreType?: boolean, quoteCompat?: QuoteCompat, inFlow?: boolean, plainTab?: boolean): boolean
} = dual(
  (args) => P.isString(args[0]),
  (s: string, ignoreType?: boolean, quoteCompat?: QuoteCompat, inFlow?: boolean, plainTab?: boolean): boolean =>
    Str.isEmpty(s) ||
    (inFlow === true && C_FLOW_INDICATOR_SECTION_7_3_3.test(s)) ||
    wouldBeCoerced(s, ignoreType === true, quoteCompat) ||
    hasUnsafeLeadingIndicator(s) ||
    hasAmbiguousPlainSyntax(s) ||
    hasUnplainableChar(s, plainTab === true)
)

const wouldBeCoerced: {
  (s: string, tagOverridesResolution: boolean, quoteCompat: QuoteCompat | undefined): boolean
  (tagOverridesResolution: boolean, quoteCompat: QuoteCompat | undefined): (s: string) => boolean
} = dual(3, (s: string, tagOverridesResolution: boolean, quoteCompat: QuoteCompat | undefined): boolean => {
  if (tagOverridesResolution) return false
  return wouldCoreSchemaResolveAsNonString(s) || (quoteCompat === "yaml-1.1" && wouldBeResolved11(s))
})

const isBlankChar = (c: string | undefined): boolean => c === " " || c === "\t"

const OPENS_PLAIN_UNLESS_FOLLOWED_BY_WHITESPACE: ReadonlyArray<string> = [":", "?", "-"]

function hasUnsafeLeadingIndicator(s: string): boolean {
  const first = Str.slice(0, 1)(s)
  if (isBlankChar(first)) return true
  if (!Str.includes(first)(INDICATOR_CHARS)) return false
  if (!A.contains(OPENS_PLAIN_UNLESS_FOLLOWED_BY_WHITESPACE, first)) return true
  return s.length === 1 || isBlankChar(s[1])
}

const hasDocumentMarkerPrefixAmbiguousAtLineStart = (s: string): boolean =>
  Str.startsWith("---")(s) || Str.startsWith("...")(s)

const hasMappingValueIndicator = (s: string): boolean =>
  Str.includes(": ")(s) || Str.includes(":\t")(s) || Str.endsWith(":")(s)

const hasCommentIndicator = (s: string): boolean => Str.includes(" #")(s) || Str.includes("\t#")(s)

function hasAmbiguousPlainSyntax(s: string): boolean {
  return (
    hasDocumentMarkerPrefixAmbiguousAtLineStart(s) ||
    hasMappingValueIndicator(s) ||
    hasCommentIndicator(s) ||
    isBlankChar(Str.slice(-1)(s))
  )
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-quote-fallback-defaults.md
const c0ExceptLf = /[\x00-\x09\x0b-\x1f]/
const c0ExceptLfAndTab = /[\x00-\x08\x0b-\x1f]/

const hasUnplainableChar: {
  (s: string, plainTab: boolean): boolean
  (plainTab: boolean): (s: string) => boolean
} = dual(2, (s: string, plainTab: boolean): boolean => {
  const unsafe = plainTab ? c0ExceptLfAndTab : c0ExceptLf
  for (let i = 0; i < s.length; i++) {
    const ch = Str.slice(i, i + 1)(s)
    if (unsafe.test(ch)) return true
  }
  return false
})

function hasNonAscii(s: string): boolean {
  for (let i = 0; i < s.length; i++) {
    if (Str.slice(i, i + 1)(s) > "~") return true
  }
  return false
}

/**
 * Renders a string scalar using double-quote style.
 *
 * **Details**
 *
 * When `canonical` is true, non-ASCII characters are escaped as `\uXXXX`
 * (or `\UXXXXXXXX` for supplementary plane) and C0 control characters use
 * named escapes where YAML 1.2 defines them (`\b`, `\0`, `\a`, `\v`, `\e`).
 *
 * **Example** (Escape a line break in a quoted scalar)
 *
 * ```ts
 * import { renderDoubleQuoted } from "./stringifier.ts"
 *
 * renderDoubleQuoted("hello\nworld", false) // => "\"hello\\nworld\""
 * ```
 *
 * @category formatting
 */
export const renderDoubleQuoted: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Escape a line break in a quoted scalar in a pipe)
   *
   * ```ts
   * import { renderDoubleQuoted } from "./stringifier.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe("hello\nworld", renderDoubleQuoted(false)) // => "\"hello\\nworld\""
   * ```
   */
  (canonical: boolean): (s: string) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Escape a line break in a quoted scalar)
   *
   * ```ts
   * import { renderDoubleQuoted } from "./stringifier.ts"
   *
   * renderDoubleQuoted("hello\nworld", false) // => "\"hello\\nworld\""
   * ```
   */
  (s: string, canonical: boolean): string
} = dual(2, (s: string, canonical: boolean): string => {
  const escaped = pipe(
    s,
    Str.replace(/\\/g, "\\\\"),
    Str.replace(/"/g, '\\"'),
    Str.replace(/\n/g, "\\n"),
    Str.replace(/\r/g, "\\r"),
    Str.replace(/\t/g, "\\t")
  )
  return `"${replaceWith(canonical ? CANONICAL_ESCAPED_CODE_POINT : C0_NOT_ALREADY_ESCAPED_BY_NAME, escapeDoubleQuotedChar)(escaped)}"`
})

const C0_NOT_ALREADY_ESCAPED_BY_NAME = /[\x00-\x08\x0b\x0c\x0e-\x1f]/g

const CANONICAL_ESCAPED_CODE_POINT = /[\x00-\x08\x0b\x0c\x0e-\x1f]|[^\x00-\x7e]/gu

const YAML_1_2_NAMED_C0_ESCAPES_BY_CODE: R.ReadonlyRecord<string, string> = {
  "0": "0",
  "7": "a",
  "8": "b",
  "11": "v",
  "12": "f",
  "27": "e"
}

function escapeDoubleQuotedChar(ch: string): string {
  return O.match(Str.charCodeAt(0)(ch), { onNone: () => "\\0", onSome: escapeCharCode(ch) })
}

const capitalHex = (code: number): string => capitals(code.toString(16))

const escapeCharCode: {
  (code: number, ch: string): string
  (ch: string): (code: number) => string
} = dual(2, (code: number, ch: string): string => {
  if (isControlChar(code))
    return O.match(R.get(YAML_1_2_NAMED_C0_ESCAPES_BY_CODE, String(code)), {
      onNone: () => `\\x${Str.padStart(2, "0")(code.toString(16))}`,
      onSome: (letter) => `\\${letter}`
    })
  return ch.length === 2
    ? `\\U${Str.padStart(8, "0")(Str.codePointAt(0)(ch).pipe(O.match({ onNone: () => capitalHex(code), onSome: capitalHex })))}`
    : `\\u${Str.padStart(4, "0")(capitalHex(code))}`
})

/**
 * Renders a string scalar using single-quote style.
 *
 * **Example** (Escape an apostrophe in a quoted scalar)
 *
 * ```ts
 * import { renderSingleQuoted } from "./stringifier.ts"
 *
 * renderSingleQuoted("it's YAML") // => "'it''s YAML'"
 * ```
 *
 * @category formatting
 */
export function renderSingleQuoted(s: string): string {
  return `'${Str.replaceAll("'", "''")(s)}'`
}

/**
 * The quote character the plain-scalar fallback uses for `s` under
 * `quoteStyle`: `"Single"` and `"Double"` name it outright, while `"Auto"`
 * picks it per value like the `yaml` npm package's default
 * (`singleQuote: null`), single quotes for a value holding `"` and no `'` and double quotes
 * otherwise, so neither quote has to be escaped where one choice avoids it.
 *
 * **Example** (Pick the quote for a value under `Auto`)
 *
 * ```ts
 * import { fallbackQuoteStyle } from "./stringifier.ts"
 *
 * fallbackQuoteStyle('say "hi"', "Auto") // => "single"
 * fallbackQuoteStyle("it's", "Auto") // => "double"
 * fallbackQuoteStyle("it's", "Single") // => "single"
 * ```
 *
 * @category formatting
 */
export const fallbackQuoteStyle: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Pick the quote for a value under `Auto` in a pipe)
   *
   * ```ts
   * import { fallbackQuoteStyle } from "./stringifier.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe('say "hi"', fallbackQuoteStyle("Auto")) // => "single"
   * fallbackQuoteStyle("it's", "Auto") // => "double"
   * fallbackQuoteStyle("it's", "Single") // => "single"
   * ```
   */
  (quoteStyle: QuoteStyle): (s: string) => "single" | "double"
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Pick the quote for a value under `Auto`)
   *
   * ```ts
   * import { fallbackQuoteStyle } from "./stringifier.ts"
   *
   * fallbackQuoteStyle('say "hi"', "Auto") // => "single"
   * fallbackQuoteStyle("it's", "Auto") // => "double"
   * fallbackQuoteStyle("it's", "Single") // => "single"
   * ```
   */
  (s: string, quoteStyle: QuoteStyle): "single" | "double"
} = dual(2, (s: string, quoteStyle: QuoteStyle): "single" | "double" =>
  QuoteStyle.match(quoteStyle, {
    Single: () => "single" as const,
    Double: () => "double" as const,
    Auto: () => (Str.includes('"')(s) && !Str.includes("'")(s) ? ("single" as const) : ("double" as const))
  })
)

const ParentPosition = LiteralKit(["BlockMapValue", "BlockSeqItem"]).pipe(
  $I.annotate("ParentPosition", { description: "The block parent position that controls scalar header rendering." })
)
type ParentPosition = typeof ParentPosition.Type

class StringRenderContext extends S.Opaque<StringRenderContext, { readonly brand: unique symbol }>()(
  S.Struct({
    s: S.String.pipe(S.annotateKey({ description: "The resolved scalar value to render." })),
    indent: S.String.pipe(S.annotateKey({ description: "Whitespace prepended to scalar continuation lines." })),
    ignoreType: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether an explicit tag prevents implicit type coercion."
      })
    ),
    canonical: S.Boolean.pipe(S.annotateKey({ description: "Whether canonical presentation rules apply." })),
    explicitChomp: S.UndefinedOr(ScalarChomp).pipe(
      S.annotateKey({
        description: "The source block chomping indicator, when present."
      })
    ),
    parentPosition: S.UndefinedOr(ParentPosition).pipe(
      S.annotateKey({
        description: "The enclosing block entry position, when present."
      })
    ),
    quoteStyle: QuoteStyle.pipe(S.annotateKey({ description: "The preferred quoting fallback for plain scalars." })),
    fidelity: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether redundant source header indicators are preserved."
      })
    ),
    fidelityIndent: S.UndefinedOr(S.Finite).pipe(
      S.annotateKey({
        description: "The source indentation indicator preserved in fidelity mode."
      })
    ),
    quoteCompat: S.UndefinedOr(QuoteCompat).pipe(
      S.annotateKey({
        description: "The optional foreign dialect whose implicit coercions require quoting."
      })
    ),
    inFlow: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether flow collection syntax constrains scalar rendering."
      })
    )
  }).pipe($I.annotate("StringRenderContext", { description: "Resolved presentation settings for one string scalar." }))
) {}

const stringStyleRenderers: Record<ScalarStyle, (input: StringRenderContext) => string> = {
  plain: ({ s, ignoreType, quoteCompat, inFlow, canonical, quoteStyle }) => {
    if (requiresQuoting(s, ignoreType, quoteCompat, inFlow, quoteStyle === "Auto")) {
      // https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-quote-fallback-defaults.md
      if (quoteStyle !== "Auto" && Str.includes("\t")(s)) {
        return renderDoubleQuoted(s, canonical)
      }
      return fallbackQuoteStyle(s, quoteStyle) === "double" ? renderDoubleQuoted(s, canonical) : renderSingleQuoted(s)
    }
    return s
  },
  "single-quoted": ({ s }) => renderSingleQuoted(s),
  "double-quoted": ({ s, canonical }) => renderDoubleQuoted(s, canonical),
  "block-literal": ({ s, indent, explicitChomp, parentPosition, fidelity, fidelityIndent, canonical }) =>
    O.match(
      blockLiteralHeader(s, {
        indent,
        explicitChomp,
        parentPosition,
        preserveKeep: fidelity,
        explicitIndent: fidelityIndent
      }),
      { onNone: () => renderDoubleQuoted(s, canonical), onSome: formatBlockLiteral(s, indent) }
    ),
  "block-folded": ({ s, indent, explicitChomp, fidelity, fidelityIndent, canonical }) =>
    O.match(
      blockFoldedHeader(s, {
        indent,
        explicitChomp: fidelity ? explicitChomp : undefined,
        explicitIndent: fidelityIndent
      }),
      { onNone: () => renderDoubleQuoted(s, canonical), onSome: formatBlockFolded(s, indent) }
    )
}

const renderString: {
  (
    style: ScalarStyle,
    indent: string,
    ignoreType: boolean,
    canonical: boolean,
    explicitChomp: ScalarChomp | undefined,
    parentPosition: ParentPosition | undefined,
    quoteStyle: QuoteStyle,
    explicitIndent: number | undefined,
    quoteCompat: QuoteCompat | undefined,
    inFlow: boolean,
    nested?: boolean
  ): (s: string) => string
  (
    s: string,
    style: ScalarStyle,
    indent: string,
    ignoreType: boolean,
    canonical: boolean,
    explicitChomp: ScalarChomp | undefined,
    parentPosition: ParentPosition | undefined,
    quoteStyle: QuoteStyle,
    explicitIndent: number | undefined,
    quoteCompat: QuoteCompat | undefined,
    inFlow: boolean,
    nested?: boolean
  ): string
} = dual(
  (args) => P.isString(args[2]),
  (
    s: string,
    style: ScalarStyle,
    indent: string,
    ignoreType: boolean,
    canonical: boolean,
    explicitChomp: ScalarChomp | undefined,
    parentPosition: ParentPosition | undefined,
    quoteStyle: QuoteStyle,
    explicitIndent: number | undefined,
    quoteCompat: QuoteCompat | undefined,
    inFlow: boolean,
    nestedArg?: boolean
  ): string => {
    const nested = nestedArg === true
    // https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-block-scalar-header-emission.md
    const fidelity = !canonical
    const input: StringRenderContext = StringRenderContext.make({
      s,
      indent,
      ignoreType,
      canonical,
      explicitChomp,
      parentPosition,
      quoteStyle,
      fidelity,
      fidelityIndent: fidelity ? explicitIndent : undefined,
      quoteCompat,
      inFlow
    })
    if (mustDoubleQuoteString(s, style, inFlow)) return renderDoubleQuoted(s, canonical)
    return Str.includes("\n")(s) ? renderMultilineString(input, style, nested) : renderSingleLineString(input, style)
  }
)

const isBlockStyle = (style: ScalarStyle): boolean => style === "block-literal" || style === "block-folded"

const crOrC0EscapedUnderEveryStyle = /[\x00-\x08\x0b-\x1f]/

const mustDoubleQuoteString: {
  (s: string, style: ScalarStyle, inFlow: boolean): boolean
  (style: ScalarStyle, inFlow: boolean): (s: string) => boolean
} = dual(3, (s: string, style: ScalarStyle, inFlow: boolean): boolean => {
  const newlineOrBlockStyleInFlow = inFlow && (Str.includes("\n")(s) || isBlockStyle(style))
  if (newlineOrBlockStyleInFlow) return true
  for (let i = 0; i < s.length; i++) {
    const ch = Str.slice(i, i + 1)(s)
    if (crOrC0EscapedUnderEveryStyle.test(ch)) return true
  }
  return false
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-canonical-mode-libyaml-scalars.md
const multilineNeedsDoubleQuote: {
  (s: string, style: ScalarStyle, canonical: boolean): boolean
  (style: ScalarStyle, canonical: boolean): (s: string) => boolean
} = dual(3, (s: string, style: ScalarStyle, canonical: boolean): boolean => {
  const blockStyle = isBlockStyle(style)
  const spacesAndNewlinesOnly = /^[\n ]*$/.test(s)
  if (!blockStyle && spacesAndNewlinesOnly) return true
  return canonical && blockStyle && (hasInteriorTrailingWhitespace(s) || hasNewlineSpacesTab(s))
})

const renderMultilineString: {
  (input: StringRenderContext, style: ScalarStyle, nested: boolean): string
  (style: ScalarStyle, nested: boolean): (input: StringRenderContext) => string
} = dual(3, (input: StringRenderContext, style: ScalarStyle, nested: boolean): string => {
  if (multilineNeedsDoubleQuote(input.s, style, input.canonical)) return renderDoubleQuoted(input.s, input.canonical)
  return multilineStyleRenderers[style](input, nested)
})

const renderPlainMultiline: {
  (input: StringRenderContext, nested: boolean): string
  (nested: boolean): (input: StringRenderContext) => string
} = dual(2, (input: StringRenderContext, nested: boolean): string =>
  input.canonical ? renderCanonicalMultiline(input, nested) : stringStyleRenderers["block-literal"](input)
)

const multilineStyleRenderers: Record<ScalarStyle, (input: StringRenderContext, nested: boolean) => string> = {
  plain: renderPlainMultiline,
  "single-quoted": renderPlainMultiline,
  "double-quoted": ({ s, canonical }) => renderDoubleQuoted(s, canonical),
  "block-literal": (input) => stringStyleRenderers["block-literal"](input),
  "block-folded": (input) => stringStyleRenderers["block-folded"](input)
}

const renderCanonicalMultiline: {
  ({ s, indent, canonical }: StringRenderContext, nested: boolean): string
  (nested: boolean): ({ s, indent, canonical }: StringRenderContext) => string
} = dual(2, ({ s, indent, canonical }: StringRenderContext, nested: boolean): string => {
  if ((nested && Str.endsWith("\n")(s)) || /\n[ \t]/.test(s)) return renderDoubleQuoted(s, canonical)
  return O.match(singleQuotedMultilineSource(s), {
    onNone: () => renderDoubleQuoted(s, canonical),
    onSome: formatSingleQuotedMultiline(indent)
  })
})

const renderSingleLineString: {
  (input: StringRenderContext, style: ScalarStyle): string
  (style: ScalarStyle): (input: StringRenderContext) => string
} = dual(2, (input: StringRenderContext, style: ScalarStyle): string => {
  const { s, canonical } = input
  if (canonical && hasNonAscii(s)) return renderDoubleQuoted(s, true)
  if (Str.isEmpty(s) && isBlockStyle(style)) return renderDoubleQuoted(s, canonical)
  return stringStyleRenderers[style](input)
})

function endsWithKeepChomp(rendered: string): boolean {
  return Str.match(/[|>][1-9]?[+-]?$|[|>][1-9]?[+-]?(?=\n)/g)(rendered).pipe(
    O.flatMap(A.last),
    O.exists(Str.includes("+"))
  )
}

function renderNumber(n: number): string {
  if (Number.isNaN(n)) return ".nan"
  if (n === Number.POSITIVE_INFINITY) return ".inf"
  if (n === Number.NEGATIVE_INFINITY) return "-.inf"
  return String(n)
}

const detectCircular: {
  (value: object, seen: object[]): Result.Result<void, StringifyFailure>
  (seen: object[]): (value: object) => Result.Result<void, StringifyFailure>
} = dual(2, (value: object, seen: object[]): Result.Result<void, StringifyFailure> =>
  A.some(seen, (ancestor) => ancestor === value)
    ? Result.fail(
        StringifyFailure.make({ message: "Circular reference detected", reason: "Circular reference detected" })
      )
    : Result.void
)

const SeenStack = S.declare((u: unknown): u is Array<object> => A.isArray(u)).pipe(
  $I.annotate("SeenStack", { description: "Ancestor objects scanned for cycles, held by reference." })
)

class StringifyContext extends S.Opaque<StringifyContext, { readonly brand: unique symbol }>()(
  S.Struct({
    indent: IndentWidth.pipe(S.annotateKey({ description: "The number of spaces per indentation level." })),
    lineWidth: S.Finite.pipe(
      S.annotateKey({
        description: "The preferred output width, with nonpositive values disabling folding."
      })
    ),
    defaultScalarStyle: ScalarStyle.pipe(
      S.annotateKey({
        description: "The presentation style for value-path string scalars."
      })
    ),
    defaultCollectionStyle: CollectionStyle.pipe(
      S.annotateKey({
        description: "The default block or flow collection presentation."
      })
    ),
    sortKeys: S.Boolean.pipe(S.annotateKey({ description: "Whether mapping entries are sorted lexically." })),
    indentSequences: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether sequences under mappings receive an extra indentation level."
      })
    ),
    quoteStyle: QuoteStyle.pipe(S.annotateKey({ description: "The quoting fallback for plain scalars." })),
    quoteCompat: S.UndefinedOr(QuoteCompat).pipe(
      S.annotateKey({
        description: "The optional foreign dialect whose coercions require quoting."
      })
    ),
    forceDefaultStyles: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether canonical rendering replaces source presentation."
      })
    ),
    seen: SeenStack.pipe(
      S.annotateKey({
        description: "The mutable ancestor stack scanned by reference for cycle detection."
      })
    ),
    parentPosition: S.optionalKey(ParentPosition).pipe(
      S.annotateKey({
        description: "The current node's enclosing block entry position."
      })
    ),
    inFlow: S.Boolean.pipe(S.annotateKey({ description: "Whether the current node is inside a flow collection." }))
  }).pipe(
    $I.annotate("StringifyContext", {
      description: "Resolved stringify options and traversal state shared by recursive renderers."
    })
  )
) {}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-quote-fallback-defaults.md
function createContext(options: StringifyOptionsInput): StringifyContext {
  return StringifyContext.make({
    indent: options.indent,
    lineWidth: options.lineWidth,
    defaultScalarStyle: options.defaultScalarStyle,
    defaultCollectionStyle: options.defaultCollectionStyle,
    sortKeys: options.sortKeys,
    indentSequences: options.indentSequences,
    quoteStyle: options.quoteStyle,
    quoteCompat: options.quoteCompat,
    forceDefaultStyles: options.forceDefaultStyles,
    seen: [],
    inFlow: options.inFlow
  })
}

const stringifyUnindentedLines: {
  (ctx: StringifyContext, depth: number, allowFold?: boolean): (value: unknown) => Rendered
  (value: unknown, ctx: StringifyContext, depth: number, allowFold?: boolean): Rendered
} = dual(
  (args) => P.isObjectKeyword(args[1]),
  (value: unknown, ctx: StringifyContext, depth: number, allowFold?: boolean): Rendered => {
    if (depth > MAX_NESTING_DEPTH) return Result.fail(StringifyDepthExceeded.new())
    if (P.isString(value)) return Result.succeed(stringifyStringLines(value, ctx, depth, allowFold !== false))
    if (A.isArray(value)) return withAncestor(value, ctx, () => stringifyArrayLines(value, ctx, depth))
    if (P.isObject(value)) return withAncestor(value, ctx, () => stringifyObjectLines(value, ctx, depth))
    return Result.succeed([renderPrimitiveValue(value)])
  }
)

function renderPrimitiveValue(value: unknown): string {
  if (P.isNull(value) || P.isUndefined(value)) return "null"
  if (P.isBoolean(value)) return value ? "true" : "false"
  if (P.isNumber(value)) return renderNumber(value)
  if (P.isBigInt(value)) return value.toString()
  return renderDoubleQuoted(scalarText(value), false)
}

const stringifyStringLines: {
  (value: string, ctx: StringifyContext, depth: number, allowFold: boolean): string[]
  (ctx: StringifyContext, depth: number, allowFold: boolean): (value: string) => string[]
} = dual(4, (value: string, ctx: StringifyContext, depth: number, allowFold: boolean): string[] => {
  const indentStr = Str.repeat(ctx.indent)(" ")
  const rendered = renderString(
    value,
    ctx.defaultScalarStyle,
    indentStr,
    false,
    ctx.forceDefaultStyles,
    undefined,
    undefined,
    ctx.quoteStyle,
    undefined,
    ctx.quoteCompat,
    ctx.inFlow,
    depth > 0
  )
  const foldsOnlyInBlockContextWithPositiveWidth = allowFold && ctx.lineWidth > 0
  const folded = foldsOnlyInBlockContextWithPositiveWidth
    ? foldRenderedScalar(rendered, indentStr, ctx.lineWidth)
    : rendered
  return Str.split("\n")(folded)
})

const withAncestor: {
  (value: object, ctx: StringifyContext, render: () => Rendered): Rendered
  (ctx: StringifyContext, render: () => Rendered): (value: object) => Rendered
} = dual(3, (value: object, ctx: StringifyContext, render: () => Rendered): Rendered =>
  Result.flatMap(detectCircular(value, ctx.seen), () => {
    ctx.seen.push(value)
    const rendered = render()
    ctx.seen.pop()
    return rendered
  })
)

const continuationLinesAlreadyIndented: {
  (first: string, value: unknown): boolean
  (value: unknown): (first: string) => boolean
} = dual(
  2,
  (first: string, value: unknown): boolean =>
    Str.startsWith("|")(first) || Str.startsWith(">")(first) || P.isString(value)
)

const stringifyArrayLines: {
  (arr: unknown[], ctx: StringifyContext, depth: number): Rendered
  (ctx: StringifyContext, depth: number): (arr: unknown[]) => Rendered
} = dual(3, (arr: unknown[], ctx: StringifyContext, depth: number): Rendered =>
  Result.gen(function* () {
    if (A.isReadonlyArrayEmpty(arr)) {
      return ["[]"]
    }

    if (ctx.defaultCollectionStyle === "flow") {
      const flowCtx: StringifyContext = StringifyContext.make(Struct.assign(ctx, { inFlow: true }))
      const items: string[] = []
      for (const item of arr) {
        items.push(A.join(yield* stringifyUnindentedLines(item, flowCtx, depth + 1, false), " "))
      }
      return [`[${A.join(items, ", ")}]`]
    }

    const pad = Str.repeat(ctx.indent)(" ")
    const lines: string[] = []
    for (const item of arr) {
      pushBlockSeqItem(lines, item, yield* stringifyUnindentedLines(item, ctx, depth + 1), pad)
    }
    return lines
  })
)

const pushBlockSeqItem: {
  (lines: string[], item: unknown, itemLines: ReadonlyArray<string>, pad: string): void
  (item: unknown, itemLines: ReadonlyArray<string>, pad: string): (lines: string[]) => void
} = dual(4, (lines: string[], item: unknown, itemLines: ReadonlyArray<string>, pad: string): void => {
  const first = A.getUnsafe(itemLines, 0)
  lines.push(`- ${first}`)
  const asIs = continuationLinesAlreadyIndented(first, item)
  for (let i = 1; i < itemLines.length; i++) {
    const line = A.getUnsafe(itemLines, i)
    lines.push(asIs ? line : `${pad}${line}`)
  }
})

function mustStartBelowKeyColon(value: unknown): boolean {
  if (A.isArray(value) && A.isReadonlyArrayNonEmpty(value)) return true
  if (P.isObjectKeyword(value) && !P.isFunction(value) && !A.isArray(value) && !R.isEmptyReadonlyRecord(value))
    return true
  return false
}

const stringifyObjectLines: {
  (obj: Record<string, unknown>, ctx: StringifyContext, depth: number): Rendered
  (ctx: StringifyContext, depth: number): (obj: Record<string, unknown>) => Rendered
} = dual(3, (obj: Record<string, unknown>, ctx: StringifyContext, depth: number): Rendered =>
  Result.gen(function* () {
    const keys = ctx.sortKeys ? A.sort(R.keys(obj), Order.String) : R.keys(obj)
    if (A.isReadonlyArrayEmpty(keys)) {
      return ["{}"]
    }
    if (ctx.defaultCollectionStyle === "flow") return [yield* renderFlowObject(obj, keys, ctx, depth)]
    const pad = Str.repeat(ctx.indent)(" ")
    const lines: string[] = []
    for (const k of keys) {
      yield* pushBlockObjectEntry(lines, k, obj[k], ctx, depth, pad)
    }
    return lines
  })
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-quote-fallback-defaults.md
const renderPlainKey: {
  (k: string, ctx: StringifyContext, inFlow: boolean): string
  (ctx: StringifyContext, inFlow: boolean): (k: string) => string
} = dual(3, (k: string, ctx: StringifyContext, inFlow: boolean): string =>
  renderString(k, "plain", "", false, false, undefined, undefined, ctx.quoteStyle, undefined, ctx.quoteCompat, inFlow)
)

const flowMappingText = (pairs: ReadonlyArray<string>): string => {
  const [open, close] = ["{", "}"]
  return `${open}${A.join(pairs, ", ")}${close}`
}

const renderFlowObject: {
  (
    obj: Record<string, unknown>,
    keys: ReadonlyArray<string>,
    ctx: StringifyContext,
    depth: number
  ): Result.Result<string, StringifyError>
  (
    keys: ReadonlyArray<string>,
    ctx: StringifyContext,
    depth: number
  ): (obj: Record<string, unknown>) => Result.Result<string, StringifyError>
} = dual(
  4,
  (
    obj: Record<string, unknown>,
    keys: ReadonlyArray<string>,
    ctx: StringifyContext,
    depth: number
  ): Result.Result<string, StringifyError> =>
    Result.gen(function* () {
      const flowCtx: StringifyContext = StringifyContext.make(Struct.assign(ctx, { inFlow: true }))
      const pairs: string[] = []
      for (const k of keys) {
        const keyStr = renderPlainKey(k, ctx, true)
        const valStr = A.join(yield* stringifyUnindentedLines(obj[k], flowCtx, depth + 1, false), " ")
        pairs.push(`${keyStr}: ${valStr}`)
      }
      return flowMappingText(pairs)
    })
)

const renderSingleLineBlockKey: {
  (k: string, ctx: StringifyContext): string
  (ctx: StringifyContext): (k: string) => string
} = dual(2, (k: string, ctx: StringifyContext): string =>
  Str.includes("\n")(k) ? renderDoubleQuoted(k, ctx.forceDefaultStyles) : renderPlainKey(k, ctx, false)
)

const pushBlockObjectEntry: {
  (
    lines: string[],
    k: string,
    val: unknown,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError>
  (
    k: string,
    val: unknown,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<void, StringifyError>
} = dual(
  6,
  (
    lines: string[],
    k: string,
    val: unknown,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError> => {
    const keyStr = renderSingleLineBlockKey(k, ctx)
    return Result.map(stringifyUnindentedLines(val, ctx, depth + 1), (valLines) => {
      if (keyStr.length > IMPLICIT_KEY_MAX_LENGTH) {
        pushExplicitObjectEntry(lines, keyStr, val, valLines)
      } else if (valLines.length === 1 && !mustStartBelowKeyColon(val)) {
        lines.push(`${keyStr}: ${valLines[0]}`)
      } else {
        pushBlockObjectValue(lines, keyStr, val, valLines, ctx, pad)
      }
    })
  }
)

const pushExplicitObjectEntry: {
  (lines: string[], keyStr: string, val: unknown, valLines: ReadonlyArray<string>): void
  (keyStr: string, val: unknown, valLines: ReadonlyArray<string>): (lines: string[]) => void
} = dual(4, (lines: string[], keyStr: string, val: unknown, valLines: ReadonlyArray<string>): void => {
  lines.push(`? ${keyStr}`)
  const first = A.getUnsafe(valLines, 0)
  lines.push(`: ${first}`)
  const asIs = continuationLinesAlreadyIndented(first, val)
  for (let i = 1; i < valLines.length; i++) {
    const line = A.getUnsafe(valLines, i)
    lines.push(asIs || Str.isEmpty(line) ? line : `${EXPLICIT_COMPACT_PAD}${line}`)
  }
})

const pushBlockObjectValue: {
  (
    lines: string[],
    keyStr: string,
    val: unknown,
    valLines: ReadonlyArray<string>,
    ctx: StringifyContext,
    pad: string
  ): void
  (
    keyStr: string,
    val: unknown,
    valLines: ReadonlyArray<string>,
    ctx: StringifyContext,
    pad: string
  ): (lines: string[]) => void
} = dual(
  6,
  (
    lines: string[],
    keyStr: string,
    val: unknown,
    valLines: ReadonlyArray<string>,
    ctx: StringifyContext,
    pad: string
  ): void => {
    const first = A.getUnsafe(valLines, 0)
    if (continuationLinesAlreadyIndented(first, val)) {
      lines.push(`${keyStr}: ${first}`)
      pushAll(lines, A.drop(valLines, 1))
      return
    }
    lines.push(`${keyStr}:`)
    const compactSeqValue = A.isArray(val) && A.isReadonlyArrayNonEmpty(val)
    for (const vl of valLines) {
      const isBlankBodyLine = Str.isEmpty(vl)
      lines.push(!compactSeqValue || (ctx.indentSequences && !isBlankBodyLine) ? `${pad}${vl}` : vl)
    }
  }
)

const YAML_TAG_PREFIX = "tag:yaml.org,2002:"

function buildTagMap(directives: ReadonlyArray<RawDirective>): MutableHashMap.MutableHashMap<string, string> {
  const map = MutableHashMap.empty<string, string>()
  for (const d of directives) {
    if (d.name === "TAG" && d.parameters.length >= 2) {
      const entry6 = A.getUnsafe(d.parameters, 0)
      const entry7 = A.getUnsafe(d.parameters, 1)
      MutableHashMap.set(map, entry6, entry7)
    }
  }
  return map
}

const canonicalTagUri = (uri: string): string =>
  Str.startsWith(YAML_TAG_PREFIX)(uri) ? `!!${Str.slice(YAML_TAG_PREFIX.length)(uri)}` : `!<${uri}>`

const normalizeTag: {
  (tag: string, tagMap: MutableHashMap.MutableHashMap<string, string>): string
  (tagMap: MutableHashMap.MutableHashMap<string, string>): (tag: string) => string
} = dual(2, (tag: string, tagMap: MutableHashMap.MutableHashMap<string, string>): string => {
  if (Str.startsWith("!<")(tag) && Str.endsWith(">")(tag)) return normalizeVerbatimTag(tag)
  if (Str.startsWith("!!")(tag)) return normalizeSecondaryTag(tag, tagMap)
  return O.match(handleTagUri(tag, tagMap), { onNone: () => tag, onSome: canonicalTagUri })
})

function normalizeVerbatimTag(tag: string): string {
  const uri = Str.slice(2, -1)(tag)
  if (Str.startsWith(YAML_TAG_PREFIX)(uri)) return `!!${Str.slice(YAML_TAG_PREFIX.length)(uri)}`
  return Str.startsWith("!")(uri) ? uri : tag
}

const normalizeSecondaryTag: {
  (tag: string, tagMap: MutableHashMap.MutableHashMap<string, string>): string
  (tagMap: MutableHashMap.MutableHashMap<string, string>): (tag: string) => string
} = dual(2, (tag: string, tagMap: MutableHashMap.MutableHashMap<string, string>): string =>
  tagPrefixFor(tagMap, "!!").pipe(
    O.filter((prefix) => prefix !== YAML_TAG_PREFIX),
    O.match({
      onNone: () => tag,
      onSome: (customPrefix) => `!<${customPrefix}${Str.slice(2)(tag)}>`
    })
  )
)

const handleTagUri: {
  (tag: string, tagMap: MutableHashMap.MutableHashMap<string, string>): O.Option<string>
  (tagMap: MutableHashMap.MutableHashMap<string, string>): (tag: string) => O.Option<string>
} = dual(2, (tag: string, tagMap: MutableHashMap.MutableHashMap<string, string>): O.Option<string> => {
  const named = O.flatMap(splitNamedHandle(tag), ([handle, suffix]) =>
    tagMap.pipe(
      tagPrefixFor(handle),
      O.map((prefix) => prefix + suffix)
    )
  )
  if (O.isSome(named) || !isPrimaryHandleTag(tag)) return named
  return tagMap.pipe(
    tagPrefixFor("!"),
    O.map((prefix) => prefix + Str.slice(1)(tag))
  )
})

const retaggedFields = ({
  node,
  tagMap
}: {
  readonly node: YamlScalar | YamlMap | YamlSeq
  readonly tagMap: MutableHashMap.MutableHashMap<string, string>
}) => ({
  ...(P.isNotUndefined(node.tag) && Str.isNonEmpty(node.tag) ? { tag: normalizeTag(node.tag, tagMap) } : {}),
  ...O.getSomesStruct({
    anchor: O.fromUndefinedOr(node.anchor),
    commentBefore: O.fromUndefinedOr(node.commentBefore),
    comment: O.fromUndefinedOr(node.comment),
    spaceBefore: O.fromUndefinedOr(node.spaceBefore),
    sourceMultiline: O.fromUndefinedOr(node.sourceMultiline)
  }),
  offset: node.offset,
  length: node.length
})

const uncommentedFields = (node: YamlScalar | YamlMap | YamlSeq) => ({
  ...O.getSomesStruct({
    tag: O.fromUndefinedOr(node.tag),
    anchor: O.fromUndefinedOr(node.anchor),
    sourceMultiline: O.fromUndefinedOr(node.sourceMultiline)
  }),
  offset: node.offset,
  length: node.length
})

const scalarFormFields = (node: YamlScalar) =>
  O.getSomesStruct({
    chomp: O.fromUndefinedOr(node.chomp),
    blockIndent: O.fromUndefinedOr(node.blockIndent),
    raw: O.fromUndefinedOr(node.raw)
  })

const normalizeNodeTags: {
  (node: YamlNode, tagMap: MutableHashMap.MutableHashMap<string, string>): YamlNode
  (tagMap: MutableHashMap.MutableHashMap<string, string>): (node: YamlNode) => YamlNode
} = dual(2, (node: YamlNode, tagMap: MutableHashMap.MutableHashMap<string, string>): YamlNode => {
  if (isYamlScalar(node)) {
    return YamlScalar.make({
      value: node.value,
      style: node.style,
      ...retaggedFields({ node, tagMap }),
      ...scalarFormFields(node)
    })
  }
  if (isYamlMap(node)) {
    return YamlMap.make({
      items: A.map(node.items, (pair) =>
        YamlPair.make({
          key: normalizeNodeTags(pair.key, tagMap),
          value: P.isNotNull(pair.value) ? normalizeNodeTags(pair.value, tagMap) : null
        })
      ),
      style: node.style,
      ...retaggedFields({ node, tagMap })
    })
  }
  if (isYamlSeq(node)) {
    return YamlSeq.make({
      items: A.map(node.items, normalizeNodeTags(tagMap)),
      style: node.style,
      ...retaggedFields({ node, tagMap })
    })
  }
  return node
})

/**
 * Recursively strips all comment fields from AST nodes.
 * **Details**
 *
 * Used when forceDefaultStyles is true to produce canonical output.
 * **Example** (Remove a scalar comment while retaining its value)
 *
 * ```ts
 * import { stripNodeComments } from "./stringifier.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const node = YamlScalar.make({
 *   value: "hello", style: "plain", offset: 0, length: 5, comment: " note"
 * })
 * const stripped = stripNodeComments(node, 0)
 * stripped.comment // => undefined
 * ```
 * @category converting
 */
export const stripNodeComments: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Remove a scalar comment while retaining its value in a pipe)
   *
   * ```ts
   * import { stripNodeComments } from "./stringifier.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const node = YamlScalar.make({
   *   value: "hello", style: "plain", offset: 0, length: 5, comment: " note"
   * })
   * const stripped = pipe(node, stripNodeComments(0))
   * stripped.comment // => undefined
   * ```
   */
  (depth: number): (node: YamlNode) => YamlNode
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Remove a scalar comment while retaining its value)
   *
   * ```ts
   * import { stripNodeComments } from "./stringifier.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const node = YamlScalar.make({
   *   value: "hello", style: "plain", offset: 0, length: 5, comment: " note"
   * })
   * const stripped = stripNodeComments(node, 0)
   * stripped.comment // => undefined
   * ```
   */
  (node: YamlNode, depth: number): YamlNode
} = dual(2, (node: YamlNode, depth: number): YamlNode =>
  Result.match(stripNodeCommentsResult(node, depth), { onFailure: defect, onSuccess: identity })
)

/**
 * Removes comments from a YAML AST, returning a depth failure instead of throwing it.
 *
 * **Example** (Strip a trailing scalar comment)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { stripNodeCommentsResult } from "./stringifier.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const node = YamlScalar.make({ value: "leaf", style: "plain", comment: " note", offset: 0, length: 4 })
 * Result.isSuccess(stripNodeCommentsResult(node, 0)) // => true
 * ```
 *
 * @category converting
 */
export const stripNodeCommentsResult: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Strip a trailing scalar comment)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { stripNodeCommentsResult } from "./stringifier.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const node = YamlScalar.make({ value: "leaf", style: "plain", comment: " note", offset: 0, length: 4 })
   * Result.isSuccess(stripNodeCommentsResult(node, 0)) // => true
   * ```
   */
  (node: YamlNode, depth: number): Result.Result<YamlNode, StringifyDepthExceeded>
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Strip a trailing scalar comment in a pipe)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { stripNodeCommentsResult } from "./stringifier.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const node = YamlScalar.make({ value: "leaf", style: "plain", comment: " note", offset: 0, length: 4 })
   * Result.isSuccess(pipe(node, stripNodeCommentsResult(0))) // => true
   * ```
   */
  (depth: number): (node: YamlNode) => Result.Result<YamlNode, StringifyDepthExceeded>
} = dual(2, (node: YamlNode, depth: number): Result.Result<YamlNode, StringifyDepthExceeded> =>
  Result.gen(function* () {
    if (depth > MAX_NESTING_DEPTH) return yield* Result.fail(StringifyDepthExceeded.new())
    if (isYamlScalar(node)) {
      return YamlScalar.make({
        value: node.value,
        style: node.style,
        ...uncommentedFields(node),
        ...scalarFormFields(node)
      })
    }
    if (isYamlMap(node)) return yield* stripMapComments(node, depth)
    if (isYamlSeq(node)) return yield* stripSeqComments(node, depth)
    return node
  })
)

const stripMapComments: {
  (node: YamlMap, depth: number): Result.Result<YamlNode, StringifyDepthExceeded>
  (depth: number): (node: YamlMap) => Result.Result<YamlNode, StringifyDepthExceeded>
} = dual(2, (node: YamlMap, depth: number): Result.Result<YamlNode, StringifyDepthExceeded> =>
  Result.gen(function* () {
    const items: YamlPair[] = []
    for (const pair of node.items) {
      const key = yield* stripNodeCommentsResult(pair.key, depth + 1)
      const value = P.isNotNull(pair.value) ? yield* stripNodeCommentsResult(pair.value, depth + 1) : null
      items.push(YamlPair.make({ key, value }))
    }
    return YamlMap.make({ items, style: node.style, ...uncommentedFields(node) })
  })
)

const stripSeqComments: {
  (node: YamlSeq, depth: number): Result.Result<YamlNode, StringifyDepthExceeded>
  (depth: number): (node: YamlSeq) => Result.Result<YamlNode, StringifyDepthExceeded>
} = dual(2, (node: YamlSeq, depth: number): Result.Result<YamlNode, StringifyDepthExceeded> =>
  Result.gen(function* () {
    const items: YamlNode[] = []
    for (const item of node.items) items.push(yield* stripNodeCommentsResult(item, depth + 1))
    return YamlSeq.make({ items, style: node.style, ...uncommentedFields(node) })
  })
)

const stringifyNodeLines: {
  (node: YamlNode, ctx: StringifyContext, depth: number): Rendered
  (ctx: StringifyContext, depth: number): (node: YamlNode) => Rendered
} = dual(3, (node: YamlNode, ctx: StringifyContext, depth: number): Rendered => {
  if (depth > MAX_NESTING_DEPTH) return Result.fail(StringifyDepthExceeded.new())

  if (isYamlScalar(node)) {
    return Result.succeed(stringifyScalarNodeLines(node, ctx, depth))
  }
  if (isYamlMap(node)) {
    return stringifyMapNodeLines(node, ctx, depth)
  }
  if (isYamlSeq(node)) {
    return stringifySeqNodeLines(node, ctx, depth)
  }
  return Result.succeed([`*${node.name}`])
})

const stringifyScalarNodeLines: {
  (node: YamlScalar, ctx: StringifyContext, depth: number): string[]
  (ctx: StringifyContext, depth: number): (node: YamlScalar) => string[]
} = dual(3, (node: YamlScalar, ctx: StringifyContext, depth: number): string[] => {
  const isEmpty = isEmptySourceScalar(node)
  if (isEmpty && rendersAsMetadataOnly(node)) {
    return [scalarMetadataOnly(node)]
  }
  const lines = renderScalarNodeValueLines(node, ctx, depth, isEmpty)
  lines[0] = prefixAnchorBeforeTag(A.getUnsafe(lines, 0), node)
  return lines
})

const isNonEmptyText = (text: string | undefined): text is string => P.isNotUndefined(text) && Str.isNonEmpty(text)

const isEmptySourceScalar = (node: YamlScalar): boolean =>
  !hasWidth(node) &&
  (P.isNull(node.value) || P.isUndefined(node.value) || (P.isString(node.value) && Str.isEmpty(node.value)))

const rendersAsMetadataOnly = (node: YamlScalar): boolean => {
  const tagFixesEmptyValue = isNonEmptyText(node.tag)
  const anchorAloneReadsNull = isNonEmptyText(node.anchor) && P.isNullish(node.value)
  return tagFixesEmptyValue || anchorAloneReadsNull
}

function scalarMetadataOnly(node: YamlScalar): string {
  const parts: string[] = []
  if (isNonEmptyText(node.tag)) parts.push(node.tag)
  if (isNonEmptyText(node.anchor)) parts.push(`&${node.anchor}`)
  return A.join(parts, " ")
}

const prefixAnchorBeforeTag: {
  (first: string, node: YamlScalar): string
  (node: YamlScalar): (first: string) => string
} = dual(2, (first: string, node: YamlScalar): string => {
  const tagged = isNonEmptyText(node.tag) ? `${node.tag} ${first}` : first
  return isNonEmptyText(node.anchor) ? `&${node.anchor} ${tagged}` : tagged
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-canonical-mode-libyaml-scalars.md
const renderScalarNodeValueLines: {
  (node: YamlScalar, ctx: StringifyContext, depth: number, isEmpty: boolean): string[]
  (ctx: StringifyContext, depth: number, isEmpty: boolean): (node: YamlScalar) => string[]
} = dual(4, (node: YamlScalar, ctx: StringifyContext, depth: number, isEmpty: boolean): string[] => {
  const val = node.value
  if (!P.isString(val)) return [renderNonStringScalarKeepingSourceNumeral(node, isEmpty)]
  const tagMakesTypeConflictQuotingUnnecessary = isNonEmptyText(node.tag)
  return Str.split("\n")(
    renderString(
      val,
      node.style,
      Str.repeat(ctx.indent)(" "),
      tagMakesTypeConflictQuotingUnnecessary,
      ctx.forceDefaultStyles,
      node.chomp,
      ctx.parentPosition,
      ctx.quoteStyle,
      node.blockIndent,
      ctx.quoteCompat,
      ctx.inFlow,
      depth > 0
    )
  )
})

const renderNonStringScalarKeepingSourceNumeral: {
  (node: YamlScalar, isEmpty: boolean): string
  (isEmpty: boolean): (node: YamlScalar) => string
} = dual(2, (node: YamlScalar, isEmpty: boolean): string => {
  const val = node.value
  if (P.isNull(val) || P.isUndefined(val)) return isEmpty ? "" : "null"
  if ((P.isNumber(val) || P.isBigInt(val)) && P.isNotUndefined(node.raw)) return node.raw
  return renderPrimitiveValue(val)
})

const MERGE_KEY = "<<"

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-plain-merge-key-stays-plain.md
function isPlainMergeKey(node: YamlNode | null | undefined): boolean {
  return (
    isYamlScalar(node) &&
    node.value === MERGE_KEY &&
    (P.isNullish(node.style) || node.style === "plain") &&
    P.isUndefined(node.tag) &&
    P.isUndefined(node.anchor)
  )
}

const stringifyMappingKeyLines: {
  (ctx: StringifyContext, depth: number): (node: YamlNode) => Rendered
  (node: YamlNode, ctx: StringifyContext, depth: number): Rendered
} = dual(3, (node: YamlNode, ctx: StringifyContext, depth: number): Rendered =>
  isPlainMergeKey(node) ? Result.succeed([MERGE_KEY]) : stringifyNodeLines(node, ctx, depth)
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
function unescapeCommentLine(line: string): string {
  return /^ +$/.test(line) ? Str.slice(0, -1)(line) : line
}

function commentBlockLines(comment: string): string[] {
  return A.map(Str.split("\n")(comment), (l) => (Str.isEmpty(l) ? "" : `#${unescapeCommentLine(l)}`))
}

const withHeaderComment: {
  (rendered: string, comment: string): string
  (comment: string): (rendered: string) => string
} = dual(2, (rendered: string, comment: string): string =>
  O.match(Str.indexOf("\n")(rendered), {
    onNone: () => `${rendered}${renderTrailingComment(comment)}`,
    onSome: (nl) => `${Str.slice(0, nl)(rendered)}${renderTrailingComment(comment)}${Str.slice(nl)(rendered)}`
  })
)

function pairLeading(pair: YamlPair): string | undefined {
  return pair.key.commentBefore
}

function pairTrailing(pair: YamlPair): string | undefined {
  return pairOwner(pair).comment
}

function pairOwner(pair: YamlPair): YamlNode {
  return P.isNullish(pair.value) ? pair.key : pair.value
}

function pairSpaceBefore(pair: YamlPair): boolean | undefined {
  return pair.key.spaceBefore
}

const entryTrailing: {
  (pair: YamlPair, ctx: StringifyContext): string | undefined
  (ctx: StringifyContext): (pair: YamlPair) => string | undefined
} = dual(2, (pair: YamlPair, ctx: StringifyContext): string | undefined => {
  if (P.isNotUndefined(pair.key.comment)) return pair.key.comment
  const owner = pairOwner(pair)
  if (rendersAcrossLines(owner, ctx)) return undefined
  return owner.comment
})

const rendersAcrossLines: {
  (node: YamlNode, ctx: StringifyContext): boolean
  (ctx: StringifyContext): (node: YamlNode) => boolean
} = dual(
  2,
  (node: YamlNode, ctx: StringifyContext): boolean =>
    isFilledCollection(node) && (opensOnOwnLines(ctx)(node) || collectionHasOwnComments(node))
)

const isFilledCollection = (node: YamlNode): node is YamlMap | YamlSeq =>
  (isYamlMap(node) || isYamlSeq(node)) && !A.isReadonlyArrayEmpty<YamlPair | YamlNode>(node.items)

const opensOnOwnLines =
  (ctx: StringifyContext) =>
  (node: YamlMap | YamlSeq): boolean =>
    (ctx.forceDefaultStyles ? ctx.defaultCollectionStyle : node.style) === "block" || node.sourceMultiline === true

const collectionHasOwnComments = (node: YamlMap | YamlSeq): boolean =>
  isYamlMap(node) ? A.some(node.items, pairHasOwnComments) : A.some(node.items, itemHasOwnComments)

const pairHasOwnComments = (p: YamlPair): boolean =>
  P.isNotUndefined(pairLeading(p)) || P.isNotUndefined(pairOwner(p).comment) || pairSpaceBefore(p) === true

const itemHasOwnComments = (item: YamlNode): boolean =>
  P.isNotUndefined(item.commentBefore) || P.isNotUndefined(item.comment) || item.spaceBefore === true

function renderTrailingComment(comment: string): string {
  const flat = pipe(Str.split("\n")(comment), A.map(unescapeCommentLine), A.join(" "))
  return ` #${flat}`
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-explicit-key-spill.md
const pushExplicitKeyValueLines: {
  (
    lines: string[],
    valNode: YamlNode | null,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<number, StringifyError>
  (
    valNode: YamlNode | null,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<number, StringifyError>
} = dual(
  5,
  (
    lines: string[],
    valNode: YamlNode | null,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<number, StringifyError> => {
    if (P.isNull(valNode)) {
      lines.push(":")
      return Result.succeed(lines.length - 1)
    }
    return Result.map(stringifyNodeLines(valNode, ctx, depth + 1), (valLines) => {
      const valueLeading = !ctx.forceDefaultStyles ? valNode.commentBefore : undefined
      if (P.isNotUndefined(valueLeading)) {
        const colonIdx = lines.length
        lines.push(":")
        pushPadded(lines, commentBlockLines(valueLeading), pad)
        pushPadded(lines, valLines, pad)
        return colonIdx
      }
      return valLines.length === 1
        ? pushExplicitSingleLineValue(lines, valNode, A.getUnsafe(valLines, 0), ctx, pad)
        : pushExplicitMultiLineValue(lines, valNode, valLines, ctx, pad)
    })
  }
)

const collectionStyleOf: {
  (node: YamlMap | YamlSeq, ctx: StringifyContext): CollectionStyle
  (ctx: StringifyContext): (node: YamlMap | YamlSeq) => CollectionStyle
} = dual(2, (node: YamlMap | YamlSeq, ctx: StringifyContext): CollectionStyle =>
  ctx.forceDefaultStyles ? ctx.defaultCollectionStyle : node.style
)

const isBlockCollectionNode: {
  (node: YamlMap | YamlSeq, ctx: StringifyContext): boolean
  (ctx: StringifyContext): (node: YamlMap | YamlSeq) => boolean
} = dual(
  2,
  (node: YamlMap | YamlSeq, ctx: StringifyContext): boolean =>
    A.isReadonlyArrayNonEmpty<YamlPair | YamlNode>(node.items) && collectionStyleOf(node, ctx) === "block"
)

const pushExplicitSingleLineValue: {
  (lines: string[], valNode: YamlNode, only: string, ctx: StringifyContext, pad: string): number
  (valNode: YamlNode, only: string, ctx: StringifyContext, pad: string): (lines: string[]) => number
} = dual(5, (lines: string[], valNode: YamlNode, only: string, ctx: StringifyContext, pad: string): number => {
  if (isYamlMap(valNode) && isBlockCollectionNode(valNode, ctx)) {
    const colonIdx = lines.length
    lines.push(":", `${pad}${only}`)
    return colonIdx
  }
  lines.push(`: ${only}`)
  return lines.length - 1
})

const pushExplicitMultiLineValue: {
  (lines: string[], valNode: YamlNode, valLines: ReadonlyArray<string>, ctx: StringifyContext, pad: string): number
  (valNode: YamlNode, valLines: ReadonlyArray<string>, ctx: StringifyContext, pad: string): (lines: string[]) => number
} = dual(
  5,
  (lines: string[], valNode: YamlNode, valLines: ReadonlyArray<string>, ctx: StringifyContext, pad: string): number => {
    const first = A.getUnsafe(valLines, 0)
    const { isBlockScalarHeader, isInlineQuoted } = inlineScalarShape(first, valNode)
    if (isBlockScalarHeader || isInlineQuoted) {
      const headerIdx = lines.length
      lines.push(`: ${first}`)
      pushAll(lines, A.drop(valLines, 1))
      return isBlockScalarHeader ? headerIdx : lines.length - 1
    }
    if (Str.startsWith("-")(first) || (isYamlMap(valNode) && isBlockCollectionNode(valNode, ctx))) {
      lines.push(`: ${first}`)
      pushPadded(lines, A.drop(valLines, 1), EXPLICIT_COMPACT_PAD)
      return -1
    }
    const colonIdx = lines.length
    lines.push(":")
    pushPadded(lines, valLines, pad)
    return colonIdx
  }
)

const pushPadded: {
  (target: Array<string>, source: ReadonlyArray<string>, pad: string): void
  (source: ReadonlyArray<string>, pad: string): (target: Array<string>) => void
} = dual(3, (target: Array<string>, source: ReadonlyArray<string>, pad: string): void => {
  for (const line of source) target.push(Str.isEmpty(line) ? "" : `${pad}${line}`)
})

const pushLeadingCommentsPaddingEveryLine: {
  (leading: string | undefined, pad: string): (target: Array<string>) => void
  (target: Array<string>, leading: string | undefined, pad: string): void
} = dual(3, (target: Array<string>, leading: string | undefined, pad: string): void => {
  if (P.isUndefined(leading)) return
  for (const cl of commentBlockLines(leading)) target.push(`${pad}${cl}`)
})

const isAnchoredOrTaggedEmptyKey = (key: YamlNode): boolean =>
  isYamlScalar(key) && isEmptySourceScalar(key) && (P.isNotUndefined(key.anchor) || P.isNotUndefined(key.tag))

const pairKeySeparator = (key: YamlNode): " :" | ":" => {
  const aliasNameWouldAbsorbColon = isYamlAlias(key)
  return aliasNameWouldAbsorbColon || isAnchoredOrTaggedEmptyKey(key) ? " :" : ":"
}

const inlineScalarShape: {
  (first: string, node: YamlNode): { readonly isBlockScalarHeader: boolean; readonly isInlineQuoted: boolean }
  (node: YamlNode): (first: string) => { readonly isBlockScalarHeader: boolean; readonly isInlineQuoted: boolean }
} = dual(
  2,
  (first: string, node: YamlNode): { readonly isBlockScalarHeader: boolean; readonly isInlineQuoted: boolean } => {
    const firstStripped = stripScalarMetadataPrefix(first)
    return {
      isBlockScalarHeader: Str.startsWith("|")(firstStripped) || Str.startsWith(">")(firstStripped),
      isInlineQuoted: isYamlScalar(node) && Str.startsWith("'")(firstStripped)
    }
  }
)

const pushAll: {
  (target: Array<string>, source: ReadonlyArray<string>): void
  (source: ReadonlyArray<string>): (target: Array<string>) => void
} = dual(2, (target: Array<string>, source: ReadonlyArray<string>): void => {
  for (const line of source) target.push(line)
})

const pushFlowEntryLines: {
  (entryLines: ReadonlyArray<string>, pad: string, suffix: string): (target: Array<string>) => void
  (target: Array<string>, entryLines: ReadonlyArray<string>, pad: string, suffix: string): void
} = dual(4, (target: Array<string>, entryLines: ReadonlyArray<string>, pad: string, suffix: string): void => {
  for (let li = 0; li < entryLines.length; li++) {
    const line = A.getUnsafe(entryLines, li)
    const lineSuffix = li === entryLines.length - 1 ? suffix : ""
    target.push(Str.isEmpty(line) ? "" : `${pad}${line}${lineSuffix}`)
  }
})

const withMetadataPrefix: {
  (rendered: string, node: YamlMap | YamlSeq): string
  (node: YamlMap | YamlSeq): (rendered: string) => string
} = dual(2, (rendered: string, node: YamlMap | YamlSeq): string => {
  const prefix = buildMetadataPrefix(node.tag, node.anchor)
  return P.isNotUndefined(prefix) && Str.isNonEmpty(prefix) ? `${prefix} ${rendered}` : rendered
})

const finishBlockCollectionLines: {
  (node: YamlMap | YamlSeq, emitComments: boolean): (lines: Array<string>) => Array<string>
  (lines: Array<string>, node: YamlMap | YamlSeq, emitComments: boolean): Array<string>
} = dual(3, (lines: Array<string>, node: YamlMap | YamlSeq, emitComments: boolean): Array<string> => {
  if (emitComments && P.isNotUndefined(node.comment)) pushAll(lines, commentBlockLines(node.comment))
  const prefix = buildMetadataPrefix(node.tag, node.anchor)
  if (P.isNotUndefined(prefix) && Str.isNonEmpty(prefix)) lines.unshift(prefix)
  return lines
})

const pairKeyOrder = Order.mapInput(Order.String, (pair: YamlPair) =>
  isYamlScalar(pair.key) ? scalarText(pair.key.value) : ""
)

const stringifyMapNodeLines: {
  (node: YamlMap, ctx: StringifyContext, depth: number): Rendered
  (ctx: StringifyContext, depth: number): (node: YamlMap) => Rendered
} = dual(3, (node: YamlMap, ctx: StringifyContext, depth: number): Rendered =>
  Result.gen(function* () {
    const items = ctx.sortKeys ? A.sort(node.items, pairKeyOrder) : node.items
    if (A.isReadonlyArrayEmpty(items)) {
      return [withMetadataPrefix("{}", node)]
    }
    if (collectionStyleOf(node, ctx) === "flow") {
      const flowCtx: StringifyContext = StringifyContext.make(Struct.assign(ctx, { inFlow: true }))
      const entries: FlowEntry[] = []
      for (const pair of items) entries.push(yield* mapFlowEntry(pair, flowCtx, depth, !ctx.forceDefaultStyles))
      return renderFlowCollectionLines(node, entries, ctx, "{", "}")
    }
    return yield* stringifyBlockMapLines(node, items, ctx, depth)
  })
)

type FlowEntry = {
  readonly lines: ReadonlyArray<string>
  readonly leading: string | undefined
  readonly trailing: string | undefined
  readonly spaceBefore: boolean
  readonly commented: boolean
}

const mapFlowEntry: {
  (
    pair: YamlPair,
    flowCtx: StringifyContext,
    depth: number,
    emitComments: boolean
  ): Result.Result<FlowEntry, StringifyError>
  (
    flowCtx: StringifyContext,
    depth: number,
    emitComments: boolean
  ): (pair: YamlPair) => Result.Result<FlowEntry, StringifyError>
} = dual(
  4,
  (
    pair: YamlPair,
    flowCtx: StringifyContext,
    depth: number,
    emitComments: boolean
  ): Result.Result<FlowEntry, StringifyError> =>
    Result.gen(function* () {
      const keyLines = yield* stringifyMappingKeyLines(pair.key, flowCtx, depth + 1)
      const valLines = P.isNotNull(pair.value) ? yield* stringifyNodeLines(pair.value, flowCtx, depth + 1) : ["null"]
      const sep = pairKeySeparator(pair.key)
      return {
        lines: Str.split(`${A.join(keyLines, "\n")}${sep} ${A.join(valLines, "\n")}`, "\n"),
        leading: emitComments ? pairLeading(pair) : undefined,
        trailing: emitComments ? flowPairTrailing(pair) : undefined,
        spaceBefore: emitComments && pairSpaceBefore(pair) === true,
        commented: pairHasOwnComments(pair)
      }
    })
)

const flowPairTrailing = (pair: YamlPair): string | undefined =>
  P.isNotUndefined(pair.key.comment) ? pair.key.comment : pairTrailing(pair)

const seqFlowEntry: {
  (item: YamlNode, lines: ReadonlyArray<string>, emitComments: boolean): FlowEntry
  (lines: ReadonlyArray<string>, emitComments: boolean): (item: YamlNode) => FlowEntry
} = dual(3, (item: YamlNode, lines: ReadonlyArray<string>, emitComments: boolean): FlowEntry => ({
  lines,
  leading: emitComments ? item.commentBefore : undefined,
  trailing: emitComments ? item.comment : undefined,
  spaceBefore: emitComments && item.spaceBefore === true,
  commented: P.isNotUndefined(item.commentBefore) || P.isNotUndefined(item.comment) || item.spaceBefore === true
}))

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
const renderFlowCollectionLines: {
  (
    node: YamlMap | YamlSeq,
    entries: ReadonlyArray<FlowEntry>,
    ctx: StringifyContext,
    open: string,
    close: string
  ): string[]
  (
    entries: ReadonlyArray<FlowEntry>,
    ctx: StringifyContext,
    open: string,
    close: string
  ): (node: YamlMap | YamlSeq) => string[]
} = dual(
  5,
  (
    node: YamlMap | YamlSeq,
    entries: ReadonlyArray<FlowEntry>,
    ctx: StringifyContext,
    open: string,
    close: string
  ): string[] => {
    const flowHasComments =
      !ctx.forceDefaultStyles &&
      (A.some(entries, (entry) => entry.commented) || (P.isNotUndefined(node.comment) && node.sourceMultiline === true))
    if (flowHasComments || A.some(entries, (entry) => entry.lines.length > 1)) {
      return renderMultilineFlowLines({ node, entries, ctx, open, close })
    }
    const inline = A.map(entries, (entry) => A.join(entry.lines, ""))
    return [withMetadataPrefix(`${open}${A.join(inline, ", ")}${close}`, node)]
  }
)

type FlowLayout = {
  readonly node: YamlMap | YamlSeq
  readonly entries: ReadonlyArray<FlowEntry>
  readonly ctx: StringifyContext
  readonly open: string
  readonly close: string
}

const renderMultilineFlowLines = (layout: FlowLayout): string[] => {
  const { node, entries, ctx, open, close } = layout
  const flowPad = Str.repeat(ctx.indent)(" ")
  const flowPrefix = buildMetadataPrefix(node.tag, node.anchor)
  const flowLines: string[] = [isNonEmptyText(flowPrefix) ? `${flowPrefix} ${open}` : open]
  for (let fi = 0; fi < entries.length; fi++) {
    pushFlowEntry(flowLines, A.getUnsafe(entries, fi), flowPad, fi < entries.length - 1 ? "," : "")
  }
  if (!ctx.forceDefaultStyles && !ctx.inFlow && P.isNotUndefined(node.comment)) {
    pushPadded(flowLines, commentBlockLines(node.comment), flowPad)
  }
  flowLines.push(close)
  return flowLines
}

const pushFlowEntry: {
  (flowLines: string[], entry: FlowEntry, flowPad: string, comma: string): void
  (entry: FlowEntry, flowPad: string, comma: string): (flowLines: string[]) => void
} = dual(4, (flowLines: string[], entry: FlowEntry, flowPad: string, comma: string): void => {
  if (entry.spaceBefore) flowLines.push("")
  if (P.isNotUndefined(entry.leading)) pushPadded(flowLines, commentBlockLines(entry.leading), flowPad)
  const trailing = P.isNotUndefined(entry.trailing) ? renderTrailingComment(entry.trailing) : ""
  pushFlowEntryLines(flowLines, entry.lines, flowPad, `${comma}${trailing}`)
})

const appendTrailingComment: {
  (lines: string[], ctx: StringifyContext, idx: number, comment: string | undefined): void
  (ctx: StringifyContext, idx: number, comment: string | undefined): (lines: string[]) => void
} = dual(4, (lines: string[], ctx: StringifyContext, idx: number, comment: string | undefined): void => {
  if (ctx.forceDefaultStyles || P.isUndefined(comment) || idx < 0) return
  lines[idx] = `${lines[idx]}${renderTrailingComment(comment)}`
})

const stringifyBlockMapLines: {
  (node: YamlMap, items: ReadonlyArray<YamlPair>, ctx: StringifyContext, depth: number): Rendered
  (items: ReadonlyArray<YamlPair>, ctx: StringifyContext, depth: number): (node: YamlMap) => Rendered
} = dual(4, (node: YamlMap, items: ReadonlyArray<YamlPair>, ctx: StringifyContext, depth: number): Rendered =>
  Result.gen(function* () {
    const pad = Str.repeat(ctx.indent)(" ")
    const lines: string[] = []
    for (const pair of items) {
      yield* pushBlockMapPair(lines, pair, node, ctx, depth, pad)
    }
    return finishBlockCollectionLines(lines, node, !ctx.forceDefaultStyles)
  })
)

const pushBlockMapPair: {
  (
    lines: string[],
    pair: YamlPair,
    node: YamlMap,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError>
  (
    pair: YamlPair,
    node: YamlMap,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<void, StringifyError>
} = dual(
  6,
  (
    lines: string[],
    pair: YamlPair,
    node: YamlMap,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError> =>
    Result.gen(function* () {
      if (!ctx.forceDefaultStyles) pushBlockPairLeadingLines(lines, pair)
      if (isComplexKey(pair.key)) {
        return yield* pushComplexKeyPair(lines, pair, ctx, depth, pad)
      }
      const keyStr = yield* resolveBlockKeyText(pair.key, node, ctx, depth)
      if (keyStr.length > IMPLICIT_KEY_MAX_LENGTH) {
        return yield* pushSpilledKeyPair(lines, keyStr, pair, ctx, depth, pad)
      }
      const head = `${keyStr}${pairKeySeparator(pair.key)}`
      if (P.isNull(pair.value)) {
        pushNullValuePair(lines, head, pair, node, ctx)
        return
      }
      return yield* pushBlockMapValue(lines, head, pair, pair.value, ctx, depth, pad)
    })
)

const pushBlockPairLeadingLines: {
  (lines: string[], pair: YamlPair): void
  (pair: YamlPair): (lines: string[]) => void
} = dual(2, (lines: string[], pair: YamlPair): void => {
  if (pairSpaceBefore(pair) === true) lines.push("")
  const leading = pairLeading(pair)
  if (P.isNotUndefined(leading)) pushAll(lines, commentBlockLines(leading))
})

function isComplexKey(key: YamlNode): boolean {
  if (isYamlMap(key) || isYamlSeq(key)) return A.isReadonlyArrayNonEmpty<YamlPair | YamlNode>(key.items)
  return isYamlScalar(key) && ((P.isString(key.value) && Str.includes("\n")(key.value)) || isBlockStyle(key.style))
}

const pushComplexKeyPair: {
  (
    lines: string[],
    pair: YamlPair,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError>
  (
    pair: YamlPair,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<void, StringifyError>
} = dual(
  5,
  (
    lines: string[],
    pair: YamlPair,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError> =>
    Result.gen(function* () {
      const keyLines = yield* stringifyNodeLines(pair.key, ctx, depth + 1)
      const first = A.getUnsafe(keyLines, 0)
      lines.push(`? ${first}`)
      const explicitKeyLineIdx = lines.length - 1
      const contPad = explicitKeyContinuationPad(first, pair.key)
      for (let k = 1; k < keyLines.length; k++) {
        lines.push(`${contPad}${keyLines[k]}`)
      }
      const inlineIdx = yield* pushExplicitKeyValueLines(lines, pair.value, ctx, depth, pad)
      const keyIdx = keyLines.length === 1 ? explicitKeyLineIdx : -1
      appendTrailingComment(lines, ctx, inlineIdx >= 0 ? inlineIdx : keyIdx, entryTrailing(pair, ctx))
    })
)

const explicitKeyContinuationPad: {
  (first: string, key: YamlNode): string
  (key: YamlNode): (first: string) => string
} = dual(2, (first: string, key: YamlNode): string => {
  const firstTokens = A.filter(Str.split(/\s+/)(trimmed(first)), Boolean)
  const firstIsMetaOnly =
    A.isReadonlyArrayNonEmpty(firstTokens) &&
    A.every(firstTokens, (t) => Str.startsWith("&")(t) || Str.startsWith("!")(t))
  const keyIsBlockScalar = isYamlScalar(key) && isBlockStyle(key.style)
  return firstIsMetaOnly || keyIsBlockScalar ? "" : EXPLICIT_COMPACT_PAD
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-canonical-mode-libyaml-scalars.md
const resolveBlockKeyText: {
  (key: YamlNode, node: YamlMap, ctx: StringifyContext, depth: number): Result.Result<string, StringifyError>
  (node: YamlMap, ctx: StringifyContext, depth: number): (key: YamlNode) => Result.Result<string, StringifyError>
} = dual(
  4,
  (key: YamlNode, node: YamlMap, ctx: StringifyContext, depth: number): Result.Result<string, StringifyError> => {
    const canonical = canonicalUnquotedKey(key, node, ctx)
    return P.isNotUndefined(canonical)
      ? Result.succeed(canonical)
      : Result.map(stringifyMappingKeyLines(key, ctx, depth + 1), (keyLines) => A.join(keyLines, " "))
  }
)

const canonicalUnquotedKey: {
  (key: YamlNode, node: YamlMap, ctx: StringifyContext): string | undefined
  (node: YamlMap, ctx: StringifyContext): (key: YamlNode) => string | undefined
} = dual(3, (key: YamlNode, node: YamlMap, ctx: StringifyContext): string | undefined =>
  isCanonicalSingleLineFlowMap(node, ctx) ? quotedIdentifierKeyText(key) : undefined
)

const isCanonicalSingleLineFlowMap: {
  (node: YamlMap, ctx: StringifyContext): boolean
  (ctx: StringifyContext): (node: YamlMap) => boolean
} = dual(
  2,
  (node: YamlMap, ctx: StringifyContext): boolean =>
    ctx.forceDefaultStyles && node.style === "flow" && node.sourceMultiline !== true
)

const quotedIdentifierKeyText = (key: YamlNode): string | undefined => {
  if (!isYamlScalar(key) || !isQuotedScalarStyle(key.style) || !P.isString(key.value)) return undefined
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key.value) ? key.value : undefined
}

const isQuotedScalarStyle = (style: ScalarStyle): boolean => style === "single-quoted" || style === "double-quoted"

const pushSpilledKeyPair: {
  (
    lines: string[],
    keyStr: string,
    pair: YamlPair,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError>
  (
    keyStr: string,
    pair: YamlPair,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<void, StringifyError>
} = dual(
  6,
  (
    lines: string[],
    keyStr: string,
    pair: YamlPair,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError> => {
    lines.push(`? ${keyStr}`)
    const spillKeyLineIdx = lines.length - 1
    return Result.map(pushExplicitKeyValueLines(lines, pair.value, ctx, depth, pad), (inlineIdx) =>
      appendTrailingComment(lines, ctx, inlineIdx >= 0 ? inlineIdx : spillKeyLineIdx, entryTrailing(pair, ctx))
    )
  }
)

const pushNullValuePair: {
  (lines: string[], head: string, pair: YamlPair, node: YamlMap, ctx: StringifyContext): void
  (head: string, pair: YamlPair, node: YamlMap, ctx: StringifyContext): (lines: string[]) => void
} = dual(5, (lines: string[], head: string, pair: YamlPair, node: YamlMap, ctx: StringifyContext): void => {
  lines.push(needsExplicitNull(pair.key, node, ctx) ? `${head} null` : head)
  appendTrailingComment(lines, ctx, lines.length - 1, entryTrailing(pair, ctx))
})

const needsExplicitNull: {
  (key: YamlNode, node: YamlMap, ctx: StringifyContext): boolean
  (node: YamlMap, ctx: StringifyContext): (key: YamlNode) => boolean
} = dual(3, (key: YamlNode, node: YamlMap, ctx: StringifyContext): boolean => {
  const isRootFlowMap = P.isUndefined(ctx.parentPosition) && node.style === "flow" && node.sourceMultiline === true
  return ctx.forceDefaultStyles && isRootFlowMap && isYamlScalar(key) && key.style === "plain" && hasWidth(key)
})

type MapValueEmit = {
  readonly head: string
  readonly pair: YamlPair
  readonly valNode: YamlNode
  readonly valLines: ReadonlyArray<string>
  readonly valLeading: string | undefined
  readonly ctx: StringifyContext
  readonly pad: string
}

const pushBlockMapValue: {
  (
    lines: string[],
    head: string,
    pair: YamlPair,
    valNode: YamlNode,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError>
  (
    head: string,
    pair: YamlPair,
    valNode: YamlNode,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<void, StringifyError>
} = dual(
  7,
  (
    lines: string[],
    head: string,
    pair: YamlPair,
    valNode: YamlNode,
    ctx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError> => {
    const valCtx: StringifyContext = StringifyContext.make(
      Struct.assign(ctx, { parentPosition: "BlockMapValue" as const })
    )
    return Result.map(stringifyNodeLines(valNode, valCtx, depth + 1), (valLines) => {
      const v: MapValueEmit = {
        head,
        pair,
        valNode,
        valLines,
        valLeading: ctx.forceDefaultStyles ? undefined : valNode.commentBefore,
        ctx,
        pad
      }
      if (isYamlSeq(valNode) && isBlockCollectionNode(valNode, ctx)) {
        pushBlockSeqMapValue(lines, v, valNode)
        return
      }
      if (isYamlMap(valNode) && isBlockCollectionNode(valNode, ctx)) {
        pushNestedBlockMapValue(lines, v, valNode)
        return
      }
      if (v.valLines.length === 1) {
        pushSingleLineMapValue(lines, v, A.getUnsafe(v.valLines, 0))
        return
      }
      pushMultiLineMapValue(lines, v)
    })
  }
)

const pushCollectionValueHead: {
  (lines: Array<string>, v: MapValueEmit, valNode: YamlMap | YamlSeq): number
  (v: MapValueEmit, valNode: YamlMap | YamlSeq): (lines: Array<string>) => number
} = dual(3, (lines: Array<string>, v: MapValueEmit, valNode: YamlMap | YamlSeq): number => {
  const meta = buildMetadataPrefix(valNode.tag, valNode.anchor)
  const hasMeta = isNonEmptyText(meta)
  lines.push(hasMeta ? `${v.head} ${meta}` : v.head)
  appendTrailingComment(lines, v.ctx, lines.length - 1, entryTrailing(v.pair, v.ctx))
  const leadingValueLinesConsumedByMetadata = hasMeta ? 1 : 0
  return leadingValueLinesConsumedByMetadata
})

const pushBlockSeqMapValue: {
  (lines: Array<string>, v: MapValueEmit, valNode: YamlSeq): void
  (v: MapValueEmit, valNode: YamlSeq): (lines: Array<string>) => void
} = dual(3, (lines: Array<string>, v: MapValueEmit, valNode: YamlSeq): void => {
  const startIdx = pushCollectionValueHead(lines, v, valNode)
  const compactUnlessIndentSequencesItemPad = v.ctx.indentSequences ? v.pad : ""
  if (P.isNotUndefined(v.valLeading)) {
    for (const cl of commentBlockLines(v.valLeading)) lines.push(`${compactUnlessIndentSequencesItemPad}${cl}`)
  }
  pushPadded(lines, A.drop(v.valLines, startIdx), compactUnlessIndentSequencesItemPad)
})

const pushNestedBlockMapValue: {
  (lines: Array<string>, v: MapValueEmit, valNode: YamlMap): void
  (v: MapValueEmit, valNode: YamlMap): (lines: Array<string>) => void
} = dual(3, (lines: Array<string>, v: MapValueEmit, valNode: YamlMap): void => {
  const startIdx = pushCollectionValueHead(lines, v, valNode)
  pushLeadingCommentsPaddingEveryLine(lines, v.valLeading, v.pad)
  pushPadded(lines, A.drop(v.valLines, startIdx), v.pad)
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
const pushSingleLineMapValue: {
  (lines: Array<string>, v: MapValueEmit, only: string): void
  (v: MapValueEmit, only: string): (lines: Array<string>) => void
} = dual(3, (lines: Array<string>, v: MapValueEmit, only: string): void => {
  const keyOwnComment = ownKeyComment(v)
  if (P.isUndefined(v.valLeading) && P.isUndefined(keyOwnComment)) {
    lines.push(Str.isEmpty(only) ? v.head : `${v.head} ${only}`)
    appendTrailingComment(lines, v.ctx, lines.length - 1, entryTrailing(v.pair, v.ctx))
    return
  }
  lines.push(v.head)
  appendTrailingComment(lines, v.ctx, lines.length - 1, keyOwnComment)
  pushLeadingCommentsPaddingEveryLine(lines, v.valLeading, v.pad)
  lines.push(Str.isEmpty(only) ? "" : `${v.pad}${only}`)
  appendTrailingComment(lines, v.ctx, lines.length - 1, v.valNode.comment)
})

const pushMultiLineMapValue: {
  (lines: Array<string>, v: MapValueEmit): void
  (v: MapValueEmit): (lines: Array<string>) => void
} = dual(2, (lines: Array<string>, v: MapValueEmit): void => {
  const first = A.getUnsafe(v.valLines, 0)
  const { isBlockScalarHeader, isInlineQuoted } = inlineScalarShape(first, v.valNode)
  if (isBlockScalarHeader || isInlineQuoted) {
    pushInlineScalarMapValue(lines, v, first, isBlockScalarHeader)
    return
  }
  lines.push(v.head)
  appendTrailingComment(lines, v.ctx, lines.length - 1, entryTrailing(v.pair, v.ctx))
  pushLeadingCommentsPaddingEveryLine(lines, v.valLeading, v.pad)
  pushPadded(lines, v.valLines, v.pad)
})

const pushInlineScalarMapValue: {
  (lines: Array<string>, v: MapValueEmit, first: string, isBlockScalarHeader: boolean): void
  (v: MapValueEmit, first: string, isBlockScalarHeader: boolean): (lines: Array<string>) => void
} = dual(4, (lines: Array<string>, v: MapValueEmit, first: string, isBlockScalarHeader: boolean): void => {
  if (P.isNotUndefined(v.valLeading)) {
    lines.push(v.head)
    pushPadded(lines, commentBlockLines(v.valLeading), v.pad)
    pushSpilledScalarValue(lines, v, first, entryTrailing(v.pair, v.ctx))
    return
  }
  const keyComment = ownKeyComment(v)
  const scalarComment = isBlockScalarHeader && isYamlScalar(v.valNode) ? v.valNode.comment : undefined
  if (P.isNotUndefined(keyComment) && P.isNotUndefined(scalarComment)) {
    lines.push(v.head)
    appendTrailingComment(lines, v.ctx, lines.length - 1, keyComment)
    pushSpilledScalarValue(lines, v, first, scalarComment)
    return
  }
  const headerIdx = lines.length
  lines.push(`${v.head} ${first}`)
  pushAll(lines, A.drop(v.valLines, 1))
  appendTrailingComment(lines, v.ctx, isBlockScalarHeader ? headerIdx : lines.length - 1, entryTrailing(v.pair, v.ctx))
})

const ownKeyComment = (v: MapValueEmit): string | undefined =>
  v.ctx.forceDefaultStyles ? undefined : v.pair.key.comment

const pushSpilledScalarValue: {
  (lines: Array<string>, v: MapValueEmit, first: string, comment: string | undefined): void
  (v: MapValueEmit, first: string, comment: string | undefined): (lines: Array<string>) => void
} = dual(4, (lines: Array<string>, v: MapValueEmit, first: string, comment: string | undefined): void => {
  const spilledIdx = lines.length
  lines.push(`${v.pad}${first}`)
  pushAll(lines, A.drop(v.valLines, 1))
  appendTrailingComment(lines, v.ctx, spilledIdx, comment)
})

const buildMetadataPrefix: {
  (tag: string | undefined, anchor: string | undefined): string | undefined
  (anchor: string | undefined): (tag: string | undefined) => string | undefined
} = dual(2, (tag: string | undefined, anchor: string | undefined): string | undefined => {
  if (!isNonEmptyText(tag) && !isNonEmptyText(anchor)) return undefined
  const anchorBeforeTagParts: string[] = []
  if (isNonEmptyText(anchor)) anchorBeforeTagParts.push(`&${anchor}`)
  if (isNonEmptyText(tag)) anchorBeforeTagParts.push(tag)
  return A.join(anchorBeforeTagParts, " ")
})

function stripScalarMetadataPrefix(line: string): string {
  let i = 0
  for (let next = metadataTokenEnd(line, i); next > i; next = metadataTokenEnd(line, i)) {
    i = next
  }
  return Str.slice(i)(line)
}

const metadataTokenEnd: {
  (line: string, i: number): number
  (i: number): (line: string) => number
} = dual(2, (line: string, i: number): number => {
  if (i >= line.length) return i
  const ch = line[i]
  if (ch !== "&" && ch !== "!") return i
  const j = skipWhileBlankIs(line, i + 1, false)
  const noCompleteTokenStartsHere = j >= line.length || j === i + 1
  if (noCompleteTokenStartsHere) return i
  return skipWhileBlankIs(line, j, true)
})

const skipWhileBlankIs: {
  (line: string, j: number, blank: boolean): number
  (j: number, blank: boolean): (line: string) => number
} = dual(3, (line: string, j: number, blank: boolean): number => {
  let k = j
  while (k < line.length && isBlankChar(line[k]) === blank) k++
  return k
})

const stringifySeqNodeLines: {
  (node: YamlSeq, ctx: StringifyContext, depth: number): Rendered
  (ctx: StringifyContext, depth: number): (node: YamlSeq) => Rendered
} = dual(3, (node: YamlSeq, ctx: StringifyContext, depth: number): Rendered =>
  Result.gen(function* () {
    const items = [...node.items]
    if (A.isReadonlyArrayEmpty(items)) {
      return [withMetadataPrefix("[]", node)]
    }
    if (collectionStyleOf(node, ctx) === "flow") {
      const flowCtx: StringifyContext = StringifyContext.make(Struct.assign(ctx, { inFlow: true }))
      const emitComments = !ctx.forceDefaultStyles
      const entries: FlowEntry[] = []
      for (const item of items) {
        entries.push(seqFlowEntry(item, yield* stringifyNodeLines(item, flowCtx, depth + 1), emitComments))
      }
      return renderFlowCollectionLines(node, entries, ctx, "[", "]")
    }
    const pad = Str.repeat(ctx.indent)(" ")
    const lines: string[] = []
    const itemCtx: StringifyContext = StringifyContext.make(
      Struct.assign(ctx, { parentPosition: "BlockSeqItem" as const })
    )
    for (const item of items) {
      yield* pushBlockSeqNodeItem(lines, item, itemCtx, depth, pad)
    }
    return finishBlockCollectionLines(lines, node, !ctx.forceDefaultStyles)
  })
)

const pushBlockSeqNodeItem: {
  (
    lines: string[],
    item: YamlNode,
    itemCtx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError>
  (
    item: YamlNode,
    itemCtx: StringifyContext,
    depth: number,
    pad: string
  ): (lines: string[]) => Result.Result<void, StringifyError>
} = dual(
  5,
  (
    lines: string[],
    item: YamlNode,
    itemCtx: StringifyContext,
    depth: number,
    pad: string
  ): Result.Result<void, StringifyError> => {
    const emitComments = !itemCtx.forceDefaultStyles
    if (emitComments && item.spaceBefore === true) lines.push("")
    if (emitComments && P.isNotUndefined(item.commentBefore)) pushAll(lines, commentBlockLines(item.commentBefore))
    return Result.map(stringifyNodeLines(item, itemCtx, depth + 1), (itemLines) =>
      appendTrailingComment(lines, itemCtx, pushSeqItemLines(lines, item, itemLines, pad), item.comment)
    )
  }
)

const dashLine = (first: string): string => (Str.isEmpty(first) ? "-" : `- ${first}`)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
const pushSeqItemLines: {
  (lines: string[], item: YamlNode, itemLines: ReadonlyArray<string>, pad: string): number
  (item: YamlNode, itemLines: ReadonlyArray<string>, pad: string): (lines: string[]) => number
} = dual(4, (lines: string[], item: YamlNode, itemLines: ReadonlyArray<string>, pad: string): number => {
  const first = A.getUnsafe(itemLines, 0)
  if (itemLines.length === 1) {
    lines.push(dashLine(first))
    return lines.length - 1
  }
  const { isBlockScalarHeader, isInlineQuoted } = inlineScalarShape(first, item)
  if (isBlockScalarHeader || isInlineQuoted) {
    const headerIdx = lines.length
    lines.push(`- ${first}`)
    pushAll(lines, A.drop(itemLines, 1))
    return isBlockScalarHeader ? headerIdx : lines.length - 1
  }
  lines.push(dashLine(first))
  const dashLineIdx = lines.length - 1
  pushPadded(lines, A.drop(itemLines, 1), pad)
  return dashLineIdx
})

/**
 * Converts a JavaScript value into a YAML text string.
 *
 * **Details**
 *
 * Handles all primitive types, arrays, and plain objects. Special numbers
 * (`Infinity`, `-Infinity`, `NaN`) are rendered as `.inf`, `-.inf`, and
 * `.nan` respectively. Circular references throw {@link StringifyFailure}.
 *
 * **Example** (Render a mapping without a final newline)
 *
 * ```ts
 * import { StringifyOptionsInput } from "./options.ts"
 * import { stringifyValue } from "./stringifier.ts"
 *
 * stringifyValue({ greeting: "hello" }, StringifyOptionsInput.make({ finalNewline: false })) // => "greeting: hello"
 * ```
 *
 * @category formatting
 */
export const stringifyValue: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Render a mapping without a final newline in a pipe)
   *
   * ```ts
   * import { StringifyOptionsInput } from "./options.ts"
   * import { stringifyValue } from "./stringifier.ts"
   * import { pipe } from "effect/Function"
   *
   * pipe({ greeting: "hello" }, stringifyValue(StringifyOptionsInput.make({ finalNewline: false }))) // => "greeting: hello"
   * ```
   */
  (options: StringifyOptionsInput): (value: unknown) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Render a mapping without a final newline)
   *
   * ```ts
   * import { StringifyOptionsInput } from "./options.ts"
   * import { stringifyValue } from "./stringifier.ts"
   *
   * stringifyValue({ greeting: "hello" }, StringifyOptionsInput.make({ finalNewline: false })) // => "greeting: hello"
   * ```
   */
  (value: unknown, options: StringifyOptionsInput): string
} = dual(2, (value: unknown, options: StringifyOptionsInput): string =>
  Result.match(stringifyValueResult(value, options), { onFailure: defect, onSuccess: identity })
)

/**
 * Converts a JavaScript value into YAML text, returning a circular reference or a nesting depth past the limit as a
 * failure instead of throwing it.
 *
 * **Example** (Render a scalar as a Result)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { StringifyOptionsInput } from "./options.ts"
 * import { stringifyValueResult } from "./stringifier.ts"
 *
 * Result.getOrThrow(stringifyValueResult(42, StringifyOptionsInput.make({}))) // => "42\n"
 * ```
 *
 * @category formatting
 */
export const stringifyValueResult: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Render a scalar as a Result)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { StringifyOptionsInput } from "./options.ts"
   * import { stringifyValueResult } from "./stringifier.ts"
   *
   * Result.getOrThrow(stringifyValueResult(42, StringifyOptionsInput.make({}))) // => "42\n"
   * ```
   */
  (value: unknown, options: StringifyOptionsInput): Result.Result<string, StringifyError>
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Render a scalar as a Result in a pipe)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { StringifyOptionsInput } from "./options.ts"
   * import { stringifyValueResult } from "./stringifier.ts"
   * import { pipe } from "effect/Function"
   *
   * Result.getOrThrow(pipe(42, stringifyValueResult(StringifyOptionsInput.make({})))) // => "42\n"
   * ```
   */
  (options: StringifyOptionsInput): (value: unknown) => Result.Result<string, StringifyError>
} = dual(2, (value: unknown, options: StringifyOptionsInput): Result.Result<string, StringifyError> =>
  Result.map(stringifyUnindentedLines(value, createContext(options), 0), (lines) => {
    const result = A.join(lines, "\n")
    return options.finalNewline ? `${result}\n` : result
  })
)

/**
 * Converts a composed YAML document AST into a YAML text string, preserving
 * the style metadata encoded in each AST node.
 *
 * **Details**
 *
 * Scalar nodes use their `style` field to control rendering; collection
 * nodes use their `style` field (`"block"` or `"flow"`). Nodes without an
 * explicit style fall back to the defaults in `options`.
 *
 * **Example** (Preserve a flow sequence in a composed document)
 *
 * ```ts
 * import { StringifyOptionsInput } from "./options.ts"
 * import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
 * import { stringifyDocument } from "./stringifier.ts"
 * import { YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"
 *
 * const doc = RawYamlDocument.make({
 *   contents: YamlSeq.make({
 *     items: [YamlScalar.make({ value: "hello", style: "plain", offset: 1, length: 5 })],
 *     style: "flow", offset: 0, length: 7
 *   }),
 *   errors: [], warnings: [], directives: [],
 *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
 * })
 * stringifyDocument(doc, StringifyOptionsInput.make({ finalNewline: false })) // => "[hello]"
 * ```
 *
 * @category formatting
 */
export const stringifyDocument: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Preserve a flow sequence in a composed document in a pipe)
   *
   * ```ts
   * import { StringifyOptionsInput } from "./options.ts"
   * import { pipe } from "effect/Function"
   * import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
   * import { stringifyDocument } from "./stringifier.ts"
   * import { YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"
   *
   * const doc = RawYamlDocument.make({
   *   contents: YamlSeq.make({
   *     items: [YamlScalar.make({ value: "hello", style: "plain", offset: 1, length: 5 })],
   *     style: "flow", offset: 0, length: 7
   *   }),
   *   errors: [], warnings: [], directives: [],
   *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
   * })
   * pipe(doc, stringifyDocument(StringifyOptionsInput.make({ finalNewline: false }))) // => "[hello]"
   * ```
   */
  (options: StringifyOptionsInput): (doc: RawYamlDocument) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Preserve a flow sequence in a composed document)
   *
   * ```ts
   * import { StringifyOptionsInput } from "./options.ts"
   * import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
   * import { stringifyDocument } from "./stringifier.ts"
   * import { YamlScalar, YamlSeq } from "@beep/yaml/YamlNode"
   *
   * const doc = RawYamlDocument.make({
   *   contents: YamlSeq.make({
   *     items: [YamlScalar.make({ value: "hello", style: "plain", offset: 1, length: 5 })],
   *     style: "flow", offset: 0, length: 7
   *   }),
   *   errors: [], warnings: [], directives: [],
   *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
   * })
   * stringifyDocument(doc, StringifyOptionsInput.make({ finalNewline: false })) // => "[hello]"
   * ```
   */
  (doc: RawYamlDocument, options: StringifyOptionsInput): string
} = dual(2, (doc: RawYamlDocument, options: StringifyOptionsInput): string =>
  Result.match(stringifyDocumentResult(doc, options), { onFailure: defect, onSuccess: identity })
)

/**
 * Converts a composed YAML document AST into YAML text, returning a nesting depth past the limit as a failure instead
 * of throwing it.
 *
 * **Example** (Render an empty document as a Result)
 *
 * ```ts
 * import * as Result from "effect/Result"
 * import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
 * import { StringifyOptionsInput } from "./options.ts"
 * import { stringifyDocumentResult } from "./stringifier.ts"
 *
 * const doc = RawYamlDocument.make({
 *   contents: null,
 *   errors: [], warnings: [], directives: [],
 *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
 * })
 * Result.getOrThrow(stringifyDocumentResult(doc, StringifyOptionsInput.make({}))) // => "null\n"
 * ```
 *
 * @category formatting
 */
export const stringifyDocumentResult: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Render an empty document as a Result)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
   * import { StringifyOptionsInput } from "./options.ts"
   * import { stringifyDocumentResult } from "./stringifier.ts"
   *
   * const doc = RawYamlDocument.make({
   *   contents: null,
   *   errors: [], warnings: [], directives: [],
   *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
   * })
   * Result.getOrThrow(stringifyDocumentResult(doc, StringifyOptionsInput.make({}))) // => "null\n"
   * ```
   */
  (doc: RawYamlDocument, options: StringifyOptionsInput): Result.Result<string, StringifyError>
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Render an empty document as a Result in a pipe)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import { pipe } from "effect/Function"
   * import { RawYamlDocument } from "../YamlRawDocument.schema.ts"
   * import { StringifyOptionsInput } from "./options.ts"
   * import { stringifyDocumentResult } from "./stringifier.ts"
   *
   * const doc = RawYamlDocument.make({
   *   contents: null,
   *   errors: [], warnings: [], directives: [],
   *   hasDocumentStart: false, hasDocumentEnd: false, hasDocumentStartTab: false
   * })
   * Result.getOrThrow(pipe(doc, stringifyDocumentResult(StringifyOptionsInput.make({})))) // => "null\n"
   * ```
   */
  (options: StringifyOptionsInput): (doc: RawYamlDocument) => Result.Result<string, StringifyError>
} = dual(2, (doc: RawYamlDocument, options: StringifyOptionsInput): Result.Result<string, StringifyError> =>
  Result.gen(function* () {
    const ctx = createContext(options)
    const finalNewline = options.finalNewline
    const docComment = ctx.forceDefaultStyles ? undefined : commentBlockText(doc.commentBefore)
    const contents =
      ctx.forceDefaultStyles && P.isNotNull(doc.contents)
        ? normalizeNodeTags(yield* stripNodeCommentsResult(doc.contents, 0), buildTagMap(doc.directives))
        : doc.contents
    if (P.isNull(contents)) return stringifyEmptyDocument(doc, ctx, docComment, finalNewline)
    return prependDocComment(docComment, yield* stringifyDocumentBody(doc, contents, ctx, finalNewline))
  })
)

const commentBlockText = (comment: string | undefined): string | undefined =>
  P.isNotUndefined(comment) ? A.join(commentBlockLines(comment), "\n") : undefined

const prependDocComment: {
  (docComment: string | undefined, text: string): string
  (text: string): (docComment: string | undefined) => string
} = dual(2, (docComment: string | undefined, text: string): string =>
  isNonEmptyText(docComment) ? `${docComment}\n${text}` : text
)

const applyFinalNewline: {
  (out: string, finalNewline: boolean): string
  (finalNewline: boolean): (out: string) => string
} = dual(2, (out: string, finalNewline: boolean): string => (finalNewline ? out : Str.replace(/\n$/, "")(out)))

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-document-comment-scopes.md
const stringifyEmptyDocument: {
  (doc: RawYamlDocument, ctx: StringifyContext, docComment: string | undefined, finalNewline: boolean): string
  (ctx: StringifyContext, docComment: string | undefined, finalNewline: boolean): (doc: RawYamlDocument) => string
} = dual(
  4,
  (doc: RawYamlDocument, ctx: StringifyContext, docComment: string | undefined, finalNewline: boolean): string => {
    if (ctx.forceDefaultStyles) return canonicalEmptyDocument(doc, finalNewline)
    if (hasEmptyDocumentFraming(doc, docComment)) {
      return applyFinalNewline(framedEmptyDocument(doc, docComment), finalNewline)
    }
    return finalNewline ? "null\n" : "null"
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-canonical-mode-libyaml-scalars.md
const canonicalEmptyDocument: {
  (doc: RawYamlDocument, finalNewline: boolean): string
  (finalNewline: boolean): (doc: RawYamlDocument) => string
} = dual(2, (doc: RawYamlDocument, finalNewline: boolean): string => {
  if (!doc.hasDocumentStart) return ""
  return applyFinalNewline(`---\n${doc.hasDocumentEnd ? "...\n" : ""}`, finalNewline)
})

const hasEmptyDocumentFraming: {
  (doc: RawYamlDocument, docComment: string | undefined): boolean
  (docComment: string | undefined): (doc: RawYamlDocument) => boolean
} = dual(
  2,
  (doc: RawYamlDocument, docComment: string | undefined): boolean =>
    P.isNotUndefined(docComment) ||
    P.isNotUndefined(doc.comment) ||
    doc.hasDocumentStart === true ||
    doc.hasDocumentEnd === true
)

const framedEmptyDocument: {
  (doc: RawYamlDocument, docComment: string | undefined): string
  (docComment: string | undefined): (doc: RawYamlDocument) => string
} = dual(2, (doc: RawYamlDocument, docComment: string | undefined): string => {
  const parts: string[] = []
  if (P.isNotUndefined(docComment)) parts.push(`${docComment}\n`)
  if (doc.hasDocumentStart) parts.push("---\n")
  if (doc.hasDocumentEnd) parts.push("...\n")
  if (P.isNotUndefined(doc.comment)) parts.push(`${A.join(commentBlockLines(doc.comment), "\n")}\n`)
  return A.join(parts, "")
})

const stringifyDocumentBody: {
  (
    doc: RawYamlDocument,
    contents: YamlNode,
    ctx: StringifyContext,
    finalNewline: boolean
  ): Result.Result<string, StringifyError>
  (
    contents: YamlNode,
    ctx: StringifyContext,
    finalNewline: boolean
  ): (doc: RawYamlDocument) => Result.Result<string, StringifyError>
} = dual(
  4,
  (
    doc: RawYamlDocument,
    contents: YamlNode,
    ctx: StringifyContext,
    finalNewline: boolean
  ): Result.Result<string, StringifyError> =>
    Result.map(stringifyNodeLines(contents, ctx, 0), (lines) =>
      renderDocumentBody(doc, contents, ctx, finalNewline, A.join(lines, "\n"))
    )
)

const renderDocumentBody: {
  (doc: RawYamlDocument, contents: YamlNode, ctx: StringifyContext, finalNewline: boolean, result: string): string
  (contents: YamlNode, ctx: StringifyContext, finalNewline: boolean, result: string): (doc: RawYamlDocument) => string
} = dual(
  5,
  (doc: RawYamlDocument, contents: YamlNode, ctx: StringifyContext, finalNewline: boolean, result: string): string => {
    const rendered = withRootHeaderComment(result, contents, ctx)
    const docEndFull = documentEndText(doc, contents, ctx, result)
    const bodyKeepsNewlineBeforeMarkerOrTrailer = finalNewline || Str.isNonEmpty(docEndFull)
    const body = bodyKeepsNewlineBeforeMarkerOrTrailer ? `${rendered}\n` : rendered
    const docEnd = Str.isEmpty(docEndFull) ? docEndFull : applyFinalNewline(docEndFull, finalNewline)
    // https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-document-comment-scopes.md
    const rootLeadingText = ctx.forceDefaultStyles ? undefined : commentBlockText(contents.commentBefore)
    const rootLeading = P.isUndefined(rootLeadingText) ? "" : `${rootLeadingText}\n`
    return doc.hasDocumentStart
      ? frameAfterDocumentStart(contents, body, docEnd, rootLeading)
      : `${rootLeading}${body}${docEnd}`
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-document-comment-scopes.md
const withRootHeaderComment: {
  (result: string, contents: YamlNode, ctx: StringifyContext): string
  (contents: YamlNode, ctx: StringifyContext): (result: string) => string
} = dual(3, (result: string, contents: YamlNode, ctx: StringifyContext): string => {
  if (ctx.forceDefaultStyles || !isYamlScalar(contents) || !isBlockStyle(contents.style)) return result
  return P.isUndefined(contents.comment) ? result : withHeaderComment(result, contents.comment)
})

const documentEndText: {
  (doc: RawYamlDocument, contents: YamlNode, ctx: StringifyContext, result: string): string
  (contents: YamlNode, ctx: StringifyContext, result: string): (doc: RawYamlDocument) => string
} = dual(4, (doc: RawYamlDocument, contents: YamlNode, ctx: StringifyContext, result: string): string => {
  const docEndMarker = doc.hasDocumentEnd || needsCanonicalTerminator(doc, contents, ctx, result) ? "...\n" : ""
  const docCommentAfter = ctx.forceDefaultStyles ? undefined : commentBlockText(doc.comment)
  return P.isNotUndefined(docCommentAfter) ? `${docEndMarker}${docCommentAfter}\n` : docEndMarker
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-canonical-mode-libyaml-scalars.md
const needsCanonicalTerminator: {
  (doc: RawYamlDocument, contents: YamlNode, ctx: StringifyContext, result: string): boolean
  (contents: YamlNode, ctx: StringifyContext, result: string): (doc: RawYamlDocument) => boolean
} = dual(4, (doc: RawYamlDocument, contents: YamlNode, ctx: StringifyContext, result: string): boolean => {
  if (!ctx.forceDefaultStyles) return false
  return (
    endsWithKeepChomp(result) ||
    doc.hasDocumentStartTab === true ||
    (doc.hasDocumentStart && isTerminatedRootScalar(contents))
  )
})

function isTerminatedRootScalar(contents: YamlNode): boolean {
  if (!isYamlScalar(contents) || contents.style !== "plain") return false
  const anchoredUntagged = P.isNotUndefined(contents.anchor) && !isNonEmptyText(contents.tag)
  const directiveLikeMultiline =
    contents.sourceMultiline === true && P.isString(contents.value) && / %[A-Z]/.test(contents.value)
  return anchoredUntagged || directiveLikeMultiline
}

const frameAfterDocumentStart: {
  (contents: YamlNode, body: string, docEnd: string, rootLeading: string): string
  (body: string, docEnd: string, rootLeading: string): (contents: YamlNode) => string
} = dual(4, (contents: YamlNode, body: string, docEnd: string, rootLeading: string): string => {
  const metaStr = rootMetadataPrefix(contents)
  if (P.isNotUndefined(metaStr)) {
    const sep = isYamlMap(contents) || isYamlSeq(contents) ? "\n" : " "
    const bodyClean = stripRootMetadata(body, metaStr)
    return `--- ${metaStr}${Str.isEmpty(rootLeading) ? sep : `\n${rootLeading}`}${bodyClean}${docEnd}`
  }
  if (isYamlScalar(contents) && Str.isEmpty(rootLeading)) return `--- ${body}${docEnd}`
  return `---\n${rootLeading}${body}${docEnd}`
})

const rootMetadataPrefix = (contents: YamlNode): string | undefined =>
  buildMetadataPrefix("tag" in contents ? contents.tag : undefined, "anchor" in contents ? contents.anchor : undefined)

const stripRootMetadata: {
  (body: string, metaStr: string): string
  (metaStr: string): (body: string) => string
} = dual(2, (body: string, metaStr: string): string => {
  const metaLinePrefix = `${metaStr}\n`
  if (Str.startsWith(metaLinePrefix)(body)) return Str.slice(metaLinePrefix.length)(body)
  const metaInlinePrefix = `${metaStr} `
  return Str.startsWith(metaInlinePrefix)(body) ? Str.slice(metaInlinePrefix.length)(body) : body
})
