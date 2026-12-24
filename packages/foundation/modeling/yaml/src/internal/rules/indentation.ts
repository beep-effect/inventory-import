/**
 * The `indentation` lint rule: the indent unit and whether sequences are indented inside mappings. Block scalar content is never re-indented.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { LintContext } from "../../YamlLintRule.schema.ts"
import { LintLine, StyleVote, YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlScalar } from "../../YamlNode.ts"
import type { YamlToken } from "../../YamlToken.ts"
import { hasWidth } from "../cst.ts"
import { $I } from "../identity.ts"
import { YamlTokenKind, flowDepthDelta } from "../token.ts"
import { coveringToken, isScalarContinuationLine, nonNegativeIntegerOption, walkScalars } from "./util.ts"

/**
 * Options for `indentation`: `spaces` per level (number or "consistent", default "consistent") and
 * `indentSequences` (boolean or "consistent", default "consistent").
 *
 * **Details**
 *
 * Configure the indentation unit and placement of sequences beneath mapping keys.
 *
 * Options for `indentation`: `spaces` per level (number or "consistent",
 * default "consistent") and `indentSequences` (boolean or "consistent",
 * default "consistent").
 *
 * **Example** (Decode indentation options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema";
 * import { indentationOptions } from "./indentation.ts";
 *
 * const options = await S.decodeEffect(indentationOptions)({ spaces: 2, indentSequences: true }).pipe(Effect.runPromise);
 * options.spaces // => 2
 * ```
 *
 * @see {@link indentationOptions.Encoded} for fields such as `indentSequences` and `severity`
 * @category models
 */
export class indentationOptions extends S.Opaque<indentationOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for block-indentation style findings, defaulting to `error`"
      })
    ),
    // literal-case: yamllint's indentation option, which a config file writes as is
    spaces: S.optionalKey(S.Union([nonNegativeIntegerOption, S.Literals(["consistent"])])).pipe(
      S.annotateKey({
        description:
          "Spaces per block-indentation level, or `consistent` to use the first observed increase; defaults to `consistent`"
      })
    ),
    // literal-case: yamllint's indentation option, which a config file writes as is
    indentSequences: S.optionalKey(S.Union([S.Boolean, S.Literals(["consistent"])])).pipe(
      S.annotateKey({
        description:
          "Whether sequences indent beneath mapping keys, or `consistent` to follow the first observed placement; defaults to `consistent`"
      })
    )
  }).pipe(
    $I.annotate("IndentationOptions", {
      description:
        'Options for `indentation`: `spaces` per level (number or "consistent", default "consistent") and `indentSequences` (boolean or "consistent", default "consistent").'
    })
  )
) {}

export declare namespace indentationOptions {
  /**
   * `indentationOptions` as it is encoded.
   *
   * @see {@link indentationOptions} for the schema that checks fields such as `indentSequences` and `severity`
   * @category models
   */
  export interface Encoded {
    readonly indentSequences?: boolean | "consistent"
    readonly severity?: "error" | "warning"
    readonly spaces?: number | "consistent"
  }
}

class ContentLine extends S.Opaque<ContentLine, { readonly brand: unique symbol }>()(
  S.Struct({
    line: LintLine.pipe(S.annotateKey({ description: "Positioned source line contributing block structure" })),
    prefixWidth: nonNegativeIntegerOption.pipe(
      S.annotateKey({ description: "Initial stream BOM width excluded from indentation" })
    ),
    propertiesOnly: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the line contains only node anchors and tags" })
    ),
    indent: nonNegativeIntegerOption.pipe(S.annotateKey({ description: "Leading indentation column of the line" })),
    firstChar: S.String.pipe(S.annotateKey({ description: "First non-whitespace character on the line" })),
    indents: S.NonEmptyArray(nonNegativeIntegerOption).pipe(
      S.annotateKey({
        description: "Line indentation followed by the innermost same-line compact collection columns"
      })
    ),
    opensKey: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether the mapping separator has no same-line value content"
      })
    )
  }).pipe(
    $I.annotate("ContentLine", {
      description: "A structural line with a nonempty progression of nonnegative indentation columns"
    })
  )
) {}

