/**
 * The formatting/modification concept: non-mutating text splices (TomlEdit)
 * that conservatively normalize whitespace or change a value at a path, both
 * computed against the linear CST so comments and layout survive every
 * operation. Format is syntactic and structural — every edit derives from an
 * expression or value span, never from naive line splitting, so a byte
 * inside a multi-line string is untouchable by construction. Modify resolves
 * its path through the SEMANTIC view and pins the insertion-placement rules:
 * root inserts land after the last root expression (before the first
 * header), section inserts after the section's last non-trivia expression,
 * dotted tables render as dotted keys appended to their defining section,
 * and inline or implicit tables refuse with a typed error.
 *
 * **Details**
 *
 * The engine throws raw carriers (RawTomlError, GuardExceeded); this module
 * materializes TomlDiagnostic instances and the tagged
 * TomlModificationError, so the dependency edge runs facade to engine only.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { defect } from "@beep/utils/Defect"

import type { TomlParseError, TomlStringifyOptions } from "./Toml.ts"
import { TomlDiagnostic, TomlErrorCode } from "./TomlDiagnostic.schema.ts"
import { TomlDocument } from "./TomlDocument.schema.ts"
import type { TomlPath, TomlRange, TomlSegment } from "./TomlEdit.schema.ts"
import { TomlEdit } from "./TomlEdit.schema.ts"
import type {
  TomlArray,
  TomlArrayTableHeader,
  TomlInlineEntry,
  TomlInlineTable,
  TomlKeyValue,
  TomlTableHeader,
  TomlTrivia
} from "./TomlNode.schema.ts"
import { TomlExpression, TomlStringStyle, TomlValueNode } from "./TomlNode.schema.ts"
import type { TomlErrorCodeRaw } from "./internal/diagnostics.ts"
import { RawTomlError, TomlFormatInvariantError, rethrowForeign } from "./internal/diagnostics.ts"
import { $I } from "./internal/identity.ts"
import { GuardExceeded, MAX_NESTING_DEPTH } from "./internal/limits.ts"
import { parseExpressions } from "./internal/parser.ts"
import { analyze } from "./internal/semantic.ts"
import { renderInlineValue, renderKey } from "./internal/stringifyValue.ts"

/**
 * A range accepted at the `format`/`formatToString` call sites: either a
 * {@link TomlRange} instance or a plain `{ offset, length }` literal (the two
 * are structurally interchangeable — only `offset`/`length` are read).
 *
 * **Example** (Pass a plain range literal)
 *
 * ```ts
 * import { TomlFormat } from "@beep/toml/TomlFormat"
 *
 * TomlFormat.formatToString("a=1\nb=2", { offset: 0, length: 3 }) // => "a = 1\nb=2"
 * ```
 *
 * @category models
 */
export type TomlRangeLike =
  | TomlRange
  | {
      readonly offset: number
      readonly length: number
    }

/**
 * Options controlling formatting and modification behavior. The only knob is
 * `newline`: for `format` it normalizes every newline outside multi-line
 * strings; for `modify` it overrides the dominant newline inherited by
 * inserted lines.
 *
 * **Example** (Select CRLF formatting)
 *
 * ```ts
 * import { TomlFormattingOptions } from "@beep/toml/TomlFormat"
 *
 * TomlFormattingOptions.make({ newline: "\r\n" }).newline // => "\r\n"
 * ```
 *
 * @see {@link TomlFormattingOptions.Encoded} for the `newline` field
 * @category models
 */
export class TomlFormattingOptions extends S.Opaque<
  TomlFormattingOptions,
  {
    readonly brand: unique symbol
  }
>()(
  S.Struct({
    // literal-case: the two line separators TOML allows, written as they are
    newline: S.optionalKey(S.Literals(["\n", "\r\n"])).pipe(
      S.annotateKey({
        description:
          "LF or CRLF used to normalize line endings outside multiline strings during formatting and terminate inserted lines during modification"
      })
    )
  }).pipe(
    $I.annotate("TomlFormattingOptions", {
      description:
        "Options controlling formatting and modification behavior. The only knob is `newline`: for `format` it normalizes every newline outside multi-line strings; for `modify` it overrides the dominant newline inherited by inserted lines."
    })
  )
) {}
export declare namespace TomlFormattingOptions {
  /**
   * `TomlFormattingOptions` as it is encoded.
   *
   * @see {@link TomlFormattingOptions} for the schema that checks the `newline` field
   * @category models
   */
  export interface Encoded {
    readonly newline?: "\n" | "\r\n"
  }
}

/**
 * Raised when `TomlFormat.modify` cannot resolve the requested path against
 * the document's semantic view, when the insertion target refuses (an inline
 * table or an implicitly created table), or when the replacement value cannot
 * render as TOML. Carries one structured TomlDiagnostic — never a collapsed
 * `reason` string.
 *
 * **Example** (Construct a structured modification failure)
 *
 * ```ts
 * import { TomlDiagnostic } from "@beep/toml/TomlDiagnostic"
 * import { TomlModificationError } from "@beep/toml/TomlFormat"
 *
 * const diagnostic = TomlDiagnostic.fromRaw("x = 1\n", {
 *   code: "DottedKeyConflict", message: "missing key", offset: 0, length: 1
 * })
 * TomlModificationError.make({ diagnostic }).diagnostic.code // => "DottedKeyConflict"
 * ```
 *
 * @see {@link TomlModificationError.Encoded} for the `_tag` and `diagnostic` fields
 * @see {@link TomlFormat.modify} for the operation that reports a failed edit
 * @see {@link TomlDiagnostic} for the structured reason a change failed
 * @category errors
 */
export class TomlModificationError extends S.TaggedError<
  TomlModificationError,
  {
    readonly brand: unique symbol
  }
