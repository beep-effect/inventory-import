/**
 * Which step the import page draws, which steps the person can reach, and where a picked step takes them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { importAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { importStepOf, stepAddress, stepReachable } from "@inventory/catalog-web/Import/ImportPage.rules"

import { importId } from "../support/catalog.ts"

const open = { named: true, loaded: true, imported: false }
const waiting = { named: true, loaded: false, imported: false }

describe("the import page's steps", () => {
  it("draws Upload for no import named, or when the address asks for it", () => {
    expect(importStepOf({ named: false, loaded: false, imported: false, malformed: false, wanted: O.none() })).toBe(
      "upload"
    )
    expect(importStepOf({ ...open, malformed: false, wanted: O.some("upload") })).toBe("upload")
  })

  it("says a malformed address on the step it asked for", () => {
    const named = { named: false, loaded: false, imported: false, malformed: true }
    expect(importStepOf({ ...named, wanted: O.some("result") })).toBe("result")
    expect(importStepOf({ ...named, wanted: O.none() })).toBe("review")
  })

  it("lets the address decide while the import is on its way", () => {
    expect(importStepOf({ ...waiting, malformed: false, wanted: O.some("match") })).toBe("match")
    expect(importStepOf({ ...waiting, malformed: false, wanted: O.some("result") })).toBe("result")
    expect(importStepOf({ ...waiting, malformed: false, wanted: O.none() })).toBe("review")
  })

  it("draws the result of a confirmed import, whatever the address asks", () => {
    expect(importStepOf({ ...open, imported: true, malformed: false, wanted: O.some("match") })).toBe("result")
    expect(importStepOf({ ...open, malformed: false, wanted: O.some("match") })).toBe("match")
    expect(importStepOf({ ...open, malformed: false, wanted: O.some("result") })).toBe("review")
  })

  it("reaches Upload always, the result only once confirmed, and Match and Review only while open", () => {
    expect(stepReachable({ ...waiting, value: "upload" })).toBe(true)
    expect(stepReachable({ ...waiting, value: "review" })).toBe(false)
    expect(stepReachable({ ...open, value: "review" })).toBe(true)
    expect(stepReachable({ ...open, value: "result" })).toBe(false)
    expect(stepReachable({ ...open, imported: true, value: "result" })).toBe(true)
  })

  it("takes a picked step to its address", () => {
    expect(stepAddress({ importId: O.none(), to: "upload" })).toEqual(O.some("/"))
    expect(stepAddress({ importId: O.none(), to: "review" })).toEqual(O.none())
    expect(stepAddress({ importId: O.some(importId), to: "match" })).toEqual(O.some(importAddress(importId, "match")))
  })
})
