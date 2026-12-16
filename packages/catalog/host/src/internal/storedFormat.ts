/**
 * Format markers on SQL columns that originally held English text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { $I } from "./identity.ts"

/**
 * Column codecs for the current case marker and the historical null or absent marker.
 *
 * @category constants
 */
export const storedFormat = {
  current: S.Literal("Case").pipe(
    $I.annotate("Current", { description: "The marker for a stored row in the current format." })
  ),
  earlier: S.Null.pipe(
    S.decodeTo(S.Literal("Legacy"), { decode: SchemaGetter.succeed("Legacy"), encode: SchemaGetter.succeed(null) }),
    $I.annotate("Earlier", { description: "The marker for a stored row in the historical format." }),
    S.withDecodingDefaultTypeKey(Effect.succeed("Legacy" as const))
  )
}
