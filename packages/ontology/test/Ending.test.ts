/**
 * How a failed run of the ontology's CLI ends: a gate that has said its lines adds nothing, anything else is printed
 * whole.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { endingText } from "../src/Ending.rules.ts"
import { GateFailed } from "../src/Reason.service.ts"

describe("the CLI's one ending", () => {
  it("says nothing more for a gate that printed its own lines, or for an interrupt", () => {
    assertNone(GateFailed.make({ gate: "reason" }).pipe(Cause.fail, endingText))
    assertNone(Cause.interrupt().pipe(endingText))
  })

  it("prints a failure no gate worded, and a defect, whole", () => {
    const failure = Cause.fail("a file could not be written").pipe(endingText, O.getOrThrow)
    const defect = Cause.die("no home folder").pipe(endingText, O.getOrThrow)
    expect(Str.includes("a file could not be written")(failure)).toBe(true)
    expect(Str.includes("no home folder")(defect)).toBe(true)
  })

  it("prints the whole cause when a defect stands beside a gate's failure", () => {
    const both = Cause.combine(Cause.fail(GateFailed.make({ gate: "reason" })), Cause.die("stopped"))
    expect(O.map(endingText(both), Str.includes("stopped"))).toEqual(O.some(true))
  })
})
