/**
 * `Why`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ColumnKey } from "../../Draft/values/ColumnKey.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Shown when the person asks "Why?". `basis` names the rule or the model; 25 words at most with `detail`.
 *
 * @see {@link Why.Encoded} for fields such as `basis` and `scoreLabel`
 * @category models
 */
export class Why extends S.Opaque<Why, { readonly brand: unique symbol }>()(
  S.Struct({
    basis: S.String.pipe(S.annotateKey({ description: "The rule or the model behind the fix" })),
    scoreLabel: S.String.pipe(
      S.annotateKey({ description: "The reader's wording for the model's score, when one is available" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    detail: S.String.pipe(
      S.annotateKey({ description: "A few more words, when the basis needs them" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    alternatives: S.Array(S.String).pipe(
      S.annotateKey({ description: "The other values the person may pick instead of the fix's `to`" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    labels: S.Array(S.String).pipe(
      S.annotateKey({
        description:
          "Words for the fix's `to` and then each of `alternatives`, in that order, when the values do not speak " +
          'for themselves ("2024-04-06 (month first)"): what the buttons that take them say.'
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    targets: S.Array(ColumnKey).pipe(
      S.annotateKey({
        description:
          "The column each pick writes, for the fix's `to` and then each of `alternatives`, in that order, when a " +
          'pick is a value of another column ("No discontinued date" on a question asked on Active). Left out when ' +
          "every pick is a value of the fix's own column. A pick written to another column is a typed value: one " +
          "undo step, checked again by `recheck`."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe(
    $I.annotate("Why", {
      description:
        'Shown when the person asks "Why?". `basis` names the rule or the model; 25 words at most with `detail`.'
    })
  )
) {
  /** The choice values in the order their buttons and target columns use. */
  static readonly choiceValues = (fix: {
    readonly to: string
    readonly why: Pick<Why, "alternatives">
  }): ReadonlyArray<string> => [fix.to, ...fix.why.alternatives]

  /** First position of the choice in the fix's primary value and alternatives. */
  static readonly choicePosition: {
    /**
     * Data-first. Finding an alternative after the suggested value.
     *
     * **Example** (Finding an alternative after the suggested value)
     *
     * ```ts
     * import { Why } from "@inventory/review/Region/values/Why.value"
     * import * as O from "effect/Option"
     *
     * const fix = { to: "EA", why: Why.make({ basis: "File heading", alternatives: ["BOX"] }) }
     *
     * O.getOrNull(Why.choicePosition(fix, "BOX")) // => 1
     * ```
     */
    (fix: { readonly to: string; readonly why: Pick<Why, "alternatives"> }, value: string): O.Option<number>
    /**
     * Data-last. Looking for an unlisted choice.
     *
     * **Example** (Looking for an unlisted choice)
     *
     * ```ts
     * import { Why } from "@inventory/review/Region/values/Why.value"
     * import * as O from "effect/Option"
     *
     * const fix = { to: "EA", why: Why.make({ basis: "File heading", alternatives: ["BOX"] }) }
     *
     * O.isNone(Why.choicePosition("SET")(fix)) // => true
     * ```
     */
    (value: string): (fix: { readonly to: string; readonly why: Pick<Why, "alternatives"> }) => O.Option<number>
  } = dual(
    2,
    (fix: { readonly to: string; readonly why: Pick<Why, "alternatives"> }, value: string): O.Option<number> =>
      A.findFirstIndex(Why.choiceValues(fix), (candidate) => candidate === value)
  )
}
export declare namespace Why {
  /**
   * `Why` as it is encoded.
   *
   * @see {@link Why} for the schema that checks fields such as `basis` and `scoreLabel`
   * @category models
   */
  export interface Encoded {
    readonly basis: string
    readonly scoreLabel?: string
    readonly detail?: string
    readonly alternatives?: ReadonlyArray<string>
    readonly labels?: ReadonlyArray<string>
    readonly targets?: ReadonlyArray<ColumnKey.Encoded>
  }
}
