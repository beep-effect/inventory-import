/**
 * Public Alchemy identifiers passed from the hosted apply to its provider readback.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { JsonValue } from "@beep/schema/Wire"

import { CommandFailed } from "../src/Cli.errors.ts"
import { stateDocument, trialOutputLines } from "../src/commands/Auth/AuthTrialOutputs.command.ts"

const site = "inventory-website-auth-integration"
const input = {
  stage: "auth-integration",
  url: `https://${site}.elpresidank.workers.dev`,
  authSiteWorker: site,
  authModelWorker: "inventory-modelworker-auth-int2va5ghs6nvvqdggi65e2n25w",
  authProjectId: "empty-bread-23757305",
  authBranchId: "br-square-mud-ambs9o97",
  authParentBranchId: "br-billowing-frost-amctp3mw",
  authHyperdriveId: "ee2cc38ad5064ea49168b13ea725659d",
  authRosterId: "9cf7c97c-489d-497e-aed7-016ad60c1911",
  authTurnstileSiteKey: "1x00000000000000000000AA",
  model: "the rules answer",
  signUp: "closed",
  telemetry: "kept in Cloudflare",
  opens: "for anyone; sign-in is the lock",
  testAccountPassword: "none: this stage has no test account"
}
const invalid = CommandFailed.make({ message: "The Alchemy outputs do not identify the expected workers.dev trial." })

/** Alchemy's log record that `alchemy state read … > first.json` wrote to stdout in run 48313081741. */
const logLine =
  "[13:32:47.120] INFO: Cloudflare: using environment variables (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_API_TOKEN)."

it.effect(
  "reads the stage output below Alchemy's own log lines and carries only the trial identifiers",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed | S.SchemaError> {
    const plain = yield* JsonValue.FromJson.encodeEffect(input)
    // The document as written: the log record on stdout, then the JSON Alchemy printed.
    const lines = yield* trialOutputLines({ json: `${logLine}\n${plain}\n` })
    expect(lines).toEqual([
      `AUTH_INTEGRATION_SITE_WORKER=${site}`,
      "AUTH_INTEGRATION_MODEL_WORKER=inventory-modelworker-auth-int2va5ghs6nvvqdggi65e2n25w",
      `AUTH_INTEGRATION_TURNSTILE_HOST=${site}.elpresidank.workers.dev`,
      "AUTH_INTEGRATION_PROJECT_ID=empty-bread-23757305",
      "AUTH_INTEGRATION_BRANCH_ID=br-square-mud-ambs9o97",
      "AUTH_INTEGRATION_PARENT_ID=br-billowing-frost-amctp3mw",
      "AUTH_INTEGRATION_HYPERDRIVE_ID=ee2cc38ad5064ea49168b13ea725659d",
      "AUTH_INTEGRATION_ROSTER_ID=9cf7c97c-489d-497e-aed7-016ad60c1911",
      "AUTH_INTEGRATION_TURNSTILE_SITE_KEY=1x00000000000000000000AA"
    ])
    const bare = yield* trialOutputLines({ json: plain })
    expect(bare).toEqual(lines)
  })
)

it("keeps the JSON document and refuses any other text above it", () => {
  assertSome(stateDocument('[13:32:47.120] WARN: slow\n{\n  "stage": "x"\n}'), '{\n  "stage": "x"\n}')
  assertNone(stateDocument('Refreshing credentials\n{\n  "stage": "x"\n}'))
  assertNone(stateDocument("[13:32:47.120] INFO: no document"))
})

it.effect(
  "refuses the generated site name, another site, a real widget key, identical branches and multiline IDs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    for (const change of [
      {
        url: "https://inventory-website-auth-integration-anqkl64rv7flnbhp.elpresidank.workers.dev",
        authSiteWorker: "inventory-website-auth-integration-anqkl64rv7flnbhp"
      },
      { url: "https://unrelated.elpresidank.workers.dev" },
      { stage: "staging" },
      { authTurnstileSiteKey: "0x4AAAAAAAreal-widget" },
      { authParentBranchId: input.authBranchId },
      { authRosterId: "fixture\nEXTRA=value" }
    ]) {
      const json = yield* JsonValue.FromJson.encodeEffect({ ...input, ...change })
      const refused = yield* trialOutputLines({ json }).pipe(Effect.result)
      assertFailure(refused, invalid)
    }
  })
)
