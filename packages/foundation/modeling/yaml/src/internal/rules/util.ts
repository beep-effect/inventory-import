/**
 * The helpers the lint rules share: option schemas, scalar roles and line reading. A helper reads the lint context and never changes it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { LintLine } from "../../YamlLintRule.schema.ts"
import type { YamlNode, YamlScalar } from "../../YamlNode.ts"
import { YamlScalar as Scalar, YamlMap, YamlSeq } from "../../YamlNode.ts"
import type { YamlToken } from "../../YamlToken.ts"
import { $I } from "../identity.ts"
import { YamlTokenKind } from "../token.ts"

const isScalar = S.is(Scalar)
const isMap = S.is(YamlMap)
const isSeq = S.is(YamlSeq)

/**
 * A finite integral rule option greater than or equal to zero.
 *
 * **Details**
 *
 * Validates non-negative integer options used by numeric lint rules.
 *
 * A non-negative integer is the shape every numeric rule option takes.
 * Rejects NaN, negatives and fractions with a message naming the constraint;
 * the config layer's wrapper names the rule and the field.
 *
 * **Example** (Validate a zero-valued rule option)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { nonNegativeIntegerOption } from "./util.ts"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(nonNegativeIntegerOption)(0).pipe(Effect.runPromise) // => 0
 * S.is(nonNegativeIntegerOption)(-1) // => false
 * ```
 *
 * @see {@link nonNegativeIntegerOption.Encoded} for the non negative integer option supplied as a number
 * @category models
 */
export const nonNegativeIntegerOption = S.Number.pipe(
  S.check(
    S.makeFilter(
      (n) => (Number.isInteger(n) && n >= 0 ? undefined : "Expected a non-negative integer"),
      {
        description: "An integral number greater than or equal to zero, including integers outside the safe range."
      },
      true
    ),
    S.isFinite()
  ),
  $I.annotate("NonNegativeIntegerOption", {
    description: "A finite integral rule option greater than or equal to zero."
  })
)

export type nonNegativeIntegerOption = typeof nonNegativeIntegerOption.Type