type FlowCursor = { readonly index: MutableRef.MutableRef<number>; readonly depth: MutableRef.MutableRef<number> }

const advanceFlowCursor: {
  (tokens: ReadonlyArray<YamlToken>, cursor: FlowCursor, lineOffset: number): number
  (cursor: FlowCursor, lineOffset: number): (tokens: ReadonlyArray<YamlToken>) => number
} = dual(3, (tokens: ReadonlyArray<YamlToken>, cursor: FlowCursor, lineOffset: number): number => {
  while (MutableRef.get(cursor.index) < tokens.length) {
    const token = A.getUnsafe(tokens, MutableRef.get(cursor.index))
    if (token.offset + token.length > lineOffset) break
    MutableRef.set(cursor.depth, Math.max(0, MutableRef.get(cursor.depth) + flowDepthDelta(token.kind)))
    MutableRef.increment(cursor.index)
  }
  return MutableRef.get(cursor.depth)
})

const flowDepthAtLineStarts = (ctx: LintContext): ReadonlyArray<number> => {
  const cursor: FlowCursor = { index: MutableRef.make(0), depth: MutableRef.make(0) }
  return A.map(ctx.lines, (line) => advanceFlowCursor(ctx.tokens, cursor, line.offset))
}

type CrossLineContentScan = {
  readonly tokens: ReadonlyArray<YamlToken>
  readonly scalarSpans: ReadonlyArray<YamlScalar>
  readonly scalarIdx: MutableRef.MutableRef<number>
  readonly tokenIdx: MutableRef.MutableRef<number>
  readonly explicitKeyColumn: MutableRef.MutableRef<number | undefined>
}

type PerLineTokenScan = {
  readonly indents: A.NonEmptyArray<number>
  readonly prefixWidth: number
  readonly opensKey: MutableRef.MutableRef<boolean>
  readonly propertiesOnly: MutableRef.MutableRef<boolean>
  readonly hasBlockIndicator: MutableRef.MutableRef<boolean>
  readonly afterEntry: MutableRef.MutableRef<boolean>
  readonly compactKeyIndent: MutableRef.MutableRef<number | undefined>
  readonly inlineFlowDepth: MutableRef.MutableRef<number>
}

const isCommentDirectiveOrTabLeader = (firstChar: string): boolean =>
  firstChar === "#" || firstChar === "%" || firstChar === "\t"

const bomPrefixWidth = (line: LintLine): number => (line.offset === 0 && line.text[0] === "\uFEFF" ? 1 : 0)

const leadingSpaces: {
  (text: string, prefixWidth: number): number
  (prefixWidth: number): (text: string) => number
} = dual(2, (text: string, prefixWidth: number): number => {
  let indent = 0
  while (text[prefixWidth + indent] === " ") indent++
  return indent
})

const insideMultilineScalarBegunOnEarlierLine: {
  (scan: CrossLineContentScan, lineOffset: number, probeOffset: number): boolean
  (lineOffset: number, probeOffset: number): (scan: CrossLineContentScan) => boolean
} = dual(3, (scan: CrossLineContentScan, lineOffset: number, probeOffset: number): boolean => {
  const spans = scan.scalarSpans
  while (MutableRef.get(scan.scalarIdx) < spans.length) {
    const scalar = A.getUnsafe(spans, MutableRef.get(scan.scalarIdx))
    if (scalar.offset + scalar.length > probeOffset) break
    MutableRef.increment(scan.scalarIdx)
  }
  const scalar = spans[MutableRef.get(scan.scalarIdx)]
  return P.isNotUndefined(scalar) && scalar.offset < lineOffset && probeOffset < scalar.offset + scalar.length
})

