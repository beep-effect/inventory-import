/**
 * `@beep/browser` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $BrowserId } from "../src/internal/identity.ts"

describe("@beep/browser", () => {
  it("composes its identifiers under its own path", () => {
    expect($BrowserId.make("Smoke")).toBe("@beep/browser/Smoke")
  })
})
