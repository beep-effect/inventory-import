/**
 * The scrub fixtures carry every expectation field, and the exact-canary scanner finds runtime canaries and their
 * repeats.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"

import {
  canaryBuilders,
  ConsumerRedactionFixture,
  consumerRedactionFixtures,
  SecretScrubFixture,
  secretScrubFixtures
} from "./fixtures/SecretScrub.fixtures.ts"
import { countCanaries } from "./support/CanaryScan.ts"

describe("secret scrub P0 fixture integrity", () => {
  it("requires every scrub and consumer expectation field", () => {
    assertTrue(A.every(secretScrubFixtures(), SecretScrubFixture.is))
    assertTrue(A.every(consumerRedactionFixtures(), ConsumerRedactionFixture.is))
    strictEqual(A.length(secretScrubFixtures()), 27)
    strictEqual(A.length(consumerRedactionFixtures()), 9)
  })

  it("proves the exact-canary scanner detects runtime values and repeated occurrences", () => {
    const text = A.join(
      A.map(canaryBuilders, (build) => build()),
      " "
    )
    strictEqual(countCanaries(text, canaryBuilders), 3)
    strictEqual(countCanaries(`${text} ${text}`, canaryBuilders), 6)
    strictEqual(countCanaries("[REDACTED]", canaryBuilders), 0)
  })
})
