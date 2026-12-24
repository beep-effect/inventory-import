/**
 * Request-local MCP caller identity and the dispatch anchor, both propagated
 * by sanitized toolkit dispatch.
 *
 * **Details**
 *
 * The identity carries transport facts only (the protocol exchange id the
 * server assigned and, when a stateful transport echoes one, its session
 * header), and the anchor is an opaque, product-neutral slot that host
 * composition may fill, which the kit never derives, names, or documents.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Transport facts about the MCP caller of one dispatch.
 *
 * **Details**
 *
 * `clientId` identifies one **protocol exchange**: the stateless HTTP
 * protocol mints it per POST and stdio keeps one per connection, so it is a
 * dispatch fact, not a durable key. `sessionId` is the optional
 * `mcp-session-id` header a stateful (pre-`2026-07-28`) transport echoes; it
 * is `None` on every stateless dispatch and on stdio.
 *
 * **Example** (Make an identity from a client id)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { McpCallerIdentity } from "@beep/mcp-kit/McpCaller"
 *
 * const caller = McpCallerIdentity.make({ clientId: S.Natural.make(1) })
 * caller.clientId // => 1
 * ```
 *
 * @see {@link McpCallerIdentity.Encoded} for the `clientId` and `sessionId` fields
 * @category models
 */
export class McpCallerIdentity extends S.Opaque<McpCallerIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    clientId: S.Natural.pipe(
      S.annotateKey({
        description: "Server-assigned id of the protocol exchange that carried this dispatch."
      })
    ),
    sessionId: S.OptionFromNullOr(S.NonEmptyString).pipe(
      S.annotateKey({
        description:
          "Optional mcp-session-id header echoed by stateful transports; None on stateless and stdio dispatches."
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("McpCallerIdentity", {
      description: "Transport facts about the MCP caller of one dispatch."
    })
  )
) {}

export declare namespace McpCallerIdentity {
  /**
   * Encoded representation of {@link McpCallerIdentity}.
   *
   * @see {@link McpCallerIdentity} for the schema that checks the `clientId` and `sessionId` fields
   * @category models
   */
  export interface Encoded {
    readonly clientId: number
    readonly sessionId: string | null
  }
}

/**
 * Request-local MCP caller, absent outside a real tool dispatch.
 *
 * **Example** (Read the caller outside a dispatch)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { CurrentMcpCaller } from "@beep/mcp-kit/McpCaller"
 *
 * const caller = Effect.runSync(CurrentMcpCaller)
 * O.isNone(caller) // => true
 * ```
 *
 * @category services
 */
export const CurrentMcpCaller = Context.Reference<O.Option<McpCallerIdentity>>($I.id("CurrentMcpCaller"), {
  defaultValue: O.none
})

/**
 * Opaque dispatch anchor supplied by host composition; carried, never interpreted, by the kit.
 *
 * **Details**
 *
 * A branded non-empty string that host composition may provide for one
 * dispatch scope. The kit carries it unchanged.
 *
 * **Example** (Brand an anchor value)
 *
 * ```ts
 * import { McpDispatchAnchor } from "@beep/mcp-kit/McpCaller"
 *
 * McpDispatchAnchor.make("anchor-1") // => "anchor-1"
 * ```
 *
 * @see {@link McpDispatchAnchor.Encoded} for the mcp dispatch anchor supplied as a string
 * @category models
 */
export const McpDispatchAnchor = S.NonEmptyString.pipe(
  S.brand("McpDispatchAnchor"),
  $I.annotate("McpDispatchAnchor", {
    description: "Opaque dispatch anchor supplied by host composition; carried, never interpreted, by the kit."
  })
)

export type McpDispatchAnchor = typeof McpDispatchAnchor.Type

export declare namespace McpDispatchAnchor {
  /**
   * Encoded representation of {@link McpDispatchAnchor}.
   *
   * @see {@link McpDispatchAnchor} for the schema that checks the mcp dispatch anchor supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Request-local dispatch anchor, absent unless host composition provides it.
 *
 * **Example** (Read the anchor default)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { CurrentMcpDispatchAnchor } from "@beep/mcp-kit/McpCaller"
 *
 * const anchor = Effect.runSync(CurrentMcpDispatchAnchor)
 * O.isNone(anchor) // => true
 * ```
 *
 * @category services
 */
export const CurrentMcpDispatchAnchor = Context.Reference<O.Option<McpDispatchAnchor>>(
  $I.id("CurrentMcpDispatchAnchor"),
  {
    defaultValue: O.none
  }
)
