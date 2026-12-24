/**
 * Requotes scalar text for the formatter.
 *
 * **Details**
 *
 * https://github.com/beep-effect/beep-effect/blob/aeeca4c8146/packages/foundation/modeling/yaml/decisions/2026-11-26-shared-requote-modes.md
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { ScalarStyle } from "../YamlNode.ts"
import { $I } from "./identity.ts"
import { renderDoubleQuoted, renderSingleQuoted } from "./stringifier.ts"

/**
 * Structural scalar payload accepted without per-call decoding by quote conversion.
 *
 * **Details**
 *
 * The structural slice of a scalar node the re-quoting decision reads —
 * satisfied by a public `YamlScalar` without this module depending on the
 * class itself.
 *
 * **Example** (Describe a source scalar span)
 *
 * ```ts
 * import { RequoteScalarInput } from "./requote.ts"
 * const scalar = RequoteScalarInput.make({ value: "hello", style: "plain", offset: 0, length: 5 })
 * scalar.length // => 5
 * ```
 *
 * @see {@link RequoteScalarInput.Encoded} for fields such as `length` and `offset`
 * @category models
 */
export class RequoteScalarInput extends S.Opaque<RequoteScalarInput, { readonly brand: unique symbol }>()(
  S.Struct({
    value: S.Unknown.pipe(S.annotateKey({ description: "Parsed scalar value considered for quote conversion." })),
    style: ScalarStyle.pipe(S.annotateKey({ description: "Presentation style of the source scalar." })),
    tag: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Optional tag preventing quote conversion when present." })
    ),
    anchor: S.optionalKey(S.String).pipe(
      S.annotateKey({
        description: "Optional anchor preventing quote conversion when present."
      })
    ),
    offset: S.Finite.pipe(S.annotateKey({ description: "Start of the raw scalar span in UTF-16 code units." })),
    length: S.Finite.pipe(S.annotateKey({ description: "Length of the raw scalar span in UTF-16 code units." }))
  }).pipe(
    $I.annotate("RequoteScalarInput", {
      description: "Structural scalar payload accepted without per-call decoding by quote conversion."
    })
  )
) {}

export declare namespace RequoteScalarInput {
  /**
   * `RequoteScalarInput` as it is encoded.
   *
   * @see {@link RequoteScalarInput} for the schema that checks fields such as `length` and `offset`
   * @category models
   */
  export interface Encoded {
    readonly length: number
    readonly offset: number
    readonly value: unknown
    readonly style: ScalarStyle.Encoded
    readonly tag?: string
    readonly anchor?: string
  }
}

/**
 * Safety policies for byte-preserving or value-preserving quote conversion.
 *
 * **Details**
 *
 * Selects the safety policy for changing a scalar's quote style.
 *
 * See the decision `shared-requote-modes`: `"Conservative"` = lint-fix semantics, `"Escaping"` = format-path semantics.
 *
 * **Example** (Choose value-based quote escaping)
 *
 * ```ts
 * import type { RequoteMode } from "./requote.ts"
 * const mode: RequoteMode = "Escaping"
 * mode // => "Escaping"
 * ```
 *
 * @see {@link RequoteMode.Encoded} for the input alternatives `"Conservative"` and `"Escaping"`
 * @category models
 */
export const RequoteMode = LiteralKit(["Conservative", "Escaping"]).pipe(
  $I.annotate("RequoteMode", {
    description: "Safety policies for byte-preserving or value-preserving quote conversion."
  })
)

export type RequoteMode = typeof RequoteMode.Type

export declare namespace RequoteMode {
  /**
   * `RequoteMode` as it is encoded.
   *
   * @see {@link RequoteMode} for the schema that distinguishes the cases `"Conservative"` and `"Escaping"`
   * @category models
   */
  export type Encoded = "Conservative" | "Escaping"
}

function isSingleQuotable(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    if (c0DelOrC1ThatSingleQuotedStyleCannotSpell.test(Str.slice(i, i + 1)(value))) return false
  }
  return true
}

const c0DelOrC1ThatSingleQuotedStyleCannotSpell = /[\x00-\x1f\x7f-\x9f]/

