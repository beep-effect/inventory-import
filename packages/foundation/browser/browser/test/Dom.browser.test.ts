/**
 * The DOM's nullable reads as Options. The rule that would hurt if wrong: a read that finds nothing is none, never a
 * null handed on, and a present empty value (an empty search parameter) is still some. Node has no document, so the
 * page is a stand-in where a read needs one; the selectors are the callers' and are tested where they are.
 *
 * @packageDocumentation
 */

import { afterEach, describe, expect, it, vi } from "@effect/vitest"
import * as O from "effect/Option"

import { byId, parameter, portalTarget, refCallback } from "@beep/browser/Dom.browser"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("the DOM's reads", () => {
  it("tell a missing search parameter from an empty one", () => {
    const params = new URLSearchParams("import=&row=12")
    expect(parameter("row")(params)).toStrictEqual(O.some("12"))
    expect(parameter("import")(params)).toStrictEqual(O.some(""))
    expect(parameter("sheet")(params)).toStrictEqual(O.none())
  })

  it("find an element by its id only where the page has it", () => {
    const found = { id: "match" }
    vi.stubGlobal("document", { getElementById: (id: string) => (id === "match" ? found : null) })
    expect(byId("match")).toStrictEqual(O.some(found))
    expect(byId("elsewhere")).toStrictEqual(O.none())
  })

  it("give none for a shell slot not mounted yet, and for React's null at a ref callback", () => {
    expect(portalTarget(null)).toStrictEqual(O.none())
    const seen = refCallback((node: O.Option<Element>) =>
      O.match(node, { onNone: () => "gone", onSome: () => "mounted" })
    )
    expect(seen(null)).toBe("gone")
  })
})