const isDocumentMarker = (token: YamlToken | undefined): boolean =>
  YamlTokenKind.is.DocumentStart(token?.kind) || YamlTokenKind.is.DocumentEnd(token?.kind)

const isNodeProperty = (kind: YamlToken["kind"]): boolean => kind === "Anchor" || kind === "Tag"

const isBlockIndicator = (kind: YamlToken["kind"]): boolean =>
  kind === "BlockMapKey" || kind === "BlockMapValue" || kind === "BlockSeqEntry"

const recordCompactEntryOrPendingKeyColumn: {
  (line: PerLineTokenScan, token: YamlToken): void
  (token: YamlToken): (line: PerLineTokenScan) => void
} = dual(2, (line: PerLineTokenScan, token: YamlToken): void => {
  const column = token.character - line.prefixWidth
  if (YamlTokenKind.is.BlockSeqEntry(token.kind) || YamlTokenKind.is.BlockMapKey(token.kind)) line.indents.push(column)
  else MutableRef.set(line.compactKeyIndent, column)
})

const confirmPendingCompactKeyAsLevel: {
  (line: PerLineTokenScan, kind: YamlToken["kind"]): void
  (kind: YamlToken["kind"]): (line: PerLineTokenScan) => void
} = dual(2, (line: PerLineTokenScan, kind: YamlToken["kind"]): void => {
  const compactKeyIndent = MutableRef.get(line.compactKeyIndent)
  if (kind !== "BlockMapValue" || MutableRef.get(line.inlineFlowDepth) !== 0 || P.isUndefined(compactKeyIndent)) return
  line.indents.push(compactKeyIndent)
  MutableRef.set(line.compactKeyIndent, undefined)
})

const trackBlockIndicator: {
  (line: PerLineTokenScan, token: YamlToken): (scan: CrossLineContentScan) => void
  (scan: CrossLineContentScan, line: PerLineTokenScan, token: YamlToken): void
} = dual(3, (scan: CrossLineContentScan, line: PerLineTokenScan, token: YamlToken): void => {
  const inBlockContext = MutableRef.get(line.inlineFlowDepth) === 0
  if (!inBlockContext) return
  if (YamlTokenKind.is.BlockMapKey(token.kind))
    MutableRef.set(scan.explicitKeyColumn, token.character - line.prefixWidth)
  if (YamlTokenKind.is.BlockMapValue(token.kind)) MutableRef.set(scan.explicitKeyColumn, undefined)
  if (isBlockIndicator(token.kind)) MutableRef.set(line.hasBlockIndicator, true)
})

const nextOpensKey: {
  (line: PerLineTokenScan, kind: YamlToken["kind"]): boolean
  (kind: YamlToken["kind"]): (line: PerLineTokenScan) => boolean
} = dual(2, (line: PerLineTokenScan, kind: YamlToken["kind"]): boolean => {
  if (kind === "BlockMapValue" && MutableRef.get(line.inlineFlowDepth) === 0) return true
  return isNodeProperty(kind) ? MutableRef.get(line.opensKey) : false
})

const stepLineToken: {
  (scan: CrossLineContentScan, line: PerLineTokenScan, token: YamlToken): void
  (line: PerLineTokenScan, token: YamlToken): (scan: CrossLineContentScan) => void
} = dual(3, (scan: CrossLineContentScan, line: PerLineTokenScan, token: YamlToken): void => {
  if (!hasWidth(token) || YamlTokenKind.is.Whitespace(token.kind) || YamlTokenKind.is.Comment(token.kind)) return
  if (!isNodeProperty(token.kind)) MutableRef.set(line.propertiesOnly, false)
  MutableRef.update(line.inlineFlowDepth, (current) => current + flowDepthDelta(token.kind))
  if (MutableRef.get(line.afterEntry)) recordCompactEntryOrPendingKeyColumn(line, token)
  confirmPendingCompactKeyAsLevel(line, token.kind)
  trackBlockIndicator(scan, line, token)
  MutableRef.set(line.afterEntry, YamlTokenKind.is.BlockSeqEntry(token.kind))
  MutableRef.set(line.opensKey, nextOpensKey(line, token.kind))
})

