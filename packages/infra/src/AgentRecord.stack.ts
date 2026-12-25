/**
 * The record has a dedicated bucket and an independently invoked stack.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import * as Cloudflare from "@alchemy.run/cloudflare"
import * as Alchemy from "alchemy"
import * as Secrets from "alchemy/Secrets"

import { opEnvReferences } from "./OpReferences.stack.ts"
import { whileDeploymentsArePaused } from "./internal/deploymentsPaused.ts"

const rebuildName = "AGENT_RECORD_REBUILD"
const eraseName = "AGENT_RECORD_ERASE"
const adminName = "AGENT_RECORD_ADMIN"
const loopName = "AGENT_LOOP"

/**
 * The ingest Worker with its daily cron, its private bucket, and the quiet notice's email sender.
 *
 * @category programs
 */
export default whileDeploymentsArePaused(
  Alchemy.Stack(
    "agent-record",
    {
      providers: Cloudflare.providers(),
      state: Cloudflare.state(),
      secrets: [Secrets.DotEnv(), opEnvReferences(() => [adminName, rebuildName, eraseName, loopName])]
    },
    Effect.gen(function* () {
      const bucket = yield* Cloudflare.R2.Bucket("Evidence")
      const admin = yield* Config.Redacted(adminName)
      const rebuild = yield* Config.Redacted(rebuildName)
      const erase = yield* Config.Redacted(eraseName)
      const loop = yield* Config.Redacted(loopName)
      const erasePerson = yield* Config.String("ERASE_PERSON")
      const eraseMachine = yield* Config.String("ERASE_MACHINE")
      const from = yield* Config.String("QUIET_FROM")
      const to = yield* Config.String("QUIET_TO")
      // decision: 2026-12-05-the-quiet-notice-sends-from-a-new-subdomain
      // The sender's domain is its own Email Sending subdomain: Cloudflare adds only that subdomain's records, and
      // keeps no copy of a notice.
      const zone = Cloudflare.Zone.Zone.lookup({ name: yield* Config.String("QUIET_ZONE") })
      yield* Cloudflare.Email.SendingSubdomain("QuietSender", {
        zoneId: zone.zoneId,
        name: A.lastNonEmpty(Str.split(from, "@")),
        previewEnabled: false
      })
      const email = yield* Cloudflare.Email.SendEmail("QUIET_EMAIL", {
        destinationAddress: to,
        allowedSenderAddresses: [from]
      })
      const worker = yield* Cloudflare.Worker("Ingest", {
        main: "./packages/drivers/agent-record-ingest/src/internal/worker.ts",
        compatibility: { date: "2026-11-01", flags: ["nodejs_compat", "enable_request_signal"] },
        crons: ["0 9 * * *"],
        env: {
          EVIDENCE: bucket,
          AGENT_RECORD_ERASE: erase,
          ERASE_PERSON: erasePerson,
          ERASE_MACHINE: eraseMachine,
          AGENT_RECORD_ADMIN: admin,
          AGENT_RECORD_REBUILD: rebuild,
          AGENT_LOOP: loop,
          QUIET_EMAIL: email,
          QUIET_FROM: from,
          QUIET_TO: to
        }
      })
      return { url: worker.url }
    })
  )
)
