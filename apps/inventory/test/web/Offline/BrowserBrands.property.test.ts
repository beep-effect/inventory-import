/**
 * The names a browser gives itself. Only one built on Chromium may be offered to keep an import, and a browser that
 * says nothing, or something this page cannot read, is not.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as TestSchema from "effect/testing/TestSchema"

import { BrowserBrands } from "../../../src/web/Offline/values/BrowserBrands.value.ts"

const runs = { runs: 50 }

it("generates only valid values", () => new TestSchema.Asserts(BrowserBrands).arbitrary().verifyGeneration(runs))
it.effect("round-trips", () => new TestSchema.Asserts(BrowserBrands).verifyRoundTripEffect(runs))

it("knows a browser built on Chromium by the engine's name, whatever its own is", () => {
  const named = (brands: ReadonlyArray<string>) => ({ brands: A.map(brands, (brand) => ({ brand, version: "143" })) })
  const answers = A.map(
    [
      named(["Not A Brand", "Chromium", "Google Chrome"]),
      named(["Microsoft Edge", "Chromium"]),
      named(["Chromium"]),
      named(["Google Chrome"]),
      named([]),
      { brands: "Chromium" },
      null
    ],
    BrowserBrands.isChromium
  )
  expect(answers).toEqual([true, true, true, false, false, false, false])
  expect(BrowserBrands.isChromium(void 0)).toBe(false)
})
