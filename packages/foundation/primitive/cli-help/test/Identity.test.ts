/**
 * `@beep/cli-help` resolves and its identity composes: the package's first test, from before it held
 * code of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"

import { $CliHelpId } from "../src/internal/identity.ts"

describe("@beep/cli-help", () => {
  it("composes its identifiers under its own path", () => {
    expect($CliHelpId.make("Smoke")).toBe("@beep/cli-help/Smoke")
  })
})