const scanLineTokens: {
  (scan: CrossLineContentScan, line: LintLine, indent: number, prefixWidth: number): PerLineTokenScan
  (line: LintLine, indent: number, prefixWidth: number): (scan: CrossLineContentScan) => PerLineTokenScan
} = dual(4, (scan: CrossLineContentScan, line: LintLine, indent: number, prefixWidth: number): PerLineTokenScan => {
  const tokens = scan.tokens
  while (
    MutableRef.get(scan.tokenIdx) < tokens.length &&
    A.getUnsafe(tokens, MutableRef.get(scan.tokenIdx)).offset < line.offset
  )
    MutableRef.increment(scan.tokenIdx)
  const lineScan: PerLineTokenScan = {
    indents: A.of(indent),
    prefixWidth,
    opensKey: MutableRef.make(false),
    propertiesOnly: MutableRef.make(true),
    hasBlockIndicator: MutableRef.make(false),
    afterEntry: MutableRef.make(false),
    compactKeyIndent: MutableRef.make(undefined),
    inlineFlowDepth: MutableRef.make(0)
  }
  const lineEnd = line.offset + line.text.length
  while (MutableRef.get(scan.tokenIdx) < tokens.length) {
    const token = A.getUnsafe(tokens, MutableRef.get(scan.tokenIdx))
    if (token.offset >= lineEnd) break
    MutableRef.increment(scan.tokenIdx)
    stepLineToken(scan, lineScan, token)
  }
  return lineScan
})

const isDeeperExplicitKeyFragment: {
  (
    continuationKeyColumn: number | undefined,
    indent: number,
    firstToken: YamlToken | undefined,
    lineScan: PerLineTokenScan
  ): boolean
  (
    indent: number,
    firstToken: YamlToken | undefined,
    lineScan: PerLineTokenScan
  ): (continuationKeyColumn: number | undefined) => boolean
} = dual(
  4,
  (
    continuationKeyColumn: number | undefined,
    indent: number,
    firstToken: YamlToken | undefined,
    lineScan: PerLineTokenScan
  ): boolean =>
    P.isNotUndefined(continuationKeyColumn) &&
    indent > continuationKeyColumn &&
    YamlTokenKind.is.Scalar(firstToken?.kind) &&
    !MutableRef.get(lineScan.hasBlockIndicator)
)

const takeContinuationKeyColumn: {
  (scan: CrossLineContentScan, indent: number): number | undefined
  (indent: number): (scan: CrossLineContentScan) => number | undefined
} = dual(2, (scan: CrossLineContentScan, indent: number): number | undefined => {
  const continuationKeyColumn = MutableRef.get(scan.explicitKeyColumn)
  if (P.isNotUndefined(continuationKeyColumn) && indent <= continuationKeyColumn)
    MutableRef.set(scan.explicitKeyColumn, undefined)
  return continuationKeyColumn
})

const isNonStructuralLine: {
  (
    ctx: LintContext,
    scan: CrossLineContentScan,
    flowDepths: ReadonlyArray<number>,
    line: LintLine,
    probeOffset: number
  ): boolean
  (
    scan: CrossLineContentScan,
    flowDepths: ReadonlyArray<number>,
    line: LintLine,
    probeOffset: number
  ): (ctx: LintContext) => boolean
} = dual(
  5,
  (
    ctx: LintContext,
    scan: CrossLineContentScan,
    flowDepths: ReadonlyArray<number>,
    line: LintLine,
    probeOffset: number
  ): boolean =>
    A.getUnsafe(flowDepths, line.number) > 0 ||
    isScalarContinuationLine(ctx.tokens, line.offset, probeOffset) ||
    insideMultilineScalarBegunOnEarlierLine(scan, line.offset, probeOffset)
)

