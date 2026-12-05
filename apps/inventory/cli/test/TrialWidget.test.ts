/**
 * Provider readback must identify the exact stage hostname, key and Worker receiving the bindings.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { matchesTrialWidget, trialWidgetBindingProblem } from "../src/commands/Auth/TrialWidget.rules.ts"

const sitekey = "trial-public-key"
const hostname = "inventory-website-auth-integration-example.trial.workers.dev"
const key = { name: "AUTH_TURNSTILE_SITE_KEY", type: "plain_text", text: sitekey } as const
const secret = { name: "AUTH_TURNSTILE_SECRET", type: "secret_text", text: "" } as const
const site = { siteBindings: [key, secret], modelBindings: [], sitekey: O.some(sitekey) }

describe("the trial widget readback", () => {
  it("requires the public key and a secret binding on the website alone", () => {
    expect(trialWidgetBindingProblem(site)).toEqual(O.none())
    for (const siteBindings of [
      [key],
      [secret],
      [{ ...key, text: "other" }, secret],
      [key, { ...key, name: secret.name }]
    ]) {
      expect(O.isSome(trialWidgetBindingProblem({ ...site, siteBindings }))).toBe(true)
    }
    for (const binding of [key, secret]) {
      expect(O.isSome(trialWidgetBindingProblem({ ...site, modelBindings: [binding] }))).toBe(true)
    }
    expect(trialWidgetBindingProblem({ ...site, siteBindings: [], sitekey: O.none() })).toEqual(O.none())
    expect(O.isSome(trialWidgetBindingProblem({ ...site, sitekey: O.none() }))).toBe(true)
  })

  it("checks the provider's key, sole allowed hostname, challenge mode and clearance", () => {
    const widget = { sitekey, domains: [hostname], mode: "managed" as const, clearanceLevel: "no_clearance" as const }
    expect(matchesTrialWidget({ widget, sitekey, hostname })).toBe(true)
    for (const drift of [
      { sitekey: "other" },
      { domains: [] },
      { domains: ["other.workers.dev"] },
      { domains: [hostname, "other.workers.dev"] },
      { mode: "invisible" as const },
      { clearanceLevel: "interactive" as const }
    ]) {
      expect(matchesTrialWidget({ widget: { ...widget, ...drift }, sitekey, hostname })).toBe(false)
    }
  })
})
