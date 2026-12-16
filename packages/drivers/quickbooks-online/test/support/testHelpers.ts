/**
 * Shared Effect-native test helpers for QuickBooks Online unit and wire tests.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as R from "effect/Record"
import * as Stream from "effect/Stream"

import { UnknownValue } from "@beep/schema/Wire"

const buildJsonHeaders = (extra?: R.ReadonlyRecord<string, string>): Headers => {
  const headers = new Headers(extra)
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json")
  }
  return headers
}

/**
 * Encodes an unknown JSON payload into an HTTP 200 Fetch `Response` using `UnknownValue.FromJson`.
 */
export const jsonResponse = Effect.fnUntraced(function* (input: {
  readonly body: unknown
  readonly headers?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<Response> {
  const text = yield* UnknownValue.FromJson.encodeEffect(input.body).pipe(Effect.orElseSucceed(() => "{}"))
  return new Response(text, { status: 200, headers: buildJsonHeaders(input.headers) })
})

/**
 * Encodes an unknown JSON payload into a Fetch `Response` with an explicit HTTP status code.
 */
export const jsonStatusResponse = Effect.fnUntraced(function* (input: {
  readonly body: unknown
  readonly status: number
  readonly headers?: R.ReadonlyRecord<string, string>
}): Effect.fn.Return<Response> {
  const text = yield* UnknownValue.FromJson.encodeEffect(input.body).pipe(Effect.orElseSucceed(() => "{}"))
  return new Response(text, { status: input.status, headers: buildJsonHeaders(input.headers) })
})

/**
 * Runs an Effect against a scoped Layer by building its `ServiceMap` explicitly.
 */
export const withLayer: {
  <R, E2>(layer: Layer.Layer<R, E2>): <A, E>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E | E2>
  <A, E, R, E2>(effect: Effect.Effect<A, E, R>, layer: Layer.Layer<R, E2>): Effect.Effect<A, E | E2>
} = dual(2, <A, E, R, E2>(effect: Effect.Effect<A, E, R>, layer: Layer.Layer<R, E2>): Effect.Effect<A, E | E2> =>
  layer.pipe(
    Layer.build,
    Effect.flatMap((services) => Effect.provide(effect, services)),
    Effect.scoped
  )
)

/**
 * Collects a Stream against a scoped Layer by building its `ServiceMap` explicitly.
 */
export const collectWithLayer: {
  <R, E2>(layer: Layer.Layer<R, E2>): <A, E>(stream: Stream.Stream<A, E, R>) => Effect.Effect<ReadonlyArray<A>, E | E2>
  <A, E, R, E2>(stream: Stream.Stream<A, E, R>, layer: Layer.Layer<R, E2>): Effect.Effect<ReadonlyArray<A>, E | E2>
} = dual(
  2,
  <A, E, R, E2>(stream: Stream.Stream<A, E, R>, layer: Layer.Layer<R, E2>): Effect.Effect<ReadonlyArray<A>, E | E2> =>
    stream.pipe(Stream.runCollect, withLayer(layer))
)
