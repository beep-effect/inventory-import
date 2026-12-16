/**
 * The member's key as a page holds it and as it is written down. The one thing not to break: the text stays what it
 * always was, `""` for nobody and `id/organizationId` for a member, so a press kept in memory, a line of the tab's
 * storage and the page's member header read and write the same text as before the key was an `Option`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as TestSchema from "effect/testing/TestSchema"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member, MemberKey, MemberKeyOrEmpty, sameMemberKey } from "@inventory/kernel/Member"

const dana = MemberKey.make("mem_dana/org_prairie")
const key = new TestSchema.Asserts(MemberKey)
const keyOrEmpty = new TestSchema.Asserts(MemberKeyOrEmpty)

describe("MemberKey", () => {
  it("generates only valid values", () => {
    key.arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes back to itself", () => key.verifyRoundTripEffect())

  it.effect("reads a member's id and organization id", () => key.decoding().succeedEffect("mem_dana/org_prairie", dana))

  it.effect("refuses an empty text in our words", () =>
    key.decoding().failEffect("", "Expected a member's id and organization id")
  )

  it.effect("refuses a member id with no organization in our words", () =>
    key.decoding().failEffect("mem_dana", "Expected a member's id and organization id")
  )

  it("is the member's own key, as `Member.key` makes it", () => {
    const member = Member.make({
      id: MemberId.make("mem_dana"),
      name: "Dana Whitfield",
      role: "admin",
      organizationId: OrganizationId.make("org_prairie"),
      organizationName: "Prairie"
    })
    expect(Member.key(member)).toBe("mem_dana/org_prairie")
  })
})

describe("MemberKeyOrEmpty", () => {
  it("generates only valid values", () => {
    keyOrEmpty.arbitrary().verifyGeneration()
  })

  it.effect("encodes and decodes back to itself", () => keyOrEmpty.verifyRoundTripEffect())

  it.effect("reads the empty text as nobody", () => keyOrEmpty.decoding().succeedEffect("", O.none()))

  it.effect("reads a member's key as that member", () =>
    keyOrEmpty.decoding().succeedEffect("mem_dana/org_prairie", O.some(dana))
  )

  it.effect("refuses a text that is no member's key in our words", () =>
    keyOrEmpty.decoding().failEffect("mem_dana", "Expected a member's id and organization id")
  )

  it.effect("writes nobody as the empty text, as before", () => keyOrEmpty.encoding().succeedEffect(O.none(), ""))

  it.effect("writes a member as their key's text, as before", () =>
    keyOrEmpty.encoding().succeedEffect(O.some(dana), "mem_dana/org_prairie")
  )
})

describe("sameMemberKey", () => {
  it("holds two pages of nobody, or of the same member, as the same", () => {
    O.none().pipe(sameMemberKey(O.none()), assertTrue)
    O.some(dana).pipe(sameMemberKey(O.some(MemberKey.make("mem_dana/org_prairie"))), assertTrue)
  })

  it("holds another organization, another member or nobody as another page", () => {
    O.some(dana).pipe(sameMemberKey(O.some(MemberKey.make("mem_dana/org_northline"))), assertFalse)
    O.some(dana).pipe(sameMemberKey(O.some(MemberKey.make("mem_marcus/org_prairie"))), assertFalse)
    O.some(dana).pipe(sameMemberKey(O.none()), assertFalse)
  })
})