export declare namespace nonNegativeIntegerOption {
  /**
   * `nonNegativeIntegerOption` as it is encoded.
   *
   * @see {@link nonNegativeIntegerOption} for the schema that checks the non negative integer option supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A finite integral rule option greater than or equal to one.
 *
 * **Details**
 *
 * Validates positive integer options that preserve separation after YAML indicators.
 *
 * **Gotchas**
 *
 * A positive integer is required for the `maxSpacesAfter` options, where `0` would make
 * the fix delete the separation space after an indicator and fuse it with its
 * content (`- item` → `-item`, `a: val` → `a:val` — different tokens, not a
 * spacing change).
 *
 * **Example** (Require at least one separation space)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { positiveIntegerOption } from "./util.ts"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(positiveIntegerOption)(1).pipe(Effect.runPromise) // => 1
 * S.is(positiveIntegerOption)(0) // => false
 * ```
 *
 * @see {@link positiveIntegerOption.Encoded} for the positive integer option supplied as a number
 * @category models
 */
export const positiveIntegerOption = S.Number.pipe(
  S.check(
    S.makeFilter(
      (n) => (Number.isInteger(n) && n >= 1 ? undefined : "Expected an integer greater than or equal to 1"),
      {
        description: "An integral number greater than or equal to one, including integers outside the safe range."
      },
      true
    ),
    S.isFinite()
  ),
  $I.annotate("PositiveIntegerOption", {
    description: "A finite integral rule option greater than or equal to one."
  })
)

export type positiveIntegerOption = typeof positiveIntegerOption.Type

export declare namespace positiveIntegerOption {
  /**
   * `positiveIntegerOption` as it is encoded.
   *
   * @see {@link positiveIntegerOption} for the schema that checks the positive integer option supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * The structural role of a scalar in its parent mapping, sequence or document.
 *
 * **Details**
 *
 * Identifies where a scalar sits in its parent construct.
 *
 * **Example** (Decode a mapping-key role)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { ScalarRole } from "./util.ts"
 * import * as S from "effect/Schema"
 *
 * await S.decodeEffect(ScalarRole)("Key").pipe(Effect.runPromise) // => "Key"
 * ```
 *
 * @see {@link ScalarRole.Encoded} for the input alternatives including `"Value"` and `"Key"`
 * @category models
 */
export const ScalarRole = LiteralKit(["Key", "Value", "Item", "Root"]).pipe(
  $I.annotate("ScalarRole", {
    description: "The structural role of a scalar in its parent mapping, sequence or document."
  })
)

export type ScalarRole = typeof ScalarRole.Type

export declare namespace ScalarRole {
  /**
   * `ScalarRole` as it is encoded.
   *
   * @see {@link ScalarRole} for the schema that distinguishes the cases including `"Value"` and `"Key"`
   * @category models
   */
  export type Encoded = "Value" | "Key" | "Item" | "Root"
}

/**
 * Walks every scalar node depth-first and supplies its structural role to the visitor.
 *
 * **Details**
 *
 * Mapping keys and values receive their respective roles; sequence elements receive
 * the `item` role. A scalar at the starting node receives the supplied role.
 * Null nodes and aliases are skipped. With `excludeMappingKeys`, entire mapping-key
 * subtrees are skipped while visited scalars retain their immediate-parent roles.
 *
 * **Example** (Visit a root scalar)
 *
 * ```ts
 * import { walkScalars } from "./util.ts"
 * import { YamlScalar } from "@beep/yaml/YamlNode"
 *
 * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * let visitedRole = ""
 * walkScalars(node, "Root", (_scalar, role) => { visitedRole = role })
 * visitedRole // => "Root"
 * ```
 *
 * @category programs
 */
export const walkScalars: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Visit a root scalar in a pipe)
   *
   * ```ts
   * import { walkScalars } from "./util.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   * import { pipe } from "effect/Function"
   *
   * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * let visitedRole = ""
   * pipe(node, walkScalars("Root", (_scalar, role) => { visitedRole = role }, undefined))
   * visitedRole // => "Root"
   * ```
   */
  (
    role: ScalarRole,
    visit: (scalar: YamlScalar, role: ScalarRole) => void,
    excludeMappingKeys?: boolean
  ): (node: YamlNode | null) => void
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Visit a root scalar)
   *
   * ```ts
   * import { walkScalars } from "./util.ts"
   * import { YamlScalar } from "@beep/yaml/YamlNode"
   *
   * const node = YamlScalar.make({ value: "hello", style: "plain", offset: 0, length: 5 })
   * let visitedRole = ""
   * walkScalars(node, "Root", (_scalar, role) => { visitedRole = role }, undefined)
   * visitedRole // => "Root"
   * ```
   */
  (
    node: YamlNode | null,
    role: ScalarRole,
    visit: (scalar: YamlScalar, role: ScalarRole) => void,
    excludeMappingKeys?: boolean
  ): void
} = dual(
  (args) => !P.isString(args[0]),
  (
    node: YamlNode | null,
    role: ScalarRole,
    visit: (scalar: YamlScalar, role: ScalarRole) => void,
    excludeMappingKeys?: boolean
  ): void => {
    if (P.isNull(node) || (excludeMappingKeys === true && role === "Key")) return
    if (isScalar(node)) {
      visit(node, role)
      return
    }
    walkScalarChildren(node, visit, excludeMappingKeys === true)
  }
)

const walkScalarChildren: {
  (visit: (scalar: YamlScalar, role: ScalarRole) => void, excludeMappingKeys: boolean): (node: YamlNode) => void
  (node: YamlNode, visit: (scalar: YamlScalar, role: ScalarRole) => void, excludeMappingKeys: boolean): void
} = dual(
  3,
  (node: YamlNode, visit: (scalar: YamlScalar, role: ScalarRole) => void, excludeMappingKeys: boolean): void => {
    if (isMap(node)) {
      for (const pair of node.items) {
        walkScalars(pair.key, "Key", visit, excludeMappingKeys)
        walkScalars(pair.value, "Value", visit, excludeMappingKeys)
      }
      return
    }
    if (isSeq(node)) {
      for (const item of node.items) walkScalars(item, "Item", visit, excludeMappingKeys)
    }
  }
)

/**
 * Detects when the first content of a line continues a scalar token that began on an earlier line.
 *
 * **Details**
 *
 * This includes block-scalar bodies and multi-line plain/quoted scalars.
 * The indentation rule skips such lines: their layout is the value's,
 * not block structure's.
 *
 * **Example** (Recognize a multi-line scalar continuation)
 *
 * ```ts
 * import { isScalarContinuationLine } from "./util.ts"
 * import { YamlToken } from "@beep/yaml/YamlToken"
 *
 * const token = YamlToken.make({
 *   kind: "Scalar", text: '"a\nb"', offset: 0, length: 5, line: 0, character: 0
 * })
 * isScalarContinuationLine([token], 3, 3) // => true
 * isScalarContinuationLine([token], 0, 0) // => false
 * ```
 *
 * @category predicates
 */
