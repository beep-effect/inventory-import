/**
 * The parse and stringify options, as schemas with their starting values. An option absent from the input takes the starting value its schema gives.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import * as O from "@beep/utils/Option"

import { CollectionStyle, QuoteCompat, QuoteStyle, ScalarStyle } from "../YamlNode.ts"
import { $I } from "./identity.ts"

type OptionsBag<A> = { readonly [K in keyof A]?: A[K] | undefined }

/**
 * Configures parse recovery, alias limits, and duplicate-key handling in the composer.
 *
 * **Details**
 *
 * Parse options as consumed by the composer. Each field may be left out of
 * `make`, and then takes its starting value: `strict` `true`, `maxAliasCount`
 * `100`, `uniqueKeys` `true`.
 *
 * **Example** (Set an alias limit)
 *
 * ```ts
 * import { ParseOptionsInput } from "./options.ts"
 * const options = ParseOptionsInput.make({ maxAliasCount: 10 })
 * console.log(options.maxAliasCount) // 10
 * ```
 *
 * @category schemas
 */
export class ParseOptionsInput extends S.Opaque<ParseOptionsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Treat parse errors as failures rather than recovering. Default `true`.
     *
     */
    strict: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.annotateKey({
        description: "Treat parse errors as failures rather than recovering. Default `true`."
      })
    ),
    /**
     * Max alias nodes per document (DoS guard). Default `100`.
     *
     */
    maxAliasCount: S.Finite.pipe(
      S.withConstructorDefault(Effect.succeed(100)),
      S.annotateKey({
        description: "Max alias nodes per document (DoS guard). Default `100`."
      })
    ),
    /**
     * Treat duplicate mapping keys as errors. Default `true`.
     *
     */
    uniqueKeys: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.annotateKey({
        description: "Treat duplicate mapping keys as errors. Default `true`."
      })
    )
  }).pipe(
    $I.annotate("ParseOptionsInput", {
      description:
        "Plain parse options consumed by the composer; a value absent at construction takes its starting value."
    })
  )
) {
  /**
   * Project a public parse-options bag onto the engine record: a field left
   * out or `undefined` takes its starting value.
   *
   * **Example** (Project facade parse options)
   *
   * ```ts
   * import { ParseOptionsInput } from "./options.ts"
   *
   * const options = ParseOptionsInput.fromOptions({ maxAliasCount: 10, strict: undefined })
   * console.log(options.maxAliasCount, options.strict) // 10 true
   * ```
   *
   * @param options - Facade options; `undefined` entries are dropped.
   * @returns The validated engine parse options.
   * @category constructors
   */
  static fromOptions(options?: OptionsBag<S.Struct.Type<typeof ParseOptionsInput.fields>>): ParseOptionsInput {
    return ParseOptionsInput.make(
      P.isUndefined(options)
        ? {}
        : O.getSomesStruct({
            strict: O.fromUndefinedOr(options.strict),
            maxAliasCount: O.fromUndefinedOr(options.maxAliasCount),
            uniqueKeys: O.fromUndefinedOr(options.uniqueKeys)
          })
    )
  }
}

export declare namespace ParseOptionsInput {
  /**
   * `ParseOptionsInput` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly strict: boolean
    readonly maxAliasCount: number
    readonly uniqueKeys: boolean
  }
}

/**
 * Validates the spaces-per-level `indent` stringify option.
 *
 * **Details**
 *
 * A non-negative integer: `0` stays valid (a multiline plain scalar then falls
 * back to quotes), while negatives and fractions are rejected when options are
 * decoded instead of reaching the indentation renderer.
 *
 * **Example** (Validate an indent width)
 *
 * ```ts
 * import { IndentWidth } from "./options.ts"
 * import * as S from "effect/Schema"
 *
 * console.log(S.is(IndentWidth)(4)) // true
 * console.log(S.is(IndentWidth)(-2)) // false
 * ```
 *
 * @category schemas
 */
export const IndentWidth = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("IndentWidth", { description: "Spaces per indentation level: a non-negative integer." })
)

export type IndentWidth = typeof IndentWidth.Type
export declare namespace IndentWidth {
  /**
   * `IndentWidth` as it is encoded.
   *
   * @category models
   */
  export type Encoded = number
}

/**
 * Configures scalar presentation and collection layout in the stringifier.
 *
 * **Details**
 *
 * Stringify options as consumed by the stringifier. Each field may be left
 * out of `make`, and then takes the starting value its description names;
 * `quoteCompat` alone stays absent.
 *
 * **Example** (Configure line wrapping)
 *
 * ```ts
 * import { StringifyOptionsInput } from "./options.ts"
 * const options = StringifyOptionsInput.make({ lineWidth: 80 })
 * console.log(options.lineWidth) // 80
 * ```
 *
 * @category schemas
 */
