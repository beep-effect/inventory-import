/**
 * Test fixture for `McpServerClient`.
 *
 * **Details**
 *
 * `McpServer.McpServer.layer` is typed as providing `McpServer | McpServerClient`,
 * but it only builds `McpServer`, so any test that drives `server.callTool`
 * directly (rather than through a transport, whose middleware provides the
 * caller per request) dies with `Service not found` unless it supplies its own.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as McpSchema from "effect/ai/McpSchema"

import { $I } from "../../src/internal/identity.ts"

/**
 * A test dereferenced the fixture caller's reverse client, which it never holds.
 *
 * @see {@link FixtureClientDereferenced.Encoded} for the `_tag` field
 * @category errors
 */
export class FixtureClientDereferenced extends S.TaggedError<
  FixtureClientDereferenced,
  { readonly brand: unique symbol }
>($I.id("FixtureClientDereferenced"))(
  "FixtureClientDereferenced",
  {},
  { description: "A test dereferenced the fixture caller's reverse client, which it never holds." }
) {}

export declare namespace FixtureClientDereferenced {
  /**
   * Encoded representation of {@link FixtureClientDereferenced}.
   *
   * @see {@link FixtureClientDereferenced} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FixtureClientDereferenced"
  }
}

const fixtureClientInfo = { name: "mcp-kit-test-client", version: "0.0.0" }

/**
 * Builds a stub caller identity for `clientId`.
 *
 * @category constructors
 */
export const makeStubMcpClient = (clientId: number) =>
  McpSchema.McpServerClient.of({
    clientId,
    protocolVersion: "2025-06-18",
    clientCapabilities: {},
    clientInfo: fixtureClientInfo,
    getClient: Effect.die(FixtureClientDereferenced.make({})),
    initializePayload: McpSchema.Initialize.payloadSchema.make({
      capabilities: {},
      clientInfo: fixtureClientInfo,
      protocolVersion: "2025-06-18"
    })
  })

/**
 * Layer supplying the default stub caller, for suites that only need
 * `callTool` to dispatch rather than to assert on a specific caller identity.
 *
 * @category layers
 */
export const StubMcpClientLayer = Layer.succeed(McpSchema.McpServerClient, makeStubMcpClient(1))
