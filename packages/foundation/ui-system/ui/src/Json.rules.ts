/**
 * Reads and writes JSON for browser state and cells.
 * Keep property order and omit absent optional values when writing. The caller runs the decode at its boundary.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

import { UnknownValue } from "@beep/schema/Wire"

/**
 * Encodes JSON text for callers that can recover from an encoding failure.
 *
 * @category converting
 */
export const stringifyResult = (value: object | null) => UnknownValue.FromJson.encodeResult(value)

/**
 * JSON text for browser state and cells, preserving property order and omitted optional values.
 *
 * @category converting
 */
export const stringify = (value: object | null): string => Result.getOrThrowWith(stringifyResult(value), identity)

/**
 * Reads JSON as an Effect for the caller to run at its browser boundary.
 *
 * @category converting
 */
export const parse: {
  /**
   * Data-first. Reading a saved array.
   *
   * **Example** (Reading a saved array)
   *
   * ```ts
   * import { parse } from "@inventory/ui/Json.rules"
   * import * as Effect from "effect/Effect"
   *
   * Effect.runSync(parse("[2,3]", {})) // => [2, 3]
   * ```
   */
  (input: string, options?: SchemaAST.ParseOptions): Effect.Effect<unknown, S.SchemaError>
  /**
   * Data-last. Recovering from malformed clipboard JSON.
   *
   * **Example** (Recovering from malformed clipboard JSON)
   *
   * ```ts
   * import { parse } from "@inventory/ui/Json.rules"
   * import * as Effect from "effect/Effect"
   *
   * const outcome = parse({})("{").pipe(
   *   Effect.match({ onFailure: (error) => error._tag, onSuccess: () => "parsed" }),
   *   Effect.runSync
   * )
   * outcome // => "SchemaError"
   * ```
   */
  (options?: SchemaAST.ParseOptions): (input: string) => Effect.Effect<unknown, S.SchemaError>
} = dual((args) => args.length > 1 || P.isString(args[0]), UnknownValue.FromJson.decodeEffect)
