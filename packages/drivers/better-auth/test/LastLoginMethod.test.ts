import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { LoginMethod, lastLoginMethodCookie, readLastLoginMethod } from "@beep/better-auth/LastLoginMethod"

describe("the last sign-in method shown to the browser", () => {
  it("reads each offered method when other cookies surround it", () => {
    for (const method of LoginMethod.literals) {
      expect(readLastLoginMethod(`lang=en; ${lastLoginMethodCookie}=${method}; theme=dark`)).toEqual(O.some(method))
    }
  })

  it("ignores missing, unrelated and unknown method cookies", () => {
    for (const header of ["", "another=email", `${lastLoginMethodCookie}=magic-link`]) {
      expect(readLastLoginMethod(header)).toEqual(O.none())
    }
  })
})
