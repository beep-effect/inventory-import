/**
 * The production identity check's list (scripts/production-identity-markers.mjs), held without a build: a bundle
 * text that carries a model's test session is refused, and one that carries none is let through. A test session gives
 * a member with no sign-in, so the one thing not to break is that the site's build fails on it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { markers, markersIn } from "../../scripts/production-identity-markers.mjs"

/** Minified code as a bundle holds it: names shortened, the strings a Layer carries when it runs kept. */
const bundled = (carried: string) => `const a=(e)=>t.pipe(n("session","${carried}"));export{a as b}`

describe("the production identity check", () => {
  it("refuses a bundle that carries a session given by a test", () => {
    expect(markersIn(bundled("session given by a test, with no sign-in"))).toEqual([
      "session given by a test, with no sign-in"
    ])
  })

  it("refuses a bundle that carries the header a test session reads", () => {
    expect(markersIn(bundled("x-test-person"))).toEqual(["x-test-person"])
  })

  it("lets through a bundle that carries none of its markers", () => {
    expect(markersIn(bundled("Sign in to continue."))).toEqual([])
  })

  it("refuses each marker of its list", () => {
    expect(A.flatMap(markers, (marker) => markersIn(bundled(marker)))).toEqual(markers)
  })
})
