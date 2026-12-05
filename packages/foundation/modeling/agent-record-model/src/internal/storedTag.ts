/**
 * A discriminator in an append-only evidence record. Earlier records retain their original bytes and digest.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

/** Read either spelling and construct and encode only the current one.
 *
 * @category constructors
 */
export const storedTag =
  <const Current extends string>(current: Current) =>
  <const Earlier extends string>(earlier: Earlier) =>
    S.Union([S.Literal(current), S.Literals([earlier]).transform([current])]).pipe(
      S.decodeTo(S.Literal(current)),
      S.withConstructorDefault(Effect.succeed(current))
    )
