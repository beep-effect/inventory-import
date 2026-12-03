/**
 * `@beep/locale` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $LocaleId } from "../src/internal/identity.ts"

describe("@beep/locale", () => {
  it("composes its identifiers under its own path", () => {
    expect($LocaleId.make("Smoke")).toBe("@beep/locale/Smoke")
  })
})
