/**
 * The run count a test reads (`inject("propertyRuns")`) is the type the root declares beside the value it provides
 * (`PropertyRuns`, vitest.shared.ts): one declaration, so the two cannot drift.
 *
 * @packageDocumentation
 */

import { expect, expectTypeOf, it } from "@effect/vitest"

import { inject } from "vitest"

import type { PropertyRuns } from "../../../../vitest.shared.ts"

it("reads the run count as the root declares and provides it", () => {
  const runs = inject("propertyRuns")
  expectTypeOf(runs).toEqualTypeOf<PropertyRuns>()
  // The two counts `PROPERTY_RUNS` names, never widened to any text.
  expectTypeOf<PropertyRuns>().toEqualTypeOf<"full" | "short">()
  expect(["full", "short"]).toContain(runs)
})