const contentLine: {
  (
    ctx: LintContext,
    scan: CrossLineContentScan,
    flowDepths: ReadonlyArray<number>,
    line: LintLine
  ): ContentLine | undefined
  (
    scan: CrossLineContentScan,
    flowDepths: ReadonlyArray<number>,
    line: LintLine
  ): (ctx: LintContext) => ContentLine | undefined
} = dual(
  4,
  (
    ctx: LintContext,
    scan: CrossLineContentScan,
    flowDepths: ReadonlyArray<number>,
    line: LintLine
  ): ContentLine | undefined => {
    const prefixWidth = bomPrefixWidth(line)
    const indent = leadingSpaces(line.text, prefixWidth)
    const probeOffset = line.offset + prefixWidth + indent
    const firstChar = line.text[prefixWidth + indent]
    if (P.isUndefined(firstChar) || isCommentDirectiveOrTabLeader(firstChar)) return undefined
    if (isNonStructuralLine(ctx, scan, flowDepths, line, probeOffset)) return undefined
    const firstToken = coveringToken(ctx.tokens, probeOffset)
    if (isDocumentMarker(firstToken)) {
      MutableRef.set(scan.explicitKeyColumn, undefined)
      return undefined
    }
    const continuationKeyColumn = takeContinuationKeyColumn(scan, indent)
    const lineScan = scanLineTokens(scan, line, indent, prefixWidth)
    if (isDeeperExplicitKeyFragment(continuationKeyColumn, indent, firstToken, lineScan)) return undefined
    const { indents } = lineScan
    const opensKey = MutableRef.get(lineScan.opensKey)
    const propertiesOnly = MutableRef.get(lineScan.propertiesOnly)
    return ContentLine.make({ line, indent, firstChar, indents, opensKey, prefixWidth, propertiesOnly })
  }
)

const multilineScalarSpans = (ctx: LintContext): ReadonlyArray<YamlScalar> => {
  const multilineScalars: Array<YamlScalar> = []
  walkScalars(ctx.document.contents, "Root", (scalar) => {
    if (scalar.sourceMultiline === true) multilineScalars.push(scalar)
  })
  return A.sortWith(multilineScalars, (scalar) => scalar.offset, Num.Order)
}

const contentLines = (ctx: LintContext): ReadonlyArray<ContentLine> => {
  const flowDepths = flowDepthAtLineStarts(ctx)
  const scan: CrossLineContentScan = {
    tokens: ctx.tokens,
    scalarSpans: multilineScalarSpans(ctx),
    scalarIdx: MutableRef.make(0),
    tokenIdx: MutableRef.make(0),
    explicitKeyColumn: MutableRef.make(undefined)
  }
  const content: Array<ContentLine> = []
  for (const line of ctx.lines) {
    const entry = contentLine(ctx, scan, flowDepths, line)
    if (P.isNotUndefined(entry)) content.push(entry)
  }
  return content
}

type IndentIncrease = {
  readonly line: ContentLine["line"]
  readonly prefixWidth: number
  readonly indent: number
  readonly delta: number
}

const applyLineIndents: {
  (stack: Array<number>, increases: Array<IndentIncrease>, entry: ContentLine): void
  (increases: Array<IndentIncrease>, entry: ContentLine): (stack: Array<number>) => void
} = dual(3, (stack: Array<number>, increases: Array<IndentIncrease>, entry: ContentLine): void => {
  const { line, indents, prefixWidth } = entry
  const indent = A.headNonEmpty(indents)
  const top = A.getUnsafe(stack, stack.length - 1)
  if (indent > top) {
    increases.push({ line, prefixWidth, indent, delta: indent - top })
    stack.push(indent)
  } else {
    while (stack.length > 1 && A.getUnsafe(stack, stack.length - 1) > indent) stack.pop()
  }
  for (let columnIndex = 1; columnIndex < indents.length; columnIndex++) stack.push(A.getUnsafe(indents, columnIndex))
})