/**
 * The replacement raw text that re-quotes `scalar` with `quote`, or
 * `None` when no value-preserving replacement exists under `mode`
 * (skipping is always correct; corrupting never is).
 *
 * **Example** (Convert a single-quoted scalar)
 *
 * ```ts
 * import { requoteScalarText } from "./requote.ts"
 * import * as O from "effect/Option"
 * import { RequoteScalarInput } from "./requote.ts"
 *
 * const scalar = RequoteScalarInput.make({ value: "hello", style: "single-quoted", offset: 0, length: 7 })
 * O.getOrUndefined(requoteScalarText("'hello'", scalar, '"', "Escaping")) // => "\"hello\""
 * ```
 *
 * @category formatting
 */
export const requoteScalarText: {
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Convert a single-quoted scalar in a pipe)
   *
   * ```ts
   * import { requoteScalarText } from "./requote.ts"
   * import * as O from "effect/Option"
   * import { RequoteScalarInput } from "./requote.ts"
   * import { pipe } from "effect/Function"
   *
   * const scalar = RequoteScalarInput.make({ value: "hello", style: "single-quoted", offset: 0, length: 7 })
   * O.getOrUndefined(pipe("'hello'", requoteScalarText(scalar, '"', "Escaping"))) // => "\"hello\""
   * ```
   */
  (
    scalar: S.Struct.Type<typeof RequoteScalarInput.fields>,
    quote: '"' | "'",
    mode: RequoteMode
  ): (text: string) => O.Option<string>
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Convert a single-quoted scalar)
   *
   * ```ts
   * import { requoteScalarText } from "./requote.ts"
   * import * as O from "effect/Option"
   * import { RequoteScalarInput } from "./requote.ts"
   *
   * const scalar = RequoteScalarInput.make({ value: "hello", style: "single-quoted", offset: 0, length: 7 })
   * O.getOrUndefined(requoteScalarText("'hello'", scalar, '"', "Escaping")) // => "\"hello\""
   * ```
   */
  (
    text: string,
    scalar: S.Struct.Type<typeof RequoteScalarInput.fields>,
    quote: '"' | "'",
    mode: RequoteMode
  ): O.Option<string>
} = dual(
  4,
  (
    text: string,
    scalar: S.Struct.Type<typeof RequoteScalarInput.fields>,
    quote: '"' | "'",
    mode: RequoteMode
  ): O.Option<string> => {
    if (!isRequoteCandidate(scalar)) return O.none()
    const raw = Str.slice(scalar.offset, scalar.offset + scalar.length)(text)
    const foldsOnLfOrBareCrBreak = Str.includes("\n")(raw) || Str.includes("\r")(raw)
    if (foldsOnLfOrBareCrBreak) return O.none()
    return mode === "Conservative"
      ? requoteConservative(raw, scalar.style, scalar.value, quote)
      : requoteEscaping(scalar.style, scalar.value, quote)
  }
)

type RequoteCandidate = S.Struct.Type<typeof RequoteScalarInput.fields> & { readonly value: string }

const isRequoteCandidate = (scalar: S.Struct.Type<typeof RequoteScalarInput.fields>): scalar is RequoteCandidate =>
  P.isUndefined(scalar.tag) && P.isUndefined(scalar.anchor) && P.isString(scalar.value)

const requoteConservative: {
  (raw: string, style: ScalarStyle, value: string, quote: '"' | "'"): O.Option<string>
  (style: ScalarStyle, value: string, quote: '"' | "'"): (raw: string) => O.Option<string>
} = dual(4, (raw: string, style: ScalarStyle, value: string, quote: '"' | "'"): O.Option<string> => {
  const inner = style === "plain" ? raw : Str.slice(1, -1)(raw)
  const rawInnerIsTheValueWithoutTargetQuote = inner === value && !Str.includes(quote)(inner)
  if (!rawInnerIsTheValueWithoutTargetQuote) return O.none()
  if (quote === '"' && Str.includes("\\")(inner)) return O.none()
  return O.some(`${quote}${inner}${quote}`)
})

const requoteEscaping: {
  (style: ScalarStyle, value: string, quote: '"' | "'"): O.Option<string>
  (value: string, quote: '"' | "'"): (style: ScalarStyle) => O.Option<string>
} = dual(3, (style: ScalarStyle, value: string, quote: '"' | "'"): O.Option<string> => {
  if (quote === '"') {
    return style === "single-quoted" ? O.some(renderDoubleQuoted(value, false)) : O.none()
  }
  return style === "double-quoted" && isSingleQuotable(value) ? O.some(renderSingleQuoted(value)) : O.none()
})
