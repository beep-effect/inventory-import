/**
 * Domain ownership and the two usage windows on the trial inbox readback.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as S from "effect/Schema"

import { Email } from "@beep/schema/Email"

import { trialInboxHasRoom, trialInboxMatches } from "../src/commands/Auth/AuthTrialInbox.command.ts"

const email = S.decodeUnknownSync(Email)
const domain = {
  id: "fixture",
  name: "Inbox.Example.Test",
  status: "verified",
  capabilities: { sending: "enabled", receiving: "enabled" }
} as const
const target = {
  id: domain.id,
  domain,
  addresses: [email("send@inbox.example.test"), email("receive@inbox.example.test")]
} as const

describe("the provider readback for the trial inbox", () => {
  it("requires the configured domain, addresses and both capabilities", () => {
    expect(trialInboxMatches(target)).toBe(true)
    expect(trialInboxMatches({ ...target, id: "different" })).toBe(false)
    expect(trialInboxMatches({ ...target, domain: { ...domain, status: "pending" } })).toBe(false)
    for (const capabilities of [
      { sending: "disabled", receiving: "enabled" },
      { sending: "enabled", receiving: "disabled" }
    ]) {
      expect(trialInboxMatches({ ...target, domain: { ...domain, capabilities } })).toBe(false)
    }
    const other = email("receive@otherinbox.example.test")
    expect(trialInboxMatches({ ...target, addresses: [target.addresses[0], other] })).toBe(false)
    expect(trialInboxMatches({ ...target, addresses: [other, target.addresses[1]] })).toBe(false)
  })

  it("counts both ends of each message in each window", () => {
    const fits = { daily: { used: 96, limit: 100 }, monthly: { used: 2996, limit: 3000 }, messages: 2 }
    expect(trialInboxHasRoom(fits)).toBe(true)
    expect(trialInboxHasRoom({ ...fits, daily: { ...fits.daily, used: 97 } })).toBe(false)
    expect(trialInboxHasRoom({ ...fits, monthly: { ...fits.monthly, used: 2997 } })).toBe(false)
    expect(trialInboxHasRoom({ ...fits, daily: { used: 0, limit: null } })).toBe(false)
    expect(trialInboxHasRoom({ ...fits, messages: -1 })).toBe(false)
  })
})
