/**
 * The ids a session is named by: every thread id T3 hands out decodes, and nothing that could close a quoted literal
 * does.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"

import { SessionKey } from "../src/commands/Pr/Provenance.schema.ts"

describe("SessionKey", () => {
  it("decodes a thread id T3 gives a thread an agent made, and a delegated child's", () => {
    const launched = "mcp:launch:c58b94bbdd87d053ff655d7600a0b9f8695e783815bf0bb53b1ac977a0ff86f1"
    const delegated =
      "thread:delegated-task:command%3Amcp%3Ac30efb3f-18b8-49c7-9552-091669ebca98%3Adelegate-task%3Af90733f7"
    assertSome(SessionKey.decodeOption(launched), launched)
    assertSome(SessionKey.decodeOption(delegated), delegated)
    assertSome(SessionKey.decodeOption("a5ca845d-8446-4dad-8dbd-83dc689acd91"), "a5ca845d-8446-4dad-8dbd-83dc689acd91")
  })

  it("refuses a quote, a space, a backtick and a leading mark", () => {
    assertNone(SessionKey.decodeOption("a'b"))
    assertNone(SessionKey.decodeOption("a b"))
    assertNone(SessionKey.decodeOption("a`b"))
    assertNone(SessionKey.decodeOption(":launch"))
  })
})
