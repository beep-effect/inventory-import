/**
 * Resolves scalars: plain, quoted and block text to its value under the core schema and the explicit tags. A plain scalar's value follows the YAML 1.2 core schema; YAML 1.1 readings apply only when the options ask for them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as Match from "effect/Match"
import * as MutableRef from "effect/MutableRef"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import * as O from "@beep/utils/Option"

import type { ScalarStyle } from "../../YamlNode.ts"
import { YamlScalar } from "../../YamlNode.ts"
import { RawDiagnostic } from "../../YamlRawDocument.schema.ts"
import { findKeyIndent, foldBlockLines, hasBlockContent, lineStartOf } from "../blockScalar.ts"
import type { CstNode } from "../cst.ts"
import { childrenOf } from "../cst.ts"
import { CstNodeType } from "../cst.ts"
import { isBlank, trimmed, trimmedStart } from "../text.ts"
import { registerAnchor, registerMetaAnchor } from "./anchors.ts"
import { rawCommentText } from "./comments.ts"
import type { ComposerState, NodeMeta } from "./state.ts"
import { lineCol } from "./state.ts"
import { resolveTagHandle } from "./tags.ts"

const NULL_RE = /^(?:null|Null|NULL|~)$/
const TRUE_RE = /^(?:true|True|TRUE)$/
const FALSE_RE = /^(?:false|False|FALSE)$/
const INT_RE = /^[-+]?[0-9]+$/
const OCT_RE = /^0o[0-7]+$/
const HEX_RE = /^0x[\dA-Fa-f]+$/
const FLOAT_RE = /^[-+]?(?:\.[0-9]+|[0-9]+(?:\.[0-9]*)?)(?:[eE][-+]?[0-9]+)?$/
const INF_RE = /^[-+]?\.(?:inf|Inf|INF)$/
const NAN_RE = /^\.(?:nan|NaN|NAN)$/

const safeParseInt: {
  (value: string, radix: number): number | bigint
  (radix: number): (value: string) => number | bigint
} = dual(2, (value: string, radix: number): number | bigint => {
  const n = Number.parseInt(value, radix)
  if (Number.isSafeInteger(n)) return n
  const prefix = radix === 16 ? "0x" : radix === 8 ? "0o" : ""
  return BigInt(`${prefix}${value}`)
})

/**
 * Classifies a plain scalar's numeric form for duplicate-key identity.
 *
 * **Details**
 *
 * `1` is an `!!int` and `1.0` an `!!float` even though both resolve to the JS number `1`,
 * so they are distinct mapping keys; `1` and `0x1` are both `!!int 1` and so
 * are the same key. Returns `None` for non-numeric plain text. Uses the same
 * regexes as `resolvePlainScalar` so the classification always agrees
 * with how the value was resolved.
 *
 * **Example** (Distinguish integer and floating keys)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { classifyPlainNumeric } from "./scalars.ts";
 *
 * import * as O from "effect/Option";
 *
 * const kinds = A.map(["1", "1.0", "0x1"], (raw) => O.getOrUndefined(classifyPlainNumeric(raw)))
 * kinds // => ["int", "float", "int"]
 * ```
 *
 * @category parsing
 */
export function classifyPlainNumeric(raw: string): O.Option<"int" | "float"> {
  const t = trimmed(raw)
  if (OCT_RE.test(t) || HEX_RE.test(t) || INT_RE.test(t)) return O.some("int")
  if (INF_RE.test(t) || NAN_RE.test(t) || FLOAT_RE.test(t)) return O.some("float")
  return O.none()
}

const signedInfinity = (value: string): number =>
  Str.startsWith("-")(value) ? -Number.POSITIVE_INFINITY : Number.POSITIVE_INFINITY

const PLAIN_SCALAR_RULES_IN_ORDER: ReadonlyArray<readonly [pattern: RegExp, resolve: (value: string) => unknown]> = [
  [NULL_RE, () => null],
  [TRUE_RE, () => true],
  [FALSE_RE, () => false],
  [OCT_RE, (value) => safeParseInt(Str.slice(2)(value), 8)],
  [HEX_RE, (value) => safeParseInt(Str.slice(2)(value), 16)],
  [INT_RE, (value) => safeParseInt(value, 10)],
  [INF_RE, signedInfinity],
  [NAN_RE, () => Number.NaN],
  [FLOAT_RE, (value) => Number.parseFloat(value)]
]

function resolvePlainScalar(value: string): unknown {
  if (Str.isEmpty(value)) return null
  for (const [pattern, resolve] of PLAIN_SCALAR_RULES_IN_ORDER) {
    if (pattern.test(value)) return resolve(value)
  }
  return value
}

const resolveTaggedScalar: {
  (rawValue: string, tag: string): unknown
  (tag: string): (rawValue: string) => unknown
} = dual(2, (rawValue: string, tag: string): unknown =>
  Match.value(tag).pipe(
    Match.when(Match.is("!!str", "tag:yaml.org,2002:str"), () => rawValue),
    Match.when(Match.is("!!int", "tag:yaml.org,2002:int"), () => {
      if (OCT_RE.test(rawValue)) return safeParseInt(Str.slice(2)(rawValue), 8)
      if (HEX_RE.test(rawValue)) return safeParseInt(Str.slice(2)(rawValue), 16)
      if (INT_RE.test(rawValue)) return safeParseInt(rawValue, 10)
      const n = Number.parseInt(rawValue, 10)
      return Number.isNaN(n) ? rawValue : n
    }),
    Match.when(Match.is("!!float", "tag:yaml.org,2002:float"), () => {
      if (INF_RE.test(rawValue)) return signedInfinity(rawValue)
      if (NAN_RE.test(rawValue)) return Number.NaN
      const n = Number.parseFloat(rawValue)
      return Object.is(n, Number.NaN) ? rawValue : n
    }),
    Match.when(Match.is("!!bool", "tag:yaml.org,2002:bool"), () => {
      if (TRUE_RE.test(rawValue)) return true
      if (FALSE_RE.test(rawValue)) return false
      return rawValue
    }),
    Match.when(Match.is("!!null", "tag:yaml.org,2002:null"), () => null),
    Match.orElse(() => rawValue)
  )
)

type ResolveScalarContext = readonly [
  style: ScalarStyle,
  tag?: string | undefined,
  state?: ComposerState | undefined,
  tagSpan?: NodeMeta["tagSpan"]
]

/**
 * Resolves scalar text using an explicit YAML tag or the plain-style Core Schema rules.
 *
 * **Details**
 *
 * Without a tag, quoted and block styles retain their string values. With a composer
 * state, tag handles are expanded before resolution. Plain integers beyond the safe
 * integer range resolve to bigint to avoid silent precision loss.
 *
 * **Example** (Resolve plain and quoted numbers)
 *
 * ```ts
 * import { resolveScalar } from "./scalars.ts";
 *
 * resolveScalar("42", ["plain"]) // => 42
 * resolveScalar("42", ["double-quoted"]) // => "42"
 * ```
 *
 * @category parsing
 */
export const resolveScalar: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Resolve plain and quoted numbers in a pipe)
   *
   * ```ts
   * import { resolveScalar } from "./scalars.ts";
   * import { pipe } from "effect/Function"
   *
   * pipe("42", resolveScalar(["plain"])) // => 42
   * resolveScalar("42", ["double-quoted"]) // => "42"
   * ```
   */
  ([style, tag, state, tagSpan]: ResolveScalarContext): (rawValue: string) => unknown
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Resolve plain and quoted numbers)
   *
   * ```ts
   * import { resolveScalar } from "./scalars.ts";
   *
   * resolveScalar("42", ["plain"]) // => 42
   * resolveScalar("42", ["double-quoted"]) // => "42"
   * ```
   */
  (rawValue: string, [style, tag, state, tagSpan]: ResolveScalarContext): unknown
} = dual(2, (rawValue: string, [style, tag, state, tagSpan]: ResolveScalarContext): unknown => {
  if (P.isNotUndefined(tag) && Str.isNonEmpty(tag)) {
    const resolvedTag = P.isNotUndefined(state) ? resolveTagHandle(tag, state, tagSpan) : tag
    return resolveTaggedScalar(rawValue, resolvedTag)
  }
  if (style !== "plain") return rawValue
  return resolvePlainScalar(rawValue)
})

/**
 * Identifies plain, quoted, literal, or folded scalar syntax from a CST source slice.
 *
 * **Example** (Identify single quoted syntax)
 *
 * ```ts
 * import { getScalarStyle } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "'hello'", offset: 0, length: 7 });
 * getScalarStyle(node) // => "single-quoted"
 * ```
 *
 * @category parsing
 */
export function getScalarStyle(node: CstNode): ScalarStyle {
  if (CstNodeType.is.BlockScalar(node.type)) {
    const ch = trimmedStart(node.source)[0]
    return ch === ">" ? "block-folded" : "block-literal"
  }
  const first = node.source[0]
  if (first === "'") return "single-quoted"
  if (first === '"') return "double-quoted"
  return "plain"
}

/**
 * Extracts the chomp indicator from a block scalar's header.
 *
 * **Details**
 *
 * Returns "strip" for `-`, "keep" for `+`, "clip" otherwise (default).
 * Returns `None` for non-block scalars.
 *
 * **Example** (Read the keep indicator)
 *
 * ```ts
 * import { getBlockChomp } from "./scalars.ts";
 * import * as O from "effect/Option";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "BlockScalar", source: "|+", offset: 0, length: 2 });
 * O.getOrUndefined(getBlockChomp(node)) // => "keep"
 * ```
 *
 * @category parsing
 */
export function getBlockChomp(node: CstNode): O.Option<"strip" | "clip" | "keep"> {
  if (!CstNodeType.is.BlockScalar(node.type)) return O.none()
  const headerIndicatorRun = blockHeaderIndicators(node)
  if (O.exists(headerIndicatorRun, Str.includes("+"))) return O.some("keep")
  if (O.exists(headerIndicatorRun, Str.includes("-"))) return O.some("strip")
  return O.some("clip")
}

