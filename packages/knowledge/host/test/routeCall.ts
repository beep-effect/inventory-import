/**
 * Posts one JSON body to a knowledge route mounted on a web handler of its own, as a browser or an agent posts to the
 * site, and reads back the status and the text it answered.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"

/**
 * A step of the call that the platform refused: handing the request over, or reading the answer.
 *
 * @category errors
 */
export class RouteCallFailed extends S.TaggedError<RouteCallFailed, { readonly brand: unique symbol }>()(
  "RouteCallFailed",
  {
    step: S.String.annotateKey({ description: "Which step of the call failed." })
  }
) {}
export declare namespace RouteCallFailed {
  /**
   * `RouteCallFailed` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RouteCallFailed"
    readonly step: string
  }
}

/**
 * What a route answered: its status and its body as text.
 *
 * @category models
 */
export interface RouteReply {
  readonly status: number
  readonly text: string
}

/**
 * Posts `body` to `path` on the routes `mounted` serves, with `headers` beside its JSON content type.
 *
 * @category programs
 */
export const routeCalled = Effect.fn("KnowledgeRouteTest.called")(function* (call: {
  readonly mounted: Layer.Layer<never, never, HttpRouter.HttpRouter>
  readonly path: string
  readonly headers: Readonly<Record<string, string>>
  readonly body: string
}): Effect.fn.Return<RouteReply, RouteCallFailed> {
  return yield* Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(call.mounted, { disableLogger: true })),
    Effect.fnUntraced(function* ({ handler }): Effect.fn.Return<RouteReply, RouteCallFailed> {
      const response = yield* Effect.tryPromise({
        try: () =>
          handler(
            new Request(`http://localhost${call.path}`, {
              method: "POST",
              headers: { ...call.headers, "content-type": "application/json" },
              body: call.body
            })
          ),
        catch: () => RouteCallFailed.make({ step: "handle" })
      })
      const text = yield* Effect.tryPromise({
        try: () => response.text(),
        catch: () => RouteCallFailed.make({ step: "read" })
      })
      return { status: response.status, text }
    }),
    ({ dispose }) => Effect.promise(() => dispose())
  )
})
