/**
 * Serve two read-only tools over the harness's stdio connection. Send a {@link WitnessSqlRequest}
 * to `witness_sql` or a {@link BriefingSubject} to `get_briefing`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as McpProtocol from "effect/ai/McpProtocol"
import * as McpServer from "effect/ai/McpServer"
import * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"

import { Briefing, BriefingSubject } from "@beep/agent-record-model/Briefing"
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
    .annotate(Tool.OpenWorld, false),
  Tool.make("get_briefing", {
    description: "Read the prebuilt briefing for a package or skill in this repository.",
    parameters: BriefingSubject,
    success: Briefing,
    failure: WitnessSqlRefused
  })
    .annotate(Tool.Readonly, true)
    .annotate(Tool.OpenWorld, false)
)

/**
 * Serve SQL through the command's {@link WitnessSqlShape} reader. For a package or skill
 * named by {@link BriefingSubject}, return its prebuilt {@link Briefing}.
 *
 * @category programs
 */
export const serveWitness = (
  reader: WitnessSqlShape & {
    readonly briefing: (subject: BriefingSubject) => Effect.Effect<Briefing, WitnessSqlRefused>
  }
) =>
  McpServer.layerStdio({
    name: "agent-briefings",
    version: "0.0.0",
    protocols: [McpProtocol.v2025_11_25, McpProtocol.v2025_06_18, McpProtocol.v2025_03_26, McpProtocol.v2024_11_05],
    onStdinEnd: "interrupt",
    registrations: McpServer.toolkit(toolkit).pipe(
      Layer.provide(toolkit.toLayer({ witness_sql: reader.query, get_briefing: reader.briefing }))
    )
  }).pipe(Layer.launch, Effect.asVoid)
