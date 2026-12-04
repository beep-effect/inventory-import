/**
 * Expose exactly one read-only tool on the harness's stdio connection.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as McpProtocol from "effect/ai/McpProtocol"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import type { WitnessSqlShape } from "@beep/agent-record-model/WitnessSql"
import { WitnessSqlRefused, WitnessSqlRequest, WitnessSqlResult } from "@beep/agent-record-model/WitnessSql"

const toolkit = Toolkit.make(
  Tool.make("witness_sql", {
    description:
      "Run one read-only SELECT over the Witness tables for the enrolled repository. Returns up to 200 rows.",
    parameters: WitnessSqlRequest,
    success: WitnessSqlResult,
    failure: WitnessSqlRefused
  })
    .annotate(Tool.Readonly, true)
    .annotate(Tool.OpenWorld, false)
)

/**
 * Serve SQL over the reader supplied by the local command.
 *
 * @category programs
 */
export const serveWitness = (reader: WitnessSqlShape) =>
  McpServer.layerStdio({
    name: "agent-briefings",
    version: "0.0.0",
    protocols: [McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2025_03_26, McpProtocol.v2024_11_05],
    onStdinEnd: "interrupt",
    registrations: McpServer.toolkit(toolkit).pipe(Layer.provide(toolkit.toLayer({ witness_sql: reader.query })))
  }).pipe(Layer.launch, Effect.asVoid)
