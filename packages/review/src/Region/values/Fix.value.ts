/**
 * `Fix`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { $I } from "../../internal/identity.ts"
import { Confidence } from "./Confidence.value.ts"
import { FixSource } from "./FixSource.value.ts"
import { Why } from "./Why.value.ts"

/**
 * A change to one cell, prepared by a rule or a model. A lossless fix is applied unless the caller holds rule fixes back as proposals; every other fix waits for an accept.
 *
 * @see {@link Fix.Encoded} for fields such as `column` and `to`
 * @category models
 */
export class Fix extends S.Opaque<Fix, { readonly brand: unique symbol }>()(
  S.Struct({
    column: ColumnKey.pipe(S.annotateKey({ description: "The column whose cell it changes" })),
    to: S.String.pipe(S.annotateKey({ description: "The value it would put there" })),
    by: FixSource.pipe(
      S.annotateKey({
        description:
          'Who prepared it, as the caller knows it. The screen says so ("Rule", a sparkle for a model); left out, it ' +
          "calls the change a suggestion and names nobody."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    confidence: S.Option(Confidence).pipe(
      S.annotateKey({
        description:
          "How sure the source is, in a word, never a percentage. A `Low` fix, and one with none, is a question: the " +
          "person picks between `to` and `why.alternatives`, and it is never accepted for a group in one press."
      })
    ),
    kind: S.String.pipe(S.annotateKey({ description: "The problem kind this change settles." })),
    group: S.String.pipe(
      S.annotateKey({
        description:
          "Identical changes share a group, and one accept settles the whole group. Never mix reasons in a group."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reason: S.String.pipe(
      S.annotateKey({
        description:
          "What is wrong with the value this fix would change, in one sentence: the row's reason while the fix waits " +
          "for the person (a rule's lossless fix held back as a proposal has no `problem` of its own to carry one)."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    label: S.String.pipe(
      S.annotateKey({
        description:
          "What a group's heading and button call the change when its rows end in different values: one reading of " +
          'a column ("a decimal point" for 1,5 → 1.5 and 2,25 → 2.25). Each row still shows its own old and new value.'
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    why: Why
  }).pipe(
    $I.annotate("Fix", {
      description:
        "A change to one cell, prepared by a rule or a model. A lossless fix is applied unless the caller holds rule fixes back as proposals; every other fix waits for an accept."
    })
  )
) {
  /**
   * A model's guess its guard rated low: a value the file does not hold, on evidence that does not back it (a name
   * with words its description lacks). It is never a row's one-press answer.
   */
  static readonly weakGuess = (fix: Pick<Fix, "by" | "confidence">): boolean =>
    O.exists(fix.by, FixSource.is.Model) && O.exists(fix.confidence, Confidence.is.Low)

  static readonly equivalence = S.toEquivalence(this)
}
export declare namespace Fix {
  /**
   * `Fix` as it is encoded.
   *
   * @see {@link Fix} for the schema that checks fields such as `column` and `to`
   * @category models
   */
  export interface Encoded {
    readonly column: ColumnKey.Encoded
    readonly to: string
    readonly by?: FixSource.Encoded
    readonly confidence: O.Option<Confidence.Encoded>
    readonly kind: string
    readonly group?: string
    readonly reason?: string
    readonly label?: string
    readonly why: Why.Encoded
  }
}
