/**
 * Only the page and a known request follow a visitor from one exercise view to another.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Str from "effect/String"

import { purchasingPages } from "../../../src/web/Shell/Pages.data.ts"
import { qualificationAddress } from "../../../src/web/Shell/Shell.rules.ts"

describe("the signed-in qualification pages", () => {
  it("keeps the request when opening any of the five views", () => {
    expect(
      A.map(purchasingPages, ({ hash }) => {
        const view = qualificationAddress(`${hash}/RQ-1045`)
        return [view.page.label, view.selected]
      })
    ).toEqual([
      ["Knowledge", "RQ-1045"],
      ["Ontology", "RQ-1045"],
      ["Purchasing", "RQ-1045"],
      ["Lineage", "RQ-1045"],
      ["Decision log", "RQ-1045"]
    ])
  })

  it("carries only the selected request from a receipt or an approval to a sidebar link", () => {
    const receipt = Str.repeat(32)("ac")
    expect(qualificationAddress(`#log/RQ-1043/${receipt}`)).toEqual({ page: purchasingPages[4], selected: "RQ-1043" })
    expect(qualificationAddress(`#knowledge/RQ-1044/${receipt}`)).toEqual({
      page: purchasingPages[0],
      selected: "RQ-1044"
    })
    expect(qualificationAddress(`#lineage/RQ-1043/${receipt}`)).toEqual({
      page: purchasingPages[3],
      selected: "RQ-1042"
    })
  })

  it("does not forward arbitrary text or unknown requests into a link", () => {
    expect(qualificationAddress("#other/RQ-1043")).toEqual({ page: purchasingPages[1], selected: "RQ-1042" })
    expect(qualificationAddress("#lineage/RQ-1046")).toEqual({ page: purchasingPages[3], selected: "RQ-1042" })
    expect(qualificationAddress("#knowledge/unrelated-text")).toEqual({ page: purchasingPages[0], selected: "RQ-1042" })
    expect(qualificationAddress("#log/RQ-1044/unrelated-text")).toEqual({
      page: purchasingPages[4],
      selected: "RQ-1042"
    })
    expect(qualificationAddress("#purchasing/RQ-1043/")).toEqual({ page: purchasingPages[2], selected: "RQ-1042" })
    expect(qualificationAddress("#ontology")).toEqual({ page: purchasingPages[1], selected: "RQ-1042" })
  })
})
