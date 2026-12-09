/**
 * The pending statement both `D1.statement` and `Drizzle.statement` return: the request encoded when the Effect runs,
 * the statement prepared from what it encoded, and the rows decoded with the services of the place that asked.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Statement from "effect/sql/Statement"

import { D1Error } from "../D1.errors.ts"
import type { D1Query } from "../D1.service.ts"

/**
 * A statement still to be built from `Request` and `Result`, with `prepare` making the SQL of the encoded request.
 *
 * **Details**
 *
 * A request its Schema refuses is a `D1Error` at `encode`, and nothing is prepared.
 *
 * @category constructors
 */
export const pendingStatement = <Req extends S.Constraint, Res extends S.Constraint>(options: {
  readonly Request: Req
  readonly Result: Res
  readonly prepare: (encoded: Req["Encoded"]) => Effect.Effect<Statement.Statement<unknown>, D1Error>
}) => {
  const decode = S.decodeUnknownEffect(options.Result)
  return Effect.fnUntraced(function* (
    request: Req["Type"]
  ): Effect.fn.Return<D1Query<Res["Type"]>, D1Error, Req["EncodingServices"] | Res["DecodingServices"]> {
    const encoded = yield* S.encodeEffect(options.Request)(request).pipe(Effect.mapError(D1Error.during("Encode", 0)))
    const statement = yield* options.prepare(encoded)
    const services = yield* Effect.context<Res["DecodingServices"]>()
    return {
      statement,
      decode: (rows: ReadonlyArray<unknown>) => decode(rows).pipe(Effect.provideContext(services))
    }
  })
}
