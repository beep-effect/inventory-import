/**
 * One JSON-RPC call to an MCP route, as every MCP route of the site reads it: its id, its method, and for a tool call
 * the tool's name and its arguments.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * One JSON-RPC call to an MCP route
 *
 * **Details**
 *
 * - `id`: the caller's request id, answered back unchanged; `null` when the caller sent none.
 * - `params.name`: the tool a `tools/call` names, none for a method that names no tool.
 * - `params.arguments`: the tool's arguments, an empty object when none are sent. A route decodes them with the
 *   tool's own schema.
 *
 * @see {@link McpCall.Encoded} for the form it is read from.
 * @category models
 */
export class McpCall extends S.Opaque<McpCall, { readonly brand: unique symbol }>()(
  S.Struct({
    jsonrpc:
      // literal-case: JSON-RPC writes the version as 2.0
      S.Literal("2.0").pipe(S.annotateKey({ description: "JSON-RPC version" })),
    id: S.Union([S.String, S.Finite, S.Null]).pipe(S.annotateKey({ description: "The caller's request id" })),
    method: S.String.pipe(S.annotateKey({ description: "The MCP method" })),
    params: S.OptionFromOptionalKey(
      S.Struct({
        name: S.OptionFromOptionalKey(S.String).pipe(
          S.annotateKey({ description: "The tool name, when one is named" })
        ),
        arguments: S.Unknown.pipe(
          S.withDecodingDefaultKey(Effect.succeed({})),
          S.annotateKey({ description: "The tool's arguments, an empty object when none are sent" })
        )
      })
    ).pipe(S.annotateKey({ description: "The method's arguments, when the call has any" }))
  }).pipe($I.annotate("McpCall", { description: "One JSON-RPC call to an MCP route" }))
) {
  /** Reads a call from the JSON text of a request's body. */
  static readonly decodeJsonEffect = S.decodeEffect(S.fromJsonString(this))
}
export declare namespace McpCall {
  /**
   * The call as a client sends it, before its optional keys are read.
   *
   * @see {@link McpCall} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly jsonrpc: "2.0"
    readonly id: string | number | null
    readonly method: string
    readonly params?: {
      readonly name?: string
      readonly arguments?: unknown
    }
  }
}

/**
 * A JSON-RPC notification to an MCP route: a method with no id, which is answered with no reply
 *
 * **Details**
 *
 * A client sends `notifications/initialized` after `initialize`. The route accepts it with an empty 202 and sends
 * nothing back, as MCP's HTTP transport asks.
 *
 * @see {@link McpNotification.Encoded} for the form it is read from.
 * @category models
 */
export class McpNotification extends S.Opaque<McpNotification, { readonly brand: unique symbol }>()(
  S.Struct({
    jsonrpc:
      // literal-case: JSON-RPC writes the version as 2.0
      S.Literal("2.0").pipe(S.annotateKey({ description: "JSON-RPC version" })),
    method: S.String.check(S.isPattern(/^notifications\//)).pipe(
      S.annotateKey({ description: "The notification, named under notifications/" })
    )
  }).pipe(
    $I.annotate("McpNotification", {
      description: "A JSON-RPC notification to an MCP route: a method with no id, which is answered with no reply"
    })
  )
) {}
export declare namespace McpNotification {
  /**
   * The notification as a client sends it.
   *
   * @see {@link McpNotification} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly jsonrpc: "2.0"
    readonly method: string
  }
}
