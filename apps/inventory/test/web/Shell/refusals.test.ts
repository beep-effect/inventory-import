/**
 * Checks the text shown for each command, view and session refusal in the member API. The page must give
 * the person a reason without exposing a status, error tag or internal server message. A new refusal needs
 * its own wording or an explicit expectation that the generic failure message applies.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { sayError } from "@inventory/client/SayError.rules"
import { AccessReason, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import "../support/toast.ts"

describe("the usage model's member Api, as the page meets it", () => {
  const fallback = sayError(undefined, { fields: {} })

  it("has no command, and two views: the day's count refuses AllowanceNotFound and StorageUnavailable, the past days Forbidden too", () => {
    const ofViews = A.flatMap(UsageMemberApi.serves, (entry) =>
      entry.kind === "View" ? [entry.definition.rejects] : []
    )
    expect([UsageMemberApi.commands, ofViews]).toEqual([
      [],
      [
        [AllowanceNotFound, StorageUnavailable],
        [AllowanceNotFound, Forbidden, StorageUnavailable]
      ]
    ])
  })

  it("says Forbidden, a member below admin reading the past days, in its own words: the admin role it needs", () => {
    const refused = Forbidden.make({
      detail: AccessReason.cases.MemberRole.make({ role: "editor", organization: "Prairie", required: "admin" }),
      required: "admin"
    })
    const said = sayError(refused, { fields: {} })
    expect(said).not.toEqual(fallback)
    expect(said.sentence).toContain("This needs the admin role")
    expect(`${said.title} ${said.sentence}`).not.toMatch(/Forbidden|Internal server error|\b[45]\d\d\b/)
  })

  it("says the records not reached in words: nothing could be loaded", () => {
    const said = sayError(StorageUnavailable.make({ during: "Read" }), { fields: {} })
    expect([said.title, said.sentence]).toEqual([
      "The records could not be reached",
      "Nothing could be loaded just now. Try again in a moment."
    ])
  })

  it("says its session's refusal in words", () => {
    const said = sayError(NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) }), { fields: {} })
    expect(said).not.toEqual(fallback)
    expect(`${said.title} ${said.sentence}`).not.toMatch(/NotSignedIn|Internal server error|\b[45]\d\d\b/)
  })

  it("says AllowanceNotFound with the generic failure message", () => {
    // The Worker requests the allowance for the signed-in member's own
    // organization, so only a bug or a removed member meets it.
    expect(sayError(AllowanceNotFound.make({}), { fields: {} })).toEqual(fallback)
  })
})