/** The indicator run after a block scalar's `|` or `>`, none when the header carries no run. */
const blockHeaderIndicators = (node: CstNode): O.Option<string> =>
  pipe(
    Str.match(/^[|>]([0-9+-]*)/)(trimmedStart(node.source)),
    O.flatMap((match) => A.get(match, 1))
  )

/**
 * Extracts the explicit indentation-indicator digit from a block scalar's header.
 *
 * **Details**
 *
 * Headers such as `|2` and `>1+` carry an explicit digit. Returns `None` when
 * the header carries none (the reader auto-detects) or the node is not a block
 * scalar. Inspects only the indicator run — see {@link getBlockChomp} for why
 * the rest of the header line (a comment can contain digits) must not be read.
 *
 * **Example** (Read explicit block indentation)
 *
 * ```ts
 * import { getBlockIndent } from "./scalars.ts";
 * import * as O from "effect/Option";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "BlockScalar", source: "|2", offset: 0, length: 2 });
 * O.getOrUndefined(getBlockIndent(node)) // => 2
 * ```
 *
 * @category parsing
 */
export function getBlockIndent(node: CstNode): O.Option<number> {
  if (!CstNodeType.is.BlockScalar(node.type)) return O.none()
  return pipe(blockHeaderIndicators(node), O.flatMap(Str.match(/[1-9]/)), O.flatMap(A.head), O.map(Number))
}

function blockScalarHeaderComment(cst: CstNode): string | undefined {
  const src = trimmedStart(cst.source)
  const header = O.match(Str.search(/[\r\n]/)(src), { onNone: () => src, onSome: (nl) => Str.slice(0, nl)(src) })
  const foundHash = Str.indexOf("#")(header)
  if (O.isNone(foundHash) || foundHash.value < 1) return undefined
  const hash = foundHash.value
  const before = header[hash - 1]
  const separatedFromIndicators = before === " " || before === "\t"
  if (!separatedFromIndicators) return undefined
  return rawCommentText(Str.slice(hash)(header))
}

/**
 * Decodes a CST scalar into text by removing syntax, unescaping quotes, and folding lines.
 *
 * **Details**
 *
 * For block scalars with explicit indentation, supply the full document text so
 * the indentation digit is interpreted relative to the parent block context.
 *
 * **Example** (Decode a plain scalar)
 *
 * ```ts
 * import { getScalarValue } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: " hello ", offset: 0, length: 7 });
 * getScalarValue(node) // => "hello"
 * ```
 *
 * @category parsing
 */
export const getScalarValue: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Decode a plain scalar in a pipe)
   *
   * ```ts
   * import { getScalarValue } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: " hello ", offset: 0, length: 7 });
   * pipe(node, getScalarValue(undefined)) // => "hello"
   * ```
   */
  (fullText?: string): (node: CstNode) => string
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Decode a plain scalar)
   *
   * ```ts
   * import { getScalarValue } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: " hello ", offset: 0, length: 7 });
   * getScalarValue(node, undefined) // => "hello"
   * ```
   */
  (node: CstNode, fullText?: string): string
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (node: CstNode, fullText?: string): string => {
    if (CstNodeType.is.BlockScalar(node.type)) return decodeBlockScalar(node.source, fullText, node.offset)
    const style = getScalarStyle(node)
    if (style === "single-quoted") return decodeSingleQuoted(node.source)
    if (style === "double-quoted") return decodeDoubleQuoted(node.source)
    return decodePlainScalar(node.source)
  }
)

function decodePlainScalar(raw: string): string {
  const trimmed = plainSourceText(raw)
  if (!Str.includes("\n")(trimmed)) return trimmed
  return foldFlowLines(trimmed)
}

const plainSourceText = (raw: string): string => Str.replace(/\r\n?/g, "\n")(trimmed(raw))

function decodeSingleQuoted(raw: string): string {
  const inner = Str.slice(1, -1)(raw)
  const unescaped = Str.replace(/''/g, "'")(inner)
  if (!Str.includes("\n")(unescaped)) return unescaped
  return foldFlowLines(unescaped)
}

const SIMPLE_ESCAPES: { readonly [escape: string]: string | undefined } = {
  "\\": "\\",
  '"': '"',
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
  "0": "\0",
  a: "\x07",
  e: "\x1B",
  v: "\x0B",
  " ": " ",
  N: "\u0085",
  _: " ",
  L: " ",
  P: " "
}

const lastUnicodeCodePoint = 0x10ffff

const HEX_ESCAPES: {
  readonly [escape: string]: readonly [width: number, decode: (code: number) => string] | undefined
} = {
  x: [2, (code) => String.fromCharCode(code)],
  u: [4, (code) => String.fromCodePoint(code)],
  U: [8, (code) => (code <= lastUnicodeCodePoint ? String.fromCodePoint(code) : "�")]
}

const makeDoubleQuotedCursor = (inner: string) => ({ inner, result: "", untrimmableEnd: 0, i: 0 })
type DoubleQuotedCursor = ReturnType<typeof makeDoubleQuotedCursor>

const skipBlanks: {
  (text: string, i: number): number
  (i: number): (text: string) => number
} = dual(2, (text: string, i: number): number => {
  let j = i
  while (text[j] === " " || text[j] === "\t") j++
  return j
})

const isBreakAt: {
  (text: string, i: number): boolean
  (i: number): (text: string) => boolean
} = dual(2, (text: string, i: number): boolean => text[i] === "\n" || text[i] === "\r")

const escapeText: {
  (cur: DoubleQuotedCursor, esc: string | undefined): string
  (esc: string | undefined): (cur: DoubleQuotedCursor) => string
} = dual(2, (cur: DoubleQuotedCursor, esc: string | undefined): string => {
  if (P.isUndefined(esc)) return "\\"
  const simple = SIMPLE_ESCAPES[esc]
  if (P.isNotUndefined(simple)) return simple
  const hex = HEX_ESCAPES[esc]
  if (P.isUndefined(hex)) return esc
  const [width, decode] = hex
  const digits = Str.slice(cur.i + 1, cur.i + 1 + width)(cur.inner)
  cur.i += width
  return decode(Number.parseInt(digits, 16))
})

const decodeEscape = (cur: DoubleQuotedCursor): void => {
  cur.i++
  const esc = cur.inner[cur.i]
  const escapedLineBreak = esc === "\n" || esc === "\r"
  if (escapedLineBreak) {
    cur.i = skipBlanks(cur.inner, skipLineBreak(cur.inner, cur.i))
    return
  }
  cur.result += escapeText(cur, esc)
  cur.untrimmableEnd = cur.result.length
  cur.i++
}

const foldBareNewline: {
  (cur: DoubleQuotedCursor, ch: string): void
  (ch: string): (cur: DoubleQuotedCursor) => void
} = dual(2, (cur: DoubleQuotedCursor, ch: string): void => {
  cur.result = Str.slice(0, cur.untrimmableEnd)(cur.result)
  cur.i = skipBlanks(cur.inner, cur.i + (ch === "\r" ? 2 : 1))
  if (!isBreakAt(cur.inner, cur.i)) cur.result += " "
  while (isBreakAt(cur.inner, cur.i)) {
    cur.result += "\n"
    cur.i = skipBlanks(cur.inner, skipLineBreak(cur.inner, cur.i))
  }
  cur.untrimmableEnd = cur.result.length
})

const appendLiteral: {
  (cur: DoubleQuotedCursor, ch: string | undefined): void
  (ch: string | undefined): (cur: DoubleQuotedCursor) => void
} = dual(2, (cur: DoubleQuotedCursor, ch: string | undefined): void => {
  cur.result += ch
  if (ch !== " " && ch !== "\t") cur.untrimmableEnd = cur.result.length
  cur.i++
})

function decodeDoubleQuoted(raw: string): string {
  const cur = makeDoubleQuotedCursor(Str.slice(1, -1)(raw))
  while (cur.i < cur.inner.length) {
    const ch = cur.inner[cur.i]
    if (ch === "\\") decodeEscape(cur)
    else if (ch === "\n" || (ch === "\r" && cur.inner[cur.i + 1] === "\n")) foldBareNewline(cur, ch)
    else appendLiteral(cur, ch)
  }
  return cur.result
}

/**
 * Applies YAML 1.2 §6.5 flow line folding to a string.
 *
 * **Details**
 *
 * - Split into lines, trim trailing whitespace from each
 * - Newline between non-empty lines becomes a space
 * - Empty line preserved as newline in output
 * - Leading whitespace (indentation) on continuation lines trimmed
 *
 * **Example** (Fold a continuation line)
 *
 * ```ts
 * import { foldFlowLines } from "./scalars.ts";
 *
 * foldFlowLines("hello\n  world") // => "hello world"
 * ```
 *
 * @category parsing
 */
export function foldFlowLines(text: string): string {
  const lines = Str.split("\n")(text)
  const continuations = A.tailNonEmpty(lines)
  return A.reduce(continuations, Str.replace(/[ \t]+$/, "")(A.headNonEmpty(lines)), (result, line, i) =>
    foldContinuationLine(result, line, i === continuations.length - 1)
  )
}

const foldContinuationLine: {
  (result: string, line: string, isClosingDelimiterLine: boolean): string
  (line: string, isClosingDelimiterLine: boolean): (result: string) => string
} = dual(3, (result: string, line: string, isClosingDelimiterLine: boolean): string => {
  const content = isClosingDelimiterLine ? trimmedStart(line) : trimmed(line)
  const endsInEmptyLineBreak = result[result.length - 1] === "\n"
  if (Str.isNonEmpty(content))
    return (Str.isNonEmpty(result) && !endsInEmptyLineBreak ? `${result} ` : result) + content
  if (!isClosingDelimiterLine) return `${result}\n`
  return endsInEmptyLineBreak ? result : `${result} `
})

