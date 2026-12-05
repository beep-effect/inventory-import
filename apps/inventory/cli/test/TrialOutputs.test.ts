/**
 * Public Alchemy identifiers passed to the two hosted applies and their provider readback.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { JsonValue } from "@beep/schema/Wire"

import { CommandFailed } from "../src/Cli.errors.ts"
import { trialOutputLines } from "../src/commands/Auth/AuthTrialOutputs.command.ts"

const site = "inventory-website-auth-integration-test"
const input = {
  stage: "auth-integration",
  url: `https://${site}.preview-test.workers.dev`,
  authSiteWorker: site,
  authModelWorker: "inventory-modelworker-auth-test",
  authProjectId: "project-id",
  authBranchId: "branch-id",
  authParentBranchId: "parent-id",
  authHyperdriveId: "hyperdrive-id",
  authRosterId: "roster-id"
}
const invalid = CommandFailed.make({ message: "The Alchemy outputs do not identify the expected workers.dev trial." })

it.effect(
  "carries only the trial identifiers and binds the second apply to its widget",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed | S.SchemaError> {
    const first = yield* JsonValue.FromJson.encodeEffect({ ...input, unrelated: "private-extra" })
    const lines = yield* trialOutputLines({ json: first, widget: false })
    expect(lines).toEqual([
      `AUTH_INTEGRATION_SITE_WORKER=${site}`,
      "AUTH_INTEGRATION_MODEL_WORKER=inventory-modelworker-auth-test",
      `AUTH_INTEGRATION_TURNSTILE_HOST=${site}.preview-test.workers.dev`,
      "AUTH_INTEGRATION_PROJECT_ID=project-id",
      "AUTH_INTEGRATION_BRANCH_ID=branch-id",
      "AUTH_INTEGRATION_PARENT_ID=parent-id",
      "AUTH_INTEGRATION_HYPERDRIVE_ID=hyperdrive-id",
      "AUTH_INTEGRATION_ROSTER_ID=roster-id"
    ])
    const second = yield* JsonValue.FromJson.encodeEffect({ ...input, authTurnstileSiteKey: "widget-key" })
    const widget = yield* trialOutputLines({ json: second, widget: true })
    expect(widget).toContain("AUTH_INTEGRATION_TURNSTILE_SITE_KEY=widget-key")
    const missing = yield* trialOutputLines({ json: first, widget: true }).pipe(Effect.result)
    assertFailure(missing, invalid)
  })
)

it.effect(
  "refuses unrelated sites, identical branches and multiline IDs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    for (const change of [
      { url: "https://unrelated.preview-test.workers.dev" },
      { stage: "staging" },
      { authParentBranchId: input.authBranchId },
      { authRosterId: "fixture\nEXTRA=value" }
    ]) {
      const value = yield* JsonValue.FromJson.encodeEffect({ ...input, ...change })
      const refused = yield* trialOutputLines({ json: value, widget: false }).pipe(Effect.result)
      assertFailure(refused, invalid)
    }
  })
)
