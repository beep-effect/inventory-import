import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { nameUuidOf } from "@beep/text/NameUuid"

describe("@beep/text NameUuid", () => {
  it("gives one name the same UUID every time, with the version and variant of a v4", () => {
    const key = nameUuidOf("DraftRows:Import/x:matching:2")
    expect(key).toEqual(O.some("5729396f-32e1-4bc1-b4ec-4e146c964155"))
    expect(nameUuidOf("DraftRows:Import/x:matching:2")).toEqual(key)
  })

  it("gives two names two UUIDs", () => {
    expect(nameUuidOf("MemberRows:Organization/org_1:2")).not.toEqual(nameUuidOf("MemberRows:Organization/org_1:3"))
  })
})