>($I.id("TomlModificationError"))(
  "TomlModificationError",
  {
    diagnostic: TomlDiagnostic.pipe(
      S.annotateKey({
        description:
          "Structured failure detail carrying the code, message and source position explaining why modification failed"
      })
    )
  },
  {
    description:
      "Raised when `TomlFormat.modify` cannot resolve the requested path against the document's semantic view, when the insertion target refuses (an inline table or an implicitly created table), or when the replacement value cannot render as TOML. Carries one structured TomlDiagnostic — never a collapsed `reason` string."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Explains a modification failure with its diagnostic code and message.
   *
   * **Example** (Read the modification failure message)
   *
   * ```ts
   * import { TomlDiagnostic } from "@beep/toml/TomlDiagnostic"
   * import { TomlModificationError } from "@beep/toml/TomlFormat"
   *
   * const diagnostic = TomlDiagnostic.fromRaw("x = 1\n", {
   *   code: "DottedKeyConflict", message: "missing key", offset: 0, length: 1
   * })
   * TomlModificationError.make({ diagnostic }).message // => "TOML modification failed: DottedKeyConflict missing key"
   * ```
   *
   * @category getters
   */
  override get message(): string {
    return `TOML modification failed: ${this.diagnostic.code} ${this.diagnostic.message}`
  }
}
export declare namespace TomlModificationError {
  /**
   * `TomlModificationError` as it is encoded.
   *
   * @see {@link TomlModificationError} for the schema that checks the `_tag` and `diagnostic` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TomlModificationError"
    readonly diagnostic: TomlDiagnostic.Encoded
  }
}

type Newline = TomlStringifyOptions["newline"]

type Span = readonly [number, number]

const TAB = "\t"
const LF = "\n"
const CR = "\r"
const SPACE = " "
const BANG = "!"
const HASH = "#"
const BOM = "﻿"

const isWs = (code: string | undefined): boolean => code === SPACE || code === TAB

const isLineChar = (code: string | undefined): boolean => code !== LF && code !== CR

const advanceWhile =
  (keep: (code: string | undefined) => boolean) =>
  (source: string, pos: number, end: number): number => {
    let i = pos
    while (i < end && keep(source[i])) {
      i++
    }
    return i
  }

const scanWs: {
  (source: string, pos: number, end: number): number
  (pos: number, end: number): (source: string) => number
} = dual(3, advanceWhile(isWs))

const scanWsBack: {
  (source: string, pos: number, start: number): number
  (pos: number, start: number): (source: string) => number
} = dual(3, (source: string, pos: number, start: number): number => {
  let i = pos
  while (i > start && isWs(source[i - 1])) {
    i--
  }
  return i
})

const dominantNewline = (source: string): Newline => {
  let newlines = 0
  let crlf = 0
  for (let i = 0; i < source.length; i++) {
    if (source[i] !== LF) {
      continue
    }
    newlines++
    if (i > 0 && source[i - 1] === CR) {
      crlf++
    }
  }
  return crlf > newlines - crlf ? "\r\n" : "\n"
}

interface TaggedEdit {
  readonly exprEnd: number
  readonly exprOffset: number
  readonly length: number
  readonly newText: string
  readonly offset: number
}

const isMultilineString = (node: TomlValueNode): boolean =>
  TomlValueNode.guards.TomlString(node) &&
  (TomlStringStyle.is["multiline-basic"](node.style) || TomlStringStyle.is["multiline-literal"](node.style))

const childValues = (node: TomlValueNode): ReadonlyArray<TomlValueNode> =>
  TomlValueNode.guards.TomlArray(node)
    ? node.items
    : TomlValueNode.guards.TomlInlineTable(node)
      ? A.map(node.entries, (entry) => entry.value)
      : A.empty()

const protectedMultilineStringSpans = (node: TomlValueNode): ReadonlyArray<Span> =>
  isMultilineString(node)
    ? A.of([node.offset, node.offset + node.length] as const)
    : A.flatMap(childValues(node), protectedMultilineStringSpans)

class NonRedundantFormatEmitter {
  readonly edits: MutableRef.MutableRef<ReadonlyArray<TaggedEdit>> = MutableRef.make(A.empty())
  private readonly source: string

  constructor(source: string) {
    this.source = source
  }

  readonly push: {
    (expr: TomlExpression, offset: number, length: number, newText: string): void
    (offset: number, length: number, newText: string): (expr: TomlExpression) => void
  } = dual(4, (expr: TomlExpression, offset: number, length: number, newText: string): void => {
    if (Str.slice(offset, offset + length)(this.source) !== newText) {
      MutableRef.update(
        this.edits,
        A.append({
          offset,
          length,
          newText,
          exprOffset: expr.offset,
          exprEnd: expr.offset + expr.length
        })
      )
    }
  })
}

const skipBom: {
  (source: string, lineStart: number): number
  (lineStart: number): (source: string) => number
} = dual(2, (source: string, lineStart: number): number =>
  lineStart === 0 && Str.startsWith(BOM)(source) ? 1 : lineStart
)

const formatLeading: {
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression): void
  (emit: NonRedundantFormatEmitter, expr: TomlExpression): (source: string) => void
} = dual(3, (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression): void => {
  const start = skipBom(source, expr.offset)
  const end = scanWs(source, start, expr.offset + expr.length)
  if (end > start) {
    emit.push(expr, start, end - start, "")
  }
})

const formatCommentBody: {
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression, bodyStart: number, lineEnd: number): void
  (emit: NonRedundantFormatEmitter, expr: TomlExpression, bodyStart: number, lineEnd: number): (source: string) => void
} = dual(
  5,
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression, bodyStart: number, lineEnd: number): void => {
    const bodyEnd = scanWsBack(source, lineEnd, bodyStart)
    if (bodyEnd < lineEnd) {
      emit.push(expr, bodyEnd, lineEnd - bodyEnd, "")
    }
    if (bodyEnd > bodyStart) {
      const code = source[bodyStart]
      if (code !== SPACE && code !== TAB && code !== BANG) {
        emit.push(expr, bodyStart, 0, " ")
      }
    }
  }
)

const newlineStart: {
  (source: string, exprEnd: number, contentEnd: number): number
  (exprEnd: number, contentEnd: number): (source: string) => number
} = dual(3, (source: string, exprEnd: number, contentEnd: number): number => {
  let nlStart = exprEnd
  if (nlStart > contentEnd && source[nlStart - 1] === LF) {
    nlStart -= 1
    if (nlStart > contentEnd && source[nlStart - 1] === CR) {
      nlStart -= 1
    }
  }
  return nlStart
})

const formatTail: {
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression, contentEnd: number): void
  (emit: NonRedundantFormatEmitter, expr: TomlExpression, contentEnd: number): (source: string) => void
} = dual(4, (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression, contentEnd: number): void => {
  const nlStart = newlineStart(source, expr.offset + expr.length, contentEnd)
  const boundedTailCommentStart = scanWs(source, contentEnd, nlStart)
  if (boundedTailCommentStart >= nlStart || source[boundedTailCommentStart] !== HASH) {
    if (nlStart > contentEnd) {
      emit.push(expr, contentEnd, nlStart - contentEnd, "")
    }
    return
  }
  emit.push(expr, contentEnd, boundedTailCommentStart - contentEnd, " ")
  formatCommentBody(source, emit, expr, boundedTailCommentStart + 1, nlStart)
})

const scanLineEnd: {
  (source: string, pos: number, end: number): number
  (pos: number, end: number): (source: string) => number
} = dual(3, advanceWhile(isLineChar))

const skipNewline: {
  (source: string, pos: number, end: number): number
  (pos: number, end: number): (source: string) => number
} = dual(3, (source: string, pos: number, end: number): number => {
  if (pos >= end) {
    return pos
  }
  const isCrlf = source[pos] === CR && pos + 1 < end && source[pos + 1] === LF
  return pos + (isCrlf ? 2 : 1)
})

const formatTriviaLine: {
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlTrivia, start: number, lineEnd: number): void
  (emit: NonRedundantFormatEmitter, expr: TomlTrivia, start: number, lineEnd: number): (source: string) => void
} = dual(
  5,
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlTrivia, start: number, lineEnd: number): void => {
    const wsEnd = scanWs(source, start, lineEnd)
    if (wsEnd >= lineEnd) {
      if (lineEnd > start) {
        emit.push(expr, start, lineEnd - start, "")
      }
      return
    }
    if (wsEnd > start) {
      emit.push(expr, start, wsEnd - start, "")
    }
    formatCommentBody(source, emit, expr, wsEnd + 1, lineEnd)
  }
)

const formatTrivia: {
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlTrivia): void
  (emit: NonRedundantFormatEmitter, expr: TomlTrivia): (source: string) => void
} = dual(3, (source: string, emit: NonRedundantFormatEmitter, expr: TomlTrivia): void => {
  const end = expr.offset + expr.length
  let i = expr.offset
  while (i < end) {
    const lineEnd = scanLineEnd(source, i, end)
    formatTriviaLine(source, emit, expr, skipBom(source, i), lineEnd)
    i = skipNewline(source, lineEnd, end)
  }
})

const firstSpanEndingAfter: {
  (spans: ReadonlyArray<Span>, p: number, pos: number): number
  (p: number, pos: number): (spans: ReadonlyArray<Span>) => number
} = dual(3, (spans: ReadonlyArray<Span>, p: number, pos: number): number => {
  let index = p
  while (O.exists(A.get(spans, index), (span) => span[1] <= pos)) {
    index++
  }
  return index
})

const normalizeNewlineAt: {
  (
    source: string,
    emit: NonRedundantFormatEmitter,
    expr: TomlExpression,
    i: number,
    end: number,
    target: Newline
  ): number
  (
    emit: NonRedundantFormatEmitter,
    expr: TomlExpression,
    i: number,
    end: number,
    target: Newline
  ): (source: string) => number
} = dual(
  6,
  (
    source: string,
    emit: NonRedundantFormatEmitter,
    expr: TomlExpression,
    i: number,
    end: number,
    target: Newline
  ): number => {
    const code = source[i]
    if (code === CR && i + 1 < end && source[i + 1] === LF) {
      if (target === "\n") {
        emit.push(expr, i, 2, "\n")
      }
      return i + 2
    }
    if (code === LF && target === "\r\n") {
      emit.push(expr, i, 1, "\r\n")
    }
    return i + 1
  }
)

const normalizeNewlines: {
  (
    source: string,
    emit: NonRedundantFormatEmitter,
    expr: TomlExpression,
    protectedSpans: ReadonlyArray<Span>,
    target: Newline
  ): void
  (
    emit: NonRedundantFormatEmitter,
    expr: TomlExpression,
    protectedSpans: ReadonlyArray<Span>,
    target: Newline
  ): (source: string) => void
} = dual(
  5,
  (
    source: string,
    emit: NonRedundantFormatEmitter,
    expr: TomlExpression,
    protectedSpans: ReadonlyArray<Span>,
    target: Newline
  ): void => {
    const end = expr.offset + expr.length
    let p = 0
    let i = expr.offset
    while (i < end) {
      p = firstSpanEndingAfter(protectedSpans, p, i)
      const at = i
      i = A.get(protectedSpans, p).pipe(
        O.filter((span) => at >= span[0]),
        O.match({
          onNone: () => normalizeNewlineAt(source, emit, expr, at, end, target),
          onSome: (span) => span[1]
        })
      )
    }
  }
)

const headerContentEnd: {
  (source: string, expr: TomlTableHeader | TomlArrayTableHeader): number
  (expr: TomlTableHeader | TomlArrayTableHeader): (source: string) => number
} = dual(2, (source: string, expr: TomlTableHeader | TomlArrayTableHeader): number => {
  const lastKey = A.getUnsafe(expr.keyPath, expr.keyPath.length - 1)
  const bracket = scanWs(source, lastKey.offset + lastKey.length, expr.offset + expr.length)
  return bracket + (TomlExpression.guards.TomlArrayTableHeader(expr) ? 2 : 1)
})

const formatExpressionLayout: {
  (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression): void
  (emit: NonRedundantFormatEmitter, expr: TomlExpression): (source: string) => void
} = dual(3, (source: string, emit: NonRedundantFormatEmitter, expr: TomlExpression): void => {
  if (TomlExpression.guards.TomlTrivia(expr)) {
    formatTrivia(source, emit, expr)
    return
  }
  formatLeading(source, emit, expr)
  if (TomlExpression.guards.TomlKeyValue(expr)) {
    const lastKey = A.getUnsafe(expr.keyPath, expr.keyPath.length - 1)
    const keyEnd = lastKey.offset + lastKey.length
    emit.push(expr, keyEnd, expr.value.offset - keyEnd, " = ")
    formatTail(source, emit, expr, expr.value.offset + expr.value.length)
    return
  }
  formatTail(source, emit, expr, headerContentEnd(source, expr))
})

const protectedSpansOf = (expr: TomlExpression): ReadonlyArray<Span> =>
  TomlExpression.guards.TomlKeyValue(expr) ? protectedMultilineStringSpans(expr.value) : A.empty()

const formatFinalNewline: {
  (
    source: string,
    emit: NonRedundantFormatEmitter,
    expressions: ReadonlyArray<TomlExpression>,
    target: O.Option<Newline>
  ): void
  (
    emit: NonRedundantFormatEmitter,
    expressions: ReadonlyArray<TomlExpression>,
    target: O.Option<Newline>
  ): (source: string) => void
} = dual(
  4,
  (
    source: string,
    emit: NonRedundantFormatEmitter,
    expressions: ReadonlyArray<TomlExpression>,
    target: O.Option<Newline>
  ): void => {
    if (!A.isReadonlyArrayNonEmpty(expressions) || Str.endsWith(LF)(source)) {
      return
    }
    const last = A.lastNonEmpty(expressions)
    O.match(target, {
      onNone: () => emit.push(last, source.length, 0, dominantNewline(source)),
      onSome: (newline) => emit.push(last, source.length, 0, newline)
    })
  }
)

const formatExpressions: {
  (source: string, expressions: ReadonlyArray<TomlExpression>, target: O.Option<Newline>): ReadonlyArray<TaggedEdit>
  (expressions: ReadonlyArray<TomlExpression>, target: O.Option<Newline>): (source: string) => ReadonlyArray<TaggedEdit>
} = dual(
  3,
  (
    source: string,
    expressions: ReadonlyArray<TomlExpression>,
    target: O.Option<Newline>
  ): ReadonlyArray<TaggedEdit> => {
    const emit = new NonRedundantFormatEmitter(source)
    for (const expr of expressions) {
      formatExpressionLayout(source, emit, expr)
      if (O.isSome(target)) {
        normalizeNewlines(source, emit, expr, protectedSpansOf(expr), target.value)
      }
    }
    formatFinalNewline(source, emit, expressions, target)
    return MutableRef.get(emit.edits)
  }
)

const computeFormatEdits: {
  (source: string, target: O.Option<Newline>): ReadonlyArray<TaggedEdit>
  (target: O.Option<Newline>): (source: string) => ReadonlyArray<TaggedEdit>
} = dual(2, (source: string, target: O.Option<Newline>): ReadonlyArray<TaggedEdit> =>
  Result.match(
    Result.try(() => parseExpressions(source)),
    {
      onFailure: () => A.empty(),
      onSuccess: (expressions) => formatExpressions(source, expressions, target)
    }
  )
)

const ResTableOrigin = LiteralKit(["Root", "Explicit", "Implicit", "Dotted", "Element"]).pipe(
  $I.annotate("ResTableOrigin", {
    description: "How a resolution table came to exist, determining insertion acceptance and key-path rendering."
  })
)
type ResTableOrigin = typeof ResTableOrigin.Type

class ResTable {
  readonly entries = MutableHashMap.empty<string, ResNode>()
  readonly origin: MutableRef.MutableRef<ResTableOrigin>
  readonly sectionIndex: MutableRef.MutableRef<number>
  readonly relPath: ReadonlyArray<string>

  constructor(origin: ResTableOrigin, sectionIndex: number, relPath: ReadonlyArray<string>) {
    this.origin = MutableRef.make(origin)
    this.sectionIndex = MutableRef.make(sectionIndex)
    this.relPath = relPath
  }
}

class ResArrayTables {
  readonly elements: MutableRef.MutableRef<A.NonEmptyReadonlyArray<ResTable>>

  constructor(first: ResTable) {
    this.elements = MutableRef.make(A.of(first))
  }
}

class ResValue {
  readonly expr: TomlKeyValue

  constructor(expr: TomlKeyValue) {
    this.expr = expr
  }

  get node(): TomlValueNode {
    return this.expr.value
  }
}

type ResNode = ResTable | ResArrayTables | ResValue

const mkTable: {
  (origin: ResTableOrigin, sectionIndex: number): ResTable
  (sectionIndex: number): (origin: ResTableOrigin) => ResTable
} = dual(2, (origin: ResTableOrigin, sectionIndex: number): ResTable => new ResTable(origin, sectionIndex, A.empty()))

const intoTable = (node: ResNode): ResTable => {
  if (node instanceof ResArrayTables) {
    return node.elements.pipe(MutableRef.get, A.lastNonEmpty)
  }
  if (node instanceof ResTable) {
    return node
  }
  return defect(
    TomlFormatInvariantError.make({
      message: "invariant: semantic pass admitted a value where a table was navigated"
    })
  )
}

const childTable: {
  (table: ResTable, name: string): ResTable
  (name: string): (table: ResTable) => ResTable
} = dual(2, (table: ResTable, name: string): ResTable =>
  table.entries.pipe(
    MutableHashMap.get(name),
    O.match({
      onNone: () =>
        defect(
          TomlFormatInvariantError.make({
            message: "invariant: semantic pass admitted a value where a table was navigated"
          })
        ),
      onSome: intoTable
    })
  )
)

const childTableOrCreate: {
  (table: ResTable, name: string, create: () => ResTable): ResTable
  (name: string, create: () => ResTable): (table: ResTable) => ResTable
} = dual(3, (table: ResTable, name: string, create: () => ResTable): ResTable =>
  table.entries.pipe(
    MutableHashMap.get(name),
    O.match({
      onNone: () => {
        const created = create()
        MutableHashMap.set(table.entries, name, created)
        return created
      },
      onSome: intoTable
    })
  )
)

const isHeader = (expr: TomlExpression): expr is TomlTableHeader | TomlArrayTableHeader =>
  TomlExpression.guards.TomlTableHeader(expr) || TomlExpression.guards.TomlArrayTableHeader(expr)

const sectionInsertOffsets = (expressions: ReadonlyArray<TomlExpression>): A.NonEmptyReadonlyArray<number> => {
  const rootStart = O.match(A.findFirst(expressions, isHeader), {
    onNone: () => 0,
    onSome: (header) => header.offset
  })
  const seed: A.NonEmptyReadonlyArray<number> = A.of(rootStart)
  return A.reduce(expressions, seed, (offsets, expr) =>
    isHeader(expr)
      ? A.append(offsets, expr.offset + expr.length)
      : TomlExpression.guards.TomlTrivia(expr)
        ? offsets
        : A.setLastNonEmpty(offsets, expr.offset + expr.length)
  )
}

const buildSemanticIndex = (
  expressions: ReadonlyArray<TomlExpression>
): { readonly root: ResTable; readonly sections: A.NonEmptyReadonlyArray<number> } => {
  const root = mkTable("Root", 0)
  const sectionCounter = MutableRef.make(0)
  const navigateHeaderPrefix = (path: ReadonlyArray<string>): ResTable =>
    A.reduce(A.dropRight(path, 1), root, (current, name) =>
      childTableOrCreate(current, name, () => mkTable("Implicit", 0))
    )
  analyze(expressions, {
    onTableStart: ({ header, path }) => {
      if (O.isNone(header)) {
        return
      }
      const sectionIndex = MutableRef.incrementAndGet(sectionCounter)
      const parent = navigateHeaderPrefix(path)
      const name = A.getUnsafe(path, path.length - 1)
      parent.entries.pipe(
        MutableHashMap.get(name),
        O.filter((node): node is ResTable => node instanceof ResTable),
        O.match({
          onNone: () => {
            MutableHashMap.set(parent.entries, name, mkTable("Explicit", sectionIndex))
          },
          onSome: (existing) => {
            MutableRef.set(existing.origin, "Explicit")
            MutableRef.set(existing.sectionIndex, sectionIndex)
          }
        })
      )
    },
    onArrayTableStart: ({ path }) => {
      const sectionIndex = MutableRef.incrementAndGet(sectionCounter)
      const parent = navigateHeaderPrefix(path)
      const name = A.getUnsafe(path, path.length - 1)
      const element = mkTable("Element", sectionIndex)
      parent.entries.pipe(
        MutableHashMap.get(name),
        O.filter((node): node is ResArrayTables => node instanceof ResArrayTables),
        O.match({
          onNone: () => {
            MutableHashMap.set(parent.entries, name, new ResArrayTables(element))
          },
          onSome: (existing) => {
            MutableRef.update(existing.elements, A.append(element))
          }
        })
      )
    },
    onKeyValue: ({ node, path }) => {
      const names = A.map(node.keyPath, (key) => key.value)
      const sectionIndex = MutableRef.get(sectionCounter)
      const scope = A.reduce(A.take(path, path.length - names.length), root, (current, name) =>
        childTable(current, name)
      )
      const parent = A.reduce(A.dropRight(names, 1), scope, (current, name, j) =>
        childTableOrCreate(current, name, () => new ResTable("Dotted", sectionIndex, A.take(names, j + 1)))
      )
      MutableHashMap.set(parent.entries, A.getUnsafe(names, names.length - 1), new ResValue(node))
    }
  })
  return { root, sections: sectionInsertOffsets(expressions) }
}

class ModifyFailure extends S.TaggedError<
  ModifyFailure,
  {
    readonly brand: unique symbol
  }
>($I.id("ModifyFailure"))(
  "ModifyFailure",
  {
    code: TomlErrorCode.pipe(
      S.annotateKey({
        description: "Diagnostic category explaining why the modification path or target was rejected."
      })
    ),
    message: S.String.pipe(
      S.annotateKey({
        description: "Original path-resolution or modification failure message."
      })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({
        description: "Starting source position of the rejected target in UTF-16 code units."
      })
    ),
    len: S.Finite.pipe(S.annotateKey({ description: "Length of the rejected target span in UTF-16 code units." }))
  },
  {
    description: "Internal modification failure materialized as a TomlModificationError at the facade boundary."
  }
) {
  override readonly name = "ModifyFailure"

  static readonly is = S.is(ModifyFailure)
}

interface ResolveFailure {
  readonly code: TomlErrorCodeRaw
  readonly message: string
  readonly offset: number
  readonly length: number
}

const failResolve = (failure: ResolveFailure): never =>
  defect(
    ModifyFailure.make({ code: failure.code, message: failure.message, offset: failure.offset, len: failure.length })
  )

const requireIndex: {
  (segment: TomlSegment, what: string, offset: number, length: number): number
  (what: string, offset: number, length: number): (segment: TomlSegment) => number
} = dual(4, (segment: TomlSegment, what: string, offset: number, length: number): number => {
  if (!P.isNumber(segment) || !Number.isInteger(segment) || segment < 0) {
    return failResolve({
      code: "DottedKeyConflict",
      message: `${what} requires a non-negative integer index, received "${String(segment)}"`,
      offset,
      length
    })
  }
  return segment
})

interface Candidate {
  readonly entry: TomlInlineEntry
  readonly index: number
}

class CstCursor {
  readonly node: TomlValueNode

  constructor(node: TomlValueNode) {
    this.node = node
  }
}

class InlineCursor {
  readonly table: TomlInlineTable
  readonly candidates: ReadonlyArray<Candidate>
  readonly depth: number

  constructor(table: TomlInlineTable, candidates: ReadonlyArray<Candidate>, depth: number) {
    this.table = table
    this.candidates = candidates
    this.depth = depth
  }
}

type Cursor = ResTable | ResArrayTables | CstCursor | InlineCursor

const cstCursor = (node: TomlValueNode): Cursor =>
  TomlValueNode.guards.TomlInlineTable(node)
    ? new InlineCursor(
        node,
        A.map(node.entries, (entry, index) => ({ entry, index })),
        0
      )
    : new CstCursor(node)

interface InlineStep {
  readonly full: O.Option<Candidate>
  readonly matches: ReadonlyArray<Candidate>
}

const stepInline: {
  (cur: InlineCursor, key: string): InlineStep
  (key: string): (cur: InlineCursor) => InlineStep
} = dual(2, (cur: InlineCursor, key: string): InlineStep => {
  const matches = A.filter(cur.candidates, (candidate) =>
    O.exists(A.get(candidate.entry.keyPath, cur.depth), (segment) => segment.value === key)
  )
  const full =
    matches.length === 1
      ? O.filter(A.head(matches), (first) => first.entry.keyPath.length === cur.depth + 1)
      : O.none<Candidate>()
  return { matches, full }
})

const stepTable: {
  (table: ResTable, key: string): Cursor
  (key: string): (table: ResTable) => Cursor
} = dual(2, (table: ResTable, key: string): Cursor =>
  table.entries.pipe(
    MutableHashMap.get(key),
    O.match({
      onNone: () =>
        failResolve({
          code: "DottedKeyConflict",
          message: `key "${key}" does not resolve — intermediate tables are never auto-created`,
          offset: 0,
          length: 0
        }),
      onSome: (child): Cursor => (child instanceof ResValue ? cstCursor(child.node) : child)
    })
  )
)

const stepArrayTables: {
  (node: ResArrayTables, segment: TomlSegment): Cursor
  (segment: TomlSegment): (node: ResArrayTables) => Cursor
} = dual(2, (node: ResArrayTables, segment: TomlSegment): Cursor => {
  const idx = requireIndex(segment, "an array of tables", 0, 0)
  const elements = MutableRef.get(node.elements)
  return idx < elements.length
    ? A.getUnsafe(elements, idx)
    : failResolve({
        code: "DottedKeyConflict",
        message: `array-of-tables index ${idx} is out of bounds`,
        offset: 0,
        length: 0
      })
})

const stepInlineScope: {
  (cur: InlineCursor, key: string): Cursor
  (key: string): (cur: InlineCursor) => Cursor
} = dual(2, (cur: InlineCursor, key: string): Cursor => {
  const { matches, full } = stepInline(cur, key)
  if (A.isReadonlyArrayEmpty(matches)) {
    return failResolve({
      code: "DottedKeyConflict",
      message: `key "${key}" does not resolve in the inline table`,
      offset: cur.table.offset,
      length: cur.table.length
    })
  }
  return O.match(full, {
    onNone: (): Cursor => new InlineCursor(cur.table, matches, cur.depth + 1),
    onSome: (candidate) => cstCursor(candidate.entry.value)
  })
})

const stepCst: {
  (node: TomlValueNode, segment: TomlSegment): Cursor
  (segment: TomlSegment): (node: TomlValueNode) => Cursor
} = dual(2, (node: TomlValueNode, segment: TomlSegment): Cursor => {
  if (!TomlValueNode.guards.TomlArray(node)) {
    return failResolve({
      code: "DottedKeyConflict",
      message: "cannot navigate through a scalar value",
      offset: node.offset,
      length: node.length
    })
  }
  const idx = requireIndex(segment, "an array", node.offset, node.length)
  return O.match(A.get(node.items, idx), {
    onNone: () =>
      failResolve({
        code: "DottedKeyConflict",
        message: `array index ${idx} is out of bounds`,
        offset: node.offset,
        length: node.length
      }),
    onSome: cstCursor
  })
})

const step: {
  (cur: Cursor, segment: TomlSegment): Cursor
  (segment: TomlSegment): (cur: Cursor) => Cursor
} = dual(2, (cur: Cursor, segment: TomlSegment): Cursor => {
  if (cur instanceof ResTable) {
    return stepTable(cur, String(segment))
  }
  if (cur instanceof ResArrayTables) {
    return stepArrayTables(cur, segment)
  }
  if (cur instanceof InlineCursor) {
    return stepInlineScope(cur, String(segment))
  }
  return stepCst(cur.node, segment)
})

interface RawEdit {
  readonly length: number
  readonly newText: string
  readonly offset: number
}

interface ModifyContext {
  readonly nl: Newline
  readonly sections: A.NonEmptyReadonlyArray<number>
  readonly source: string
}

const spliceSpanned: {
  <T extends { readonly offset: number; readonly length: number }>(
    container: { readonly offset: number; readonly length: number },
    members: ReadonlyArray<T>,
    index: number
  ): RawEdit
  <T extends { readonly offset: number; readonly length: number }>(
    members: ReadonlyArray<T>,
    index: number
  ): (container: { readonly offset: number; readonly length: number }) => RawEdit
} = dual(
  3,
  <T extends { readonly offset: number; readonly length: number }>(
    container: { readonly offset: number; readonly length: number },
    members: ReadonlyArray<T>,
    index: number
  ): RawEdit => {
    if (members.length === 1) {
      return { offset: container.offset + 1, length: container.length - 2, newText: "" }
    }
    const current = A.getUnsafe(members, index)
    if (index < members.length - 1) {
      const next = A.getUnsafe(members, index + 1)
      return {
        offset: current.offset,
        length: next.offset - current.offset,
        newText: ""
      }
    }
    const previous = A.getUnsafe(members, index - 1)
    const prevEnd = previous.offset + previous.length
    return {
      offset: prevEnd,
      length: current.offset + current.length - prevEnd,
      newText: ""
    }
  }
)

const insertEdit: {
  (table: ResTable, key: string, value: unknown, ctx: ModifyContext): RawEdit
  (key: string, value: unknown, ctx: ModifyContext): (table: ResTable) => RawEdit
} = dual(4, (table: ResTable, key: string, value: unknown, ctx: ModifyContext): RawEdit => {
  const origin = MutableRef.get(table.origin)
  if (ResTableOrigin.is.Implicit(origin)) {
    return failResolve({
      code: "DottedKeyConflict",
      message: "the table was created implicitly by a longer header and has no section of its own to insert into",
      offset: 0,
      length: 0
    })
  }
  const keyPath = ResTableOrigin.is.Dotted(origin) ? A.append(table.relPath, key) : A.of(key)
  const line = `${pipe(keyPath, A.map(renderKey), A.join("."))} = ${renderInlineValue(value)}`
  const offset = A.getUnsafe(ctx.sections, MutableRef.get(table.sectionIndex))
  const needLeading = offset > 0 && ctx.source[offset - 1] !== LF
  return {
    offset,
    length: 0,
    newText: `${needLeading ? ctx.nl : ""}${line}${ctx.nl}`
  }
})

const deleteTableValue: {
  (existing: O.Option<ResNode>, key: string): ReadonlyArray<RawEdit>
  (key: string): (existing: O.Option<ResNode>) => ReadonlyArray<RawEdit>
} = dual(2, (existing: O.Option<ResNode>, key: string): ReadonlyArray<RawEdit> =>
  O.match(existing, {
    onNone: () => A.empty(),
    onSome: (node) =>
      node instanceof ResValue
        ? A.of({ offset: node.expr.offset, length: node.expr.length, newText: "" })
        : failResolve({
            code: "DottedKeyConflict",
            message: `"${key}" is a table section, not a deletable value`,
            offset: 0,
            length: 0
          })
  })
)

const terminalTable: {
  (table: ResTable, key: string, value: unknown, ctx: ModifyContext): ReadonlyArray<RawEdit>
  (key: string, value: unknown, ctx: ModifyContext): (table: ResTable) => ReadonlyArray<RawEdit>
} = dual(4, (table: ResTable, key: string, value: unknown, ctx: ModifyContext): ReadonlyArray<RawEdit> => {
  const existing = MutableHashMap.get(table.entries, key)
  if (P.isUndefined(value)) {
    return deleteTableValue(existing, key)
  }
  return O.match(existing, {
    onNone: () => A.of(insertEdit(table, key, value, ctx)),
    onSome: (node) =>
      node instanceof ResValue
        ? A.of({ offset: node.node.offset, length: node.node.length, newText: renderInlineValue(value) })
        : failResolve({
            code: "DottedKeyConflict",
            message: `"${key}" is already defined as a table and cannot become a value`,
            offset: 0,
            length: 0
          })
  })
})

const terminalArrayTables: {
  (node: ResArrayTables, segment: TomlSegment, value: unknown): ReadonlyArray<RawEdit>
  (segment: TomlSegment, value: unknown): (node: ResArrayTables) => ReadonlyArray<RawEdit>
} = dual(3, (node: ResArrayTables, segment: TomlSegment, value: unknown): ReadonlyArray<RawEdit> => {
  const idx = requireIndex(segment, "an array of tables", 0, 0)
  const inBounds = idx < MutableRef.get(node.elements).length
  if (P.isUndefined(value) && !inBounds) {
    return A.empty()
  }
  return failResolve({
    code: "DottedKeyConflict",
    message: inBounds
      ? `array-of-tables element ${idx} is a table section, not an addressable value`
      : `array-of-tables index ${idx} is out of bounds`,
    offset: 0,
    length: 0
  })
})

const requireFullEntry: {
  (cur: InlineCursor, key: string, full: O.Option<Candidate>): Candidate
  (key: string, full: O.Option<Candidate>): (cur: InlineCursor) => Candidate
} = dual(3, (cur: InlineCursor, key: string, full: O.Option<Candidate>): Candidate =>
  O.match(full, {
    onNone: () =>
      failResolve({
        code: "DottedKeyConflict",
        message: `"${key}" is a dotted-key group inside an inline table, not a single entry`,
        offset: cur.table.offset,
        length: cur.table.length
      }),
    onSome: (candidate): Candidate => ({ entry: candidate.entry, index: candidate.index })
  })
)

const terminalInline: {
  (cur: InlineCursor, key: string, value: unknown): ReadonlyArray<RawEdit>
  (key: string, value: unknown): (cur: InlineCursor) => ReadonlyArray<RawEdit>
} = dual(3, (cur: InlineCursor, key: string, value: unknown): ReadonlyArray<RawEdit> => {
  const { matches, full } = stepInline(cur, key)
  if (P.isUndefined(value)) {
    return A.isReadonlyArrayEmpty(matches)
      ? A.empty()
      : A.of(spliceSpanned(cur.table, cur.table.entries, requireFullEntry(cur, key, full).index))
  }
  if (A.isReadonlyArrayEmpty(matches)) {
    return failResolve({
      code: "InlineTableExtended",
      message: `inline table cannot be extended with new key "${key}"`,
      offset: cur.table.offset,
      length: cur.table.length
    })
  }
  const entry = requireFullEntry(cur, key, full).entry
  return A.of({
    offset: entry.value.offset,
    length: entry.value.length,
    newText: renderInlineValue(value)
  })
})

const terminalCst: {
  (node: TomlValueNode, segment: TomlSegment, value: unknown): ReadonlyArray<RawEdit>
  (segment: TomlSegment, value: unknown): (node: TomlValueNode) => ReadonlyArray<RawEdit>
} = dual(3, (node: TomlValueNode, segment: TomlSegment, value: unknown): ReadonlyArray<RawEdit> => {
  if (!TomlValueNode.guards.TomlArray(node)) {
    return failResolve({
      code: "DottedKeyConflict",
      message: "cannot address a key beneath a scalar value",
      offset: node.offset,
      length: node.length
    })
  }
  const array: TomlArray = node
  const idx = requireIndex(segment, "an array", array.offset, array.length)
  const inBounds = idx < array.items.length
  if (P.isUndefined(value)) {
    return inBounds ? A.of(spliceSpanned(array, array.items, idx)) : A.empty()
  }
  if (!inBounds) {
    return failResolve({
      code: "DottedKeyConflict",
      message: `array index ${idx} is out of bounds — modify never appends array elements`,
      offset: array.offset,
      length: array.length
    })
  }
  const item = A.getUnsafe(array.items, idx)
  return A.of({
    offset: item.offset,
    length: item.length,
    newText: renderInlineValue(value)
  })
})

const terminal: {
  (cur: Cursor, segment: TomlSegment, value: unknown, ctx: ModifyContext): ReadonlyArray<RawEdit>
  (segment: TomlSegment, value: unknown, ctx: ModifyContext): (cur: Cursor) => ReadonlyArray<RawEdit>
} = dual(4, (cur: Cursor, segment: TomlSegment, value: unknown, ctx: ModifyContext): ReadonlyArray<RawEdit> => {
  if (cur instanceof ResTable) {
    return terminalTable(cur, String(segment), value, ctx)
  }
  if (cur instanceof ResArrayTables) {
    return terminalArrayTables(cur, segment, value)
  }
  if (cur instanceof InlineCursor) {
    return terminalInline(cur, String(segment), value)
  }
  return terminalCst(cur.node, segment, value)
})

const modificationError: {
  (text: string, code: TomlErrorCodeRaw, message: string, offset: number, length: number): TomlModificationError
  (code: TomlErrorCodeRaw, message: string, offset: number, length: number): (text: string) => TomlModificationError
} = dual(
  5,
  (text: string, code: TomlErrorCodeRaw, message: string, offset: number, length: number): TomlModificationError =>
    TomlModificationError.make({
      diagnostic: TomlDiagnostic.fromRaw(text, { code, message, offset, length })
    })
)

const segmentAt: {
  (path: TomlPath, index: number): TomlSegment
  (index: number): (path: TomlPath) => TomlSegment
} = dual(2, (path: TomlPath, index: number): TomlSegment => {
  const segment = path[index]
  return P.isUndefined(segment)
    ? defect(TomlFormatInvariantError.make({ message: "missing TOML path segment" }))
    : segment
})

const resolveEdits: {
  (path: TomlPath, root: ResTable, value: unknown, ctx: ModifyContext): ReadonlyArray<RawEdit>
  (root: ResTable, value: unknown, ctx: ModifyContext): (path: TomlPath) => ReadonlyArray<RawEdit>
} = dual(4, (path: TomlPath, root: ResTable, value: unknown, ctx: ModifyContext): ReadonlyArray<RawEdit> => {
  let cursor: Cursor = root
  for (let i = 0; i < path.length - 1; i++) {
    cursor = step(cursor, segmentAt(path, i))
  }
  return terminal(cursor, segmentAt(path, path.length - 1), value, ctx)
})

const toEdits = (raw: ReadonlyArray<RawEdit>): Array<TomlEdit> =>
  A.map(raw, (edit) =>
    TomlEdit.make({
      offset: edit.offset,
      length: edit.length,
      content: edit.newText
    })
  )

const newlineOf = (options: TomlFormattingOptions | undefined): O.Option<Newline> =>
  O.flatMap(O.fromUndefinedOr(options), (given) => O.fromUndefinedOr(given.newline))

/**
 * Formats TOML text and modifies values at a path as byte-minimal edits that
 * leave comments and layout elsewhere untouched. Not instantiable.
 *
 * **Details**
 *
 * `format`/`formatToString` are pure and total: malformed input yields no
 * edits rather than corrupting the document, and every edit derives from an
 * expression or value span, so bytes inside multi-line strings are
 * untouchable by construction. `modify`/`modifyToString` carry a real error
 * channel — {@link TomlParseError} when the source does not parse and
 * {@link TomlModificationError} for path-resolution and insertion-target
 * failures — and every document they produce reparses cleanly.
 *
 * **Example** (Format TOML and modify a value while preserving comments)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { TomlFormat } from "@beep/toml/TomlFormat"
 *
 * TomlFormat.formatToString('  title="x"   #note\n[server]\nport=1') // => 'title = "x" # note\n[server]\nport = 1\n'
 * Effect.runSync(TomlFormat.modifyToString("[server]\nport = 1 # dev\n", ["server", "port"], 2)) // => "[server]\nport = 2 # dev\n"
 * ```
 *
 * @category services
 */
export abstract class TomlFormat {
  /**
   * Computes conservative whitespace edits while preserving TOML values and layout.
   *
   * **Details**
   *
   * The edits produce one space around `=`, leading
   * indentation stripped, trailing whitespace stripped with one space before
   * a trailing `#`, one space after a non-empty `#` (unless it starts with
   * space, tab or an exclamation mark), a single final newline, and — when
   * `options.newline` is set — every newline normalized outside multi-line
   * strings. Nothing else: no reordering, no blank-line collapsing, no value
   * rewriting. `range` restricts edits to the expressions intersecting it.
   * Non-mutating — apply with `TomlEdit.applyAll` (or use
   * {@link TomlFormat.formatToString}). Pure and total.
   *
   * **Example** (Apply conservative whitespace edits)
   *
   * ```ts
   * import { TomlEdit } from "@beep/toml/TomlEdit"
   * import { TomlFormat } from "@beep/toml/TomlFormat"
   *
   * TomlEdit.applyAll("x=1", TomlFormat.format("x=1")) // => "x = 1\n"
   * ```
   *
   * @category formatting
   */
  static readonly format: {
    /**
     * Data-first: the text, the range, then the options.
     *
     * **Example** (Format only the first line)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * A.length(TomlFormat.format("a=1\nb=2\n", { offset: 0, length: 3 }, TomlFormattingOptions.make({}))) // => 1
     * ```
     */
    (text: string, range?: TomlRangeLike, options?: TomlFormattingOptions): ReadonlyArray<TomlEdit>
    /**
     * Data-last: the range and options first, for a pipe.
     *
     * **Example** (Format in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { pipe } from "effect/Function"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * A.length(pipe("x=1", TomlFormat.format(undefined, TomlFormattingOptions.make({})))) // => 2
     * ```
     */
    (range?: TomlRangeLike, options?: TomlFormattingOptions): (text: string) => ReadonlyArray<TomlEdit>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, range?: TomlRangeLike, options?: TomlFormattingOptions): ReadonlyArray<TomlEdit> => {
      const tagged = computeFormatEdits(text, newlineOf(options))
      const filtered = O.match(O.fromUndefinedOr(range), {
        onNone: () => tagged,
        onSome: (given) =>
          A.filter(
            tagged,
            (edit) => Math.max(edit.exprOffset, given.offset) <= Math.min(edit.exprEnd, given.offset + given.length)
          )
      })
      return toEdits(filtered)
    }
  )

  /**
   * Format `text` and apply the resulting edits in one step
   * (`TomlEdit.applyAll ∘ format`). Pure and total.
   *
   * **Example** (Format a document in one step)
   *
   * ```ts
   * import { TomlFormat } from "@beep/toml/TomlFormat"
   *
   * TomlFormat.formatToString("x=1") // => "x = 1\n"
   * ```
   *
   * @category formatting
   */
  static readonly formatToString: {
    /**
     * Data-first: the text, the range, then the options.
     *
     * **Example** (Format with CRLF line separators)
     *
     * ```ts
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * TomlFormat.formatToString("x=1\n", undefined, TomlFormattingOptions.make({ newline: "\r\n" })) // => "x = 1\r\n"
     * ```
     */
    (text: string, range?: TomlRangeLike, options?: TomlFormattingOptions): string
    /**
     * Data-last: the range and options first, for a pipe.
     *
     * **Example** (Format in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * pipe("x=1", TomlFormat.formatToString(undefined, TomlFormattingOptions.make({}))) // => "x = 1\n"
     * ```
     */
    (range?: TomlRangeLike, options?: TomlFormattingOptions): (text: string) => string
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, range?: TomlRangeLike, options?: TomlFormattingOptions): string =>
      TomlEdit.applyAll(text, TomlFormat.format(text, range, options))
  )

  /**
   * Computes edits that replace, delete, or insert a value at a path resolved
   * through the document's semantic view.
   *
   * **Details**
   *
   * Every segment but the
   * last must resolve — intermediate tables are never auto-created. A
   * `value` of `undefined` deletes: a key-value's whole line, an inline
   * entry, or an array item, splicing separators. A new key inserts per the
   * pinned placement rules: root keys land after the last root expression
   * (before the first header), section keys after the section's last
   * expression, dotted-table keys as dotted keys appended to the defining
   * section; inline and implicitly created tables refuse. Inserted lines
   * inherit the document's dominant newline unless `options.newline`
   * overrides it. Every modified document reparses cleanly. Fails with
   * {@link TomlParseError} when the source does not parse, or
   * {@link TomlModificationError} when `path` cannot be resolved or the
   * insertion target is not allowed.
   *
   * **Example** (Apply a value replacement without changing its comment)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { TomlEdit } from "@beep/toml/TomlEdit"
   * import { TomlFormat } from "@beep/toml/TomlFormat"
   *
   * const source = "x = 1 # keep\n"
   * TomlEdit.applyAll(source, Effect.runSync(TomlFormat.modify(source, ["x"], 2))) // => "x = 2 # keep\n"
   * ```
   *
   * @category formatting
   */
  static readonly modify: {
    /**
     * Data-first: the text, the path, the value, then the options.
     *
     * **Example** (Insert a key with CRLF)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { TomlEdit } from "@beep/toml/TomlEdit"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * const options = TomlFormattingOptions.make({ newline: "\r\n" })
     * TomlEdit.applyAll("x = 1", Effect.runSync(TomlFormat.modify("x = 1", ["y"], 2, options))) // => "x = 1\r\ny = 2\r\n"
     * ```
     */
    (
      text: string,
      path: TomlPath,
      value: unknown,
      options?: TomlFormattingOptions
    ): Effect.Effect<ReadonlyArray<TomlEdit>, TomlParseError | TomlModificationError>
    /**
     * Data-last: the path, the value and the options first, for a pipe.
     *
     * **Example** (Modify in a pipe)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * A.length(pipe("x = 1\n", TomlFormat.modify(["x"], 2, TomlFormattingOptions.make({})), Effect.runSync)) // => 1
     * ```
     */
    (
      path: TomlPath,
      value: unknown,
      options?: TomlFormattingOptions
    ): (text: string) => Effect.Effect<ReadonlyArray<TomlEdit>, TomlParseError | TomlModificationError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, path: TomlPath, value: unknown, options?: TomlFormattingOptions) =>
      modifyTraced(text, path, value, O.fromUndefinedOr(options))
  )

  /**
   * Modify `text` and apply the resulting edits in one step
   * (`TomlEdit.applyAll ∘ modify`), failing as {@link TomlFormat.modify}
   * does.
   *
   * **Example** (Delete a key-value line)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { TomlFormat } from "@beep/toml/TomlFormat"
   *
   * Effect.runSync(TomlFormat.modifyToString("x = 1\ny = 2\n", ["x"], undefined)) // => "y = 2\n"
   * ```
   *
   * @category formatting
   */
  static readonly modifyToString: {
    /**
     * Data-first: the text, the path, the value, then the options.
     *
     * **Example** (Replace a value)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * Effect.runSync(TomlFormat.modifyToString("x = 1\n", ["x"], 2, TomlFormattingOptions.make({}))) // => "x = 2\n"
     * ```
     */
    (
      text: string,
      path: TomlPath,
      value: unknown,
      options?: TomlFormattingOptions
    ): Effect.Effect<string, TomlParseError | TomlModificationError>
    /**
     * Data-last: the path, the value and the options first, for a pipe.
     *
     * **Example** (Replace a value in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import { pipe } from "effect/Function"
     * import { TomlFormat, TomlFormattingOptions } from "@beep/toml/TomlFormat"
     *
     * pipe("x = 1\n", TomlFormat.modifyToString(["x"], 2, TomlFormattingOptions.make({})), Effect.runSync) // => "x = 2\n"
     * ```
     */
    (
      path: TomlPath,
      value: unknown,
      options?: TomlFormattingOptions
    ): (text: string) => Effect.Effect<string, TomlParseError | TomlModificationError>
  } = dual(
    (args) => P.isString(args[0]),
    (text: string, path: TomlPath, value: unknown, options?: TomlFormattingOptions) =>
      modifyToStringTraced(text, path, value, O.fromUndefinedOr(options))
  )
}

