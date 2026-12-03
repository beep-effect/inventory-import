/**
 * `@beep/identity-next` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $IdentityNextId } from "../src/internal/identity.ts"

describe("@beep/identity-next", () => {
  it("composes its identifiers under its own path", () => {
    expect($IdentityNextId.make("Smoke")).toBe("@beep/identity-next/Smoke")
  })
})