const indentIncreases = (content: ReadonlyArray<ContentLine>): ReadonlyArray<IndentIncrease> => {
  const stack: Array<number> = [0]
  const increases: Array<IndentIncrease> = []
  for (const entry of content) applyLineIndents(stack, increases, entry)
  return increases
}

type KeySeqPair = { readonly curr: ContentLine; readonly indented: boolean }

const keySeqPairs: {
  (ctx: LintContext, content: ReadonlyArray<ContentLine>, unit: number): ReadonlyArray<KeySeqPair>
  (content: ReadonlyArray<ContentLine>, unit: number): (ctx: LintContext) => ReadonlyArray<KeySeqPair>
} = dual(3, (ctx: LintContext, content: ReadonlyArray<ContentLine>, unit: number): ReadonlyArray<KeySeqPair> => {
  const pairedContent = A.filter(content, (line) => !line.propertiesOnly)
  const pairs: Array<KeySeqPair> = []
  for (let i = 1; i < pairedContent.length; i++) {
    const prev = A.getUnsafe(pairedContent, i - 1)
    const curr = A.getUnsafe(pairedContent, i)
    if (!isKeyThenSeqEntry(ctx, prev, curr, unit)) continue
    pairs.push({ curr, indented: curr.indent > A.getUnsafe(prev.indents, prev.indents.length - 1) })
  }
  return pairs
})

const isKeyThenSeqEntry: {
  (ctx: LintContext, prev: ContentLine, curr: ContentLine, unit: number): boolean
  (prev: ContentLine, curr: ContentLine, unit: number): (ctx: LintContext) => boolean
} = dual(4, (ctx: LintContext, prev: ContentLine, curr: ContentLine, unit: number): boolean => {
  if (curr.firstChar !== "-") return false
  const lexedAsSeqEntryNotDashScalar = YamlTokenKind.is.BlockSeqEntry(
    coveringToken(ctx.tokens, curr.line.offset + curr.prefixWidth + curr.indent)?.kind
  )
  if (!lexedAsSeqEntryNotDashScalar) return false
  if (!prev.opensKey) return false
  const keyIndent = A.getUnsafe(prev.indents, prev.indents.length - 1)
  return curr.indent === keyIndent || curr.indent === keyIndent + unit
})

const readSpacesOption = (options: unknown): number | "consistent" =>
  P.hasProperty(options, "spaces") && S.is(indentationOptions.fields.spaces.schema)(options.spaces)
    ? options.spaces
    : "consistent"

const readSequencesOption = (options: unknown): boolean | "consistent" =>
  P.hasProperty(options, "indentSequences") &&
  S.is(indentationOptions.fields.indentSequences.schema)(options.indentSequences)
    ? options.indentSequences
    : "consistent"

/** The indent unit: the configured spaces, else the first increase's width, else 0 when nothing is indented. */
const indentUnit: {
  (spaces: number | "consistent"): (increases: ReadonlyArray<IndentIncrease>) => number
  (increases: ReadonlyArray<IndentIncrease>, spaces: number | "consistent"): number
} = dual(2, (increases: ReadonlyArray<IndentIncrease>, spaces: number | "consistent"): number =>
  P.isNumber(spaces) ? spaces : O.match(A.head(increases), { onNone: () => 0, onSome: (first) => first.delta })
)

const unitFindings: {
  (
    increases: ReadonlyArray<IndentIncrease>,
    configured: number | undefined
  ): { readonly unit: number | undefined; readonly out: ReadonlyArray<YamlLintDiagnostic> }
  (configured: number | undefined): (increases: ReadonlyArray<IndentIncrease>) => {
    readonly unit: number | undefined
    readonly out: ReadonlyArray<YamlLintDiagnostic>
  }
} = dual(
  2,
  (
    increases: ReadonlyArray<IndentIncrease>,
    configured: number | undefined
  ): { readonly unit: number | undefined; readonly out: ReadonlyArray<YamlLintDiagnostic> } => {
    let unit = configured
    const out: Array<YamlLintDiagnostic> = []
    for (const { line, prefixWidth, indent, delta } of increases) {
      if (P.isUndefined(unit)) {
        unit = delta
        continue
      }
      if (delta === unit) continue
      out.push(
        YamlLintDiagnostic.make({
          rule: "indentation",
          severity: "error",
          message: `Indent of ${delta} spaces, expected ${unit}`,
          offset: line.offset + prefixWidth,
          length: indent,
          line: line.number,
          character: prefixWidth
        })
      )
    }
    return { unit, out }
  }
)

