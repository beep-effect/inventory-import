/**
 * Provider readback must identify the exact key and the Worker receiving the bindings.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { trialWidgetBindingProblem } from "../src/commands/Auth/TrialWidget.rules.ts"

const sitekey = "1x00000000000000000000AA"
const key = { name: "AUTH_TURNSTILE_SITE_KEY", type: "plain_text", text: sitekey } as const
const secret = { name: "AUTH_TURNSTILE_SECRET", type: "secret_text", text: "" } as const
const site = { siteBindings: [key, secret], modelBindings: [], sitekey: O.some(sitekey) }

describe("the trial widget readback", () => {
  it("requires the public key and a secret binding on the website alone", () => {
    assertNone(trialWidgetBindingProblem(site))
    for (const siteBindings of [
      [key],
      [secret],
      [{ ...key, text: "other" }, secret],
      [key, { ...key, name: secret.name }]
    ]) {
      assertSome(
        trialWidgetBindingProblem({ ...site, siteBindings }),
        "The site requires the stage widget's public key and secret binding."
      )
    }
    for (const binding of [key, secret]) {
      assertSome(
        trialWidgetBindingProblem({ ...site, modelBindings: [binding] }),
        "The private model has a Turnstile binding."
      )
    }
    assertNone(trialWidgetBindingProblem({ ...site, siteBindings: [], sitekey: O.none() }))
    assertSome(
      trialWidgetBindingProblem({ ...site, sitekey: O.none() }),
      "The site has an unexpected Turnstile binding."
    )
  })
})
