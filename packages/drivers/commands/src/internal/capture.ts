/**
 * Bounded capture of a child process's byte stream: the bytes are counted as they arrive, so a process that writes
 * more than its budget fails before the memory is spent.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as PlatformError from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Stream from "effect/Stream"

import { $I } from "./identity.ts"

/** The negative-infinity budget, declared because a non-finite number cannot be a schema literal. */
const NegativeInfinity = S.declare((input): input is number => input === Number.NEGATIVE_INFINITY).pipe(
  $I.annotate("NegativeInfinity", {
    description:
      "The intentional negative-infinity capture-budget sentinel, declared because non-finite numbers cannot be Schema literals.",
    toCodecArbitrary: () =>
      // literal-case: "-Infinity" is how JSON writers and Number() spell negative infinity
      S.link<number>()(S.Literal("-Infinity"), {
        decode: SchemaGetter.transform(() => Number.NEGATIVE_INFINITY),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

/**
 * A captured stream exceeded its byte budget.
 *
 * **Details**
 *
 * `Run` maps it to a `CommandOutputError` of kind `TooLarge`.
 *
 * **Example** (Inspect the exceeded byte budget)
 *
 * ```ts
 * import { OutputTooLarge } from "./capture.ts"
 *
 * OutputTooLarge.make({ limit: 1024 }).limit
 * // => 1024
 * ```
 *
 * @see {@link OutputTooLarge.Encoded} for the `_tag` and `limit` fields
 * @category errors
 */
export class OutputTooLarge extends S.TaggedError<OutputTooLarge, { readonly brand: unique symbol }>(
  $I.id("OutputTooLarge")
)(
  "OutputTooLarge",
  {
    limit: S.Union([S.Finite, NegativeInfinity]).pipe(
      S.annotateKey({ description: "The configured byte budget, including the negative-infinity sentinel." })
    )
  },
  { description: "A captured stream exceeded its byte budget." }
) {
  /**
   * Whether a value is an `OutputTooLarge`.
   *
   * **Example** (Tell a byte-budget failure)
   *
   * ```ts
   * import { OutputTooLarge } from "./capture.ts"
   *
   * OutputTooLarge.is(OutputTooLarge.make({ limit: 1024 }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace OutputTooLarge {
  /**
   * {@link OutputTooLarge} as it is encoded.
   *
   * @see {@link OutputTooLarge} for the schema that checks the `_tag` and `limit` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "OutputTooLarge"
    readonly limit: number
  }
}

/** One bounded capture: the byte stream and its budget. */
interface Bounded {
  readonly stream: Stream.Stream<Uint8Array, PlatformError.PlatformError>
  readonly limit: number
}

/** The bounded capture with its arguments in place. */
const collectFrom = Effect.fnUntraced(function* (
  bounded: Bounded
): Effect.fn.Return<string, PlatformError.PlatformError | OutputTooLarge> {
  const { stream, limit } = bounded
  const seen = yield* Ref.make(0)
  const counted = Stream.mapEffect(stream, (chunk) =>
    seen.pipe(
      Ref.updateAndGet((total) => total + chunk.length),
      Effect.flatMap((total) => (total > limit ? Effect.fail(OutputTooLarge.make({ limit })) : Effect.succeed(chunk)))
    )
  )
  return yield* counted.pipe(Stream.decodeText, Stream.mkString)
})

/**
 * Collects a byte stream into a string, failing once more than `limit` bytes have arrived.
 *
 * **Details**
 *
 * The budget is enforced while the bytes accumulate, not after: measuring an already-collected string would mean the
 * memory was already spent, which is the failure the budget exists to prevent. Bytes are counted raw, before
 * decoding, because bytes are what the process produced.
 *
 * @category combinators
 */
export const collectBounded: {
  /**
   * Data-last: the budget first, the stream after.
   *
   * **Example** (Collect text within its budget in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import * as Stream from "effect/Stream"
   *
   * import { collectBounded } from "./capture.ts"
   *
   * pipe(Stream.make(new TextEncoder().encode("hello")), collectBounded(5), Effect.runSync)
   * // => "hello"
   * ```
   */
  (
    limit: number
  ): (
    stream: Stream.Stream<Uint8Array, PlatformError.PlatformError>
  ) => Effect.Effect<string, PlatformError.PlatformError | OutputTooLarge>
  /**
   * Data-first: the stream, then the budget.
   *
   * **Example** (Collect text within its budget)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Stream from "effect/Stream"
   *
   * import { collectBounded } from "./capture.ts"
   *
   * const bytes = Stream.make(new TextEncoder().encode("hello"))
   * const text = collectBounded(bytes, 5)
   * Effect.runSync(text)
   * // => "hello"
   * ```
   */
  (
    stream: Stream.Stream<Uint8Array, PlatformError.PlatformError>,
    limit: number
  ): Effect.Effect<string, PlatformError.PlatformError | OutputTooLarge>
} = dual(
  2,
  (
    stream: Stream.Stream<Uint8Array, PlatformError.PlatformError>,
    limit: number
  ): Effect.Effect<string, PlatformError.PlatformError | OutputTooLarge> => collectFrom({ stream, limit })
)
