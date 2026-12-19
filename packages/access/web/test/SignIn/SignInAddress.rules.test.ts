/**
 * Each signed-out view has its own address, and a return address is followed only when
 * {@link isSafeReturn} accepts it as a path on this site.
 *
 * decision: 2026-12-16-each-signed-out-view-has-its-own-address
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"

import {
  addressOfForm,
  addressOfView,
  formOfPath,
  isSafeReturn,
  leavingSignIn,
  returnAddressOf,
  viewOfPath
} from "../../src/SignIn/SignInAddress.rules.ts"

const at = (address: string) => {
  const url = new URL(address, "https://inventory.test")
  return { path: url.pathname, params: url.searchParams }
}

describe("the view an address opens", () => {
  it.each([
    ["/sign-in/code", "EmailCode"],
    ["/sign-in/work-account", "WorkAccount"],
    ["/sign-in/reset-password", "ResetPassword"],
    ["/sign-in/verify-address", "VerifyAddress"],
    ["/sign-in/handoff", "Handoff"],
    ["/sign-in/second-factor", "SecondFactor"],
    ["/items", "Password"],
    ["/sign-in", "Password"],
    ["/sign-in/nothing-here", "Password"]
  ])("%s opens %s", (path, view) => {
    expect(viewOfPath(path)).toBe(view)
  })

  it("opens the sign-up form at /sign-up only", () => {
    expect(formOfPath("/sign-up")).toBe("SignUp")
    expect(formOfPath("/sign-in/code")).toBe("SignIn")
    expect(formOfPath("/items")).toBe("SignIn")
  })
})

describe("a return address", () => {
  it("drops a decoded tab between the two slashes of a network address", () => {
    expect(returnAddressOf(at("/sign-in/code?to=%2F%09%2Felsewhere.test"))).toBe("/")
  })

  it.each(["/items", "/items?search=oak", "/people"])("follows %s, a path of this site", (to) => {
    expect(isSafeReturn(to)).toBe(true)
  })

  it.each([
    "https://elsewhere.test/",
    "//elsewhere.test/",
    "/\\elsewhere.test",
    "/\t/elsewhere.test",
    "/\n/elsewhere.test",
    "/\r/elsewhere.test",
    "/items/../sign-in/code",
    "/sign-in#step",
    "javascript:alert(1)",
    "items",
    "/sign-in/code",
    "/sign-up?to=/items"
  ])("refuses %s", (to) => {
    expect(isSafeReturn(to)).toBe(false)
  })
})

describe("opening a view", () => {
  it("carries where the person was going", () => {
    expect(addressOfView({ view: "EmailCode", at: at("/items?search=oak") })).toBe(
      "/sign-in/code?to=%2Fitems%3Fsearch%3Doak"
    )
  })

  it("keeps the return address from one view to the next", () => {
    expect(addressOfView({ view: "ResetPassword", at: at("/sign-in/code?to=%2Fitems") })).toBe(
      "/sign-in/reset-password?to=%2Fitems"
    )
  })

  it("leaves the first page out of the address", () => {
    expect(addressOfView({ view: "Handoff", at: at("/") })).toBe("/sign-in/handoff")
  })

  it("goes back to where the person was going for the password form", () => {
    expect(addressOfView({ view: "Password", at: at("/sign-in/code?to=%2Fitems") })).toBe("/items")
    expect(addressOfView({ view: "Password", at: at("/sign-in/code?to=https%3A%2F%2Felsewhere.test") })).toBe("/")
  })

  it("opens sign-up at its own address and comes back from it", () => {
    expect(addressOfForm({ form: "SignUp", at: at("/items") })).toBe("/sign-up?to=%2Fitems")
    expect(addressOfForm({ form: "SignIn", at: at("/sign-up?to=%2Fitems") })).toBe("/items")
  })
})

describe("once signed in", () => {
  it("leaves a signed-out view for where the person was going", () => {
    assertSome(leavingSignIn(at("/sign-in/second-factor?to=%2Fitems")), "/items")
    assertSome(leavingSignIn(at("/sign-in/code")), "/")
  })

  it("stays where it is anywhere else", () => {
    assertNone(leavingSignIn(at("/items")))
    expect(returnAddressOf(at("/items?search=oak"))).toBe("/items?search=oak")
  })
})
