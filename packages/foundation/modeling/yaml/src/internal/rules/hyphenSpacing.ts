/**
 * The `hyphen-spacing` lint rule: the spaces after a sequence entry's `-`. A fix keeps at least one space after the indicator, so `- item` never becomes `-item`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { YamlEdit } from "../../YamlEdit.schema.ts"
import type { LintContext } from "../../YamlLintRule.schema.ts"
import { YamlLintDiagnostic, YamlLintSeverity, YamlRule } from "../../YamlLintRule.schema.ts"
import type { YamlToken } from "../../YamlToken.ts"
import { $I } from "../identity.ts"
import { YamlTokenKind } from "../token.ts"
import { positiveIntegerOption } from "./util.ts"

/**
 * Options for `hyphen-spacing`: `maxSpacesAfter` (default 1) after the `-`. At least one separation space must
 * follow the indicator — `0` would make the fix emit `-item`, a plain scalar, not a sequence entry.
 *
 * **Details**
 *
 * Limit spaces after the block-sequence hyphen indicator.
 *
 * Options for `hyphen-spacing`: `maxSpacesAfter` (default 1) after the `-`.
 *
 * **Gotchas**
 *
 * At least one separation space must follow the indicator — `0` would make
 * the fix emit `-item`, a plain scalar, not a sequence entry.
 *
 * **Example** (Decode hyphen-spacing options)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema";
 * import { hyphenSpacingOptions } from "./hyphenSpacing.ts";
 *
 * const options = await S.decodeEffect(hyphenSpacingOptions)({ maxSpacesAfter: 1 }).pipe(Effect.runPromise);
 * options.maxSpacesAfter // => 1
 * ```
 *
 * @see {@link hyphenSpacingOptions.Encoded} for the `severity` and `maxSpacesAfter` fields
 * @category models
 */
export class hyphenSpacingOptions extends S.Opaque<hyphenSpacingOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    severity: S.optionalKey(YamlLintSeverity).pipe(
      S.annotateKey({
        description: "Reporting level for sequence-entry spacing findings, defaulting to `error`"
      })
    ),
    maxSpacesAfter: S.optionalKey(positiveIntegerOption).pipe(
      S.annotateKey({
        description:
          "Maximum spaces between a block-sequence `-` and its same-line item, at least 1 and defaulting to 1"
      })
    )
  }).pipe(
    $I.annotate("HyphenSpacingOptions", {
      description:
        "Options for `hyphen-spacing`: `maxSpacesAfter` (default 1) after the `-`. At least one separation space must follow the indicator — `0` would make the fix emit `-item`, a plain scalar, not a sequence entry."
    })
  )
) {}

export declare namespace hyphenSpacingOptions {
  /**
   * `hyphenSpacingOptions` as it is encoded.
   *
   * @see {@link hyphenSpacingOptions} for the schema that checks the `severity` and `maxSpacesAfter` fields
   * @category models
   */
  export interface Encoded {
    readonly severity?: "error" | "warning"
    readonly maxSpacesAfter?: number
  }
}

const blockHeaderWithExplicitIndentIndicator = /^[|>](?:[1-9][+-]?|[+-][1-9])(?:[ \t\r\n]|$)/

const isFlowStart = (kind: YamlToken["kind"]): boolean => kind === "FlowMapStart" || kind === "FlowSeqStart"

const isFlowEnd = (kind: YamlToken["kind"]): boolean => kind === "FlowMapEnd" || kind === "FlowSeqEnd"

const isBlockIndicator = (kind: YamlToken["kind"]): boolean =>
  kind === "BlockSeqEntry" || kind === "BlockMapKey" || kind === "BlockMapValue"

const isTransparentToken = (kind: YamlToken["kind"]): boolean =>
  kind === "Whitespace" || kind === "Tag" || kind === "Anchor"

const isLayoutToken = (kind: YamlToken["kind"]): boolean =>
  kind === "Whitespace" || kind === "Newline" || kind === "Comment"

type SameLineStructureByTokenIndex = {
  readonly compactEntries: MutableHashSet.MutableHashSet<number>
  readonly explicitScalarParents: MutableHashSet.MutableHashSet<number>
}

type ForwardScanResetPerLine = {
  readonly line: MutableRef.MutableRef<number>
  readonly flowDepth: MutableRef.MutableRef<number>
  readonly previousContentIndex: MutableRef.MutableRef<number>
}

