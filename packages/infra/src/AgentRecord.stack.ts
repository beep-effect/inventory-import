/**
 * The record has a dedicated bucket and an independently invoked stack.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import * as Secrets from "alchemy/Secrets"

import { opEnvReferences } from "./OpReferences.stack.ts"

const rebuildName = "AGENT_RECORD_REBUILD"
const adminName = "AGENT_RECORD_ADMIN"

/** The ingest Worker and its private bucket. */
export default Alchemy.Stack(
  "agent-record",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
    secrets: [Secrets.DotEnv(), opEnvReferences(() => [adminName, rebuildName])]
  },
  Effect.gen(function* () {
    const bucket = yield* Cloudflare.R2.Bucket("Evidence")
    const admin = yield* Config.Redacted(adminName)
    const rebuild = yield* Config.Redacted(rebuildName)
    const worker = yield* Cloudflare.Worker("Ingest", {
      main: "./packages/drivers/agent-record-ingest/src/internal/Worker.ts",
      compatibility: { date: "2026-11-01", flags: ["nodejs_compat", "enable_request_signal"] },
      env: { EVIDENCE: bucket, AGENT_RECORD_ADMIN: admin, AGENT_RECORD_REBUILD: rebuild }
    })
    return { url: worker.url }
  })
)
