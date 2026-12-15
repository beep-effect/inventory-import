/**
 * A value wink returned, decoded with its schema; a value the schema refuses becomes the caller's own failure.
 *
 * **Details**
 *
 * wink's accessors answer with untyped values. Each service decodes them the same way and differs only in the failure
 * it names, so the decoding lives here once and the failure is handed in.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Result from "effect/Result"
import type * as S from "effect/Schema"

/**
 * Decode one value wink returned, failing with the caller's own failure when the schema refuses it.
 *
 * **Example** (Decoding an accessor's answer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { decodeOutput } from "./decodeOutput.ts"
 *
 * const decoded = decodeOutput({
 *   decode: S.decodeUnknownResult(S.String),
 *   invalid: () => "not a string",
 *   value: "Ada"
 * })
 * Effect.runSync(decoded) // => "Ada"
 * ```
 *
 * @category converting
 */
export const decodeOutput = <A, E>(input: {
  readonly decode: (value: unknown) => Result.Result<A, S.SchemaError>
  readonly invalid: () => E
  readonly value: unknown
}): Effect.Effect<A, E> => Effect.fromResult(input.decode(input.value)).pipe(Effect.mapError(input.invalid))
