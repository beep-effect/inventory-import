/**
 * React's static renderer and its body as Effects for screen tests.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import type * as React from "react"
import * as ReactDOMStatic from "react-dom/static"

import { $I } from "../../src/internal/identity.ts"

/**
 * The server renderer failed before producing the HTML
 *
 * @see {@link RenderFailed.Encoded} for the `RenderFailed` record
 * @category models
 */
export class RenderFailed extends S.TaggedError<RenderFailed, { readonly brand: unique symbol }>($I.id("RenderFailed"))(
  "RenderFailed",
  {
    cause: S.Defect({ includeStack: true })
  },
  { description: "The server renderer failed before producing the HTML" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => RenderFailed.make({ cause })

  static readonly is = S.is(this)
}

export declare namespace RenderFailed {
  /**
   * The input representation of `RenderFailed`.
   *
   * @see {@link RenderFailed} for the schema that checks the `RenderFailed` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RenderFailed"
    readonly cause: S.Json
  }
}

/**
 * The rendered HTML could not be read
 *
 * @see {@link RenderBodyFailed.Encoded} for the `RenderBodyFailed` record
 * @category models
 */
export class RenderBodyFailed extends S.TaggedError<RenderBodyFailed, { readonly brand: unique symbol }>(
  $I.id("RenderBodyFailed")
)(
  "RenderBodyFailed",
  {
    cause: S.Defect({ includeStack: true })
  },
  { description: "The rendered HTML could not be read" }
) {
  /** Preserve the cause of the rejected operation. */
  static readonly fromCause = (cause: unknown) => RenderBodyFailed.make({ cause })

  static readonly is = S.is(this)
}

export declare namespace RenderBodyFailed {
  /**
   * The input representation of `RenderBodyFailed`.
   *
   * @see {@link RenderBodyFailed} for the schema that checks the `RenderBodyFailed` record
   * @category models
   */
  export interface Encoded {
    readonly _tag: "RenderBodyFailed"
    readonly cause: S.Json
  }
}

/** Draw a screen with React and read its markup, with a failure channel for each boundary. */
export const rendered = Effect.fnUntraced(function* (
  screen: React.ReactNode
): Effect.fn.Return<string, RenderFailed | RenderBodyFailed> {
  const { prelude } = yield* Effect.tryPromise({
    try: (signal) => ReactDOMStatic.prerender(screen, { signal }),
    catch: RenderFailed.fromCause
  })
  return yield* Effect.tryPromise({
    try: () => new Response(prelude).text(),
    catch: RenderBodyFailed.fromCause
  })
})