/**
 * Collects a multi-line plain scalar key from consecutive CST children.
 *
 * **Details**
 *
 * Like `collectMultilinePlainScalar`, but for keys: collects plain scalars
 * up until the `:` value separator, merging them with flow line folding.
 * Returns the folded key text and the index after the last consumed child.
 *
 * **Example** (Collect a key fragment)
 *
 * ```ts
 * import { collectMultilineKey } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * collectMultilineKey([node], 0).value // => "hello"
 * ```
 *
 * @category parsing
 */
export const collectMultilineKey: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Collect a key fragment in a pipe)
   *
   * ```ts
   * import { collectMultilineKey } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * pipe([node], collectMultilineKey(0)).value // => "hello"
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => { readonly value: string; readonly nextIdx: number }
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Collect a key fragment)
   *
   * ```ts
   * import { collectMultilineKey } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * collectMultilineKey([node], 0).value // => "hello"
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): { readonly value: string; readonly nextIdx: number }
} = dual(
  2,
  (children: ReadonlyArray<CstNode>, startIdx: number): { readonly value: string; readonly nextIdx: number } => {
    const firstChild = A.get(children, startIdx)
    if (O.isNone(firstChild) || !CstNodeType.is.FlowScalar(firstChild.value.type)) {
      return {
        value: O.match(firstChild, { onNone: () => "", onSome: (child) => trimmed(child.source) }),
        nextIdx: startIdx + 1
      }
    }
    const first = firstChild.value

    // https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-plain-continuation-lines.md
    const plain = isPlainFlowScalar(first)
    const seed = plain ? plainSourceText(first.source) : trimmed(first.source)
    const parts: string[] = [seed]
    const idx = collectKeyContinuation(children, startIdx + 1, parts)
    return { value: parts.length === 1 && !plain ? seed : foldFlowLines(A.join(parts, "\n")), nextIdx: idx }
  }
)

const isPlainFlowScalar = (c: CstNode): boolean => CstNodeType.is.FlowScalar(c.type) && getScalarStyle(c) === "plain"

const isBlankTrivia = (c: CstNode): boolean =>
  CstNodeType.is.Newline(c.type) || (CstNodeType.is.Whitespace(c.type) && isBlank(c.source))

const isSegmentBoundary = (c: CstNode): boolean =>
  CstNodeType.is.Whitespace(c.type) && (c.source === ":" || c.source === ",")

const collectKeyContinuation: {
  (children: ReadonlyArray<CstNode>, startIdx: number, parts: string[]): number
  (startIdx: number, parts: string[]): (children: ReadonlyArray<CstNode>) => number
} = dual(3, (children: ReadonlyArray<CstNode>, startIdx: number, parts: string[]): number => {
  let idx = startIdx
  for (; idx < children.length; idx++) {
    const child = children[idx]
    if (P.isUndefined(child) || isSegmentBoundary(child)) break
    if (isPlainFlowScalar(child)) parts.push(plainSourceText(child.source))
    else if (!isBlankTrivia(child)) break
  }
  return idx
})

const extractLineContent: {
  (text: string, offset: number): { readonly lineText: string; readonly lineEndOffset: number }
  (offset: number): (text: string) => { readonly lineText: string; readonly lineEndOffset: number }
} = dual(2, (text: string, offset: number): { readonly lineText: string; readonly lineEndOffset: number } => {
  let lineStart = offset
  while (lineStart > 0 && text[lineStart - 1] !== "\n" && text[lineStart - 1] !== "\r") {
    lineStart--
  }
  let lineEnd = offset
  while (lineEnd < text.length && text[lineEnd] !== "\n" && text[lineEnd] !== "\r") {
    lineEnd++
  }
  return { lineText: trimmed(Str.slice(lineStart, lineEnd)(text)), lineEndOffset: lineEnd }
})

const skipChildrenOnLine: {
  (children: ReadonlyArray<CstNode>, startIdx: number, lineEndOffset: number): number
  (startIdx: number, lineEndOffset: number): (children: ReadonlyArray<CstNode>) => number
} = dual(3, (children: ReadonlyArray<CstNode>, startIdx: number, lineEndOffset: number): number => {
  let idx = startIdx
  while (idx < children.length) {
    const c = children[idx]
    if (P.isUndefined(c)) break
    const newlineEndingThisLine = CstNodeType.is.Newline(c.type) && c.offset >= lineEndOffset
    if (newlineEndingThisLine) break
    const startsPastLineEnd = c.offset > lineEndOffset
    if (startsPastLineEnd) break
    idx++
  }
  return idx
})

/**
 * Collects a multi-line plain scalar from consecutive CST children.
 *
 * **Details**
 *
 * Starting from a plain flow-scalar at `startIdx`, look ahead through
 * newlines and whitespace for more plain flow-scalars that continue the
 * same value. Returns the folded scalar text and the index after the last
 * consumed child.
 *
 * A continuation scalar must:
 * - Be a plain flow-scalar (not quoted)
 * - NOT be followed by a value-sep (`:`) — that makes it a mapping key
 * - Be separated from the previous scalar only by newlines/whitespace
 *
 * When the lexer mis-tokenizes continuation line content as anchors, tags,
 * aliases, directives, or block-seq entries, this function detects such
 * lines and extracts the raw source text as continuation parts (3MYT, FBC9,
 * XLQ9, AB8U).
 *
 * `endOffset` is the source end of the last consumed fragment, so callers
 * can span the composed scalar node across the whole folded value (the
 * sourceMultiline decoration pass then stamps it from the span).
 *
 * **Example** (Collect a scalar fragment)
 *
 * ```ts
 * import { collectMultilinePlainScalar } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * collectMultilinePlainScalar([node], 0).value // => "hello"
 * ```
 *
 * @category parsing
 */
export const collectMultilinePlainScalar: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Collect a scalar fragment in a pipe)
   *
   * ```ts
   * import { collectMultilinePlainScalar } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * pipe([node], collectMultilinePlainScalar(0, undefined, undefined)).value // => "hello"
   * ```
   */
  (
    startIdx: number,
    minContinuationColumn?: number,
    sourceText?: string
  ): (children: ReadonlyArray<CstNode>) => {
    readonly value: string
    readonly nextIdx: number
    readonly partsCount: number
    readonly endOffset: number
  }
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Collect a scalar fragment)
   *
   * ```ts
   * import { collectMultilinePlainScalar } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * collectMultilinePlainScalar([node], 0, undefined, undefined).value // => "hello"
   * ```
   */
  (
    children: ReadonlyArray<CstNode>,
    startIdx: number,
    minContinuationColumn?: number,
    sourceText?: string
  ): { readonly value: string; readonly nextIdx: number; readonly partsCount: number; readonly endOffset: number }
} = dual(
  (args) => A.isArray(args[0]),
  (
    children: ReadonlyArray<CstNode>,
    startIdx: number,
    minContinuationColumn?: number,
    sourceText?: string
  ): { readonly value: string; readonly nextIdx: number; readonly partsCount: number; readonly endOffset: number } => {
    const first = children[startIdx]
    if (P.isUndefined(first) || !isPlainFlowScalar(first)) return singleScalarFragment(first, startIdx)

    const cur = makePlainScalarCursor({ children, first, startIdx, minContinuationColumn, sourceText })
    while (cur.idx < children.length) {
      const child = children[cur.idx]
      if (P.isUndefined(child) || !stepPlainContinuation(cur, child)) break
    }

    if (cur.parts.length === 1) {
      return { value: decodePlainScalar(first.source), nextIdx: cur.idx, partsCount: 1, endOffset: cur.endOffset }
    }

    return {
      value: foldFlowLines(A.join(cur.parts, "\n")),
      nextIdx: cur.idx,
      partsCount: cur.parts.length,
      endOffset: cur.endOffset
    }
  }
)

const singleScalarFragment: {
  (
    first: CstNode | undefined,
    startIdx: number
  ): { readonly value: string; readonly nextIdx: number; readonly partsCount: number; readonly endOffset: number }
  (startIdx: number): (first: CstNode | undefined) => {
    readonly value: string
    readonly nextIdx: number
    readonly partsCount: number
    readonly endOffset: number
  }
} = dual(
  2,
  (
    first: CstNode | undefined,
    startIdx: number
  ): { readonly value: string; readonly nextIdx: number; readonly partsCount: number; readonly endOffset: number } => {
    if (P.isUndefined(first)) return { value: "", nextIdx: startIdx + 1, partsCount: 1, endOffset: 0 }
    const endOffset = first.offset + first.length
    const value = CstNodeType.is.FlowScalar(first.type) ? getScalarValue(first) : trimmed(first.source)
    return { value, nextIdx: startIdx + 1, partsCount: 1, endOffset }
  }
)

const makePlainScalarCursor = ({
  children,
  first,
  startIdx,
  minContinuationColumn,
  sourceText
}: {
  readonly children: ReadonlyArray<CstNode>
  readonly first: CstNode
  readonly startIdx: number
  readonly minContinuationColumn: number | undefined
  readonly sourceText: string | undefined
}) => ({
  children,
  minContinuationColumn,
  sourceText,
  parts: [plainSourceText(first.source)],
  endOffset: first.offset + first.length,
  emptyLines: 0,
  idx: startIdx + 1,
  sawNewline: false
})
type PlainScalarCursor = ReturnType<typeof makePlainScalarCursor>

const plainRunTerminators: ReadonlyArray<string> = [":", "?", "-", ","]

const stepPlainContinuation: {
  (cur: PlainScalarCursor, child: CstNode): boolean
  (child: CstNode): (cur: PlainScalarCursor) => boolean
} = dual(2, (cur: PlainScalarCursor, child: CstNode): boolean => {
  if (CstNodeType.is.Newline(child.type)) {
    cur.emptyLines++
    cur.sawNewline = true
    cur.idx++
    return true
  }
  if (CstNodeType.is.Whitespace(child.type)) {
    if (A.contains(plainRunTerminators, child.source)) return false
    cur.idx++
    return true
  }
  if (CstNodeType.is.Comment(child.type)) return false
  return isPlainFlowScalar(child) ? mergePlainScalar(cur, child) : absorbMistokenizedLine(cur, child)
})

