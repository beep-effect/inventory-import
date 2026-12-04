/**
 * Format markers on SQL columns that originally held English text.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

/** Column codecs for the current case marker and the historical null or absent marker. */
export const storedFormat = {
  current: S.Literal("Case"),
  earlier: S.Null.pipe(
    S.decodeTo(S.Literal("Legacy"), { decode: SchemaGetter.succeed("Legacy"), encode: SchemaGetter.succeed(null) }),
    S.withDecodingDefaultTypeKey(Effect.succeed("Legacy" as const))
  )
}
