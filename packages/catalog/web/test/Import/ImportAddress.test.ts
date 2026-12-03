/**
 * Where an import and its step sit in the address, read and written: the address a link or a refresh lands on
 * (`/?import=<id>&step=<step>`), the four steps in the order the page shows them, and what an address names.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { importAddress, importInAddress, stepInAddress } from "@inventory/catalog-web/Import/ImportAddress.rules"
import { ImportStep } from "@inventory/catalog-web/Import/values/ImportStep.value"

const id = ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60")

describe("the address of an import's step", () => {
  it("is the first screen's path with the import and the step, in that order", () => {
    expect(importAddress(id, "review")).toBe("/?import=0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60&step=review")
    expect(importAddress(id, "result")).toBe("/?import=0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60&step=result")
  })

  it("takes the step first where a list builds many addresses", () => {
    expect(pipe(id, importAddress("upload"))).toBe("/?import=0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c60&step=upload")
  })

  it("is read back as the import and the step it was written with", () => {
    A.forEach(ImportStep.literals, (step) => {
      const search = new URL(importAddress(id, step), "http://localhost").searchParams
      expect(importInAddress(search)).toEqual({ id: O.some(id), malformed: false })
      expect(stepInAddress(search)).toEqual(O.some(step))
    })
  })
})

describe("the steps an address can name", () => {
  it("are the four the page shows, in its order, spelled as the address writes them", () => {
    expect(ImportStep.literals).toEqual(["upload", "match", "review", "result"])
    assertTrue(S.is(ImportStep)("match"))
    assertFalse(S.is(ImportStep)("Match"))
  })

  it("name no step for any other word, nor for a step in another case", () => {
    expect(stepInAddress(new URLSearchParams("step=Review"))).toEqual(O.none())
    expect(stepInAddress(new URLSearchParams("step=results"))).toEqual(O.none())
  })
})