const pushPlainScalarPart: {
  (cur: PlainScalarCursor, part: string, endOffset: number): void
  (part: string, endOffset: number): (cur: PlainScalarCursor) => void
} = dual(3, (cur: PlainScalarCursor, part: string, endOffset: number): void => {
  const emptyLinesBetween = cur.emptyLines - 1
  for (let e = 0; e < emptyLinesBetween; e++) cur.parts.push("")
  cur.parts.push(part)
  cur.endOffset = endOffset
  cur.emptyLines = 0
  cur.sawNewline = false
})

const isBelowContinuationColumn: {
  (cur: PlainScalarCursor, child: CstNode): boolean
  (child: CstNode): (cur: PlainScalarCursor) => boolean
} = dual(
  2,
  (cur: PlainScalarCursor, child: CstNode): boolean =>
    P.isNotUndefined(cur.minContinuationColumn) &&
    P.isNotUndefined(cur.sourceText) &&
    Str.isNonEmpty(cur.sourceText) &&
    lineCol(cur.sourceText, child.offset).column < cur.minContinuationColumn
)

const mergePlainScalar: {
  (cur: PlainScalarCursor, child: CstNode): boolean
  (child: CstNode): (cur: PlainScalarCursor) => boolean
} = dual(2, (cur: PlainScalarCursor, child: CstNode): boolean => {
  if (hasValueSepAfterInList(cur.children, cur.idx + 1) || hasBlockMapAfterInList(cur.children, cur.idx + 1)) {
    return false
  }
  if (isBelowContinuationColumn(cur, child)) return false
  pushPlainScalarPart(cur, plainSourceText(child.source), child.offset + child.length)
  cur.idx++
  return true
})

const continuationSourceText: {
  (cur: PlainScalarCursor, child: CstNode): string | undefined
  (child: CstNode): (cur: PlainScalarCursor) => string | undefined
} = dual(2, (cur: PlainScalarCursor, child: CstNode): string | undefined =>
  cur.sawNewline &&
  !CstNodeType.is.FlowScalar(child.type) &&
  !CstNodeType.is.BlockScalar(child.type) &&
  (P.isUndefined(cur.sourceText) || Str.isNonEmpty(cur.sourceText))
    ? cur.sourceText
    : undefined
)

const isContinuationColumn: {
  (cur: PlainScalarCursor, child: CstNode, childCol: number): boolean
  (child: CstNode, childCol: number): (cur: PlainScalarCursor) => boolean
} = dual(3, (cur: PlainScalarCursor, child: CstNode, childCol: number): boolean => {
  if (CstNodeType.is.Directive(child.type)) return true
  if (P.isNotUndefined(cur.minContinuationColumn) && childCol < cur.minContinuationColumn) return false
  return childCol > 0
})

const trimTrailingBlanks: {
  (text: string, end: number): number
  (end: number): (text: string) => number
} = dual(2, (text: string, end: number): number => {
  let contentEnd = end
  while (contentEnd > 0 && (text[contentEnd - 1] === " " || text[contentEnd - 1] === "\t")) contentEnd--
  return contentEnd
})

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-plain-continuation-lines.md
const absorbMistokenizedLine: {
  (cur: PlainScalarCursor, child: CstNode): boolean
  (child: CstNode): (cur: PlainScalarCursor) => boolean
} = dual(2, (cur: PlainScalarCursor, child: CstNode): boolean => {
  const sourceText = continuationSourceText(cur, child)
  if (P.isUndefined(sourceText)) return false
  if (!isContinuationColumn(cur, child, lineCol(sourceText, child.offset).column)) return false
  const { lineText, lineEndOffset } = extractLineContent(sourceText, child.offset)
  if (Str.isEmpty(lineText)) return false
  pushPlainScalarPart(cur, lineText, trimTrailingBlanks(sourceText, lineEndOffset))
  cur.idx = skipChildrenOnLine(cur.children, cur.idx, lineEndOffset)
  return true
})

const scanPastTrivia: {
  (startIdx: number, stopAt: (whitespace: CstNode) => boolean): (children: ReadonlyArray<CstNode>) => number
  (children: ReadonlyArray<CstNode>, startIdx: number, stopAt: (whitespace: CstNode) => boolean): number
} = dual(3, (children: ReadonlyArray<CstNode>, startIdx: number, stopAt: (whitespace: CstNode) => boolean): number => {
  for (let j = startIdx; j < children.length; j++) {
    const c = children[j]
    if (P.isNotUndefined(c) && !isSkippedTrivia(c, stopAt)) return j
  }
  return -1
})

const isSkippedTrivia: {
  (c: CstNode, stopAt: (whitespace: CstNode) => boolean): boolean
  (stopAt: (whitespace: CstNode) => boolean): (c: CstNode) => boolean
} = dual(
  2,
  (c: CstNode, stopAt: (whitespace: CstNode) => boolean): boolean =>
    CstNodeType.is.Newline(c.type) ||
    CstNodeType.is.Comment(c.type) ||
    (CstNodeType.is.Whitespace(c.type) && !stopAt(c))
)

const isValueSepChild = (c: CstNode): boolean => c.source === ":"

/**
 * Finds the index of the next non-trivia child, skipping newline, whitespace, and comment nodes.
 *
 * **Details**
 *
 * If `stopAtDash` is true, returns null when a `-` indicator is encountered before
 * a significant child (used to avoid merging across sequence entry boundaries).
 *
 * **Example** (Skip a newline before content)
 *
 * ```ts
 * import { findNextSignificantChild } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * findNextSignificantChild([CstNode.make({ type: "Newline", source: "\n", offset: 0, length: 1 }), node], 0) // => 1
 * ```
 *
 * @category utilities
 */
export const findNextSignificantChild: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Skip a newline before content in a pipe)
   *
   * ```ts
   * import { findNextSignificantChild } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * pipe([CstNode.make({ type: "Newline" as const, source: "\n", offset: 0, length: 1 }), node], findNextSignificantChild(0, undefined)) // => 1
   * ```
   */
  (startIdx: number, stopAtDash?: boolean): (children: ReadonlyArray<CstNode>) => number | null
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Skip a newline before content)
   *
   * ```ts
   * import { findNextSignificantChild } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * findNextSignificantChild([CstNode.make({ type: "Newline", source: "\n", offset: 0, length: 1 }), node], 0, undefined) // => 1
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number, stopAtDash?: boolean): number | null
} = dual(
  (args) => A.isArray(args[0]),
  (children: ReadonlyArray<CstNode>, startIdx: number, stopAtDash?: boolean): number | null => {
    const j = scanPastTrivia(children, startIdx, (c) => stopAtDash === true && trimmed(c.source) === "-")
    return j < 0 || CstNodeType.is.Whitespace(children[j]?.type) ? null : j
  }
)

/**
 * Checks whether a value separator (`:`) follows in a CST children list, skipping whitespace and newlines.
 *
 * **Example** (Detect a following separator)
 *
 * ```ts
 * import { hasValueSepAfterInList } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
 * hasValueSepAfterInList([node], 0) // => true
 * ```
 *
 * @category predicates
 */
export const hasValueSepAfterInList: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Detect a following separator in a pipe)
   *
   * ```ts
   * import { hasValueSepAfterInList } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
   * pipe([node], hasValueSepAfterInList(0)) // => true
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Detect a following separator)
   *
   * ```ts
   * import { hasValueSepAfterInList } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
   * hasValueSepAfterInList([node], 0) // => true
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): boolean
} = dual(
  2,
  (children: ReadonlyArray<CstNode>, startIdx: number): boolean => findValueSepOffset(children, startIdx) >= 0
)

/**
 * Checks whether the next non-trivia child starts a nested implicit mapping.
 *
 * **Details**
 *
 * A block-map indicates that the preceding scalar is the first key of a nested
 * implicit mapping. Returns false if a sibling `:` value-sep is encountered first,
 * since that means the scalar is a key at the current level (not a nested mapping start).
 *
 * **Example** (Detect a nested block map)
 *
 * ```ts
 * import { hasBlockMapAfterInList } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "BlockMap", source: "", offset: 0, length: 0 });
 * hasBlockMapAfterInList([node], 0) // => true
 * ```
 *
 * @category predicates
 */
export const hasBlockMapAfterInList: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Detect a nested block map in a pipe)
   *
   * ```ts
   * import { hasBlockMapAfterInList } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "BlockMap", source: "", offset: 0, length: 0 });
   * pipe([node], hasBlockMapAfterInList(0)) // => true
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Detect a nested block map)
   *
   * ```ts
   * import { hasBlockMapAfterInList } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "BlockMap", source: "", offset: 0, length: 0 });
   * hasBlockMapAfterInList([node], 0) // => true
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): boolean
} = dual(2, (children: ReadonlyArray<CstNode>, startIdx: number): boolean =>
  CstNodeType.is.BlockMap(children[scanPastTrivia(children, startIdx, isValueSepChild)]?.type)
)

/**
 * Finds the offset of the next `:` value separator in a CST children list, or -1 if none.
 *
 * **Example** (Locate a separator offset)
 *
 * ```ts
 * import { findValueSepOffset } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 4, length: 1 });
 * findValueSepOffset([node], 0) // => 4
 * ```
 *
 * @category utilities
 */
export const findValueSepOffset: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Locate a separator offset in a pipe)
   *
   * ```ts
   * import { findValueSepOffset } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 4, length: 1 });
   * pipe([node], findValueSepOffset(0)) // => 4
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => number
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Locate a separator offset)
   *
   * ```ts
   * import { findValueSepOffset } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 4, length: 1 });
   * findValueSepOffset([node], 0) // => 4
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): number
} = dual(2, (children: ReadonlyArray<CstNode>, startIdx: number): number => {
  const c = children[scanPastTrivia(children, startIdx, isValueSepChild)]
  return CstNodeType.is.Whitespace(c?.type) ? c.offset : -1
})

/**
 * Checks whether a `:` value separator exists between startIdx (inclusive) and endIdx (exclusive).
 *
 * **Example** (Search a bounded child range)
 *
 * ```ts
 * import { hasValueSepBetween } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
 * hasValueSepBetween([node], 0, 1) // => true
 * ```
 *
 * @category predicates
 */
export const hasValueSepBetween: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Search a bounded child range in a pipe)
   *
   * ```ts
   * import { hasValueSepBetween } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
   * pipe([node], hasValueSepBetween(0, 1)) // => true
   * ```
   */
  (startIdx: number, endIdx: number): (children: ReadonlyArray<CstNode>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Search a bounded child range)
   *
   * ```ts
   * import { hasValueSepBetween } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
   * hasValueSepBetween([node], 0, 1) // => true
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number, endIdx: number): boolean
} = dual(3, (children: ReadonlyArray<CstNode>, startIdx: number, endIdx: number): boolean => {
  for (let j = startIdx; j < endIdx; j++) {
    const c = children[j]
    if (P.isUndefined(c)) continue
    if (CstNodeType.is.Whitespace(c.type) && c.source === ":") return true
  }
  return false
})

