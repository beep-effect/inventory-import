/**
 * Kit pins: the `@beep/mcp-kit` package version, the stateless MCP protocol
 * revision the kit targets, and the two protocol lists a kit host chooses from.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as McpProtocol from "effect/ai/McpProtocol"

/**
 * Current `@beep/mcp-kit` package version, used as the default client
 * `clientInfo.version`.
 *
 * **Details**
 *
 * Mirrors the `version` field of this package's `package.json`, which is the
 * source of truth; the package's `Version` test guards the equality.
 *
 * **Example** (Read the package version)
 *
 * ```ts
 * import { VERSION } from "@beep/mcp-kit/Version"
 *
 * VERSION // => "0.0.0"
 * ```
 *
 * @category constants
 */
export const VERSION = "0.0.0" as const

/**
 * The MCP protocol revision the kit targets: the stateless `2026-07-28`
 * revision (`server/discover`, no `initialize`, no session id).
 *
 * **Example** (Read the protocol pin)
 *
 * ```ts
 * import { MCP_PROTOCOL_VERSION } from "@beep/mcp-kit/Version"
 *
 * MCP_PROTOCOL_VERSION // => "2026-07-28"
 * ```
 *
 * @category constants
 */
export const MCP_PROTOCOL_VERSION = McpProtocol.v2026_07_28.protocolVersion

/**
 * Protocol list for a kit host only stateless clients reach: the stateless
 * `2026-07-28` adapter alone.
 *
 * **Details**
 *
 * Hosts pass this to `McpServer.layerStdio` / `McpServer.layerHttp` instead
 * of spelling the adapter list themselves, so no host carries its own
 * literal and no host mixes a session-era adapter into the list by accident.
 *
 * **Gotchas**
 *
 * A host on this list answers a classic `initialize` with `-32022` and never
 * starts under a handshake client such as Claude Desktop. A host such a
 * client launches passes {@link handshakeMcpProtocols} instead.
 *
 * **Example** (Count the stateless adapters)
 *
 * ```ts
 * import { statelessMcpProtocols } from "@beep/mcp-kit/Version"
 *
 * statelessMcpProtocols.length // => 1
 * ```
 *
 * @category constants
 */
export const statelessMcpProtocols: A.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> = [McpProtocol.v2026_07_28]

/**
 * Protocol list for a kit host a handshake client launches: the stateless
 * `2026-07-28` adapter first, then every handshake-era adapter.
 *
 * **Details**
 *
 * Use this for any host that Claude Desktop, or another client that opens
 * with a classic `initialize` request, starts. The stateless adapter comes
 * first, so it stays the default for clients that send no handshake:
 * `server/discover` and metadata-carrying tool calls work exactly as they do
 * under {@link statelessMcpProtocols}, which stays the list for hosts only
 * stateless clients reach.
 *
 * **Gotchas**
 *
 * Claude Desktop opens every server with `initialize`. A host that lists only
 * the stateless adapter answers "initialize is not supported by the
 * configured MCP protocols" and never starts. Do not narrow a host from this
 * list to the stateless one without proving the result against a real Claude
 * Desktop install.
 *
 * **Example** (List the protocol revisions a handshake host serves)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { handshakeMcpProtocols } from "@beep/mcp-kit/Version"
 *
 * handshakeMcpProtocols.pipe(A.map((protocol) => protocol.protocolVersion))
 * // => ["2026-07-28", "2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
 * ```
 *
 * @category constants
 */
export const handshakeMcpProtocols: A.NonEmptyReadonlyArray<McpProtocol.ProtocolAdapter> = [
  McpProtocol.v2026_07_28,
  McpProtocol.v2025_11_25,
  McpProtocol.v2025_06_18,
  McpProtocol.v2025_03_26,
  McpProtocol.v2024_11_05
]