const modifyTraced: {
  (
    path: TomlPath,
    value: unknown,
    options: O.Option<TomlFormattingOptions>
  ): (text: string) => Effect.Effect<ReadonlyArray<TomlEdit>, TomlParseError | TomlModificationError>
  (
    text: string,
    path: TomlPath,
    value: unknown,
    options: O.Option<TomlFormattingOptions>
  ): Effect.Effect<ReadonlyArray<TomlEdit>, TomlParseError | TomlModificationError>
} = dual(
  4,
  Effect.fn("TomlFormat.modify")(function* (
    text: string,
    path: TomlPath,
    value: unknown,
    options: O.Option<TomlFormattingOptions>
  ): Effect.fn.Return<ReadonlyArray<TomlEdit>, TomlParseError | TomlModificationError> {
    if (!A.isReadonlyArrayNonEmpty(path)) {
      return yield* modificationError(text, "DottedKeyConflict", "an empty path does not address a value", 0, 0)
    }
    if (path.length > MAX_NESTING_DEPTH) {
      return yield* modificationError(
        text,
        "NestingDepthExceeded",
        `path depth ${path.length} exceeds the ${MAX_NESTING_DEPTH} cap`,
        0,
        0
      )
    }
    const doc = yield* TomlDocument.parse(text)
    if (A.isReadonlyArrayNonEmpty(doc.diagnostics)) {
      return yield* TomlModificationError.make({ diagnostic: A.headNonEmpty(doc.diagnostics) })
    }
    const { root, sections } = buildSemanticIndex(doc.expressions)
    const ctx: ModifyContext = options.pipe(
      O.flatMap((given) => O.fromUndefinedOr(given.newline)),
      O.match({
        onNone: () => ({ source: text, sections, nl: dominantNewline(text) }),
        onSome: (nl) => ({ source: text, sections, nl })
      })
    )
    const raw = yield* Effect.try({
      try: () => resolveEdits(path, root, value, ctx),
      catch: (thrown) => {
        if (ModifyFailure.is(thrown)) {
          return modificationError(text, thrown.code, thrown.message, thrown.offset, thrown.len)
        }
        if (RawTomlError.is(thrown)) {
          return TomlModificationError.make({ diagnostic: TomlDiagnostic.fromRaw(text, thrown.diagnostic) })
        }
        if (GuardExceeded.is(thrown)) {
          return modificationError(text, "NestingDepthExceeded", thrown.message, thrown.offset, 0)
        }
        return rethrowForeign(thrown)
      }
    })
    return toEdits(raw)
  })
)

const modifyToStringTraced: {
  (
    path: TomlPath,
    value: unknown,
    options: O.Option<TomlFormattingOptions>
  ): (text: string) => Effect.Effect<string, TomlParseError | TomlModificationError>
  (
    text: string,
    path: TomlPath,
    value: unknown,
    options: O.Option<TomlFormattingOptions>
  ): Effect.Effect<string, TomlParseError | TomlModificationError>
} = dual(
  4,
  Effect.fn("TomlFormat.modifyToString")(function* (
    text: string,
    path: TomlPath,
    value: unknown,
    options: O.Option<TomlFormattingOptions>
  ): Effect.fn.Return<string, TomlParseError | TomlModificationError> {
    const edits = yield* modifyTraced(text, path, value, options)
    return TomlEdit.applyAll(text, edits)
  })
)