/**
 * Detects a block map whose first non-trivia child is a `:` value separator.
 *
 * **Details**
 *
 * The block map begins with an implicit empty key followed by a value indicator.
 * Used to decide whether a pending anchor/tag belongs to that empty key rather
 * than to the block map itself.
 *
 * **Example** (Detect an implicit empty key)
 *
 * ```ts
 * import { blockMapStartsWithValueSep } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
 * const map: CstNode = CstNode.make({ type: "BlockMap", source: ":", offset: 0, length: 1, children: [node] });
 * blockMapStartsWithValueSep(map) // => true
 * ```
 *
 * @category predicates
 */
export function blockMapStartsWithValueSep(blockMap: CstNode): boolean {
  const children = childrenOf(blockMap)
  const first = children[scanPastTrivia(children, 0, isNonBlankChild)]
  return CstNodeType.is.Whitespace(first?.type) && first.source === ":"
}

const isNonBlankChild = (c: CstNode): boolean => !isBlank(c.source)

/**
 * Detects a value separator beyond plain scalar continuation lines.
 *
 * **Details**
 *
 * Like `hasValueSepAfterInList`, but also skips over plain flow-scalars
 * that appear after a newline. Used to detect multi-line keys:
 * `multi\n  line: value` where `:` comes after continuation plain scalars.
 * Only allows skipping plain scalars that were preceded by a newline,
 * preventing false matches across comma-delimited entries on the same line.
 *
 * **Example** (Find a separator after a continuation)
 *
 * ```ts
 * import { hasValueSepThroughPlainScalars } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "line", offset: 0, length: 4 });
 * const children: CstNode[] = [
 *   CstNode.make({ type: "Newline", source: "\n", offset: 0, length: 1 }),
 *   node,
 *   CstNode.make({ type: "Whitespace", source: ":", offset: 5, length: 1 }),
 * ];
 * hasValueSepThroughPlainScalars(children, 0) // => true
 * ```
 *
 * @category predicates
 */
export const hasValueSepThroughPlainScalars: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Find a separator after a continuation in a pipe)
   *
   * ```ts
   * import { hasValueSepThroughPlainScalars } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "line", offset: 0, length: 4 });
   * const children: CstNode[] = [
   *   CstNode.make({ type: "Newline", source: "\n", offset: 0, length: 1 }),
   *   node,
   *   CstNode.make({ type: "Whitespace", source: ":", offset: 5, length: 1 }),
   * ];
   * pipe(children, hasValueSepThroughPlainScalars(0)) // => true
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Find a separator after a continuation)
   *
   * ```ts
   * import { hasValueSepThroughPlainScalars } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "line", offset: 0, length: 4 });
   * const children: CstNode[] = [
   *   CstNode.make({ type: "Newline", source: "\n", offset: 0, length: 1 }),
   *   node,
   *   CstNode.make({ type: "Whitespace", source: ":", offset: 5, length: 1 }),
   * ];
   * hasValueSepThroughPlainScalars(children, 0) // => true
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): boolean
} = dual(2, (children: ReadonlyArray<CstNode>, startIdx: number): boolean => {
  let sawNewline = false
  for (let j = startIdx; j < children.length; j++) {
    const c = children[j]
    if (CstNodeType.is.Newline(c?.type)) sawNewline = true
    const verdict = P.isUndefined(c) ? undefined : valueSepThroughPlainVerdict(c, sawNewline)
    if (P.isNotUndefined(verdict)) return verdict
  }
  return false
})

const valueSepThroughPlainVerdict: {
  (c: CstNode, sawNewline: boolean): boolean | undefined
  (sawNewline: boolean): (c: CstNode) => boolean | undefined
} = dual(2, (c: CstNode, sawNewline: boolean): boolean | undefined => {
  if (CstNodeType.is.Newline(c.type) || CstNodeType.is.Comment(c.type)) return undefined
  if (CstNodeType.is.Whitespace(c.type)) return whitespaceSepVerdict(c.source)
  return sawNewline && isPlainFlowScalar(c) ? undefined : false
})

const whitespaceSepVerdict = (source: string): boolean | undefined => {
  if (source === ":") return true
  return source === "," ? false : undefined
}

const isTrivia = (c: CstNode): boolean =>
  CstNodeType.is.Whitespace(c.type) || CstNodeType.is.Newline(c.type) || CstNodeType.is.Comment(c.type)

const isTriviaOrProperty = (c: CstNode): boolean =>
  isTrivia(c) || CstNodeType.is.Anchor(c.type) || CstNodeType.is.Tag(c.type)

const isBlankLayout = (c: CstNode): boolean =>
  (CstNodeType.is.Whitespace(c.type) && isBlank(c.source)) || CstNodeType.is.Newline(c.type)

const contentIndex = ({
  children,
  from,
  step,
  skip
}: {
  readonly children: ReadonlyArray<CstNode>
  readonly from: number
  readonly step: 1 | -1
  readonly skip: (c: CstNode) => boolean
}): number => {
  for (let i = from; step > 0 ? i < children.length : i >= 0; i += step) {
    const c = children[i]
    if (P.isNotUndefined(c) && !skip(c)) return i
  }
  return -1
}

/**
 * Finds the next non-trivia CST child in a list, returning the node and its index.
 *
 * **Example** (Read the next content index)
 *
 * ```ts
 * import { findNextContentInList } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * findNextContentInList([node], 0)?.idx // => 0
 * ```
 *
 * @category utilities
 */
export const findNextContentInList: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Read the next content index in a pipe)
   *
   * ```ts
   * import { findNextContentInList } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * pipe([node], findNextContentInList(0))?.idx // => 0
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => { readonly node: CstNode; readonly idx: number } | null
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Read the next content index)
   *
   * ```ts
   * import { findNextContentInList } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * findNextContentInList([node], 0)?.idx // => 0
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): { readonly node: CstNode; readonly idx: number } | null
} = dual(
  2,
  (children: ReadonlyArray<CstNode>, startIdx: number): { readonly node: CstNode; readonly idx: number } | null => {
    const idx = contentIndex({ children, from: startIdx, step: 1, skip: isTrivia })
    const node = children[idx]
    return P.isUndefined(node) ? null : { node, idx }
  }
)

/**
 * Finds the first child other than a newline or blank whitespace.
 *
 * **Details**
 *
 * Comments and structural whitespace indicators count as content.
 *
 * **Example** (Read the first content slice)
 *
 * ```ts
 * import { findFirstContent } from "./scalars.ts";
 * import * as O from "effect/Option";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * findFirstContent([node]).pipe(O.map((c) => c.source), O.getOrUndefined) // => "hello"
 * ```
 *
 * @category utilities
 */
export function findFirstContent(children: ReadonlyArray<CstNode>): O.Option<CstNode> {
  return O.fromUndefinedOr(children[contentIndex({ children, from: 0, step: 1, skip: isBlankLayout })])
}

/**
 * Finds the last child other than a newline or blank whitespace.
 *
 * **Details**
 *
 * Comments and structural whitespace indicators count as content.
 *
 * **Example** (Read the last content slice)
 *
 * ```ts
 * import { findLastContent } from "./scalars.ts";
 * import * as O from "effect/Option";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * findLastContent([node]).pipe(O.map((c) => c.source), O.getOrUndefined) // => "hello"
 * ```
 *
 * @category utilities
 */
export function findLastContent(children: ReadonlyArray<CstNode>): O.Option<CstNode> {
  return O.fromUndefinedOr(
    children[contentIndex({ children, from: children.length - 1, step: -1, skip: isBlankLayout })]
  )
}

/**
 * Finds the next content child, skipping trivia and anchor/tag properties, or null.
 *
 * **Details**
 *
 * Used at the document level where properties precede content.
 *
 * **Example** (Skip properties before document content)
 *
 * ```ts
 * import { findNextContentChild } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * findNextContentChild([node], 0)?.source // => "hello"
 * ```
 *
 * @category utilities
 */
export const findNextContentChild: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Skip properties before document content in a pipe)
   *
   * ```ts
   * import { findNextContentChild } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * pipe([node], findNextContentChild(0))?.source // => "hello"
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => CstNode | null
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Skip properties before document content)
   *
   * ```ts
   * import { findNextContentChild } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * findNextContentChild([node], 0)?.source // => "hello"
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): CstNode | null
} = dual(2, (children: ReadonlyArray<CstNode>, startIdx: number): CstNode | null => {
  const node = children[contentIndex({ children, from: startIdx, step: 1, skip: isTriviaOrProperty })]
  return P.isUndefined(node) ? null : node
})

