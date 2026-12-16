/**
 * The caps a reader of an untrusted file is given: how many of a thing it may read before it stops, so a hostile file
 * ends in the typed channel instead of exhausting memory.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

/**
 * An options field that caps a count: a whole number from one to its ceiling, taking its fallback when the field is
 * omitted, whether the options are made or decoded.
 *
 * **When to use**
 *
 * For each "most of a thing" field of a reader's options: most records, most cells, most sheets.
 *
 * **Details**
 *
 * `maximum` is the highest cap a caller may set, `fallback` the cap an omitted field takes, and `description` the
 * field's sentence, put on the key.
 *
 * @category constructors
 */
export const cappedCount: {
  /**
   * Data-last: the fallback and the sentence first, the ceiling last.
   *
   * **Example** (A cap left out takes its fallback)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { cappedCount } from "@beep/schema/Cap"
   *
   * const Options = S.Struct({ maxRows: cappedCount(100, "Most rows read")(1000) })
   * const options = await Effect.runPromise(S.decodeEffect(Options)({}))
   * options.maxRows // => 100
   * ```
   */
  (
    fallback: number,
    description: string
  ): (maximum: number) => S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.Int>, never>
  /**
   * Data-first: the ceiling, the fallback and the sentence.
   *
   * **Example** (A cap above its ceiling is refused)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Exit from "effect/Exit"
   * import * as S from "effect/Schema"
   * import { cappedCount } from "@beep/schema/Cap"
   *
   * const Options = S.Struct({ maxRows: cappedCount(1000, 100, "Most rows read") })
   * const exit = await Effect.runPromiseExit(S.decodeEffect(Options)({ maxRows: 1001 }))
   * Exit.isFailure(exit) // => true
   * ```
   */
  (
    maximum: number,
    fallback: number,
    description: string
  ): S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.Int>, never>
} = dual(
  3,
  (
    maximum: number,
    fallback: number,
    description: string
  ): S.withDecodingDefaultTypeKey<S.withConstructorDefault<S.Int>, never> =>
    S.Int.check(S.isBetween({ minimum: 1, maximum })).pipe(
      S.annotateKey({ description }),
      S.withConstructorDefault(Effect.succeed(fallback)),
      S.withDecodingDefaultTypeKey(Effect.succeed(fallback))
    )
)