const hasExplicitScalarChild: {
  (tokens: ReadonlyArray<YamlToken>, token: YamlToken, previousContentIndex: number): boolean
  (token: YamlToken, previousContentIndex: number): (tokens: ReadonlyArray<YamlToken>) => boolean
} = dual(
  3,
  (tokens: ReadonlyArray<YamlToken>, token: YamlToken, previousContentIndex: number): boolean =>
    YamlTokenKind.is.Scalar(token.kind) &&
    previousContentIndex >= 0 &&
    YamlTokenKind.is.BlockSeqEntry(A.getUnsafe(tokens, previousContentIndex).kind) &&
    O.isSome(Str.match(blockHeaderWithExplicitIndentIndicator)(token.text))
)

const markCompactEntry: {
  (scan: ForwardScanResetPerLine, structure: SameLineStructureByTokenIndex, token: YamlToken, index: number): void
  (structure: SameLineStructureByTokenIndex, token: YamlToken, index: number): (scan: ForwardScanResetPerLine) => void
} = dual(
  4,
  (scan: ForwardScanResetPerLine, structure: SameLineStructureByTokenIndex, token: YamlToken, index: number): void => {
    if (isFlowStart(token.kind)) {
      MutableRef.increment(scan.flowDepth)
    } else if (isFlowEnd(token.kind)) {
      MutableRef.decrement(scan.flowDepth)
    } else if (MutableRef.get(scan.flowDepth) === 0 && isBlockIndicator(token.kind)) {
      MutableHashSet.add(structure.compactEntries, index)
    }
  }
)

const stepForward: {
  (
    tokens: ReadonlyArray<YamlToken>,
    scan: ForwardScanResetPerLine,
    structure: SameLineStructureByTokenIndex,
    index: number
  ): void
  (
    scan: ForwardScanResetPerLine,
    structure: SameLineStructureByTokenIndex,
    index: number
  ): (tokens: ReadonlyArray<YamlToken>) => void
} = dual(
  4,
  (
    tokens: ReadonlyArray<YamlToken>,
    scan: ForwardScanResetPerLine,
    structure: SameLineStructureByTokenIndex,
    index: number
  ): void => {
    const token = A.getUnsafe(tokens, index)
    if (token.line !== MutableRef.get(scan.line)) {
      MutableRef.set(scan.line, token.line)
      MutableRef.set(scan.flowDepth, 0)
      MutableRef.set(scan.previousContentIndex, -1)
    }
    if (isTransparentToken(token.kind)) return
    if (hasExplicitScalarChild(tokens, token, MutableRef.get(scan.previousContentIndex)))
      MutableHashSet.add(structure.explicitScalarParents, MutableRef.get(scan.previousContentIndex))
    markCompactEntry(scan, structure, token, index)
    MutableRef.set(scan.previousContentIndex, index)
  }
)

const indexSameLineStructureByTokenIndex = (tokens: ReadonlyArray<YamlToken>): SameLineStructureByTokenIndex => {
  const structure: SameLineStructureByTokenIndex = {
    compactEntries: MutableHashSet.empty(),
    explicitScalarParents: MutableHashSet.empty()
  }
  const scan: ForwardScanResetPerLine = {
    line: MutableRef.make(-1),
    flowDepth: MutableRef.make(0),
    previousContentIndex: MutableRef.make(-1)
  }
  for (let index = 0; index < tokens.length; index++) stepForward(tokens, scan, structure, index)
  return structure
}

type BackwardSuffixSummary = {
  readonly line: MutableRef.MutableRef<number>
  readonly nextContentCharacter: MutableRef.MutableRef<number>
  readonly nextLineCharacter: MutableRef.MutableRef<number>
  readonly compact: MutableRef.MutableRef<boolean>
  readonly movesScalarParent: MutableRef.MutableRef<boolean>
}

const stepBackward: {
  (scan: BackwardSuffixSummary, structure: SameLineStructureByTokenIndex, token: YamlToken, index: number): boolean
  (structure: SameLineStructureByTokenIndex, token: YamlToken, index: number): (scan: BackwardSuffixSummary) => boolean
} = dual(
  4,
  (scan: BackwardSuffixSummary, structure: SameLineStructureByTokenIndex, token: YamlToken, index: number): boolean => {
    if (token.line !== MutableRef.get(scan.line)) {
      MutableRef.set(scan.line, token.line)
      MutableRef.set(scan.nextLineCharacter, MutableRef.get(scan.nextContentCharacter))
      MutableRef.set(scan.compact, false)
      MutableRef.set(scan.movesScalarParent, false)
    }
    const hyphenWouldRelocateCollection =
      MutableRef.get(scan.movesScalarParent) ||
      (MutableRef.get(scan.compact) && MutableRef.get(scan.nextLineCharacter) > token.character)
    MutableRef.set(scan.compact, MutableRef.get(scan.compact) || MutableHashSet.has(structure.compactEntries, index))
    MutableRef.set(
      scan.movesScalarParent,
      MutableRef.get(scan.movesScalarParent) || MutableHashSet.has(structure.explicitScalarParents, index)
    )
    if (!isLayoutToken(token.kind)) MutableRef.set(scan.nextContentCharacter, token.character)
    return hyphenWouldRelocateCollection
  }
)