/**
 * Locates a CST child by object identity, returning -1 when absent.
 *
 * **Example** (Locate a child reference)
 *
 * ```ts
 * import { indexOfChild } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
 * indexOfChild([node], node) // => 0
 * ```
 *
 * @category utilities
 */
export const indexOfChild: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Locate a child reference in a pipe)
   *
   * ```ts
   * import { indexOfChild } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * pipe([node], indexOfChild(node)) // => 0
   * ```
   */
  (target: CstNode): (children: ReadonlyArray<CstNode>) => number
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Locate a child reference)
   *
   * ```ts
   * import { indexOfChild } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "hello", offset: 0, length: 5 });
   * indexOfChild([node], node) // => 0
   * ```
   */
  (children: ReadonlyArray<CstNode>, target: CstNode): number
} = dual(2, (children: ReadonlyArray<CstNode>, target: CstNode): number => {
  for (let i = 0; i < children.length; i++) {
    if (children[i] === target) return i
  }
  return -1
})

/**
 * Checks whether a `:` value separator follows startIdx through whitespace and newlines.
 *
 * **Details**
 *
 * The scan skips whitespace and newlines, but stops at other node types, including comments.
 *
 * **Example** (Detect a separator after whitespace)
 *
 * ```ts
 * import { hasValueSepAfter } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 *
 * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
 * hasValueSepAfter([node], 0) // => true
 * ```
 *
 * @category predicates
 */
export const hasValueSepAfter: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Detect a separator after whitespace in a pipe)
   *
   * ```ts
   * import { hasValueSepAfter } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
   * pipe([node], hasValueSepAfter(0)) // => true
   * ```
   */
  (startIdx: number): (children: ReadonlyArray<CstNode>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Detect a separator after whitespace)
   *
   * ```ts
   * import { hasValueSepAfter } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   *
   * const node: CstNode = CstNode.make({ type: "Whitespace", source: ":", offset: 0, length: 1 });
   * hasValueSepAfter([node], 0) // => true
   * ```
   */
  (children: ReadonlyArray<CstNode>, startIdx: number): boolean
} = dual(2, (children: ReadonlyArray<CstNode>, startIdx: number): boolean => {
  for (let j = startIdx; j < children.length; j++) {
    const verdict = valueSepAfterVerdict(children[j])
    if (P.isNotUndefined(verdict)) return verdict
  }
  return false
})

const valueSepAfterVerdict = (c: CstNode | undefined): boolean | undefined => {
  if (P.isUndefined(c) || CstNodeType.is.Newline(c.type)) return undefined
  if (!CstNodeType.is.Whitespace(c.type)) return false
  return c.source === ":" ? true : undefined
}

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-block-scalar-indentation.md
/**
 * A backward scan's place: the offset it reads next and the start of the line it stands on.
 *
 * @category models
 */
interface LineCursor {
  readonly scanBack: MutableRef.MutableRef<number>
  readonly lineStart: MutableRef.MutableRef<number>
}

const findParentIndent: {
  (fullText: string, indicatorOffset: number): number
  (indicatorOffset: number): (fullText: string) => number
} = dual(2, (fullText: string, indicatorOffset: number): number => {
  const cur: LineCursor = {
    scanBack: MutableRef.make(indicatorOffset - 1),
    lineStart: MutableRef.make(indicatorOffset)
  }
  while (MutableRef.get(cur.scanBack) >= 0) {
    const indent = parentIndentStep(fullText, cur)
    if (P.isNotUndefined(indent)) return indent
  }
  return 0
})

const isSeparationChar = (ch: string | undefined): boolean => ch === " " || ch === "\t" || ch === "\n" || ch === "\r"

const isOpaquePropertyStart = (ch: string | undefined): boolean => ch === "!" || ch === "&"

const parentIndentStep: {
  (text: string, cur: LineCursor): number | undefined
  (cur: LineCursor): (text: string) => number | undefined
} = dual(2, (text: string, cur: LineCursor): number | undefined => {
  if (MutableRef.get(cur.scanBack) < MutableRef.get(cur.lineStart) && !enterLineBackward(text, cur)) return undefined
  if (isSeparationChar(text[MutableRef.get(cur.scanBack)])) {
    MutableRef.decrement(cur.scanBack)
    return undefined
  }
  const tokenStart = tokenStartOf(text, MutableRef.get(cur.scanBack))
  if (isOpaquePropertyStart(text[tokenStart])) {
    MutableRef.set(cur.scanBack, tokenStart - 1)
    return undefined
  }
  const indent = indicatorParentIndent(text, MutableRef.get(cur.scanBack), tokenStart)
  MutableRef.decrement(cur.scanBack)
  return indent
})

const enterLineBackward: {
  (text: string, cur: LineCursor): boolean
  (cur: LineCursor): (text: string) => boolean
} = dual(2, (text: string, cur: LineCursor): boolean => {
  MutableRef.set(cur.lineStart, lineStartOf(text, MutableRef.get(cur.scanBack)))
  const hash = findLineCommentStart(text, MutableRef.get(cur.lineStart), MutableRef.get(cur.scanBack))
  if (hash >= 0) MutableRef.set(cur.scanBack, hash - 1)
  return MutableRef.get(cur.scanBack) >= MutableRef.get(cur.lineStart)
})

const tokenStartOf: {
  (text: string, pos: number): number
  (pos: number): (text: string) => number
} = dual(2, (text: string, pos: number): number => {
  let tokenStart = pos
  while (tokenStart > 0 && !O.exists(Str.at(tokenStart - 1)(text), (ch) => /[ \t\r\n]/.test(ch))) tokenStart--
  return tokenStart
})

const indicatorParentIndent: {
  (text: string, pos: number, tokenStart: number): number | undefined
  (pos: number, tokenStart: number): (text: string) => number | undefined
} = dual(3, (text: string, pos: number, tokenStart: number): number | undefined => {
  const after = text[pos + 1]
  if (P.isNotUndefined(after) && !/[ \t\r\n]/.test(after)) return undefined
  const ch = text[pos]
  if (ch === ":") return findKeyIndent(text, pos)
  return ch === "-" && pos === tokenStart ? findColOnLine(text, pos) : undefined
})

/**
 * A plain line's scan: the quote it is inside, if any, and whether the next character starts a token.
 *
 * @category models
 */
interface QuoteScan {
  readonly quote: MutableRef.MutableRef<string | undefined>
  readonly tokenStart: MutableRef.MutableRef<boolean>
}

const findLineCommentStart: {
  (text: string, lineStart: number, end: number): number
  (lineStart: number, end: number): (text: string) => number
} = dual(3, (text: string, lineStart: number, end: number): number => {
  const scan: QuoteScan = { quote: MutableRef.make(undefined), tokenStart: MutableRef.make(true) }
  for (let i = lineStart; i <= end; i++) {
    const c = text[i]
    if (scan.quote.pipe(MutableRef.get, P.isNotUndefined)) i = advanceInQuote(text, i, scan)
    else if (isCommentStartAt(text, lineStart, i)) return i
    else if (MutableRef.get(scan.tokenStart) && isQuoteChar(c)) MutableRef.set(scan.quote, c)
    MutableRef.set(scan.tokenStart, isTokenBoundaryChar(c))
  }
  return -1
})

const isCommentStartAt: {
  (text: string, lineStart: number, i: number): boolean
  (lineStart: number, i: number): (text: string) => boolean
} = dual(
  3,
  (text: string, lineStart: number, i: number): boolean =>
    text[i] === "#" && (i === lineStart || O.exists(Str.at(i - 1)(text), (ch) => /[ \t]/.test(ch)))
)

const isQuoteChar = (c: string | undefined): c is string => c === "'" || c === '"'

const isTokenBoundaryChar = (c: string | undefined): boolean =>
  c === " " || c === "\t" || c === "[" || c === "{" || c === ","

const advanceInQuote: {
  (text: string, i: number, scan: QuoteScan): number
  (i: number, scan: QuoteScan): (text: string) => number
} = dual(3, (text: string, i: number, scan: QuoteScan): number => {
  const c = text[i]
  if (MutableRef.get(scan.quote) === '"' && c === "\\") return i + 1
  if (c !== MutableRef.get(scan.quote)) return i
  if (MutableRef.get(scan.quote) === "'" && text[i + 1] === "'") return i + 1
  MutableRef.set(scan.quote, undefined)
  return i
})

const findColOnLine: {
  (text: string, pos: number): number
  (pos: number): (text: string) => number
} = dual(2, (text: string, pos: number): number => pos - lineStartOf(text, pos))

/**
 * Builds a scan that walks `text` from `from` while each character passes `keep`, stopping at `end`.
 *
 * **Details**
 *
 * The built scan is dual: `scan(text, from, end)` or `pipe(text, scan(from, end))`. It returns the index of the first
 * character that fails `keep`, or `end`.
 *
 * **Example** (Skip leading indentation)
 *
 * ```ts
 * import { scanWhile } from "./scalars.ts"
 *
 * const skipSpaces = scanWhile((ch) => ch === " ")
 * skipSpaces("   a", 0, 4) // => 3
 * ```
 *
 * @category constructors
 */
export const scanWhile = (
  keep: (ch: string | undefined) => boolean
): {
  (text: string, from: number, end: number): number
  (from: number, end: number): (text: string) => number
} =>
  dual(3, (text: string, from: number, end: number): number => {
    let i = from
    while (i < end && keep(text[i])) i++
    return i
  })

const findLineEnd = scanWhile((ch) => ch !== "\n" && ch !== "\r")

const skipSpaces = scanWhile((ch) => ch === " ")

const lineEndFrom: {
  (raw: string, i: number): number
  (i: number): (raw: string) => number
} = dual(2, (raw: string, i: number): number => findLineEnd(raw, i, raw.length))