export class StringifyOptionsInput extends S.Opaque<StringifyOptionsInput, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Spaces per indentation level. Default `2`.
     *
     */
    indent: IndentWidth.pipe(
      S.withConstructorDefault(Effect.succeed(2)),
      S.annotateKey({ description: "Spaces per indentation level. Default `2`." })
    ),
    /**
     * Column at which to fold long flow and block-folded scalars. Default `0`
     * (and a value `<= 0`) means never wrap — byte-identical, no-fold output.
     * A positive value folds plain, double-quoted and block-folded (`>`)
     * scalars at approximately that column; block-literal (`|`) is never folded.
     *
     */
    lineWidth: S.Finite.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({
        description:
          "Column at which to fold long flow and block-folded scalars. Default `0` (and a value `<= 0`) means never wrap \u2014 byte-identical, no-fold output. A positive value folds plain, double-quoted and block-folded (`>`) scalars at approximately that column; block-literal (`|`) is never folded."
      })
    ),
    /**
     * Scalar output style when none is requested. Default `"plain"`.
     *
     */
    defaultScalarStyle: ScalarStyle.pipe(
      S.withConstructorDefault(Effect.succeed<ScalarStyle>("plain")),
      S.annotateKey({
        description: 'Scalar output style when none is requested. Default `"plain"`.'
      })
    ),
    /**
     * Collection output style when none is requested. Default `"block"`.
     *
     */
    defaultCollectionStyle: CollectionStyle.pipe(
      S.withConstructorDefault(Effect.succeed<CollectionStyle>("block")),
      S.annotateKey({
        description: 'Collection output style when none is requested. Default `"block"`.'
      })
    ),
    /**
     * Sort mapping keys alphabetically. Default `false`.
     *
     */
    sortKeys: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description: "Sort mapping keys alphabetically. Default `false`."
      })
    ),
    /**
     * Indent block sequences one level under a mapping key. Default `false`.
     *
     */
    indentSequences: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description: "Indent block sequences one level under a mapping key. Default `false`."
      })
    ),
    /**
     * Quote style for a `plain`-styled scalar that requires quoting. Default
     * `"single"`; `"auto"` picks per value. Values needing YAML escapes still
     * render double-quoted.
     *
     */
    quoteStyle: QuoteStyle.pipe(
      S.withConstructorDefault(Effect.succeed<QuoteStyle>("single")),
      S.annotateKey({
        description:
          'Quote style for a `plain`-styled scalar that requires quoting. Default `"single"`; `"auto"` picks per value. Values needing YAML escapes still render double-quoted.'
      })
    ),
    /**
     * Additionally quote plain scalars a foreign resolution dialect would
     * coerce to a non-string. Default absent — no extra quoting.
     *
     */
    quoteCompat: S.optionalKey(QuoteCompat).pipe(
      S.annotateKey({
        description:
          "Additionally quote plain scalars a foreign resolution dialect would coerce to a non-string. Default absent \u2014 no extra quoting."
      })
    ),
    /**
     * End output with a trailing newline. Default `true`.
     *
     */
    finalNewline: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(true)),
      S.annotateKey({
        description: "End output with a trailing newline. Default `true`."
      })
    ),
    /**
     * Ignore per-node styles and force the defaults. Default `false`.
     *
     */
    forceDefaultStyles: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description: "Ignore per-node styles and force the defaults. Default `false`."
      })
    ),
    /**
     * Engine-internal, never surfaced on the public option classes: render
     * the ROOT value as if it already sat inside a flow collection, so a
     * plain scalar carrying a flow indicator (`,[]{}`) is quoted. Used by the
     * region-confined `modify` splice when the target's parent is
     * flow-styled. Default `false`.
     *
     */
    inFlow: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description:
          "Engine-internal, never surfaced on the public option classes: render the ROOT value as if it already sat inside a flow collection, so a plain scalar carrying a flow indicator (`,[]{}`) is quoted. Used by the region-confined `modify` splice when the target's parent is flow-styled. Default `false`."
      })
    )
  }).pipe(
    $I.annotate("StringifyOptionsInput", {
      description:
        "Plain stringify options consumed by the stringifier; a value absent at construction takes its starting value, except `quoteCompat`, whose absence means no extra quoting."
    })
  )
) {
  /**
   * Project a public stringify- or formatting-options bag onto the engine
   * record, keeping only its defined stringify fields (never the
   * engine-internal `inFlow`).
   *
   * **Example** (Project facade stringify options)
   *
   * ```ts
   * import { StringifyOptionsInput } from "./options.ts"
   *
   * const options = StringifyOptionsInput.fromOptions({ indent: 4, sortKeys: undefined })
   * console.log(options) // { indent: 4 }
   * ```
   *
   * @param options - Facade options; `undefined` entries are dropped.
   * @returns The validated engine stringify options.
   * @category constructors
   */
  static fromOptions(options?: OptionsBag<S.Struct.Type<typeof StringifyOptionsInput.fields>>): StringifyOptionsInput {
    return StringifyOptionsInput.make(
      P.isUndefined(options)
        ? {}
        : O.getSomesStruct({
            indent: O.fromUndefinedOr(options.indent),
            lineWidth: O.fromUndefinedOr(options.lineWidth),
            defaultScalarStyle: O.fromUndefinedOr(options.defaultScalarStyle),
            defaultCollectionStyle: O.fromUndefinedOr(options.defaultCollectionStyle),
            sortKeys: O.fromUndefinedOr(options.sortKeys),
            indentSequences: O.fromUndefinedOr(options.indentSequences),
            quoteStyle: O.fromUndefinedOr(options.quoteStyle),
            quoteCompat: O.fromUndefinedOr(options.quoteCompat),
            finalNewline: O.fromUndefinedOr(options.finalNewline),
            forceDefaultStyles: O.fromUndefinedOr(options.forceDefaultStyles)
          })
    )
  }
}

export declare namespace StringifyOptionsInput {
  /**
   * `StringifyOptionsInput` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly indent: number
    readonly lineWidth: number
    readonly defaultScalarStyle: ScalarStyle.Encoded
    readonly defaultCollectionStyle: CollectionStyle.Encoded
    readonly sortKeys: boolean
    readonly indentSequences: boolean
    readonly quoteStyle: QuoteStyle.Encoded
    readonly finalNewline: boolean
    readonly forceDefaultStyles: boolean
    readonly inFlow: boolean
    readonly quoteCompat?: "yaml-1.1"
  }
}
