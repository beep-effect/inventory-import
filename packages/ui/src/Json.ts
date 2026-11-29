/**
 * Reads and writes JSON for browser state and cells.
 * Keep property order and omit absent optional values when writing. The caller runs the decode at its boundary.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as SchemaAST from "effect/SchemaAST"

const codec = S.fromJsonString(S.Unknown)

/** JSON text for browser state and cells, preserving property order and omitted optional values. */
export const stringify = (value: object | null): string => Effect.runSync(S.encodeEffect(codec)(value))

/** Reads JSON as an Effect for the caller to run at its browser boundary. */
export const parse: {
  (input: string, options?: SchemaAST.ParseOptions): Effect.Effect<unknown, S.SchemaError>
  (options?: SchemaAST.ParseOptions): (input: string) => Effect.Effect<unknown, S.SchemaError>
} = dual((args) => args.length > 1 || P.isString(args[0]), S.decodeEffect(codec))