const skipLineBreak: {
  (raw: string, i: number): number
  (i: number): (raw: string) => number
} = dual(2, (raw: string, i: number): number => {
  if (i >= raw.length) return i
  return raw[i] === "\r" && raw[i + 1] === "\n" ? i + 2 : i + 1
})

const countLeadingSpaces: {
  (raw: string, i: number): number
  (i: number): (raw: string) => number
} = dual(2, (raw: string, i: number): number => skipSpaces(raw, i, raw.length) - i)

const isLineEnd: {
  (raw: string, i: number): boolean
  (i: number): (raw: string) => boolean
} = dual(2, (raw: string, i: number): boolean => i >= raw.length || raw[i] === "\n" || raw[i] === "\r")

/**
 * How a block scalar's final line breaks are kept: `clip` keeps one, `strip` none, `keep` all.
 *
 * @category models
 */
type BlockChomp = "clip" | "strip" | "keep"

/**
 * A block scalar's header as it is read: its chomping, its explicit indentation and the offset read next.
 *
 * @category models
 */
interface BlockHeader {
  readonly chomp: MutableRef.MutableRef<BlockChomp>
  readonly explicitIndent: MutableRef.MutableRef<number>
  readonly i: MutableRef.MutableRef<number>
}

const makeBlockHeader = (bodyStart: number): BlockHeader => ({
  chomp: MutableRef.make("clip"),
  explicitIndent: MutableRef.make(0),
  i: MutableRef.make(bodyStart)
})

const readHeaderIndicator: {
  (raw: string, header: BlockHeader): boolean
  (header: BlockHeader): (raw: string) => boolean
} = dual(2, (raw: string, header: BlockHeader): boolean => {
  const ch = raw[MutableRef.get(header.i)]
  if (ch === "-" || ch === "+") {
    MutableRef.set(header.chomp, ch === "-" ? "strip" : "keep")
  } else if (P.isNotUndefined(ch) && ch >= "1" && ch <= "9") {
    MutableRef.set(header.explicitIndent, Number.parseInt(ch, 10))
  } else {
    return false
  }
  MutableRef.increment(header.i)
  return true
})

const parseBlockHeader: {
  (raw: string, indicatorAt: number): BlockHeader
  (indicatorAt: number): (raw: string) => BlockHeader
} = dual(2, (raw: string, indicatorAt: number): BlockHeader => {
  const header = makeBlockHeader(indicatorAt + 1)
  let count = 0
  while (count < 2 && readHeaderIndicator(raw, header)) count++
  MutableRef.set(header.i, skipLineBreak(raw, lineEndFrom(raw, MutableRef.get(header.i))))
  return header
})

const resolveContentIndent: {
  (raw: string, header: BlockHeader, fullText: string | undefined, nodeOffset: number | undefined): number | undefined
  (
    header: BlockHeader,
    fullText: string | undefined,
    nodeOffset: number | undefined
  ): (raw: string) => number | undefined
} = dual(
  4,
  (
    raw: string,
    header: BlockHeader,
    fullText: string | undefined,
    nodeOffset: number | undefined
  ): number | undefined => {
    if (MutableRef.get(header.explicitIndent) === 0) return detectContentIndent(raw, MutableRef.get(header.i))
    if (P.isUndefined(fullText) || P.isUndefined(nodeOffset)) return MutableRef.get(header.explicitIndent)
    return findParentIndent(fullText, nodeOffset) + MutableRef.get(header.explicitIndent)
  }
)

const detectContentIndent: {
  (raw: string, start: number): number | undefined
  (start: number): (raw: string) => number | undefined
} = dual(2, (raw: string, start: number): number | undefined => {
  let scanAhead = start
  while (scanAhead < raw.length) {
    const spaces = countLeadingSpaces(raw, scanAhead)
    scanAhead += spaces
    if (!isLineEnd(raw, scanAhead)) return spaces
    scanAhead = skipLineBreak(raw, scanAhead)
  }
  return undefined
})

const countKeptEmptyLines: {
  (raw: string, start: number): number
  (start: number): (raw: string) => number
} = dual(2, (raw: string, start: number): number => {
  let count = 0
  let j = start
  while (j < raw.length) {
    j = skipBlanks(raw, j)
    if (j >= raw.length) return Math.max(count, 1)
    count++
    j = skipKeptBreak(raw, j)
  }
  return count
})

const skipKeptBreak: {
  (raw: string, j: number): number
  (j: number): (raw: string) => number
} = dual(2, (raw: string, j: number): number => (raw[j] !== "\n" && raw[j + 1] === "\n" ? j + 2 : j + 1))

/**
 * A block scalar's body as it is read: the lines kept so far, behind `lines` and `push`, and the count of empty lines
 * not yet placed.
 *
 * @category models
 */
interface BlockBody {
  readonly lines: () => ReadonlyArray<string>
  readonly push: (line: string) => void
  readonly trailing: MutableRef.MutableRef<number>
}

const makeBlockBody = (): BlockBody => {
  const lines: Array<string> = []
  return {
    lines: () => lines,
    push: (line) => {
      lines.push(line)
    },
    trailing: MutableRef.make(0)
  }
}

const pushBlockLine: {
  (body: BlockBody, line: string): void
  (line: string): (body: BlockBody) => void
} = dual(2, (body: BlockBody, line: string): void => {
  for (let k = 0; k < MutableRef.get(body.trailing); k++) body.push("")
  MutableRef.set(body.trailing, 0)
  body.push(line)
})

const pushBlankBlockLine: {
  (body: BlockBody, extra: number): void
  (extra: number): (body: BlockBody) => void
} = dual(2, (body: BlockBody, extra: number): void => {
  if (extra > 0) pushBlockLine(body, Str.repeat(extra)(" "))
  else MutableRef.increment(body.trailing)
})

const collectBlockBody: {
  (raw: string, start: number, contentIndent: number): BlockBody
  (start: number, contentIndent: number): (raw: string) => BlockBody
} = dual(3, (raw: string, start: number, contentIndent: number): BlockBody => {
  const body = makeBlockBody()
  let i = start
  while (i < raw.length) {
    const spaces = countLeadingSpaces(raw, i)
    i += spaces
    if (isLineEnd(raw, i)) {
      pushBlankBlockLine(body, spaces - contentIndent)
      i = skipLineBreak(raw, i)
      continue
    }
    if (spaces < contentIndent) break
    const contentEnd = lineEndFrom(raw, i)
    pushBlockLine(body, Str.repeat(spaces - contentIndent)(" ") + Str.slice(i, contentEnd)(raw))
    i = skipLineBreak(raw, contentEnd)
  }
  return body
})

const chompSuffix: {
  (chomp: BlockChomp, hasContent: boolean, trailing: number): string
  (hasContent: boolean, trailing: number): (chomp: BlockChomp) => string
} = dual(3, (chomp: BlockChomp, hasContent: boolean, trailing: number): string => {
  if (chomp === "strip") return ""
  const finalBreakOnlyAfterContent = hasContent ? "\n" : ""
  return chomp === "keep" ? finalBreakOnlyAfterContent + Str.repeat(trailing)("\n") : finalBreakOnlyAfterContent
})

const decodeBlockScalar: {
  (fullText: string | undefined, nodeOffset: number): (raw: string) => string
  (raw: string, fullText: string | undefined, nodeOffset: number): string
} = dual(3, (raw: string, fullText: string | undefined, nodeOffset: number): string => {
  const isFolded = trimmedStart(raw)[0] === ">"
  const foundIndicator = Str.indexOf(isFolded ? ">" : "|")(raw)
  if (O.isNone(foundIndicator)) return ""
  const indicatorAt = foundIndicator.value
  const header = parseBlockHeader(raw, indicatorAt)
  const contentIndent = resolveContentIndent(raw, header, fullText, nodeOffset)
  if (P.isUndefined(contentIndent)) {
    return MutableRef.get(header.chomp) === "keep"
      ? Str.repeat(countKeptEmptyLines(raw, MutableRef.get(header.i)))("\n")
      : ""
  }
  const body = collectBlockBody(raw, MutableRef.get(header.i), contentIndent)
  const lines = body.lines()
  const trailing = MutableRef.get(body.trailing)
  const chomp = MutableRef.get(header.chomp)
  if (isFolded) return foldBlockLines(lines) + chompSuffix(chomp, hasBlockContent(lines), trailing)
  return A.join(lines, "\n") + chompSuffix(chomp, A.isReadonlyArrayNonEmpty(lines), trailing)
})

const validateBlockScalarLeadingEmpties: {
  (cst: CstNode, state: ComposerState): void
  (state: ComposerState): (cst: CstNode) => void
} = dual(2, (cst: CstNode, state: ComposerState): void => {
  const raw = cst.source
  let i = skipLineBreak(raw, lineEndFrom(raw, 0))
  const emptyIndents: { readonly indent: number; readonly offsetInRaw: number }[] = []
  while (i < raw.length) {
    const lineStart = i
    const spaces = countLeadingSpaces(raw, i)
    i += spaces
    if (!isLineEnd(raw, i)) {
      reportOverIndentedEmpty(cst, state, emptyIndents, spaces)
      return
    }
    emptyIndents.push({ indent: spaces, offsetInRaw: lineStart })
    i = skipLineBreak(raw, i)
  }
})

const reportOverIndentedEmpty: {
  (
    cst: CstNode,
    state: ComposerState,
    emptyIndents: ReadonlyArray<{ readonly indent: number; readonly offsetInRaw: number }>,
    contentIndent: number
  ): void
  (
    state: ComposerState,
    emptyIndents: ReadonlyArray<{ readonly indent: number; readonly offsetInRaw: number }>,
    contentIndent: number
  ): (cst: CstNode) => void
} = dual(
  4,
  (
    cst: CstNode,
    state: ComposerState,
    emptyIndents: ReadonlyArray<{ readonly indent: number; readonly offsetInRaw: number }>,
    contentIndent: number
  ): void => {
    const foundEmpty = A.findFirst(emptyIndents, (e) => e.indent > contentIndent)
    if (O.isNone(foundEmpty)) return
    const empty = foundEmpty.value
    state.errors.push(
      RawDiagnostic.make({
        code: "InvalidIndentation",
        message: "Block scalar leading empty line cannot be more indented than the first content line",
        offset: cst.offset + empty.offsetInRaw,
        length: empty.indent
      })
    )
  }
)

