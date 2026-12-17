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
 * One JSON-RPC call to an MCP route.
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
