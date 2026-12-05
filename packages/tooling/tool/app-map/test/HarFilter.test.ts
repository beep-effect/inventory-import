/**
 * Only classified network authorities and ordinary routes may enter a recording.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as O from "effect/Option"

import { harUrlFilter } from "../src/Har.rules.ts"

const policy = {
  hosts: ["app.test", "auth.test"] as const,
  denyPaths: ["/private"],
  capture: { denyRoutes: ["/sign-in/"], denyDialogs: [], maskFields: [] }
}

describe("HAR selection", () => {
  it("keeps a legacy target closed until its recording hosts are named", () => {
    assertNone(harUrlFilter(policy))
  })
  it("matches allowed authorities and treats denied paths as route subtrees", () => {
    const filter = harUrlFilter({
      ...policy,
      capture: { ...policy.capture, recordHosts: ["app.test", "unlisted.test"] }
    })
    const accepts = (url: string) => O.exists(filter, (pattern) => pattern.test(url))
    expect(accepts("https://app.test/orders?detail=1")).toBe(true)
    expect(accepts("https://app.test/sign-instructions")).toBe(true)
    for (const url of [
      "https://auth.test/session",
      "https://unlisted.test/orders",
      "https://app.test.extra/orders",
      "https://app.test:8443/orders",
      "https://app.test/sign-in?next=/",
      "https://app.test/private/child",
      "https://app.test/private%2fchild",
      "https://app.test//sign-in"
    ])
      expect(accepts(url)).toBe(false)
  })
})