const relocationSuffixSummary: {
  (tokens: ReadonlyArray<YamlToken>, structure: SameLineStructureByTokenIndex): ReadonlyArray<boolean>
  (structure: SameLineStructureByTokenIndex): (tokens: ReadonlyArray<YamlToken>) => ReadonlyArray<boolean>
} = dual(2, (tokens: ReadonlyArray<YamlToken>, structure: SameLineStructureByTokenIndex): ReadonlyArray<boolean> => {
  const relocatesCollections = A.makeBy(tokens.length, () => false)
  const scan: BackwardSuffixSummary = {
    line: MutableRef.make(-1),
    nextContentCharacter: MutableRef.make(-1),
    nextLineCharacter: MutableRef.make(-1),
    compact: MutableRef.make(false),
    movesScalarParent: MutableRef.make(false)
  }
  for (let index = tokens.length - 1; index >= 0; index--) {
    relocatesCollections[index] = stepBackward(scan, structure, A.getUnsafe(tokens, index), index)
  }
  return relocatesCollections
})

const spacesFrom: {
  (text: string, from: number): number
  (from: number): (text: string) => number
} = dual(2, (text: string, from: number): number => {
  let j = from
  while (j < text.length && text[j] === " ") j++
  return j - from
})

const hyphenFinding: {
  (text: string, token: YamlToken, maxAfter: number, relocatesCollection: boolean): YamlLintDiagnostic | undefined
  (token: YamlToken, maxAfter: number, relocatesCollection: boolean): (text: string) => YamlLintDiagnostic | undefined
} = dual(
  4,
  (text: string, token: YamlToken, maxAfter: number, relocatesCollection: boolean): YamlLintDiagnostic | undefined => {
    const start = token.offset + token.length
    const after = spacesFrom(text, start)
    const next = text[start + after]
    if (P.isUndefined(next) || next === "\n" || next === "\r" || next === "#") return undefined
    if (after <= maxAfter) return undefined
    return YamlLintDiagnostic.make({
      rule: "hyphen-spacing",
      severity: "error",
      message: `Too many spaces after "-" (${after} > ${maxAfter})`,
      offset: start,
      length: after,
      line: token.line,
      character: token.character + token.length,
      ...(relocatesCollection
        ? {}
        : {
            fix: YamlEdit.make({
              offset: start,
              length: after - maxAfter,
              content: ""
            })
          })
    })
  }
)

/**
 * Check spacing after the block-sequence `-` indicator.
 *
 * **Details**
 *
 * Spaces before the hyphen belong to indentation; comments after it belong
 * to comment spacing. Excess spaces can be deleted while preserving at least
 * one separation space. A finding has no fix when moving a compact block
 * collection would change the indentation of its continuation entries.
 *
 * **Example** (Find excess sequence-entry spacing)
 *
 * ```ts
 * import { hyphenSpacing } from "./hyphenSpacing.ts";
 * import { YamlLint, YamlLintConfig } from "@beep/yaml/YamlLint";
 *
 * const config = YamlLintConfig.make({
 *   rules: { "hyphen-spacing": { maxSpacesAfter: 1 } },
 * });
 * const diagnostics = YamlLint.run("-   item\n", [hyphenSpacing], config);
 * diagnostics.length // => 1
 * ```
 *
 * @category constants
 */
export const hyphenSpacing = YamlRule.make({
  id: "hyphen-spacing",
  check: dual(2, (ctx: LintContext, options: unknown): Iterable<YamlLintDiagnostic> => {
    const opts = P.isObject(options) ? options : {}
    const separationSafeMaxAfter = Math.max(1, P.isNumber(opts.maxSpacesAfter) ? opts.maxSpacesAfter : 1)
    const relocatesCollections = relocationSuffixSummary(ctx.tokens, indexSameLineStructureByTokenIndex(ctx.tokens))
    const out: Array<YamlLintDiagnostic> = []
    for (let tokenIndex = 0; tokenIndex < ctx.tokens.length; tokenIndex++) {
      const token = A.getUnsafe(ctx.tokens, tokenIndex)
      if (!YamlTokenKind.is.BlockSeqEntry(token.kind)) continue
      const finding = hyphenFinding(
        ctx.text,
        token,
        separationSafeMaxAfter,
        A.getUnsafe(relocatesCollections, tokenIndex)
      )
      if (P.isNotUndefined(finding)) out.push(finding)
    }
    return out
  })
})
