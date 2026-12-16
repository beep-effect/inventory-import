/**
 * Driver-owned opt-in sandbox command.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { runQuickBooksSandbox } from "./QuickBooksSandbox.task.ts"

/**
 * Run the opt-in sandbox authorization and accounting acceptance scenario.
 *
 * @category programs
 */
export const quickBooksSandboxCommand = Command.make(
  "quickbooks-sandbox",
  {
    redirectUri: Flag.String("redirect-uri").pipe(Flag.withDescription("Exact registered HTTP loopback callback URI")),
    confirm: Flag.Boolean("confirm").pipe(
      Flag.withDescription("Opt in to writing a synthetic Customer and revoking the connection"),
      Flag.withDefault(false)
    )
  },
  runQuickBooksSandbox
).pipe(
  Command.withDescription("Run the opt-in sandbox authorization and accounting acceptance scenario"),
  Command.withExamples([
    {
      command: "bun run quickbooks:sandbox --redirect-uri http://localhost:8765/callback --confirm",
      description: "Uses a dedicated registered sandbox connection and leaves a synthetic Customer"
    }
  ])
)