/**
 * Builds a plain scalar carrying `meta`'s tag and anchor, registering the
 * anchor (when non-empty) at `offset`.
 *
 * **Example** (Materialize an anchored empty value)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { scalarWithMeta } from "./scalars.ts"
 * import { createState, NodeMeta } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("&a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const scalar = scalarWithMeta(null, NodeMeta.make({ anchor: "a" }), state, 2, 0)
 * scalar.anchor // => "a"
 * scalar.value // => null
 * ```
 *
 * @category constructors
 */
export const scalarWithMeta: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Materialize an anchored empty value in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { scalarWithMeta } from "./scalars.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("&a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const scalar = pipe(null, scalarWithMeta(NodeMeta.make({ anchor: "a" }), state, 2, 0))
   * scalar.anchor // => "a"
   * scalar.value // => null
   * ```
   */
  (meta: NodeMeta, state: ComposerState, offset: number, length: number): (value: unknown) => YamlScalar
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Materialize an anchored empty value)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { scalarWithMeta } from "./scalars.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   *
   * const state = createState("&a", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const scalar = scalarWithMeta(null, NodeMeta.make({ anchor: "a" }), state, 2, 0)
   * scalar.anchor // => "a"
   * scalar.value // => null
   * ```
   */
  (value: unknown, meta: NodeMeta, state: ComposerState, offset: number, length: number): YamlScalar
} = dual(5, (value: unknown, meta: NodeMeta, state: ComposerState, offset: number, length: number): YamlScalar => {
  const scalar = YamlScalar.make({
    value,
    style: "plain",
    offset,
    length,
    ...O.getSomesStruct({ tag: O.fromUndefinedOr(meta.tag), anchor: O.fromUndefinedOr(meta.anchor) })
  })
  if (P.isNotUndefined(meta.anchor) && Str.isNonEmpty(meta.anchor)) registerAnchor(scalar, meta.anchor, state, offset)
  return scalar
})

/**
 * Resolves plain scalar text under `meta`'s tag, then builds it with
 * {@link scalarWithMeta}.
 *
 * **Example** (Resolve a tagged empty value)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { plainScalarWithMeta } from "./scalars.ts"
 * import { createState, NodeMeta } from "./state.ts"
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
 *
 * const state = createState("!!str", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
 * const scalar = plainScalarWithMeta("", NodeMeta.make({ tag: "!!str" }), state, 5, 0)
 * scalar.value // => ""
 * scalar.tag // => "!!str"
 * ```
 *
 * @category constructors
 */
export const plainScalarWithMeta: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Resolve a tagged empty value in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { plainScalarWithMeta } from "./scalars.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   * import { pipe } from "effect/Function"
   *
   * const state = createState("!!str", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const scalar = pipe("", plainScalarWithMeta(NodeMeta.make({ tag: "!!str" }), state, 5, 0))
   * scalar.value // => ""
   * scalar.tag // => "!!str"
   * ```
   */
  (meta: NodeMeta, state: ComposerState, offset: number, length: number): (raw: string) => YamlScalar
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Resolve a tagged empty value)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { plainScalarWithMeta } from "./scalars.ts"
   * import { createState, NodeMeta } from "./state.ts"
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts"
   *
   * const state = createState("!!str", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}))
   * const scalar = plainScalarWithMeta("", NodeMeta.make({ tag: "!!str" }), state, 5, 0)
   * scalar.value // => ""
   * scalar.tag // => "!!str"
   * ```
   */
  (raw: string, meta: NodeMeta, state: ComposerState, offset: number, length: number): YamlScalar
} = dual(5, (raw: string, meta: NodeMeta, state: ComposerState, offset: number, length: number): YamlScalar =>
  scalarWithMeta(resolveScalar(raw, ["plain", meta.tag, state, meta.tagSpan]), meta, state, offset, length)
)

/**
 * Constructs a resolved YAML scalar while retaining source metadata and recording composition diagnostics.
 *
 * **Details**
 *
 * Block scalars retain their chomp and indentation indicators and header-line comments.
 * Leading empty lines are validated before decoding. Anchored scalars are registered
 * in composer state. Noncanonical plain numeric spelling is retained for round trips.
 *
 * **Example** (Compose a numeric scalar)
 *
 * ```ts
 * import { ParseOptionsInput } from "../options.ts"
 * import { makeScalar } from "./scalars.ts";
 * import { CstNode } from "../cst.ts";
 * import { createState } from "./state.ts";
 * import { composeFlowMap, composeFlowSeq } from "./flow.ts";
 *
 * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "42", offset: 0, length: 2 });
 * const state = createState("42", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}));
 * makeScalar(node, state).value // => 42
 * ```
 *
 * @category constructors
 */
export const makeScalar: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Compose a numeric scalar in a pipe)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { makeScalar } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { createState } from "./state.ts";
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts";
   * import { pipe } from "effect/Function"
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "42", offset: 0, length: 2 });
   * const state = createState("42", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}));
   * pipe(node, makeScalar(state, undefined)).value // => 42
   * ```
   */
  (state: ComposerState, meta?: NodeMeta): (cst: CstNode) => YamlScalar
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Compose a numeric scalar)
   *
   * ```ts
   * import { ParseOptionsInput } from "../options.ts"
   * import { makeScalar } from "./scalars.ts";
   * import { CstNode } from "../cst.ts";
   * import { createState } from "./state.ts";
   * import { composeFlowMap, composeFlowSeq } from "./flow.ts";
   *
   * const node: CstNode = CstNode.make({ type: "FlowScalar", source: "42", offset: 0, length: 2 });
   * const state = createState("42", { composeFlowMap, composeFlowSeq }, ParseOptionsInput.make({}));
   * makeScalar(node, state, undefined).value // => 42
   * ```
   */
  (cst: CstNode, state: ComposerState, meta?: NodeMeta): YamlScalar
} = dual(
  (args) => P.hasProperty(args[0], "source"),
  (cst: CstNode, state: ComposerState, meta?: NodeMeta): YamlScalar => {
    const style = getScalarStyle(cst)
    const isBlock = style === "block-literal" || style === "block-folded"
    if (isBlock) validateBlockScalarLeadingEmpties(cst, state)
    const rawValue = getScalarValue(cst, state.text)
    const value = resolveScalar(rawValue, [style, meta?.tag, state, meta?.tagSpan])
    const scalar = YamlScalar.make({
      value,
      style,
      offset: cst.offset,
      length: cst.length,
      ...scalarDecorations({ cst, meta, isBlock }),
      ...rawSpelling(style, rawValue, value)
    })
    registerMetaAnchor(scalar, meta, state, cst.offset)
    return scalar
  }
)

// https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-25-comments-on-nodes.md
const scalarDecorations = ({
  cst,
  meta,
  isBlock
}: {
  readonly cst: CstNode
  readonly meta: NodeMeta | undefined
  readonly isBlock: boolean
}) => {
  const chomp = getBlockChomp(cst)
  const blockIndent = getBlockIndent(cst)
  const headerComment = isBlock ? O.fromUndefinedOr(blockScalarHeaderComment(cst)) : O.none()
  return O.getSomesStruct({
    tag: O.fromUndefinedOr(meta?.tag),
    anchor: O.fromUndefinedOr(meta?.anchor),
    comment: O.orElse(headerComment, () => O.fromUndefinedOr(meta?.comment)),
    chomp,
    blockIndent
  })
}

const rawSpelling: {
  (style: ScalarStyle, rawValue: string, value: unknown): { readonly raw?: string }
  (rawValue: string, value: unknown): (style: ScalarStyle) => { readonly raw?: string }
} = dual(3, (style: ScalarStyle, rawValue: string, value: unknown): { readonly raw?: string } =>
  style === "plain" && !P.isString(value) && shouldPreserveRaw(rawValue, value) ? { raw: rawValue } : {}
)

/**
 * Determines whether a scalar's source representation should be preserved for canonical round-trip.
 *
 * **Details**
 *
 * The source form differs from `String(value)` but resolves to the same value.
 *
 * Special-float values (NaN, +/-Infinity) are excluded: their canonical YAML
 * spelling is the lowercase `.inf` / `.nan` form per spec §10.3, so source
 * variants like `.INF` or `.NaN` should normalize on round-trip rather than
 * preserve.
 *
 * **Example** (Preserve hexadecimal spelling)
 *
 * ```ts
 * import { shouldPreserveRaw } from "./scalars.ts";
 *
 * shouldPreserveRaw("0x10", 16) // => true
 * shouldPreserveRaw("16", 16) // => false
 * ```
 *
 * @category predicates
 */
export const shouldPreserveRaw: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Preserve hexadecimal spelling in a pipe)
   *
   * ```ts
   * import { shouldPreserveRaw } from "./scalars.ts";
   * import { pipe } from "effect/Function"
   *
   * pipe("0x10", shouldPreserveRaw(16)) // => true
   * shouldPreserveRaw("16", 16) // => false
   * ```
   */
  (value: unknown): (rawValue: string) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Preserve hexadecimal spelling)
   *
   * ```ts
   * import { shouldPreserveRaw } from "./scalars.ts";
   *
   * shouldPreserveRaw("0x10", 16) // => true
   * shouldPreserveRaw("16", 16) // => false
   * ```
   */
  (rawValue: string, value: unknown): boolean
} = dual(2, (rawValue: string, value: unknown): boolean => {
  if (P.isNumber(value)) {
    if (Number.isNaN(value) || !Number.isFinite(value)) return false
    return rawValue !== String(value)
  }
  return false
})
