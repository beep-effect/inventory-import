/**
 * Checks that {@link integrationSwitches} permits Cloudflare's always-pass {@link turnstileTestKeys} and the
 * plugin routes only on the integration stage's pinned site.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"

import {
  IntegrationSwitches,
  integrationSiteWorker,
  integrationSwitches,
  turnstileTestKeys
} from "@inventory/access-host/IntegrationStage"

const integration = `https://${integrationSiteWorker}.elpresidank.workers.dev`
const keys = { sitekey: turnstileTestKeys.siteKey, secret: turnstileTestKeys.secret }
const refusedElsewhere = "Only the integration stage's own site may carry the Turnstile test keys or the plugin routes."

it("turns both switches on for the pinned integration site", () => {
  assertSuccess(
    integrationSwitches({ baseURL: integration, ...keys, pluginRoutes: "on" }),
    IntegrationSwitches.make({ testKeys: true, pluginRoutes: true })
  )
})

it("leaves both off when nothing is bound, on any site", () => {
  for (const baseURL of [integration, "https://inventory.beep-effect.com", undefined]) {
    assertSuccess(
      integrationSwitches({ baseURL, sitekey: undefined, secret: undefined, pluginRoutes: undefined }),
      IntegrationSwitches.off
    )
  }
})

it("refuses a staging or production config that carries the test site key or the plugin routes", () => {
  for (const baseURL of [
    "https://inventory.beep-effect.com",
    "https://staging.inventory.beep-effect.com",
    // The old generated name of the trial is not the pinned site.
    "https://inventory-website-auth-integration-anqkl64rv7flnbhp.elpresidank.workers.dev",
    `http://${integrationSiteWorker}.elpresidank.workers.dev`,
    undefined
  ]) {
    assertFailure(integrationSwitches({ baseURL, ...keys, pluginRoutes: undefined }), refusedElsewhere)
    assertFailure(
      integrationSwitches({ baseURL, sitekey: undefined, secret: undefined, pluginRoutes: "on" }),
      refusedElsewhere
    )
  }
})

it("refuses one test key without the other and any other plugin-routes value", () => {
  assertFailure(
    integrationSwitches({ baseURL: integration, sitekey: keys.sitekey, secret: "real-secret", pluginRoutes: "on" }),
    "The Turnstile test keys are bound only as a pair."
  )
  assertFailure(
    integrationSwitches({ baseURL: integration, ...keys, pluginRoutes: "true" }),
    "AUTH_TRIAL_PLUGIN_ROUTES is either on or unset."
  )
  expect(turnstileTestKeys.siteKey).toBe("1x00000000000000000000AA")
})
