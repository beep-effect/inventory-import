/**
 * The hosted trial caller's two decoders and the synthetic exchanges it can read.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

/**
 * The first proven and most recent hosted plugin trials share the same wire contract.
 *
 * @category constants
 */
export const trials = [
  { role: "oldest supported", revision: "d3f63a8736a1d01f715df1877f13c964fd671db9", run: 48741401651 },
  { role: "previous deployed", revision: "0d204bb9d0462af64183d2237f2751e746b18ee3", run: 48962861847 }
] as const

/**
 * The server and tool revisions are independent of MCP negotiation.
 *
 * @category constants
 */
export const inventory = {
  release: "0.6.1",
  server: 1,
  tool: 1,
  method: "POST",
  path: "/mcp",
  initialize: { protocolVersion: "2025-06-18", capabilities: { tools: {} } },
  listed: { name: "list_items", inputSchema: { type: "object", properties: {} } }
} as const

class TextBlock extends S.Opaque<TextBlock, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: MCP content blocks use the lowercase wire spelling.
    type: S.Literal("text"),
    text: S.String
  })
) {}

/**
 * The list result read by the hosted caller.
 *
 * @see {@link McpListResult.Encoded} for the text blocks inside `result.content`
 * @category models
 */
export class McpListResult extends S.Opaque<McpListResult, { readonly brand: unique symbol }>()(
  S.Struct({ result: S.Struct({ content: S.Array(TextBlock) }) })
) {
  static readonly decode = S.decodeUnknownOption(this)
}
export declare namespace McpListResult {
  /**
   * The JSON received by the trial client.
   *
   * @see {@link McpListResult} for the schema that checks the text blocks inside `result.content`
   * @category models
   */
  export interface Encoded {
    readonly result: { readonly content: ReadonlyArray<{ readonly type: "text"; readonly text: string }> }
  }
}

/**
 * The error read after consent or membership ends.
 *
 * @see {@link McpErrorResponse.Encoded} for the code and message inside `error`
 * @category models
 */
export class McpErrorResponse extends S.Opaque<McpErrorResponse, { readonly brand: unique symbol }>()(
  S.Struct({ error: S.Struct({ code: S.Finite, message: S.String }) })
) {
  static readonly decode = S.decodeUnknownOption(this)
}
export declare namespace McpErrorResponse {
  /**
   * The JSON received by the trial client.
   *
   * @see {@link McpErrorResponse} for the schema that checks the code and message inside `error`
   * @category models
   */
  export interface Encoded {
    readonly error: { readonly code: number; readonly message: string }
  }
}

/**
 * The caller reads the first text block as an array before the test checks individual fields.
 *
 * @see {@link JsonArray.Encoded} for the JSON text containing an array
 * @category models
 */
export const JsonArray = S.Unknown.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)
export type JsonArray = typeof JsonArray.Type
export declare namespace JsonArray {
  /**
   * The JSON text carried by the MCP content block.
   *
   * @see {@link JsonArray} for the decoder that parses an array from JSON text
   * @category models
   */
  export type Encoded = string
}

const item = {
  id: "369e5ca6-467f-4b1a-8715-15bfba120002",
  sku: "PRA-1234",
  name: "Quartzite washer",
  description: null,
  category: "Supplies",
  uom: "EA",
  unitCost: "999999999999.1234",
  quantityOnHand: 0,
  reorderPoint: null,
  stocking: { kind: "Active" },
  lotTracked: false,
  tags: [],
  firstReceivedOn: null,
  dimensions: null,
  vendors: [],
  aisleLabel: null,
  createdAt: "2026-12-04T00:00:00.000Z",
  createdBy: "Dana Whitfield",
  revision: 1
}

/**
 * Each grant has exactly one visible item after the empty read.
 *
 * @category constants
 */
export const rows = {
  prairie: [item],
  northline: [{ ...item, id: "369e5ca6-467f-4b1a-8715-15bfba120003", sku: "NOR-4321", unitCost: "0.0001" }]
} as const

/**
 * Both refusals keep the id of the call made with a still readable grant.
 *
 * @category constants
 */
export const refusals = {
  revoked: { code: -32001, message: "This client's access was revoked." },
  removed: { code: -32001, message: "You are no longer a member of this organization." }
} as const

/**
 * The requests contain no grant or session material.
 *
 * @category constructors
 */
export const call = (id: string) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name: "list_items" } })

/**
 * Discovery also exercises numeric and null ids.
 *
 * @category constants
 */
export const discovery = [
  { jsonrpc: "2.0", id: 17, method: "initialize" },
  { jsonrpc: "2.0", id: null, method: "tools/list" }
] as const

/**
 * Replay the old server's status and JSON-RPC envelope for the current CLI.
 *
 * @category constructors
 */
export const oldReply = (id: "empty" | keyof typeof rows | keyof typeof refusals) => {
  const envelope = { jsonrpc: "2.0", id }
  if (id === "revoked" || id === "removed") return Response.json({ ...envelope, error: refusals[id] }, { status: 403 })
  const text = O.getOrThrow(UnknownValue.FromJson.encodeOption(id === "empty" ? [] : rows[id]))
  return Response.json({ ...envelope, result: { content: [{ type: "text", text }] } })
}

/**
 * Identify the failing caller and exchange even when the transport fails.
 *
 * @category formatting
 */
export const diagnostic = ({ revision, fixture }: { readonly revision: string; readonly fixture: string }) =>
  `MCP list_items old caller -> candidate server ${revision} ${fixture}`

/**
 * Find the old tool among any additional tools the server offers.
 *
 * @category predicates
 */
export const checkTool = ({ body, label }: { readonly body: unknown; readonly label: string }) =>
  expect(body, label).toMatchObject({
    result: { tools: expect.arrayContaining([expect.objectContaining(inventory.listed)]) }
  })
