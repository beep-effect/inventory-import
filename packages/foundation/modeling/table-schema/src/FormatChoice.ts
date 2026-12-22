/**
 * A column's format choices, as data: the id a view keeps and the address writes, the choice the Format menu lists
 * (its id, its words and the port's rule it prints by), and the parameters a table declares for a column, which say
 * what a parametric rule may use (a currency, a unit, labels, a pattern, a zone). Decision
 * thirteen-types-every-format-and-metric: every format the port has that applies to a type is choosable for a column.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { Affix, PropertyOrConstant, ValueFormat } from "./ValueFormat.ts"
import { DurationInputUnit } from "./ValueFormatValues.ts"
import { $I } from "./internal/identity.ts"

/**
 * The id of one format choice of a column.
 *
 * **Details**
 *
 * "Number.Scale.Thousands", "Date.DateFormatDate". A view keeps only the id; the renderer looks up the rule among the column's {@link FormatChoice} entries, so a view never holds a rule its column does not offer.
 *
 * @see {@link FormatChoiceId.Encoded} for the format choice id supplied as a string
 * @category models
 */
export const FormatChoiceId = S.NonEmptyString.pipe(
  S.brand("FormatChoiceId"),
  $I.annotate("FormatChoiceId", { description: "The id of one format choice of a column." })
)

export type FormatChoiceId = typeof FormatChoiceId.Type

export declare namespace FormatChoiceId {
  /**
   * `FormatChoiceId` on the wire.
   *
   * @see {@link FormatChoiceId} for the schema that checks the format choice id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The two words a yes or no is printed as.
 *
 * **Details**
 *
 * {@link FormatParameters} supplies them through `flagWords`.
 *
 * @see {@link FlagWords.Encoded} for the `valueIfTrue` and `valueIfFalse` fields
 * @category models
 */
export class FlagWords extends S.Opaque<FlagWords, { readonly brand: unique symbol }>()(
  S.Struct({
    valueIfTrue: S.String.annotateKey({ description: "Text printed for true." }),
    valueIfFalse: S.String.annotateKey({ description: "Text printed for false." })
  }).pipe($I.annotate("FlagWords", { description: "The two words a yes or no is printed as." }))
) {}

export declare namespace FlagWords {
  /**
   * `FlagWords` on the wire.
   *
   * @see {@link FlagWords} for the schema that checks the `valueIfTrue` and `valueIfFalse` fields
   * @category models
   */
  export interface Encoded {
    readonly valueIfTrue: string
    readonly valueIfFalse: string
  }
}

/**
 * What a table declares a column's parametric rules may use.
 *
 * **Details**
 *
 * The menu omits a {@link FormatChoice} when its {@link ValueFormat} needs an undeclared parameter: nothing a person types can make a unit or a currency the data does not hold (PF2).
 *
 * @see {@link FormatParameters.Encoded} for fields such as `currency` and `unit`
 * @category models
 */
export class FormatParameters extends S.Opaque<FormatParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    currency: PropertyOrConstant.pipe(
      S.annotateKey({ description: "The currency code a currency rule prints in, or the sibling naming it." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    unit: PropertyOrConstant.pipe(
      S.annotateKey({ description: "The unit a custom unit rule prints after the number, or the sibling naming it." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    standardUnit: PropertyOrConstant.pipe(
      S.annotateKey({ description: "The measurement unit Intl prints, or the sibling naming it." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    affix: S.OptionFromOptionalKey(Affix).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The text printed before and after the number." })
    ),
    labels: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "A label for each whole number, keyed by its digits." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    duration: DurationInputUnit.pipe(
      S.annotateKey({ description: "The unit a number counts time in, when it is a duration." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    flagWords: S.OptionFromOptionalKey(FlagWords).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "The two words a yes or no may be printed as besides Yes and No." })
    ),
    patterns: S.Array(S.NonEmptyString.annotateKey({ description: "One date or time pattern." })).pipe(
      S.annotateKey({
        description: "The date patterns offered, each written as the port's pattern; none when not said."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed<ReadonlyArray<string>>([])),
      S.withConstructorDefault(Effect.succeed<ReadonlyArray<string>>([]))
    ),
    zone: PropertyOrConstant.pipe(
      S.annotateKey({ description: "The fixed time zone an instant may be printed in, or the sibling naming it." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("FormatParameters", { description: "What a table declares a column's parametric rules may use." })
  )
) {}

export declare namespace FormatParameters {
  /**
   * `FormatParameters` on the wire.
   *
   * @see {@link FormatParameters} for the schema that checks fields such as `currency` and `unit`
   * @category models
   */
  export interface Encoded {
    readonly currency?: PropertyOrConstant.Encoded
    readonly unit?: PropertyOrConstant.Encoded
    readonly standardUnit?: PropertyOrConstant.Encoded
    readonly affix?: Affix.Encoded
    readonly labels?: { readonly [key: string]: string }
    readonly duration?: DurationInputUnit.Encoded
    readonly flagWords?: FlagWords.Encoded
    readonly patterns?: ReadonlyArray<string>
    readonly zone?: PropertyOrConstant.Encoded
  }
}

/**
 * One choice of a column's Format menu.
 *
 * **Details**
 *
 * A {@link FormatChoiceId}, the words shown for the choice and the {@link ValueFormat} used to print the value.
 *
 * @see {@link FormatChoice.Encoded} for fields such as `id` and `words`
 * @category models
 */
export class FormatChoice extends S.Opaque<FormatChoice, { readonly brand: unique symbol }>()(
  S.Struct({
    id: FormatChoiceId.annotateKey({ description: "The id the view keeps and the address writes." }),
    words: S.NonEmptyString.annotateKey({ description: "The choice as the menu says it." }),
    rule: ValueFormat.annotateKey({ description: "The rule the column is drawn by when this choice is chosen." })
  }).pipe($I.annotate("FormatChoice", { description: "One choice of a column's Format menu." }))
) {}

export declare namespace FormatChoice {
  /**
   * `FormatChoice` on the wire.
   *
   * @see {@link FormatChoice} for the schema that checks fields such as `id` and `words`
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly words: string
    readonly rule: ValueFormat.Encoded
  }
}