export const isScalarContinuationLine: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Recognize a multi-line scalar continuation in a pipe)
   *
   * ```ts
   * import { isScalarContinuationLine } from "./util.ts"
   * import { YamlToken } from "@beep/yaml/YamlToken"
   * import { pipe } from "effect/Function"
   *
   * const token = YamlToken.make({
   *   kind: "Scalar", text: '"a\nb"', offset: 0, length: 5, line: 0, character: 0
   * })
   * pipe([token], isScalarContinuationLine(3, 3)) // => true
   * isScalarContinuationLine([token], 0, 0) // => false
   * ```
   */
  (lineOffset: number, probeOffset: number): (tokens: ReadonlyArray<YamlToken>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Recognize a multi-line scalar continuation)
   *
   * ```ts
   * import { isScalarContinuationLine } from "./util.ts"
   * import { YamlToken } from "@beep/yaml/YamlToken"
   *
   * const token = YamlToken.make({
   *   kind: "Scalar", text: '"a\nb"', offset: 0, length: 5, line: 0, character: 0
   * })
   * isScalarContinuationLine([token], 3, 3) // => true
   * isScalarContinuationLine([token], 0, 0) // => false
   * ```
   */
  (tokens: ReadonlyArray<YamlToken>, lineOffset: number, probeOffset: number): boolean
} = dual(3, (tokens: ReadonlyArray<YamlToken>, lineOffset: number, probeOffset: number): boolean => {
  const token = coveringToken(tokens, probeOffset)
  return P.isNotUndefined(token) && YamlTokenKind.is.Scalar(token.kind) && token.offset < lineOffset
})

/**
 * Finds the token whose span covers an offset, when one does.
 *
 * **Details**
 *
 * Binary search requires tokens ordered by offset. A span includes its start and
 * excludes its end; uncovered offsets return `undefined`.
 *
 * **Example** (Find a token within its half-open span)
 *
 * ```ts
 * import { coveringToken } from "./util.ts"
 * import { YamlToken } from "@beep/yaml/YamlToken"
 *
 * const token = YamlToken.make({
 *   kind: "Scalar", text: "hello", offset: 0, length: 5, line: 0, character: 0
 * })
 * coveringToken([token], 2)?.text // => "hello"
 * coveringToken([token], 5) // => undefined
 * ```
 *
 * @category getters
 */
export const coveringToken: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Find a token within its half-open span in a pipe)
   *
   * ```ts
   * import { coveringToken } from "./util.ts"
   * import { YamlToken } from "@beep/yaml/YamlToken"
   * import { pipe } from "effect/Function"
   *
   * const token = YamlToken.make({
   *   kind: "Scalar", text: "hello", offset: 0, length: 5, line: 0, character: 0
   * })
   * pipe([token], coveringToken(2))?.text // => "hello"
   * coveringToken([token], 5) // => undefined
   * ```
   */
  (offset: number): (tokens: ReadonlyArray<YamlToken>) => YamlToken | undefined
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Find a token within its half-open span)
   *
   * ```ts
   * import { coveringToken } from "./util.ts"
   * import { YamlToken } from "@beep/yaml/YamlToken"
   *
   * const token = YamlToken.make({
   *   kind: "Scalar", text: "hello", offset: 0, length: 5, line: 0, character: 0
   * })
   * coveringToken([token], 2)?.text // => "hello"
   * coveringToken([token], 5) // => undefined
   * ```
   */
  (tokens: ReadonlyArray<YamlToken>, offset: number): YamlToken | undefined
} = dual(2, (tokens: ReadonlyArray<YamlToken>, offset: number): YamlToken | undefined => {
  let lo = 0
  let hi = tokens.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const token = A.getUnsafe(tokens, mid)
    if (offset < token.offset) {
      hi = mid - 1
    } else if (offset >= token.offset + token.length) {
      lo = mid + 1
    } else {
      return token
    }
  }
  return undefined
})

