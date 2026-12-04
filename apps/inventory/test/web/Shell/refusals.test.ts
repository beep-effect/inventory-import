/**
 * Every refusal the page can meet from a model's Api has its sentence (web-07): each refusal of the Api's commands and
 * of every view it serves, and its session's, reads in words, never the fallback "Something went wrong", with no tag,
 * status or "Internal server error" in it; except a refusal Benjamin decided reads the plain words for any failure.
 * A refusal added to the usage member Api fails the first check here until it is given words or named by his decision.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"

import { sayError } from "@inventory/client/SayError.rules"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { AllowanceNotFound } from "@inventory/usage-domain/Allowance/Allowance.rejection"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import "../support/sonner.ts"

describe("the usage model's member Api, as the page meets it", () => {
  const fallback = sayError(undefined, { fields: {} })

  it("has no command, and one view whose refusals are AllowanceNotFound and StorageUnavailable", () => {
    const ofViews = A.flatMap(UsageMemberApi.serves, (entry) =>
      entry.kind === "View" ? [entry.definition.rejects] : []
    )
    expect([UsageMemberApi.commands, ofViews]).toEqual([[], [[AllowanceNotFound, StorageUnavailable]]])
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

  it("says AllowanceNotFound in the words for any failure, as Benjamin decided", () => {
    // Benjamin, 2026-11-27, "404, like the catalog" and "Same 404": the site's Worker names the member's own
    // organization, so only a bug or a removed member meets it.
    expect(sayError(AllowanceNotFound.make({}), { fields: {} })).toEqual(fallback)
  })
})