const sequenceFindings: {
  (pairs: ReadonlyArray<KeySeqPair>, seqOpt: boolean | "consistent"): Array<YamlLintDiagnostic>
  (seqOpt: boolean | "consistent"): (pairs: ReadonlyArray<KeySeqPair>) => Array<YamlLintDiagnostic>
} = dual(2, (pairs: ReadonlyArray<KeySeqPair>, seqOpt: boolean | "consistent"): Array<YamlLintDiagnostic> => {
  let seqIndented = P.isBoolean(seqOpt) ? seqOpt : undefined
  const out: Array<YamlLintDiagnostic> = []
  for (const { curr, indented } of pairs) {
    if (P.isUndefined(seqIndented)) {
      seqIndented = indented
      continue
    }
    if (indented === seqIndented) continue
    out.push(
      YamlLintDiagnostic.make({
        rule: "indentation",
        severity: "error",
        message: seqIndented
          ? "Sequence under a mapping key should be indented"
          : "Sequence under a mapping key should not be indented",
        offset: curr.line.offset + curr.prefixWidth,
        length: curr.indent,
        line: curr.line.number,
        character: curr.prefixWidth
      })
    )
  }
  return out
})

/**
 * Check block-structure indentation style.
 *
 * **Details**
 *
 * The rule checks the indentation unit and sequence placement under mapping
 * keys. In consistent mode, the first observed increase determines the unit
 * and the first key-to-sequence pair determines sequence placement. Scalar
 * continuations and flow collections are skipped. Inference votes on the same
 * content lines used by the check.
 *
 * **Gotchas**
 *
 * Structural legality belongs to the parser. This rule reports style drift
 * and offers no fix: reindenting is formatting.
 *
 * **Example** (Find an indentation-unit mismatch)
 *
 * ```ts
 * import { indentation } from "./indentation.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({
 *   rules: { "indentation": { spaces: 2 } },
 * });
 * const diagnostics = YamlLint.run("parent:\n    child: value\n", [indentation], config);
 * diagnostics.length // => 1
 * ```
 *
 * @category constants
 */
export const indentation = YamlRule.make({
  id: "indentation",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const content = contentLines(ctx)
    const spaces = readSpacesOption(options)
    const increases = indentIncreases(content)
    const units = unitFindings(increases, P.isNumber(spaces) ? spaces : undefined)
    const sequences = sequenceFindings(
      keySeqPairs(ctx, content, indentUnit(increases, spaces)),
      readSequencesOption(options)
    )
    return A.appendAll(units.out, sequences)
  }),
  infer: (ctx) => {
    const content = contentLines(ctx)
    const increases = indentIncreases(content)
    const spacesVotes = A.map(increases, ({ line, prefixWidth, indent, delta }) =>
      StyleVote.make({
        dimension: "spaces",
        value: delta,
        offset: line.offset + prefixWidth,
        length: indent,
        line: line.number,
        character: prefixWidth
      })
    )
    const unit = indentUnit(increases, "consistent")
    const sequenceVotes = A.map(keySeqPairs(ctx, content, unit), ({ curr, indented }) =>
      StyleVote.make({
        dimension: "indentSequences",
        value: indented,
        offset: curr.line.offset + curr.prefixWidth,
        length: curr.indent,
        line: curr.line.number,
        character: curr.prefixWidth
      })
    )
    return A.appendAll(spacesVotes, sequenceVotes)
  }
})