/**
 * Detects when an offset falls inside a scalar token's span.
 *
 * **Gotchas**
 *
 * Layout rules use this to stay off scalar CONTENT — trailing whitespace or blank lines
 * inside a block scalar are part of the parsed value, and a lint layer that
 * edits content under the banner of layout is corrupting, not fixing.
 *
 * **Example** (Protect scalar content from layout edits)
 *
 * ```ts
 * import { insideScalarSpan } from "./util.ts"
 * import { YamlToken } from "@beep/yaml/YamlToken"
 *
 * const token = YamlToken.make({
 *   kind: "Scalar", text: "hello", offset: 0, length: 5, line: 0, character: 0
 * })
 * insideScalarSpan([token], 2) // => true
 * insideScalarSpan([token], 5) // => false
 * ```
 *
 * @category predicates
 */
export const insideScalarSpan: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Protect scalar content from layout edits in a pipe)
   *
   * ```ts
   * import { insideScalarSpan } from "./util.ts"
   * import { YamlToken } from "@beep/yaml/YamlToken"
   * import { pipe } from "effect/Function"
   *
   * const token = YamlToken.make({
   *   kind: "Scalar", text: "hello", offset: 0, length: 5, line: 0, character: 0
   * })
   * pipe([token], insideScalarSpan(2)) // => true
   * insideScalarSpan([token], 5) // => false
   * ```
   */
  (offset: number): (tokens: ReadonlyArray<YamlToken>) => boolean
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Protect scalar content from layout edits)
   *
   * ```ts
   * import { insideScalarSpan } from "./util.ts"
   * import { YamlToken } from "@beep/yaml/YamlToken"
   *
   * const token = YamlToken.make({
   *   kind: "Scalar", text: "hello", offset: 0, length: 5, line: 0, character: 0
   * })
   * insideScalarSpan([token], 2) // => true
   * insideScalarSpan([token], 5) // => false
   * ```
   */
  (tokens: ReadonlyArray<YamlToken>, offset: number): boolean
} = dual(2, (tokens: ReadonlyArray<YamlToken>, offset: number): boolean =>
  YamlTokenKind.is.Scalar(coveringToken(tokens, offset)?.kind)
)

/**
 * Locates the line containing an offset and the character index within it.
 *
 * **Details**
 *
 * Uses a binary search over the ordered `LintLine` array (lines are ordered by
 * `offset`, the same invariant {@link coveringToken} rests on for tokens).
 * Returns line zero and character zero when no line starts at or before the offset.
 *
 * **Example** (Locate a character on the second line)
 *
 * ```ts
 * import { positionAt } from "./util.ts"
 * import { LintLine } from "@beep/yaml/YamlLintRule"
 *
 * const lines = [
 *   LintLine.make({ text: "a", offset: 0, number: 0 }),
 *   LintLine.make({ text: "hello", offset: 2, number: 1 })
 * ]
 * const position = positionAt(lines, 4)
 * position.line // => 1
 * position.character // => 2
 * ```
 *
 * @category getters
 */
export const positionAt: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Locate a character on the second line in a pipe)
   *
   * ```ts
   * import { positionAt } from "./util.ts"
   * import { LintLine } from "@beep/yaml/YamlLintRule"
   * import { pipe } from "effect/Function"
   *
   * const lines = [
   *   LintLine.make({ text: "a", offset: 0, number: 0 }),
   *   LintLine.make({ text: "hello", offset: 2, number: 1 })
   * ]
   * const position = pipe(lines, positionAt(4))
   * position.line // => 1
   * position.character // => 2
   * ```
   */
  (offset: number): (lines: ReadonlyArray<LintLine>) => { readonly line: number; readonly character: number }
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Locate a character on the second line)
   *
   * ```ts
   * import { positionAt } from "./util.ts"
   * import { LintLine } from "@beep/yaml/YamlLintRule"
   *
   * const lines = [
   *   LintLine.make({ text: "a", offset: 0, number: 0 }),
   *   LintLine.make({ text: "hello", offset: 2, number: 1 })
   * ]
   * const position = positionAt(lines, 4)
   * position.line // => 1
   * position.character // => 2
   * ```
   */
  (lines: ReadonlyArray<LintLine>, offset: number): { readonly line: number; readonly character: number }
} = dual(2, (lines: ReadonlyArray<LintLine>, offset: number): { readonly line: number; readonly character: number } => {
  let lo = 0
  let hi = lines.length - 1
  let found: LintLine | undefined
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const line = A.getUnsafe(lines, mid)
    if (line.offset <= offset) {
      found = line
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return P.isUndefined(found) ? { line: 0, character: 0 } : { line: found.number, character: offset - found.offset }
})
