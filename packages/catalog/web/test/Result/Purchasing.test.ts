/**
 * Explain a refused handoff in the Result step.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import { purchasingProblem } from "@inventory/catalog-web/Result/ResultWords.rules"

it("only asks the person to check saved items when the batch changed", () => {
  expect(purchasingProblem(401)).toContain("Sign in again")
  expect(purchasingProblem(403)).toContain("edit items")
  expect(purchasingProblem(409)).toContain("three sample items")
  expect(purchasingProblem(429)).toContain("Too many attempts")
  expect(purchasingProblem(502)).toBe("Purchasing could not open. Try again in a minute.")
  expect(purchasingProblem(503)).toBe(purchasingProblem(502))
})
